-- CP-TT-LATE-POLICY-04 — regular shift end and OT start per late rule
--
-- HR rules (2026-12-08), all Philippine Time:
--
--   Standard (late after 8:00 AM)
--     on time   : regular shift = 9 credited hours; OT starts at 6:00 PM or
--                 when the 9 hours end, whichever is later. The time between
--                 the end of the 9 hours and 6:00 PM (early arrivals) is an
--                 unpaid break.  7:30 + 60 min OT -> out 7:00 PM, 10:00 worked.
--     late      : regular shift ends 6:00 PM (late minutes deducted); OT
--                 starts at 6:00 PM.  8:24 + 60 min OT -> out 7:00 PM, 9:35.
--   10:00 AM late time (Extended / approved OT the day before)
--     on time   : 9 credited hours, OT right after.  8:00 + 60 -> 7:00 PM.
--     late      : regular shift ends 8:00 PM (late minutes deducted from
--                 10:00 AM); OT starts at 8:00 PM.  10:30 + 60 -> 9:00 PM.
--   Flexible    : 9 credited hours, OT right after.
--   Arriving at or after the shift end (6:00 / 8:00 PM): 9 hours, OT after.
--
-- Work duration = regular credit (9h, or 9h minus late time) + approved OT.
-- When OT starts after a break, the record stores creditedMsOverride so the
-- Log, History and Overview show 9h + OT (they already honour the override).
--
-- Changes:
--   1. tt_late_aware_threshold: late shift end = late time + 10h (6/8 PM).
--   2. tt_ot_start: OT start for a session (6:00 PM floor for Standard only).
--   3. tt_session_ot_cutoff: OT end = OT start + approved minutes; used by the
--      scheduler instead of tt_duration_ot_cutoff.
--   4. tt_ot_auto_record_ledger: ledger base = regular shift end; adds the
--      credited-duration override when OT started after a break.
--   5. tt_duration_ot_completed_credit: actual OT = credited time beyond the
--      regular part (unchanged formula, now also correct with the override).
--   6. tt_auto_clockout_project: board projection honours the override.
-- Stops if the scheduler/projection baseline differs. Idempotent.

BEGIN;

-- 1. Late shift end = late time + 10 hours (9 credited + 1 h lunch).
CREATE OR REPLACE FUNCTION private.tt_late_aware_threshold(p_workspace uuid,p_user uuid,p_clock_in timestamptz,p_nine_hour timestamptz)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path=''
AS $function$
DECLARE v_cut integer; v_local timestamp; v_minute integer; v_end timestamptz;
BEGIN
 IF p_clock_in IS NULL OR p_nine_hour IS NULL THEN RETURN p_nine_hour; END IF;
 v_cut:=private.tt_late_cutoff_minutes(p_workspace,p_user,p_clock_in);
 IF v_cut IS NULL THEN RETURN p_nine_hour; END IF;
 v_local:=p_clock_in AT TIME ZONE 'Asia/Manila';
 v_minute:=EXTRACT(hour FROM v_local)::integer*60+EXTRACT(minute FROM v_local)::integer;
 IF v_minute<=v_cut OR v_minute>=v_cut+600 THEN RETURN p_nine_hour; END IF;
 v_end:=(v_local::date+pg_catalog.make_interval(mins=>v_cut+600)) AT TIME ZONE 'Asia/Manila';
 RETURN LEAST(p_nine_hour,v_end);
END;
$function$;

-- 2. OT start: Standard rule has a 6:00 PM floor; every other rule continues
--    right after the regular shift.
CREATE OR REPLACE FUNCTION private.tt_ot_start(p_workspace uuid,p_user uuid,p_clock_in timestamptz,p_shift_end timestamptz)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path=''
AS $function$
DECLARE v_six timestamptz;
BEGIN
 IF p_clock_in IS NULL OR p_shift_end IS NULL THEN RETURN p_shift_end; END IF;
 IF private.tt_late_cutoff_minutes(p_workspace,p_user,p_clock_in) IS DISTINCT FROM 480 THEN
  RETURN p_shift_end;
 END IF;
 v_six:=((p_clock_in AT TIME ZONE 'Asia/Manila')::date+TIME '18:00') AT TIME ZONE 'Asia/Manila';
 IF p_clock_in>=v_six THEN RETURN p_shift_end; END IF;
 RETURN GREATEST(p_shift_end,v_six);
END;
$function$;

-- 3. OT end for a session.
CREATE OR REPLACE FUNCTION private.tt_session_ot_cutoff(p_workspace uuid,p_user uuid,p_clock_in timestamptz,p_shift_end timestamptz,p_minutes integer)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path=''
AS $function$
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in)
  OR p_shift_end IS NULL OR NOT pg_catalog.isfinite(p_shift_end)
  OR p_minutes IS NULL OR p_minutes<0 THEN
  RAISE EXCEPTION 'Invalid cumulative duration cutoff inputs' USING ERRCODE='22023'; END IF;
 IF p_minutes=0 THEN RETURN p_shift_end; END IF;
 RETURN private.tt_attendance_instant_for_credit(
  private.tt_ot_start(p_workspace,p_user,p_clock_in,p_shift_end),p_minutes::bigint*60000);
END;
$function$;

DO $ot_start_patch$
DECLARE d text;
 target constant text:='private.tt_process_auto_clockouts()';
 old constant text:='private.tt_duration_ot_cutoff(v_clock_in,v_threshold,';
 replacement constant text:='private.tt_session_ot_cutoff(v_session.workspace_id,v_session.employee_id,v_clock_in,v_threshold,';
BEGIN
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 IF pg_catalog.strpos(d,'tt_session_ot_cutoff')>0 THEN RETURN; END IF;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
  OR pg_catalog.strpos(d,'tt_auto_clockout_session_threshold')=0 THEN
  RAISE EXCEPTION 'Auto clock-out scheduler baseline differs (CP-TT-LATE-POLICY-02 expected): %',target
   USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$ot_start_patch$;
REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;

-- 4. OT ledger for automatic OT closures.
CREATE OR REPLACE FUNCTION private.tt_ot_auto_record_ledger(p_record jsonb,p_entitlements jsonb,p_actor uuid,p_now timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path=''
AS $function$
DECLARE v_in timestamptz; v_out timestamptz; v_shift timestamptz; v_start timestamptz;
 v_ws uuid; v_emp uuid; v_minutes bigint; v_entry record; v_ledger jsonb:='{}'::jsonb;
 v_override jsonb:='null'::jsonb;
 v_fmt constant text:='YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
BEGIN
 IF p_record#>>'{clockOut,automatic}' IS DISTINCT FROM 'true'
  OR p_record#>>'{clockOut,reason}' IS DISTINCT FROM 'approved_overtime_ended'
  OR pg_catalog.jsonb_typeof(p_record->'creditedMsOverride')='number'
  OR pg_catalog.jsonb_typeof(p_entitlements) IS DISTINCT FROM 'object'
  OR p_entitlements='{}'::jsonb THEN RETURN p_record; END IF;
 SELECT sum((value#>>'{}')::integer) INTO v_minutes FROM pg_catalog.jsonb_each(p_entitlements);
 IF v_minutes IS NULL OR v_minutes<1 OR v_minutes>2147483647 THEN RETURN p_record; END IF;
 v_in:=(p_record#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(p_record#>>'{clockOut,timestamp}')::timestamptz;
 -- Regular shift end: the session's stored threshold (rule fixed at clock-in).
 IF COALESCE(p_record->>'id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  SELECT s.threshold_at,s.workspace_id,s.employee_id INTO v_shift,v_ws,v_emp
  FROM private.tt_auto_clockout_sessions s
  WHERE s.record_id=(p_record->>'id')::uuid AND s.clock_in_at=v_in
  ORDER BY s.updated_at DESC LIMIT 1;
 END IF;
 IF v_shift IS NULL THEN
  v_shift:=private.tt_auto_clockout_threshold(v_in);
  v_start:=v_shift;
 ELSE
  v_start:=private.tt_ot_start(v_ws,v_emp,v_in,v_shift);
 END IF;
 IF private.tt_attendance_instant_for_credit(v_start,v_minutes*60000) IS DISTINCT FROM v_out THEN
  RETURN p_record;
 END IF;
 IF v_start>v_shift THEN
  -- OT started after an unpaid break: worked time = regular credit + OT.
  v_override:=pg_catalog.to_jsonb(LEAST(private.tt_attendance_credited_ms(v_in,v_shift),32400000::bigint)
   +v_minutes*60000);
 END IF;
 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(p_entitlements) LOOP
  v_ledger:=v_ledger||pg_catalog.jsonb_build_object(v_entry.key,pg_catalog.jsonb_build_object(
   'ledgerVersion',2,'requestId',v_entry.key,'minutes',v_entry.value,'mode','extended',
   'appliedAt',p_now,'appliedBy',p_actor::text,
   'previousClockOutAt',pg_catalog.to_char(v_shift AT TIME ZONE 'UTC',v_fmt),
   'previousCreditedMsOverride','null'::jsonb,
   'extendedClockOutAt',pg_catalog.to_char(v_out AT TIME ZONE 'UTC',v_fmt),
   'expectedCreditedMsOverride',v_override));
 END LOOP;
 RETURN p_record||pg_catalog.jsonb_build_object('overtimeAdjustments',v_ledger)
  ||CASE WHEN v_override='null'::jsonb THEN '{}'::jsonb
     ELSE pg_catalog.jsonb_build_object('creditedMsOverride',v_override) END;
END;
$function$;

-- 5. Actual OT = credited time beyond the regular part of the session.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_completed_credit(p_state jsonb,p_owner uuid,p_day date,p_id uuid,
 p_start timestamptz,p_approved integer,p_decided timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path=''
AS $function$
DECLARE v_row jsonb; v_count integer; v_in timestamptz; v_out timestamptz; v_credited bigint; v_actual bigint;
 v_shift timestamptz; v_regular bigint:=32400000;
BEGIN
 IF p_id IS NULL OR p_start IS NULL OR p_approved IS NULL THEN RETURN NULL; END IF;
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_row FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_row#>>'{clockOut,timestamp}','timestamp with time zone'),false)
 THEN RETURN NULL; END IF;
 v_in:=(v_row#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(v_row#>>'{clockOut,timestamp}')::timestamptz;
 IF NOT pg_catalog.isfinite(v_out) OR v_out<v_in THEN RETURN NULL; END IF;
 v_credited:=CASE WHEN pg_catalog.jsonb_typeof(v_row->'creditedMsOverride')='number'
  THEN (v_row->>'creditedMsOverride')::bigint
  ELSE private.tt_attendance_credited_ms(v_in,v_out) END;
 SELECT s.threshold_at INTO v_shift FROM private.tt_auto_clockout_sessions s
 WHERE s.record_id=p_id AND s.employee_id=p_owner AND s.clock_in_at=v_in
 ORDER BY s.updated_at DESC LIMIT 1;
 IF v_shift IS NOT NULL THEN
  v_regular:=LEAST(32400000::bigint,private.tt_attendance_credited_ms(v_in,v_shift));
 END IF;
 v_actual:=GREATEST(0,(v_credited-v_regular)/60000);
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_actual,
  'payableMinutes',LEAST(p_approved::bigint,v_actual));
END;
$function$;

-- 6. Board projection: honour a credited-duration override.
DO $projection_patch$
DECLARE d text;
 target constant text:='private.tt_auto_clockout_project(uuid,uuid,uuid,jsonb,bigint)';
 old constant text:='v_credited:=private.tt_attendance_credited_ms(v_projection.clock_in_at,v_clock_out);';
 replacement constant text:='v_credited:=CASE WHEN pg_catalog.jsonb_typeof(p_record->''creditedMsOverride'')=''number'' THEN (p_record->>''creditedMsOverride'')::bigint ELSE private.tt_attendance_credited_ms(v_projection.clock_in_at,v_clock_out) END;';
BEGIN
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 IF pg_catalog.strpos(d,'creditedMsOverride')>0 THEN RETURN; END IF;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Attendance projection baseline differs: %',target USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$projection_patch$;

REVOKE ALL ON FUNCTION private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_ot_start(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_session_ot_cutoff(uuid,uuid,timestamptz,timestamptz,integer) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_ot_auto_record_ledger(jsonb,jsonb,uuid,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_auto_clockout_project(uuid,uuid,uuid,jsonb,bigint) FROM PUBLIC,anon,authenticated,service_role;

COMMIT;
