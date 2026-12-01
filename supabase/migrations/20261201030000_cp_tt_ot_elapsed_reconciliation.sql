-- CP-TT-OT-RECONCILE-01: elapsed-time foundation and active-session scheduling.
-- Forward only. No historical attendance rows, cron configuration or roles are rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

SELECT pg_catalog.pg_advisory_xact_lock(
 pg_catalog.hashtextextended('tt-auto-clockout-control',0));
SELECT pg_catalog.pg_advisory_xact_lock(
 pg_catalog.hashtextextended('tt-auto-clockout-worker',0));

-- Keep the existing bounded duration contract and signed admin overrides.
-- The legacy name remains for callers; lunch is included in elapsed time.
CREATE OR REPLACE FUNCTION private.tt_attendance_credited_ms(
 p_in timestamptz,p_out timestamptz)
RETURNS bigint LANGUAGE plpgsql IMMUTABLE SET search_path=''
AS $f$
BEGIN
 IF p_in IS NULL OR p_out IS NULL OR p_out<=p_in THEN RETURN 0; END IF;
 IF NOT pg_catalog.isfinite(p_in) OR NOT pg_catalog.isfinite(p_out)
  OR p_out>p_in+INTERVAL '370 days' THEN
  RAISE EXCEPTION 'Attendance duration exceeds supported policy window'
   USING ERRCODE='22023';
 END IF;
 RETURN pg_catalog.floor(EXTRACT(epoch FROM p_out-p_in)*1000)::bigint;
END;
$f$;

CREATE OR REPLACE FUNCTION private.tt_auto_clockout_threshold(p_clock_in timestamptz)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SET search_path=''
AS $f$
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in) THEN
  RAISE EXCEPTION 'Finite Clock-In timestamp required' USING ERRCODE='22023';
 END IF;
 RETURN p_clock_in+INTERVAL '9 hours';
END;
$f$;

CREATE OR REPLACE FUNCTION private.tt_duration_ot_cutoff(
 p_clock_in timestamptz,p_threshold timestamptz,p_minutes integer)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $f$
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in)
  OR p_threshold IS DISTINCT FROM private.tt_auto_clockout_threshold(p_clock_in)
  OR p_minutes IS NULL OR (p_minutes<>0 AND p_minutes NOT BETWEEN 30 AND 360) THEN
  RAISE EXCEPTION 'Invalid duration cutoff inputs' USING ERRCODE='22023';
 END IF;
 RETURN p_threshold+p_minutes*INTERVAL '1 minute';
END;
$f$;

-- Existing open sessions may still have their old lunch-adjusted threshold.
-- Refresh it under the existing worker's employee lock and canonical row lock.
-- Accept valid late approvals for still-open attendance without changing the
-- eligibility, immutable association, audit, or activation epoch rules.
DO $patch$
DECLARE d text; target text; old text; replacement text;
BEGIN
 FOR target,old,replacement IN VALUES
 ('private.tt_process_auto_clockouts()',
  $old$s.threshold_at<=v_now OR a.clock_in_at IS DISTINCT FROM s.clock_in_at$old$,
  $new$s.threshold_at<=v_now OR a.clock_in_at IS DISTINCT FROM s.clock_in_at
     OR (a.clock_in_at IS NOT NULL AND pg_catalog.isfinite(a.clock_in_at)
         AND s.threshold_at IS DISTINCT FROM private.tt_auto_clockout_threshold(a.clock_in_at))$new$),
 ('private.tt_process_auto_clockouts()',
  $old$AND r.decided_at<s.threshold_at AND r.submitted_at<=r.decided_at$old$,
  $new$AND r.decided_at IS NOT NULL AND r.submitted_at<=r.decided_at$new$),
 ('private.tt_process_auto_clockouts()',
  $old$v_threshold:=private.tt_auto_clockout_threshold(v_clock_in);
      v_grace_deadline$old$,
  $new$v_threshold:=private.tt_auto_clockout_threshold(v_clock_in);
      UPDATE private.tt_auto_clockout_sessions
      SET threshold_at=v_threshold
      WHERE board_id=v_session.board_id AND record_id=v_session.record_id
        AND threshold_at IS DISTINCT FROM v_threshold;

      v_grace_deadline$new$),
 ('private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)',
  $old$AND r.decided_at<p_threshold AND r.submitted_at<=r.decided_at$old$,
  $new$AND r.decided_at IS NOT NULL AND r.submitted_at<=r.decided_at$new$)
 LOOP
  d:=pg_catalog.pg_get_functiondef(target::regprocedure);
  -- The candidate expression occurs in both the predicate and priority.
  IF (old LIKE 's.threshold_at<=v_now%' AND pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>3)
     OR (old NOT LIKE 's.threshold_at<=v_now%' AND pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2) THEN
   RAISE EXCEPTION 'Elapsed OT baseline drift: % / %',target,old USING ERRCODE='55000';
  END IF;
  EXECUTE pg_catalog.replace(d,old,replacement);
 END LOOP;
END;
$patch$;

-- This foundation intentionally does not relax completed-record approval
-- checks or rewrite completed attendance. That requires the separately
-- reviewed, audited reconciliation path and conflict checks.
REVOKE ALL ON FUNCTION private.tt_attendance_credited_ms(timestamptz,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_auto_clockout_threshold(timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_duration_ot_cutoff(timestamptz,timestamptz,integer)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;

NOTIFY pgrst,'reload schema';
COMMIT;
