-- CP-TT-ALLOWLISTED-FOREGROUND-GPS-CLOCKOUT
-- Only the three designated accounts use deferred automatic clock-out.
-- At the credited-hours/approved-OT cutoff, keep canonical attendance open and
-- mark the scheduler row PENDING_GPS. On the next signed TimeTracker entry,
-- the existing foreground workflow captures a fresh browser GPS fix and calls
-- timetracker_auto_clockout_complete(). Other accounts keep their existing flow.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $gate$
BEGIN
  IF to_regclass('private.tt_auto_clockout_sessions') IS NULL
     OR to_regclass('auth.users') IS NULL
     OR to_regclass('private.tt_auto_clockout_config') IS NULL
     OR to_regprocedure('private.tt_process_auto_clockouts()') IS NOT NULL
       IS NOT NULL THEN
    NULL;
  END IF;
  IF to_regprocedure('private.tt_process_auto_clockouts()')' IS NULL
     OR to_regprocedure('private.tt_auto_clockout_employee_eligible(uuid,uuid,uuid)') IS NULL
     OR to_regprocedure('public.timetracker_auto_clockout_snapshot(uuid)') IS NULL
     OR to_regprocedure('public.timetracker_auto_clockout_complete(uuid,uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Foreground automatic clock-out prerequisites are missing';
  END IF;
END;
$gate$;

CREATE OR REPLACE FUNCTION private.tt_auto_clockout_account_allowed(p_employee uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path=''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id=p_employee
      AND lower(u.email) IN (
        'lmsenagan@watchdogautomation.com.ph',
        'asenagan@watchdogautomation.com.ph',
        'mvasquez@watchdogautomation.com.ph'
      )
  );
$function$;
REVOKE ALL ON FUNCTION private.tt_auto_clockout_account_allowed(uuid)
  FROM PUBLIC,anon,authenticated,service_role;

-- Reapply the account predicate at the worker boundary. This also restores the
-- three-account policy if the later historical all-account rollback is replayed.
DO $worker$
DECLARE
  source text;
  old_eligibility constant text:='IF NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN';
  allowlisted_eligibility constant text:='IF NOT private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN';
  old_ot constant text:=$old$          v_status:='COMPLETED';
          v_reason:='approved_overtime_ended';
          v_clock_out_at:=v_cutoff;$old$;
  new_ot constant text:=$new$          v_status:='PENDING_GPS';
          v_reason:='approved_overtime_ended';
          v_clock_out_at:=v_cutoff;$new$;
  old_nine constant text:=$old$          v_status:='COMPLETED';
          v_reason:='nine_hour_threshold_grace_expired';
          v_clock_out_at:=v_threshold;$old$;
  new_nine constant text:=$new$          v_status:='PENDING_GPS';
          v_reason:='nine_hour_threshold_grace_expired';
          v_clock_out_at:=v_threshold;$new$;
  old_completion constant text:='IF v_clock_out_at IS NOT NULL THEN';
  new_completion constant text:='IF v_clock_out_at IS NOT NULL AND v_status<>''PENDING_GPS'' THEN';
  old_status_update constant text:='SET status=v_status,pending_at=NULL,scheduled_clock_out_at=NULL,';
  new_status_update constant text:=$replacement$SET status=v_status,
            pending_at=CASE WHEN v_status='PENDING_GPS' THEN COALESCE(pending_at,v_now) ELSE NULL END,
            scheduled_clock_out_at=CASE WHEN v_status='PENDING_GPS' THEN v_clock_out_at ELSE NULL END,
            clock_out_reason=CASE WHEN v_status='PENDING_GPS' THEN v_reason ELSE NULL END,$replacement$;
BEGIN
  source:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);

  IF pg_catalog.strpos(source,allowlisted_eligibility)=0 THEN
    IF pg_catalog.strpos(source,old_eligibility)=0 THEN
      RAISE EXCEPTION 'Automatic clock-out account eligibility baseline differs';
    END IF;
    source:=pg_catalog.replace(source,old_eligibility,allowlisted_eligibility);
  END IF;

  IF pg_catalog.strpos(source,new_ot)=0 THEN
    IF pg_catalog.strpos(source,old_ot)=0 THEN
      RAISE EXCEPTION 'Approved-OT deferred transition baseline differs';
    END IF;
    source:=pg_catalog.replace(source,old_ot,new_ot);
  END IF;
  IF pg_catalog.strpos(source,new_nine)=0 THEN
    IF pg_catalog.strpos(source,old_nine)=0 THEN
      RAISE EXCEPTION 'Nine-hour deferred transition baseline differs';
    END IF;
    source:=pg_catalog.replace(source,old_nine,new_nine);
  END IF;
  IF pg_catalog.strpos(source,new_completion)=0 THEN
    IF pg_catalog.strpos(source,old_completion)=0 THEN
      RAISE EXCEPTION 'Automatic clock-out completion branch baseline differs';
    END IF;
    source:=pg_catalog.replace(source,old_completion,new_completion);
  END IF;
  IF pg_catalog.strpos(source,'pending_at=CASE WHEN v_status=''PENDING_GPS''')=0 THEN
    IF pg_catalog.strpos(source,old_status_update)=0 THEN
      RAISE EXCEPTION 'Automatic clock-out pending metadata update baseline differs';
    END IF;
    source:=pg_catalog.replace(source,old_status_update,new_status_update);
  END IF;

  IF pg_catalog.strpos(source,allowlisted_eligibility)=0
     OR pg_catalog.strpos(source,new_ot)=0
     OR pg_catalog.strpos(source,new_nine)=0
     OR pg_catalog.strpos(source,new_completion)=0
     OR pg_catalog.strpos(source,'scheduled_clock_out_at=CASE WHEN v_status=''PENDING_GPS''')=0
     OR pg_catalog.strpos(source,'clock_out_reason=CASE WHEN v_status=''PENDING_GPS''')=0 THEN
    RAISE EXCEPTION 'Deferred allowlisted worker did not satisfy its complete source contract';
  END IF;
  EXECUTE source;
END;
$worker$;

CREATE OR REPLACE FUNCTION private.tt_auto_clockout_account_allowlist_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=''
AS $function$
BEGIN
  IF NEW.status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
     AND NOT private.tt_auto_clockout_account_allowed(NEW.employee_id) THEN
    NEW.status:='CANCELLED';
    NEW.pending_at:=NULL;
    NEW.scheduled_clock_out_at:=NULL;
    NEW.last_error:='Account is not enabled for automatic clock-out';
    NEW.updated_at:=clock_timestamp();
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.tt_auto_clockout_account_allowlist_guard()
  FROM PUBLIC,anon,authenticated,service_role;

DROP TRIGGER IF EXISTS tt_auto_clockout_account_allowlist_guard
  ON private.tt_auto_clockout_sessions;
CREATE TRIGGER tt_auto_clockout_account_allowlist_guard
  BEFORE INSERT OR UPDATE ON private.tt_auto_clockout_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.tt_auto_clockout_account_allowlist_guard();

-- Re-enroll designated open sessions previously cancelled by the allowlist,
-- then cancel every non-designated active scheduler row. Canonical attendance
-- and completed history are not modified.
WITH open_records AS (
  SELECT e.workspace_id,(x.elem->>'id')::uuid AS record_id
  FROM public.module_state_entries e
  CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
    CASE WHEN pg_catalog.jsonb_typeof(e.value::jsonb->'records')='array'
      THEN e.value::jsonb->'records' ELSE '[]'::jsonb END) x(elem)
  WHERE e.module_id='time-tracker'
    AND e.state_key='timetracker.attendance.v1'
    AND e.scope='shared' AND e.owner_key='*'
    AND (x.elem->'clockOut' IS NULL OR x.elem->'clockOut'='null'::jsonb)
    AND COALESCE(x.elem->>'id','') ~*
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
)
UPDATE private.tt_auto_clockout_sessions s
SET status='MONITORING',pending_at=NULL,scheduled_clock_out_at=NULL,
    grace_started_at=NULL,grace_deadline_at=NULL,overtime_cutoff_at=NULL,
    last_evaluated_at=NULL,completed_at=NULL,clock_out_reason=NULL,
    last_error=NULL,updated_at=clock_timestamp()
FROM open_records o
WHERE s.status='CANCELLED'
  AND s.last_error='Account is not enabled for automatic clock-out'
  AND s.workspace_id=o.workspace_id AND s.record_id=o.record_id
  AND private.tt_auto_clockout_account_allowed(s.employee_id)
  AND private.tt_auto_clockout_employee_eligible(s.workspace_id,s.board_id,s.employee_id);

UPDATE private.tt_auto_clockout_sessions
SET status='CANCELLED',pending_at=NULL,scheduled_clock_out_at=NULL,
    last_error='Account is not enabled for automatic clock-out',
    updated_at=clock_timestamp()
WHERE status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
  AND NOT private.tt_auto_clockout_account_allowed(employee_id);

DO $verify$
DECLARE
  source text;
BEGIN
  source:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
  IF pg_catalog.strpos(source,'tt_auto_clockout_account_allowed(v_session.employee_id)')=0
     OR pg_catalog.strpos(source,'v_status:=''PENDING_GPS''')=0
     OR pg_catalog.strpos(source,'scheduled_clock_out_at=CASE WHEN v_status=''PENDING_GPS''')=0
     OR pg_catalog.strpos(source,'IF v_clock_out_at IS NOT NULL AND v_status<>''PENDING_GPS'' THEN')=0 THEN
    RAISE EXCEPTION 'Production automatic clock-out worker failed final verification';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.tt_auto_clockout_sessions s
    WHERE s.status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
      AND NOT private.tt_auto_clockout_account_allowed(s.employee_id)
  ) THEN
    RAISE EXCEPTION 'Non-designated automatic clock-out sessions remain active';
  END IF;
END;
$verify$;

NOTIFY pgrst,'reload schema';
COMMIT;
