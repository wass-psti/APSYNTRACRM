-- CP-TT-CHANGE-SHIFT-02: Change Shift for one day, a ten-hour shift, and a choice at clock-in.
--
-- Upgrades 20261216180000_cp_tt_change_shift.sql, already applied in production.
-- The prior migration is retained verbatim. This version leaves the historical
-- ledger and attendance rows untouched and refuses to reinterpret legacy changes.
--
-- Policy (decided with the product owner 2026-12-20)
--   * Before their first clock-in of a Philippine day, any employee may set an expected
--     clock-in time for THAT day only. It must be a future minute. It resets the next day.
--     Changing it again before clocking in replaces the earlier time.
--   * At clock-in the employee chooses:
--       - "Start my <time> shift": the change applies to this session.
--       - "Start regular shift": the change is set aside for the day; the employee's
--         usual late rule applies (Standard 8:00 AM, Extended 10:00 AM, Flexible).
--   * With the change applied:
--       - Late only after the expected time (to the minute, like the usual rule).
--       - Paid from the later of the expected time and the actual clock-in.
--       - The regular shift always spans 10 hours from that paid start: 9 paid hours and
--         a 1-hour unpaid break, whatever the time of day. The break is the 5th hour
--         (paid start + 4h to + 5h), so a shift starting 8:00 AM has its break at 12 PM,
--         exactly as today. The 12-1 PM lunch is NOT deducted separately.
--       - OT starts at the end of those 10 hours; OT time is paid in full.
--   * Change Shift is blocked once the employee has clocked in that day.
--   * The Log shows which sessions used a changed shift and when it was set.
--
-- Scope: individual employee accounts. The shared OJT login is excluded.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_require_scope(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_role_in_workspace(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_late_rule(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_late_cutoff_minutes(uuid,uuid,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_attendance_credited_ms(timestamptz,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_shift_credit_start(uuid,uuid,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_apply_shift_credit(uuid,uuid,jsonb)') IS NULL
  OR pg_catalog.to_regprocedure('private.timetracker_clock_snapshot(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_late_policy_snapshot(uuid)') IS NULL THEN
  RAISE EXCEPTION 'Change Shift prerequisites missing: apply 20261210080000 first' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regclass('private.tt_shift_changes') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_expected_shift(uuid,uuid,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_change_shift(uuid,uuid,timestamptz,timestamptz,double precision,double precision,double precision)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_use_regular_shift(uuid,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'Unexpected Change Shift upgrade baseline' USING ERRCODE='55000'; END IF;
END $preflight$;

LOCK TABLE private.tt_shift_changes IN ACCESS EXCLUSIVE MODE;
DO $legacy$
BEGIN
 IF EXISTS (SELECT FROM private.tt_shift_changes) THEN
  RAISE EXCEPTION 'Legacy Change Shift rows require payroll reconciliation before upgrade' USING ERRCODE='55000';
 END IF;
END $legacy$;

ALTER TABLE private.tt_shift_changes
 ADD COLUMN kind text NOT NULL CHECK (kind IN ('change','regular')),
 ALTER COLUMN expected_at DROP NOT NULL,
 ALTER COLUMN captured_at DROP NOT NULL,
 ALTER COLUMN latitude DROP NOT NULL,
 ALTER COLUMN longitude DROP NOT NULL,
 ALTER COLUMN accuracy_m DROP NOT NULL,
 ADD CONSTRAINT tt_shift_changes_kind_shape CHECK (
  (kind='change' AND expected_at IS NOT NULL AND captured_at IS NOT NULL AND latitude IS NOT NULL
   AND longitude IS NOT NULL AND accuracy_m IS NOT NULL
   AND (expected_at AT TIME ZONE 'Asia/Manila')::date=work_day)
  OR (kind='regular' AND expected_at IS NULL)
 );

-- The changed shift that applies to a clock-in, or NULL (none, or regular chosen).
CREATE OR REPLACE FUNCTION private.tt_expected_shift(ws uuid,employee uuid,actual timestamptz)
RETURNS timestamptz LANGUAGE sql STABLE STRICT SET search_path='' AS $$
 SELECT CASE WHEN s.kind='change' THEN s.expected_at END FROM private.tt_shift_changes s
 WHERE s.workspace_id=ws AND s.employee_id=employee AND s.work_day=(actual AT TIME ZONE 'Asia/Manila')::date
 ORDER BY s.id DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION private.tt_expected_shift(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;

-- Credited time of a changed shift: wall time minus the overlap with the break hour
-- (paid start + 4h to + 5h). Nothing else is deducted.
CREATE FUNCTION private.tt_shift_change_credited_ms(p_start timestamptz,p_out timestamptz)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p_start IS NULL OR p_out IS NULL OR p_out<=p_start THEN 0::bigint ELSE
  pg_catalog.floor(1000*(EXTRACT(epoch FROM p_out-p_start)
   -GREATEST(0,EXTRACT(epoch FROM LEAST(p_out,p_start+INTERVAL '5 hours')-(p_start+INTERVAL '4 hours')))))::bigint END
$$;
REVOKE ALL ON FUNCTION private.tt_shift_change_credited_ms(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated,service_role;

-- Shared guard for both RPCs: an individual employee, serialized on the attendance row,
-- with no clock-in yet today. Returns the workspace.
CREATE FUNCTION private.tt_shift_change_guard(p_board_id uuid,p_actor_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid();
 ws uuid:=public.timetracker_ot_require_scope(p_board_id);
 attendance jsonb;
 today date:=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
BEGIN
 IF actor IS NULL OR actor IS DISTINCT FROM p_actor_id OR ws IS NULL
  OR actor='d613280d-907b-418f-b872-c0f6dd53e580'
  OR NOT coalesce(private.tt_role_in_workspace(actor,ws) IN
   ('Employee','Supervisor','Finance','HR','System Admin','IT Administrator'),false)
 THEN RAISE EXCEPTION 'Individual employee access required' USING ERRCODE='42501'; END IF;
 -- Same row clock-in locks, so a clock-in and a shift change cannot interleave.
 SELECT e.value::jsonb INTO attendance FROM public.module_state_entries e
 WHERE e.workspace_id=ws AND e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1'
  AND e.scope='shared' AND e.owner_key='*' FOR UPDATE;
 IF EXISTS (SELECT FROM jsonb_array_elements(coalesce(attendance->'records','[]'::jsonb)) AS r
  WHERE r->>'ownerId'='cloud:'||actor::text AND
  (r->>'clockOut' IS NULL OR r->'clockOut'='null'::jsonb
   OR ((r#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date=today))
 THEN RAISE EXCEPTION 'Change Shift is only available before your first clock-in today' USING ERRCODE='55000'; END IF;
 RETURN ws;
END $$;
REVOKE ALL ON FUNCTION private.tt_shift_change_guard(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- 2. RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.timetracker_change_shift(p_board_id uuid,p_actor_id uuid,p_expected_at timestamptz,
 p_captured_at timestamptz,p_latitude double precision,p_longitude double precision,p_accuracy double precision)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid; ts timestamptz; today date; v_saved timestamptz;
BEGIN
 ws:=private.tt_shift_change_guard(p_board_id,p_actor_id);
 ts:=pg_catalog.clock_timestamp();
 today:=(ts AT TIME ZONE 'Asia/Manila')::date;
 IF p_expected_at IS NULL OR NOT isfinite(p_expected_at) OR p_expected_at<=ts
  OR date_trunc('minute',p_expected_at)<>p_expected_at
  OR (p_expected_at AT TIME ZONE 'Asia/Manila')::date<>today
 THEN RAISE EXCEPTION 'Choose a later time today (Philippine time)' USING ERRCODE='22023'; END IF;
 IF p_captured_at IS NULL OR p_captured_at NOT BETWEEN ts-interval '5 minutes' AND ts+interval '15 seconds'
  OR p_latitude IS NULL OR p_longitude IS NULL OR p_accuracy IS NULL
 THEN RAISE EXCEPTION 'Reopen Change Shift to capture a fresh location' USING ERRCODE='22023'; END IF;
 INSERT INTO private.tt_shift_changes(workspace_id,employee_id,work_day,kind,expected_at,captured_at,latitude,longitude,accuracy_m)
 VALUES(ws,p_actor_id,today,'change',p_expected_at,p_captured_at,p_latitude,p_longitude,p_accuracy)
 RETURNING saved_at INTO v_saved;
 RETURN jsonb_build_object('actorId',p_actor_id,'workspaceId',ws,'expectedAt',p_expected_at,'setAt',v_saved);
END $$;
REVOKE ALL ON FUNCTION public.timetracker_change_shift(uuid,uuid,timestamptz,timestamptz,double precision,double precision,double precision) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_change_shift(uuid,uuid,timestamptz,timestamptz,double precision,double precision,double precision) TO authenticated;

-- Called right before clock-in when the employee picks "Start regular shift".
CREATE FUNCTION public.timetracker_use_regular_shift(p_board_id uuid,p_actor_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid; today date;
BEGIN
 ws:=private.tt_shift_change_guard(p_board_id,p_actor_id);
 today:=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 IF private.tt_expected_shift(ws,p_actor_id,pg_catalog.clock_timestamp()) IS NOT NULL THEN
  INSERT INTO private.tt_shift_changes(workspace_id,employee_id,work_day,kind)
  VALUES(ws,p_actor_id,today,'regular');
 END IF;
 RETURN jsonb_build_object('actorId',p_actor_id,'workspaceId',ws,'shift','regular');
END $$;
REVOKE ALL ON FUNCTION public.timetracker_use_regular_shift(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_use_regular_shift(uuid,uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Shift rules. Same bodies as 20261210080000 with a changed-shift branch first.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.tt_shift_credit_start(p_workspace uuid,p_user uuid,p_clock_in timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_local timestamp; v_minute integer; v_start integer; v_expected timestamptz;
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in) THEN RETURN p_clock_in; END IF;
 v_expected:=private.tt_expected_shift(p_workspace,p_user,p_clock_in);
 IF v_expected IS NOT NULL THEN RETURN GREATEST(v_expected,p_clock_in); END IF;
 IF private.tt_late_rule(p_workspace,p_user) IS DISTINCT FROM 'standard' THEN RETURN p_clock_in; END IF;
 v_local:=p_clock_in AT TIME ZONE 'Asia/Manila';
 v_minute:=EXTRACT(hour FROM v_local)::integer*60+EXTRACT(minute FROM v_local)::integer;
 IF v_minute>480 THEN RETURN p_clock_in; END IF;
 v_start:=CASE WHEN v_minute<=360 THEN 360 WHEN v_minute<=420 THEN 420 ELSE 480 END;
 RETURN (v_local::date+pg_catalog.make_interval(mins=>v_start)) AT TIME ZONE 'Asia/Manila';
END;
$f$;

CREATE OR REPLACE FUNCTION private.tt_late_aware_threshold(p_workspace uuid,p_user uuid,p_clock_in timestamptz,p_nine_hour timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_rule text; v_cut integer; v_local timestamp; v_minute integer; v_start timestamptz;
BEGIN
 IF p_clock_in IS NULL OR p_nine_hour IS NULL THEN RETURN p_nine_hour; END IF;
 -- Changed shift: always 10 hours (9 paid + 1-hour break) from the paid start.
 IF private.tt_expected_shift(p_workspace,p_user,p_clock_in) IS NOT NULL THEN
  RETURN private.tt_shift_credit_start(p_workspace,p_user,p_clock_in)+INTERVAL '10 hours';
 END IF;
 v_rule:=private.tt_late_rule(p_workspace,p_user);
 IF v_rule IS DISTINCT FROM 'standard' THEN RETURN p_nine_hour; END IF;
 v_cut:=private.tt_late_cutoff_minutes(p_workspace,p_user,p_clock_in);
 v_local:=p_clock_in AT TIME ZONE 'Asia/Manila';
 v_minute:=EXTRACT(hour FROM v_local)::integer*60+EXTRACT(minute FROM v_local)::integer;
 IF v_minute<=480 THEN
  v_start:=private.tt_shift_credit_start(p_workspace,p_user,p_clock_in);
  RETURN v_start+INTERVAL '10 hours';
 END IF;
 IF v_minute<=v_cut OR v_minute>=v_cut+600 THEN RETURN p_nine_hour; END IF;
 RETURN LEAST(p_nine_hour,(v_local::date+pg_catalog.make_interval(mins=>v_cut+600)) AT TIME ZONE 'Asia/Manila');
END;
$f$;

-- Work Duration for a log being closed. A changed shift always stores its own credit
-- (break hour rule), even when the paid start equals the clock-in.
CREATE OR REPLACE FUNCTION private.tt_apply_shift_credit(p_workspace uuid,p_user uuid,p_record jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_in timestamptz; v_out timestamptz; v_start timestamptz; v_override bigint;
 v_ledger jsonb; v_entry record; v_new_ledger jsonb:='{}'::jsonb; v_changed boolean; v_prev timestamptz;
BEGIN
 IF p_record IS NULL OR p_workspace IS NULL OR p_user IS NULL
  OR p_record->'clockOut' IS NULL OR p_record->'clockOut'='null'::jsonb
  OR pg_catalog.jsonb_typeof(p_record->'creditedMsOverride')='number'
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockIn,timestamp}','timestamptz'),false)
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockOut,timestamp}','timestamptz'),false) THEN
  RETURN p_record; END IF;
 v_in:=(p_record#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(p_record#>>'{clockOut,timestamp}')::timestamptz;
 v_changed:=private.tt_expected_shift(p_workspace,p_user,v_in) IS NOT NULL;
 v_start:=private.tt_shift_credit_start(p_workspace,p_user,v_in);
 IF v_start IS NULL OR v_out<v_in OR (v_start=v_in AND NOT v_changed) THEN RETURN p_record; END IF;
 v_override:=CASE WHEN v_out<=v_start THEN 0 WHEN v_changed THEN private.tt_shift_change_credited_ms(v_start,v_out)
  ELSE private.tt_attendance_credited_ms(v_start,v_out) END;
 v_ledger:=CASE WHEN pg_catalog.jsonb_typeof(p_record->'overtimeAdjustments')='object'
  THEN p_record->'overtimeAdjustments' ELSE '{}'::jsonb END;
 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) LOOP
  IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_entry.value->>'previousClockOutAt','timestamptz'),false) THEN
   RETURN p_record; END IF;
  v_prev:=(v_entry.value->>'previousClockOutAt')::timestamptz;
  v_new_ledger:=v_new_ledger||pg_catalog.jsonb_build_object(v_entry.key,v_entry.value||pg_catalog.jsonb_build_object(
   'previousCreditedMsOverride',CASE WHEN v_prev<=v_start THEN 0
    WHEN v_changed THEN private.tt_shift_change_credited_ms(v_start,v_prev)
    ELSE private.tt_attendance_credited_ms(v_start,v_prev) END,
   'expectedCreditedMsOverride',v_override));
 END LOOP;
 RETURN p_record||pg_catalog.jsonb_build_object('creditedMsOverride',v_override)
  ||CASE WHEN v_new_ledger='{}'::jsonb THEN '{}'::jsonb
   ELSE pg_catalog.jsonb_build_object('overtimeAdjustments',v_new_ledger) END;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_shift_credit_start(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_apply_shift_credit(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;

-- ---------------------------------------------------------------------------
-- 4. Snapshots: the applied change per employee and day, with when it was set.
--    A day whose newest row is 'regular' is left out.
-- ---------------------------------------------------------------------------
DO $migration$
DECLARE d text; old_projection text;
BEGIN
 d:=replace(pg_get_functiondef('private.timetracker_clock_snapshot(uuid)'::regprocedure),E'\r\n',E'\n');
 old_projection:=$old$
  'shiftChanges',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',v_actor,'expectedAt',s.expected_at))
   FROM (SELECT DISTINCT ON (work_day) expected_at FROM private.tt_shift_changes
    WHERE workspace_id=v_workspace AND employee_id=v_actor
    ORDER BY work_day,id DESC) s),'[]'::jsonb),$old$;
 IF cardinality(string_to_array(d,old_projection))<>2 THEN RAISE EXCEPTION 'Clock snapshot legacy projection drift' USING ERRCODE='55000'; END IF;
 EXECUTE replace(d,old_projection,$a$
  'shiftChanges',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',v_actor,'expectedAt',s.expected_at,'setAt',s.saved_at))
   FROM (SELECT DISTINCT ON (work_day) kind,expected_at,saved_at FROM private.tt_shift_changes
    WHERE workspace_id=v_workspace AND employee_id=v_actor
    ORDER BY work_day,id DESC) s WHERE s.kind='change'),'[]'::jsonb),$a$);

 d:=replace(pg_get_functiondef('public.timetracker_late_policy_snapshot(uuid)'::regprocedure),E'\r\n',E'\n');
 old_projection:=$old$
  'shiftChanges',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',s.employee_id,'expectedAt',s.expected_at))
   FROM (SELECT DISTINCT ON (employee_id,work_day) employee_id,expected_at FROM private.tt_shift_changes
    WHERE workspace_id=v_ws AND (v_all OR employee_id=v_actor OR EXISTS (
      SELECT FROM private.tt_auto_clockout_sessions a WHERE a.workspace_id=v_ws
      AND a.employee_id=tt_shift_changes.employee_id
      AND (a.clock_in_at AT TIME ZONE 'Asia/Manila')::date=tt_shift_changes.work_day))
    ORDER BY employee_id,work_day,id DESC) s),'[]'::jsonb),$old$;
 IF cardinality(string_to_array(d,old_projection))<>2 THEN RAISE EXCEPTION 'Late policy snapshot legacy projection drift' USING ERRCODE='55000'; END IF;
 EXECUTE replace(d,old_projection,$a$
  'shiftChanges',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',s.employee_id,'expectedAt',s.expected_at,'setAt',s.saved_at))
   FROM (SELECT DISTINCT ON (c.employee_id,c.work_day) c.employee_id,c.work_day,c.kind,c.expected_at,c.saved_at
    FROM private.tt_shift_changes c
    WHERE c.workspace_id=v_ws AND (v_all OR c.employee_id=v_actor OR EXISTS (
      SELECT FROM private.tt_auto_clockout_sessions a WHERE a.workspace_id=v_ws
      AND a.employee_id=c.employee_id
      AND (a.clock_in_at AT TIME ZONE 'Asia/Manila')::date=c.work_day))
    ORDER BY c.employee_id,c.work_day,c.id DESC) s WHERE s.kind='change'),'[]'::jsonb),$a$);
END $migration$;
COMMIT;
