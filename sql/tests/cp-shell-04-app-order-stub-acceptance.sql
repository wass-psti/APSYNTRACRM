-- CP-SHELL-04 workspace app order: disposable stub acceptance.
-- Run ONLY against an empty throwaway PostgreSQL 15+/16 database, never Supabase:
--   createdb apporder_check && psql -v ON_ERROR_STOP=1 -d apporder_check \
--     -f sql/tests/cp-shell-04-app-order-stub-acceptance.sql
-- It stubs auth.uid(), the workspace tables, the CRM admin check and the signed
-- session, applies the real migration, and fails on the first unmet expectation.
\set ON_ERROR_STOP 1
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE SCHEMA auth; CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY, status text);
CREATE TABLE public.workspace_members(workspace_id uuid, user_id uuid, active boolean);
CREATE FUNCTION public.current_workspace_id(u uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.ws',true),'')::uuid $$;
CREATE FUNCTION public.apsyntra_role_is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('test.admin',true)='1' $$;
CREATE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT CASE WHEN current_setting('test.session',true)='1' THEN gen_random_uuid() END $$;
GRANT USAGE ON SCHEMA auth, private TO authenticated, anon;
INSERT INTO public.workspaces VALUES ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
INSERT INTO public.profiles VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','active'),('cccccccc-cccc-4ccc-8ccc-cccccccccccc','active');
INSERT INTO public.workspace_members VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),
 ('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);

\i supabase/migrations/20261204140000_cp_shell_04_workspace_app_order.sql

-- expect_denied(sql): the statement must raise.
CREATE FUNCTION public.expect_denied(statement text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 EXECUTE statement;
 RAISE EXCEPTION 'expected denial, but it succeeded: %', statement USING ERRCODE='P0099';
EXCEPTION WHEN SQLSTATE 'P0099' THEN RAISE; WHEN OTHERS THEN NULL;
END $$;
GRANT EXECUTE ON FUNCTION public.expect_denied(text) TO authenticated, anon;

-- Admin A in workspace 1 with a signed session.
SET test.uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; SET test.ws='11111111-1111-4111-8111-111111111111';
SET test.admin='1'; SET test.session='1';
SET ROLE authenticated;
DO $$ DECLARE r jsonb := public.apsyntra_app_order_read('11111111-1111-4111-8111-111111111111'); BEGIN
 ASSERT r->>'contract'='apsyntra-app-order-v1', 'contract';
 ASSERT r->'order'='[]'::jsonb, 'empty order by default';
 ASSERT (r->>'canEdit')::boolean, 'admin can edit';
 r := public.apsyntra_app_order_set('11111111-1111-4111-8111-111111111111', ARRAY['#/task-traceability','#/time-tracker']);
 ASSERT r->'order'='["#/task-traceability","#/time-tracker"]'::jsonb, 'admin saves order';
END $$;
SELECT public.expect_denied($q$SELECT public.apsyntra_app_order_set('11111111-1111-4111-8111-111111111111', ARRAY['javascript:alert(1)'])$q$);
SELECT public.expect_denied($q$SELECT public.apsyntra_app_order_set('11111111-1111-4111-8111-111111111111', ARRAY['#/a','#/a'])$q$);
SELECT public.expect_denied($q$SELECT public.apsyntra_app_order_read('22222222-2222-4222-8222-222222222222')$q$);
SELECT public.expect_denied($q$SELECT count(*) FROM private.apsyntra_workspace_app_order$q$);
SET test.session='0';
SELECT public.expect_denied($q$SELECT public.apsyntra_app_order_set('11111111-1111-4111-8111-111111111111', ARRAY['#/time-tracker'])$q$);
SET test.session='1';

-- Member B (not an admin) sees the shared order but cannot change it.
RESET ROLE; SET test.uid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; SET test.admin='0'; SET ROLE authenticated;
DO $$ DECLARE r jsonb := public.apsyntra_app_order_read('11111111-1111-4111-8111-111111111111'); BEGIN
 ASSERT r->'order'='["#/task-traceability","#/time-tracker"]'::jsonb, 'member reads the shared order';
 ASSERT NOT (r->>'canEdit')::boolean, 'member cannot edit';
END $$;
SELECT public.expect_denied($q$SELECT public.apsyntra_app_order_set('11111111-1111-4111-8111-111111111111', ARRAY['#/time-tracker'])$q$);

-- C is not a member of workspace 1.
RESET ROLE; SET test.uid='cccccccc-cccc-4ccc-8ccc-cccccccccccc'; SET ROLE authenticated;
SELECT public.expect_denied($q$SELECT public.apsyntra_app_order_read('11111111-1111-4111-8111-111111111111')$q$);

-- An empty array restores the default order.
RESET ROLE; SET test.uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; SET test.admin='1'; SET ROLE authenticated;
DO $$ BEGIN
 ASSERT public.apsyntra_app_order_set('11111111-1111-4111-8111-111111111111', ARRAY[]::text[])->'order'='[]'::jsonb, 'reset';
END $$;

-- Anonymous callers have no access.
RESET ROLE; SET ROLE anon;
SELECT public.expect_denied($q$SELECT public.apsyntra_app_order_read('11111111-1111-4111-8111-111111111111')$q$);
RESET ROLE;
SELECT 'CP-SHELL-04 app order stub acceptance: PASS' AS result;
