-- Disposable blank PostgreSQL database only. Stub the already-installed signed
-- guards and CRM resolver. Exercise the actual migration, including grants.
\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA private;
CREATE TABLE public.work_boards(id uuid PRIMARY KEY,workspace_id uuid,created_by uuid,archived_at timestamptz,trashed_at timestamptz);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text);
CREATE TABLE private.apsyntra_profile_availability_v1(workspace_id uuid,user_id uuid,status text,theme text,week jsonb);
CREATE TABLE private.fixture_roles(user_id uuid,workspace_id uuid,role_name text);
CREATE FUNCTION private.apsyntra_own_profile_details_actor_v1(w uuid) RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
 IF w::text IS DISTINCT FROM current_setting('fixture.workspace',true) THEN RAISE EXCEPTION 'Workspace unavailable' USING ERRCODE='42501'; END IF;
 RETURN '00000000-0000-4000-8000-000000000011';
END $$;
CREATE FUNCTION public.work_board_access(b uuid,action text) RETURNS boolean LANGUAGE sql AS $$
 SELECT b::text=current_setting('fixture.board',true) AND action='view'
$$;
CREATE FUNCTION public.apsyntra_crm_effective_role(u uuid,w uuid) RETURNS text LANGUAGE sql AS $$
 SELECT role_name FROM private.fixture_roles WHERE user_id=u AND workspace_id=w
$$;
REVOKE ALL ON FUNCTION public.apsyntra_crm_effective_role(uuid,uuid) FROM PUBLIC,anon,authenticated;
INSERT INTO public.work_boards VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',NULL,NULL),
 ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',now(),NULL);
INSERT INTO public.workspace_members VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',true);
INSERT INTO public.profiles VALUES ('00000000-0000-4000-8000-000000000003','active');
INSERT INTO private.fixture_roles VALUES ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','employee');
\ir apply.sql
SET ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.board','00000000-0000-4000-8000-000000000001',false);
DO $$
DECLARE r jsonb;
BEGIN
 r:=public.apsyntra_board_creator_presence_v1('00000000-0000-4000-8000-000000000001');
 IF r IS DISTINCT FROM '{"subjectId":"00000000-0000-4000-8000-000000000003","workspaceId":"00000000-0000-4000-8000-000000000002","status":"in_office","theme":"rose","crmRole":"employee"}'::jsonb THEN
  RAISE EXCEPTION 'Unexpected creator projection: %',r;
 END IF;
 BEGIN
  PERFORM public.apsyntra_board_creator_presence_v1('00000000-0000-4000-8000-000000000004');
  RAISE EXCEPTION 'Archived board accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.board','unavailable',false);
 BEGIN
  PERFORM public.apsyntra_board_creator_presence_v1('00000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'Inaccessible board accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.board','00000000-0000-4000-8000-000000000001',false);
 PERFORM set_config('fixture.workspace','wrong',false);
 BEGIN
  PERFORM public.apsyntra_board_creator_presence_v1('00000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'Wrong workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.workspace','00000000-0000-4000-8000-000000000002',false);
 IF has_function_privilege(current_user,'public.apsyntra_crm_effective_role(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Broader role resolver exposed'; END IF;
END $$;
RESET ROLE;
INSERT INTO private.apsyntra_profile_availability_v1 VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','family_time','forest','[]');
UPDATE private.fixture_roles SET role_name='supervisor';
SET ROLE authenticated;
DO $$
DECLARE r jsonb;
BEGIN
 r:=public.apsyntra_board_creator_presence_v1('00000000-0000-4000-8000-000000000001');
 IF r IS DISTINCT FROM '{"subjectId":"00000000-0000-4000-8000-000000000003","workspaceId":"00000000-0000-4000-8000-000000000002","status":"family_time","theme":"forest","crmRole":"supervisor"}'::jsonb THEN RAISE EXCEPTION 'Updated projection incorrect: %',r; END IF;
END $$;
RESET ROLE;
UPDATE public.workspace_members SET active=false;
SET ROLE authenticated;
DO $$ BEGIN
 IF public.apsyntra_board_creator_presence_v1('00000000-0000-4000-8000-000000000001') IS NOT NULL THEN RAISE EXCEPTION 'Inactive member exposed'; END IF;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
 BEGIN
  PERFORM public.apsyntra_board_creator_presence_v1('00000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'Anonymous access accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PROFILE_PROJECTION_FIXTURE_PASS' AS result;
