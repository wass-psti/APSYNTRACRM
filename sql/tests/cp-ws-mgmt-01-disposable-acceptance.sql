-- CP-WS-MGMT-01 disposable acceptance. See cp-ws-mgmt-01-disposable-setup.sql.
-- Expected: every check prints true / ok <code>; see the handover for the full list.
\set ON_ERROR_STOP 1
INSERT INTO public.profiles(id,platform_role) VALUES
 ('a0000000-0000-4000-8000-000000000001','admin_general_manager'),
 ('a0000000-0000-4000-8000-000000000002','employee'),
 ('a0000000-0000-4000-8000-000000000003','employee');
INSERT INTO auth.users(id) SELECT id FROM public.profiles;
INSERT INTO auth.sessions(id,user_id) VALUES
 ('50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001'),
 ('50000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002'),
 ('50000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003');
INSERT INTO public.workspaces VALUES ('b0000000-0000-4000-8000-000000000001','Work Management'),
 ('b0000000-0000-4000-8000-000000000002','APSGroup of Companies'),('b0000000-0000-4000-8000-000000000003','Emp Personal');
INSERT INTO public.workspace_members(workspace_id,user_id) VALUES
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001'),
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002'),
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003');
INSERT INTO public.workspace_members(workspace_id,user_id,created_at) VALUES
 ('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003',now()+interval '1 min');
INSERT INTO private.ws01_member_roles VALUES ('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000003','owner');
INSERT INTO public.apsyntra_crm_platform_roles VALUES ('a0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','admin');
GRANT USAGE ON SCHEMA public TO authenticated;

CREATE FUNCTION pg_temp.act(n int) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('fx.actor','a0000000-0000-4000-8000-00000000000'||n,false), set_config('fx.sid','50000000-0000-4000-8000-00000000000'||n,false) $$;
CREATE FUNCTION pg_temp.expect_error(q text, code text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN 'FAIL (no error): '||q;
EXCEPTION WHEN OTHERS THEN RETURN CASE WHEN SQLSTATE=code THEN 'ok '||code ELSE 'FAIL '||SQLSTATE||' '||SQLERRM END; END $$;

\echo '1 employee directory (non-admin, own memberships only)'
SELECT pg_temp.act(3); SET ROLE authenticated;
SELECT d->>'isAdmin' admin, d->>'canCreate' can_create, jsonb_array_length(d->'rows') n FROM (SELECT public.wm_ws_mgmt_directory() d) x;
\echo '2 employee cannot create (new or old RPC)'
SELECT pg_temp.expect_error($q$SELECT public.wm_ws_mgmt_create('Rogue','open',gen_random_uuid())$q$,'42501');
SELECT pg_temp.expect_error($q$SELECT public.wm_ws01_create('Rogue','open',gen_random_uuid())$q$,'42501');
\echo '3 employee cannot open a workspace they are not in'
SELECT pg_temp.expect_error($q$SELECT public.wm_ws_mgmt_enter('b0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001')$q$,'42501');
\echo '4 employee opens own personal workspace'
SELECT public.wm_ws_mgmt_enter('b0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000001')->>'switched' switched;
SELECT public.current_workspace_id() = 'b0000000-0000-4000-8000-000000000003' now_in_personal;
\echo '5 employee pins own / not foreign; non-admin update refused'
SELECT public.wm_ws_mgmt_pin('b0000000-0000-4000-8000-000000000001',true)->>'pinned' pinned;
SELECT pg_temp.expect_error($q$SELECT public.wm_ws_mgmt_pin('b0000000-0000-4000-8000-000000000002',true)$q$,'42501');
SELECT pg_temp.expect_error($q$SELECT public.wm_ws_mgmt_update('b0000000-0000-4000-8000-000000000003','Mine','open')$q$,'42501');
RESET ROLE;

\echo '6 System Admin sees every workspace'
SELECT pg_temp.act(1); SET ROLE authenticated;
SELECT d->>'isAdmin' admin, d->>'canCreate' can_create, jsonb_array_length(d->'rows') n,
 (SELECT count(*) FROM jsonb_array_elements(d->'rows') r WHERE (r->>'isMember')::boolean IS FALSE AND r->'relation'='null'::jsonb) non_member_rows
FROM (SELECT public.wm_ws_mgmt_directory() d) x;
\echo '7 stale expected workspace changes nothing'
SELECT pg_temp.expect_error($q$SELECT public.wm_ws_mgmt_enter('b0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000003')$q$,'40001');
RESET ROLE; SELECT count(*) AS sa_rows_in_aps FROM public.workspace_members WHERE user_id='a0000000-0000-4000-8000-000000000001' AND workspace_id='b0000000-0000-4000-8000-000000000002'; SET ROLE authenticated;
\echo '8 System Admin opens a workspace they were not in (joins, then selects)'
SELECT r->>'switched' switched, r->>'joined' joined FROM (SELECT public.wm_ws_mgmt_enter('b0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001') r) x;
SELECT public.current_workspace_id() = 'b0000000-0000-4000-8000-000000000002' now_in_aps;
\echo '9 System Admin creates (idempotent replay), renames, changes privacy'
SELECT r->>'relation' relation, r->>'idempotent' idem FROM (SELECT public.wm_ws_mgmt_create('Finance Ops','closed','c0000000-0000-4000-8000-000000000001') r) x;
SELECT r->>'idempotent' idem FROM (SELECT public.wm_ws_mgmt_create('Finance Ops','closed','c0000000-0000-4000-8000-000000000001') r) x;
SELECT pg_temp.expect_error($q$SELECT public.wm_ws_mgmt_create('<b>x','closed',gen_random_uuid())$q$,'22023');
SELECT r->>'updated' updated, r->>'name' name FROM (SELECT public.wm_ws_mgmt_update('b0000000-0000-4000-8000-000000000003','Employee Workspace','open') r) x;
SELECT r->>'updated' updated FROM (SELECT public.wm_ws_mgmt_update('b0000000-0000-4000-8000-000000000003','Employee Workspace','open') r) x;
RESET ROLE;
\echo '10 explicit CRM Admin also manages all'
SELECT pg_temp.act(2); SET ROLE authenticated;
SELECT d->>'isAdmin' admin, jsonb_array_length(d->'rows') n FROM (SELECT public.wm_ws_mgmt_directory() d) x;
RESET ROLE;
\echo '11 audit and bookkeeping'
SELECT action, count(*) FROM private.ws_mgmt_events GROUP BY 1 ORDER BY 1;
SELECT count(*) admin_access_rows FROM private.ws_mgmt_admin_access;
SELECT has_function_privilege('anon','public.wm_ws_mgmt_directory()','EXECUTE') anon_dir, has_function_privilege('authenticated','public.wm_ws01_create(text,text,uuid)','EXECUTE') old_create;
