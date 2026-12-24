-- M7 extends the existing M5 queue and cron; it does not create another scheduler.
-- Unpublished scheduled media uses a private path namespace in the existing bucket.
ALTER TABLE private.wm_board_update_schedules_v1 ADD COLUMN attachments jsonb NOT NULL DEFAULT '[]'::jsonb
 CHECK(jsonb_typeof(attachments)='array' AND jsonb_array_length(attachments)<=20);

-- Only scheduled paths are affected by these restrictive policies. Existing Board
-- roles and all ordinary files remain unchanged, including after delivery.
CREATE FUNCTION public.wm_board_schedule_storage_access_v1(p_bucket text,p_name text,p_owner text,p_action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_bucket IS DISTINCT FROM 'work-board-files' OR split_part(p_name,'/',3) NOT LIKE 'schedule-%' THEN true
 WHEN EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=p_name) THEN true
 WHEN p_action='read' THEN p_owner=auth.uid()::text
 WHEN p_action='delete' THEN p_owner=auth.uid()::text AND NOT EXISTS(
   SELECT 1 FROM private.wm_board_update_schedules_v1 s
   WHERE s.status IN ('pending','failed') AND s.id::text=substring(split_part(p_name,'/',3) from 10 for 36)
   AND s.board_id::text=split_part(p_name,'/',1) AND s.item_id::text=split_part(p_name,'/',2)
   AND EXISTS(SELECT 1 FROM jsonb_array_elements(s.attachments) f WHERE f->>'storagePath'=p_name))
 ELSE false END;
$$;
REVOKE ALL ON FUNCTION public.wm_board_schedule_storage_access_v1(text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_schedule_storage_access_v1(text,text,text,text) TO authenticated;
CREATE POLICY wm_board_schedule_media_read ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING(public.wm_board_schedule_storage_access_v1(bucket_id,name,owner_id,'read'));
CREATE POLICY wm_board_schedule_media_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING(public.wm_board_schedule_storage_access_v1(bucket_id,name,owner_id,'delete'));
CREATE POLICY wm_board_schedule_media_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(public.wm_board_schedule_storage_access_v1(bucket_id,name,owner_id,'update'))
 WITH CHECK(public.wm_board_schedule_storage_access_v1(bucket_id,name,owner_id,'update'));

CREATE FUNCTION private.wm_board_schedule_media_validate_v1(p_files jsonb,p_rich jsonb,p_board uuid,p_item uuid,p_id uuid,p_actor uuid,p_storage boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE f jsonb; o storage.objects%ROWTYPE; path text; name text; mime text; size_bytes bigint; fingerprint text;
 paths text[]:='{}'; keys text[]; image_key text; expected jsonb;
BEGIN
 IF jsonb_typeof(p_files) IS DISTINCT FROM 'array' OR jsonb_array_length(p_files)>20
 THEN RAISE EXCEPTION 'Invalid scheduled attachment batch' USING ERRCODE='22023'; END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(p_files) LOOP
  IF NOT private.wm_board_update_rich_keys_v1(f,ARRAY['storagePath','fileName','mimeType','sizeBytes','sha256'])
   OR jsonb_typeof(f->'storagePath') IS DISTINCT FROM 'string' OR jsonb_typeof(f->'fileName') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'mimeType') IS DISTINCT FROM 'string' OR jsonb_typeof(f->'sizeBytes') IS DISTINCT FROM 'number'
   OR jsonb_typeof(f->'sha256') IS DISTINCT FROM 'string'
   THEN RAISE EXCEPTION 'Invalid scheduled attachment receipt' USING ERRCODE='22023'; END IF;
  path:=f->>'storagePath';name:=f->>'fileName';mime:=f->>'mimeType';fingerprint:=f->>'sha256';
  IF path !~ ('^'||p_board::text||'/'||p_item::text||'/schedule-'||p_id::text||'-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
   OR path=ANY(paths) OR char_length(name) NOT BETWEEN 1 AND 240 OR name IS DISTINCT FROM btrim(name) OR name ~ '[[:cntrl:]]'
   OR char_length(mime)>160 OR mime !~ '^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$'
   OR f->>'sizeBytes' !~ '^(0|[1-9][0-9]{0,7})$' OR fingerprint !~ '^[a-f0-9]{64}$'
   THEN RAISE EXCEPTION 'Invalid scheduled attachment receipt' USING ERRCODE='22023'; END IF;
  size_bytes:=(f->>'sizeBytes')::bigint;
  IF size_bytes>20971520 THEN RAISE EXCEPTION 'Files must be 20 MB or smaller' USING ERRCODE='22023'; END IF;
  paths:=array_append(paths,path);
  IF p_storage THEN
   SELECT x.* INTO o FROM storage.objects x WHERE x.bucket_id='work-board-files' AND x.name=path FOR SHARE;
   IF NOT FOUND OR o.owner_id IS DISTINCT FROM p_actor::text OR coalesce(o.metadata->>'mimetype','')<>mime
      OR coalesce(o.metadata->>'size','') !~ '^[0-9]{1,12}$' OR (o.metadata->>'size')::bigint<>size_bytes
      OR EXISTS(SELECT 1 FROM public.work_board_item_files w WHERE w.storage_path=path)
      THEN RAISE EXCEPTION 'Scheduled attachment unavailable or already registered' USING ERRCODE='42501'; END IF;
  END IF;
 END LOOP;
 SELECT coalesce(array_agg(k),'{}'::text[]) INTO keys FROM private.wm_board_inline_image_keys_v1(p_rich) k;
 IF cardinality(keys)>20 OR cardinality(keys)<>(SELECT count(DISTINCT k) FROM unnest(keys) k) OR array_position(keys,NULL) IS NOT NULL
 THEN RAISE EXCEPTION 'Duplicate or invalid scheduled image identity' USING ERRCODE='22023'; END IF;
 FOREACH image_key IN ARRAY keys LOOP
  IF (SELECT count(*) FROM jsonb_array_elements(p_files) x WHERE right(x->>'storagePath',36)=image_key
      AND x->>'mimeType' IN ('image/png','image/jpeg','image/webp','image/gif'))<>1
   THEN RAISE EXCEPTION 'Scheduled inline image must belong to this schedule' USING ERRCODE='42501'; END IF;
 END LOOP;
 SELECT coalesce(jsonb_agg(value ORDER BY value->>'storagePath'),'[]'::jsonb) INTO expected FROM jsonb_array_elements(p_files);
 RETURN expected;
END $$;
REVOKE ALL ON FUNCTION private.wm_board_schedule_media_validate_v1(jsonb,jsonb,uuid,uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;

-- Preserve the M6B same-message invariant for both ordinary and scheduled paths.


CREATE OR REPLACE FUNCTION private.wm_board_inline_image_check_v1(p_rich jsonb,p_board uuid,p_item uuid,p_update bigint,p_reply uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE image_key text; keys text[];
BEGIN
 SELECT coalesce(array_agg(k),'{}'::text[]) INTO keys FROM private.wm_board_inline_image_keys_v1(p_rich) k;
 IF cardinality(keys)=0 THEN RETURN; END IF;
 IF cardinality(keys)>20 OR cardinality(keys)<>(SELECT count(DISTINCT k) FROM unnest(keys) k)
  OR array_position(keys,NULL) IS NOT NULL
  THEN RAISE EXCEPTION 'Duplicate or invalid inline image identity' USING ERRCODE='22023'; END IF;
 -- Independently validate node data even if an internal writer bypassed the ordinary RPC.
 PERFORM private.wm_board_update_rich_body_v1(p_rich);
 FOREACH image_key IN ARRAY keys LOOP
  IF (SELECT count(*) FROM public.work_board_item_files f WHERE f.board_id=p_board AND f.item_id=p_item
    AND f.update_id IS NOT DISTINCT FROM p_update AND f.reply_id IS NOT DISTINCT FROM p_reply
    AND right(f.storage_path,36)=image_key
    AND (f.storage_path LIKE p_board::text||'/'||p_item::text||'/update-%' OR (p_reply IS NULL AND f.storage_path LIKE p_board::text||'/'||p_item::text||'/schedule-%'))
    AND f.mime_type IN ('image/png','image/jpeg','image/webp','image/gif')
    AND f.attachment_sha256 ~ '^[a-f0-9]{64}$')<>1
  THEN RAISE EXCEPTION 'Inline image must be an exact attachment of this message' USING ERRCODE='42501'; END IF;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION private.wm_board_inline_image_schedule_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM private.wm_board_schedule_media_validate_v1(NEW.attachments,NEW.rich_content,NEW.board_id,NEW.item_id,NEW.id,NEW.actor_id,false);
 IF NEW.kind='reminder' AND jsonb_array_length(NEW.attachments)>0 THEN RAISE EXCEPTION 'Reminders cannot have media' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER wm_board_inline_image_schedule_guard ON private.wm_board_update_schedules_v1;
CREATE TRIGGER wm_board_inline_image_schedule_guard BEFORE INSERT OR UPDATE OF rich_content,attachments
 ON private.wm_board_update_schedules_v1 FOR EACH ROW EXECUTE FUNCTION private.wm_board_inline_image_schedule_guard_v1();


CREATE OR REPLACE FUNCTION private.wm_board_schedule_row_v1(s private.wm_board_update_schedules_v1) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',s.id,'workspaceId',s.workspace_id,'boardId',s.board_id,'itemId',s.item_id,'actorId',s.actor_id,
  'kind',s.kind,'targetUpdateId',s.target_update_id::text,'body',s.body,'richContent',s.rich_content,
  'attachments',(SELECT coalesce(jsonb_agg(f||jsonb_build_object('id',right(f->>'storagePath',36)) ORDER BY f->>'storagePath'),'[]'::jsonb) FROM jsonb_array_elements(s.attachments) f),
  'cleanupWarning',s.status='cancelled' AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.owner_id=s.actor_id::text
   AND o.name LIKE s.board_id::text||'/'||s.item_id::text||'/schedule-'||s.id::text||'-%'
   AND NOT EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=o.name)),
  'recipients',to_jsonb(s.recipients),'dueAt',s.due_at,'status',s.status,'revision',s.revision::text,
  'deliveredAt',s.delivered_at,'postedUpdateId',s.posted_update_id::text,'readAt',s.read_at,'failure',s.failure,
  'boardName',(SELECT name FROM public.work_boards WHERE id=s.board_id),'itemTitle',(SELECT title FROM public.work_board_items WHERE id=s.item_id));
$$;

CREATE OR REPLACE FUNCTION public.wm_board_update_schedule_v1(p_workspace_id uuid,p_action text,p_id uuid,p_board_id uuid,p_item_id uuid,p_kind text,p_due_at timestamptz,p_body text,p_rich_content jsonb,p_recipients uuid[],p_update_id bigint,p_expected_revision bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; actor uuid:=auth.uid(); cleaned text; ids uuid[]; needed text;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','edit','cancel') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_action='create' THEN
  IF p_kind IS NULL OR p_kind NOT IN ('post','reminder') OR (p_kind='post' AND p_update_id IS NOT NULL) OR (p_kind='reminder' AND p_update_id IS NULL) THEN RAISE EXCEPTION 'Invalid schedule kind' USING ERRCODE='22023'; END IF;
  needed:=CASE WHEN p_kind='post' THEN 'edit' ELSE 'view' END;
  IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,9145));
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id;
 ELSE
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id AND actor_id=actor AND workspace_id=p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  needed:=CASE WHEN p_action='cancel' OR s.kind='reminder' THEN 'view' ELSE 'edit' END;
  IF NOT private.wm_board_update_social_scope_v1(s.board_id,s.item_id,s.target_update_id,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  IF p_action='cancel' THEN
   IF s.status='cancelled' THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
   IF s.status NOT IN ('pending','failed') OR s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
   UPDATE private.wm_board_update_schedules_v1 SET status='cancelled',revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
   RETURN private.wm_board_schedule_row_v1(s);
  END IF;
  IF jsonb_array_length(s.attachments)>0 THEN RAISE EXCEPTION 'Open the current scheduled media editor' USING ERRCODE='22023'; END IF;
  IF s.status NOT IN ('pending','failed') THEN RAISE EXCEPTION 'Schedule no longer editable' USING ERRCODE='40001'; END IF;
  IF p_kind IS DISTINCT FROM s.kind OR p_board_id IS DISTINCT FROM s.board_id OR p_item_id IS DISTINCT FROM s.item_id OR p_update_id IS DISTINCT FROM s.target_update_id THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 END IF;
 IF p_kind='post' THEN
  cleaned:=private.wm_board_schedule_body_v1(p_body,p_rich_content);
  IF p_recipients IS NULL OR cardinality(p_recipients)>50 OR array_position(p_recipients,NULL) IS NOT NULL
   OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) t(x)) THEN RAISE EXCEPTION 'Invalid recipients' USING ERRCODE='22023'; END IF;
  SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO ids FROM unnest(p_recipients) t(x);
  IF (SELECT count(*) FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(ids))<>cardinality(ids) THEN RAISE EXCEPTION 'Mention recipient unavailable' USING ERRCODE='42501'; END IF;
 ELSE
  IF p_body IS NOT NULL OR p_rich_content IS NOT NULL OR coalesce(cardinality(p_recipients),0)<>0 THEN RAISE EXCEPTION 'Invalid reminder' USING ERRCODE='22023'; END IF;
  ids:='{}'::uuid[];
 END IF;
 IF s.id IS NOT NULL AND s.actor_id=actor AND s.workspace_id=p_workspace_id AND s.board_id=p_board_id AND s.item_id=p_item_id
  AND s.kind=p_kind AND s.target_update_id IS NOT DISTINCT FROM p_update_id AND s.due_at IS NOT DISTINCT FROM p_due_at
  AND s.body IS NOT DISTINCT FROM cleaned AND s.rich_content IS NOT DISTINCT FROM p_rich_content AND s.recipients=ids
  AND (p_action='create' OR s.status='pending') THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
 IF p_due_at IS NULL OR NOT isfinite(p_due_at) OR p_due_at<=clock_timestamp() THEN RAISE EXCEPTION 'Choose a future time' USING ERRCODE='22023'; END IF;
 IF p_action='create' THEN
  IF s.id IS NOT NULL THEN RAISE EXCEPTION 'Schedule identity reused' USING ERRCODE='40001'; END IF;
  INSERT INTO private.wm_board_update_schedules_v1(id,workspace_id,board_id,item_id,actor_id,kind,target_update_id,body,rich_content,recipients,due_at,next_attempt_at)
  VALUES(p_id,p_workspace_id,p_board_id,p_item_id,actor,p_kind,p_update_id,cleaned,p_rich_content,ids,p_due_at,p_due_at) RETURNING * INTO s;
 ELSE
  IF s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
  UPDATE private.wm_board_update_schedules_v1 SET body=cleaned,rich_content=p_rich_content,recipients=ids,due_at=p_due_at,next_attempt_at=p_due_at,
   status='pending',attempts=0,failure=NULL,revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
 END IF;
 RETURN private.wm_board_schedule_row_v1(s);
END $$;

CREATE FUNCTION public.wm_board_update_schedule_media_v1(p_workspace_id uuid,p_action text,p_id uuid,p_board_id uuid,p_item_id uuid,p_kind text,p_due_at timestamptz,p_body text,p_rich_content jsonb,p_recipients uuid[],p_update_id bigint,p_expected_revision bigint,p_files jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; actor uuid:=auth.uid(); cleaned text; ids uuid[]; needed text; expected jsonb;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','edit','cancel') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_action='create' THEN
  IF p_kind IS NULL OR p_kind NOT IN ('post','reminder') OR (p_kind='post' AND p_update_id IS NOT NULL) OR (p_kind='reminder' AND p_update_id IS NULL) THEN RAISE EXCEPTION 'Invalid schedule kind' USING ERRCODE='22023'; END IF;
  needed:=CASE WHEN p_kind='post' THEN 'edit' ELSE 'view' END;
  IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,9145));
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id;
 ELSE
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id AND actor_id=actor AND workspace_id=p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  needed:=CASE WHEN p_action='cancel' OR s.kind='reminder' THEN 'view' ELSE 'edit' END;
  IF NOT private.wm_board_update_social_scope_v1(s.board_id,s.item_id,s.target_update_id,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  IF p_action='cancel' THEN
   IF s.status='cancelled' THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
   IF s.status NOT IN ('pending','failed') OR s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
   UPDATE private.wm_board_update_schedules_v1 SET status='cancelled',revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
   RETURN private.wm_board_schedule_row_v1(s);
  END IF;
  IF s.status NOT IN ('pending','failed') THEN RAISE EXCEPTION 'Schedule no longer editable' USING ERRCODE='40001'; END IF;
  IF p_kind IS DISTINCT FROM s.kind OR p_board_id IS DISTINCT FROM s.board_id OR p_item_id IS DISTINCT FROM s.item_id OR p_update_id IS DISTINCT FROM s.target_update_id THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 END IF;
 expected:=private.wm_board_schedule_media_validate_v1(p_files,p_rich_content,p_board_id,p_item_id,p_id,actor,false);
 IF p_kind='post' THEN
  cleaned:=private.wm_board_schedule_body_v1(p_body,p_rich_content);
  IF p_recipients IS NULL OR cardinality(p_recipients)>50 OR array_position(p_recipients,NULL) IS NOT NULL
   OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) t(x)) THEN RAISE EXCEPTION 'Invalid recipients' USING ERRCODE='22023'; END IF;
  SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO ids FROM unnest(p_recipients) t(x);
  IF (SELECT count(*) FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(ids))<>cardinality(ids) THEN RAISE EXCEPTION 'Mention recipient unavailable' USING ERRCODE='42501'; END IF;
 ELSE
  IF p_body IS NOT NULL OR p_rich_content IS NOT NULL OR jsonb_array_length(expected)>0 OR coalesce(cardinality(p_recipients),0)<>0 THEN RAISE EXCEPTION 'Invalid reminder' USING ERRCODE='22023'; END IF;
  ids:='{}'::uuid[];
 END IF;
 IF s.id IS NOT NULL AND s.actor_id=actor AND s.workspace_id=p_workspace_id AND s.board_id=p_board_id AND s.item_id=p_item_id
  AND s.kind=p_kind AND s.target_update_id IS NOT DISTINCT FROM p_update_id AND s.due_at IS NOT DISTINCT FROM p_due_at
  AND s.body IS NOT DISTINCT FROM cleaned AND s.rich_content IS NOT DISTINCT FROM p_rich_content AND s.recipients=ids AND s.attachments=expected
  AND (p_action='create' OR s.status='pending') THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
 IF p_due_at IS NULL OR NOT isfinite(p_due_at) OR p_due_at<=clock_timestamp() THEN RAISE EXCEPTION 'Choose a future time' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,CASE WHEN p_kind='post' THEN 'edit' ELSE 'view' END) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_board_schedule_media_validate_v1(expected,p_rich_content,p_board_id,p_item_id,p_id,actor,true);
 IF p_action='create' THEN
  IF s.id IS NOT NULL THEN RAISE EXCEPTION 'Schedule identity reused' USING ERRCODE='40001'; END IF;
  INSERT INTO private.wm_board_update_schedules_v1(id,workspace_id,board_id,item_id,actor_id,kind,target_update_id,body,rich_content,recipients,due_at,next_attempt_at,attachments)
  VALUES(p_id,p_workspace_id,p_board_id,p_item_id,actor,p_kind,p_update_id,cleaned,p_rich_content,ids,p_due_at,p_due_at,expected) RETURNING * INTO s;
 ELSE
  IF s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
  UPDATE private.wm_board_update_schedules_v1 SET body=cleaned,rich_content=p_rich_content,recipients=ids,attachments=expected,due_at=p_due_at,next_attempt_at=p_due_at,
   status='pending',attempts=0,failure=NULL,revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
 END IF;
 RETURN private.wm_board_schedule_row_v1(s);
END $$;

REVOKE ALL ON FUNCTION public.wm_board_update_schedule_media_v1(uuid,text,uuid,uuid,uuid,text,timestamptz,text,jsonb,uuid[],bigint,bigint,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_schedule_media_v1(uuid,text,uuid,uuid,uuid,text,timestamptz,text,jsonb,uuid[],bigint,bigint,jsonb) TO authenticated;


CREATE FUNCTION public.wm_board_schedule_pending_files_v1(p_board_id uuid,p_item_id uuid,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_request_id IS NULL OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Pending scheduled attachment scope denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE
 OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id))
 THEN RAISE EXCEPTION 'Pending scheduled attachment scope denied' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(p.name ORDER BY p.name) FROM (SELECT o.name FROM storage.objects o
 WHERE o.bucket_id='work-board-files' AND o.owner_id=auth.uid()::text
 AND o.name ~ ('^'||p_board_id::text||'/'||p_item_id::text||'/schedule-'||p_request_id::text||'-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
 AND NOT EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=o.name)
 AND NOT EXISTS(SELECT 1 FROM private.wm_board_update_schedules_v1 s WHERE s.id=p_request_id AND s.actor_id=auth.uid()
  AND s.board_id=p_board_id AND s.item_id=p_item_id AND s.status IN ('pending','failed')
  AND EXISTS(SELECT 1 FROM jsonb_array_elements(s.attachments) f WHERE f->>'storagePath'=o.name)) ORDER BY o.name LIMIT 20) p),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_schedule_pending_files_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_schedule_pending_files_v1(uuid,uuid,uuid) TO authenticated;


CREATE OR REPLACE FUNCTION private.wm_board_updates_dispatch_due_v1() RETURNS integer
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; delivered integer:=0; g uuid; posted bigint; cap text; f jsonb; fid uuid;
BEGIN
 IF NOT pg_try_advisory_xact_lock(9145,5) THEN RETURN 0; END IF;
 FOR s IN SELECT * FROM private.wm_board_update_schedules_v1
   WHERE status='pending' AND due_at<=clock_timestamp() AND next_attempt_at<=clock_timestamp()
   ORDER BY next_attempt_at,due_at,id LIMIT 25 FOR UPDATE SKIP LOCKED LOOP
  BEGIN
   cap:=CASE WHEN s.kind='post' THEN 'edit' ELSE 'view' END;
   PERFORM pg_advisory_xact_lock(hashtextextended(s.board_id::text,0));
   PERFORM 1 FROM public.work_boards WHERE id=s.board_id FOR UPDATE;
   PERFORM 1 FROM public.work_board_members WHERE board_id=s.board_id ORDER BY user_id FOR UPDATE;
   PERFORM 1 FROM public.profiles WHERE id=s.actor_id FOR UPDATE;
   PERFORM 1 FROM public.workspace_members WHERE workspace_id=s.workspace_id AND user_id=s.actor_id FOR UPDATE;
   PERFORM 1 FROM public.apsyntra_crm_platform_roles WHERE workspace_id=s.workspace_id AND user_id=s.actor_id FOR UPDATE;
   SELECT group_id INTO g FROM public.work_board_items WHERE id=s.item_id AND board_id=s.board_id;
   PERFORM 1 FROM public.work_board_groups WHERE id=g AND board_id=s.board_id FOR UPDATE;
   PERFORM 1 FROM public.work_board_items WHERE id=s.item_id AND board_id=s.board_id AND group_id=g FOR UPDATE;
   IF s.target_update_id IS NOT NULL THEN PERFORM 1 FROM public.work_board_item_updates WHERE id=s.target_update_id FOR UPDATE; END IF;
   IF g IS NULL OR NOT private.wm_board_scheduled_actor_access_v1(s.actor_id,s.workspace_id,s.board_id,s.item_id,s.target_update_id,cap) THEN
    RAISE EXCEPTION 'Schedule access changed' USING ERRCODE='42501';
   END IF;
   posted:=NULL;
   IF s.kind='post' THEN
    PERFORM private.wm_board_schedule_body_v1(s.body,s.rich_content);
    PERFORM private.wm_board_schedule_media_validate_v1(s.attachments,s.rich_content,s.board_id,s.item_id,s.id,s.actor_id,true);
    PERFORM 1 FROM public.profiles WHERE id=ANY(s.recipients) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM public.workspace_members WHERE workspace_id=s.workspace_id AND user_id=ANY(s.recipients) ORDER BY user_id FOR UPDATE;
    IF (SELECT count(*) FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
       JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=s.workspace_id AND w.active IS TRUE
       WHERE m.board_id=s.board_id AND m.role IN ('owner','editor','viewer') AND m.user_id<>s.actor_id AND m.user_id=ANY(s.recipients))<>cardinality(s.recipients) THEN
     RAISE EXCEPTION 'Scheduled mention recipient unavailable' USING ERRCODE='42501';
    END IF;
    INSERT INTO public.work_board_item_updates(board_id,item_id,body,rich_content,created_by,client_request_id)
    VALUES(s.board_id,s.item_id,s.body,s.rich_content,s.actor_id,s.id) RETURNING id INTO posted;
    FOR f IN SELECT value FROM jsonb_array_elements(s.attachments) LOOP
     INSERT INTO public.work_board_item_files(board_id,item_id,storage_path,file_name,mime_type,size_bytes,created_by,update_id,attachment_sha256)
     VALUES(s.board_id,s.item_id,f->>'storagePath',f->>'fileName',f->>'mimeType',(f->>'sizeBytes')::bigint,s.actor_id,posted,f->>'sha256')
     RETURNING id INTO fid;
     INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
     VALUES(s.board_id,s.actor_id,'item.file_added','Scheduled attachment posted','item',s.item_id::text,jsonb_build_object('file_id',fid,'file_name',f->>'fileName','schedule_id',s.id));
    END LOOP;
    INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id)
     SELECT posted,NULL,p.id,coalesce(nullif(btrim(p.display_name),''),'Board member'),s.actor_id
     FROM public.profiles p WHERE p.id=ANY(s.recipients);
    UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g;
    UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=s.actor_id WHERE id=s.board_id;
    INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
     VALUES(s.board_id,s.actor_id,'item.update_added','Scheduled update posted','item',s.item_id::text,jsonb_build_object('update_id',posted,'schedule_id',s.id));
   END IF;
   IF s.kind='post' THEN PERFORM private.wm_board_inline_image_check_v1(s.rich_content,s.board_id,s.item_id,posted,NULL); END IF;
   UPDATE private.wm_board_update_schedules_v1 SET status='delivered',posted_update_id=posted,delivered_at=clock_timestamp(),updated_at=clock_timestamp(),revision=revision+1,attempts=attempts+1 WHERE id=s.id;
   delivered:=delivered+1;
  EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN
   UPDATE private.wm_board_update_schedules_v1 SET status='failed',failure='Access or scheduled content changed. Review before retrying.',updated_at=clock_timestamp(),attempts=attempts+1,revision=revision+1 WHERE id=s.id;
  WHEN OTHERS THEN
   UPDATE private.wm_board_update_schedules_v1 SET status=CASE WHEN attempts>=4 THEN 'failed' ELSE 'pending' END,
    failure=CASE WHEN attempts>=4 THEN 'Delivery could not be confirmed. Review and retry.' ELSE NULL END,
    next_attempt_at=clock_timestamp()+interval '1 minute',updated_at=clock_timestamp(),attempts=attempts+1,revision=revision+1 WHERE id=s.id;
  END;
 END LOOP;
 RETURN delivered;
END $$;

CREATE OR REPLACE FUNCTION public.wm_board_update_schedule_list_v1(p_workspace_id uuid,p_board_id uuid DEFAULT NULL,p_item_id uuid DEFAULT NULL,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR ((p_board_id IS NULL)<>(p_item_id IS NULL)) OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_board_id IS NOT NULL AND NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'view') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 WITH page AS MATERIALIZED (
 SELECT x AS schedule FROM private.wm_board_update_schedules_v1 x WHERE x.actor_id=actor AND x.workspace_id=p_workspace_id
  AND (p_board_id IS NULL OR (x.board_id=p_board_id AND x.item_id=p_item_id))
  AND (x.status IN ('pending','failed','delivered') OR (x.status='cancelled' AND jsonb_array_length(x.attachments)>0 AND EXISTS(
   SELECT 1 FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.owner_id=x.actor_id::text
   AND o.name LIKE x.board_id::text||'/'||x.item_id::text||'/schedule-'||x.id::text||'-%'
   AND NOT EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=o.name))))
  AND (p_before_id IS NULL OR (x.due_at,x.id)<(p_before_at,p_before_id))
  AND private.wm_board_update_social_scope_v1(x.board_id,x.item_id,x.target_update_id,'view')
  ORDER BY x.due_at DESC,x.id DESC LIMIT 51)
 SELECT coalesce(jsonb_agg(private.wm_board_schedule_row_v1(s.schedule) ORDER BY (s.schedule).due_at DESC,(s.schedule).id DESC),'[]'::jsonb),
  (SELECT count(*)>50 FROM page) INTO rows,more FROM
  (SELECT schedule FROM page ORDER BY (schedule).due_at DESC,(schedule).id DESC LIMIT 50) s;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',rows,'hasMore',more);
END $$;
