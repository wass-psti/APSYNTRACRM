-- CP-BOARD-COLUMN-TYPES-16
-- Three more board column types: Doc (one document per cell), Connect boards
-- (links between the rows of two boards, shown on both) and Formula (worked out
-- by the app, never stored). Nothing that is already saved changes. Safe to run twice.
BEGIN;
SET LOCAL lock_timeout='10s';

ALTER TABLE public.work_board_columns DROP CONSTRAINT IF EXISTS work_board_columns_data_type_check;
ALTER TABLE public.work_board_columns ADD CONSTRAINT work_board_columns_data_type_check
 CHECK (data_type = ANY (ARRAY['text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','files','doc','connect','formula']));

-- A document belongs to one cell. The cell keeps its id and title, so the board can
-- show, sort and search titles without opening documents. No key to the row or the
-- column on purpose: undoing a deleted column brings the same ids back.
CREATE TABLE IF NOT EXISTS private.wm_board_docs_v1 (
 id uuid PRIMARY KEY,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 item_id uuid NOT NULL,
 column_id uuid NOT NULL,
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 240),
 content jsonb NOT NULL,
 images jsonb NOT NULL DEFAULT '{}'::jsonb,
 revision integer NOT NULL DEFAULT 1,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS wm_board_docs_board ON private.wm_board_docs_v1(board_id);
-- Which two columns are connected, and which rows are linked through them.
CREATE TABLE IF NOT EXISTS private.wm_board_connections_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_a uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 column_a uuid NOT NULL,
 board_b uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 column_b uuid NOT NULL,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (board_a<>board_b),
 UNIQUE (column_a,column_b)
);
CREATE INDEX IF NOT EXISTS wm_board_connections_a ON private.wm_board_connections_v1(board_a);
CREATE INDEX IF NOT EXISTS wm_board_connections_b ON private.wm_board_connections_v1(board_b);
CREATE TABLE IF NOT EXISTS private.wm_board_connected_items_v1 (
 connection_id uuid NOT NULL REFERENCES private.wm_board_connections_v1(id) ON DELETE CASCADE,
 item_a uuid NOT NULL,
 item_b uuid NOT NULL,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (connection_id,item_a,item_b)
);
CREATE INDEX IF NOT EXISTS wm_board_connected_items_b ON private.wm_board_connected_items_v1(connection_id,item_b);
ALTER TABLE private.wm_board_docs_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_connections_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_connected_items_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_docs_v1,private.wm_board_connections_v1,private.wm_board_connected_items_v1 FROM PUBLIC,anon,authenticated;

-- The existing column functions learn the new types. Each change is one exact
-- replacement; a function that is not the expected version stops the migration.
DO $patch$
DECLARE step record; src text; n integer;
BEGIN
 FOR step IN SELECT * FROM (VALUES
  (1,'public.work_board_normalize_column_shape(text,jsonb)','''timeline'',''files'') then','''timeline'',''files'',''doc'',''connect'',''formula'') then',1),
  (2,'public.work_board_normalize_column_shape(text,jsonb)',E'  if p_type = ''status'' then\n    options := cfg->''labels'';',
   E'  if p_type = ''formula'' then\n    if char_length(coalesce(cfg->>''formula'','''')) > 4000 then raise exception ''A formula can have at most 4,000 characters''; end if;\n    -- refs: column id -> the name it had, so a copied board still finds its columns.\n    if jsonb_typeof(cfg->''refs'') = ''object'' and (octet_length((cfg->''refs'')::text) > 16000 or exists(\n      select 1 from jsonb_each(cfg->''refs'') r where r.key !~ ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' or jsonb_typeof(r.value) <> ''string'')) then\n      raise exception ''The columns of this formula are not valid''; end if;\n    return public.work_board_normalize_column_shape(''number'',cfg) || jsonb_build_object(''formula'',coalesce(cfg->>''formula'',''''),\n      ''refs'',case when jsonb_typeof(cfg->''refs'') = ''object'' then cfg->''refs'' else ''{}''::jsonb end);\n  end if;\n\n  if p_type = ''status'' then\n    options := cfg->''labels'';',1),
  (3,'public.work_board_validate_column_type(uuid,uuid,jsonb)',E'  ----------------------------------------------------------------- other\n',
   E'  ------------------------------------------------- doc, connect, formula\n  if c.data_type = ''doc'' then\n    if jsonb_typeof(p_value) <> ''object'' then raise exception ''% requires a document'', c.name; end if;\n    begin u := (p_value->>''doc'')::uuid; exception when others then raise exception ''% requires a document'', c.name; end;\n    t := btrim(coalesce(p_value->>''title'',''''));\n    if char_length(t) not between 1 and 240 or t ~ ''[[:cntrl:]]'' then raise exception ''A document title must contain 1-240 characters''; end if;\n    if not exists(select 1 from private.wm_board_docs_v1 doc where doc.id = u and (doc.board_id = p_board_id or public.work_board_access(doc.board_id,''view''))\n       and private.wm_status_can_view_v1(doc.column_id)) then raise exception ''The document in % is not available'', c.name; end if;\n    return jsonb_build_object(''doc'', u::text, ''title'', t);\n  elsif c.data_type in (''connect'',''formula'') then\n    raise exception ''% is not filled in by hand'', c.name;\n  end if;\n\n  ----------------------------------------------------------------- other\n',1),
  (4,'private.wm_status_view_eligible_v1(uuid)','''percentage'',''files'')','''percentage'',''files'',''doc'',''connect'',''formula'')',1),
  (5,'private.wm_status_view_schema_guard_v1()','''percentage'',''files'')','''percentage'',''files'',''doc'',''connect'',''formula'')',2),
  (6,'private.wm_column_access_target_v1(uuid,uuid)','''percentage'',''files'')','''percentage'',''files'',''doc'',''connect'',''formula'')',1),
  (7,'public.wm_board_column_access_indicators_v2(uuid)','''percentage'',''files'')','''percentage'',''files'',''doc'',''connect'',''formula'')',1),
  (8,'public.wm_board_column_access_indicators_v2(uuid)','c.data_type<>''files'' AND eligible','c.data_type NOT IN (''files'',''connect'') AND eligible',1),
  (9,'public.wm_board_column_duplicate_v1(uuid,uuid,timestamptz,boolean)','c.data_type IN (''status'',''files'')','c.data_type IN (''status'',''files'',''connect'')',1),
  (10,'private.wm_board_column_recovery_safe_v1(public.work_board_columns,public.work_board_columns)','WHEN ''timeline'' THEN true','WHEN ''timeline'' THEN true WHEN ''formula'' THEN true',1)
 ) s(no,fn,old_text,new_text,times) ORDER BY no LOOP
  src:=replace(pg_get_functiondef(step.fn::regprocedure),E'\r','');
  IF position(replace(step.new_text,E'\r','') in src)>0 THEN CONTINUE; END IF;
  n:=(length(src)-length(replace(src,replace(step.old_text,E'\r',''),'')))/length(replace(step.old_text,E'\r',''));
  IF n<>step.times THEN RAISE EXCEPTION '% is not the version this change was written for (step %)',step.fn,step.no; END IF;
  EXECUTE replace(src,replace(step.old_text,E'\r',''),replace(step.new_text,E'\r',''));
 END LOOP;
END $patch$;

-- A copied row, column or board gets its own copy of the document.
CREATE OR REPLACE FUNCTION private.wm_board_doc_cell_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE d private.wm_board_docs_v1%ROWTYPE; b uuid; new_id uuid:=gen_random_uuid(); actor uuid;
BEGIN
 SELECT c.board_id INTO b FROM public.work_board_columns c WHERE c.id=NEW.column_id AND c.data_type='doc';
 IF b IS NULL OR coalesce(NEW.value->>'doc','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN NEW; END IF;
 SELECT * INTO d FROM private.wm_board_docs_v1 x WHERE x.id=(NEW.value->>'doc')::uuid;
 IF d.id IS NULL OR (d.item_id=NEW.item_id AND d.column_id=NEW.column_id) THEN RETURN NEW; END IF;
 actor:=coalesce(auth.uid(),NEW.updated_by,d.updated_by);
 INSERT INTO private.wm_board_docs_v1(id,board_id,item_id,column_id,title,content,images,created_by,updated_by)
 VALUES(new_id,b,NEW.item_id,NEW.column_id,d.title,d.content,d.images,actor,actor);
 NEW.value:=jsonb_set(NEW.value,'{doc}',to_jsonb(new_id::text));
 RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS wm_board_doc_cell_v1 ON public.work_board_item_values;
CREATE TRIGGER wm_board_doc_cell_v1 BEFORE INSERT OR UPDATE OF value ON public.work_board_item_values
 FOR EACH ROW WHEN (jsonb_typeof(NEW.value)='object' AND NEW.value ? 'doc') EXECUTE FUNCTION private.wm_board_doc_cell_v1();

-- The signed-in person can use this cell of an ordinary board. Returns the stored value.
CREATE OR REPLACE FUNCTION private.wm_board_typed_cell_v1(p_board uuid,p_item uuid,p_column uuid,p_type text,p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT private.wm_r142_ordinary_board_v1(p_board,p_permission) IS TRUE
 AND EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.id=p_column AND c.board_id=p_board AND c.data_type=p_type)
 AND private.wm_status_can_view_v1(p_column) AND (p_permission='view' OR private.wm_column_can_edit_v1(p_column))
 AND (p_item IS NULL OR EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item AND i.board_id=p_board
  AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)));
$function$;

CREATE OR REPLACE FUNCTION public.wm_board_doc_read_v1(p_board_id uuid,p_item_id uuid,p_column_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE d private.wm_board_docs_v1%ROWTYPE;
BEGIN
 IF private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'doc','view') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Document view denied' USING ERRCODE='42501'; END IF;
 SELECT x.* INTO d FROM private.wm_board_docs_v1 x JOIN public.work_board_item_values v ON v.value->>'doc'=x.id::text
 WHERE v.item_id=p_item_id AND v.column_id=p_column_id;
 RETURN jsonb_build_object('contract','wm-board-doc-v1','boardId',p_board_id,'itemId',p_item_id,'columnId',p_column_id,
  'canEdit',private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'doc','edit') IS TRUE,
  'doc',CASE WHEN d.id IS NULL THEN NULL ELSE jsonb_build_object('id',d.id,'title',d.title,'content',d.content,'images',d.images,'revision',d.revision,
   'updatedAt',d.updated_at,'updatedBy',(SELECT coalesce(nullif(btrim(p.display_name),''),'Board member') FROM public.profiles p WHERE p.id=d.updated_by)) END);
END $function$;

-- Creates the document of an empty cell (revision 0) or saves the next revision.
CREATE OR REPLACE FUNCTION public.wm_board_doc_save_v1(p_board_id uuid,p_item_id uuid,p_column_id uuid,p_doc_id uuid,p_revision integer,p_title text,p_content jsonb,p_images jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); d private.wm_board_docs_v1%ROWTYPE; current_doc text; nm text:=btrim(coalesce(p_title,''),E' \t\r\n'); img record;
BEGIN
 IF private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'doc','edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Document edit denied' USING ERRCODE='42501'; END IF;
 IF p_doc_id IS NULL OR p_revision IS NULL OR p_revision<0 OR jsonb_typeof(p_content) IS DISTINCT FROM 'object' OR p_content->>'type' IS DISTINCT FROM 'doc'
  OR jsonb_typeof(p_images) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid document' USING ERRCODE='22023'; END IF;
 IF char_length(nm) NOT BETWEEN 1 AND 240 OR nm ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'A document title must contain 1-240 characters' USING ERRCODE='22023'; END IF;
 IF octet_length(p_content::text)>1048576 THEN RAISE EXCEPTION 'This document is too large to save' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_images))>60 THEN RAISE EXCEPTION 'A document can have at most 60 images' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.work_board_items i WHERE i.id=p_item_id FOR UPDATE;
 SELECT v.value->>'doc' INTO current_doc FROM public.work_board_item_values v WHERE v.item_id=p_item_id AND v.column_id=p_column_id;
 SELECT * INTO d FROM private.wm_board_docs_v1 x WHERE x.id=p_doc_id FOR UPDATE;
 IF current_doc IS DISTINCT FROM (CASE WHEN p_revision=0 AND d.id IS NULL THEN NULL ELSE p_doc_id::text END)
  OR (d.id IS NOT NULL AND (d.item_id<>p_item_id OR d.column_id<>p_column_id)) THEN
  RAISE EXCEPTION 'This document changed. Open it again.' USING ERRCODE='PT409'; END IF;
 -- The same save sent again after a lost answer.
 IF d.id IS NOT NULL AND d.revision=p_revision+1 AND d.updated_by=actor AND d.title=nm AND d.content=p_content THEN
  RETURN jsonb_build_object('docId',d.id,'revision',d.revision,'title',d.title,'updatedAt',d.updated_at); END IF;
 IF coalesce(d.revision,0)<>p_revision THEN RAISE EXCEPTION 'This document was changed by someone else' USING ERRCODE='PT409'; END IF;
 -- An image was uploaded for this cell, or came with a copied document.
 FOR img IN SELECT * FROM jsonb_each_text(p_images) LOOP
  IF d.images->>img.key IS NOT DISTINCT FROM img.value THEN CONTINUE; END IF;
  IF img.key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   OR img.value IS DISTINCT FROM p_board_id::text||'/'||p_item_id::text||'/doc-'||p_column_id::text||'-'||img.key
   OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.name=img.value) THEN
   RAISE EXCEPTION 'An image of this document was not uploaded' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF d.id IS NULL THEN
  INSERT INTO private.wm_board_docs_v1(id,board_id,item_id,column_id,title,content,images,created_by,updated_by)
  VALUES(p_doc_id,p_board_id,p_item_id,p_column_id,nm,p_content,p_images,actor,actor) RETURNING * INTO d;
 ELSE
  UPDATE private.wm_board_docs_v1 x SET title=nm,content=p_content,images=p_images,revision=x.revision+1,updated_by=actor,updated_at=clock_timestamp()
  WHERE x.id=p_doc_id RETURNING * INTO d;
 END IF;
 -- The cell shows the title. Its own checks, history and live updates apply.
 IF EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.item_id=p_item_id AND v.column_id=p_column_id AND v.value->>'title'=nm AND v.value->>'doc'=p_doc_id::text) IS NOT TRUE THEN
  PERFORM public.wm_set_board_cell(p_item_id,p_column_id,jsonb_build_object('doc',p_doc_id,'title',nm)); END IF;
 RETURN jsonb_build_object('docId',d.id,'revision',d.revision,'title',d.title,'updatedAt',d.updated_at);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_doc_remove_v1(p_board_id uuid,p_item_id uuid,p_column_id uuid,p_doc_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE own jsonb; paths jsonb;
BEGIN
 IF private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'doc','edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Document edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_items i WHERE i.id=p_item_id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.item_id=p_item_id AND v.column_id=p_column_id AND v.value->>'doc'=p_doc_id::text) THEN
  RAISE EXCEPTION 'This document changed. Open it again.' USING ERRCODE='PT409'; END IF;
 PERFORM public.wm_set_board_cell(p_item_id,p_column_id,NULL);
 DELETE FROM private.wm_board_docs_v1 x WHERE x.id=p_doc_id AND x.item_id=p_item_id AND x.column_id=p_column_id RETURNING x.images INTO own;
 -- Images that no copy of this document still shows.
 SELECT coalesce(jsonb_agg(i.value),'[]'::jsonb) INTO paths FROM jsonb_each_text(coalesce(own,'{}'::jsonb)) i
 WHERE i.value LIKE p_board_id::text||'/%' AND NOT EXISTS(SELECT 1 FROM private.wm_board_docs_v1 x WHERE x.images ? i.key);
 RETURN jsonb_build_object('docId',p_doc_id,'removed',true,'paths',paths);
END $function$;

-- Every connection of a board seen from that board, whichever side it was made on.
CREATE OR REPLACE FUNCTION private.wm_board_connect_sides_v1(p_board uuid)
 RETURNS TABLE(connection_id uuid,column_id uuid,other_board uuid,other_column uuid,flipped boolean,created_at timestamptz)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT s.* FROM (
  SELECT x.id,x.column_a,x.board_b,x.column_b,false,x.created_at FROM private.wm_board_connections_v1 x WHERE x.board_a=p_board
  UNION ALL SELECT x.id,x.column_b,x.board_a,x.column_a,true,x.created_at FROM private.wm_board_connections_v1 x WHERE x.board_b=p_board
 ) s(connection_id,column_id,other_board,other_column,flipped,created_at)
 WHERE EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.id=s.column_id AND c.board_id=p_board AND c.data_type='connect')
 AND EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.id=s.other_column AND c.board_id=s.other_board AND c.data_type='connect')
 AND EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=s.other_board AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL);
$function$;

-- Linked rows of the whole board. A row on a board the person cannot open has no name.
CREATE OR REPLACE FUNCTION public.wm_board_connect_read_v1(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cols jsonb; links jsonb;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Connected boards view denied' USING ERRCODE='42501'; END IF;
 WITH sides AS MATERIALIZED (SELECT s.* FROM private.wm_board_connect_sides_v1(p_board_id) s WHERE private.wm_status_can_view_v1(s.column_id)),
 boards AS MATERIALIZED (SELECT b.id,CASE WHEN private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE THEN b.name END AS name
  FROM public.work_boards b WHERE b.id IN (SELECT other_board FROM sides)),
 found AS (SELECT s.column_id,s.other_board,l.created_at,CASE WHEN s.flipped THEN l.item_b ELSE l.item_a END AS mine,CASE WHEN s.flipped THEN l.item_a ELSE l.item_b END AS theirs
  FROM sides s JOIN private.wm_board_connected_items_v1 l ON l.connection_id=s.connection_id)
 SELECT (SELECT coalesce(jsonb_agg(jsonb_build_object('columnId',s.column_id,'boardId',s.other_board,'boardName',b.name) ORDER BY s.created_at,s.other_board),'[]'::jsonb)
   FROM sides s JOIN boards b ON b.id=s.other_board),
  (SELECT coalesce(jsonb_agg(jsonb_build_array(f.column_id,f.mine,f.theirs,f.other_board,CASE WHEN b.name IS NOT NULL THEN t.title END) ORDER BY f.created_at,f.theirs),'[]'::jsonb)
   FROM found f JOIN boards b ON b.id=f.other_board
   JOIN public.work_board_items m ON m.id=f.mine AND m.board_id=p_board_id AND m.archived_at IS NULL
   JOIN public.work_board_items t ON t.id=f.theirs AND t.board_id=f.other_board AND t.archived_at IS NULL
   WHERE NOT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 g WHERE g.group_id=t.group_id)) INTO cols,links;
 RETURN jsonb_build_object('contract','wm-board-connect-v1','boardId',p_board_id,'columns',cols,'links',links);
END $function$;

-- Boards of the workspace that can be connected. Connecting adds a column there, which needs edit access.
CREATE OR REPLACE FUNCTION public.wm_board_connect_boards_v1(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board edit access denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'boards',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,
   'canConnect',private.wm_r142_ordinary_board_v1(b.id,'edit') IS TRUE) ORDER BY lower(b.name),b.id)
  FROM public.work_boards b JOIN public.work_boards me ON me.id=p_board_id AND me.workspace_id=b.workspace_id
  WHERE b.id<>p_board_id AND b.status='active' AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE),'[]'::jsonb));
END $function$;

-- Sets which boards a column is connected to. A new board gets its own column, which
-- shows the same links from its side. A board that is taken off keeps its column, empty.
CREATE OR REPLACE FUNCTION public.wm_board_connect_setup_v1(p_board_id uuid,p_column_id uuid,p_board_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE wanted uuid[]; target uuid; b public.work_boards%ROWTYPE; me public.work_boards%ROWTYPE; nm text; n integer; new_column uuid;
BEGIN
 IF private.wm_board_typed_cell_v1(p_board_id,NULL,p_column_id,'connect','edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Board edit access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(array_agg(DISTINCT x ORDER BY x),'{}'::uuid[]) INTO wanted FROM unnest(p_board_ids) x WHERE x IS NOT NULL;
 IF cardinality(wanted)>10 THEN RAISE EXCEPTION 'Connect at most 10 boards to one column' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_column_id::text,16));
 SELECT * INTO me FROM public.work_boards x WHERE x.id=p_board_id;
 DELETE FROM private.wm_board_connections_v1 x WHERE x.id IN (SELECT s.connection_id FROM private.wm_board_connect_sides_v1(p_board_id) s
  WHERE s.column_id=p_column_id AND s.other_board<>ALL(wanted) AND private.wm_r142_ordinary_board_v1(s.other_board,'view') IS TRUE);
 FOREACH target IN ARRAY wanted LOOP
  CONTINUE WHEN EXISTS(SELECT 1 FROM private.wm_board_connect_sides_v1(p_board_id) s WHERE s.column_id=p_column_id AND s.other_board=target);
  SELECT * INTO b FROM public.work_boards x WHERE x.id=target AND x.workspace_id=me.workspace_id;
  IF b.id IS NULL OR b.id=p_board_id OR private.wm_r142_ordinary_board_v1(b.id,'edit') IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'You need edit access to a board to connect it' USING ERRCODE='42501'; END IF;
  IF (SELECT count(*) FROM public.work_board_columns c WHERE c.board_id=b.id)>=30 THEN
   RAISE EXCEPTION '"%" already has 30 columns, so it cannot be connected',b.name USING ERRCODE='22023'; END IF;
  n:=1; nm:=left(btrim(me.name),80);
  WHILE EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=b.id AND lower(c.name)=lower(nm)) LOOP
   nm:=left(btrim(me.name),75)||' '||n; n:=n+1; END LOOP;
  new_column:=public.wm_add_board_column(b.id,nm,'connect','{}'::jsonb);
  INSERT INTO private.wm_board_connections_v1(board_a,column_a,board_b,column_b,created_by) VALUES(p_board_id,p_column_id,b.id,new_column,auth.uid());
 END LOOP;
 UPDATE public.work_boards x SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE x.id=p_board_id;
 PERFORM public.work_board_log(p_board_id,'column.updated','Connected boards changed','column',p_column_id::text,jsonb_build_object('boards',to_jsonb(wanted)));
 RETURN public.wm_board_connect_read_v1(p_board_id);
END $function$;

-- Rows that can be linked from one column, from the boards the person can open.
CREATE OR REPLACE FUNCTION public.wm_board_connect_items_v1(p_board_id uuid,p_column_id uuid,p_query text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE needle text:=lower(btrim(left(coalesce(p_query,''),200))); rows jsonb;
BEGIN
 IF private.wm_board_typed_cell_v1(p_board_id,NULL,p_column_id,'connect','view') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Connected boards view denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'boardId',x.board_id,'group',x.group_title) ORDER BY x.o1,x.o2,x.position,x.id),'[]'::jsonb) INTO rows FROM (
  SELECT i.id,i.title,i.board_id,g.title AS group_title,s.created_at AS o1,g.position AS o2,i.position
  FROM private.wm_board_connect_sides_v1(p_board_id) s JOIN public.work_board_items i ON i.board_id=s.other_board AND i.archived_at IS NULL
  JOIN public.work_board_groups g ON g.id=i.group_id
  WHERE s.column_id=p_column_id AND private.wm_r142_ordinary_board_v1(s.other_board,'view') IS TRUE AND NOT private.wm_r143c_hidden_v1(g.id)
  AND (needle='' OR position(needle in lower(i.title))>0)
  ORDER BY s.created_at,g.position,i.position,i.id LIMIT 201) x;
 RETURN jsonb_build_object('boardId',p_board_id,'columnId',p_column_id,'more',jsonb_array_length(rows)>200,'items',CASE WHEN jsonb_array_length(rows)>200 THEN rows-200 ELSE rows END);
END $function$;

-- Replaces the links of one cell. Links to rows the person cannot see stay as they are.
CREATE OR REPLACE FUNCTION public.wm_board_connect_set_v1(p_board_id uuid,p_item_id uuid,p_column_id uuid,p_item_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE wanted uuid[]; changed uuid[];
BEGIN
 IF private.wm_board_typed_cell_v1(p_board_id,p_item_id,p_column_id,'connect','edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Board edit access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(array_agg(DISTINCT x),'{}'::uuid[]) INTO wanted FROM unnest(p_item_ids) x WHERE x IS NOT NULL;
 IF cardinality(wanted)>100 THEN RAISE EXCEPTION 'Connect at most 100 rows in one cell' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(x::text,16)) FROM (SELECT DISTINCT s.connection_id AS x FROM private.wm_board_connect_sides_v1(p_board_id) s WHERE s.column_id=p_column_id ORDER BY 1) k;
 IF (SELECT count(*) FROM public.work_board_items i WHERE i.id=ANY(wanted) AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
  AND i.board_id IN (SELECT s.other_board FROM private.wm_board_connect_sides_v1(p_board_id) s WHERE s.column_id=p_column_id AND private.wm_r142_ordinary_board_v1(s.other_board,'view') IS TRUE))
  <>cardinality(wanted) THEN RAISE EXCEPTION 'A row you chose is no longer available. Open the cell again.' USING ERRCODE='PT409'; END IF;
 WITH sides AS MATERIALIZED (SELECT s.* FROM private.wm_board_connect_sides_v1(p_board_id) s WHERE s.column_id=p_column_id AND private.wm_r142_ordinary_board_v1(s.other_board,'view') IS TRUE),
 gone AS (DELETE FROM private.wm_board_connected_items_v1 l USING sides s WHERE l.connection_id=s.connection_id
   AND p_item_id=CASE WHEN s.flipped THEN l.item_b ELSE l.item_a END AND (CASE WHEN s.flipped THEN l.item_a ELSE l.item_b END)<>ALL(wanted) RETURNING s.other_board),
 added AS (INSERT INTO private.wm_board_connected_items_v1(connection_id,item_a,item_b,created_by,created_at)
   SELECT s.connection_id,CASE WHEN s.flipped THEN i.id ELSE p_item_id END,CASE WHEN s.flipped THEN p_item_id ELSE i.id END,auth.uid(),clock_timestamp()
   FROM sides s JOIN public.work_board_items i ON i.board_id=s.other_board AND i.id=ANY(wanted) ON CONFLICT DO NOTHING
   RETURNING connection_id)
 SELECT array_agg(DISTINCT x) INTO changed FROM (SELECT other_board AS x FROM gone UNION ALL SELECT s.other_board FROM added a JOIN sides s ON s.connection_id=a.connection_id) c;
 IF changed IS NOT NULL THEN
  -- Both boards refresh for everyone who has them open.
  UPDATE public.work_boards x SET updated_at=clock_timestamp(),updated_by=auth.uid()
   FROM (SELECT b.id FROM public.work_boards b WHERE b.id=p_board_id OR b.id=ANY(changed) ORDER BY b.id FOR UPDATE) k WHERE k.id=x.id;
  PERFORM public.work_board_log(p_board_id,'item.cell_updated','Connected rows changed','item',p_item_id::text,
   jsonb_build_object('column_id',p_column_id,'column_name',(SELECT c.name FROM public.work_board_columns c WHERE c.id=p_column_id)));
 END IF;
 RETURN public.wm_board_connect_read_v1(p_board_id);
END $function$;

REVOKE ALL ON FUNCTION private.wm_board_doc_cell_v1(),private.wm_board_typed_cell_v1(uuid,uuid,uuid,text,text),private.wm_board_connect_sides_v1(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_doc_read_v1(uuid,uuid,uuid),public.wm_board_doc_save_v1(uuid,uuid,uuid,uuid,integer,text,jsonb,jsonb),
 public.wm_board_doc_remove_v1(uuid,uuid,uuid,uuid),public.wm_board_connect_read_v1(uuid),public.wm_board_connect_boards_v1(uuid),
 public.wm_board_connect_setup_v1(uuid,uuid,uuid[]),public.wm_board_connect_items_v1(uuid,uuid,text),public.wm_board_connect_set_v1(uuid,uuid,uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_doc_read_v1(uuid,uuid,uuid),public.wm_board_doc_save_v1(uuid,uuid,uuid,uuid,integer,text,jsonb,jsonb),
 public.wm_board_doc_remove_v1(uuid,uuid,uuid,uuid),public.wm_board_connect_read_v1(uuid),public.wm_board_connect_boards_v1(uuid),
 public.wm_board_connect_setup_v1(uuid,uuid,uuid[]),public.wm_board_connect_items_v1(uuid,uuid,text),public.wm_board_connect_set_v1(uuid,uuid,uuid,uuid[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
