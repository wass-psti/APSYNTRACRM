\set ON_ERROR_STOP on
-- Disposable prerequisites only. Never execute this fixture in production.
DO $fixture$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $fixture$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,email text,status text,platform_role text);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
INSERT INTO public.workspaces VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
INSERT INTO public.profiles VALUES
 ('11111111-1111-4111-8111-111111111111','Fixture one','one@example.invalid','active','member'),
 ('22222222-2222-4222-8222-222222222222','Fixture two','two@example.invalid','active','member');
INSERT INTO public.workspace_members SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,true FROM public.profiles;
\i supabase/migrations/20261005023007_tool_traceability_schema_and_memberships.sql
\i supabase/migrations/20261005023113_tool_traceability_helpers_and_core_rpcs.sql
INSERT INTO public.tool_traceability_memberships(workspace_id,user_id,role) SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,'USER' FROM public.profiles;
INSERT INTO public.tool_traceability_tools(id,workspace_id,name,creator_user_id) VALUES
 ('fixture-race','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Race tool','11111111-1111-4111-8111-111111111111'),
 ('fixture-counter','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Counter tool','11111111-1111-4111-8111-111111111111'),
 ('fixture-quantity','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Quantity tool','11111111-1111-4111-8111-111111111111');
