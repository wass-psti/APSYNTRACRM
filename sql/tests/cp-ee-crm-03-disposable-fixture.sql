-- CP-EE-CRM-03 disposable PostgreSQL V3 contract fixture.
-- Run inside BEGIN; ... ROLLBACK; with CREATE ROLE anon/authenticated beforehand.
-- Staged SQL is mapped to pg_temp, so no persistent schema or real user is modified.
CREATE TEMP TABLE employee_evaluation_employees(
 id uuid PRIMARY KEY,workspace_id uuid NOT NULL,auth_user_id uuid,
 employee_code text NOT NULL,name text NOT NULL,email text NOT NULL DEFAULT '',
 job_title text,department text,dda_department_id text,supervisor_id uuid,
 role text NOT NULL,active boolean NOT NULL DEFAULT true,revision bigint NOT NULL DEFAULT 1);
CREATE TEMP TABLE employee_evaluation_evaluations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,
 employee_id uuid NOT NULL,evaluator_id uuid,period text NOT NULL,
 ratings jsonb NOT NULL DEFAULT '{}'::jsonb,comments text,strengths text,improvements text,
 recommendation text,overall_score numeric(4,2),status text NOT NULL,
 revision bigint NOT NULL DEFAULT 1,submitted_at timestamptz,
 review_comment text,reviewed_at timestamptz,finalized_at timestamptz,returned_at timestamptz,
 reviewed_by uuid,finalized_by uuid,returned_by uuid,
 created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now(),
 CONSTRAINT employee_evaluation_evaluatio_workspace_id_employee_id_peri_key UNIQUE(workspace_id,employee_id,period));
CREATE TEMP TABLE employee_evaluation_settings(
 workspace_id uuid PRIMARY KEY,active_period text,evaluation_window text,
 revision bigint DEFAULT 1);
CREATE TEMP TABLE employee_evaluation_activity(
 id uuid DEFAULT gen_random_uuid(),workspace_id uuid,action text,entity_type text,
 entity_id text,summary text,actor_user_id uuid,metadata jsonb);
CREATE TEMP TABLE workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE OR REPLACE FUNCTION pg_temp.ee_test_uid() RETURNS uuid
 LANGUAGE sql STABLE AS $fixture$
 SELECT nullif(current_setting('ee.test_user',true),'')::uuid
 $fixture$;
CREATE OR REPLACE FUNCTION pg_temp.current_workspace_id(p_user uuid) RETURNS uuid
 LANGUAGE sql STABLE AS $fixture$
 SELECT nullif(current_setting('ee.workspace',true),'')::uuid
 $fixture$;
CREATE OR REPLACE FUNCTION pg_temp.has_module_access(p_module text,p_user uuid) RETURNS boolean
 LANGUAGE sql STABLE AS $fixture$
 SELECT p_module='employee-eval' AND p_user IS NOT NULL
 $fixture$;
