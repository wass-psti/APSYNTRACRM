-- Disposable only: canonical V3 fixture with actual scoped snapshot dependencies.
CREATE SCHEMA private;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text);
CREATE TABLE private.tt_employee_departments(workspace_id uuid,user_id uuid,department text,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE private.apsyntra_org_teams(workspace_id uuid,id uuid,name text,PRIMARY KEY(workspace_id,id));
CREATE TABLE private.apsyntra_org_team_members(workspace_id uuid,team_id uuid,user_id uuid,PRIMARY KEY(workspace_id,team_id,user_id));
REVOKE ALL ON FUNCTION public.employee_evaluation_management_snapshot() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.employee_evaluation_my_snapshot() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_management_snapshot() TO authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_my_snapshot() TO authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_review_transition(uuid,text,text,bigint) TO authenticated;
INSERT INTO public.workspaces VALUES('00000000-0000-4000-8000-000000000001');
INSERT INTO auth.users VALUES('11111111-1111-4111-8111-111111111111'),('11111111-1111-4111-8111-111111111112');
INSERT INTO public.profiles SELECT id,'active' FROM auth.users;
INSERT INTO public.workspace_members SELECT '00000000-0000-4000-8000-000000000001',id,true FROM auth.users;
INSERT INTO public.employee_evaluation_employees(id,workspace_id,auth_user_id,employee_code,name,email,department,dda_department_id,role,active)
VALUES('22222222-2222-4222-8222-222222222222','00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','FIXTURE-ADMIN','Fixture administrator','admin@example.invalid','Engineering','ENG','admin',true),
('33333333-3333-4333-8333-333333333333','00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111112','FIXTURE-STAFF','Fixture staff','staff@example.invalid','Information Technology','IT','employee',true);
INSERT INTO public.employee_evaluation_settings(workspace_id,active_period,evaluation_window) VALUES('00000000-0000-4000-8000-000000000001','FIXTURE-2026','Closed');
SET test.actor='11111111-1111-4111-8111-111111111111';
SET test.workspace='00000000-0000-4000-8000-000000000001';
CREATE TEMP TABLE ee_activation_baseline AS
 SELECT p.oid, p.proname, pg_get_functiondef(p.oid) AS definition,p.proacl AS acl FROM pg_proc p
 WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('employee_evaluation_save','employee_evaluation_save_v3','employee_evaluation_review_transition','employee_evaluation_catalog_v3','employee_evaluation_score_v3','employee_evaluation_management_snapshot','employee_evaluation_my_snapshot');
CREATE TEMP TABLE ee_activation_settings AS SELECT * FROM public.employee_evaluation_settings;
CREATE TEMP TABLE ee_activation_snapshot AS SELECT public.employee_evaluation_management_snapshot() AS payload;
