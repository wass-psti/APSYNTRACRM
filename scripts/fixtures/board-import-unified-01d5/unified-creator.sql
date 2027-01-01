-- DISPOSABLE ONLY, dependent on exact signed 01D3 and 01D4C candidates.
BEGIN;
DO $guard$
DECLARE x record; p record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
  ('private.wm_spreadsheet_connect_prospective_v2(uuid,uuid,text,integer,uuid[])','c20984a431aee54a46d272e0e56062f9','{postgres=X/postgres}',false),
  ('public.wm_spreadsheet_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text)','89009eed97c27fe619e21486e74b2fb0','{postgres=X/postgres,authenticated=X/postgres}',true),
  ('public.wm_create_board_configured(text,text,jsonb)','c48d2103879276db477c1fa0265e8097','{postgres=X/postgres,authenticated=X/postgres}',true),
  ('public.wm_add_board_column_at(uuid,text,text,jsonb,integer)','bef94b56f26370199ca8abc6eeb5f42a','{postgres=X/postgres}',true),
  ('private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid)','56204b3195e62c0ad5d40317d3341b58','{postgres=X/postgres}',false),
  ('public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)','42aaba0e36faec4b46ef94c03896a22a','{postgres=X/postgres,authenticated=X/postgres}',true)
 ) q(sig,body,acl,secdef) LOOP
  SELECT prosrc,proacl,prosecdef,proowner INTO p FROM pg_catalog.pg_proc WHERE oid=pg_catalog.to_regprocedure(x.sig);
  IF NOT FOUND OR md5(p.prosrc) IS DISTINCT FROM x.body OR p.proacl::text IS DISTINCT FROM x.acl
  OR p.prosecdef IS DISTINCT FROM x.secdef OR pg_get_userbyid(p.proowner)<>'postgres'
  THEN RAISE EXCEPTION 'Unified review source mismatch: %',x.sig; END IF;
 END LOOP;
 IF to_regclass('private.wm_spreadsheet_hierarchy_plans_v1') IS NULL OR to_regprocedure('private.wm_spreadsheet_connect_prospective_v2(uuid,uuid,text,integer,uuid[])') IS NULL
 THEN RAISE EXCEPTION 'Exact hierarchy and prospective review dependencies required'; END IF;
END $guard$;

CREATE TABLE private.wm_spreadsheet_review_plans_v2(
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL, board_id uuid NOT NULL,
 input_digest text NOT NULL CHECK(input_digest ~ '^[a-f0-9]{64}$'), receipt jsonb NOT NULL,
 PRIMARY KEY(actor_id,workspace_id,request_id),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_board_intents(actor_id,workspace_id,request_id)
);
CREATE TABLE private.wm_spreadsheet_review_columns_v2(
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL, position integer NOT NULL CHECK(position BETWEEN 0 AND 29),
 column_id uuid NOT NULL, name text NOT NULL, data_type text NOT NULL, column_key text NOT NULL, config_digest text NOT NULL,
 setup_digest text, PRIMARY KEY(actor_id,workspace_id,request_id,position), UNIQUE(actor_id,workspace_id,request_id,column_id),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_review_plans_v2(actor_id,workspace_id,request_id)
);
CREATE TABLE private.wm_spreadsheet_review_rows_v2(
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL, ordinal integer NOT NULL CHECK(ordinal BETWEEN 0 AND 7999),
 source_row integer NOT NULL CHECK(source_row BETWEEN 1 AND 1048576), payload_digest text NOT NULL CHECK(payload_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(actor_id,workspace_id,request_id,ordinal), UNIQUE(actor_id,workspace_id,request_id,source_row),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_review_plans_v2(actor_id,workspace_id,request_id)
);
CREATE TABLE private.wm_spreadsheet_review_cells_v2(
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL, ordinal integer NOT NULL, position integer NOT NULL,
 action text NOT NULL CHECK(action IN ('explicit','blank','excluded')), payload_digest text NOT NULL CHECK(payload_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(actor_id,workspace_id,request_id,ordinal,position),
 FOREIGN KEY(actor_id,workspace_id,request_id,ordinal) REFERENCES private.wm_spreadsheet_review_rows_v2(actor_id,workspace_id,request_id,ordinal),
 FOREIGN KEY(actor_id,workspace_id,request_id,position) REFERENCES private.wm_spreadsheet_review_columns_v2(actor_id,workspace_id,request_id,position)
);
ALTER TABLE private.wm_spreadsheet_review_plans_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_spreadsheet_review_columns_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_spreadsheet_review_rows_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_spreadsheet_review_cells_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_spreadsheet_review_plans_v2,private.wm_spreadsheet_review_columns_v2,private.wm_spreadsheet_review_rows_v2,private.wm_spreadsheet_review_cells_v2 FROM PUBLIC,anon,authenticated,service_role;

-- One shared native creator. Existing scalar and typed placeholders, no setup
-- or target mutation, no direct inserts into any native table.
CREATE FUNCTION private.wm_spreadsheet_review_native_create_v2(
 r uuid,w uuid,f uuid,n text,d text,l text,scalars jsonb,ordered jsonb,source_digest text
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $body$
DECLARE b uuid; x record; cid uuid;
BEGIN
 b:=public.wm_spreadsheet_board_create_once(r,w,f,n,d,l,scalars,source_digest);
 IF ordered IS NULL THEN RETURN b; END IF;
 FOR x IN SELECT c.value,c.n-1 pos FROM jsonb_array_elements(ordered) WITH ORDINALITY c(value,n) WHERE c.value->>'data_type' IN ('files','doc','connect','formula') ORDER BY c.n LOOP
  cid:=public.wm_add_board_column_at(b,x.value->>'name',x.value->>'data_type','{}'::jsonb,x.pos::integer);
  IF NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.id=cid AND c.board_id=b AND c.position=x.pos
  AND c.name=x.value->>'name' AND c.data_type=x.value->>'data_type' AND c.system_key IS NULL AND left(c.column_key,7)='custom_')
  THEN RAISE EXCEPTION 'Native special column receipt differs' USING ERRCODE='PT409'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM public.work_board_columns c WHERE c.board_id=b)<>jsonb_array_length(ordered)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(ordered) WITH ORDINALITY q(value,n)
  WHERE NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=b AND c.position=q.n-1
   AND c.name=q.value->>'name' AND c.data_type=q.value->>'data_type' AND c.system_key IS NULL
   AND CASE WHEN c.data_type IN ('files','doc','connect','formula') THEN left(c.column_key,7)='custom_' ELSE left(c.column_key,4)='col_' END))
 THEN RAISE EXCEPTION 'Unified source column ordering differs' USING ERRCODE='PT409'; END IF;
 RETURN b;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_native_create_v2(uuid,uuid,uuid,text,text,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;

DO $guard$
DECLARE p record;
BEGIN
 SELECT prosrc,proacl,prosecdef,proowner INTO p FROM pg_proc WHERE oid=to_regprocedure('public.wm_spreadsheet_hierarchy_create_once_v1(uuid,uuid,uuid,text,text,text,jsonb,jsonb)');
 IF NOT FOUND OR md5(p.prosrc)<>'2c51189b523f588fd61c158b8404d46e' OR p.proacl::text<>'{postgres=X/postgres,authenticated=X/postgres}' OR NOT p.prosecdef OR pg_get_userbyid(p.proowner)<>'postgres'
 THEN RAISE EXCEPTION 'Exact tested hierarchy creator prerequisite differs'; END IF;
END $guard$;
CREATE FUNCTION private.wm_spreadsheet_hierarchy_create_core_v2(
 p_request_id uuid,p_workspace_id uuid,p_folder_id uuid,p_name text,p_description text,p_primary_label text,p_columns jsonb,p_manifest jsonb,p_ordered_columns jsonb,p_review_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $body$
DECLARE actor uuid:=private.wm_spreadsheet_hierarchy_session_v1(p_workspace_id);
 prior private.wm_spreadsheet_hierarchy_plans_v1%ROWTYPE;
 manifest_digest text; input_digest text; board uuid; group_uuid uuid; starter uuid;
 g jsonb; parent jsonb; child jsonb; m jsonb; decision jsonb; structural jsonb; retained jsonb;
 group_receipts jsonb:='[]'; column_receipts jsonb; mapped jsonb:='[]'; result jsonb;
 source_rows integer[]:='{}'; titles text[]:='{}'; ids text[]:='{}'; sources text[]:='{}'; mapped_columns uuid[]:='{}';
 identity_values text[]:='{}'; identity_rows integer[]:='{}'; identity_kinds text[]:='{}'; review_targets text[]:='{}'; review_keys text[]:='{}'; origins integer[]; origin_index integer; target_index integer; identity_index integer; target_key text;
 physical_row integer; last_row integer:=0; group_index integer:=0; parent_index integer:=0; child_count integer:=0; item_mapping_count integer:=0;
 name text; source_id text; group_title text; column_id uuid; board_revision timestamptz;
BEGIN
 IF jsonb_typeof(p_manifest) IS DISTINCT FROM 'object' OR p_manifest->>'contract' IS DISTINCT FROM 'monday-hierarchy-v1'
  OR coalesce(p_manifest->>'workbookSha256','') !~ '^[a-f0-9]{64}$'
  OR coalesce(p_manifest->>'typedReviewDigest','') !~ '^[a-f0-9]{64}$'
  OR char_length(btrim(coalesce(p_manifest->>'worksheet',''))) NOT BETWEEN 1 AND 100
  OR jsonb_typeof(p_manifest->'groups') IS DISTINCT FROM 'array' OR jsonb_array_length(p_manifest->'groups') NOT BETWEEN 1 AND 25
  OR jsonb_typeof(p_manifest->'mappings') IS DISTINCT FROM 'array' OR jsonb_array_length(p_manifest->'mappings') NOT BETWEEN 1 AND 31
  OR jsonb_typeof(p_manifest->'review') IS DISTINCT FROM 'object' OR (p_manifest->'review'->'complete') IS DISTINCT FROM 'true'::jsonb
  OR jsonb_typeof(p_manifest->'review'->'decisions') IS DISTINCT FROM 'array'
  OR jsonb_typeof(p_manifest->'structuralRows') IS DISTINCT FROM 'array' OR jsonb_array_length(p_manifest->'structuralRows')<1
  OR jsonb_typeof(p_manifest->'sourceRowCount') IS DISTINCT FROM 'number' OR coalesce(p_manifest->>'sourceRowCount','') !~ '^[0-9]{1,5}$'
  OR octet_length(p_manifest::text)>2097152 OR jsonb_typeof(p_columns) IS DISTINCT FROM 'array'
  OR jsonb_array_length(p_columns)>30 THEN
  RAISE EXCEPTION 'Explicit reviewed hierarchy manifest required' USING ERRCODE='22023';
 END IF;
 -- Type16 configured creation now accepts native special types. Do not create
 -- protected special columns through this standalone scalar hierarchy contract.
 -- Their explicit reviewed copies/configuration belong to the unified creator.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_columns) c
    WHERE jsonb_typeof(c) IS DISTINCT FROM 'object'
    OR coalesce(c->>'data_type','') NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline'))
 THEN RAISE EXCEPTION 'Hierarchy special columns require unified import review' USING ERRCODE='22023'; END IF;
 manifest_digest:=private.wm_spreadsheet_hierarchy_digest_v1(p_manifest);
 input_digest:=private.wm_spreadsheet_hierarchy_digest_v1(jsonb_build_array(p_folder_id,btrim(p_name),coalesce(p_description,''),btrim(p_primary_label),p_columns,manifest_digest));
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(actor,p_workspace_id,p_request_id);
 SELECT * INTO prior FROM private.wm_spreadsheet_hierarchy_plans_v1 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id;
 IF FOUND THEN
  IF p_ordered_columns IS NOT NULL OR EXISTS(SELECT 1 FROM private.wm_spreadsheet_review_plans_v2 u WHERE u.actor_id=actor AND u.workspace_id=p_workspace_id AND u.request_id=p_request_id)
  THEN RAISE EXCEPTION 'Unified hierarchy requires original unified receipt' USING ERRCODE='PT409'; END IF;
  IF prior.input_digest IS DISTINCT FROM input_digest THEN RAISE EXCEPTION 'Hierarchy review changed; reconcile original import' USING ERRCODE='PT409'; END IF;
  IF private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,prior.board_id) IS DISTINCT FROM actor OR public.work_board_access(prior.board_id,'manage') IS DISTINCT FROM TRUE
   THEN RAISE EXCEPTION 'Hierarchy creation receipt denied' USING ERRCODE='42501'; END IF;
  RETURN prior.create_receipt;
 END IF;
 -- Refuse adoption of an existing legacy intent; only a fresh transaction can
 -- rename the exact starter group or create group receipts.
 IF EXISTS(SELECT 1 FROM private.wm_spreadsheet_board_intents WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id)
 THEN RAISE EXCEPTION 'Original request is not a hierarchy creation' USING ERRCODE='PT409'; END IF;
 -- Validate all source structure before ANY Board write.
 FOR g IN SELECT value FROM jsonb_array_elements(p_manifest->'groups') LOOP
  group_title:=btrim(coalesce(g->>'name',''));
  IF jsonb_typeof(g) IS DISTINCT FROM 'object' OR char_length(group_title) NOT BETWEEN 1 AND 120 OR lower(group_title)=ANY(titles)
    OR jsonb_typeof(g->'sourceRow') IS DISTINCT FROM 'number' OR coalesce(g->>'sourceRow','') !~ '^[0-9]{1,7}$'
    OR jsonb_typeof(g->'parents') IS DISTINCT FROM 'array' OR jsonb_array_length(g->'parents') NOT BETWEEN 1 AND 8000
  THEN RAISE EXCEPTION 'Invalid or repeated hierarchy group' USING ERRCODE='22023'; END IF;
  physical_row:=(g->>'sourceRow')::integer;
  IF physical_row<=last_row OR physical_row>1048576 THEN RAISE EXCEPTION 'Invalid hierarchy group row order' USING ERRCODE='22023'; END IF;
  last_row:=physical_row; source_rows:=array_append(source_rows,physical_row); titles:=array_append(titles,lower(group_title)); group_index:=group_index+1;
  FOR parent IN SELECT value FROM jsonb_array_elements(g->'parents') LOOP
   source_id:=coalesce(parent->>'sourceId','');
   IF jsonb_typeof(parent) IS DISTINCT FROM 'object' OR jsonb_typeof(parent->'sourceId') IS DISTINCT FROM 'string'
    OR source_id !~ '^[0-9]{1,32}$' OR source_id !~ '[1-9]' OR ltrim(source_id,'0')=ANY(ids)
    OR jsonb_typeof(parent->'sourceRow') IS DISTINCT FROM 'number' OR coalesce(parent->>'sourceRow','') !~ '^[0-9]{1,7}$'
    OR jsonb_typeof(parent->'ordinal') IS DISTINCT FROM 'number' OR parent->>'ordinal' IS DISTINCT FROM parent_index::text
    OR coalesce(parent->>'payloadDigest','') !~ '^[a-f0-9]{64}$'
    OR jsonb_typeof(parent->'children') IS DISTINCT FROM 'array' OR jsonb_array_length(parent->'children')>200
   THEN RAISE EXCEPTION 'Invalid or duplicate source parent identity' USING ERRCODE='22023'; END IF;
   physical_row:=(parent->>'sourceRow')::integer;
   IF physical_row<=last_row OR physical_row>1048576 THEN RAISE EXCEPTION 'Invalid hierarchy parent row order' USING ERRCODE='22023'; END IF;
   last_row:=physical_row; source_rows:=array_append(source_rows,physical_row); ids:=array_append(ids,ltrim(source_id,'0')); identity_values:=array_append(identity_values,source_id); identity_rows:=array_append(identity_rows,physical_row); identity_kinds:=array_append(identity_kinds,'parent'); parent_index:=parent_index+1;
   FOR child IN SELECT value FROM jsonb_array_elements(parent->'children') LOOP
    source_id:=coalesce(child->>'sourceId','');
    IF jsonb_typeof(child) IS DISTINCT FROM 'object' OR jsonb_typeof(child->'sourceId') IS DISTINCT FROM 'string'
      OR source_id !~ '^[0-9]{1,32}$' OR source_id !~ '[1-9]' OR ltrim(source_id,'0')=ANY(ids)
      OR jsonb_typeof(child->'sourceRow') IS DISTINCT FROM 'number' OR coalesce(child->>'sourceRow','') !~ '^[0-9]{1,7}$'
      OR coalesce(child->>'payloadDigest','') !~ '^[a-f0-9]{64}$'
    THEN RAISE EXCEPTION 'Invalid or duplicate source child identity' USING ERRCODE='22023'; END IF;
    physical_row:=(child->>'sourceRow')::integer;
    IF physical_row<=last_row OR physical_row>1048576 THEN RAISE EXCEPTION 'Invalid hierarchy child row order' USING ERRCODE='22023'; END IF;
    last_row:=physical_row;source_rows:=array_append(source_rows,physical_row);ids:=array_append(ids,ltrim(source_id,'0'));identity_values:=array_append(identity_values,source_id);identity_rows:=array_append(identity_rows,physical_row);identity_kinds:=array_append(identity_kinds,'child');child_count:=child_count+1;
   END LOOP;
   IF parent_index+child_count>8000 THEN RAISE EXCEPTION 'Hierarchy exceeds 8000 source items' USING ERRCODE='22023'; END IF;
  END LOOP;
 END LOOP;
 FOR structural IN SELECT value FROM jsonb_array_elements(p_manifest->'structuralRows') LOOP
  IF jsonb_typeof(structural) IS DISTINCT FROM 'number' OR (structural#>>'{}') !~ '^[0-9]{1,7}$'
  THEN RAISE EXCEPTION 'Invalid hierarchy structural row' USING ERRCODE='22023'; END IF;
  physical_row:=(structural#>>'{}')::integer;
  IF physical_row NOT BETWEEN 1 AND 1048576 OR physical_row=ANY(source_rows)
  THEN RAISE EXCEPTION 'Repeated hierarchy structural row' USING ERRCODE='22023'; END IF;
  source_rows:=array_append(source_rows,physical_row);
 END LOOP;
 FOR decision IN SELECT value FROM jsonb_array_elements(p_manifest->'review'->'decisions') LOOP
  IF jsonb_typeof(decision) IS DISTINCT FROM 'object' OR coalesce(decision->>'action','') NOT IN ('retain','exclude')
    OR char_length(btrim(coalesce(decision->>'reason',''))) NOT BETWEEN 1 AND 500
    OR jsonb_typeof(decision->'row') IS DISTINCT FROM 'number' OR coalesce(decision->>'row','') !~ '^[0-9]{1,7}$'
    OR (decision->>'action'='retain' AND (jsonb_typeof(decision->'mappings') IS DISTINCT FROM 'array' OR jsonb_array_length(decision->'mappings') NOT BETWEEN 1 AND 100))
    OR (decision->>'action'='exclude' AND decision?'mappings')
  THEN RAISE EXCEPTION 'Explicit hierarchy row review required' USING ERRCODE='22023'; END IF;
  physical_row:=(decision->>'row')::integer;
  IF physical_row NOT BETWEEN 1 AND 1048576 OR physical_row=ANY(source_rows)
  THEN RAISE EXCEPTION 'Repeated or structural source review row' USING ERRCODE='22023'; END IF;
  source_rows:=array_append(source_rows,physical_row);
  IF decision->>'action'='retain' THEN
   origins:='{}';
   FOR retained IN SELECT value FROM jsonb_array_elements(decision->'mappings') LOOP
    IF jsonb_typeof(retained) IS DISTINCT FROM 'object' OR retained->'sourceRow' IS DISTINCT FROM to_jsonb(physical_row)
      OR jsonb_typeof(retained->'sourceColumn') IS DISTINCT FROM 'number' OR coalesce(retained->>'sourceColumn','') !~ '^[0-9]{1,3}$'
      OR jsonb_typeof(retained->'targetSourceId') IS DISTINCT FROM 'string'
      OR jsonb_typeof(retained->'targetColumn') IS DISTINCT FROM 'number' OR coalesce(retained->>'targetColumn','') !~ '^[0-9]{1,2}$'
      OR char_length(btrim(coalesce(retained->>'targetColumnName',''))) NOT BETWEEN 1 AND 80
      OR lower(btrim(retained->>'targetColumnName')) IN ('name','subitems','item id (auto generated)')
      OR NOT retained?'value' OR NOT coalesce(char_length(btrim(retained->>'value'))>0,false)
      OR char_length(btrim(coalesce(retained->>'reviewedKey',''))) NOT BETWEEN 1 AND 240
      OR NOT retained?'reviewedValue' OR jsonb_typeof(retained->'reviewedValue')='null'
      OR jsonb_typeof(retained->'reviewedValue')='string' AND btrim(retained->>'reviewedValue')=''
    THEN RAISE EXCEPTION 'Explicit retained source cell mapping and typed value required' USING ERRCODE='22023'; END IF;
    origin_index:=(retained->>'sourceColumn')::integer;target_index:=(retained->>'targetColumn')::integer;
    identity_index:=array_position(identity_values,retained->>'targetSourceId');
    target_key:=(retained->>'targetSourceId')||':'||target_index::text;
    IF origin_index>255 OR origin_index=ANY(origins) OR target_index<2 OR target_key=ANY(review_targets)
     OR identity_index IS NULL OR retained->'targetRow' IS DISTINCT FROM to_jsonb(identity_rows[identity_index])
    THEN RAISE EXCEPTION 'Repeated or invalid retained hierarchy target' USING ERRCODE='22023'; END IF;
    IF ((retained->>'targetSourceId')||':'||(retained->>'reviewedKey'))=ANY(review_keys)
      OR (identity_kinds[identity_index]='parent' AND (
       retained->>'reviewedKey' IS DISTINCT FROM retained->>'targetColumnName'
       OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_manifest->'mappings') x WHERE x->>'source'=retained->>'reviewedKey' AND x->>'action'='existing')))
      OR (identity_kinds[identity_index]='child' AND NOT (
       (retained->>'reviewedKey'='owner_id' AND lower(retained->>'targetColumnName')='owner')
       OR (retained->>'reviewedKey'='status' AND lower(retained->>'targetColumnName')='status')
       OR (retained->>'reviewedKey'='due_date' AND lower(retained->>'targetColumnName')='date')
       OR (retained->>'reviewedKey'='due_time' AND lower(retained->>'targetColumnName')='time')))
    THEN RAISE EXCEPTION 'Retained hierarchy value requires exact supported typed target' USING ERRCODE='22023'; END IF;
    origins:=array_append(origins,origin_index);review_targets:=array_append(review_targets,target_key);
    review_keys:=array_append(review_keys,(retained->>'targetSourceId')||':'||(retained->>'reviewedKey'));
   END LOOP;
  END IF;
 END LOOP;
 IF cardinality(source_rows) IS DISTINCT FROM (p_manifest->>'sourceRowCount')::integer OR cardinality(source_rows)>20070 THEN
  RAISE EXCEPTION 'Hierarchy reviewed source coverage differs' USING ERRCODE='22023'; END IF;
 -- No duplicate source mapping, no generated column or role assumptions.
 FOR m IN SELECT value FROM jsonb_array_elements(p_manifest->'mappings') LOOP
  name:=btrim(coalesce(m->>'source',''));
  IF jsonb_typeof(m) IS DISTINCT FROM 'object' OR char_length(name) NOT BETWEEN 1 AND 240 OR lower(name)=ANY(sources)
     OR coalesce(m->>'action','') NOT IN ('item','existing') THEN RAISE EXCEPTION 'Invalid hierarchy source mapping' USING ERRCODE='22023'; END IF;
  sources:=array_append(sources,lower(name));
  IF m->>'action'='item' THEN
   IF m?'columnName' OR name IS DISTINCT FROM btrim(p_primary_label) THEN RAISE EXCEPTION 'Hierarchy primary mapping differs' USING ERRCODE='22023'; END IF;
   item_mapping_count:=item_mapping_count+1;
  ELSE
   IF char_length(btrim(coalesce(m->>'columnName',''))) NOT BETWEEN 1 AND 80
      OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_columns) c WHERE c->>'name'=m->>'columnName' AND c->>'data_type'<>'files')
    THEN RAISE EXCEPTION 'Invalid hierarchy scalar destination mapping' USING ERRCODE='22023'; END IF;
  END IF;
 END LOOP;
 IF item_mapping_count<>1 THEN RAISE EXCEPTION 'Hierarchy requires one primary Item mapping' USING ERRCODE='22023'; END IF;
 board:=private.wm_spreadsheet_review_native_create_v2(p_request_id,p_workspace_id,p_folder_id,p_name,p_description,p_primary_label,p_columns,p_ordered_columns,coalesce(p_review_digest,manifest_digest));
 IF private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,board) IS DISTINCT FROM actor OR public.work_board_access(board,'manage') IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Hierarchy Board creation denied' USING ERRCODE='42501'; END IF;
 -- Newly created Board is not visible to concurrent sessions before commit.
 IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=board)<>1
 OR EXISTS(SELECT 1 FROM public.work_board_items WHERE board_id=board)
 THEN RAISE EXCEPTION 'Hierarchy starter Board is not empty' USING ERRCODE='PT409'; END IF;
 SELECT id INTO starter FROM public.work_board_groups WHERE board_id=board;
 IF private.wm_r143c_hidden_v1(starter) IS TRUE THEN RAISE EXCEPTION 'Hierarchy starter group unavailable' USING ERRCODE='42501'; END IF;
 group_index:=0;
 FOR g IN SELECT value FROM jsonb_array_elements(p_manifest->'groups') LOOP
  group_title:=btrim(g->>'name');
  IF group_index=0 THEN
   group_uuid:=starter;
   IF NOT EXISTS(SELECT 1 FROM public.work_board_groups x WHERE x.id=starter AND x.title=group_title)
   THEN PERFORM public.wm_update_board_group(starter,group_title); END IF;
  ELSE group_uuid:=public.wm_add_board_group(board,group_title); END IF;
  IF NOT EXISTS(SELECT 1 FROM public.work_board_groups x WHERE x.id=group_uuid AND x.board_id=board AND x.title=group_title AND x.position=group_index)
  THEN RAISE EXCEPTION 'Hierarchy group receipt differs' USING ERRCODE='PT409'; END IF;
  group_receipts:=group_receipts||jsonb_build_array(jsonb_build_object('sourceRow',(g->>'sourceRow')::integer,'name',group_title,'groupId',group_uuid));
  group_index:=group_index+1;
 END LOOP;
 -- Explicit destination names only at creation, then freeze exact actual UUIDs.
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'type',c.data_type,'config',c.config,'systemKey',c.system_key) ORDER BY c.id),'[]') INTO column_receipts
 FROM public.work_board_columns c WHERE c.board_id=board;
 IF jsonb_array_length(column_receipts)<>jsonb_array_length(coalesce(p_ordered_columns,p_columns))
 THEN RAISE EXCEPTION 'Hierarchy created schema differs' USING ERRCODE='PT409'; END IF;
 FOR m IN SELECT value FROM jsonb_array_elements(p_manifest->'mappings') LOOP
  IF m->>'action'='item' THEN mapped:=mapped||jsonb_build_array(jsonb_build_object('source',m->>'source','action','item'));
  ELSE
   SELECT c.id INTO column_id FROM public.work_board_columns c WHERE c.board_id=board AND c.name=m->>'columnName' AND c.system_key IS NULL AND c.data_type<>'files'
   AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_columns) x WHERE x->>'name'=c.name AND x->>'data_type'=c.data_type);
   IF NOT FOUND OR column_id=ANY(mapped_columns) THEN RAISE EXCEPTION 'Hierarchy destination mapping differs' USING ERRCODE='PT409'; END IF;
   mapped_columns:=array_append(mapped_columns,column_id);
   mapped:=mapped||jsonb_build_array(jsonb_build_object('source',m->>'source','action','existing','columnId',column_id));
  END IF;
 END LOOP;
 SELECT updated_at INTO board_revision FROM public.work_boards WHERE id=board;
 result:=jsonb_build_object('contract','wm-spreadsheet-hierarchy-create-v1','boardId',board,'requestId',p_request_id,'manifestDigest',manifest_digest,
  'groups',group_receipts,'columns',column_receipts,'mappings',mapped,'parentCount',parent_index,'childCount',child_count,'updatedAt',board_revision);
 INSERT INTO private.wm_spreadsheet_hierarchy_plans_v1 VALUES(actor,p_workspace_id,p_request_id,board,input_digest,manifest_digest,group_receipts,column_receipts,mapped,parent_index,child_count,result);
 INSERT INTO private.wm_spreadsheet_hierarchy_rows_v1(actor_id,workspace_id,request_id,source_row,source_id,kind,parent_source_id,ordinal,group_id,payload_digest)
 WITH source_parents AS (
   SELECT p.value AS parent_row,(r.value->>'groupId')::uuid AS group_id
   FROM jsonb_array_elements(p_manifest->'groups') g(value)
   JOIN jsonb_array_elements(group_receipts) r(value) ON r.value->'sourceRow'=g.value->'sourceRow'
   CROSS JOIN LATERAL jsonb_array_elements(g.value->'parents') p(value)
 )
 SELECT actor,p_workspace_id,p_request_id,(p.parent_row->>'sourceRow')::integer,p.parent_row->>'sourceId','parent',NULL::text,(p.parent_row->>'ordinal')::integer,p.group_id,p.parent_row->>'payloadDigest'
 FROM source_parents p
 UNION ALL
 SELECT actor,p_workspace_id,p_request_id,(c.value->>'sourceRow')::integer,c.value->>'sourceId','child',p.parent_row->>'sourceId',NULL::integer,p.group_id,c.value->>'payloadDigest'
 FROM source_parents p CROSS JOIN LATERAL jsonb_array_elements(p.parent_row->'children') c(value);
 -- Store only canonical typed value hashes, not raw source values. Subsequent
 -- writer requests must include every explicitly retained value at its exact
 -- reviewed scalar/default-child key; a missing value cannot be silently dropped.
 WITH retained_by_target AS (
  SELECT m.value->>'targetSourceId' AS source_id,
    jsonb_object_agg(m.value->>'reviewedKey',private.wm_spreadsheet_hierarchy_digest_v1(m.value->'reviewedValue')) AS hashes
  FROM jsonb_array_elements(p_manifest->'review'->'decisions') d(value)
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN d.value->>'action'='retain' THEN d.value->'mappings' ELSE '[]'::jsonb END) m(value)
  GROUP BY m.value->>'targetSourceId'
 )
 UPDATE private.wm_spreadsheet_hierarchy_rows_v1 r SET retained_digests=t.hashes
 FROM retained_by_target t WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.source_id=t.source_id;
 RETURN result;
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'Hierarchy creation busy; review before retrying' USING ERRCODE='PT409';
END $body$;

REVOKE ALL ON FUNCTION private.wm_spreadsheet_hierarchy_create_core_v2(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
-- Same public legacy scalar entry point, reuses the exact same validated core.
CREATE OR REPLACE FUNCTION public.wm_spreadsheet_hierarchy_create_once_v1(
 p_request_id uuid,p_workspace_id uuid,p_folder_id uuid,p_name text,p_description text,p_primary_label text,p_columns jsonb,p_manifest jsonb)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $body$
 SELECT private.wm_spreadsheet_hierarchy_create_core_v2(p_request_id,p_workspace_id,p_folder_id,p_name,p_description,p_primary_label,p_columns,p_manifest,NULL::jsonb,NULL::text)
$body$;

-- Complete reviewed manifest, immutable identity. Typed mutation RPCs deliberately
-- are NOT installed by this diagnostic.
CREATE FUNCTION public.wm_spreadsheet_review_create_once_v2(
 p_request_id uuid,p_workspace_id uuid,p_folder_id uuid,p_name text,p_description text,p_primary_label text,p_plan jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_hierarchy_session_v1(p_workspace_id);
 digest text; prior private.wm_spreadsheet_review_plans_v2%ROWTYPE; b uuid;
 ordered jsonb; scalars jsonb; reviewed_rows jsonb; reviewed_cells jsonb; h jsonb; h_receipt jsonb;
 receipt jsonb; column_receipts jsonb; group_receipts jsonb;
 c record; targets uuid[]; chosen uuid[]:='{}'; preview jsonb;
BEGIN
 IF p_request_id IS NULL OR jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
 OR p_plan->>'contract' IS DISTINCT FROM 'wm-spreadsheet-review-v2' OR p_plan->'complete' IS DISTINCT FROM 'true'::jsonb
 OR coalesce(p_plan->>'workbookSha256','') !~ '^[a-f0-9]{64}$'
 OR octet_length(p_plan::text)>2097152 OR jsonb_typeof(p_plan->'columns') IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_plan->'columns') NOT BETWEEN 1 AND 30
 OR jsonb_typeof(p_plan->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(p_plan->'rows') NOT BETWEEN 1 AND 8000
 OR jsonb_typeof(p_plan->'cells') IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'Complete bounded special import review required' USING ERRCODE='22023'; END IF;
 ordered:=p_plan->'columns';reviewed_rows:=p_plan->'rows';reviewed_cells:=p_plan->'cells';h:=p_plan->'hierarchy';
 IF h='null'::jsonb THEN h:=NULL; END IF;
 digest:=private.wm_spreadsheet_hierarchy_digest_v1(jsonb_build_array('wm-spreadsheet-review-v2',p_folder_id,btrim(p_name),coalesce(p_description,''),btrim(p_primary_label),p_plan));
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(a,p_workspace_id,p_request_id);
 SELECT * INTO prior FROM private.wm_spreadsheet_review_plans_v2 WHERE actor_id=a AND workspace_id=p_workspace_id AND request_id=p_request_id;
 IF FOUND THEN
  IF prior.input_digest IS DISTINCT FROM digest THEN RAISE EXCEPTION 'Reviewed import changed' USING ERRCODE='PT409'; END IF;
  IF private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,prior.board_id) IS DISTINCT FROM a OR public.work_board_access(prior.board_id,'manage') IS DISTINCT FROM TRUE
  THEN RAISE EXCEPTION 'Original Board receipt denied' USING ERRCODE='42501'; END IF;
  RETURN prior.receipt;
 END IF;
 IF EXISTS(SELECT 1 FROM private.wm_spreadsheet_board_intents WHERE actor_id=a AND workspace_id=p_workspace_id AND request_id=p_request_id)
 THEN RAISE EXCEPTION 'Original request is not a unified review' USING ERRCODE='PT409'; END IF;
 -- Explicit normalized source names, no typed content disguised as scalar config.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(ordered) q
 WHERE jsonb_typeof(q) IS DISTINCT FROM 'object' OR q->>'name' IS DISTINCT FROM btrim(q->>'name')
 OR char_length(coalesce(q->>'name','')) NOT BETWEEN 1 AND 80
 OR coalesce(q->>'data_type','') NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','files','doc','connect','formula')
 OR jsonb_typeof(q->'config') IS DISTINCT FROM 'object'
 OR (q->>'data_type' IN ('files','doc','connect','formula') AND q->'config' IS DISTINCT FROM '{}'::jsonb)
 OR (q->>'data_type' NOT IN ('formula','connect') AND q?'setup'))
 OR (SELECT count(DISTINCT lower(q->>'name')) FROM jsonb_array_elements(ordered) q)<>jsonb_array_length(ordered)
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(ordered) q WHERE q->>'data_type' IN ('files','doc','connect','formula'))
 THEN RAISE EXCEPTION 'Invalid reviewed ordered columns' USING ERRCODE='22023'; END IF;
 -- Exact parent ordinals and source row references; typed expectations include
 -- every Files/Doc/Connect cell (explicit/blank/excluded), formulas are column config.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(reviewed_rows) WITH ORDINALITY q(value,n)
  WHERE q.value->'ordinal' IS DISTINCT FROM to_jsonb(q.n-1)
   OR coalesce(q.value->>'sourceRow','') !~ '^[0-9]{1,7}$' OR jsonb_typeof(q.value->'sourceRow') IS DISTINCT FROM 'number'
   OR (q.value->>'sourceRow')::integer NOT BETWEEN 1 AND 1048576
   OR coalesce(q.value->>'payloadDigest','') !~ '^[a-f0-9]{64}$')
 OR (SELECT count(DISTINCT q->>'sourceRow') FROM jsonb_array_elements(reviewed_rows) q)<>jsonb_array_length(reviewed_rows)
 THEN RAISE EXCEPTION 'Invalid reviewed parent identity' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(reviewed_cells) q
  WHERE coalesce(q->>'ordinal','') !~ '^[0-9]{1,4}$' OR coalesce(q->>'position','') !~ '^[0-9]{1,2}$'
  OR jsonb_typeof(q->'ordinal') IS DISTINCT FROM 'number' OR jsonb_typeof(q->'position') IS DISTINCT FROM 'number'
  OR coalesce(q->>'action','') NOT IN ('explicit','blank','excluded')
  OR coalesce(q->>'payloadDigest','') !~ '^[a-f0-9]{64}$'
  OR (q->>'action'='excluded' AND char_length(btrim(coalesce(q->>'reason',''))) NOT BETWEEN 1 AND 500))
 THEN RAISE EXCEPTION 'Invalid typed cell review' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(reviewed_cells) q
  WHERE (q->>'ordinal')::integer>=jsonb_array_length(reviewed_rows) OR (q->>'position')::integer>=jsonb_array_length(ordered)
  OR q->'sourceRow' IS DISTINCT FROM reviewed_rows->((q->>'ordinal')::integer)->'sourceRow'
  OR coalesce(ordered->((q->>'position')::integer)->>'data_type','') NOT IN ('files','doc','connect')
  OR (q->>'action'='explicit' AND ordered->((q->>'position')::integer)->>'data_type'='connect'
      AND ordered->((q->>'position')::integer)->'setup'->>'action' IS DISTINCT FROM 'reviewed'))
 OR (SELECT count(DISTINCT (q->>'ordinal',q->>'position')) FROM jsonb_array_elements(reviewed_cells) q)<>jsonb_array_length(reviewed_cells)
 OR jsonb_array_length(reviewed_cells)<>jsonb_array_length(reviewed_rows)*(SELECT count(*) FROM jsonb_array_elements(ordered) q WHERE q->>'data_type' IN ('files','doc','connect'))
 THEN RAISE EXCEPTION 'Typed source cell coverage differs' USING ERRCODE='22023'; END IF;
 FOR c IN SELECT q.value,q.n-1 pos FROM jsonb_array_elements(ordered) WITH ORDINALITY q(value,n) WHERE q.value->>'data_type' IN ('formula','connect') LOOP
  IF jsonb_typeof(c.value->'setup') IS DISTINCT FROM 'object' OR coalesce(c.value->'setup'->>'action','') NOT IN ('reviewed','excluded')
  OR (c.value->'setup'->>'action'='excluded' AND char_length(btrim(coalesce(c.value->'setup'->>'reason',''))) NOT BETWEEN 1 AND 500)
  THEN RAISE EXCEPTION 'Explicit typed setup review required' USING ERRCODE='22023'; END IF;
  IF c.value->'setup'->>'action'='excluded' THEN CONTINUE; END IF;
  IF c.value->>'data_type'='formula' THEN
   IF coalesce(c.value->'setup'->>'payloadDigest','') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Formula reviewed config digest required' USING ERRCODE='22023'; END IF;
   CONTINUE;
  END IF;
  preview:=c.value->'setup'->'preview';
  IF jsonb_typeof(preview->'targets') IS DISTINCT FROM 'array' OR jsonb_array_length(preview->'targets') NOT BETWEEN 1 AND 10
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(preview->'targets') q WHERE coalesce(q->>'boardId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
  THEN RAISE EXCEPTION 'Exact prospective Connect review required' USING ERRCODE='22023'; END IF;
  SELECT array_agg((q->>'boardId')::uuid ORDER BY q->>'boardId') INTO targets FROM jsonb_array_elements(preview->'targets') q;
  IF targets&&chosen THEN RAISE EXCEPTION 'Repeated target across Connect columns requires separate reviewed sequencing' USING ERRCODE='22023'; END IF;
  IF private.wm_spreadsheet_connect_prospective_v2(p_workspace_id,p_request_id,p_name,c.pos::integer,targets) IS DISTINCT FROM preview
  THEN RAISE EXCEPTION 'Reviewed Connect target revision or capacity changed' USING ERRCODE='PT409'; END IF;
  chosen:=chosen||targets;
 END LOOP;
 SELECT coalesce(jsonb_agg(q.value ORDER BY q.n),'[]') INTO scalars FROM jsonb_array_elements(ordered) WITH ORDINALITY q(value,n)
 WHERE value->>'data_type' NOT IN ('files','doc','connect','formula');
 IF h IS NOT NULL THEN
  -- The shared native creator is invoked inside the exact hierarchy validator;
  -- hierarchy must bind the same immutable ordered parent source identities.
  IF jsonb_typeof(h->'groups') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements(h->'groups') g WHERE jsonb_typeof(g->'parents') IS DISTINCT FROM 'array')
  THEN RAISE EXCEPTION 'Hierarchy group manifest required' USING ERRCODE='22023'; END IF;
  IF (SELECT coalesce(jsonb_agg(jsonb_build_object('ordinal',p->'ordinal','sourceRow',p->'sourceRow','payloadDigest',p->'payloadDigest') ORDER BY (p->>'ordinal')::integer),'[]') FROM jsonb_array_elements(h->'groups') g CROSS JOIN LATERAL jsonb_array_elements(g->'parents') p)
       IS DISTINCT FROM reviewed_rows THEN RAISE EXCEPTION 'Hierarchy parent identities differ' USING ERRCODE='22023'; END IF;
  h_receipt:=private.wm_spreadsheet_hierarchy_create_core_v2(p_request_id,p_workspace_id,p_folder_id,p_name,p_description,p_primary_label,scalars,h,ordered,digest);
  b:=(h_receipt->>'boardId')::uuid;
 ELSE
  b:=private.wm_spreadsheet_review_native_create_v2(p_request_id,p_workspace_id,p_folder_id,p_name,p_description,p_primary_label,scalars,ordered,digest);
 END IF;
 IF private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,b) IS DISTINCT FROM a OR public.work_board_access(b,'manage') IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Unified native Board unavailable' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'type',x.data_type,'position',x.position,'columnKey',x.column_key,'config',x.config) ORDER BY x.position),'[]') INTO column_receipts FROM public.work_board_columns x WHERE x.board_id=b;
 IF h_receipt IS NOT NULL THEN group_receipts:=h_receipt->'groups';
 ELSE SELECT jsonb_agg(jsonb_build_object('groupId',g.id,'name',g.title) ORDER BY g.position) INTO group_receipts FROM public.work_board_groups g WHERE g.board_id=b; END IF;
 receipt:=jsonb_build_object('contract','wm-spreadsheet-review-create-v2','requestId',p_request_id,'boardId',b,'digest',digest,'columns',column_receipts,'groups',group_receipts,
  'hierarchy',h_receipt,'updatedAt',(SELECT updated_at FROM public.work_boards WHERE id=b));
 INSERT INTO private.wm_spreadsheet_review_plans_v2 VALUES(a,p_workspace_id,p_request_id,b,digest,receipt);
 INSERT INTO private.wm_spreadsheet_review_columns_v2
 SELECT a,p_workspace_id,p_request_id,x.position,x.id,x.name,x.data_type,x.column_key,private.wm_spreadsheet_hierarchy_digest_v1(x.config),
  CASE WHEN (ordered->x.position)?'setup' THEN private.wm_spreadsheet_hierarchy_digest_v1(ordered->x.position->'setup') END
 FROM public.work_board_columns x WHERE x.board_id=b;
 INSERT INTO private.wm_spreadsheet_review_rows_v2 SELECT a,p_workspace_id,p_request_id,(q->>'ordinal')::integer,(q->>'sourceRow')::integer,q->>'payloadDigest' FROM jsonb_array_elements(reviewed_rows) q;
 INSERT INTO private.wm_spreadsheet_review_cells_v2 SELECT a,p_workspace_id,p_request_id,(q->>'ordinal')::integer,(q->>'position')::integer,q->>'action',q->>'payloadDigest' FROM jsonb_array_elements(reviewed_cells) q;
 RETURN receipt;
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'Unified import busy; review before retrying' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_review_create_once_v2(uuid,uuid,uuid,text,text,text,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_review_create_once_v2(uuid,uuid,uuid,text,text,text,jsonb) TO authenticated;
COMMIT;
