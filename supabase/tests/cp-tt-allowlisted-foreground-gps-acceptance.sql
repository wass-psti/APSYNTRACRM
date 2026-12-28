-- Disposable PostgreSQL 17 fixture for CP-TT-ALLOWLISTED-FOREGROUND-GPS-CLOCKOUT.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END;
$roles$;

CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL);
CREATE TABLE private.tt_auto_clockout_config(config_key text PRIMARY KEY,activated_at timestamptz);
INSERT INTO private.tt_auto_clockout_config VALUES('default',clock_timestamp());

CREATE TABLE private.tt_auto_clockout_sessions(
 workspace_id uuid NOT NULL,
 board_id uuid NOT NULL,
 record_id uuid NOT NULL,
 employee_id uuid NOT NULL,
 clock_in_at timestamptz NOT NULL,
 threshold_at timestamptz NOT NULL,
 grace_started_at timestamptz,
 grace_deadline_at timestamptz,
 overtime_cutoff_at timestamptz,
 status text NOT NULL,
 last_evaluated_at timestamptz,
 completed_at timestamptz,
 clock_out_reason text,
 last_error text,
 created_at timestamptz DEFAULT clock_timestamp(),
 updated_at timestamptz DEFAULT clock_timestamp(),
 pending_at timestamptz,
 scheduled_clock_out_at timestamptz,
 enrollment_epoch uuid,
 enrollment_clock_in_at timestamptz,
 PRIMARY KEY(board_id,record_id)
);

CREATE TABLE public.module_state_entries(
 workspace_id uuid NOT NULL,
 module_id text NOT NULL,
 state_key text NOT NULL,
 scope text NOT NULL,
 owner_key text NOT NULL,
 value text NOT NULL
);

INSERT INTO auth.users(id,email) VALUES
 ('00000000-0000-4000-8000-000000000001','lmsenagan@watchdogautomation.com.ph'),
 ('00000000-0000-4000-8000-000000000002','asenagan@watchdogautomation.com.ph'),
 ('00000000-0000-4000-8000-000000000003','mvasquez@watchdogautomation.com.ph'),
 ('00000000-0000-4000-8000-000000000004','other.employee@example.com');

CREATE FUNCTION private.tt_auto_clockout_employee_eligible(p_workspace uuid,p_board uuid,p_employee uuid)
RETURNS boolean LANGUAGE sql STABLE AS $function$
 SELECT EXISTS(SELECT 1 FROM auth.users WHERE id=p_employee);
$function$;

CREATE FUNCTION public.timetracker_auto_clockout_snapshot(p_board_id uuid)
RETURNS jsonb LANGUAGE sql AS $function$ SELECT '{}'::jsonb $function$;

CREATE FUNCTION public.timetracker_auto_clockout_complete(p_board_id uuid,p_record_id uuid,p_geo jsonb)
RETURNS jsonb LANGUAGE sql AS $function$ SELECT '{}'::jsonb $function$;

-- This worker stub deliberately reproduces the exact pre-patch source anchors.
-- It is not executed; the migration rewrites and validates its definition.
CREATE FUNCTION private.tt_process_auto_clockouts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_session record;
  v_status text;
  v_reason text;
  v_clock_out_at timestamptz;
  v_cutoff timestamptz:=clock_timestamp();
  v_threshold timestamptz:=clock_timestamp();
  v_now timestamptz:=clock_timestamp();
  v_has_ot boolean:=true;
BEGIN
  IF NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN
    RETURN jsonb_build_object('cancelled',true);
  END IF;
  IF v_has_ot THEN
    IF v_now>=v_cutoff THEN
          v_status:='COMPLETED';
          v_reason:='approved_overtime_ended';
          v_clock_out_at:=v_cutoff;
    END IF;
  ELSE
    IF v_now>=v_threshold THEN
          v_status:='COMPLETED';
          v_reason:='nine_hour_threshold_grace_expired';
          v_clock_out_at:=v_threshold;
    END IF;
  END IF;
  IF v_clock_out_at IS NOT NULL THEN
    RETURN jsonb_build_object('closed',true);
  END IF;
  UPDATE private.tt_auto_clockout_sessions
  SET status=v_status,pending_at=NULL,scheduled_clock_out_at=NULL,
      grace_started_at=v_threshold,grace_deadline_at=v_threshold,
      overtime_cutoff_at=CASE WHEN v_has_ot THEN v_cutoff ELSE NULL END;
  RETURN jsonb_build_object('processed',true);
END;
$function$;

INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value)
VALUES(
 '10000000-0000-4000-8000-000000000001','time-tracker','timetracker.attendance.v1','shared','*',
 '{"records":[{"id":"20000000-0000-4000-8000-000000000001","ownerId":"cloud:00000000-0000-4000-8000-000000000001","clockIn":{"timestamp":"2026-12-28T00:00:00Z"},"clockOut":null}]}'
);

INSERT INTO private.tt_auto_clockout_sessions(
 workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at,status,last_error
) VALUES
 ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','2026-12-28T00:00:00Z','2026-12-28T09:00:00Z','CANCELLED','Account is not enabled for automatic clock-out'),
 ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','2026-12-28T00:00:00Z','2026-12-28T09:00:00Z','MONITORING',NULL),
 ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000003','2026-12-28T00:00:00Z','2026-12-28T09:00:00Z','OVERTIME',NULL),
 ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','20000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000004','2026-12-28T00:00:00Z','2026-12-28T09:00:00Z','MONITORING',NULL),
 ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','20000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000004','2026-12-27T00:00:00Z','2026-12-27T09:00:00Z','COMPLETED',NULL);
