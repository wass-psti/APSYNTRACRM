-- CP-TT-LATE-POLICY-02 — automatic clock-out uses the session's stored threshold
--
-- Problem (production, 2026-12-07):
--   CP-TT-LATE-POLICY-01 made the scheduler recompute the late-aware threshold
--   on every run, while candidates are still selected by the STORED
--   tt_auto_clockout_sessions.threshold_at. Sessions enrolled before the late
--   policy was applied kept a 9-hour threshold (e.g. 08:06 -> 18:06), so:
--     1. they were not picked up at 6:00 PM, only at their 9-hour time, and
--     2. on completion the scheduler wrote grace_deadline_at = 18:00 while
--        threshold_at stayed 18:06, violating tt_auto_clockout_sessions_check1.
--        The clock-out rolled back, the session went to ERROR and was retried
--        every 30 seconds without ever clocking the employee out.
--   The same failure happens whenever the recomputed rule is earlier than the
--   stored one (late rule or department changed during an open shift).
--
-- Fix:
--   * The scheduler reads the session's stored threshold (the rule is fixed
--     when the session starts, as documented). It computes the late-aware
--     threshold only when the canonical clock-in changed, and the BEFORE
--     trigger stores that same value.
--   * One-time repair: open sessions whose stored threshold differs from the
--     late rule get the late-aware threshold; sessions stuck in ERROR on
--     check1 return to MONITORING. The scheduler then clocks them out with the
--     correct time (e.g. 6:00 PM) on its next runs.
--
-- Idempotent. Stops if the scheduler baseline differs from CP-TT-LATE-POLICY-01.

BEGIN;

-- Stored threshold for the session when it matches this clock-in; otherwise
-- the late-aware threshold for the new clock-in (what the trigger will store).
CREATE OR REPLACE FUNCTION private.tt_auto_clockout_session_threshold(
 p_board uuid,p_record uuid,p_workspace uuid,p_employee uuid,p_clock_in timestamptz)
RETURNS timestamptz
LANGUAGE plpgsql
VOLATILE
SET search_path=''
AS $f$
DECLARE v_threshold timestamptz;
BEGIN
 SELECT s.threshold_at INTO v_threshold
 FROM private.tt_auto_clockout_sessions s
 WHERE s.board_id=p_board AND s.record_id=p_record
   AND s.clock_in_at=p_clock_in;
 IF v_threshold IS NOT NULL THEN RETURN v_threshold; END IF;
 RETURN private.tt_late_aware_threshold(p_workspace,p_employee,p_clock_in,
  private.tt_auto_clockout_threshold(p_clock_in));
END;
$f$;
REVOKE ALL ON FUNCTION
 private.tt_auto_clockout_session_threshold(uuid,uuid,uuid,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

DO $late_patch_02$
DECLARE d text;
 target constant text:='private.tt_process_auto_clockouts()';
 old constant text:='private.tt_late_aware_threshold(v_session.workspace_id,v_session.employee_id,v_clock_in,private.tt_auto_clockout_threshold(v_clock_in))';
 replacement constant text:='private.tt_auto_clockout_session_threshold(v_session.board_id,v_session.record_id,v_session.workspace_id,v_session.employee_id,v_clock_in)';
BEGIN
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 IF pg_catalog.strpos(d,'tt_auto_clockout_session_threshold')>0 THEN RETURN; END IF;
 -- Exactly two occurrences: the clock-in correction and the evaluation.
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>3 THEN
  RAISE EXCEPTION 'Auto clock-out scheduler baseline differs (CP-TT-LATE-POLICY-01 expected): %',target
   USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$late_patch_02$;
REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;

-- One-time repair of open sessions (the trigger re-applies the same rule).
UPDATE private.tt_auto_clockout_sessions s
SET threshold_at=private.tt_late_aware_threshold(s.workspace_id,s.employee_id,s.clock_in_at,
      private.tt_auto_clockout_threshold(s.clock_in_at)),
    status=CASE WHEN s.status='ERROR' THEN 'MONITORING' ELSE s.status END,
    grace_started_at=NULL,grace_deadline_at=NULL,
    last_evaluated_at=NULL,last_error=NULL,updated_at=pg_catalog.clock_timestamp()
WHERE s.status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
  AND s.threshold_at IS DISTINCT FROM private.tt_late_aware_threshold(s.workspace_id,s.employee_id,s.clock_in_at,
      private.tt_auto_clockout_threshold(s.clock_in_at))
  AND (s.overtime_cutoff_at IS NULL OR s.overtime_cutoff_at>private.tt_late_aware_threshold(
      s.workspace_id,s.employee_id,s.clock_in_at,private.tt_auto_clockout_threshold(s.clock_in_at)));

-- Sessions already on the right threshold but stuck on the old check1 error.
UPDATE private.tt_auto_clockout_sessions s
SET status='MONITORING',grace_started_at=NULL,grace_deadline_at=NULL,
    last_evaluated_at=NULL,last_error=NULL,updated_at=pg_catalog.clock_timestamp()
WHERE s.status='ERROR' AND s.last_error LIKE '%tt_auto_clockout_sessions_check1%';

COMMIT;
