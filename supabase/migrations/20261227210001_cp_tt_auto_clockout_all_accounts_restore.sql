-- CP-TT-AUTO-CLOCKOUT-ALL-ACCOUNTS-01
-- Restore the automatic clock-out at the end of the regular shift (or of approved OT)
-- for EVERY eligible TimeTracker account, as the attendance policy requires.
--
-- 20261227160000_cp_tt_auto_clockout_account_allowlist limited the server scheduler to
-- three e-mail addresses. Everyone else's session then stayed open until they pressed
-- Clock out, so a late press became the recorded clock-out and the day was credited
-- past the 9-hour shift (2026-12-27: 07:47 -> 08:52 PM, about 12 hours).
--
-- This migration:
--   1. removes the allowlist check from the scheduler worker (exact inverse of 20261227160000);
--   2. drops the allowlist trigger, its function and the allowlist predicate;
--   3. re-enrolls sessions that the allowlist cancelled and that are still open.
-- Eligibility (active member, TimeTracker role, not the shared OJT login) is unchanged.
-- Attendance records, OT requests and completed scheduler history are not modified.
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

-- 1. Worker: back to the shared eligibility check only.
DO $worker_restore$
DECLARE
  source text;
  allowlisted constant text:='IF NOT private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN';
  restored constant text:='IF NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN';
BEGIN
  source:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
  IF pg_catalog.strpos(source,allowlisted)>0 THEN
    EXECUTE pg_catalog.replace(source,allowlisted,restored);
  ELSIF pg_catalog.strpos(source,restored)=0 THEN
    RAISE EXCEPTION 'Automatic clock-out worker eligibility baseline differs; inspect before patching';
  END IF;
  IF pg_catalog.strpos(pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure),
       'tt_auto_clockout_account_allowed')>0 THEN
    RAISE EXCEPTION 'Automatic clock-out worker still references the account allowlist';
  END IF;
END;
$worker_restore$;

-- 2. Trigger, guard and predicate. Refuse if anything else still uses the predicate.
DROP TRIGGER IF EXISTS tt_auto_clockout_account_allowlist_guard
  ON private.tt_auto_clockout_sessions;
DROP FUNCTION IF EXISTS private.tt_auto_clockout_account_allowlist_guard();
DO $predicate$
DECLARE v_users text;
BEGIN
  IF to_regprocedure('private.tt_auto_clockout_account_allowed(uuid)') IS NULL THEN RETURN; END IF;
  SELECT pg_catalog.string_agg(p.oid::regprocedure::text,', ') INTO v_users
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname IN ('public','private')
    AND p.oid<>'private.tt_auto_clockout_account_allowed(uuid)'::regprocedure
    AND p.prokind='f'
    AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid),'tt_auto_clockout_account_allowed')>0;
  IF v_users IS NOT NULL THEN
    RAISE EXCEPTION 'The automatic clock-out allowlist is still used by: %',v_users;
  END IF;
  DROP FUNCTION private.tt_auto_clockout_account_allowed(uuid);
END;
$predicate$;

-- 3. Sessions the allowlist cancelled that are still open go back to monitoring, so the
--    worker closes them at their stored shift end (or approved OT end) as usual.
WITH open_records AS (
  SELECT e.workspace_id,(x.elem->>'id')::uuid AS record_id
  FROM public.module_state_entries e
  CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
    CASE WHEN pg_catalog.jsonb_typeof(e.value::jsonb->'records')='array'
      THEN e.value::jsonb->'records' ELSE '[]'::jsonb END) x(elem)
  WHERE e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1'
    AND e.scope='shared' AND e.owner_key='*'
    AND (x.elem->'clockOut' IS NULL OR x.elem->'clockOut'='null'::jsonb)
    AND COALESCE(x.elem->>'id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
)
UPDATE private.tt_auto_clockout_sessions s
SET status='MONITORING',pending_at=NULL,scheduled_clock_out_at=NULL,
    grace_started_at=NULL,grace_deadline_at=NULL,last_evaluated_at=NULL,
    completed_at=NULL,clock_out_reason=NULL,last_error=NULL,
    updated_at=pg_catalog.clock_timestamp()
FROM open_records o
WHERE s.status='CANCELLED'
  AND s.last_error='Account is not enabled for automatic clock-out'
  AND s.workspace_id=o.workspace_id AND s.record_id=o.record_id
  AND private.tt_auto_clockout_employee_eligible(s.workspace_id,s.board_id,s.employee_id);

DO $verify$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
             WHERE tgname='tt_auto_clockout_account_allowlist_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Allowlist trigger still present';
  END IF;
END;
$verify$;

NOTIFY pgrst,'reload schema';
COMMIT;
