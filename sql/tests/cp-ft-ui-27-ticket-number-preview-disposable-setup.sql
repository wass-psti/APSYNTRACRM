-- CP-FT-UI-27 disposable setup (PostgreSQL 16, NOT production) for the ticket-number preview.
-- psql -v ON_ERROR_STOP=1 -f this-file, then 20261123081039_cp_fueltrans_m7_ticket_number_allocator.sql,
-- then 20261224123000_cp_ft_next_ticket_number_preview.sql, then the -acceptance file.
DO $r$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $r$;
CREATE SCHEMA private; CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE TABLE public.fueltrans_memberships(workspace_id uuid, user_id uuid, role text, client_code text, enabled boolean DEFAULT true, status text DEFAULT 'active');
CREATE TABLE public.fueltrans_tickets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid, client_code text, ticket_number text,
 created_at timestamptz, updated_at timestamptz, payload jsonb);
CREATE FUNCTION private.fueltrans_current_role(ws uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT role FROM public.fueltrans_memberships WHERE workspace_id=ws AND user_id=auth.uid() AND enabled $$;
CREATE FUNCTION private.fueltrans_current_client(ws uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT upper(coalesce(client_code,role)) FROM public.fueltrans_memberships WHERE workspace_id=ws AND user_id=auth.uid() AND enabled AND role IN ('unioil','aramco','rephil','petron') $$;
INSERT INTO public.fueltrans_memberships(workspace_id,user_id,role) VALUES
 ('11111111-1111-4111-8111-111111111111','a0000000-0000-4000-8000-000000000001','global_l1_support'),
 ('11111111-1111-4111-8111-111111111111','a0000000-0000-4000-8000-000000000005','unioil');
