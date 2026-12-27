-- CP-TT-AUTO-CLOCKOUT-ALL-ACCOUNTS-01
-- After 20261227210000: automatic clock-out applies to every eligible account again.
-- Runs after the allowlist migration and its acceptance, in disposable PostgreSQL 17.
\set ON_ERROR_STOP on
BEGIN;
DO $accept$
DECLARE
 v_worker text;
BEGIN
 IF to_regprocedure('private.tt_auto_clockout_account_allowed(uuid)') IS NOT NULL
    OR to_regprocedure('private.tt_auto_clockout_account_allowlist_guard()') IS NOT NULL THEN
  RAISE EXCEPTION 'The account allowlist functions must be gone';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='tt_auto_clockout_account_allowlist_guard' AND NOT tgisinternal) THEN
  RAISE EXCEPTION 'The account allowlist trigger must be gone';
 END IF;
 SELECT pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure) INTO v_worker;
 IF strpos(v_worker,'tt_auto_clockout_account_allowed')>0
    OR strpos(v_worker,'IF NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN')=0 THEN
  RAISE EXCEPTION 'Scheduler worker must use the shared eligibility check only';
 END IF;

 -- A new enrollment for an account that was NOT on the list stays active.
 INSERT INTO private.tt_auto_clockout_sessions(
  workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at,status
 ) VALUES(
  '10000000-0000-4000-8000-000000000001',
  '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
  '23000000-0000-4000-8000-000000000012',
  '21000000-0000-4000-8000-000000000005',
  clock_timestamp()-interval '1 hour',clock_timestamp()+interval '8 hours','MONITORING');
 IF NOT EXISTS(SELECT 1 FROM private.tt_auto_clockout_sessions
   WHERE record_id='23000000-0000-4000-8000-000000000012' AND status='MONITORING' AND last_error IS NULL) THEN
  RAISE EXCEPTION 'A non-designated account must be enrolled for automatic clock-out';
 END IF;

 -- Terminal history is untouched.
 IF NOT EXISTS(SELECT 1 FROM private.tt_auto_clockout_sessions
   WHERE record_id='23000000-0000-4000-8000-000000000008' AND status='COMPLETED' AND last_error='preserve-completed')
   OR NOT EXISTS(SELECT 1 FROM private.tt_auto_clockout_sessions
   WHERE record_id='23000000-0000-4000-8000-000000000009' AND status='CANCELLED' AND last_error='preserve-cancelled') THEN
  RAISE EXCEPTION 'Terminal scheduler history was rewritten';
 END IF;
END
$accept$;
ROLLBACK;
\echo 'CP-TT-AUTO-CLOCKOUT-ALL-ACCOUNTS disposable PostgreSQL 17 PASS'
