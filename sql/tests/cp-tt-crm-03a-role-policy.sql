\set ON_ERROR_STOP on
\i sql/tests/cp-tt-crm-01a-reservation-setup.sql
\i sql/tests/cp-tt-crm-03a-dependencies.sql
\i sql/tests/cp-tt-crm-03a-production-baseline.sql

-- Three roles, two workspaces, no operational data.
INSERT INTO public.workspaces VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.profiles VALUES ('33333333-3333-4333-8333-333333333333','Fixture logistics','logistics@example.invalid','active','member');
INSERT INTO public.workspace_members VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333',true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111',true);
UPDATE public.tool_traceability_memberships SET role='ADMIN' WHERE user_id='11111111-1111-4111-8111-111111111111';
INSERT INTO public.tool_traceability_memberships(workspace_id,user_id,role) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','LOGISTICS'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111','ADMIN');
INSERT INTO public.tool_traceability_personnel_v2(workspace_id,id,name,role,team) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','eng-1','Fixture leader','Team Leader','Test team');
CREATE TEMP TABLE baseline_acl AS
 SELECT p.oid,p.proacl::text acl,pg_get_userbyid(p.proowner) owner FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname LIKE 'tool_traceability_%';
\i supabase/migration-candidates/cp-tt-crm-03a-role-policy.sql

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM baseline_acl b JOIN pg_proc p ON p.oid=b.oid WHERE b.acl IS DISTINCT FROM p.proacl::text OR b.owner<>pg_get_userbyid(p.proowner)) THEN RAISE EXCEPTION 'Existing ACL changed'; END IF;
 IF (SELECT count(*) FROM private.tool_traceability_role_policy03a)<>0 THEN RAISE EXCEPTION 'Unexpected initial overrides'; END IF;
 IF has_function_privilege('anon','public.tool_traceability_role_policy_get_v1(uuid,text)','EXECUTE') OR
    has_function_privilege('anon','public.tool_traceability_role_policy_save_v1(uuid,text,jsonb,jsonb,bigint)','EXECUTE') OR
    has_table_privilege('authenticated','private.tool_traceability_role_policy03a','SELECT') THEN RAISE EXCEPTION 'Unsafe policy grants'; END IF;
 RAISE NOTICE 'PASS: default activation has no overrides; existing ACLs unchanged; private policy storage';
END $$;
SET ROLE authenticated;
SELECT set_config('test.actor','11111111-1111-4111-8111-111111111111',false);
DO $$
DECLARE w uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; other uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; cfg jsonb; saved jsonb;
BEGIN
 cfg:=public.tool_traceability_role_policy_get_v1(w,'USER');
 IF cfg->>'version'<>'0' OR cfg->'actions'->>'create_request'<>'true' OR cfg->'actions'->>'add_catalog'<>'false' THEN RAISE EXCEPTION 'Wrong default'; END IF;
 saved:=public.tool_traceability_role_policy_save_v1(w,'USER',jsonb_set(cfg->'sections','{inspection_queue}','false'),jsonb_set(cfg->'actions','{create_request}','false'),0);
 IF saved->>'version'<>'1' OR saved->'sections'->>'inspection_queue'<>'false' THEN RAISE EXCEPTION 'Incorrect save receipt'; END IF;
 IF public.tool_traceability_role_policy_get_v1(other,'USER')->>'version'<>'0' THEN RAISE EXCEPTION 'Cross-workspace bleed'; END IF;
 BEGIN
  PERFORM public.tool_traceability_role_policy_save_v1(w,'USER',cfg->'sections',cfg->'actions',0);
  RAISE EXCEPTION 'Stale write accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.tool_traceability_role_policy_save_v1(w,'USER',cfg->'sections',jsonb_set(cfg->'actions','{add_catalog}','true'),1);
  RAISE EXCEPTION 'Privilege expansion accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 BEGIN
  PERFORM public.tool_traceability_role_policy_save_v1(w,'USER','{}',cfg->'actions',1);
  RAISE EXCEPTION 'Incomplete config accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 RAISE NOTICE 'PASS: defaults, versioned save, stale conflict, workspace isolation, role limits and input validation';
END $$;
SELECT set_config('test.actor','22222222-2222-4222-8222-222222222222',false);
DO $$
DECLARE w uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; cfg jsonb;
BEGIN
 cfg:=public.tool_traceability_role_policy_get_v1(w);
 IF cfg->>'version'<>'1' OR cfg->'actions'->>'create_request'<>'false' THEN RAISE EXCEPTION 'Role readback failed'; END IF;
 IF public.tool_traceability_bootstrap(w)->'rolePolicy' IS DISTINCT FROM cfg THEN RAISE EXCEPTION 'Bootstrap policy mismatch'; END IF;
 BEGIN PERFORM public.tool_traceability_role_policy_get_v1(w,'ADMIN'); RAISE EXCEPTION 'Other role read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_role_policy_save_v1(w,'USER',cfg->'sections',cfg->'actions',1); RAISE EXCEPTION 'Employee policy write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_role_policy_get_v1('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'); RAISE EXCEPTION 'Other workspace read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_create_request(w,'{"name":"Denied","reference":"DENIED"}'); RAISE EXCEPTION 'Direct create accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_create_request_with_team_v2(w,'{"name":"Denied","reference":"DENIED-V2","teamLeader":[],"teamMembers":[]}'); RAISE EXCEPTION 'Roster create accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_create_item(w,'requests','{"name":"Denied","reference":"DENIED-COMPAT"}'); RAISE EXCEPTION 'Compatibility create accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_inventory_reserve(w,'missing','{}'); RAISE EXCEPTION 'Reserve accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: employee readback, bootstrap, configuration write denial and creation entry-point denials';
END $$;
SELECT set_config('test.actor','11111111-1111-4111-8111-111111111111',false);
DO $$
DECLARE w uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; cfg jsonb;
BEGIN
 cfg:=public.tool_traceability_role_policy_get_v1(w,'LOGISTICS');
 PERFORM public.tool_traceability_role_policy_save_v1(w,'LOGISTICS',cfg->'sections',
  cfg->'actions'||'{"add_catalog":false,"add_personnel":false,"edit_personnel":false,"approve":false,"return":false,"inspection_release":false}'::jsonb,0);
 cfg:=public.tool_traceability_role_policy_get_v1(w,'USER');
 PERFORM public.tool_traceability_role_policy_save_v1(w,'USER',cfg->'sections',jsonb_set(cfg->'actions','{create_request}','true'),1);
END $$;
SELECT set_config('test.actor','22222222-2222-4222-8222-222222222222',false);
SELECT public.tool_traceability_create_request_with_team_v2('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{"name":"Fixture","reference":"POLICY-RESTORED","tools":{"linkedItems":[{"id":"fixture-race"}]},"teamLeader":[{"id":"eng-1"}],"teamMembers":[]}');
RESET ROLE;
INSERT INTO public.tool_traceability_tools(id,workspace_id,name,availability,creator_user_id) VALUES ('12345','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Inspection fixture','Returned','11111111-1111-4111-8111-111111111111');
SET ROLE authenticated;
SELECT set_config('test.actor','33333333-3333-4333-8333-333333333333',false);
RESET ROLE;
SELECT id AS fixture_request FROM public.tool_traceability_requests WHERE reference='POLICY-RESTORED' \gset
SET ROLE authenticated;
SELECT set_config('test.request',:'fixture_request',false);
DO $$
DECLARE w uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; rid text:=current_setting('test.request');
BEGIN
 BEGIN PERFORM public.tool_traceability_create_tool(w,'{"name":"Denied"}'); RAISE EXCEPTION 'Catalog create accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_create_item(w,'tools','{"name":"Denied"}'); RAISE EXCEPTION 'Compatibility catalog create accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_personnel_manage_v2(w,NULL,'Denied person','Team Member','Test team',true,NULL); RAISE EXCEPTION 'Personnel create accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_personnel_manage_v2(w,'eng-1','Denied edit','Team Leader','Test team',true,1); RAISE EXCEPTION 'Personnel edit accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_approve_request(w,rid,1); RAISE EXCEPTION 'Approval accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_update_request(w,rid,'{"requestStatus":"Borrowed"}',1); RAISE EXCEPTION 'Generic approval accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_partial_return_v1(w,rid,'["fixture-race"]',1,current_date); RAISE EXCEPTION 'Partial return accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_inventory_release(w,rid,NULL); RAISE EXCEPTION 'Inventory release accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_release_inspected_v1(w,'12345',1); RAISE EXCEPTION 'Inspection release accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.tool_traceability_update_tool(w,'12345','{"availability":"Available"}'); RAISE EXCEPTION 'Compatibility inspection release accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: logistics granular action denials through canonical and compatibility RPCs';
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.tool_traceability_requests WHERE reference LIKE 'DENIED%')<>0 THEN RAISE EXCEPTION 'Denied request persisted'; END IF;
 IF (SELECT count(*) FROM public.tool_traceability_requests WHERE reference='POLICY-RESTORED')<>1 THEN RAISE EXCEPTION 'Restored creation missing'; END IF;
 IF (SELECT borrowed_quantity FROM public.tool_traceability_tools WHERE id='fixture-race')<>1 THEN RAISE EXCEPTION 'Reservation custody mismatch'; END IF;
 IF (SELECT count(*) FROM public.tool_traceability_activity WHERE event_type='role_policy_configured')<>3 THEN RAISE EXCEPTION 'Audit count mismatch'; END IF;
 RAISE NOTICE 'PASS: denied mutations absent, restored creation and custody persisted, configuration audits retained';
END $$;
