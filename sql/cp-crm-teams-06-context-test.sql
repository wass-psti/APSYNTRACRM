\set ON_ERROR_STOP on
CREATE SCHEMA auth;
CREATE SCHEMA private;
-- Roles are cluster-wide and may already exist from the Teams fixture.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
END $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.actor',true),'')::uuid $$;
CREATE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE plpgsql STABLE AS $$
DECLARE sid uuid:=nullif(current_setting('fixture.session',true),'')::uuid;
BEGIN
 IF sid IS NULL THEN RAISE EXCEPTION 'Signed workspace lifecycle denied' USING ERRCODE='42501'; END IF;
 RETURN sid;
END $$;
CREATE FUNCTION public.current_workspace_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.workspace',true),'')::uuid $$;
CREATE TABLE public.profiles(id uuid primary key,email text,display_name text,avatar_path text,platform_role text,status text,created_at timestamptz,updated_at timestamptz);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE TABLE public.module_role_assignments(user_id uuid,module_id text,role text,enabled boolean,updated_at timestamptz);
CREATE TABLE public.apsyntra_charter_workspace_roles(user_id uuid,workspace_id uuid,role text,enabled boolean,updated_at timestamptz);
CREATE TABLE public.apsyntra_workspace_module_roles(user_id uuid,workspace_id uuid,module_id text,role text,enabled boolean,updated_at timestamptz);
CREATE TABLE public.material_tracker_memberships(user_id uuid,workspace_id uuid,role text,enabled boolean,status text,updated_at timestamptz);
CREATE TABLE private.tt_employee_departments(workspace_id uuid,user_id uuid,department text,primary key(workspace_id,user_id));
CREATE TABLE private.tt_department_catalog(id uuid primary key,workspace_id uuid,name text,unique(workspace_id,name));
INSERT INTO public.profiles VALUES
 ('20000000-0000-4000-8000-000000000001','fixture-a@example.invalid','Fixture A',null,'employee','active','2026-01-01','2026-01-01'),
 ('20000000-0000-4000-8000-000000000002','fixture-b@example.invalid','Fixture B',null,'employee','active','2026-01-01','2026-01-01');
INSERT INTO public.workspace_members VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',true),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',true),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',true);
INSERT INTO private.tt_department_catalog VALUES
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Engineering'),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Finance');
INSERT INTO private.tt_employee_departments VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Engineering'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Finance');
\ir cp-crm-teams-06-context-baseline.sql
REVOKE ALL ON FUNCTION public.wm_auth_access_context() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wm_auth_access_context() TO authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SET fixture.workspace='10000000-0000-4000-8000-000000000001';
SET fixture.session='40000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
CREATE TEMP TABLE prior_context AS SELECT public.wm_auth_access_context() AS payload;
RESET ROLE;
\ir cp-crm-teams-06-context-CANDIDATE-NOT-APPLIED.sql
SET ROLE authenticated;
DO $test$
DECLARE ctx jsonb;
BEGIN
 ctx:=public.wm_auth_access_context();
 IF ctx-'organization' IS DISTINCT FROM (SELECT payload FROM prior_context)
 OR ctx#>>'{organization,departmentName}' IS DISTINCT FROM 'Engineering'
 OR ctx#>>'{organization,departmentId}' IS DISTINCT FROM '30000000-0000-4000-8000-000000000001'
 THEN RAISE EXCEPTION 'baseline or own assignment changed'; END IF;
 PERFORM set_config('fixture.workspace','10000000-0000-4000-8000-000000000002',true);
 ctx:=public.wm_auth_access_context();
 IF ctx#>>'{organization,departmentName}' IS DISTINCT FROM 'Finance' THEN RAISE EXCEPTION 'wrong workspace assignment'; END IF;
 PERFORM set_config('fixture.workspace','10000000-0000-4000-8000-000000000003',true);
 ctx:=public.wm_auth_access_context();
 IF ctx->'organization' IS DISTINCT FROM 'null'::jsonb OR ctx->'workspace_id' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'foreign scope metadata'; END IF;
 PERFORM set_config('fixture.workspace','10000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000002',true);
 ctx:=public.wm_auth_access_context();
 IF ctx#>'{organization,departmentName}' IS DISTINCT FROM 'null'::jsonb OR ctx#>'{organization,departmentId}' IS DISTINCT FROM 'null'::jsonb
 THEN RAISE EXCEPTION 'unassigned user inherited another assignment'; END IF;
 PERFORM set_config('fixture.session','',true);
 IF public.wm_auth_access_context()->'organization' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'unsigned metadata'; END IF;
END;
$test$;
RESET ROLE;
DO $acl$
BEGIN
 IF has_function_privilege('anon','public.wm_auth_access_context()','EXECUTE') OR NOT has_function_privilege('authenticated','public.wm_auth_access_context()','EXECUTE')
 THEN RAISE EXCEPTION 'existing function grants changed'; END IF;
 IF (SELECT count(*) FROM private.tt_employee_departments)<>2 THEN RAISE EXCEPTION 'unexpected data write'; END IF;
END;
$acl$;
\ir cp-crm-teams-06-context-baseline.sql
SET ROLE authenticated;
DO $rollback$
BEGIN
 IF public.wm_auth_access_context() IS DISTINCT FROM (SELECT payload FROM prior_context)
 THEN RAISE EXCEPTION 'rollback failed to restore prior contract'; END IF;
END;
$rollback$;
RESET ROLE;
SELECT 'CP_CRM_TEAMS_06_SELF_CONTEXT_PASS';
