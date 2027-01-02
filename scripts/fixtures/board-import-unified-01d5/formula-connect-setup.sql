-- 01D5 typed setup only; no Connect cell edges/Doc/Files mutation.
BEGIN;
DO $guard$
DECLARE x record;p record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
 ('private.wm_spreadsheet_review_column_scope_v2(uuid,uuid,uuid,uuid,text)','1d7ed47d6742d6c16396dc123d2a91cc','{postgres=X/postgres}',false),
 ('public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean)','428fa9af49ccf6dfe3cd00a7feb47c0b','{postgres=X/postgres,authenticated=X/postgres}',true),
 ('private.wm_status_can_view_v1(uuid)','80c96132cdca849316f7be6327e462f4','{postgres=X/postgres}',true),
 ('private.wm_column_can_edit_v1(uuid)','cb5a06c6295bde55b948cf3a39eccbfd','{postgres=X/postgres}',true),
 ('private.wm_status_policy_lock_v1(uuid,boolean)','d6a1c2a16c15dc2164ebfaefd78f0507','{postgres=X/postgres}',true),
 ('public.wm_board_connect_setup_v1(uuid,uuid,uuid[])','0d9956f97d59a470cfc49b85af9330f5','{postgres=X/postgres,authenticated=X/postgres}',true),
 ('private.wm_spreadsheet_connect_prospective_v2(uuid,uuid,text,integer,uuid[])','c20984a431aee54a46d272e0e56062f9','{postgres=X/postgres}',false)
 ) q(sig,body,acl,definer) LOOP
 SELECT prosrc,proowner,proacl,prosecdef INTO p FROM pg_proc WHERE oid=to_regprocedure(x.sig);
 IF NOT FOUND OR (CASE WHEN x.sig IN ('public.wm_board_connect_setup_v1(uuid,uuid,uuid[])','public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean)') THEN md5(replace(p.prosrc,chr(13)||chr(10),chr(10))) ELSE md5(p.prosrc) END) IS DISTINCT FROM x.body
 OR pg_get_userbyid(p.proowner)<>'postgres' OR p.proacl::text IS DISTINCT FROM x.acl OR p.prosecdef IS DISTINCT FROM x.definer
 THEN RAISE EXCEPTION 'Typed setup native source differs: %',x.sig; END IF;
 END LOOP;
 IF to_regprocedure('private.wm_spreadsheet_review_column_scope_v2(uuid,uuid,uuid,uuid,text)') IS NULL THEN RAISE EXCEPTION 'Typed review scope prerequisite absent'; END IF;
END $guard$;
CREATE TABLE private.wm_spreadsheet_review_setup_receipts_v2(
 actor_id uuid NOT NULL,workspace_id uuid NOT NULL,request_id uuid NOT NULL,column_id uuid NOT NULL,
 data_type text NOT NULL CHECK(data_type IN ('formula','connect')), input_digest text NOT NULL CHECK(input_digest ~ '^[a-f0-9]{64}$'),
 state jsonb NOT NULL, receipt jsonb NOT NULL,
 PRIMARY KEY(actor_id,workspace_id,request_id,column_id),
 FOREIGN KEY(actor_id,workspace_id,request_id,column_id) REFERENCES private.wm_spreadsheet_review_columns_v2(actor_id,workspace_id,request_id,column_id)
);
ALTER TABLE private.wm_spreadsheet_review_setup_receipts_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_spreadsheet_review_setup_receipts_v2 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.wm_spreadsheet_review_column_state_v2(b uuid,c uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $body$
 SELECT jsonb_build_object('id',x.id,'boardId',x.board_id,'name',x.name,'columnKey',x.column_key,'type',x.data_type,
  'position',x.position,'config',x.config,'updatedAt',x.updated_at,'visible',x.visible)
 FROM public.work_board_columns x WHERE x.id=c AND x.board_id=b;
$body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_column_state_v2(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
-- Source-position recipe is reviewed before Board UUIDs exist. Literal braces
-- refused in this scoped version (no unparsed native reference injection).
-- Native frontend parser validates the recipe before preview; native column
-- normalizer and evaluator remain unchanged. No cached value is written.
CREATE FUNCTION private.wm_spreadsheet_review_formula_bind_v2(w uuid,r uuid,b uuid,c uuid,recipe jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_column_scope_v2(w,r,b,c,'formula');
 part jsonb; expr text:=''; refs jsonb:='{}'; target public.work_board_columns%ROWTYPE; suffix text;
 prior private.wm_spreadsheet_review_setup_receipts_v2%ROWTYPE;
BEGIN
 IF jsonb_typeof(recipe) IS DISTINCT FROM 'object' OR recipe->>'contract' IS DISTINCT FROM 'wm-spreadsheet-formula-recipe-v2'
 OR jsonb_typeof(recipe->'segments') IS DISTINCT FROM 'array' OR jsonb_array_length(recipe->'segments') NOT BETWEEN 1 AND 256
 OR octet_length(recipe::text)>32768 OR EXISTS(SELECT 1 FROM jsonb_object_keys(recipe) k WHERE k NOT IN ('contract','segments'))
 THEN RAISE EXCEPTION 'Invalid explicit Formula recipe' USING ERRCODE='22023'; END IF;
 FOR part IN SELECT value FROM jsonb_array_elements(recipe->'segments') LOOP
  IF jsonb_typeof(part) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid Formula segment' USING ERRCODE='22023'; END IF;
  IF part?'literal' THEN
   IF jsonb_typeof(part->'literal') IS DISTINCT FROM 'string' OR EXISTS(SELECT 1 FROM jsonb_object_keys(part) k WHERE k<>'literal')
    OR part->>'literal' ~ '[{}]' THEN RAISE EXCEPTION 'Unsupported literal brace or Formula segment' USING ERRCODE='22023'; END IF;
   expr:=expr||(part->>'literal');
  ELSIF part->'record'='true'::jsonb THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(part) k WHERE k<>'record') THEN RAISE EXCEPTION 'Invalid primary Formula reference' USING ERRCODE='22023'; END IF;
   expr:=expr||'{record}';
  ELSE
   IF jsonb_typeof(part->'position') IS DISTINCT FROM 'number' OR coalesce(part->>'position','') !~ '^[0-9]{1,2}$'
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(part) k WHERE k NOT IN ('position','suffix'))
    OR (part?'suffix' AND coalesce(part->>'suffix','') NOT IN ('start','end'))
   THEN RAISE EXCEPTION 'Invalid reviewed Formula reference' USING ERRCODE='22023'; END IF;
   SELECT x.* INTO target FROM private.wm_spreadsheet_review_columns_v2 p JOIN public.work_board_columns x
    ON x.id=p.column_id AND x.board_id=b AND x.name=p.name AND x.position=p.position AND x.data_type=p.data_type AND x.column_key=p.column_key
   WHERE p.actor_id=a AND p.workspace_id=w AND p.request_id=r AND p.position=(part->>'position')::integer
    AND x.id<>c AND x.visible AND x.system_key IS NULL AND x.data_type NOT IN ('doc','files','connect')
    AND private.wm_status_can_view_v1(x.id) IS TRUE;
   IF NOT FOUND OR (part?'suffix' AND target.data_type<>'timeline') THEN RAISE EXCEPTION 'Reviewed Formula reference unavailable' USING ERRCODE='42501'; END IF;
   IF target.data_type='formula' THEN
    SELECT * INTO prior FROM private.wm_spreadsheet_review_setup_receipts_v2 x WHERE x.actor_id=a AND x.workspace_id=w AND x.request_id=r AND x.column_id=target.id AND x.data_type='formula';
    IF NOT FOUND OR private.wm_spreadsheet_review_column_state_v2(b,target.id) IS DISTINCT FROM prior.state
    THEN RAISE EXCEPTION 'Configure reviewed Formula dependencies first' USING ERRCODE='PT409'; END IF;
   END IF;
   suffix:=CASE WHEN part?'suffix' THEN '#'||(part->>'suffix') ELSE '' END;
   expr:=expr||'{'||target.id::text||suffix||'}';refs:=refs||jsonb_build_object(target.id::text,target.name);
  END IF;
 END LOOP;
 IF char_length(btrim(expr)) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Formula exceeds native limit' USING ERRCODE='22023'; END IF;
 RETURN public.work_board_normalize_column_config('formula',jsonb_build_object('formula',btrim(expr),'refs',refs));
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_formula_bind_v2(uuid,uuid,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_spreadsheet_review_formula_config_once_v2(
 p_workspace_id uuid,p_request_id uuid,p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_reviewed_setup jsonb,p_recipe jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_column_scope_v2(p_workspace_id,p_request_id,p_board_id,p_column_id,'formula');
 col private.wm_spreadsheet_review_columns_v2%ROWTYPE; prior private.wm_spreadsheet_review_setup_receipts_v2%ROWTYPE;
 native public.work_board_columns%ROWTYPE; revision timestamptz; wanted jsonb; receipt jsonb; result jsonb; input_hash text;
BEGIN
 IF p_expected_updated_at IS NULL OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Formula management denied' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(a,p_workspace_id,p_request_id);
 SELECT * INTO STRICT col FROM private.wm_spreadsheet_review_columns_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.column_id=p_column_id;
 IF p_reviewed_setup->>'action' IS DISTINCT FROM 'reviewed'
 OR p_reviewed_setup->>'payloadDigest' IS DISTINCT FROM private.wm_spreadsheet_hierarchy_digest_v1(p_recipe)
 OR col.setup_digest IS DISTINCT FROM private.wm_spreadsheet_hierarchy_digest_v1(p_reviewed_setup)
 THEN RAISE EXCEPTION 'Reviewed Formula recipe differs' USING ERRCODE='PT409'; END IF;
 input_hash:=private.wm_spreadsheet_hierarchy_digest_v1(jsonb_build_array(p_expected_updated_at,p_reviewed_setup,p_recipe));
 PERFORM private.wm_status_policy_lock_v1(p_board_id,true);
 SELECT updated_at INTO revision FROM public.work_boards WHERE id=p_board_id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_columns WHERE board_id=p_board_id ORDER BY id FOR UPDATE NOWAIT;
 IF private.wm_spreadsheet_review_column_scope_v2(p_workspace_id,p_request_id,p_board_id,p_column_id,'formula') IS DISTINCT FROM a OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Formula management denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT native FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id;
 IF EXISTS(SELECT 1 FROM public.work_board_item_values x WHERE x.column_id=p_column_id) THEN RAISE EXCEPTION 'Stored Formula values are not supported' USING ERRCODE='PT409'; END IF;
 wanted:=private.wm_spreadsheet_review_formula_bind_v2(p_workspace_id,p_request_id,p_board_id,p_column_id,p_recipe);
 SELECT * INTO prior FROM private.wm_spreadsheet_review_setup_receipts_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.column_id=p_column_id;
 IF FOUND THEN
  IF prior.data_type<>'formula' OR prior.input_digest IS DISTINCT FROM input_hash OR native.config IS DISTINCT FROM wanted
   OR prior.state IS DISTINCT FROM private.wm_spreadsheet_review_column_state_v2(p_board_id,p_column_id)
  THEN RAISE EXCEPTION 'Formula configuration changed; reconcile without overwriting' USING ERRCODE='PT409'; END IF;
  RETURN prior.receipt;
 END IF;
 IF revision IS DISTINCT FROM p_expected_updated_at OR private.wm_spreadsheet_hierarchy_digest_v1(native.config) IS DISTINCT FROM col.config_digest
 THEN RAISE EXCEPTION 'Board or Formula changed' USING ERRCODE='PT409'; END IF;
 result:=public.wm_board_schema_mutate(p_board_id,p_expected_updated_at,'update',p_column_id,native.name,'formula',wanted,true,false);
 IF result->>'board_id' IS DISTINCT FROM p_board_id::text OR result->>'column_id' IS DISTINCT FROM p_column_id::text OR result->>'action' IS DISTINCT FROM 'update'
 OR NOT EXISTS(SELECT 1 FROM public.work_board_columns x WHERE x.id=p_column_id AND x.board_id=p_board_id AND x.config=wanted)
 THEN RAISE EXCEPTION 'Native Formula receipt differs' USING ERRCODE='PT409'; END IF;
 receipt:=jsonb_build_object('contract','wm-spreadsheet-review-formula-config-v2','boardId',p_board_id,'requestId',p_request_id,'columnId',p_column_id,'updatedAt',result->>'updated_at','config',wanted);
 INSERT INTO private.wm_spreadsheet_review_setup_receipts_v2 VALUES(a,p_workspace_id,p_request_id,p_column_id,'formula',input_hash,private.wm_spreadsheet_review_column_state_v2(p_board_id,p_column_id),receipt);
 RETURN receipt;
EXCEPTION WHEN lock_not_available OR serialization_failure THEN RAISE EXCEPTION 'Formula setup busy or changed' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_review_formula_config_once_v2(uuid,uuid,uuid,uuid,timestamptz,jsonb,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_review_formula_config_once_v2(uuid,uuid,uuid,uuid,timestamptz,jsonb,jsonb) TO authenticated;

CREATE FUNCTION private.wm_spreadsheet_review_connect_topology_v2(b uuid,c uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $body$
 SELECT coalesce(jsonb_agg(jsonb_build_object('connectionId',x.id,'targetBoardId',x.target_board,
  'targetColumnId',x.target_col,'targetColumnName',tc.name,'targetColumnUpdatedAt',tc.updated_at,
  'targetColumnType',tc.data_type,'targetColumnBoard',tc.board_id,
  'flipped',x.flipped,'createdAt',x.created_at,'createdBy',x.created_by)
  ORDER BY x.target_board,x.id),'[]'::jsonb)
 FROM (
  SELECT id,board_b target_board,column_b target_col,false flipped,created_at,created_by
  FROM private.wm_board_connections_v1 WHERE board_a=b AND column_a=c
  UNION ALL
  SELECT id,board_a,column_a,true,created_at,created_by
  FROM private.wm_board_connections_v1 WHERE board_b=b AND column_b=c
 ) x LEFT JOIN public.work_board_columns tc ON tc.id=x.target_col;
$body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_connect_topology_v2(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.wm_spreadsheet_review_connect_lock_v2(ids uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $body$
DECLARE id uuid;
BEGIN
 FOR id IN SELECT DISTINCT x FROM unnest(ids) x WHERE x IS NOT NULL ORDER BY x LOOP
  IF NOT pg_try_advisory_xact_lock(hashtextextended(id::text,16)) THEN
   RAISE EXCEPTION 'Connection changed; review before retrying' USING ERRCODE='PT409'; END IF;
 END LOOP;
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_review_connect_lock_v2(uuid[]) FROM PUBLIC,anon,authenticated,service_role;
-- Revalidate prospective review under exact native column/target Board locks.
-- Raw topology is checked owner-only BEFORE calling native setup, to prevent
-- native replace/delete behavior over any ordinary or hidden link.
CREATE FUNCTION public.wm_spreadsheet_review_connect_setup_once_v2(
 p_workspace_id uuid,p_request_id uuid,p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_reviewed_setup jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE a uuid:=private.wm_spreadsheet_review_column_scope_v2(p_workspace_id,p_request_id,p_board_id,p_column_id,'connect');
 col private.wm_spreadsheet_review_columns_v2%ROWTYPE; prior private.wm_spreadsheet_review_setup_receipts_v2%ROWTYPE;
 preview jsonb; targets uuid[]; locks uuid[]; target uuid; input_hash text; topology jsonb; state jsonb; receipt jsonb;
 source public.work_boards%ROWTYPE;
BEGIN
 IF p_expected_updated_at IS NULL OR p_reviewed_setup->>'action' IS DISTINCT FROM 'reviewed'
 OR jsonb_typeof(p_reviewed_setup->'preview'->'targets') IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_reviewed_setup->'preview'->'targets') NOT BETWEEN 1 AND 10
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_reviewed_setup->'preview'->'targets') x WHERE coalesce(x->>'boardId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
 THEN RAISE EXCEPTION 'Invalid prospective reviewed Connect setup' USING ERRCODE='22023'; END IF;
 preview:=p_reviewed_setup->'preview';
 SELECT array_agg((x->>'boardId')::uuid ORDER BY x->>'boardId') INTO targets FROM jsonb_array_elements(preview->'targets') x;
 IF cardinality(targets)<>(SELECT count(DISTINCT x) FROM unnest(targets) x) OR p_board_id=ANY(targets)
 THEN RAISE EXCEPTION 'Duplicate/self Connect target denied' USING ERRCODE='22023'; END IF;
 PERFORM private.wm_spreadsheet_hierarchy_lock_v1(a,p_workspace_id,p_request_id);
 SELECT * INTO STRICT col FROM private.wm_spreadsheet_review_columns_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.column_id=p_column_id;
 IF col.setup_digest IS DISTINCT FROM private.wm_spreadsheet_hierarchy_digest_v1(p_reviewed_setup) THEN RAISE EXCEPTION 'Original Connect review differs' USING ERRCODE='PT409'; END IF;
 input_hash:=private.wm_spreadsheet_hierarchy_digest_v1(jsonb_build_array(p_expected_updated_at,p_reviewed_setup));
 SELECT * INTO prior FROM private.wm_spreadsheet_review_setup_receipts_v2 x WHERE x.actor_id=a AND x.workspace_id=p_workspace_id AND x.request_id=p_request_id AND x.column_id=p_column_id;
 IF FOUND AND (prior.data_type<>'connect' OR prior.input_digest IS DISTINCT FROM input_hash) THEN RAISE EXCEPTION 'Original setup receipt differs' USING ERRCODE='PT409'; END IF;
 -- Every target authorized before acquiring any target lock or revealing receipt.
 IF EXISTS(SELECT 1 FROM unnest(targets) t WHERE NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=t AND b.workspace_id=p_workspace_id)
  OR private.wm_r142_ordinary_board_v1(t,'edit') IS DISTINCT FROM TRUE)
 THEN RAISE EXCEPTION 'Reviewed target Board access denied' USING ERRCODE='42501'; END IF;
 locks:=ARRAY[p_column_id];
 IF prior.column_id IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(prior.state->'topology') x WHERE private.wm_status_can_view_v1((x->>'targetColumnId')::uuid) IS DISTINCT FROM TRUE
   OR private.wm_column_can_edit_v1((x->>'targetColumnId')::uuid) IS DISTINCT FROM TRUE)
  THEN RAISE EXCEPTION 'Reciprocal column access denied' USING ERRCODE='42501'; END IF;
  SELECT locks||coalesce(array_agg(id),ARRAY[]::uuid[]) INTO locks FROM (
   SELECT (x->>'connectionId')::uuid id FROM jsonb_array_elements(prior.state->'topology') x
   UNION ALL SELECT (x->>'targetColumnId')::uuid FROM jsonb_array_elements(prior.state->'topology') x) q;
 END IF;
 PERFORM private.wm_spreadsheet_review_connect_lock_v2(locks);
 FOR target IN SELECT DISTINCT x FROM unnest(targets||ARRAY[p_board_id]) x ORDER BY x LOOP
  PERFORM private.wm_status_policy_lock_v1(target,true);
  PERFORM 1 FROM public.work_boards b WHERE b.id=target AND b.workspace_id=p_workspace_id FOR UPDATE NOWAIT;
  IF NOT FOUND OR private.wm_r142_ordinary_board_v1(target,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Reviewed Board denied' USING ERRCODE='42501'; END IF;
  -- Lock actual existing columns, no target-column metadata is returned.
  PERFORM 1 FROM public.work_board_columns x WHERE x.board_id=target ORDER BY id FOR UPDATE NOWAIT;
 END LOOP;
 IF private.wm_spreadsheet_review_column_scope_v2(p_workspace_id,p_request_id,p_board_id,p_column_id,'connect') IS DISTINCT FROM a
 THEN RAISE EXCEPTION 'Reviewed source Connect unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT source FROM public.work_boards WHERE id=p_board_id;
 topology:=private.wm_spreadsheet_review_connect_topology_v2(p_board_id,p_column_id);
 state:=jsonb_build_object('column',private.wm_spreadsheet_review_column_state_v2(p_board_id,p_column_id),'topology',topology);
 IF prior.column_id IS NOT NULL THEN
  IF state IS DISTINCT FROM prior.state THEN RAISE EXCEPTION 'Native Connect topology changed after import' USING ERRCODE='PT409'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(topology) x WHERE private.wm_status_can_view_v1((x->>'targetColumnId')::uuid) IS DISTINCT FROM TRUE
    OR private.wm_column_can_edit_v1((x->>'targetColumnId')::uuid) IS DISTINCT FROM TRUE)
  THEN RAISE EXCEPTION 'Reciprocal column unavailable' USING ERRCODE='42501'; END IF;
  RETURN prior.receipt;
 END IF;
 IF source.updated_at IS DISTINCT FROM p_expected_updated_at OR topology IS DISTINCT FROM '[]'::jsonb
 OR private.wm_spreadsheet_hierarchy_digest_v1(state->'column'->'config') IS DISTINCT FROM col.config_digest
 OR private.wm_spreadsheet_connect_prospective_v2(p_workspace_id,p_request_id,source.name,col.position,targets) IS DISTINCT FROM preview
 THEN RAISE EXCEPTION 'Original Connect target or source changed; reconcile without overwriting' USING ERRCODE='PT409'; END IF;
 -- No replacement route: actual native setup called exactly once, empty raw topology only.
 PERFORM public.wm_board_connect_setup_v1(p_board_id,p_column_id,targets);
 topology:=private.wm_spreadsheet_review_connect_topology_v2(p_board_id,p_column_id);
 IF jsonb_array_length(topology)<>cardinality(targets)
 OR (SELECT count(DISTINCT x->>'targetBoardId') FROM jsonb_array_elements(topology) x)<>cardinality(targets)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(topology) x WHERE NOT ((x->>'targetBoardId')::uuid=ANY(targets))
    OR x->>'targetColumnType' IS DISTINCT FROM 'connect' OR x->>'targetColumnBoard' IS DISTINCT FROM x->>'targetBoardId'
    OR (x->>'flipped')::boolean OR private.wm_status_can_view_v1((x->>'targetColumnId')::uuid) IS DISTINCT FROM TRUE
    OR private.wm_column_can_edit_v1((x->>'targetColumnId')::uuid) IS DISTINCT FROM TRUE)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(topology) x JOIN jsonb_array_elements(preview->'targets') t ON t->>'boardId'=x->>'targetBoardId'
   WHERE x->>'targetColumnName' IS DISTINCT FROM t->>'reciprocalName')
 OR EXISTS(SELECT 1 FROM unnest(targets) t WHERE (SELECT count(*) FROM public.work_board_columns x WHERE x.board_id=t)>30)
 THEN RAISE EXCEPTION 'Actual reciprocal receipt differs from review' USING ERRCODE='PT409'; END IF;
 receipt:=jsonb_build_object('contract','wm-spreadsheet-review-connect-setup-v2','boardId',p_board_id,'requestId',p_request_id,'columnId',p_column_id,
 'updatedAt',(SELECT updated_at FROM public.work_boards WHERE id=p_board_id),
 'connections',(SELECT jsonb_agg(jsonb_build_object('connectionId',x->'connectionId','targetBoardId',x->'targetBoardId','targetColumnId',x->'targetColumnId','targetColumnName',x->'targetColumnName') ORDER BY x->>'targetBoardId') FROM jsonb_array_elements(topology) x));
 state:=jsonb_build_object('column',private.wm_spreadsheet_review_column_state_v2(p_board_id,p_column_id),'topology',topology);
 INSERT INTO private.wm_spreadsheet_review_setup_receipts_v2 VALUES(a,p_workspace_id,p_request_id,p_column_id,'connect',input_hash,state,receipt);
 RETURN receipt;
EXCEPTION WHEN lock_not_available THEN RAISE EXCEPTION 'Connect setup busy or changed' USING ERRCODE='PT409';
END $body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_review_connect_setup_once_v2(uuid,uuid,uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_review_connect_setup_once_v2(uuid,uuid,uuid,uuid,timestamptz,jsonb) TO authenticated;
COMMIT;
