-- CP-FT-SHIFT-ATTENDANCE-47 disposable acceptance (PostgreSQL 16, NOT production).
-- psql -v ON_ERROR_STOP=1 -f this-file, then -f supabase/migrations/20261217120000_cp_ft_shift_attendance.sql, then the -acceptance file.
DO $r$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END $r$;
GRANT USAGE ON SCHEMA public TO authenticated;
CREATE SCHEMA private; CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY, display_name text, email text, avatar_path text, status text DEFAULT 'active');
CREATE TABLE public.workspace_members(workspace_id uuid, user_id uuid, active boolean DEFAULT true);
CREATE TABLE public.fueltrans_memberships(workspace_id uuid, user_id uuid, role text, enabled boolean DEFAULT true, status text DEFAULT 'active', display_name text);
CREATE TABLE public.module_state_entries(workspace_id uuid, module_id text, state_key text, scope text, owner_key text, value text);
CREATE TABLE public.timetracker_ot_requests(workspace_id uuid, owner_id uuid, status text, ot_date date, duration_minutes integer);
CREATE FUNCTION private.fueltrans_current_role(ws uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT role FROM public.fueltrans_memberships WHERE workspace_id=ws AND user_id=auth.uid() AND enabled $$;
-- Stand-ins with the production rules' shape (Standard: 6/7/8 AM floors, 9 paid hours + 1h lunch).
CREATE FUNCTION private.tt_shift_credit_start(ws uuid,u uuid,ci timestamptz) RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN (ci AT TIME ZONE 'Asia/Manila')::time<='06:00' THEN date_trunc('day',ci AT TIME ZONE 'Asia/Manila')+interval '6 hour'
  WHEN (ci AT TIME ZONE 'Asia/Manila')::time<='07:00' THEN date_trunc('day',ci AT TIME ZONE 'Asia/Manila')+interval '7 hour'
  WHEN (ci AT TIME ZONE 'Asia/Manila')::time<='08:00' THEN date_trunc('day',ci AT TIME ZONE 'Asia/Manila')+interval '8 hour'
  ELSE ci AT TIME ZONE 'Asia/Manila' END AT TIME ZONE 'Asia/Manila' $$;
CREATE FUNCTION private.tt_auto_clockout_threshold(ci timestamptz) RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT ci+interval '10 hour' $$;
CREATE FUNCTION private.tt_late_aware_threshold(ws uuid,u uuid,ci timestamptz,nine timestamptz) RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT private.tt_shift_credit_start(ws,u,ci)+interval '10 hour' $$;
CREATE FUNCTION private.tt_ot_paid_minutes(m integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN m>=240 THEN m-30 ELSE m END $$;
