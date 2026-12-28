-- Assertions run after the candidate migration in disposable PostgreSQL 17.
DO $acceptance$
DECLARE
  source text;
  trigger_present boolean;
  historical_status text;
BEGIN
  IF NOT private.tt_auto_clockout_account_allowed('00000000-0000-4000-8000-000000000001')
     OR NOT private.tt_auto_clockout_account_allowed('00000000-0000-4000-8000-000000000002')
     OR NOT private.tt_auto_clockout_account_allowed('00000000-0000-4000-8000-000000000003')
     OR private.tt_auto_clockout_account_allowed('00000000-0000-4000-8000-000000000004') THEN
    RAISE EXCEPTION 'Exact three-account allowlist assertion failed';
  END IF;

  IF (SELECT status FROM private.tt_auto_clockout_sessions
      WHERE record_id='20000000-0000-4000-8000-000000000001')<>'MONITORING' THEN
    RAISE EXCEPTION 'Previously cancelled designated open session was not re-enrolled';
  END IF;
  IF (SELECT status FROM private.tt_auto_clockout_sessions
      WHERE record_id='20000000-0000-4000-8000-000000000002')<>'MONITORING'
     OR (SELECT status FROM private.tt_auto_clockout_sessions
      WHERE record_id='20000000-0000-4000-8000-000000000003')<>'OVERTIME' THEN
    RAISE EXCEPTION 'Designated monitoring or approved-OT session was not preserved';
  END IF;
  IF (SELECT status FROM private.tt_auto_clockout_sessions
      WHERE record_id='20000000-0000-4000-8000-000000000004')<>'CANCELLED' THEN
    RAISE EXCEPTION 'Non-designated active session was not cancelled';
  END IF;
  SELECT status INTO historical_status FROM private.tt_auto_clockout_sessions
   WHERE record_id='20000000-0000-4000-8000-000000000005';
  IF historical_status<>'COMPLETED' THEN
    RAISE EXCEPTION 'Historical completed attendance was modified';
  END IF;

  INSERT INTO private.tt_auto_clockout_sessions(
    workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at,status,pending_at,scheduled_clock_out_at
  ) VALUES
   ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
    '20000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000001',
    '2026-12-28T00:00:00Z','2026-12-28T09:00:00Z','PENDING_GPS',
    '2026-12-28T09:00:01Z','2026-12-28T09:00:00Z'),
   ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
    '20000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000004',
    '2026-12-28T00:00:00Z','2026-12-28T09:00:00Z','PENDING_GPS',
    '2026-12-28T09:00:01Z','2026-12-28T09:00:00Z');

  IF (SELECT status FROM private.tt_auto_clockout_sessions
      WHERE record_id='20000000-0000-4000-8000-000000000006')<>'PENDING_GPS' THEN
    RAISE EXCEPTION 'Designated account cannot enter PENDING_GPS';
  END IF;
  IF (SELECT status FROM private.tt_auto_clockout_sessions
      WHERE record_id='20000000-0000-4000-8000-000000000007')<>'CANCELLED' THEN
    RAISE EXCEPTION 'Non-designated account entered PENDING_GPS';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.tt_auto_clockout_sessions s
    WHERE s.status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
      AND NOT private.tt_auto_clockout_account_allowed(s.employee_id)
  ) THEN
    RAISE EXCEPTION 'A non-designated account retains an active scheduler state';
  END IF;

  SELECT EXISTS(
    SELECT 1 FROM pg_trigger
    WHERE tgrelid='private.tt_auto_clockout_sessions'::regclass
      AND tgname='tt_auto_clockout_account_allowlist_guard'
      AND NOT tgisinternal AND tgenabled<>'D'
  ) INTO trigger_present;
  IF NOT trigger_present THEN RAISE EXCEPTION 'Allowlist guard trigger is absent or disabled'; END IF;

  source:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
  IF pg_catalog.strpos(source,'tt_auto_clockout_account_allowed(v_session.employee_id)')=0
     OR pg_catalog.strpos(source,'IF v_clock_out_at IS NOT NULL AND v_status<>''PENDING_GPS'' THEN')=0
     OR pg_catalog.strpos(source,'pending_at=CASE WHEN v_status=''PENDING_GPS''')=0
     OR pg_catalog.strpos(source,'scheduled_clock_out_at=CASE WHEN v_status=''PENDING_GPS''')=0
     OR pg_catalog.strpos(source,'clock_out_reason=CASE WHEN v_status=''PENDING_GPS''')=0
     OR pg_catalog.strpos(source,'v_clock_out_at:=v_cutoff;')=0
     OR pg_catalog.strpos(source,'v_clock_out_at:=v_threshold;')=0 THEN
    RAISE EXCEPTION 'Worker deferred-GPS or OT cutoff source contract failed';
  END IF;
  IF pg_catalog.strpos(source,'v_status:=''COMPLETED''')>0 THEN
    RAISE EXCEPTION 'Worker still performs server-side automatic attendance completion at the cutoff';
  END IF;
END;
$acceptance$;

SELECT 'PASS: three-account allowlist, deferred GPS state, approved OT cutoff, non-designated cancellation and historical preservation' AS result;
