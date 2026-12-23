-- Run against an empty disposable PostgreSQL database only.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA private;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
CREATE FUNCTION public.current_workspace_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('test.workspace',true),'')::uuid $$;
-- Simulate results of the existing authoritative module functions. Actual
-- production role parity is a separate gate before migration registration.
CREATE FUNCTION public.has_module_access(text,uuid) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('test.module_access',true),'')::boolean $$;
CREATE FUNCTION public.module_role_for(text,uuid) RETURNS text LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('test.module_role',true),'') $$;

INSERT INTO public.profiles VALUES ('11111111-1111-4111-8111-111111111111','active');
INSERT INTO public.workspace_members VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',true),
 ('99999999-9999-4999-8999-999999999999','11111111-1111-4111-8111-111111111111',true);
