-- Disposable CRM contract fixture only, not a live account or session.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean,PRIMARY KEY(workspace_id,user_id));
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $$;
CREATE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('fixture.session',true)='active' $$;
CREATE FUNCTION public.current_workspace_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.workspace',true),'')::uuid $$;

CREATE FUNCTION public.apsyntra_role_require_scope(w uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF auth.uid() IS DISTINCT FROM '30000000-0000-4000-8000-000000000005'::uuid OR w IS DISTINCT FROM public.current_workspace_id(auth.uid()) THEN
  RAISE EXCEPTION 'CRM administrator scope denied' USING ERRCODE='42501';
 END IF;
END $$;
