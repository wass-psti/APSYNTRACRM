-- CP-TT-UNIFIED-OJT-POLICY-01: calculation foundation (draft).
-- Additive only: no production scheduler/RPC switch or historical rewrite.
-- Do not deploy until all lifecycle and signed UI consumers are integrated.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

-- Identity-independent policy; callers must resolve their own authorized identity.
-- Preserve the deployed minute-level shift boundaries and paid-request policy.
CREATE FUNCTION private.tt_calculate_shift_policy(
 p_in timestamptz, p_rule text, p_previous_paid_ot_minutes bigint, p_requested_ot_minutes integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_local timestamp; v_minute integer; v_start timestamptz; v_end timestamptz;
 v_cut integer; v_nine timestamptz; v_paid integer; v_final timestamptz;
 v_regular bigint;
BEGIN
 IF p_in IS NULL OR NOT pg_catalog.isfinite(p_in)
  OR p_rule IS NULL OR p_rule NOT IN ('standard','extended','flexible')
  OR p_previous_paid_ot_minutes IS NULL OR p_previous_paid_ot_minutes<0
  OR p_requested_ot_minutes IS NULL OR p_requested_ot_minutes NOT BETWEEN 0 AND 1200
 THEN RAISE EXCEPTION 'Invalid shift policy inputs' USING ERRCODE='22023'; END IF;
 v_local:=p_in AT TIME ZONE 'Asia/Manila';
 v_minute:=EXTRACT(hour FROM v_local)::integer*60+EXTRACT(minute FROM v_local)::integer;
 v_start:=p_in;
 v_nine:=private.tt_auto_clockout_threshold(p_in);
 v_end:=v_nine;
 v_cut:=CASE WHEN p_rule='standard' AND p_previous_paid_ot_minutes<540 THEN 480 ELSE 600 END;
 IF p_rule='standard' THEN
  IF v_minute<=480 THEN
   v_start:=(v_local::date+pg_catalog.make_interval(mins=>CASE
     WHEN v_minute<=360 THEN 360 WHEN v_minute<=420 THEN 420 ELSE 480 END)) AT TIME ZONE 'Asia/Manila';
   v_end:=v_start+INTERVAL '10 hours';
  ELSIF v_minute>v_cut AND v_minute<v_cut+600 THEN
   v_end:=LEAST(v_nine,(v_local::date+pg_catalog.make_interval(mins=>v_cut+600)) AT TIME ZONE 'Asia/Manila');
  END IF;
 END IF;
 v_paid:=private.tt_ot_paid_minutes(p_requested_ot_minutes);
 v_final:=CASE WHEN v_paid=0 THEN v_end ELSE
   private.tt_attendance_instant_for_credit(v_end,v_paid::bigint*60000) END;
 v_regular:=private.tt_attendance_credited_ms(v_start,v_end);
 RETURN pg_catalog.jsonb_build_object(
  'rule',p_rule,'previousPaidOtMinutes',p_previous_paid_ot_minutes,
  'arrivalCutoffMinutes',CASE WHEN p_rule='standard' THEN 480 WHEN p_rule='extended' THEN 600 END,
  'shiftCreditStart',v_start,'regularShiftEnd',v_end,'otStart',v_end,
  'requestedOtMinutes',p_requested_ot_minutes,'paidOtMinutes',v_paid,
  'otBreakMinutes',p_requested_ot_minutes-v_paid,'scheduledCutoff',v_final,
  'scheduledRegularMs',v_regular,'scheduledOtMs',v_paid::bigint*60000,
  'scheduledTotalMs',v_regular+v_paid::bigint*60000);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_calculate_shift_policy(timestamptz,text,bigint,integer)
 FROM PUBLIC,anon,authenticated,service_role;

-- OJT identity resolution is intern-scoped, not shared-account scoped.
-- Shadow calculation for review only. Ambiguous unbound requests are rejected;
-- do not silently use the same date-based request on two attendance sessions.
-- Standard is the default until an explicit per-intern policy store is designed.
CREATE FUNCTION private.tt_ojt_policy_preview(a private.tt_ojt_attendance)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_day date; v_requested integer:=0; v_previous bigint:=0;
 v_bound_count integer; v_unbound_count integer; v_session_count integer;
BEGIN
 v_day:=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date;
 SELECT count(*),COALESCE(max(r.minutes),0) INTO v_bound_count,v_requested
 FROM private.tt_ojt_duration_requests r
 WHERE r.workspace_id=a.workspace_id AND r.board_id=a.board_id
  AND r.intern_id=a.intern_id AND r.record_id=a.id AND r.status='Approved';
 IF v_bound_count>1 THEN RAISE EXCEPTION 'Ambiguous bound OJT OT' USING ERRCODE='55000'; END IF;
 IF v_bound_count=0 THEN
  SELECT count(*),COALESCE(max(r.minutes),0) INTO v_unbound_count,v_requested
  FROM private.tt_ojt_duration_requests r
  WHERE r.workspace_id=a.workspace_id AND r.board_id=a.board_id AND r.intern_id=a.intern_id
   AND r.ot_date=v_day AND r.record_id IS NULL AND r.status='Approved';
  IF v_unbound_count>0 THEN
   SELECT count(*) INTO v_session_count FROM private.tt_ojt_attendance x
   WHERE x.workspace_id=a.workspace_id AND x.board_id=a.board_id AND x.intern_id=a.intern_id
    AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=v_day
    AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=x.id);
   IF v_unbound_count<>1 OR v_session_count<>1 OR EXISTS(
    SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=a.id)
   THEN RAISE EXCEPTION 'Ambiguous unbound OJT OT; review binding' USING ERRCODE='55000'; END IF;
  END IF;
 END IF;
 SELECT COALESCE(sum(private.tt_ot_paid_minutes(r.minutes)),0) INTO v_previous
 FROM private.tt_ojt_duration_requests r
 WHERE r.workspace_id=a.workspace_id AND r.board_id=a.board_id AND r.intern_id=a.intern_id
  AND r.ot_date=v_day-1 AND r.status='Approved';
 RETURN private.tt_calculate_shift_policy(a.clock_in_at,'standard',v_previous,v_requested);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_policy_preview(private.tt_ojt_attendance)
 FROM PUBLIC,anon,authenticated,service_role;

-- Executable assertions, no fixtures written to attendance or request tables.
DO $tests$
DECLARE c record; p jsonb;
BEGIN
 FOR c IN SELECT * FROM (VALUES
 ('2026-12-11 05:45:00+08'::timestamptz,'standard',0::bigint,0,'2026-12-11 06:00:00+08'::timestamptz,'2026-12-11 16:00:00+08'::timestamptz,32400000::bigint,0),
 ('2026-12-11 06:30:00+08','standard',0,239,'2026-12-11 07:00:00+08','2026-12-11 20:59:00+08',32400000,239),
 ('2026-12-11 07:46:33+08','standard',0,240,'2026-12-11 08:00:00+08','2026-12-11 21:30:00+08',32400000,210),
 ('2026-12-11 08:00:52+08','standard',0,0,'2026-12-11 08:00:00+08','2026-12-11 18:00:00+08',32400000,0),
 ('2026-12-11 08:15:00+08','standard',0,300,'2026-12-11 08:15:00+08','2026-12-11 22:30:00+08',31500000,270),
 ('2026-12-11 09:30:00+08','standard',539,0,'2026-12-11 09:30:00+08','2026-12-11 18:00:00+08',27000000,0),
 ('2026-12-11 09:30:00+08','standard',540,0,'2026-12-11 09:30:00+08','2026-12-11 19:30:00+08',32400000,0),
 ('2026-12-11 10:30:00+08','standard',540,0,'2026-12-11 10:30:00+08','2026-12-11 20:00:00+08',30600000,0),
 ('2026-12-11 10:30:00+08','extended',0,0,'2026-12-11 10:30:00+08','2026-12-11 20:30:00+08',32400000,0),
 ('2026-12-11 07:46:33+08','flexible',0,0,'2026-12-11 07:46:33+08','2026-12-11 17:46:33+08',32400000,0),
 ('2026-12-11 07:46:33+08','standard',0,1200,'2026-12-11 08:00:00+08','2026-12-12 14:30:00+08',32400000,1170)
 ) t(clock_in,rule,previous_paid,requested,expected_start,expected_cutoff,regular_ms,paid)
 LOOP
  p:=private.tt_calculate_shift_policy(c.clock_in,c.rule,c.previous_paid,c.requested);
  IF (p->>'shiftCreditStart')::timestamptz IS DISTINCT FROM c.expected_start
   OR (p->>'scheduledCutoff')::timestamptz IS DISTINCT FROM c.expected_cutoff
   OR (p->>'scheduledRegularMs')::bigint IS DISTINCT FROM c.regular_ms
   OR (p->>'paidOtMinutes')::integer IS DISTINCT FROM c.paid
   OR (p->>'scheduledTotalMs')::bigint IS DISTINCT FROM c.regular_ms+c.paid::bigint*60000
  THEN RAISE EXCEPTION 'Shift policy assertion failed: %, result %',row_to_json(c),p; END IF;
 END LOOP;
END;
$tests$;
COMMIT;
