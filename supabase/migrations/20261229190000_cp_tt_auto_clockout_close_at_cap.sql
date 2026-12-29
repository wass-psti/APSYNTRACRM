-- CP-TT-AUTO-CLOCKOUT-CLOSE-AT-CAP-01
-- Policy: when a session reaches its credited-hours cap (or the end of its
-- approved OT), TimeTracker clocks the employee out automatically at that
-- time. The employee must still press Clock Out once for GPS traceability
-- (CP-TT-CLOCKOUT-CONFIRM-01); until then the next clock-in is refused by
-- timetracker_attendance_commit_v2. The recorded clock-out and the credited
-- hours never change when they do.
--
-- 20261228011800 (foreground GPS) changed the worker to leave the attendance
-- open in PENDING_GPS and wait for the TimeTracker page to be opened with a
-- fresh GPS fix. It was meant for three accounts only; once
-- 20261227210001 removed that account list, every employee was deferred, and
-- only the three accounts' browsers ever completed the deferral. Everyone else
-- stayed "Active" past the cap until they clocked out by hand.
--
-- This restores the server-side closure at the cap for every eligible
-- employee, whichever order the two earlier migrations ran in. Sessions
-- already PENDING_GPS are closed by the next worker runs (every 30 s) at the
-- cap they were scheduled for, not at the time the worker reaches them.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $gate$
BEGIN
  IF to_regclass('private.tt_auto_clockout_sessions') IS NULL
     OR to_regprocedure('private.tt_process_auto_clockouts()') IS NULL
     OR to_regprocedure('private.tt_auto_clockout_employee_eligible(uuid,uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'Automatic clock-out prerequisites are missing';
  END IF;
END;
$gate$;

DO $worker$
DECLARE
  source text;
  patched text;
  plain_eligibility constant text:='IF NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN';
  allowlisted_eligibility constant text:='IF NOT private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN';
BEGIN
  source:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
  patched:=source;

  -- Every eligible employee, not three accounts.
  patched:=pg_catalog.replace(patched,allowlisted_eligibility,plain_eligibility);

  -- Close at the cutoff instead of deferring to a foreground GPS fix.
  patched:=pg_catalog.regexp_replace(patched,
    'v_status:=''PENDING_GPS'';(\s+)v_reason:=''approved_overtime_ended'';',
    'v_status:=''COMPLETED'';\1v_reason:=''approved_overtime_ended'';');
  patched:=pg_catalog.regexp_replace(patched,
    'v_status:=''PENDING_GPS'';(\s+)v_reason:=''nine_hour_threshold_grace_expired'';',
    'v_status:=''COMPLETED'';\1v_reason:=''nine_hour_threshold_grace_expired'';');
  patched:=pg_catalog.replace(patched,
    'IF v_clock_out_at IS NOT NULL AND v_status<>''PENDING_GPS'' THEN',
    'IF v_clock_out_at IS NOT NULL THEN -- CP-TT-AUTO-CLOCKOUT-CLOSE-AT-CAP-01');

  IF pg_catalog.strpos(patched,'v_status:=''PENDING_GPS''')>0
     OR pg_catalog.strpos(patched,'tt_auto_clockout_account_allowed')>0
     OR pg_catalog.strpos(patched,plain_eligibility)=0
     OR patched !~ 'v_status:=''COMPLETED'';\s+v_reason:=''approved_overtime_ended'';\s+v_clock_out_at:=v_cutoff;'
     OR patched !~ 'v_status:=''COMPLETED'';\s+v_reason:=''nine_hour_threshold_grace_expired'';\s+v_clock_out_at:=v_threshold;'
     OR pg_catalog.strpos(patched,'IF v_clock_out_at IS NOT NULL THEN')=0
     OR pg_catalog.strpos(patched,'''source'',''server-auto-clockout''')=0 THEN
    RAISE EXCEPTION 'Automatic clock-out worker did not match the expected source; no changes applied';
  END IF;

  IF patched<>source THEN
    EXECUTE patched;
  END IF;
END;
$worker$;

-- The account list's guard (present only when 20261228011800 ran last).
DROP TRIGGER IF EXISTS tt_auto_clockout_account_allowlist_guard
  ON private.tt_auto_clockout_sessions;
DROP FUNCTION IF EXISTS private.tt_auto_clockout_account_allowlist_guard();
DO $allowlist$
BEGIN
  IF to_regprocedure('private.tt_auto_clockout_account_allowed(uuid)') IS NULL THEN RETURN; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('public','private')
      AND p.prokind='f'
      AND p.oid<>'private.tt_auto_clockout_account_allowed(uuid)'::regprocedure
      AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid),'tt_auto_clockout_account_allowed')>0
  ) THEN
    RAISE EXCEPTION 'Another function still uses the automatic clock-out account list';
  END IF;
  DROP FUNCTION private.tt_auto_clockout_account_allowed(uuid);
END;
$allowlist$;

COMMIT;
