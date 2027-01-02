-- CP-BOARD-IMPORT-PARITY-01D.4C DRAFT: hierarchy receipts, additive only.
-- Requires exact 01D3 independent identified row-core (genuine signed acceptance) and current Type16. Standalone hierarchy supports only existing 11 scalar types; special columns deferred unified creator.
BEGIN;
-- BEGIN EXACT PREFLIGHT (modeled fixture may not run this block)
DO $guard$
DECLARE r record; p oid;
BEGIN
 FOR r IN SELECT * FROM (VALUES
  ('public.wm_create_board_configured(text,text,jsonb)','c48d2103879276db477c1fa0265e8097',true),
  ('private.wm_status_assert_copy_safe_v1(uuid)','f893d7cd790522a5516bde5274854fe1',false),
  ('public.wm_spreadsheet_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text)','89009eed97c27fe619e21486e74b2fb0',true),
  ('public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb)','3d097286b1bb836b4205a3d0ef9e5ad7',true),
  ('public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)','a329831abda92f8ac1974ea433f25088',true),
  ('public.wm_import_board_wizard_extended_atomic(uuid,timestamptz,jsonb)','ea03c64737bf6f3d57c6d9513c724e3b',true),
  ('public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)','42aaba0e36faec4b46ef94c03896a22a',true),
  ('private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid)','56204b3195e62c0ad5d40317d3341b58',false),
  ('public.wm_add_board_group(uuid,text)','8385d448a485232bc3aaff516d83ee98',true),
  ('public.wm_update_board_group(uuid,text)','cdaec3c5c832a2bdefde809818becca5',true),
  ('public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb)','5b2f5b5b63609dac0810870755ed6940',true),
  ('public.wm_board_subitems_mutate_v2(uuid,uuid,text,uuid,timestamptz,jsonb)','bea00ab7ecd1f47c20be9919c64c8f16',true),
  ('public.wm_board_subitems_read_v2(uuid,uuid)','368472cbecaf047e89f50de67fcb1078',true),
  ('private.wm_subitem_scope_v1(uuid,uuid,text)','7c339f2f62d60282b31ae2cfe3bc3555',false),
  ('private.wm_board_config_session_active()','a56f98bfe3c2ac0e74f76eb3f504323f',false),
  ('private.wm_r142_ordinary_board_v1(uuid,text)','9fce951b55ceb684e2b67abb47ad86d8',false),
  ('private.wm_r143c_hidden_v1(uuid)','4e18773c1b278439280ed76474904823',false)
 ) f(signature,body_md5,auth_execute) LOOP
  p:=to_regprocedure(r.signature);
  IF p IS NULL OR NOT EXISTS(SELECT 1 FROM pg_proc x WHERE x.oid=p
     -- Exact source/live LF equality for only these two v2 routines: live
     -- stores CRLF, registered migration stores LF. All other raw guards remain.
     AND (CASE WHEN r.signature IN (
      'public.wm_board_subitems_mutate_v2(uuid,uuid,text,uuid,timestamptz,jsonb)',
      'public.wm_board_subitems_read_v2(uuid,uuid)')
      THEN md5(replace(x.prosrc,chr(13)||chr(10),chr(10))) ELSE md5(x.prosrc) END)=r.body_md5
     AND pg_get_userbyid(x.proowner)='postgres' AND x.prosecdef=(r.signature<>'private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid)')
     AND has_function_privilege('authenticated',x.oid,'EXECUTE')=r.auth_execute
     AND NOT has_function_privilege('anon',x.oid,'EXECUTE')
     AND NOT has_function_privilege('service_role',x.oid,'EXECUTE')
     AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(x.proacl,acldefault('f',x.proowner))) z WHERE z.grantee=0 AND z.privilege_type='EXECUTE'))
  THEN RAISE EXCEPTION 'Hierarchy prerequisite body/ACL changed: %',r.signature; END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_proc x WHERE x.oid=to_regprocedure('public.work_board_normalize_column_config(text,jsonb)')
    -- The registered replay source and installed same-name ledger source
    -- differ by exactly three comment lines. Accept only these two raw hashes.
    AND md5(x.prosrc) IN ('7a30da182caa178c7978ca7bd1dd461f','a3e063bcef37174a05ea300a4085b3e4') AND NOT x.prosecdef
    AND x.proacl::text='{postgres=X/postgres}')
 OR NOT EXISTS(SELECT 1 FROM pg_proc x WHERE x.oid=to_regprocedure('public.work_board_normalize_column_shape(text,jsonb)')
    AND md5(replace(x.prosrc,E'\r\n',E'\n'))='b6f726433cdfacd00f76ca86ea8e0570'
    AND NOT x.prosecdef AND x.proacl IS NULL)
 THEN RAISE EXCEPTION 'Hierarchy schema normalizer body or ACL changed'; END IF;
END $guard$;
-- END EXACT PREFLIGHT

CREATE TABLE private.wm_spreadsheet_hierarchy_plans_v1 (
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL,
 board_id uuid NOT NULL, input_digest text NOT NULL, manifest_digest text NOT NULL,
 group_receipts jsonb NOT NULL, column_receipts jsonb NOT NULL, mappings jsonb NOT NULL,
 parent_count integer NOT NULL CHECK(parent_count BETWEEN 1 AND 8000),
 child_count integer NOT NULL CHECK(child_count BETWEEN 0 AND 7999), create_receipt jsonb NOT NULL,
 PRIMARY KEY(actor_id,workspace_id,request_id),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_board_intents(actor_id,workspace_id,request_id)
);
CREATE TABLE private.wm_spreadsheet_hierarchy_rows_v1 (
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL,
 source_row integer NOT NULL CHECK(source_row BETWEEN 1 AND 1048576),
 source_id text NOT NULL CHECK(source_id ~ '^[0-9]{1,32}$' AND source_id ~ '[1-9]'),
 normalized_source_id text GENERATED ALWAYS AS (ltrim(source_id,'0')) STORED,
 kind text NOT NULL CHECK(kind IN ('parent','child')),
 parent_source_id text, ordinal integer, group_id uuid NOT NULL, payload_digest text NOT NULL,
 resolved_id uuid, receipt jsonb, retained_digests jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(retained_digests)='object'),
 PRIMARY KEY(actor_id,workspace_id,request_id,source_row),
 UNIQUE(actor_id,workspace_id,request_id,source_id),
 UNIQUE(actor_id,workspace_id,request_id,normalized_source_id),
 UNIQUE(actor_id,workspace_id,request_id,ordinal),
 UNIQUE(actor_id,workspace_id,request_id,resolved_id),
 CHECK((kind='parent' AND parent_source_id IS NULL AND ordinal IS NOT NULL AND ordinal BETWEEN 0 AND 7999)
    OR (kind='child' AND parent_source_id IS NOT NULL AND parent_source_id ~ '^[0-9]{1,32}$' AND ordinal IS NULL)),
 CHECK(payload_digest ~ '^[a-f0-9]{64}$'),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_hierarchy_plans_v1(actor_id,workspace_id,request_id)
);
CREATE INDEX wm_spreadsheet_hierarchy_children_v1 ON private.wm_spreadsheet_hierarchy_rows_v1(actor_id,workspace_id,request_id,parent_source_id,source_row);
CREATE TABLE private.wm_spreadsheet_hierarchy_parent_batches_v1(
 actor_id uuid NOT NULL, workspace_id uuid NOT NULL, request_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 0 AND 7999), input_digest text NOT NULL, receipt jsonb NOT NULL,
 PRIMARY KEY(actor_id,workspace_id,request_id,ordinal),
 FOREIGN KEY(actor_id,workspace_id,request_id) REFERENCES private.wm_spreadsheet_hierarchy_plans_v1(actor_id,workspace_id,request_id)
);
ALTER TABLE private.wm_spreadsheet_hierarchy_plans_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_spreadsheet_hierarchy_rows_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_spreadsheet_hierarchy_parent_batches_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_spreadsheet_hierarchy_plans_v1,private.wm_spreadsheet_hierarchy_rows_v1,private.wm_spreadsheet_hierarchy_parent_batches_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.wm_spreadsheet_hierarchy_digest_v1(p_value jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $body$
 SELECT encode(sha256(convert_to(p_value::text,'UTF8')),'hex')
$body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_hierarchy_digest_v1(jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.wm_spreadsheet_hierarchy_session_v1(p_workspace_id uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $body$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
    OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id THEN
  RAISE EXCEPTION 'Signed hierarchy workspace denied' USING ERRCODE='42501';
 END IF;
 RETURN actor;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_hierarchy_session_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
-- Read-only canonical hash service, bounded to the existing import batch budget.
-- Hashes reviewed semantic row objects before physical Board UUIDs exist.
CREATE FUNCTION public.wm_spreadsheet_hierarchy_digests_v1(p_workspace_id uuid,p_values jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $body$
DECLARE actor uuid:=private.wm_spreadsheet_hierarchy_session_v1(p_workspace_id); result jsonb;
BEGIN
 IF jsonb_typeof(p_values) IS DISTINCT FROM 'array' OR jsonb_array_length(p_values) NOT BETWEEN 1 AND 200
  OR octet_length(p_values::text)>262144 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_values) x WHERE jsonb_typeof(x) IS DISTINCT FROM 'object')
 THEN RAISE EXCEPTION 'Invalid bounded hierarchy digest input' USING ERRCODE='22023'; END IF;
 SELECT jsonb_agg(private.wm_spreadsheet_hierarchy_digest_v1(x.value) ORDER BY x.n) INTO result
 FROM jsonb_array_elements(p_values) WITH ORDINALITY x(value,n);
 RETURN result;
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_hierarchy_digests_v1(uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_hierarchy_digests_v1(uuid,jsonb) TO authenticated;

CREATE FUNCTION private.wm_spreadsheet_hierarchy_lock_v1(p_actor uuid,p_workspace_id uuid,p_request_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $body$
BEGIN
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'Hierarchy request ID required' USING ERRCODE='22023'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||p_actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0)) THEN
  RAISE EXCEPTION 'Hierarchy import busy; review before retrying' USING ERRCODE='PT409'; END IF;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_hierarchy_lock_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_spreadsheet_hierarchy_create_once_v1(
 p_request_id uuid,p_workspace_id uuid,p_folder_id uuid,p_name text,p_description text,p_primary_label text,p_columns jsonb,p_manifest jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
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
 board:=public.wm_spreadsheet_board_create_once(p_request_id,p_workspace_id,p_folder_id,p_name,p_description,p_primary_label,p_columns,manifest_digest);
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
 IF jsonb_array_length(column_receipts)<>jsonb_array_length(p_columns)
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
REVOKE ALL ON FUNCTION public.wm_spreadsheet_hierarchy_create_once_v1(uuid,uuid,uuid,text,text,text,jsonb,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_hierarchy_create_once_v1(uuid,uuid,uuid,text,text,text,jsonb,jsonb) TO authenticated;

CREATE FUNCTION private.wm_spreadsheet_hierarchy_group_matches_v1(p_board_id uuid,p_group_id uuid,p_receipts jsonb) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $body$
 SELECT EXISTS(SELECT 1 FROM public.work_board_groups g CROSS JOIN LATERAL jsonb_array_elements(p_receipts) r
  WHERE g.id=p_group_id AND g.board_id=p_board_id AND r->>'groupId'=g.id::text AND r->>'name'=g.title
  AND private.wm_r143c_hidden_v1(g.id) IS FALSE);
$body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_hierarchy_group_matches_v1(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_spreadsheet_hierarchy_parent_batch_once_v1(
 p_request_id uuid,p_workspace_id uuid,p_board_id uuid,p_expected_updated_at timestamptz,p_payload jsonb,p_sources jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE actor uuid:=private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id);
 plan private.wm_spreadsheet_hierarchy_plans_v1%ROWTYPE; prior private.wm_spreadsheet_hierarchy_parent_batches_v1%ROWTYPE;
 expected private.wm_spreadsheet_hierarchy_rows_v1%ROWTYPE; group_uuid uuid;
 first_ordinal integer; i integer; n integer; completed integer;
 input_digest text; result jsonb; item_uuid uuid; persisted_title text; source jsonb; item jsonb; current_columns jsonb; row_receipts jsonb:='[]';
BEGIN
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(actor,p_workspace_id,p_request_id);
 SELECT * INTO plan FROM private.wm_spreadsheet_hierarchy_plans_v1 p WHERE p.actor_id=actor AND p.workspace_id=p_workspace_id AND p.request_id=p_request_id AND p.board_id=p_board_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Hierarchy parent intent denied' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR coalesce(p_payload->>'contract','') NOT IN ('m143-v1','m143-v2')
  OR jsonb_typeof(p_payload->'attachmentRowStart') IS DISTINCT FROM 'number' OR coalesce(p_payload->>'attachmentRowStart','') !~ '^[0-9]{1,4}$'
  OR jsonb_typeof(p_payload->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'rows') NOT BETWEEN 1 AND 200
  OR jsonb_typeof(p_sources) IS DISTINCT FROM 'array' OR jsonb_array_length(p_sources)<>jsonb_array_length(p_payload->'rows')
  OR p_payload->'matches'->>'behavior' IS DISTINCT FROM 'add-new'
  OR p_payload->'group'->>'action' IS DISTINCT FROM 'existing'
  OR coalesce(p_payload->'group'->>'groupId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  OR p_payload->'newColumns' IS DISTINCT FROM '[]'::jsonb OR p_expected_updated_at IS NULL
  OR p_payload->'mappings' IS DISTINCT FROM plan.mappings
  OR octet_length(p_payload::text)>262144
 THEN RAISE EXCEPTION 'Hierarchy parent batch changed or invalid' USING ERRCODE='22023'; END IF;
 first_ordinal:=(p_payload->>'attachmentRowStart')::integer; n:=jsonb_array_length(p_payload->'rows');
 group_uuid:=(p_payload->'group'->>'groupId')::uuid;
 IF first_ordinal<0 OR first_ordinal+n>plan.parent_count THEN RAISE EXCEPTION 'Hierarchy parent batch outside plan' USING ERRCODE='22023'; END IF;
 input_digest:=private.wm_spreadsheet_hierarchy_digest_v1(jsonb_build_array(p_expected_updated_at,p_payload,p_sources));
 SELECT * INTO prior FROM private.wm_spreadsheet_hierarchy_parent_batches_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.ordinal=first_ordinal;
 IF FOUND THEN
  IF prior.input_digest IS DISTINCT FROM input_digest THEN RAISE EXCEPTION 'Hierarchy parent receipt differs' USING ERRCODE='PT409'; END IF;
  RETURN prior.receipt;
 END IF;
 -- Check exact semantic row digest and source identity before new writes.
 FOR i IN 0..n-1 LOOP
  source:=p_sources->i;item:=p_payload->'rows'->i;
  SELECT * INTO expected FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.ordinal=first_ordinal+i AND r.kind='parent';
  IF NOT FOUND OR expected.resolved_id IS NOT NULL OR expected.group_id IS DISTINCT FROM group_uuid
   OR source IS DISTINCT FROM jsonb_build_object('sourceRow',expected.source_row,'sourceId',expected.source_id)
   OR jsonb_typeof(item) IS DISTINCT FROM 'object' OR jsonb_typeof(item->'values') IS DISTINCT FROM 'object'
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) k(key) WHERE key NOT IN ('title','values'))
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(plan.group_receipts) g WHERE lower(btrim(g->>'name'))=lower(btrim(item->>'title')))
   OR private.wm_spreadsheet_hierarchy_digest_v1(item) IS DISTINCT FROM expected.payload_digest
   OR EXISTS(SELECT 1 FROM jsonb_each_text(expected.retained_digests) d WHERE private.wm_spreadsheet_hierarchy_digest_v1(item->'values'->d.key) IS DISTINCT FROM d.value)
   THEN RAISE EXCEPTION 'Hierarchy parent source row, group or payload changed' USING ERRCODE='PT409'; END IF;
 END LOOP;
 SELECT count(*) INTO completed FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='parent' AND r.resolved_id IS NOT NULL;
 IF completed<>first_ordinal OR (SELECT coalesce(sum((b.receipt->>'created')::integer),0) FROM private.wm_spreadsheet_board_batches b WHERE b.actor_id=actor AND b.workspace_id=p_workspace_id AND b.request_id=p_request_id)<>completed
 THEN RAISE EXCEPTION 'Hierarchy parent import sequence changed' USING ERRCODE='PT409'; END IF;
 -- Match native import's status guard, advisory, Board, groups, columns,
 -- active items, values, membership sequence; acquire each lock NOWAIT before
 -- calling the existing writer so an opposing item-first CAS cannot deadlock.
 PERFORM private.wm_status_assert_copy_safe_v1(p_board_id);
 IF NOT pg_try_advisory_xact_lock(hashtextextended(p_board_id::text,0)) THEN RAISE EXCEPTION 'Hierarchy parent import busy; review before retrying' USING ERRCODE='PT409'; END IF;
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id AND updated_at=p_expected_updated_at FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RAISE EXCEPTION 'Hierarchy Board revision changed' USING ERRCODE='PT409'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE board_id=p_board_id ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_columns WHERE board_id=p_board_id ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_items WHERE board_id=p_board_id AND archived_at IS NULL ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_item_values v JOIN public.work_board_items x ON x.id=v.item_id
  WHERE x.board_id=p_board_id AND x.archived_at IS NULL ORDER BY v.item_id,v.column_id FOR UPDATE OF v NOWAIT;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR SHARE NOWAIT;
 IF private.wm_spreadsheet_hierarchy_group_matches_v1(p_board_id,group_uuid,plan.group_receipts) IS DISTINCT FROM TRUE
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id=p_board_id)<>jsonb_array_length(plan.group_receipts)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(plan.group_receipts) WITH ORDINALITY g(value,n)
    WHERE NOT EXISTS(SELECT 1 FROM public.work_board_groups x WHERE x.board_id=p_board_id AND x.id::text=g.value->>'groupId'
      AND x.title=g.value->>'name' AND x.position=g.n-1 AND private.wm_r143c_hidden_v1(x.id) IS FALSE))
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id=p_board_id)<>completed
 OR EXISTS(SELECT 1 FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id
   AND r.kind='parent' AND r.resolved_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=r.resolved_id AND x.board_id=p_board_id AND x.group_id=r.group_id AND x.archived_at IS NULL AND private.wm_spreadsheet_hierarchy_digest_v1(to_jsonb(x.title))=r.receipt->>'titleDigest'))
 THEN RAISE EXCEPTION 'Hierarchy target groups or prior items changed' USING ERRCODE='PT409'; END IF;
 IF private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id) IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Hierarchy parent scope changed' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'type',c.data_type,'config',c.config,'systemKey',c.system_key) ORDER BY c.id),'[]') INTO current_columns FROM public.work_board_columns c WHERE c.board_id=p_board_id;
 IF current_columns IS DISTINCT FROM plan.column_receipts THEN RAISE EXCEPTION 'Hierarchy Board schema changed' USING ERRCODE='PT409'; END IF;
 result:=public.wm_spreadsheet_board_batch_once(p_request_id,p_workspace_id,p_board_id,p_expected_updated_at,p_payload);
 IF jsonb_typeof(result->'createdItemIds') IS DISTINCT FROM 'array' OR jsonb_array_length(result->'createdItemIds')<>n
  OR (result->>'attachmentRowStart')::integer IS DISTINCT FROM first_ordinal OR (result->>'created')::integer IS DISTINCT FROM n
 THEN RAISE EXCEPTION 'Hierarchy shared row receipt differs' USING ERRCODE='PT409'; END IF;
 FOR i IN 0..n-1 LOOP
  item_uuid:=(result->'createdItemIds'->>i)::uuid;
  SELECT x.title INTO persisted_title FROM public.work_board_items x WHERE x.id=item_uuid AND x.board_id=p_board_id AND x.group_id=group_uuid AND x.archived_at IS NULL;
  IF NOT FOUND OR persisted_title IS DISTINCT FROM btrim(p_payload->'rows'->i->>'title')
  THEN RAISE EXCEPTION 'Hierarchy parent readback differs' USING ERRCODE='PT409'; END IF;
  UPDATE private.wm_spreadsheet_hierarchy_rows_v1 r SET resolved_id=item_uuid,
   receipt=jsonb_build_object('titleDigest',private.wm_spreadsheet_hierarchy_digest_v1(to_jsonb(persisted_title)))
   WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.ordinal=first_ordinal+i AND r.resolved_id IS NULL
   RETURNING * INTO expected;
  IF NOT FOUND THEN RAISE EXCEPTION 'Hierarchy parent receipt changed' USING ERRCODE='PT409'; END IF;
  row_receipts:=row_receipts||jsonb_build_array(jsonb_build_object('sourceRow',expected.source_row,'sourceId',expected.source_id,'ordinal',expected.ordinal,'itemId',item_uuid,'groupId',group_uuid));
 END LOOP;
 result:=result||jsonb_build_object('hierarchyRows',row_receipts);
 INSERT INTO private.wm_spreadsheet_hierarchy_parent_batches_v1 VALUES(actor,p_workspace_id,p_request_id,first_ordinal,input_digest,result);
 RETURN result;
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'Hierarchy parent import busy; review before retrying' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_hierarchy_parent_batch_once_v1(uuid,uuid,uuid,timestamptz,jsonb,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_hierarchy_parent_batch_once_v1(uuid,uuid,uuid,timestamptz,jsonb,jsonb) TO authenticated;

CREATE FUNCTION public.wm_spreadsheet_hierarchy_subitems_once_v1(
 p_request_id uuid,p_workspace_id uuid,p_board_id uuid,p_parent_source_id text,p_parent_id uuid,
 p_expected_updated_at timestamptz,p_children jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE actor uuid:=private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id);
 plan private.wm_spreadsheet_hierarchy_plans_v1%ROWTYPE; parent private.wm_spreadsheet_hierarchy_rows_v1%ROWTYPE;
 expected private.wm_spreadsheet_hierarchy_rows_v1%ROWTYPE; child jsonb; patch jsonb; actual private.wm_board_subitems_v1%ROWTYPE;
 before_ids uuid[]; added_ids uuid[]; target uuid; result jsonb:='[]'; child_receipt jsonb; n integer; saved integer; i integer:=0; current_group uuid; current_title text; shared uuid;
BEGIN
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(actor,p_workspace_id,p_request_id);
 SELECT * INTO plan FROM private.wm_spreadsheet_hierarchy_plans_v1 p WHERE p.actor_id=actor AND p.workspace_id=p_workspace_id AND p.request_id=p_request_id AND p.board_id=p_board_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Hierarchy subitem intent denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO parent FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='parent' AND r.source_id=p_parent_source_id;
 IF NOT FOUND OR parent.resolved_id IS NULL OR parent.resolved_id IS DISTINCT FROM p_parent_id THEN RAISE EXCEPTION 'Hierarchy parent receipt denied' USING ERRCODE='42501'; END IF;
 -- Independently bind to the existing 01D.3 receipt without fetching the entire
 -- row map per parent: same zero-based ordinal and exact INSERT RETURNING UUID.
 SELECT (b.receipt->'createdItemIds'->>(parent.ordinal-(b.receipt->>'attachmentRowStart')::integer))::uuid INTO shared
 FROM private.wm_spreadsheet_board_batches b WHERE b.actor_id=actor AND b.workspace_id=p_workspace_id AND b.request_id=p_request_id
 AND jsonb_typeof(b.receipt->'createdItemIds')='array'
 AND parent.ordinal >= (b.receipt->>'attachmentRowStart')::integer
 AND parent.ordinal < (b.receipt->>'attachmentRowStart')::integer+jsonb_array_length(b.receipt->'createdItemIds');
 IF shared IS DISTINCT FROM p_parent_id THEN RAISE EXCEPTION 'Hierarchy shared parent identity differs' USING ERRCODE='PT409'; END IF;
 SELECT count(*),count(resolved_id) INTO n,saved FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='child' AND r.parent_source_id=p_parent_source_id;
 IF jsonb_typeof(p_children) IS DISTINCT FROM 'array' OR n NOT BETWEEN 1 AND 200 OR jsonb_array_length(p_children)<>n OR octet_length(p_children::text)>262144
 THEN RAISE EXCEPTION 'Hierarchy child manifest differs' USING ERRCODE='22023'; END IF;
 -- Check every payload and identity before any write or replay. Shallow
 -- supported canonical defaults only; custom subitem schema is a separate gate.
 FOR expected IN SELECT * FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='child' AND r.parent_source_id=p_parent_source_id ORDER BY source_row LOOP
  child:=p_children->i;patch:=child->'patch';i:=i+1;
  IF jsonb_typeof(child) IS DISTINCT FROM 'object' OR jsonb_typeof(child->'sourceId') IS DISTINCT FROM 'string' OR child->>'sourceId' IS DISTINCT FROM expected.source_id
   OR child->'sourceRow' IS DISTINCT FROM to_jsonb(expected.source_row)
   OR jsonb_typeof(patch) IS DISTINCT FROM 'object' OR private.wm_spreadsheet_hierarchy_digest_v1(patch) IS DISTINCT FROM expected.payload_digest
   OR EXISTS(SELECT 1 FROM jsonb_each_text(expected.retained_digests) d WHERE private.wm_spreadsheet_hierarchy_digest_v1(patch->d.key) IS DISTINCT FROM d.value)
   OR EXISTS(SELECT 1 FROM jsonb_object_keys(patch) k(key) WHERE key NOT IN ('title','owner_id','status','due_date','due_time'))
   OR char_length(btrim(coalesce(patch->>'title',''))) NOT BETWEEN 1 AND 240
  THEN RAISE EXCEPTION 'Hierarchy child source or reviewed patch changed' USING ERRCODE='PT409'; END IF;
 END LOOP;
 IF private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS DISTINCT FROM TRUE
 OR NOT EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=p_parent_id AND x.board_id=p_board_id AND x.group_id=parent.group_id AND x.archived_at IS NULL)
 OR private.wm_spreadsheet_hierarchy_group_matches_v1(p_board_id,parent.group_id,plan.group_receipts) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Hierarchy parent scope or group changed' USING ERRCODE='42501'; END IF;
 IF saved=n THEN
  SELECT jsonb_agg(r.receipt ORDER BY source_row) INTO result FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='child' AND r.parent_source_id=p_parent_source_id;
  RETURN jsonb_build_object('contract','wm-spreadsheet-hierarchy-children-v1','boardId',p_board_id,'requestId',p_request_id,'parentId',p_parent_id,'children',result);
 ELSIF saved<>0 THEN RAISE EXCEPTION 'Hierarchy child receipt incomplete' USING ERRCODE='PT409'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended(p_board_id::text,0)) THEN RAISE EXCEPTION 'Hierarchy subitems busy; review before retrying' USING ERRCODE='PT409'; END IF;
 -- Native subitem writer order: Board -> members -> parent. NOWAIT protects
 -- against opposing ordinary CAS / identified attachment item-first writes.
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id AND updated_at=p_expected_updated_at FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RAISE EXCEPTION 'Hierarchy Board revision changed' USING ERRCODE='PT409'; END IF;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE NOWAIT;
 SELECT x.group_id,x.title INTO current_group,current_title FROM public.work_board_items x WHERE x.id=p_parent_id AND x.board_id=p_board_id AND x.archived_at IS NULL FOR UPDATE NOWAIT;
 IF current_group IS DISTINCT FROM parent.group_id OR private.wm_spreadsheet_hierarchy_digest_v1(to_jsonb(current_title)) IS DISTINCT FROM parent.receipt->>'titleDigest'
 THEN RAISE EXCEPTION 'Hierarchy parent group or title changed' USING ERRCODE='PT409'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=current_group AND board_id=p_board_id FOR UPDATE NOWAIT;
 IF NOT FOUND OR private.wm_spreadsheet_hierarchy_group_matches_v1(p_board_id,current_group,plan.group_receipts) IS DISTINCT FROM TRUE
 OR private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id) IS DISTINCT FROM actor
 OR private.wm_subitem_scope_v1(p_board_id,p_parent_id,'edit') IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Hierarchy subitem scope changed' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='parent' AND r.resolved_id IS NOT NULL)<>plan.parent_count
 THEN RAISE EXCEPTION 'Complete verified parent batches before child creation' USING ERRCODE='PT409'; END IF;
 IF EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 s WHERE s.parent_id=p_parent_id)
 THEN RAISE EXCEPTION 'Hierarchy child list already changed; review manually' USING ERRCODE='PT409'; END IF;
 i:=0; result:='[]';
 FOR expected IN SELECT * FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='child' AND r.parent_source_id=p_parent_source_id ORDER BY source_row LOOP
  child:=p_children->i;patch:=child->'patch';i:=i+1;
  SELECT coalesce(array_agg(s.id),'{}'::uuid[]) INTO before_ids FROM private.wm_board_subitems_v1 s WHERE s.parent_id=p_parent_id;
  PERFORM public.wm_board_subitems_mutate_v2(p_board_id,p_parent_id,'create',NULL,NULL,patch);
  SELECT coalesce(array_agg(s.id),'{}'::uuid[]) INTO added_ids FROM private.wm_board_subitems_v1 s WHERE s.parent_id=p_parent_id AND s.archived_at IS NULL AND NOT s.id=ANY(before_ids);
  IF cardinality(added_ids)<>1 THEN RAISE EXCEPTION 'Hierarchy child identity receipt differs' USING ERRCODE='PT409'; END IF;
  target:=added_ids[1];
  SELECT * INTO actual FROM private.wm_board_subitems_v1 WHERE id=target;
  IF actual.parent_id IS DISTINCT FROM p_parent_id OR actual.title IS DISTINCT FROM btrim(patch->>'title')
   OR actual.owner_id IS DISTINCT FROM (patch->>'owner_id')::uuid OR actual.status IS DISTINCT FROM coalesce(patch->>'status','none')
   OR actual.due_date IS DISTINCT FROM (patch->>'due_date')::date OR actual.due_time IS DISTINCT FROM (patch->>'due_time')::time(0)
   OR actual.created_by IS DISTINCT FROM actor OR actual.archived_at IS NOT NULL
  THEN RAISE EXCEPTION 'Hierarchy child canonical readback differs' USING ERRCODE='PT409'; END IF;
  child_receipt:=jsonb_build_object('sourceRow',expected.source_row,'sourceId',expected.source_id,'subitemId',target,'parentId',p_parent_id,
    'title',actual.title,'ownerId',actual.owner_id,'status',actual.status,'dueDate',actual.due_date,'dueTime',actual.due_time,'updatedAt',actual.updated_at);
  UPDATE private.wm_spreadsheet_hierarchy_rows_v1 r SET resolved_id=target,receipt=child_receipt
   WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.source_row=expected.source_row AND r.resolved_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Hierarchy child receipt changed' USING ERRCODE='PT409'; END IF;
  result:=result||jsonb_build_array(child_receipt);
 END LOOP;
 RETURN jsonb_build_object('contract','wm-spreadsheet-hierarchy-children-v1','boardId',p_board_id,'requestId',p_request_id,'parentId',p_parent_id,'children',result);
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'Hierarchy subitems busy; review before retrying' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_hierarchy_subitems_once_v1(uuid,uuid,uuid,text,uuid,timestamptz,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_hierarchy_subitems_once_v1(uuid,uuid,uuid,text,uuid,timestamptz,jsonb) TO authenticated;
CREATE FUNCTION public.wm_spreadsheet_hierarchy_progress_v1(p_request_id uuid,p_workspace_id uuid,p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $body$
DECLARE actor uuid:=private.wm_spreadsheet_attachment_scope(p_workspace_id,p_request_id,p_board_id);
 plan private.wm_spreadsheet_hierarchy_plans_v1%ROWTYPE; parents jsonb; children jsonb;
BEGIN
 SELECT * INTO plan FROM private.wm_spreadsheet_hierarchy_plans_v1 p WHERE p.actor_id=actor AND p.workspace_id=p_workspace_id AND p.request_id=p_request_id AND p.board_id=p_board_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Hierarchy progress denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('sourceRow',r.source_row,'sourceId',r.source_id,'ordinal',r.ordinal,'itemId',r.resolved_id,'groupId',r.group_id) ORDER BY r.ordinal),'[]') INTO parents
 FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='parent' AND r.resolved_id IS NOT NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('sourceRow',r.source_row,'sourceId',r.source_id,'subitemId',r.resolved_id,'parentId',r.receipt->'parentId') ORDER BY r.source_row),'[]') INTO children FROM private.wm_spreadsheet_hierarchy_rows_v1 r WHERE r.actor_id=actor AND r.workspace_id=p_workspace_id AND r.request_id=p_request_id AND r.kind='child' AND r.resolved_id IS NOT NULL;
 RETURN jsonb_build_object('contract','wm-spreadsheet-hierarchy-progress-v1','boardId',p_board_id,'requestId',p_request_id,
  'groups',plan.group_receipts,'parentCount',plan.parent_count,'childCount',plan.child_count,'parents',parents,'children',children);
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_hierarchy_progress_v1(uuid,uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_hierarchy_progress_v1(uuid,uuid,uuid) TO authenticated;
COMMIT;
