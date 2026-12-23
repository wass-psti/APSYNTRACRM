-- CP-TT-LATE-POLICY-03 — approved OT is added to the late-adjusted shift
--
-- HR decision (2026-12-08): work duration = 9 regular hours - late minutes
-- + approved OT minutes. OT has no fixed start time.
--
--   On time 08:00, 60 min OT  -> 9h + 1h   = 10:00 credited, out 19:00
--   Late    08:24, 60 min OT  -> 8:36 + 1h =  9:36 credited, out 19:00
--   Late    08:52, 90 min OT  -> 8:08 + 1:30 = 9:38 credited, out 19:30
--
-- Before this change OT was added to 9 credited hours counted from clock-in,
-- so the late minutes were paid back by OT (08:24 + 60 min -> 19:24).
--
-- Changes:
--   1. tt_duration_ot_cutoff adds OT to the credited time of the session's own
--      shift (clock-in -> stored threshold). For a 9-hour threshold (on time,
--      Flexible, OJT interns) the result is identical to before.
--   2. tt_ot_auto_record_ledger recognises the late shift end as the OT base,
--      so the OT ledger is still written for late employees.
--   3. tt_duration_ot_completed_credit measures actual OT beyond the session's
--      own shift instead of beyond 9 hours.
-- OT approved after clock-out (tt_ot_reconcile_completed_record) already uses
-- min(credited, 9h) + OT and is unchanged.

BEGIN;

-- 1. Cumulative duration cutoff from the session's own shift.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_cutoff(p_clock_in timestamptz,p_threshold timestamptz,p_minutes integer)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
SET search_path=''
AS $function$
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in)
  OR p_threshold IS NULL OR NOT pg_catalog.isfinite(p_threshold)
  OR p_minutes IS NULL OR p_minutes<0 THEN
  RAISE EXCEPTION 'Invalid cumulative duration cutoff inputs' USING ERRCODE='22023'; END IF;
 IF p_minutes=0 THEN RETURN p_threshold; END IF;
 -- Regular credit = credited time of this shift (9h, or 9h minus late minutes).
 RETURN private.tt_attendance_instant_for_credit(p_clock_in,
  LEAST(private.tt_attendance_credited_ms(p_clock_in,p_threshold),32400000::bigint)
  +p_minutes::bigint*60000);
END;
$function$;

-- 2. OT ledger: base is the 9-hour threshold or the late 6:00 PM shift end.
CREATE OR REPLACE FUNCTION private.tt_ot_auto_record_ledger(p_record jsonb,p_entitlements jsonb,p_actor uuid,p_now timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path=''
AS $function$
DECLARE v_in timestamptz; v_out timestamptz; v_base timestamptz; v_late timestamptz; v_local timestamp;
 v_minutes bigint; v_entry record; v_ledger jsonb:='{}'::jsonb;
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
 v_base:=private.tt_auto_clockout_threshold(v_in);
 IF private.tt_duration_ot_cutoff(v_in,v_base,v_minutes::integer) IS DISTINCT FROM v_out THEN
  -- Late session: the shift ended at 6:00 PM (CP-TT-LATE-POLICY-01).
  v_local:=v_in AT TIME ZONE 'Asia/Manila';
  v_late:=(v_local::date+TIME '18:00') AT TIME ZONE 'Asia/Manila';
  IF v_late>=v_base OR v_late<=v_in
   OR private.tt_duration_ot_cutoff(v_in,v_late,v_minutes::integer) IS DISTINCT FROM v_out THEN
   RETURN p_record;
  END IF;
  v_base:=v_late;
 END IF;
 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(p_entitlements) LOOP
  v_ledger:=v_ledger||pg_catalog.jsonb_build_object(v_entry.key,pg_catalog.jsonb_build_object(
   'ledgerVersion',2,'requestId',v_entry.key,'minutes',v_entry.value,'mode','extended',
   'appliedAt',p_now,'appliedBy',p_actor::text,
   'previousClockOutAt',pg_catalog.to_char(v_base AT TIME ZONE 'UTC',v_fmt),
   'previousCreditedMsOverride','null'::jsonb,
   'extendedClockOutAt',pg_catalog.to_char(v_out AT TIME ZONE 'UTC',v_fmt),
   'expectedCreditedMsOverride','null'::jsonb));
 END LOOP;
 RETURN p_record||pg_catalog.jsonb_build_object('overtimeAdjustments',v_ledger);
END;
$function$;

-- 3. Actual OT = credited time beyond the session's own shift.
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
 -- Regular part of this session: 9h, or 9h minus late minutes (stored threshold).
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

REVOKE ALL ON FUNCTION private.tt_duration_ot_cutoff(timestamptz,timestamptz,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_ot_auto_record_ledger(jsonb,jsonb,uuid,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz) FROM PUBLIC,anon,authenticated;

-- Open sessions keep their stored OT end; recompute it once so today's OT
-- shifts follow the new rule (the scheduler stores it again on its next run).
UPDATE private.tt_auto_clockout_sessions
SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,updated_at=pg_catalog.clock_timestamp()
WHERE status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
  AND overtime_cutoff_at IS NOT NULL;

COMMIT;
