-- CP-BOARD-UPDATES-02B: private, signed update attachments.
-- Existing Storage bucket, item-file registration, roles and RLS stay intact.
-- An update deletion leaves its Board item files available through the old lifecycle.
ALTER TABLE public.work_board_item_updates ADD COLUMN client_request_id uuid;
CREATE UNIQUE INDEX work_board_item_updates_request_idx ON public.work_board_item_updates(board_id,item_id,created_by,client_request_id)
 WHERE client_request_id IS NOT NULL;
ALTER TABLE public.work_board_item_files
 ADD COLUMN update_id bigint REFERENCES public.work_board_item_updates(id) ON DELETE SET NULL,
 ADD COLUMN attachment_sha256 text,
 ADD CONSTRAINT work_board_update_attachment_sha CHECK(update_id IS NULL OR (attachment_sha256 IS NOT NULL AND attachment_sha256 ~ '^[a-f0-9]{64}$'));
CREATE INDEX work_board_item_files_update_idx ON public.work_board_item_files(update_id) WHERE update_id IS NOT NULL;

CREATE FUNCTION private.wm_board_update_attachment_rows_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'storagePath',f.storage_path,'fileName',f.file_name,
  'mimeType',f.mime_type,'sizeBytes',f.size_bytes,'sha256',f.attachment_sha256) ORDER BY f.storage_path),'[]'::jsonb)
 FROM public.work_board_item_files f
 WHERE f.board_id=p_board_id AND f.item_id=p_item_id AND f.update_id=p_update_id;
$$;
REVOKE ALL ON FUNCTION private.wm_board_update_attachment_rows_v1(uuid,uuid,bigint) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.wm_board_item_update_post_files_v1(p_board_id uuid,p_item_id uuid,p_body text,
 p_rich_content jsonb,p_request_id uuid,p_files jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); g uuid; u public.work_board_item_updates%ROWTYPE; cleaned text;
 f jsonb; object_row storage.objects%ROWTYPE; path text; name text; mime text; size_bytes bigint; fingerprint text;
 paths text[]:='{}'; expected jsonb; linked jsonb; fid uuid; updated_files integer;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Update attachment edit denied' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR jsonb_typeof(p_files) IS DISTINCT FROM 'array' OR jsonb_array_length(p_files) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Invalid update attachment batch' USING ERRCODE='22023'; END IF;
 IF p_rich_content IS NOT NULL THEN
  cleaned:=private.wm_board_update_rich_body_v1(p_rich_content);
  IF p_body IS DISTINCT FROM cleaned THEN RAISE EXCEPTION 'Formatted update and body differ' USING ERRCODE='22023'; END IF;
 ELSE
  cleaned:=btrim(coalesce(p_body,''));
  IF cleaned !~ '[^[:space:]]' THEN cleaned:='Attached files ('||jsonb_array_length(p_files)::text||')'; END IF;
  IF char_length(cleaned)>5000 THEN RAISE EXCEPTION 'Update must contain at most 5000 characters' USING ERRCODE='22023'; END IF;
 END IF;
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
 SELECT jsonb_agg(value ORDER BY value->>'storagePath') INTO expected FROM jsonb_array_elements(p_files);
 -- Same advisory and record locks as the signed item-update writer.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 SELECT group_id INTO g FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Update attachment edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=g AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND OR private.wm_r143c_hidden_v1(g) THEN RAISE EXCEPTION 'Update attachment edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND group_id=g AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Update attachment edit denied' USING ERRCODE='42501'; END IF;
 -- Stable request identity reconciles a lost response without another post or audit.
 SELECT * INTO u FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id AND created_by=actor AND client_request_id=p_request_id FOR UPDATE;
 IF FOUND THEN
  SELECT coalesce(jsonb_agg(value-'id' ORDER BY value->>'storagePath'),'[]'::jsonb) INTO linked
   FROM jsonb_array_elements(private.wm_board_update_attachment_rows_v1(p_board_id,p_item_id,u.id));
  IF u.body IS DISTINCT FROM cleaned OR u.rich_content IS DISTINCT FROM p_rich_content OR linked IS DISTINCT FROM expected THEN
   RAISE EXCEPTION 'Update request already used with different content; reopen item' USING ERRCODE='40001';
  END IF;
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
  INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,rich_content,client_request_id)
   VALUES(p_board_id,p_item_id,cleaned,actor,p_rich_content,p_request_id) RETURNING * INTO u;
  FOR f IN SELECT value FROM jsonb_array_elements(expected) LOOP
   fid:=public.wm_register_board_item_file(p_item_id,f->>'storagePath',f->>'fileName',f->>'mimeType',(f->>'sizeBytes')::bigint);
   UPDATE public.work_board_item_files SET update_id=u.id,attachment_sha256=f->>'sha256'
    WHERE id=fid AND board_id=p_board_id AND item_id=p_item_id AND created_by=actor AND storage_path=f->>'storagePath' AND update_id IS NULL;
   GET DIAGNOSTICS updated_files=ROW_COUNT;
   IF updated_files<>1 THEN RAISE EXCEPTION 'Attachment registration scope changed' USING ERRCODE='40001'; END IF;
  END LOOP;
  UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g;
  UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=p_board_id;
  PERFORM public.work_board_log(p_board_id,'item.update_added','Update posted','item',p_item_id::text,jsonb_build_object('update_id',u.id,'attachments',jsonb_array_length(expected)));
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'body',u.body,
 'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content,
 'attachments',private.wm_board_update_attachment_rows_v1(p_board_id,p_item_id,u.id));
END $$;

-- Only lists owned, unregistered paths for a specific abandoned request. No
-- destructive cleanup is performed by this RPC; existing Storage policy applies.
CREATE FUNCTION public.wm_board_update_pending_files_v1(p_board_id uuid,p_item_id uuid,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_request_id IS NULL OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE
   THEN RAISE EXCEPTION 'Pending attachment scope denied' USING ERRCODE='42501'; END IF;
 -- Serialize this read with the post transaction. An uncertain network response
 -- is never grounds to remove an object that may already be linked.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE
   OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id))
   THEN RAISE EXCEPTION 'Pending attachment scope denied' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id AND created_by=auth.uid() AND client_request_id=p_request_id)
   THEN RETURN '[]'::jsonb; END IF;
 RETURN coalesce((SELECT jsonb_agg(o.name ORDER BY o.name) FROM storage.objects o
 WHERE o.bucket_id='work-board-files' AND o.owner_id=auth.uid()::text
 AND o.name ~ ('^'||p_board_id::text||'/'||p_item_id::text||'/update-'||p_request_id::text||'-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
 AND NOT EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=o.name)),'[]'::jsonb);
END $$;

CREATE FUNCTION public.wm_board_item_updates_page_v3(
 p_board_id uuid,p_item_id uuid,p_before_at timestamptz,p_before_id bigint
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean; total bigint;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE
    OR NOT EXISTS(SELECT 1 FROM public.work_board_items i
      WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL
      AND NOT private.wm_r143c_hidden_v1(i.group_id)) THEN
  RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501';
 END IF;
 IF (p_before_at IS NULL)<>(p_before_id IS NULL) OR p_before_id<=0
    OR (p_before_at IS NOT NULL AND NOT isfinite(p_before_at)) THEN
  RAISE EXCEPTION 'Invalid update cursor' USING ERRCODE='22023';
 END IF;
 WITH window_rows AS (
  SELECT id,body,created_by,created_at,updated_at,rich_content FROM public.work_board_item_updates
  WHERE board_id=p_board_id AND item_id=p_item_id
    AND (p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id))
  ORDER BY created_at DESC,id DESC LIMIT 51
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
    'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content,'attachments',private.wm_board_update_attachment_rows_v1(p_board_id,p_item_id,u.id))
    ORDER BY u.created_at DESC,u.id DESC),'[]'::jsonb),
    (SELECT count(*)>50 FROM window_rows)
 INTO rows,more
 FROM (SELECT * FROM window_rows ORDER BY created_at DESC,id DESC LIMIT 50) u;
 SELECT count(*) INTO total FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
  'canPost',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,
  'richEnabled',true,'attachmentsEnabled',true,'hasMore',more,'totalCount',total::text,'updates',rows);
END $$;

REVOKE ALL ON FUNCTION public.wm_board_item_update_post_files_v1(uuid,uuid,text,jsonb,uuid,jsonb),
 public.wm_board_update_pending_files_v1(uuid,uuid,uuid),public.wm_board_item_updates_page_v3(uuid,uuid,timestamptz,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_update_post_files_v1(uuid,uuid,text,jsonb,uuid,jsonb),
 public.wm_board_update_pending_files_v1(uuid,uuid,uuid),public.wm_board_item_updates_page_v3(uuid,uuid,timestamptz,bigint) TO authenticated;
