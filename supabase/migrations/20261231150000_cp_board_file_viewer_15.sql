-- CP-BOARD-FILE-VIEWER-15
-- Files column viewer: comments on a file, versions, a description, and what the
-- gallery shows. Files stay where they are, in the board's private folder; the
-- cell keeps the current version. Safe to run twice.
BEGIN;
SET LOCAL lock_timeout='10s';

-- Every version of a file, once a second one was uploaded. No key to the row on
-- purpose: moving or duplicating rows must not depend on this list.
CREATE TABLE IF NOT EXISTS private.wm_board_column_file_versions_v1 (
 file_id uuid PRIMARY KEY,
 root_id uuid NOT NULL,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 version_no integer NOT NULL CHECK (version_no BETWEEN 1 AND 100),
 storage_path text NOT NULL,
 file_name text NOT NULL,
 mime_type text NOT NULL,
 size_bytes bigint NOT NULL,
 uploaded_by uuid,
 uploaded_at timestamptz NOT NULL,
 UNIQUE (root_id,version_no)
);
CREATE INDEX IF NOT EXISTS wm_board_column_file_versions_board ON private.wm_board_column_file_versions_v1(board_id);
CREATE TABLE IF NOT EXISTS private.wm_board_column_file_notes_v1 (
 root_id uuid PRIMARY KEY,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 2000),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS wm_board_column_file_notes_board ON private.wm_board_column_file_notes_v1(board_id);
ALTER TABLE private.wm_board_column_file_versions_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_column_file_notes_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_column_file_versions_v1,private.wm_board_column_file_notes_v1 FROM PUBLIC,anon,authenticated;

-- A file of a Files column on this board, as a cell or its version list describes it.
-- p_item is the row the file was uploaded to, which is part of its path.
CREATE OR REPLACE FUNCTION private.wm_board_column_file_v1(p_board uuid,p_item uuid,p_file uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT x.f FROM (
  SELECT f.value AS f,0 AS o FROM public.work_board_columns c JOIN public.work_board_item_values v ON v.column_id=c.id
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.value)='array' THEN v.value ELSE '[]'::jsonb END) f(value)
  WHERE c.board_id=p_board AND c.data_type='files' AND v.value @> jsonb_build_array(jsonb_build_object('id',p_file::text)) AND f.value->>'id'=p_file::text
  UNION ALL
  SELECT jsonb_build_object('id',r.file_id,'path',r.storage_path,'name',r.file_name,'mime',r.mime_type,'size',r.size_bytes,
   'uploaded_by',r.uploaded_by,'uploaded_at',r.uploaded_at),1
  FROM private.wm_board_column_file_versions_v1 r WHERE r.file_id=p_file AND r.board_id=p_board
 ) x WHERE split_part(x.f->>'path','/',1)=p_board::text AND split_part(x.f->>'path','/',2)=p_item::text ORDER BY x.o LIMIT 1
$function$;

-- Comments use the same threads as files attached to a row. The file joins that
-- list when the first comment is written.
CREATE OR REPLACE FUNCTION private.wm_board_column_file_register_v1(p_board uuid,p_item uuid,p_file uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE f jsonb; author uuid;
BEGIN
 IF EXISTS(SELECT 1 FROM public.work_board_item_files w WHERE w.id=p_file) THEN RETURN; END IF;
 f:=private.wm_board_column_file_v1(p_board,p_item,p_file);
 IF f IS NULL THEN RETURN; END IF;
 SELECT p.id INTO author FROM public.profiles p WHERE p.id=(f->>'uploaded_by')::uuid;
 INSERT INTO public.work_board_item_files(id,board_id,item_id,storage_path,file_name,mime_type,size_bytes,created_by,created_at)
 VALUES(p_file,p_board,p_item,f->>'path',f->>'name',f->>'mime',(f->>'size')::bigint,coalesce(author,auth.uid()),coalesce((f->>'uploaded_at')::timestamptz,now()))
 ON CONFLICT DO NOTHING;
END $function$;

CREATE OR REPLACE FUNCTION private.wm_board_file_comment_scope_v1(p_board uuid, p_item uuid, p_file uuid, p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT auth.uid() IS NOT NULL AND private.wm_r142_ordinary_board_v1(p_board,p_permission) IS TRUE
 AND EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item AND i.board_id=p_board
  AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id))
 AND (EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.id=p_file AND f.board_id=p_board AND f.item_id=p_item)
  OR private.wm_board_column_file_v1(p_board,p_item,p_file) IS NOT NULL);
$function$;

DO $patch$
DECLARE src text; old_text text;
BEGIN
 src:=replace(pg_get_functiondef('public.wm_board_file_comment_mutate_v2(uuid,uuid,uuid,uuid,text,jsonb)'::regprocedure),E'\r','');
 IF position('wm_board_column_file_register_v1' in src)=0 THEN
  old_text:='PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,''edit'');';
  IF (length(src)-length(replace(src,old_text,'')))/length(old_text)<>1 THEN
   RAISE EXCEPTION 'wm_board_file_comment_mutate_v2 is not the version this change was written for'; END IF;
  EXECUTE replace(src,old_text,old_text||' PERFORM private.wm_board_column_file_register_v1(p_board_id,p_item_id,p_file_id);');
 END IF;
END $patch$;

-- Every file in the Files columns of one row, in the order the board shows them.
CREATE OR REPLACE FUNCTION public.wm_board_column_files_read_v1(p_board_id uuid,p_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE files jsonb; ids uuid[];
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id
  AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)) THEN
  RAISE EXCEPTION 'Item files view denied' USING ERRCODE='42501'; END IF;
 WITH entries AS (
  SELECT c.id AS column_id,c.name AS column_name,c.position,f.value AS f,f.ordinality AS ord,(f.value->>'id')::uuid AS file_id
  FROM public.work_board_columns c JOIN public.work_board_item_values v ON v.column_id=c.id AND v.item_id=p_item_id
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.value)='array' THEN v.value ELSE '[]'::jsonb END) WITH ORDINALITY f(value,ordinality)
  WHERE c.board_id=p_board_id AND c.data_type='files'
 ),known AS (
  SELECT e.*,coalesce(r.root_id,e.file_id) AS root_id,coalesce(r.version_no,1) AS version_no
  FROM entries e LEFT JOIN private.wm_board_column_file_versions_v1 r ON r.file_id=e.file_id AND r.board_id=p_board_id
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',k.file_id,'path',k.f->>'path','name',k.f->>'name','size',(k.f->>'size')::bigint,'mime',k.f->>'mime',
   'uploadedAt',(k.f->>'uploaded_at')::timestamptz,'uploadedBy',k.f->>'uploaded_by','columnId',k.column_id,'columnName',k.column_name,
   'version',k.version_no,'description',coalesce(n.description,''),
   'comments',(SELECT count(*) FROM private.wm_board_file_comments_v1 m WHERE m.file_id=k.file_id AND m.parent_id IS NULL AND m.deleted_at IS NULL),
   'versions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.file_id,'path',r.storage_path,'name',r.file_name,'size',r.size_bytes,'mime',r.mime_type,
     'uploadedAt',r.uploaded_at,'uploadedBy',r.uploaded_by,'version',r.version_no,
     'comments',(SELECT count(*) FROM private.wm_board_file_comments_v1 m WHERE m.file_id=r.file_id AND m.parent_id IS NULL AND m.deleted_at IS NULL)) ORDER BY r.version_no DESC)
    FROM private.wm_board_column_file_versions_v1 r WHERE r.root_id=k.root_id AND r.board_id=p_board_id AND r.version_no<k.version_no),'[]'::jsonb))
   ORDER BY k.position,k.column_id,k.ord),'[]'::jsonb) INTO files
 FROM known k LEFT JOIN private.wm_board_column_file_notes_v1 n ON n.root_id=k.root_id AND n.board_id=p_board_id;
 SELECT array_agg(DISTINCT x::uuid) INTO ids FROM (
  SELECT f->>'uploadedBy' AS x FROM jsonb_array_elements(files) f
  UNION SELECT r->>'uploadedBy' FROM jsonb_array_elements(files) f,jsonb_array_elements(f->'versions') r) s WHERE x IS NOT NULL;
 RETURN jsonb_build_object('contract','wm-board-column-files-v1','boardId',p_board_id,'itemId',p_item_id,
  'canEdit',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,'files',files,
  'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(nullif(btrim(p.display_name),''),'Board member'),'avatarPath',p.avatar_path))
   FROM public.profiles p WHERE p.id=ANY(ids)),'[]'::jsonb));
END $function$;

-- A new version takes the place of the file in its cell. The earlier one stays in the list.
CREATE OR REPLACE FUNCTION public.wm_board_column_file_version_add_v1(p_board_id uuid,p_item_id uuid,p_column_id uuid,p_file_id uuid,p_file jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); cell jsonb; at integer; old_file jsonb; new_id uuid; new_file jsonb; root uuid; latest integer;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Board edit access denied' USING ERRCODE='42501'; END IF;
 IF p_file_id IS NULL OR jsonb_typeof(p_file) IS DISTINCT FROM 'object' OR octet_length(p_file::text)>4000 THEN
  RAISE EXCEPTION 'Invalid file version' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This row is no longer available' USING ERRCODE='P0002'; END IF;
 SELECT v.value INTO cell FROM public.work_board_item_values v JOIN public.work_board_columns c ON c.id=v.column_id
 WHERE v.item_id=p_item_id AND v.column_id=p_column_id AND c.board_id=p_board_id AND c.data_type='files';
 SELECT (f.ordinality-1)::integer,f.value INTO at,old_file
 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(cell)='array' THEN cell ELSE '[]'::jsonb END) WITH ORDINALITY f(value,ordinality) WHERE f.value->>'id'=p_file_id::text;
 new_id:=(p_file->>'id')::uuid;
 -- The same upload sent again after a lost answer.
 IF at IS NULL AND EXISTS(SELECT 1 FROM private.wm_board_column_file_versions_v1 r WHERE r.file_id=new_id AND r.board_id=p_board_id AND r.uploaded_by=actor)
  AND cell @> jsonb_build_array(jsonb_build_object('id',new_id::text)) THEN RETURN jsonb_build_object('fileId',new_id,'value',cell); END IF;
 IF at IS NULL THEN RAISE EXCEPTION 'This file changed or was removed. Close it and open it again.' USING ERRCODE='PT409'; END IF;
 IF new_id=p_file_id OR EXISTS(SELECT 1 FROM private.wm_board_column_file_versions_v1 r WHERE r.file_id=new_id)
  OR p_file->>'path' IS DISTINCT FROM p_board_id::text||'/'||p_item_id::text||'/file-'||p_column_id::text||'-'||new_id::text THEN
  RAISE EXCEPTION 'Invalid file version' USING ERRCODE='22023'; END IF;
 SELECT r.root_id INTO root FROM private.wm_board_column_file_versions_v1 r WHERE r.file_id=p_file_id AND r.board_id=p_board_id;
 IF root IS NULL THEN
  root:=p_file_id;
  INSERT INTO private.wm_board_column_file_versions_v1(file_id,root_id,board_id,version_no,storage_path,file_name,mime_type,size_bytes,uploaded_by,uploaded_at)
  VALUES(p_file_id,root,p_board_id,1,old_file->>'path',old_file->>'name',old_file->>'mime',(old_file->>'size')::bigint,(old_file->>'uploaded_by')::uuid,(old_file->>'uploaded_at')::timestamptz);
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(root::text,15));
 SELECT max(r.version_no) INTO latest FROM private.wm_board_column_file_versions_v1 r WHERE r.root_id=root;
 IF latest>=100 THEN RAISE EXCEPTION 'A file can have at most 100 versions' USING ERRCODE='22023'; END IF;
 -- The cell keeps every one of its own checks: edit rights, upload, size, type and history.
 PERFORM public.wm_set_board_cell_if_current(p_item_id,p_column_id,
  jsonb_set(cell,ARRAY[at::text],jsonb_build_object('id',new_id,'path',p_file->>'path','name',p_file->>'name','size',p_file->'size','mime',p_file->>'mime',
   'uploaded_at',clock_timestamp(),'uploaded_by',actor)),cell);
 SELECT v.value INTO cell FROM public.work_board_item_values v WHERE v.item_id=p_item_id AND v.column_id=p_column_id;
 new_file:=cell->at;
 IF new_file->>'id' IS DISTINCT FROM new_id::text THEN RAISE EXCEPTION 'The new version could not be saved' USING ERRCODE='55000'; END IF;
 INSERT INTO private.wm_board_column_file_versions_v1(file_id,root_id,board_id,version_no,storage_path,file_name,mime_type,size_bytes,uploaded_by,uploaded_at)
 VALUES(new_id,root,p_board_id,latest+1,new_file->>'path',new_file->>'name',new_file->>'mime',(new_file->>'size')::bigint,actor,(new_file->>'uploaded_at')::timestamptz);
 RETURN jsonb_build_object('fileId',new_id,'value',cell);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_column_file_note_set_v1(p_board_id uuid,p_item_id uuid,p_file_id uuid,p_description text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE root uuid; note text:=btrim(coalesce(p_description,''),E' \t\r\n');
BEGIN
 IF private.wm_board_file_comment_scope_v1(p_board_id,p_item_id,p_file_id,'edit') IS DISTINCT FROM true
  OR private.wm_board_column_file_v1(p_board_id,p_item_id,p_file_id) IS NULL THEN RAISE EXCEPTION 'File edit access denied' USING ERRCODE='42501'; END IF;
 IF char_length(note)>2000 THEN RAISE EXCEPTION 'A description can have at most 2,000 characters' USING ERRCODE='22023'; END IF;
 SELECT r.root_id INTO root FROM private.wm_board_column_file_versions_v1 r WHERE r.file_id=p_file_id AND r.board_id=p_board_id;
 root:=coalesce(root,p_file_id);
 IF note='' THEN DELETE FROM private.wm_board_column_file_notes_v1 WHERE root_id=root AND board_id=p_board_id;
 ELSE INSERT INTO private.wm_board_column_file_notes_v1(root_id,board_id,description,updated_by) VALUES(root,p_board_id,note,auth.uid())
  ON CONFLICT(root_id) DO UPDATE SET description=EXCLUDED.description,updated_by=EXCLUDED.updated_by,updated_at=clock_timestamp()
  WHERE private.wm_board_column_file_notes_v1.board_id=EXCLUDED.board_id; END IF;
 RETURN jsonb_build_object('fileId',p_file_id,'description',note);
END $function$;

-- After a file left its last cell: forget its comments, versions and description,
-- and say which stored versions can be removed too.
CREATE OR REPLACE FUNCTION public.wm_board_column_file_forget_v1(p_board_id uuid,p_item_id uuid,p_file_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE root uuid; ids uuid[]; paths jsonb;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM true
  OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL) THEN
  RAISE EXCEPTION 'Board edit access denied' USING ERRCODE='42501'; END IF;
 SELECT r.root_id INTO root FROM private.wm_board_column_file_versions_v1 r WHERE r.file_id=p_file_id AND r.board_id=p_board_id;
 SELECT coalesce(array_agg(r.file_id),'{}'::uuid[])||p_file_id INTO ids FROM private.wm_board_column_file_versions_v1 r WHERE r.root_id=root AND r.board_id=p_board_id;
 IF EXISTS(SELECT 1 FROM public.work_board_columns c JOIN public.work_board_item_values v ON v.column_id=c.id
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.value)='array' THEN v.value ELSE '[]'::jsonb END) f(value)
  WHERE c.board_id=p_board_id AND c.data_type='files' AND f.value->>'id'=ANY(ids::text[])) THEN
  RETURN jsonb_build_object('fileId',p_file_id,'removed',false,'paths','[]'::jsonb); END IF;
 SELECT coalesce(jsonb_agg(r.storage_path),'[]'::jsonb) INTO paths FROM private.wm_board_column_file_versions_v1 r WHERE r.root_id=root AND r.board_id=p_board_id;
 DELETE FROM public.work_board_item_files w WHERE w.board_id=p_board_id AND w.id=ANY(ids) AND w.storage_path LIKE p_board_id::text||'/%/file-%';
 DELETE FROM private.wm_board_column_file_notes_v1 WHERE root_id=coalesce(root,p_file_id) AND board_id=p_board_id;
 DELETE FROM private.wm_board_column_file_versions_v1 WHERE root_id=root AND board_id=p_board_id;
 RETURN jsonb_build_object('fileId',p_file_id,'removed',true,'paths',paths);
END $function$;

REVOKE ALL ON FUNCTION private.wm_board_column_file_v1(uuid,uuid,uuid),private.wm_board_column_file_register_v1(uuid,uuid,uuid),
 private.wm_board_file_comment_scope_v1(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_column_files_read_v1(uuid,uuid),public.wm_board_column_file_version_add_v1(uuid,uuid,uuid,uuid,jsonb),
 public.wm_board_column_file_note_set_v1(uuid,uuid,uuid,text),public.wm_board_column_file_forget_v1(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_column_files_read_v1(uuid,uuid),public.wm_board_column_file_version_add_v1(uuid,uuid,uuid,uuid,jsonb),
 public.wm_board_column_file_note_set_v1(uuid,uuid,uuid,text),public.wm_board_column_file_forget_v1(uuid,uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
