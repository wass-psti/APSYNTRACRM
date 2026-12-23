-- CI ONLY: disposable PostgreSQL 17 database; never execute in production.
-- The job creates anon/authenticated roles before this setup.
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.workspace_members(
 workspace_id uuid NOT NULL,user_id uuid NOT NULL,active boolean NOT NULL,
 PRIMARY KEY(workspace_id,user_id));
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT nullif(current_setting('test.actor',true),'')::uuid
$fn$;
CREATE FUNCTION public.current_workspace_id(p_user uuid)
 RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT nullif(current_setting('test.workspace',true),'')::uuid
$fn$;
CREATE FUNCTION public.has_module_access(p_module text,p_user uuid)
 RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT p_module='employee-eval' AND p_user IS NOT NULL
$fn$;
