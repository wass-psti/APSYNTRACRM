-- CP-BOARD-VIEWS-12: table views of one board, and complete subitems.
-- Additive. Existing boards, items, subitems and saved views keep their data.
-- Safe to run again.
BEGIN;
DO $check$
BEGIN
 IF to_regclass('public.work_board_views') IS NULL OR to_regclass('private.wm_board_subitems_v1') IS NULL
  OR to_regprocedure('private.wm_r142_ordinary_board_v1(uuid,text)') IS NULL
  OR to_regprocedure('private.wm_subitem_scope_v1(uuid,uuid,text)') IS NULL
  OR to_regprocedure('private.wm_status_board_has_hidden_v1(uuid)') IS NULL
  OR to_regprocedure('public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb)') IS NULL
  OR to_regprocedure('public.wm_create_board_starter_v1(text,text,text)') IS NULL THEN
  RAISE EXCEPTION 'CP-BOARD-VIEWS-12 needs saved views, subitems and starter boards first';
 END IF;
END $check$;

-- 1. Table views. ----------------------------------------------------------
-- A view is another way to look at the same rows and columns: its own sort,
-- filter, hidden columns, column order and grouping. It never holds data.
ALTER TABLE public.work_board_views ADD COLUMN IF NOT EXISTS is_main boolean NOT NULL DEFAULT false;
ALTER TABLE public.work_board_views ADD COLUMN IF NOT EXISTS config jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS work_board_views_one_main_idx ON public.work_board_views(board_id) WHERE is_main;

-- Tab order and hidden tabs affect only the person who set them.
CREATE TABLE IF NOT EXISTS private.wm_board_view_prefs_v1 (
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 view_order jsonb NOT NULL DEFAULT '[]'::jsonb,
 hidden jsonb NOT NULL DEFAULT '[]'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (board_id,user_id)
);
ALTER TABLE private.wm_board_view_prefs_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_view_prefs_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.wm_board_views_read_v2(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE restricted boolean; rows jsonb; pref private.wm_board_view_prefs_v1%ROWTYPE;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Board view denied' USING ERRCODE='42501'; END IF;
 -- A saved filter can name a column this person may not see.
 restricted:=private.wm_status_board_has_hidden_v1(p_board_id) IS TRUE;
 IF restricted THEN rows:='[]'::jsonb; ELSE
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'is_main',v.is_main,'filters',v.filters,'sort',v.sort,
   'config',v.config,'position',v.position,'created_at',v.created_at,'updated_at',v.updated_at,
   'created_by',v.created_by,'creator_name',p.display_name,'creator_avatar',p.avatar_path) ORDER BY v.position,v.created_at,v.id),'[]'::jsonb)
  INTO rows FROM public.work_board_views v LEFT JOIN public.profiles p ON p.id=v.created_by WHERE v.board_id=p_board_id;
 END IF;
 SELECT * INTO pref FROM private.wm_board_view_prefs_v1 WHERE board_id=p_board_id AND user_id=auth.uid();
 RETURN jsonb_build_object('board_id',p_board_id,'views',rows,
  'editable',NOT restricted AND private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,
  'order',coalesce(pref.view_order,'[]'::jsonb),'hidden',coalesce(pref.hidden,'[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_view_mutate_v2(p_board_id uuid,p_action text,p_view_id uuid,p_expected_updated_at timestamptz,p_patch jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v public.work_board_views%ROWTYPE; base text; chosen text; n integer:=1; target uuid; actor uuid:=auth.uid(); patch jsonb:=coalesce(p_patch,'{}'::jsonb);
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE OR private.wm_status_board_has_hidden_v1(p_board_id) IS TRUE THEN
  RAISE EXCEPTION 'Board edit access denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('create','duplicate','rename','save','save_main','delete') OR jsonb_typeof(patch)<>'object'
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(patch) k WHERE k NOT IN ('name','filters','sort','config'))
  OR (patch?'filters' AND jsonb_typeof(patch->'filters')<>'object') OR (patch?'sort' AND jsonb_typeof(patch->'sort')<>'array')
  OR (patch?'config' AND jsonb_typeof(patch->'config')<>'object') OR pg_catalog.octet_length(patch::text)>65536 THEN
  RAISE EXCEPTION 'Invalid view request' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_board_id::text,0));
 IF p_action IN ('duplicate','rename','save','delete') THEN
  SELECT * INTO v FROM public.work_board_views WHERE id=p_view_id AND board_id=p_board_id AND NOT is_main FOR UPDATE;
  IF v.id IS NULL THEN RAISE EXCEPTION 'This view is no longer on the board' USING ERRCODE='P0002'; END IF;
  IF p_action<>'duplicate' AND v.updated_at IS DISTINCT FROM p_expected_updated_at THEN
   RAISE EXCEPTION 'Someone changed this view. Reload the board.' USING ERRCODE='40001'; END IF;
 END IF;
 IF p_action IN ('create','duplicate') THEN
  IF (SELECT count(*) FROM public.work_board_views WHERE board_id=p_board_id AND NOT is_main)>=40 THEN
   RAISE EXCEPTION 'A board can hold at most 40 views' USING ERRCODE='22023'; END IF;
  base:=left(btrim(coalesce(patch->>'name',CASE WHEN p_action='duplicate' THEN v.name||' (copy)' END,'Table')),74);
  IF base='' THEN base:='Table'; END IF;
  chosen:=base;
  WHILE lower(chosen)='main table' OR EXISTS(SELECT 1 FROM public.work_board_views WHERE board_id=p_board_id AND name=chosen) LOOP
   n:=n+1; chosen:=base||' '||n; END LOOP;
  INSERT INTO public.work_board_views(board_id,name,filters,sort,config,position,created_by,updated_by)
  VALUES(p_board_id,chosen,coalesce(patch->'filters',v.filters,'{}'::jsonb),coalesce(patch->'sort',v.sort,'[]'::jsonb),
   coalesce(patch->'config',v.config,'{}'::jsonb),
   (SELECT coalesce(max(position)+1,0) FROM public.work_board_views WHERE board_id=p_board_id),actor,actor) RETURNING id INTO target;
  PERFORM public.work_board_log(p_board_id,'view.created','Board view created','view',target::text,jsonb_build_object('name',chosen));
 ELSIF p_action='rename' THEN
  chosen:=btrim(coalesce(patch->>'name',''));
  IF char_length(chosen) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'A view name must contain 1-80 characters' USING ERRCODE='22023'; END IF;
  IF lower(chosen)='main table' OR EXISTS(SELECT 1 FROM public.work_board_views WHERE board_id=p_board_id AND name=chosen AND id<>v.id) THEN
   RAISE EXCEPTION 'Another view already has this name' USING ERRCODE='22023'; END IF;
  UPDATE public.work_board_views SET name=chosen,updated_by=actor,updated_at=clock_timestamp() WHERE id=v.id RETURNING id INTO target;
  PERFORM public.work_board_log(p_board_id,'view.updated','Board view renamed','view',target::text,jsonb_build_object('name',chosen,'before',v.name));
 ELSIF p_action='save' THEN
  UPDATE public.work_board_views SET filters=coalesce(patch->'filters',v.filters),sort=coalesce(patch->'sort',v.sort),
   config=coalesce(patch->'config',v.config),updated_by=actor,updated_at=clock_timestamp() WHERE id=v.id RETURNING id INTO target;
  PERFORM public.work_board_log(p_board_id,'view.updated','Board view updated','view',target::text,jsonb_build_object('name',v.name));
 ELSIF p_action='save_main' THEN
  -- The main table has no row until its first saved sort, filter or layout.
  SELECT * INTO v FROM public.work_board_views WHERE board_id=p_board_id AND is_main FOR UPDATE;
  IF v.updated_at IS DISTINCT FROM p_expected_updated_at THEN
   RAISE EXCEPTION 'Someone changed this view. Reload the board.' USING ERRCODE='40001'; END IF;
  IF v.id IS NULL THEN
   chosen:='Main table';
   WHILE EXISTS(SELECT 1 FROM public.work_board_views WHERE board_id=p_board_id AND name=chosen) LOOP chosen:=chosen||' '; END LOOP;
   INSERT INTO public.work_board_views(board_id,name,is_main,filters,sort,config,position,created_by,updated_by)
   VALUES(p_board_id,chosen,true,coalesce(patch->'filters','{}'::jsonb),coalesce(patch->'sort','[]'::jsonb),coalesce(patch->'config','{}'::jsonb),0,actor,actor)
   RETURNING id INTO target;
  ELSE
   UPDATE public.work_board_views SET filters=coalesce(patch->'filters',v.filters),sort=coalesce(patch->'sort',v.sort),
    config=coalesce(patch->'config',v.config),updated_by=actor,updated_at=clock_timestamp() WHERE id=v.id RETURNING id INTO target;
  END IF;
  PERFORM public.work_board_log(p_board_id,'view.updated','Board view updated','view',target::text,jsonb_build_object('name','Main table'));
 ELSE
  DELETE FROM public.work_board_views WHERE id=v.id; target:=v.id;
  PERFORM public.work_board_log(p_board_id,'view.deleted','Board view deleted','view',target::text,jsonb_build_object('name',v.name));
 END IF;
 RETURN jsonb_build_object('view_id',target)||public.wm_board_views_read_v2(p_board_id);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_view_prefs_set_v2(p_board_id uuid,p_order jsonb,p_hidden jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE list jsonb;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Board view denied' USING ERRCODE='42501'; END IF;
 FOREACH list IN ARRAY ARRAY[p_order,p_hidden] LOOP
  IF jsonb_typeof(list) IS DISTINCT FROM 'array' OR jsonb_array_length(list)>60 OR EXISTS(SELECT 1 FROM jsonb_array_elements(list) e
   WHERE jsonb_typeof(e)<>'string' OR (e#>>'{}')!~'^(main|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$') THEN
   RAISE EXCEPTION 'Invalid tab order' USING ERRCODE='22023'; END IF;
 END LOOP;
 INSERT INTO private.wm_board_view_prefs_v1(board_id,user_id,view_order,hidden) VALUES(p_board_id,auth.uid(),p_order,p_hidden)
 ON CONFLICT (board_id,user_id) DO UPDATE SET view_order=excluded.view_order,hidden=excluded.hidden,updated_at=clock_timestamp();
END $function$;

-- 2. Subitems. ---------------------------------------------------------------
-- The subitem table's columns and dependants are pinned by the group recovery
-- contract, so extra columns, their values and updates live beside it without
-- a foreign key to it. The trigger below removes them with the subitem.
CREATE TABLE IF NOT EXISTS private.wm_board_subitem_columns_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 key text NOT NULL,
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
 data_type text NOT NULL CHECK (data_type IN ('text','number','status','date','people','checkbox')),
 position integer NOT NULL DEFAULT 0,
 created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz,
 UNIQUE (board_id,key)
);
CREATE TABLE IF NOT EXISTS private.wm_board_subitem_cells_v1 (
 subitem_id uuid PRIMARY KEY,
 cells jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(cells)='object'),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS private.wm_board_subitem_updates_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 subitem_id uuid NOT NULL,
 body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
 created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 edited_at timestamptz
);
CREATE INDEX IF NOT EXISTS wm_board_subitem_updates_v1_idx ON private.wm_board_subitem_updates_v1(subitem_id,created_at DESC,id);
ALTER TABLE private.wm_board_subitem_columns_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_subitem_cells_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_subitem_updates_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_subitem_columns_v1,private.wm_board_subitem_cells_v1,private.wm_board_subitem_updates_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_subitem_extras_cleanup_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 DELETE FROM private.wm_board_subitem_cells_v1 WHERE subitem_id=OLD.id;
 DELETE FROM private.wm_board_subitem_updates_v1 WHERE subitem_id=OLD.id;
 RETURN NULL;
END $function$;
DROP TRIGGER IF EXISTS wm_board_subitem_extras_cleanup ON private.wm_board_subitems_v1;
CREATE TRIGGER wm_board_subitem_extras_cleanup AFTER DELETE ON private.wm_board_subitems_v1
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_subitem_extras_cleanup_v1();

-- New boards start with Status and Date. Boards that already assigned a
-- subitem owner keep their Owner column.
CREATE OR REPLACE FUNCTION private.wm_board_subitem_defaults_v1(p_board_id uuid)
RETURNS TABLE(key text,name text,data_type text,"position" integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 SELECT 'owner'::text,'Owner'::text,'people'::text,0 WHERE EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id
  WHERE i.board_id=p_board_id AND s.owner_id IS NOT NULL)
 UNION ALL SELECT 'status','Status','status',1 UNION ALL SELECT 'date','Date','date',2;
$function$;
CREATE OR REPLACE FUNCTION private.wm_board_subitem_columns_list_v1(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE result jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM private.wm_board_subitem_columns_v1 c WHERE c.board_id=p_board_id) THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('key',c.key,'name',c.name,'data_type',c.data_type) ORDER BY c.position,c.created_at,c.key),'[]'::jsonb)
  INTO result FROM private.wm_board_subitem_columns_v1 c WHERE c.board_id=p_board_id AND c.deleted_at IS NULL;
 ELSE
  SELECT jsonb_agg(jsonb_build_object('key',d.key,'name',d.name,'data_type',d.data_type) ORDER BY d.position)
  INTO result FROM private.wm_board_subitem_defaults_v1(p_board_id) d;
 END IF;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_subitem_columns_mutate_v1(p_board_id uuid,p_action text,p_key text,p_patch jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE actor uuid:=auth.uid(); target text; label text; kind text;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Only a board owner can change subitem columns' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('add','rename','delete','restore') OR jsonb_typeof(p_patch) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid subitem column request' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_board_id::text,0));
 IF NOT EXISTS(SELECT 1 FROM private.wm_board_subitem_columns_v1 c WHERE c.board_id=p_board_id) THEN
  INSERT INTO private.wm_board_subitem_columns_v1(board_id,key,name,data_type,position,created_by)
  SELECT p_board_id,d.key,d.name,d.data_type,d.position,actor FROM private.wm_board_subitem_defaults_v1(p_board_id) d;
 END IF;
 IF p_action='add' THEN
  kind:=p_patch->>'data_type'; label:=btrim(coalesce(p_patch->>'name',''));
  IF kind IS NULL OR kind NOT IN ('text','number','status','date','people','checkbox') OR char_length(label) NOT BETWEEN 1 AND 80 THEN
   RAISE EXCEPTION 'Choose a column type and a name of 1-80 characters' USING ERRCODE='22023'; END IF;
  IF (SELECT count(*) FROM private.wm_board_subitem_columns_v1 c WHERE c.board_id=p_board_id AND c.deleted_at IS NULL)>=20 THEN
   RAISE EXCEPTION 'Subitems can have at most 20 columns' USING ERRCODE='22023'; END IF;
  target:=gen_random_uuid()::text;
  INSERT INTO private.wm_board_subitem_columns_v1(board_id,key,name,data_type,position,created_by)
  VALUES(p_board_id,target,label,kind,(SELECT coalesce(max(c.position)+1,0) FROM private.wm_board_subitem_columns_v1 c WHERE c.board_id=p_board_id),actor);
 ELSIF p_action='rename' THEN
  label:=btrim(coalesce(p_patch->>'name',''));
  IF char_length(label) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'A column name must contain 1-80 characters' USING ERRCODE='22023'; END IF;
  UPDATE private.wm_board_subitem_columns_v1 c SET name=label WHERE c.board_id=p_board_id AND c.key=p_key AND c.deleted_at IS NULL RETURNING c.key,c.name INTO target,label;
 ELSIF p_action='delete' THEN
  -- Values stay stored, so Undo brings the column back complete.
  UPDATE private.wm_board_subitem_columns_v1 c SET deleted_at=clock_timestamp() WHERE c.board_id=p_board_id AND c.key=p_key AND c.deleted_at IS NULL RETURNING c.key,c.name INTO target,label;
 ELSE
  UPDATE private.wm_board_subitem_columns_v1 c SET deleted_at=NULL WHERE c.board_id=p_board_id AND c.key=p_key AND c.deleted_at IS NOT NULL RETURNING c.key,c.name INTO target,label;
 END IF;
 IF target IS NULL THEN RAISE EXCEPTION 'This subitem column changed. Reload the board.' USING ERRCODE='P0002'; END IF;
 PERFORM public.work_board_log(p_board_id,'subitem.column_'||p_action,'Subitem column '||CASE p_action WHEN 'add' THEN 'added' WHEN 'rename' THEN 'renamed' WHEN 'delete' THEN 'deleted' ELSE 'restored' END,
  'column',target,jsonb_build_object('name',label));
 RETURN jsonb_build_object('board_id',p_board_id,'key',target,'columns',private.wm_board_subitem_columns_list_v1(p_board_id));
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_subitems_read_v2(p_board_id uuid,p_parent_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE rows jsonb;
BEGIN
 IF private.wm_subitem_scope_v1(p_board_id,p_parent_id,'view') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitem view denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object('cells',coalesce(c.cells,'{}'::jsonb),
  'update_count',(SELECT count(*) FROM private.wm_board_subitem_updates_v1 u WHERE u.subitem_id=s.id)) ORDER BY s.created_at,s.id),'[]'::jsonb)
 INTO rows FROM private.wm_board_subitems_v1 s LEFT JOIN private.wm_board_subitem_cells_v1 c ON c.subitem_id=s.id
 WHERE s.parent_id=p_parent_id AND s.archived_at IS NULL;
 RETURN jsonb_build_object('board_id',p_board_id,'parent_id',p_parent_id,'items',rows,'columns',private.wm_board_subitem_columns_list_v1(p_board_id),
  'editable',private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS TRUE);
END $function$;

CREATE OR REPLACE FUNCTION private.wm_board_subitem_cells_check_v1(p_board_id uuid,p_cells jsonb)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE cell record; kind text; txt text;
BEGIN
 IF jsonb_typeof(p_cells)<>'object' THEN RAISE EXCEPTION 'Invalid subitem values' USING ERRCODE='22023'; END IF;
 FOR cell IN SELECT e.key,e.value FROM jsonb_each(p_cells) e LOOP
  SELECT c.data_type INTO kind FROM private.wm_board_subitem_columns_v1 c WHERE c.board_id=p_board_id AND c.key=cell.key AND c.deleted_at IS NULL AND c.key NOT IN ('owner','status','date');
  IF kind IS NULL THEN RAISE EXCEPTION 'This subitem column changed. Reload the board.' USING ERRCODE='P0002'; END IF;
  CONTINUE WHEN jsonb_typeof(cell.value)='null';
  txt:=cell.value#>>'{}';
  IF NOT (CASE kind
   WHEN 'text' THEN jsonb_typeof(cell.value)='string' AND char_length(txt) BETWEEN 1 AND 2000
   WHEN 'number' THEN jsonb_typeof(cell.value)='number' AND char_length(txt)<=40
   WHEN 'checkbox' THEN jsonb_typeof(cell.value)='boolean'
   WHEN 'status' THEN jsonb_typeof(cell.value)='string' AND txt IN ('working','done','stuck')
   WHEN 'date' THEN jsonb_typeof(cell.value)='string' AND txt~'^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
   WHEN 'people' THEN jsonb_typeof(cell.value)='string' AND EXISTS(SELECT 1 FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active' WHERE m.board_id=p_board_id AND m.user_id::text=txt)
   ELSE false END) THEN RAISE EXCEPTION 'This value does not fit the column' USING ERRCODE='22023'; END IF;
 END LOOP;
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_subitems_mutate_v2(p_board_id uuid,p_parent_id uuid,p_action text,p_id uuid,p_expected_updated_at timestamptz,p_patch jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE patch jsonb:=coalesce(p_patch,'{}'::jsonb); s private.wm_board_subitems_v1%ROWTYPE; before_ids uuid[]; target uuid;
BEGIN
 IF private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitem edit denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('create','update','duplicate','delete','restore') OR jsonb_typeof(patch)<>'object' THEN
  RAISE EXCEPTION 'Invalid subitem request' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_board_id::text,0));
 IF patch?'cells' THEN PERFORM private.wm_board_subitem_cells_check_v1(p_board_id,patch->'cells'); END IF;
 IF p_action IN ('duplicate','restore') THEN
  SELECT * INTO s FROM private.wm_board_subitems_v1 WHERE id=p_id AND parent_id=p_parent_id AND (archived_at IS NULL)=(p_action='duplicate') FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Subitem changed; reopen before editing' USING ERRCODE='40001'; END IF;
 END IF;
 IF p_action IN ('create','duplicate') THEN
  SELECT array_agg(id) INTO before_ids FROM private.wm_board_subitems_v1 WHERE parent_id=p_parent_id;
  IF p_action='duplicate' THEN
   patch:=jsonb_build_object('title',left(s.title,233)||' (copy)','status',s.status,'due_date',s.due_date,'due_time',s.due_time);
  END IF;
  PERFORM public.wm_board_subitems_mutate_v1(p_board_id,p_parent_id,'create',NULL,NULL,patch-'cells');
  SELECT id INTO target FROM private.wm_board_subitems_v1 WHERE parent_id=p_parent_id AND archived_at IS NULL AND NOT id=ANY(coalesce(before_ids,'{}'::uuid[]));
  IF p_action='duplicate' THEN
   -- The copied owner was already accepted on this board.
   UPDATE private.wm_board_subitems_v1 SET owner_id=s.owner_id WHERE id=target;
   INSERT INTO private.wm_board_subitem_cells_v1(subitem_id,cells) SELECT target,c.cells FROM private.wm_board_subitem_cells_v1 c WHERE c.subitem_id=s.id;
  END IF;
 ELSIF p_action='update' THEN
  PERFORM public.wm_board_subitems_mutate_v1(p_board_id,p_parent_id,'update',p_id,p_expected_updated_at,patch-'cells'); target:=p_id;
 ELSIF p_action='delete' THEN
  PERFORM public.wm_board_subitems_mutate_v1(p_board_id,p_parent_id,'archive',p_id,p_expected_updated_at,'{}'::jsonb);
 ELSE
  IF s.created_by IS DISTINCT FROM auth.uid() AND public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Subitem removal denied' USING ERRCODE='42501'; END IF;
  IF (SELECT count(*) FROM private.wm_board_subitems_v1 WHERE parent_id=p_parent_id AND archived_at IS NULL)>=200 THEN RAISE EXCEPTION 'An item can hold at most 200 subitems' USING ERRCODE='22023'; END IF;
  UPDATE private.wm_board_subitems_v1 SET archived_at=NULL,updated_at=clock_timestamp() WHERE id=s.id;
  PERFORM public.work_board_log(p_board_id,'subitem.restore','Subitem restored','subitem',s.id::text,jsonb_build_object('parent_id',p_parent_id));
  UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
 END IF;
 IF p_action IN ('create','update') AND patch?'cells' THEN
  INSERT INTO private.wm_board_subitem_cells_v1(subitem_id,cells) VALUES(target,jsonb_strip_nulls(patch->'cells'))
  ON CONFLICT (subitem_id) DO UPDATE SET cells=jsonb_strip_nulls(private.wm_board_subitem_cells_v1.cells||(patch->'cells')),updated_at=clock_timestamp();
 END IF;
 RETURN public.wm_board_subitems_read_v2(p_board_id,p_parent_id);
END $function$;

-- The number beside each board name.
CREATE OR REPLACE FUNCTION public.wm_board_subitem_counts_v1(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Board view denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('board_id',p_board_id,'counts',coalesce((SELECT jsonb_object_agg(x.parent_id,x.n) FROM (
  SELECT s.parent_id,count(*) n FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id
  WHERE i.board_id=p_board_id AND i.archived_at IS NULL AND s.archived_at IS NULL GROUP BY s.parent_id) x),'{}'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_subitem_updates_read_v1(p_board_id uuid,p_parent_id uuid,p_subitem_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE rows jsonb; manage boolean;
BEGIN
 IF private.wm_subitem_scope_v1(p_board_id,p_parent_id,'view') IS DISTINCT FROM TRUE
  OR NOT EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 s WHERE s.id=p_subitem_id AND s.parent_id=p_parent_id AND s.archived_at IS NULL) THEN
  RAISE EXCEPTION 'Subitem view denied' USING ERRCODE='42501'; END IF;
 manage:=public.work_board_access(p_board_id,'manage') IS TRUE;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'body',u.body,'created_at',u.created_at,'edited_at',u.edited_at,'author_id',u.created_by,
  'author_name',p.display_name,'author_avatar',p.avatar_path,'can_edit',u.created_by=auth.uid(),'can_delete',u.created_by=auth.uid() OR manage) ORDER BY u.created_at DESC,u.id),'[]'::jsonb)
 INTO rows FROM (SELECT * FROM private.wm_board_subitem_updates_v1 WHERE subitem_id=p_subitem_id ORDER BY created_at DESC,id LIMIT 200) u
 LEFT JOIN public.profiles p ON p.id=u.created_by;
 RETURN jsonb_build_object('subitem_id',p_subitem_id,'updates',rows,'can_post',private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS TRUE);
END $function$;
CREATE OR REPLACE FUNCTION public.wm_board_subitem_update_mutate_v1(p_board_id uuid,p_parent_id uuid,p_subitem_id uuid,p_action text,p_update_id uuid,p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE u private.wm_board_subitem_updates_v1%ROWTYPE; txt text:=btrim(coalesce(p_body,''));
BEGIN
 IF private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS DISTINCT FROM TRUE
  OR NOT EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 s WHERE s.id=p_subitem_id AND s.parent_id=p_parent_id AND s.archived_at IS NULL) THEN
  RAISE EXCEPTION 'Subitem edit denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('post','edit','delete') THEN RAISE EXCEPTION 'Invalid update request' USING ERRCODE='22023'; END IF;
 IF p_action IN ('post','edit') AND char_length(txt) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'An update must contain 1-5,000 characters' USING ERRCODE='22023'; END IF;
 IF p_action='post' THEN
  INSERT INTO private.wm_board_subitem_updates_v1(subitem_id,body,created_by) VALUES(p_subitem_id,txt,auth.uid());
 ELSE
  SELECT * INTO u FROM private.wm_board_subitem_updates_v1 WHERE id=p_update_id AND subitem_id=p_subitem_id FOR UPDATE;
  IF u.id IS NULL THEN RAISE EXCEPTION 'This update is no longer here' USING ERRCODE='P0002'; END IF;
  IF u.created_by IS DISTINCT FROM auth.uid() AND NOT (p_action='delete' AND public.work_board_access(p_board_id,'manage') IS TRUE) THEN
   RAISE EXCEPTION 'You can change only your own updates' USING ERRCODE='42501'; END IF;
  IF p_action='edit' THEN UPDATE private.wm_board_subitem_updates_v1 SET body=txt,edited_at=clock_timestamp() WHERE id=u.id;
  ELSE DELETE FROM private.wm_board_subitem_updates_v1 WHERE id=u.id; END IF;
 END IF;
 RETURN public.wm_board_subitem_updates_read_v1(p_board_id,p_parent_id,p_subitem_id);
END $function$;

-- Duplicating an item or a group also copies its subitems' extra values. The
-- copies have no link to their source, so equal rows are paired in order.
CREATE OR REPLACE FUNCTION private.wm_board_subitem_cells_copy_v1(p_from uuid,p_to uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $function$
 INSERT INTO private.wm_board_subitem_cells_v1(subitem_id,cells)
 SELECT b.id,c.cells FROM
  (SELECT s.*,row_number() OVER (PARTITION BY s.title,s.owner_id,s.status,s.due_date,s.due_time ORDER BY s.created_at,s.id) n FROM private.wm_board_subitems_v1 s WHERE s.parent_id=p_from AND s.archived_at IS NULL) a
 JOIN (SELECT s.*,row_number() OVER (PARTITION BY s.title,s.owner_id,s.status,s.due_date,s.due_time ORDER BY s.created_at,s.id) n FROM private.wm_board_subitems_v1 s WHERE s.parent_id=p_to AND s.archived_at IS NULL) b
  ON (a.title,a.status,a.n)=(b.title,b.status,b.n) AND a.owner_id IS NOT DISTINCT FROM b.owner_id AND a.due_date IS NOT DISTINCT FROM b.due_date AND a.due_time IS NOT DISTINCT FROM b.due_time
 JOIN private.wm_board_subitem_cells_v1 c ON c.subitem_id=a.id
 ON CONFLICT (subitem_id) DO NOTHING;
$function$;
DO $patch$
DECLARE src text; old_text text; new_text text;
BEGIN
 IF to_regprocedure('public.wm_board_rows_v1(uuid,text,uuid[],jsonb)') IS NOT NULL THEN
  src:=pg_get_functiondef('public.wm_board_rows_v1(uuid,text,uuid[],jsonb)'::regprocedure);
  old_text:='WHERE s.parent_id=src.id AND s.archived_at IS NULL ORDER BY s.created_at,s.id;';
  new_text:=old_text||E'\n   PERFORM private.wm_board_subitem_cells_copy_v1(src.id,new_id);';
  IF position('wm_board_subitem_cells_copy_v1' in src)=0 THEN
   IF position(old_text in src)=0 THEN RAISE WARNING 'wm_board_rows_v1 was not changed: duplicated items will not copy extra subitem columns';
   ELSE EXECUTE replace(src,old_text,new_text); END IF;
  END IF;
 END IF;
 IF to_regprocedure('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)') IS NOT NULL THEN
  src:=pg_get_functiondef('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)'::regprocedure);
  old_text:='WHERE s.archived_at IS NULL ORDER BY s.created_at,s.id'' USING mapping,actor;';
  new_text:=old_text||E'\n   PERFORM private.wm_board_subitem_cells_copy_v1(m.old_id,m.new_id) FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid);';
  IF position('wm_board_subitem_cells_copy_v1' in src)=0 THEN
   IF position(old_text in src)=0 THEN RAISE WARNING 'wm_group_operation_v1 was not changed: duplicated groups will not copy extra subitem columns';
   ELSE EXECUTE replace(src,old_text,new_text); END IF;
  END IF;
 END IF;
END $patch$;

-- 3. A new board starts with Status and Date, without a Person column. -------
DO $starter$
DECLARE src text:=pg_get_functiondef('public.wm_create_board_starter_v1(text,text,text)'::regprocedure); fresh text;
BEGIN
 IF position('''Person'',''people''' in src)>0 THEN
  fresh:=regexp_replace(src,E'[ ]*\\(0,''Person'',''people'',''\\{\\}''::jsonb\\),\r?\n','');
  fresh:=replace(replace(fresh,'(1,''Status'',''status''','(0,''Status'',''status'''),'(2,''Date'',''date''','(1,''Date'',''date''');
  IF position('''Person'',''people''' in fresh)>0 THEN RAISE EXCEPTION 'The starter board could not be updated'; END IF;
  EXECUTE fresh;
 END IF;
END $starter$;

-- 4. Access. -----------------------------------------------------------------
REVOKE ALL ON FUNCTION private.wm_board_subitem_extras_cleanup_v1(),private.wm_board_subitem_defaults_v1(uuid),private.wm_board_subitem_columns_list_v1(uuid),
 private.wm_board_subitem_cells_check_v1(uuid,jsonb),private.wm_board_subitem_cells_copy_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_views_read_v2(uuid),public.wm_board_view_mutate_v2(uuid,text,uuid,timestamptz,jsonb),public.wm_board_view_prefs_set_v2(uuid,jsonb,jsonb),
 public.wm_board_subitem_columns_mutate_v1(uuid,text,text,jsonb),public.wm_board_subitems_read_v2(uuid,uuid),public.wm_board_subitems_mutate_v2(uuid,uuid,text,uuid,timestamptz,jsonb),
 public.wm_board_subitem_counts_v1(uuid),public.wm_board_subitem_updates_read_v1(uuid,uuid,uuid),public.wm_board_subitem_update_mutate_v1(uuid,uuid,uuid,text,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_views_read_v2(uuid),public.wm_board_view_mutate_v2(uuid,text,uuid,timestamptz,jsonb),public.wm_board_view_prefs_set_v2(uuid,jsonb,jsonb),
 public.wm_board_subitem_columns_mutate_v1(uuid,text,text,jsonb),public.wm_board_subitems_read_v2(uuid,uuid),public.wm_board_subitems_mutate_v2(uuid,uuid,text,uuid,timestamptz,jsonb),
 public.wm_board_subitem_counts_v1(uuid),public.wm_board_subitem_updates_read_v1(uuid,uuid,uuid),public.wm_board_subitem_update_mutate_v1(uuid,uuid,uuid,text,uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
