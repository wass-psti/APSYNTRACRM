\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.actor',true),'')::uuid $$;
CREATE FUNCTION public.current_workspace_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.workspace',true),'')::uuid $$;
CREATE FUNCTION public.has_module_access(text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('fixture.enabled',true)='yes' $$;
CREATE TABLE public.profiles(id uuid primary key,status text);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean,primary key(workspace_id,user_id));
CREATE TABLE public.employee_evaluation_employees(id uuid primary key,workspace_id uuid,auth_user_id uuid,name text,role text,active boolean,supervisor_id uuid,department text,dda_department_id text,revision bigint);
CREATE TABLE public.employee_evaluation_evaluations(id uuid primary key,workspace_id uuid,employee_id uuid,evaluator_id uuid,created_at timestamptz,department_snapshot jsonb,overall_score numeric,status text);
CREATE TABLE public.employee_evaluation_activity(id uuid primary key,workspace_id uuid,created_at timestamptz);
CREATE TABLE public.employee_evaluation_settings(workspace_id uuid primary key,active_period text);
CREATE TABLE private.tt_employee_departments(workspace_id uuid,user_id uuid,department text,primary key(workspace_id,user_id));
CREATE TABLE private.apsyntra_org_teams(workspace_id uuid,id uuid,name text,primary key(workspace_id,id));
CREATE TABLE private.apsyntra_org_team_members(workspace_id uuid,team_id uuid,user_id uuid,primary key(workspace_id,team_id,user_id));
INSERT INTO public.profiles SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'active' FROM generate_series(1,8) i;
INSERT INTO public.workspace_members SELECT '10000000-0000-4000-8000-000000000001',id,true FROM public.profiles WHERE id<>'20000000-0000-4000-8000-000000000008';
INSERT INTO public.workspace_members VALUES ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000008',true);
INSERT INTO public.employee_evaluation_employees
 SELECT ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 CASE WHEN i=8 THEN '10000000-0000-4000-8000-000000000002'::uuid ELSE '10000000-0000-4000-8000-000000000001'::uuid END,
 CASE WHEN i=6 THEN NULL ELSE ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid END,
 'Fixture '||i,CASE WHEN i=1 THEN 'admin' WHEN i=2 THEN 'supervisor' ELSE 'employee' END,
 i<>5,CASE WHEN i IN (3,5) THEN '30000000-0000-4000-8000-000000000002'::uuid ELSE NULL END,'Recorded department','FIN',1
 FROM generate_series(1,8) i WHERE i<>7;
INSERT INTO private.tt_employee_departments VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','Finance and Accounting'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000008','Foreign department');
INSERT INTO private.apsyntra_org_teams VALUES
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','Project A'),
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','Project B'),
 ('10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003','Foreign project');
INSERT INTO private.apsyntra_org_team_members VALUES
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000007'),
 ('10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000008');
INSERT INTO public.employee_evaluation_evaluations VALUES
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000002','2026-01-01','{"name":"Historical department"}',4,'Finalized');
INSERT INTO public.employee_evaluation_settings VALUES ('10000000-0000-4000-8000-000000000001','FY2026');
