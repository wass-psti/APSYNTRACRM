-- M10B: signed item Files and Activity Log, using existing item files, events,
-- ordinary Board permissions, Storage bucket and file registration/audit writer.
-- Staging candidate only; no tables, roles, policy or scheduler changes.
CREATE FUNCTION public.wm_board_item_workspace_v2(p_board_id uuid,p_item_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id
  AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)) THEN
  RAISE EXCEPTION 'Item workspace view denied' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
  'canAttach',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,
  'files',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',f.id,'file_name',f.file_name,'mime_type',f.mime_type,'size_bytes',f.size_bytes,'storage_path',f.storage_path,
   'created_at',f.created_at,'author_name',coalesce(nullif(p.display_name,''),'Board member'),
   'sha256',f.attachment_sha256,'update_id',u.id::text,'reply_id',f.reply_id
  ) ORDER BY f.created_at DESC,f.id DESC)
  FROM public.work_board_item_files f LEFT JOIN public.profiles p ON p.id=f.created_by
  LEFT JOIN private.wm_board_update_replies_v1 r ON r.id=f.reply_id
  LEFT JOIN public.work_board_item_updates u ON u.id=coalesce(f.update_id,r.update_id) AND u.board_id=f.board_id AND u.item_id=f.item_id
  WHERE f.board_id=p_board_id AND f.item_id=p_item_id),'[]'::jsonb),
  'activity',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id::text,'event_type',e.event_type,'message',e.message,
   'created_at',e.created_at,'actor_id',e.actor_id,'actor_name',coalesce(nullif(p.display_name,''),'Board member'),
   'column_name',CASE WHEN e.event_type='item.cell_updated' AND jsonb_typeof(e.payload->'column_name')='string'
     THEN left(e.payload->>'column_name',240) ELSE NULL END,
   'group_name',CASE WHEN jsonb_typeof(e.payload->'group_name')='string' THEN left(e.payload->>'group_name',240) ELSE NULL END
  ) ORDER BY e.created_at DESC,e.id DESC)
  FROM public.work_board_events e LEFT JOIN public.profiles p ON p.id=e.actor_id
  WHERE e.board_id=p_board_id AND e.entity_type='item' AND e.entity_id=p_item_id::text),'[]'::jsonb));
END $$;

-- One logical write per selected batch; immutable paths belong to a single
-- request. A replay only returns the existing identical standalone files.
CREATE FUNCTION public.wm_board_item_upload_files_v1(p_board_id uuid,p_item_id uuid,p_request_id uuid,p_files jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); g uuid; f jsonb; existing public.work_board_item_files%ROWTYPE;
 object_row storage.objects%ROWTYPE; paths text[]:='{}'; path text; name text; mime text; size_bytes bigint;
 fingerprint text; fid uuid; registered_count bigint; rows jsonb; prefix text;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Item file edit denied' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR jsonb_typeof(p_files) IS DISTINCT FROM 'array' OR jsonb_array_length(p_files) NOT BETWEEN 1 AND 20 THEN
  RAISE EXCEPTION 'Invalid item file batch' USING ERRCODE='22023'; END IF;
 prefix:=p_board_id::text||'/'||p_item_id::text||'/update-'||p_request_id::text||'-';
 FOR f IN SELECT value FROM jsonb_array_elements(p_files) LOOP
  IF NOT private.wm_board_update_rich_keys_v1(f,ARRAY['storagePath','fileName','mimeType','sizeBytes','sha256'])
   OR jsonb_typeof(f->'storagePath') IS DISTINCT FROM 'string' OR jsonb_typeof(f->'fileName') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'mimeType') IS DISTINCT FROM 'string' OR jsonb_typeof(f->'sizeBytes') IS DISTINCT FROM 'number'
   OR jsonb_typeof(f->'sha256') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid file receipt' USING ERRCODE='22023'; END IF;
  path:=f->>'storagePath';name:=f->>'fileName';mime:=f->>'mimeType';fingerprint:=f->>'sha256';
  IF path !~ ('^'||prefix||'[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
   OR path=ANY(paths) OR char_length(name) NOT BETWEEN 1 AND 240 OR name IS DISTINCT FROM btrim(name) OR name ~ '[[:cntrl:]]'
   OR char_length(mime)>160 OR mime !~ '^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$'
   OR f->>'sizeBytes' !~ '^(0|[1-9][0-9]{0,7})$' OR fingerprint !~ '^[a-f0-9]{64}$' THEN
   RAISE EXCEPTION 'Invalid file receipt' USING ERRCODE='22023'; END IF;
  IF (f->>'sizeBytes')::bigint>20971520 THEN RAISE EXCEPTION 'Files must be 20 MB or smaller' USING ERRCODE='22023'; END IF;
  paths:=array_append(paths,path);
 END LOOP;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 SELECT group_id INTO g FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item file edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=g AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND OR private.wm_r143c_hidden_v1(g) THEN RAISE EXCEPTION 'Item file edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND group_id=g AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Item file edit denied' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO registered_count FROM public.work_board_item_files w WHERE w.board_id=p_board_id AND w.item_id=p_item_id
 AND left(w.storage_path,length(prefix))=prefix;
 IF registered_count<>0 AND registered_count<>cardinality(paths) THEN
  RAISE EXCEPTION 'File request already used with a different batch' USING ERRCODE='40001'; END IF;
 FOR f IN SELECT value FROM jsonb_array_elements(p_files) LOOP
  path:=f->>'storagePath';name:=f->>'fileName';mime:=f->>'mimeType';size_bytes:=(f->>'sizeBytes')::bigint;fingerprint:=f->>'sha256';
  SELECT o.* INTO object_row FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.name=path FOR SHARE;
  IF NOT FOUND OR object_row.owner_id IS DISTINCT FROM actor::text OR coalesce(object_row.metadata->>'mimetype','')<>mime
   OR coalesce(object_row.metadata->>'size','') !~ '^[0-9]{1,12}$' OR (object_row.metadata->>'size')::bigint<>size_bytes THEN
   RAISE EXCEPTION 'Uploaded file unavailable or differs from metadata' USING ERRCODE='42501'; END IF;
  SELECT w.* INTO existing FROM public.work_board_item_files w WHERE w.storage_path=path FOR UPDATE;
  IF FOUND THEN
   IF registered_count=0 OR existing.board_id IS DISTINCT FROM p_board_id OR existing.item_id IS DISTINCT FROM p_item_id
    OR existing.created_by IS DISTINCT FROM actor OR existing.update_id IS NOT NULL OR existing.reply_id IS NOT NULL
    OR existing.file_name IS DISTINCT FROM name OR existing.mime_type IS DISTINCT FROM mime
    OR existing.size_bytes IS DISTINCT FROM size_bytes OR existing.attachment_sha256 IS DISTINCT FROM fingerprint THEN
    RAISE EXCEPTION 'File request already used with different content' USING ERRCODE='40001'; END IF;
  ELSE
   IF registered_count<>0 THEN RAISE EXCEPTION 'File request already used with different content' USING ERRCODE='40001'; END IF;
   fid:=public.wm_register_board_item_file(p_item_id,path,name,mime,size_bytes);
   UPDATE public.work_board_item_files w SET attachment_sha256=fingerprint WHERE w.id=fid AND w.board_id=p_board_id
    AND w.item_id=p_item_id AND w.created_by=actor AND w.storage_path=path AND w.update_id IS NULL AND w.reply_id IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'File registration scope changed' USING ERRCODE='40001'; END IF;
  END IF;
 END LOOP;
 SELECT jsonb_agg(jsonb_build_object('id',w.id,'fileName',w.file_name,'mimeType',w.mime_type,'sizeBytes',w.size_bytes,
  'storagePath',w.storage_path,'sha256',w.attachment_sha256) ORDER BY w.storage_path) INTO rows
 FROM public.work_board_item_files w WHERE w.board_id=p_board_id AND w.item_id=p_item_id AND w.storage_path=ANY(paths);
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'files',rows);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_item_workspace_v2(uuid,uuid),public.wm_board_item_upload_files_v1(uuid,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_workspace_v2(uuid,uuid),public.wm_board_item_upload_files_v1(uuid,uuid,uuid,jsonb) TO authenticated;
