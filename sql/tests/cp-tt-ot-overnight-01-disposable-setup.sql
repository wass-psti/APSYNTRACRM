-- Disposable PostgreSQL 17 fixture for CP-TT-OT-OVERNIGHT-01.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('test.actor',true),'')::uuid $$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE public.workspace_members(user_id uuid NOT NULL,workspace_id uuid NOT NULL,active boolean NOT NULL);
CREATE TABLE public.module_state_entries(workspace_id uuid,module_id text,state_key text,scope text,owner_key text,value jsonb);
CREATE TABLE public.timetracker_ot_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,owner_id uuid NOT NULL,ot_date date NOT NULL,
 start_time time,end_time time,duration_minutes integer NOT NULL,reason text NOT NULL,submitted_by uuid NOT NULL,
 submission_source text NOT NULL,ot_policy text NOT NULL DEFAULT 'legacy-range',attendance_record_id uuid,
 attendance_clock_in_at timestamptz,status text NOT NULL DEFAULT 'Submitted',decided_by uuid,decided_at timestamptz,
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CONSTRAINT tt_ot_policy_shape CHECK (ot_policy IN ('legacy-range','duration-v1','manual-duration-v1'))
);
CREATE TABLE public.timetracker_ot_audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,request_id uuid NOT NULL,
 actor_id uuid NOT NULL,event text NOT NULL,details jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE FUNCTION public.timetracker_ot_require_scope(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT $1 $$;
CREATE FUNCTION public.is_platform_admin(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.apsyntra_role_is_bootstrap() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION private.tt_role_in_workspace(p_user uuid,p_workspace uuid) RETURNS text
LANGUAGE sql STABLE AS $$
 SELECT CASE
  WHEN p_user=NULLIF(current_setting('test.hr',true),'')::uuid THEN 'HR'
  WHEN p_user=NULLIF(current_setting('test.admin',true),'')::uuid THEN 'System Admin'
  ELSE 'Employee' END
$$;
CREATE FUNCTION private.tt_auto_clockout_employee_eligible(uuid,uuid,uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION private.tt_duration_ot_matching_records(jsonb,uuid,date) RETURNS SETOF jsonb
LANGUAGE sql STABLE AS $$ SELECT NULL::jsonb WHERE false $$;
CREATE FUNCTION private.tt_auto_clockout_threshold(timestamptz) RETURNS timestamptz
LANGUAGE sql STABLE AS $$ SELECT $1+interval '9 hours' $$;
CREATE FUNCTION public.timetracker_ot_submit_duration(uuid,date,integer,text) RETURNS jsonb
LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text) RETURNS jsonb
LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) RETURNS jsonb
LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.timetracker_ot_snapshot(uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE AS $$
DECLARE r record; rows jsonb:='[]'::jsonb;
BEGIN
 -- Mirror the production response envelope and owner-scoped row projection.
 FOR r IN SELECT * FROM public.timetracker_ot_requests q
  WHERE q.workspace_id=$1 AND q.owner_id=auth.uid() ORDER BY q.id
 LOOP
  rows:=rows||jsonb_build_array(jsonb_build_object('id',r.id::text,'durationMinutes',r.duration_minutes,'otPolicy',r.ot_policy,'fixture',true));
 END LOOP;
 RETURN jsonb_build_object('rows',rows);
END
$$;
