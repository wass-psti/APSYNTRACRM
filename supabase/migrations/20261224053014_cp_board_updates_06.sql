-- CP-BOARD-UPDATES-06: formatted replies and private attachment registration.
-- Existing plain replies, ordinary Board authorization and Storage lifecycle remain.
ALTER TABLE private.wm_board_update_replies_v1 ADD COLUMN rich_content jsonb, ADD COLUMN mention_selection jsonb;
ALTER TABLE public.work_board_item_files ADD COLUMN reply_id uuid REFERENCES private.wm_board_update_replies_v1(id) ON DELETE SET NULL,
 ADD CONSTRAINT work_board_reply_attachment_scope CHECK(reply_id IS NULL OR (update_id IS NULL AND attachment_sha256 IS NOT NULL AND attachment_sha256 ~ '^[a-f0-9]{64}$'));
CREATE INDEX work_board_item_files_reply_idx ON public.work_board_item_files(reply_id) WHERE reply_id IS NOT NULL;

CREATE FUNCTION private.wm_board_reply_attachment_rows_v1(p_board_id uuid,p_item_id uuid,p_reply_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'storagePath',f.storage_path,'fileName',f.file_name,
   'mimeType',f.mime_type,'sizeBytes',f.size_bytes,'sha256',f.attachment_sha256) ORDER BY f.storage_path),'[]'::jsonb)
 FROM public.work_board_item_files f WHERE f.board_id=p_board_id AND f.item_id=p_item_id AND f.reply_id=p_reply_id;
$$;
CREATE FUNCTION private.wm_board_rich_reply_row_v1(p_board_id uuid,p_item_id uuid,r private.wm_board_update_replies_v1) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'authorId',r.author_id,'body',r.body,'createdAt',r.created_at,'richContent',r.rich_content,
  'mentions',private.wm_board_update_mentions_rows_v1(r.update_id,r.id),'teams',coalesce(r.mention_selection->'teams','[]'::jsonb),'attachments',private.wm_board_reply_attachment_rows_v1(p_board_id,p_item_id,r.id));
$$;

CREATE FUNCTION public.wm_board_update_reply_rich_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_request_id uuid,p_body text,
 p_rich_content jsonb,p_files jsonb,p_recipients uuid[],p_teams uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); r private.wm_board_update_replies_v1%ROWTYPE; cleaned text;
 f jsonb; object_row storage.objects%ROWTYPE; path text; name text; mime text; size_bytes bigint; fingerprint text;
 paths text[]:='{}'; expected jsonb; linked jsonb; fid uuid; updated_files integer; replay boolean; ids uuid[]; team_ids uuid[]; direct_ids uuid[]; teams jsonb; selection jsonb;
BEGIN
 IF p_update_id IS NULL OR p_request_id IS NULL OR jsonb_typeof(p_files) IS DISTINCT FROM 'array' OR jsonb_array_length(p_files)>20
 OR p_recipients IS NULL OR cardinality(p_recipients)>50 OR array_position(p_recipients,NULL) IS NOT NULL
 OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) t(x))
 OR p_teams IS NULL OR cardinality(p_teams)>50 OR array_position(p_teams,NULL) IS NOT NULL OR cardinality(p_teams)<>(SELECT count(DISTINCT x) FROM unnest(p_teams) t(x))
 THEN RAISE EXCEPTION 'Invalid reply' USING ERRCODE='22023'; END IF;
 IF p_rich_content IS NOT NULL THEN
  cleaned:=private.wm_board_update_rich_body_v1(p_rich_content);
  IF p_body IS DISTINCT FROM cleaned THEN RAISE EXCEPTION 'Formatted reply and body differ' USING ERRCODE='22023'; END IF;
 ELSE
  cleaned:=btrim(coalesce(p_body,''));
  IF cleaned !~ '[^[:space:]]' AND jsonb_array_length(p_files)>0 THEN cleaned:='Attached files ('||jsonb_array_length(p_files)::text||')'; END IF;
 END IF;
 IF cleaned !~ '[^[:space:]]' OR char_length(cleaned)>5000 THEN RAISE EXCEPTION 'Reply must contain 1-5000 characters or attachments' USING ERRCODE='22023'; END IF;
 -- Validate all receipt metadata before locking or writing. Names are immutable.
 FOR f IN SELECT value FROM jsonb_array_elements(p_files) LOOP
  IF NOT private.wm_board_update_rich_keys_v1(f,ARRAY['storagePath','fileName','mimeType','sizeBytes','sha256'])
   OR jsonb_typeof(f->'storagePath') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'fileName') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'mimeType') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'sizeBytes') IS DISTINCT FROM 'number'
   OR jsonb_typeof(f->'sha256') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid attachment receipt' USING ERRCODE='22023'; END IF;
  path:=f->>'storagePath';name:=f->>'fileName';mime:=f->>'mimeType';fingerprint:=f->>'sha256';
  IF path !~ ('^'||p_board_id::text||'/'||p_item_id::text||'/update-'||p_request_id::text||'-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
   OR path=ANY(paths) OR char_length(name) NOT BETWEEN 1 AND 240 OR name IS DISTINCT FROM btrim(name) OR name ~ '[[:cntrl:]]'
   OR char_length(mime)>160 OR mime !~ '^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$'
   OR f->>'sizeBytes' !~ '^(0|[1-9][0-9]{0,7})$'
   OR fingerprint !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid attachment receipt' USING ERRCODE='22023'; END IF;
  size_bytes:=(f->>'sizeBytes')::bigint;
  IF size_bytes>20971520 THEN RAISE EXCEPTION 'Files must be 20 MB or smaller' USING ERRCODE='22023'; END IF;
  paths:=array_append(paths,path);
 END LOOP;
 SELECT coalesce(jsonb_agg(value ORDER BY value->>'storagePath'),'[]'::jsonb) INTO expected FROM jsonb_array_elements(p_files);

 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,p_update_id,'edit');
 SELECT * INTO r FROM private.wm_board_update_replies_v1 WHERE update_id=p_update_id AND author_id=actor AND request_id=p_request_id FOR UPDATE;
 replay:=FOUND;
 SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO direct_ids FROM unnest(p_recipients) t(x);
 SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO team_ids FROM unnest(p_teams) t(x);
 IF replay THEN
  SELECT coalesce(jsonb_agg(value-'id' ORDER BY value->>'storagePath'),'[]'::jsonb) INTO linked FROM jsonb_array_elements(private.wm_board_reply_attachment_rows_v1(p_board_id,p_item_id,r.id));
  SELECT coalesce(array_agg(recipient_id ORDER BY recipient_id),'{}'::uuid[]) INTO ids FROM private.wm_board_update_mentions_v1 WHERE update_id=p_update_id AND reply_id=r.id;
  IF r.body IS DISTINCT FROM cleaned OR r.rich_content IS DISTINCT FROM p_rich_content OR linked IS DISTINCT FROM expected
   OR (r.mention_selection IS NULL AND (cardinality(team_ids)<>0 OR ids IS DISTINCT FROM direct_ids))
   OR (r.mention_selection IS NOT NULL AND (r.mention_selection->'people' IS DISTINCT FROM to_jsonb(direct_ids) OR r.mention_selection->'teamIds' IS DISTINCT FROM to_jsonb(team_ids)))
   THEN RAISE EXCEPTION 'Reply request already used with different content' USING ERRCODE='40001'; END IF;
 ELSE
  -- Validate actual signed Storage ownership, object size and MIME; no arbitrary existing files.
  FOR f IN SELECT value FROM jsonb_array_elements(expected) LOOP
   path:=f->>'storagePath';mime:=f->>'mimeType';size_bytes:=(f->>'sizeBytes')::bigint;
   SELECT o.* INTO object_row FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.name=path FOR SHARE;
   IF NOT FOUND OR object_row.owner_id IS DISTINCT FROM actor::text
    OR coalesce(object_row.metadata->>'mimetype','')<>mime OR coalesce(object_row.metadata->>'size','') !~ '^[0-9]{1,12}$'
    OR (object_row.metadata->>'size')::bigint<>size_bytes THEN RAISE EXCEPTION 'Uploaded attachment is missing or differs from declared metadata' USING ERRCODE='42501'; END IF;
   IF EXISTS(SELECT 1 FROM public.work_board_item_files WHERE storage_path=path) THEN RAISE EXCEPTION 'Attachment already registered to an update or item' USING ERRCODE='23505'; END IF;
  END LOOP;

  -- Team membership never grants Board access. Only eligible existing Board
  -- members receive a mention. Resolve recipients once at commit, then retain
  -- the exact original selection and labels for lost-response replay.
  IF (SELECT count(*) FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(direct_ids))<>cardinality(direct_ids)
   THEN RAISE EXCEPTION 'Mention recipient unavailable' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'label',t.name) ORDER BY t.id),'[]'::jsonb) INTO teams
  FROM private.apsyntra_org_teams t JOIN public.work_boards b ON b.workspace_id=t.workspace_id AND b.id=p_board_id
  WHERE t.id=ANY(team_ids) AND EXISTS(SELECT 1 FROM private.apsyntra_org_team_members tm JOIN private.wm_board_update_mention_people_v1(p_board_id) p ON p.id=tm.user_id WHERE tm.team_id=t.id AND tm.workspace_id=t.workspace_id);
  IF jsonb_array_length(teams)<>cardinality(team_ids) THEN RAISE EXCEPTION 'Mention team unavailable' USING ERRCODE='42501'; END IF;
  SELECT coalesce(array_agg(id ORDER BY id),'{}'::uuid[]) INTO ids FROM (
   SELECT unnest(direct_ids) id UNION SELECT tm.user_id FROM private.apsyntra_org_team_members tm
   JOIN public.work_boards b ON b.id=p_board_id AND b.workspace_id=tm.workspace_id
   JOIN private.wm_board_update_mention_people_v1(p_board_id) p ON p.id=tm.user_id WHERE tm.team_id=ANY(team_ids)) q;
  IF cardinality(ids)>50 THEN RAISE EXCEPTION 'Mention at most 50 eligible recipients' USING ERRCODE='22023'; END IF;
  selection:=jsonb_build_object('people',to_jsonb(direct_ids),'teamIds',to_jsonb(team_ids),'teams',teams);
  INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,rich_content,mention_selection)
   VALUES(p_update_id,actor,cleaned,p_request_id,p_rich_content,selection) RETURNING * INTO r;
  FOR f IN SELECT value FROM jsonb_array_elements(expected) LOOP
   fid:=public.wm_register_board_item_file(p_item_id,f->>'storagePath',f->>'fileName',f->>'mimeType',(f->>'sizeBytes')::bigint);
   UPDATE public.work_board_item_files SET reply_id=r.id,attachment_sha256=f->>'sha256'
    WHERE id=fid AND board_id=p_board_id AND item_id=p_item_id AND created_by=actor AND storage_path=f->>'storagePath' AND update_id IS NULL AND reply_id IS NULL;
   GET DIAGNOSTICS updated_files=ROW_COUNT;
   IF updated_files<>1 THEN RAISE EXCEPTION 'Reply attachment registration scope changed' USING ERRCODE='40001'; END IF;
  END LOOP;
  IF cardinality(ids)>0 THEN PERFORM private.wm_board_update_mentions_commit_v1(p_board_id,p_update_id,r.id,ids,false); END IF;
  PERFORM public.work_board_log(p_board_id,'item.update_reply_added','Reply posted','item',p_item_id::text,jsonb_build_object('update_id',p_update_id,'reply_id',r.id,'attachments',jsonb_array_length(expected)));
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'updateId',p_update_id::text,'reply',private.wm_board_rich_reply_row_v1(p_board_id,p_item_id,r),
  'social',private.wm_board_update_social_summary_v1(p_update_id));
END $$;

CREATE FUNCTION public.wm_board_update_thread_page_v3(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_after_at timestamptz,p_after_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 result:=public.wm_board_update_thread_page_v2(p_board_id,p_item_id,p_update_id,p_after_at,p_after_id);
 RETURN result||jsonb_build_object('richRepliesEnabled',true,'replies',coalesce((SELECT jsonb_agg(private.wm_board_rich_reply_row_v1(p_board_id,p_item_id,r) ORDER BY row.ordinality)
 FROM jsonb_array_elements(result->'replies') WITH ORDINALITY row(value,ordinality)
 JOIN private.wm_board_update_replies_v1 r ON r.id=(row.value->>'id')::uuid AND r.update_id=p_update_id),'[]'::jsonb));
END $$;

CREATE FUNCTION public.wm_board_reply_mention_directory_v1(p_board_id uuid,p_item_id uuid,p_query text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; teams jsonb;
BEGIN
 result:=public.wm_board_update_mention_directory_v1(p_board_id,p_item_id,p_query);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'label',t.name) ORDER BY lower(t.name),t.id),'[]'::jsonb) INTO teams
 FROM (SELECT t.id,t.name FROM private.apsyntra_org_teams t JOIN public.work_boards b ON b.id=p_board_id AND b.workspace_id=t.workspace_id
 WHERE (btrim(p_query)='' OR strpos(lower(t.name),lower(btrim(p_query)))>0)
 AND EXISTS(SELECT 1 FROM private.apsyntra_org_team_members tm JOIN private.wm_board_update_mention_people_v1(p_board_id) p ON p.id=tm.user_id WHERE tm.team_id=t.id AND tm.workspace_id=t.workspace_id)
 ORDER BY lower(t.name),t.id LIMIT 50) t;
 RETURN result||jsonb_build_object('teams',teams);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_reply_mention_directory_v1(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_reply_mention_directory_v1(uuid,uuid,text) TO authenticated;

-- Reuse original exact recipient scope when opening a reply notification.
CREATE FUNCTION public.wm_board_update_mention_target_v2(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_notification_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; r private.wm_board_update_replies_v1%ROWTYPE;
BEGIN
 result:=public.wm_board_update_mention_target_v1(p_board_id,p_item_id,p_update_id,p_notification_id);
 IF jsonb_typeof(result->'focusReply')='object' THEN
  SELECT * INTO STRICT r FROM private.wm_board_update_replies_v1 WHERE id=(result->'focusReply'->>'id')::uuid AND update_id=p_update_id;
  result:=jsonb_set(result,'{focusReply}',private.wm_board_rich_reply_row_v1(p_board_id,p_item_id,r));
 END IF;
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION private.wm_board_reply_attachment_rows_v1(uuid,uuid,uuid),private.wm_board_rich_reply_row_v1(uuid,uuid,private.wm_board_update_replies_v1) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_update_reply_rich_v1(uuid,uuid,bigint,uuid,text,jsonb,jsonb,uuid[],uuid[]),public.wm_board_update_thread_page_v3(uuid,uuid,bigint,timestamptz,uuid),public.wm_board_update_mention_target_v2(uuid,uuid,bigint,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_reply_rich_v1(uuid,uuid,bigint,uuid,text,jsonb,jsonb,uuid[],uuid[]),public.wm_board_update_thread_page_v3(uuid,uuid,bigint,timestamptz,uuid),public.wm_board_update_mention_target_v2(uuid,uuid,bigint,uuid) TO authenticated;

-- File-bearing groups remain subject to the existing file-presence guard.
-- File-free copies keep reply formatting and do not send new mentions.
DO $guard$
DECLARE source text; next_source text; signature regprocedure:='public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)'::regprocedure;
BEGIN
 SELECT replace(prosrc,E'\r\n',E'\n') INTO source FROM pg_proc WHERE oid=signature;
 IF md5(source)<>'ada266e8173f82b548113cc75dfc5915' THEN RAISE EXCEPTION 'Unexpected M3B reply copy body'; END IF;
 next_source:=replace(source,
  'INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,created_at) VALUES(new_update,source_reply.author_id,source_reply.body,gen_random_uuid(),source_reply.created_at) RETURNING id INTO new_reply;',
  'INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,created_at,rich_content,mention_selection) VALUES(new_update,source_reply.author_id,source_reply.body,gen_random_uuid(),source_reply.created_at,source_reply.rich_content,source_reply.mention_selection) RETURNING id INTO new_reply;');
 IF next_source=source THEN RAISE EXCEPTION 'Expected reply copy mapping not found'; END IF;
 EXECUTE replace(pg_get_functiondef(signature),(SELECT prosrc FROM pg_proc WHERE oid=signature),next_source);
END $guard$;
