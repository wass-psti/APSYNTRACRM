-- CP-BOARD-UPDATES-03B: explicit member mentions and recipient-specific inbox.
-- Draft until the exact M3A migration is registered. No broad mentions.
CREATE TABLE private.wm_board_update_mentions_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 update_id bigint NOT NULL REFERENCES public.work_board_item_updates(id) ON DELETE CASCADE,
 reply_id uuid REFERENCES private.wm_board_update_replies_v1(id) ON DELETE CASCADE,
 recipient_id uuid NOT NULL,
 label text NOT NULL,
 author_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 notified boolean NOT NULL DEFAULT true,
 read_at timestamptz,
 UNIQUE NULLS NOT DISTINCT(update_id,reply_id,recipient_id)
);
CREATE INDEX wm_board_update_mentions_inbox_idx ON private.wm_board_update_mentions_v1(recipient_id,created_at DESC,id) WHERE notified;
ALTER TABLE private.wm_board_update_mentions_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_update_mentions_v1 FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.wm_board_update_mention_people_v1(p_board_id uuid) RETURNS TABLE(id uuid,label text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.user_id,coalesce(nullif(btrim(p.display_name),''),'Board member')
 FROM public.work_board_members m JOIN public.work_boards b ON b.id=m.board_id
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=b.workspace_id AND w.active
 WHERE m.board_id=p_board_id AND m.role IN ('owner','editor','viewer') AND m.user_id<>auth.uid();
$$;
CREATE FUNCTION public.wm_board_update_mention_directory_v1(p_board_id uuid,p_item_id uuid,p_query text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'edit') THEN RAISE EXCEPTION 'Mention directory denied' USING ERRCODE='42501'; END IF;
 IF p_query IS NULL OR char_length(p_query)>100 THEN RAISE EXCEPTION 'Invalid mention search' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label) ORDER BY lower(label),id),'[]'::jsonb) INTO result
 FROM (SELECT id,label FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE strpos(lower(label),lower(btrim(p_query)))>0 OR btrim(p_query)='' ORDER BY lower(label),id LIMIT 50) p;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'people',result);
END $$;
CREATE FUNCTION private.wm_board_update_mentions_rows_v1(p_update_id bigint,p_reply_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',recipient_id,'label',label) ORDER BY recipient_id),'[]'::jsonb)
 FROM private.wm_board_update_mentions_v1 WHERE update_id=p_update_id AND reply_id IS NOT DISTINCT FROM p_reply_id;
$$;
-- Called only inside the locked, signed posting transaction; replay compares
-- the existing identities rather than silently adding recipients.
CREATE FUNCTION private.wm_board_update_mentions_commit_v1(p_board_id uuid,p_update_id bigint,p_reply_id uuid,p_recipients uuid[],p_replay boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE existing uuid[]; desired uuid[];
BEGIN
 IF p_recipients IS NULL OR cardinality(p_recipients) NOT BETWEEN 1 AND 50 OR array_position(p_recipients,NULL) IS NOT NULL
 OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) AS t(x))
 THEN RAISE EXCEPTION 'Invalid mention recipients' USING ERRCODE='22023'; END IF;
 SELECT array_agg(x ORDER BY x) INTO desired FROM unnest(p_recipients) AS t(x);
 IF p_replay THEN
  SELECT coalesce(array_agg(recipient_id ORDER BY recipient_id),'{}'::uuid[]) INTO existing FROM private.wm_board_update_mentions_v1
   WHERE update_id=p_update_id AND reply_id IS NOT DISTINCT FROM p_reply_id;
  IF existing IS DISTINCT FROM desired THEN RAISE EXCEPTION 'Mention request already used with different recipients' USING ERRCODE='40001'; END IF;
 ELSE
  IF (SELECT count(*) FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(desired))<>cardinality(desired)
   THEN RAISE EXCEPTION 'Mention recipient is not an active Board member' USING ERRCODE='42501'; END IF;
  INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id)
   SELECT p_update_id,p_reply_id,id,label,auth.uid() FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(desired);
 END IF;
 RETURN private.wm_board_update_mentions_rows_v1(p_update_id,p_reply_id);
END $$;

-- With files, retain the exact established atomic attachment writer. Without
-- files, reuse the existing plain/rich writer, assign stable request identity
-- in the same transaction, and return a complete v3-compatible receipt.
CREATE FUNCTION public.wm_board_update_post_mentions_v1(p_board_id uuid,p_item_id uuid,p_request_id uuid,p_body text,p_rich_content jsonb,p_files jsonb,p_recipients uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE saved public.work_board_item_updates%ROWTYPE; receipt jsonb; has_files boolean; replay boolean; cleaned text; uid bigint; mentions jsonb;
BEGIN
 IF p_request_id IS NULL OR jsonb_typeof(p_files) IS DISTINCT FROM 'array' OR jsonb_array_length(p_files)>20 THEN RAISE EXCEPTION 'Invalid mention post' USING ERRCODE='22023'; END IF;
 has_files:=jsonb_array_length(p_files)>0;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,'edit');
 SELECT * INTO saved FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id AND created_by=auth.uid() AND client_request_id=p_request_id;
 replay:=FOUND;
 IF has_files THEN
  receipt:=public.wm_board_item_update_post_files_v1(p_board_id,p_item_id,p_body,p_rich_content,p_request_id,p_files);
  uid:=(receipt->>'id')::bigint;
 ELSE
  cleaned:=btrim(coalesce(p_body,''));
  IF p_rich_content IS NOT NULL THEN
   IF private.wm_board_update_rich_body_v1(p_rich_content) IS DISTINCT FROM p_body THEN RAISE EXCEPTION 'Formatted update and body differ' USING ERRCODE='22023'; END IF;
   cleaned:=p_body;
  END IF;
  IF cleaned !~ '[^[:space:]]' OR char_length(cleaned)>5000 THEN RAISE EXCEPTION 'Update must contain 1-5000 characters' USING ERRCODE='22023'; END IF;
  IF replay THEN
   IF saved.body IS DISTINCT FROM cleaned OR saved.rich_content IS DISTINCT FROM p_rich_content OR EXISTS(SELECT 1 FROM public.work_board_item_files WHERE update_id=saved.id) THEN RAISE EXCEPTION 'Mention request already used with different content' USING ERRCODE='40001'; END IF;
  ELSE
   IF p_rich_content IS NULL THEN receipt:=public.wm_r142_item_update_post_v1(p_board_id,p_item_id,cleaned);
   ELSE receipt:=public.wm_board_item_rich_update_post_v1(p_board_id,p_item_id,cleaned,p_rich_content); END IF;
   UPDATE public.work_board_item_updates SET client_request_id=p_request_id WHERE id=(receipt->>'id')::bigint AND board_id=p_board_id AND item_id=p_item_id AND created_by=auth.uid() RETURNING * INTO STRICT saved;
  END IF;
  uid:=saved.id;
  receipt:=jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',uid::text,'body',saved.body,'authorId',saved.created_by,'createdAt',saved.created_at,'updatedAt',saved.updated_at,'richContent',saved.rich_content,'attachments','[]'::jsonb);
 END IF;
 mentions:=private.wm_board_update_mentions_commit_v1(p_board_id,uid,NULL,p_recipients,replay);
 RETURN receipt||jsonb_build_object('mentions',mentions,'social',private.wm_board_update_social_summary_v1(uid));
END $$;
CREATE FUNCTION public.wm_board_update_reply_mentions_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_request_id uuid,p_body text,p_recipients uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE receipt jsonb; replay boolean; rid uuid; mentions jsonb;
BEGIN
 IF p_update_id IS NULL THEN RAISE EXCEPTION 'Invalid reply parent' USING ERRCODE='22023'; END IF;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,p_update_id,'edit');
 replay:=EXISTS(SELECT 1 FROM private.wm_board_update_replies_v1 WHERE update_id=p_update_id AND author_id=auth.uid() AND request_id=p_request_id);
 receipt:=public.wm_board_update_reply_post_v1(p_board_id,p_item_id,p_update_id,p_request_id,p_body);
 rid:=(receipt->'reply'->>'id')::uuid;
 mentions:=private.wm_board_update_mentions_commit_v1(p_board_id,p_update_id,rid,p_recipients,replay);
 RETURN receipt||jsonb_build_object('reply',(receipt->'reply')||jsonb_build_object('mentions',mentions));
END $$;
CREATE FUNCTION public.wm_board_item_updates_page_v5(p_board_id uuid,p_item_id uuid,p_before_at timestamptz,p_before_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 result:=public.wm_board_item_updates_page_v4(p_board_id,p_item_id,p_before_at,p_before_id);
 RETURN result||jsonb_build_object('mentionsEnabled',true,'updates',coalesce((SELECT jsonb_agg(r.value||jsonb_build_object('mentions',private.wm_board_update_mentions_rows_v1((r.value->>'id')::bigint,NULL)) ORDER BY ordinality) FROM jsonb_array_elements(result->'updates') WITH ORDINALITY r(value,ordinality)),'[]'::jsonb));
END $$;
CREATE FUNCTION public.wm_board_update_thread_page_v2(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_after_at timestamptz,p_after_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 result:=public.wm_board_update_thread_page_v1(p_board_id,p_item_id,p_update_id,p_after_at,p_after_id);
 RETURN result||jsonb_build_object('replies',coalesce((SELECT jsonb_agg(r.value||jsonb_build_object('mentions',private.wm_board_update_mentions_rows_v1(p_update_id,(r.value->>'id')::uuid)) ORDER BY ordinality) FROM jsonb_array_elements(result->'replies') WITH ORDINALITY r(value,ordinality)),'[]'::jsonb));
END $$;
-- One private recipient-specific inbox projection; removed/archived or
-- inaccessible Boards disappear, and a move resolves to the actual new Board.
CREATE FUNCTION public.wm_board_update_mentions_inbox_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE entries jsonb; unread bigint;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(auth.uid()) THEN RAISE EXCEPTION 'Mention inbox scope denied' USING ERRCODE='42501'; END IF;
 WITH eligible AS (
  SELECT m.id,m.created_at,m.read_at,u.id::text AS update_id,u.board_id,u.item_id,m.reply_id,b.name,i.title
  FROM private.wm_board_update_mentions_v1 m JOIN public.work_board_item_updates u ON u.id=m.update_id
  JOIN public.work_boards b ON b.id=u.board_id JOIN public.work_board_items i ON i.id=u.item_id
  WHERE m.recipient_id=auth.uid() AND m.notified AND b.workspace_id=p_workspace_id
  AND private.wm_board_update_social_scope_v1(u.board_id,u.item_id,u.id,'view')
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'createdAt',created_at,'readAt',read_at,'updateId',update_id,'boardId',board_id,'itemId',item_id,'replyId',reply_id,'boardName',name,'itemTitle',title) ORDER BY created_at DESC,id),'[]'::jsonb),
 (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread FROM (SELECT * FROM eligible ORDER BY created_at DESC,id LIMIT 50) s;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',auth.uid(),'items',entries,'unread',unread);
END $$;
CREATE FUNCTION public.wm_board_update_mention_read_v1(p_workspace_id uuid,p_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(auth.uid()) THEN RAISE EXCEPTION 'Mention inbox scope denied' USING ERRCODE='42501'; END IF;
 UPDATE private.wm_board_update_mentions_v1 m SET read_at=coalesce(m.read_at,clock_timestamp())
 FROM public.work_board_item_updates u JOIN public.work_boards b ON b.id=u.board_id
 WHERE m.id=p_id AND m.recipient_id=auth.uid() AND m.notified AND m.update_id=u.id AND b.workspace_id=p_workspace_id
 AND private.wm_board_update_social_scope_v1(u.board_id,u.item_id,u.id,'view') RETURNING m.id INTO result;
 IF result IS NULL THEN RAISE EXCEPTION 'Mention receipt denied' USING ERRCODE='42501'; END IF;RETURN result;
END $$;
-- Exact lookup used only when opening a mention, including old history.
CREATE FUNCTION public.wm_board_update_mention_target_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_notification_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE; mention private.wm_board_update_mentions_v1%ROWTYPE; r private.wm_board_update_replies_v1%ROWTYPE;
BEGIN
 IF p_update_id IS NULL OR NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,'view') THEN RAISE EXCEPTION 'Update target denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO mention FROM private.wm_board_update_mentions_v1 WHERE id=p_notification_id AND update_id=p_update_id AND recipient_id=auth.uid() AND notified;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mention target denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT u FROM public.work_board_item_updates WHERE id=p_update_id;
 IF mention.reply_id IS NOT NULL THEN SELECT * INTO STRICT r FROM private.wm_board_update_replies_v1 WHERE id=mention.reply_id AND update_id=u.id; END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content,
  'attachments',private.wm_board_update_attachment_rows_v1(p_board_id,p_item_id,u.id),'social',private.wm_board_update_social_summary_v1(u.id),'mentions',private.wm_board_update_mentions_rows_v1(u.id,NULL),
  'focusReply',CASE WHEN r.id IS NULL THEN NULL ELSE jsonb_build_object('id',r.id,'authorId',r.author_id,'body',r.body,'createdAt',r.created_at,'mentions',private.wm_board_update_mentions_rows_v1(u.id,r.id)) END);
END $$;
REVOKE ALL ON FUNCTION private.wm_board_update_mention_people_v1(uuid),private.wm_board_update_mentions_rows_v1(bigint,uuid),private.wm_board_update_mentions_commit_v1(uuid,bigint,uuid,uuid[],boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_update_mention_directory_v1(uuid,uuid,text),public.wm_board_update_post_mentions_v1(uuid,uuid,uuid,text,jsonb,jsonb,uuid[]),public.wm_board_update_reply_mentions_v1(uuid,uuid,bigint,uuid,text,uuid[]),public.wm_board_item_updates_page_v5(uuid,uuid,timestamptz,bigint),public.wm_board_update_thread_page_v2(uuid,uuid,bigint,timestamptz,uuid),public.wm_board_update_mentions_inbox_v1(uuid),public.wm_board_update_mention_read_v1(uuid,uuid),public.wm_board_update_mention_target_v1(uuid,uuid,bigint,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_mention_directory_v1(uuid,uuid,text),public.wm_board_update_post_mentions_v1(uuid,uuid,uuid,text,jsonb,jsonb,uuid[]),public.wm_board_update_reply_mentions_v1(uuid,uuid,bigint,uuid,text,uuid[]),public.wm_board_item_updates_page_v5(uuid,uuid,timestamptz,bigint),public.wm_board_update_thread_page_v2(uuid,uuid,bigint,timestamptz,uuid),public.wm_board_update_mentions_inbox_v1(uuid),public.wm_board_update_mention_read_v1(uuid,uuid),public.wm_board_update_mention_target_v1(uuid,uuid,bigint,uuid) TO authenticated;

-- The reviewed mention FK follows the root update and copies preserve chips
-- without issuing new notifications. Unknown dependencies remain blocked.
DO $guard$
DECLARE source text; next_source text; signature regprocedure:='private.wm_group_ops_dependencies_v1(uuid,boolean)'::regprocedure;
BEGIN
 SELECT replace(prosrc,E'\r\n',E'\n') INTO source FROM pg_proc WHERE oid=signature;
 IF md5(source)<>'6a86b31cdf62c2e266ee71223be9bef1' THEN RAISE EXCEPTION 'Unexpected M3A dependency body'; END IF;
 next_source:=replace(source,'''private.wm_board_update_seen_v1''::regclass) AND k.confdeltype=''c''','''private.wm_board_update_seen_v1''::regclass,''private.wm_board_update_mentions_v1''::regclass) AND k.confdeltype=''c''');
 IF next_source=source THEN RAISE EXCEPTION 'Mention dependency mapping missing'; END IF;
 EXECUTE replace(pg_get_functiondef(signature),(SELECT prosrc FROM pg_proc WHERE oid=signature),next_source);
END $guard$;
DO $guard$
DECLARE source text; next_source text; signature regprocedure:='public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)'::regprocedure;
BEGIN
 SELECT replace(prosrc,E'\r\n',E'\n') INTO source FROM pg_proc WHERE oid=signature;
 IF md5(source)<>'e8196163deb78f305a23615341a9d299' THEN RAISE EXCEPTION 'Unexpected M3A group copy body'; END IF;
 next_source:=replace(source,'source_update record; new_update bigint;','source_update record; new_update bigint; source_reply record; new_reply uuid;');
 next_source:=replace(next_source,
 $$INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,created_at)
    SELECT new_update,author_id,body,gen_random_uuid(),created_at FROM private.wm_board_update_replies_v1 WHERE update_id=source_update.id ORDER BY created_at,id;$$,
 $$INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id,created_at,notified)
    SELECT new_update,NULL,recipient_id,label,author_id,created_at,false FROM private.wm_board_update_mentions_v1 WHERE update_id=source_update.id AND reply_id IS NULL;
    FOR source_reply IN SELECT * FROM private.wm_board_update_replies_v1 WHERE update_id=source_update.id ORDER BY created_at,id LOOP
     INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,created_at) VALUES(new_update,source_reply.author_id,source_reply.body,gen_random_uuid(),source_reply.created_at) RETURNING id INTO new_reply;
     INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id,created_at,notified)
     SELECT new_update,new_reply,recipient_id,label,author_id,created_at,false FROM private.wm_board_update_mentions_v1 WHERE update_id=source_update.id AND reply_id=source_reply.id;
    END LOOP;$$);
 IF next_source=source OR next_source NOT LIKE '%RETURNING id INTO new_reply%' THEN RAISE EXCEPTION 'Mention copy mapping missing'; END IF;
 EXECUTE replace(pg_get_functiondef(signature),(SELECT prosrc FROM pg_proc WHERE oid=signature),next_source);
END $guard$;
