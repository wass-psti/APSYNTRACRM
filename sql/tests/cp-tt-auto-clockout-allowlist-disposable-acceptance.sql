-- CP-TT-AUTO-CLOCKOUT-ACCOUNT-ALLOWLIST-01
-- Verify account gating and terminal-history preservation in disposable PostgreSQL 17.
\set ON_ERROR_STOP on
BEGIN;
DO $accept$
DECLARE
 v_worker text;
 v_count integer;
BEGIN
 IF (SELECT count(*) FROM auth.users u
     WHERE u.id BETWEEN '21000000-0000-4000-8000-000000000001'::uuid
                    AND '21000000-0000-4000-8000-000000000007'::uuid
       AND private.tt_auto_clockout_account_allowed(u.id))<>3 THEN
  RAISE EXCEPTION 'Exactly three designated Auth accounts must be allowlisted';
 END IF;
 IF (SELECT count(*) FROM auth.users u
     WHERE u.id BETWEEN '21000000-0000-4000-8000-000000000001'::uuid
                    AND '21000000-0000-4000-8000-000000000007'::uuid
       AND NOT private.tt_auto_clockout_account_allowed(u.id))<>4 THEN
  RAISE EXCEPTION 'All four non-designated Auth accounts must be excluded';
 END IF;
 IF (SELECT count(*) FROM private.tt_auto_clockout_sessions
     WHERE record_id IN (
      '23000000-0000-4000-8000-000000000001',
      '23000000-0000-4000-8000-000000000002',
      '23000000-0000-4000-8000-000000000003')
       AND status='MONITORING')<>3 THEN
  RAISE EXCEPTION 'Designated active scheduler enrollments were not preserved';
 END IF;
 IF (SELECT count(*) FROM private.tt_auto_clockout_sessions
     WHERE record_id IN (
      '23000000-0000-4000-8000-000000000004',
      '23000000-0000-4000-8000-000000000005',
      '23000000-0000-4000-8000-000000000006',
      '23000000-0000-4000-8000-000000000007')
       AND status='CANCELLED'
       AND last_error='Account is not enabled for automatic clock-out')<>4 THEN
  RAISE EXCEPTION 'Pre-existing non-designated active sessions were not cancelled';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM private.tt_auto_clockout_sessions
   WHERE record_id='23000000-0000-4000-8000-000000000008'
     AND status='COMPLETED' AND last_error='preserve-completed')
   OR NOT EXISTS(SELECT 1 FROM private.tt_auto_clockout_sessions
   WHERE record_id='23000000-0000-4000-8000-000000000009'
     AND status='CANCELLED' AND last_error='preserve-cancelled') THEN
  RAISE EXCEPTION 'Terminal scheduler history was rewritten';
 END IF;

 -- Future non-designated enrollment is cancelled by the row trigger.
 INSERT INTO private.tt_auto_clockout_sessions(
  workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at,status
 ) VALUES(
  '10000000-0000-4000-8000-000000000001',
  '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
  '23000000-0000-4000-8000-000000000010',
  '21000000-0000-4000-8000-000000000004',
  clock_timestamp()-interval '1 hour',clock_timestamp()+interval '8 hours','MONITORING');
 IF NOT EXISTS(SELECT 1 FROM private.tt_auto_clockout_sessions
   WHERE record_id='23000000-0000-4000-8000-000000000010'
     AND status='CANCELLED'
     AND last_error='Account is not enabled for automatic clock-out') THEN
  RAISE EXCEPTION 'Non-designated future enrollment was not cancelled';
 END IF;

 -- Future designated enrollment remains active.
 INSERT INTO private.tt_auto_clockout_sessions(
  workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at,status
 ) VALUES(
  '10000000-0000-4000-8000-000000000001',
  '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
  '23000000-0000-4000-8000-000000000011',
  '21000000-0000-4000-8000-000000000001',
  clock_timestamp()-interval '1 hour',clock_timestamp()+interval '8 hours','MONITORING');
 IF NOT EXISTS(SELECT 1 FROM private.tt_auto_clockout_sessions
   WHERE record_id='23000000-0000-4000-8000-000000000011'
     AND status='MONITORING') THEN
  RAISE EXCEPTION 'Designated future enrollment was incorrectly cancelled';
 END IF;

 SELECT pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure)
 INTO v_worker;
 IF strpos(v_worker,'private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT private.tt_auto_clockout_employee_eligible')=0 THEN
  RAISE EXCEPTION 'Scheduler worker is missing the independent account allowlist check';
 END IF;
END
$accept$;
ROLLBACK;
\echo 'CP-TT-AUTO-CLOCKOUT-ACCOUNT-ALLOWLIST disposable PostgreSQL 17 PASS'
