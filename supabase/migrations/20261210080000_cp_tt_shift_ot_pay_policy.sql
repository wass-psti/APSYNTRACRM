-- CP-TT-SHIFT-OT-PAY-01 — TimeTracker shift start, OT start and paid OT (HR, 2026-12-10)
--
-- All times Philippine Time. A 9-hour shift = 9 paid hours + the 12:00–1:00 PM unpaid lunch.
--
-- Standard employees
--   clock-in at or before 6:00 AM -> paid shift 6:00 AM – 4:00 PM, OT starts 4:00 PM
--   clock-in 6:01 – 7:00 AM       -> paid shift 7:00 AM – 5:00 PM, OT starts 5:00 PM
--   clock-in 7:01 – 8:00 AM       -> paid shift 8:00 AM – 6:00 PM, OT starts 6:00 PM
--   (measured to the minute, as before: 8:00:59 is on time)
--   clock-in after 8:00 AM        -> late: paid from clock-in, shift ends 6:00 PM (late time
--                                    deducted), OT starts 6:00 PM
--   Time before the paid shift start is not paid. Work Duration counts from the paid start.
-- Next-day grace (Standard): only when the previous day's approved PAID OT totals 9 hours or
--   more (e.g. one request of 9h 30m). Then arrival up to 10:00 AM is on time: 9 paid hours from
--   clock-in, OT right after. After 10:00 AM it is late (shift ends 8:00 PM, late time deducted).
-- Extended: late after 10:00 AM is shown as "Late" but NOTHING is deducted: always 9 paid hours
--   from clock-in, OT right after.
-- Flexible: never late; 9 paid hours from clock-in, OT right after.
--
-- Paid OT: requested >= 4 hours -> requested minus a 30-minute break; under 4 hours -> as
--   requested. 4h -> 3h 30m paid, so 9h + 4h requested = 12h 30m Work Duration.
--   The request keeps its requested duration; attendance always uses the paid duration.
--
-- Changes
--   1. Recalculate existing logs that carry approved OT with the paid duration (moves their
--      clock-out), before any rule below changes. Backups and audit rows are written.
--   2. private.tt_ot_paid_minutes(requested).
--   3. Every place that turns approved OT into attendance time uses paid minutes:
--      scheduler OT minutes, bound entitlements, completed credit, grant/revoke adjustment.
--   4. Shift rules: tt_late_cutoff_minutes (grace needs >= 9h paid OT the day before),
--      tt_late_aware_threshold (4/5/6 PM shift end, Extended never shortened), tt_ot_start
--      (OT starts at the shift end; the old 6 PM gap no longer exists).
--   5. Work Duration from the paid shift start: tt_shift_credit_start + tt_apply_shift_credit,
--      applied when a log is closed (automatic clock-out, employee clock-out, admin past-date
--      log). Active sessions are re-evaluated by the scheduler.
--   6. Late-policy snapshot: grace days are those with >= 9h approved paid OT.
-- Stops if any patched function differs from the expected baseline.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='300s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_reconcile_completed_record(jsonb,uuid,integer,text,uuid,timestamptz,jsonb)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_bound_entitlements(uuid,uuid,uuid,timestamptz,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_request_completed_credit(jsonb,public.timetracker_ot_requests)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_start(uuid,uuid,timestamptz,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_process_auto_clockouts()') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_commit_attendance_raw_gps03(text,text,text,text,jsonb,text,jsonb)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_attendance_admin_create_historical(uuid,uuid,date,timestamptz,timestamptz,text,text,text,text,bigint,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_late_policy_snapshot(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_attendance_admin_sync_projection(uuid,uuid,uuid,jsonb,bigint)') IS NULL
 THEN RAISE EXCEPTION 'TimeTracker late-policy / OT ledger baseline required (CP-TT-LATE-POLICY-04, OT max 20h)'
  USING ERRCODE='55000'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy' USING ERRCODE='55P03'; END IF;
END;
$preflight$;

-- 2. Paid OT minutes (defined first: the recalculation below uses it).
CREATE OR REPLACE FUNCTION private.tt_ot_paid_minutes(p_requested integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=''
AS $f$
 SELECT CASE WHEN p_requested IS NULL THEN NULL
  WHEN p_requested>=240 THEN p_requested-30 ELSE p_requested END
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_paid_minutes(integer) FROM PUBLIC,anon,authenticated,service_role;

-- 1. Recalculate logs that already carry approved OT (runs on the previous rules, so the
--    recorded baselines are still verifiable).
DO $recalculate$
DECLARE
 s record; v_state jsonb; v_rows jsonb:='[]'::jsonb; v_rec jsonb; v_new jsonb; v_ledger jsonb;
 v_entry record; v_meta jsonb; v_owner uuid; v_in timestamptz; v_out timestamptz;
 v_base timestamptz; v_base_override jsonb; v_override jsonb; v_base_credit bigint; v_target bigint;
 v_new_out timestamptz; v_new_override jsonb; v_minutes bigint; v_paid integer; v_changed boolean;
 v_ok boolean; v_entitlements jsonb; v_next bigint; v_board uuid; v_count integer; v_review integer;
 v_now timestamptz:=pg_catalog.clock_timestamp(); v_changed_records jsonb;
 v_fmt constant text:='YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
BEGIN
 FOR s IN
  SELECT e.workspace_id,e.value,e.revision FROM public.module_state_entries e
  WHERE e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1'
   AND e.scope='shared' AND e.owner_key='*'
  FOR UPDATE
 LOOP
  v_state:=s.value::jsonb;
  IF pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN CONTINUE; END IF;
  v_rows:='[]'::jsonb; v_count:=0; v_review:=0; v_changed_records:='[]'::jsonb;
  FOR v_rec IN SELECT r FROM pg_catalog.jsonb_array_elements(v_state->'records') r LOOP
   v_new:=v_rec;
   BEGIN
    v_owner:=NULLIF(pg_catalog.substring(v_rec->>'ownerId','^cloud:(.+)$'),'')::uuid;
   EXCEPTION WHEN OTHERS THEN v_owner:=NULL; END;
   IF v_owner IS NOT NULL
    AND COALESCE(pg_catalog.pg_input_is_valid(v_rec#>>'{clockIn,timestamp}','timestamptz'),false)
    AND COALESCE(pg_catalog.pg_input_is_valid(v_rec#>>'{clockOut,timestamp}','timestamptz'),false) THEN
    v_in:=(v_rec#>>'{clockIn,timestamp}')::timestamptz;
    v_out:=(v_rec#>>'{clockOut,timestamp}')::timestamptz;
    -- An automatic OT closure from before the request ledger: rebuild its ledger first.
    IF (v_rec->'overtimeAdjustments' IS NULL OR v_rec->'overtimeAdjustments'='{}'::jsonb)
     AND v_rec#>>'{clockOut,reason}'='approved_overtime_ended' AND v_rec->>'id' ~* '^[0-9a-f-]{36}$' THEN
     SELECT COALESCE(pg_catalog.jsonb_object_agg(r.id::text,r.duration_minutes),'{}'::jsonb) INTO v_entitlements
     FROM public.timetracker_ot_requests r
     WHERE r.workspace_id=s.workspace_id AND r.owner_id=v_owner AND r.status='Approved'
      AND r.attendance_record_id=(v_rec->>'id')::uuid AND r.ot_policy IN ('duration-v1','manual-duration-v1');
     IF v_entitlements<>'{}'::jsonb THEN
      v_new:=private.tt_ot_auto_record_ledger(v_rec,v_entitlements,v_owner,v_now);
     END IF;
    END IF;
    v_ledger:=CASE WHEN pg_catalog.jsonb_typeof(v_new->'overtimeAdjustments')='object'
     THEN v_new->'overtimeAdjustments' ELSE '{}'::jsonb END;
    IF v_ledger<>'{}'::jsonb THEN
     v_override:=CASE WHEN pg_catalog.jsonb_typeof(v_new->'creditedMsOverride')='number'
      THEN v_new->'creditedMsOverride' ELSE 'null'::jsonb END;
     v_ok:=true; v_changed:=false; v_minutes:=0; v_base:=NULL; v_base_override:=NULL;
     FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) LOOP
      v_meta:=v_entry.value;
      IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'previousClockOutAt','timestamptz'),false)
       OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'extendedClockOutAt','timestamptz'),false)
       OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'minutes','integer'),false)
       OR (v_meta->>'extendedClockOutAt')::timestamptz IS DISTINCT FROM v_out
       OR COALESCE(v_meta->'expectedCreditedMsOverride','null'::jsonb) IS DISTINCT FROM v_override
       OR (v_base IS NOT NULL AND (v_base IS DISTINCT FROM (v_meta->>'previousClockOutAt')::timestamptz
        OR v_base_override IS DISTINCT FROM COALESCE(v_meta->'previousCreditedMsOverride','null'::jsonb))) THEN
       v_ok:=false; EXIT;
      END IF;
      v_base:=(v_meta->>'previousClockOutAt')::timestamptz;
      v_base_override:=COALESCE(v_meta->'previousCreditedMsOverride','null'::jsonb);
      IF v_meta ? 'paidPolicy' THEN
       v_paid:=(v_meta->>'minutes')::integer;          -- already on the paid policy
      ELSE
       v_paid:=private.tt_ot_paid_minutes((v_meta->>'minutes')::integer);
       v_changed:=v_changed OR v_paid<>(v_meta->>'minutes')::integer;
      END IF;
      v_minutes:=v_minutes+v_paid;
     END LOOP;
     IF NOT v_ok OR v_base IS NULL OR v_base<v_in OR v_base>v_out THEN
      v_review:=v_review+1;
      RAISE NOTICE 'OT pay recalculation skipped (log changed after OT; review by hand): workspace %, log %',
       s.workspace_id,v_rec->>'id';
      v_new:=v_rec;
     ELSIF v_changed THEN
      v_base_credit:=CASE WHEN pg_catalog.jsonb_typeof(v_base_override)='number'
       THEN (v_base_override#>>'{}')::bigint ELSE private.tt_attendance_credited_ms(v_in,v_base) END;
      v_target:=LEAST(v_base_credit,32400000::bigint)+v_minutes*60000;
      v_new_out:=v_base; v_new_override:=v_base_override;
      IF v_target>v_base_credit THEN
       v_new_out:=GREATEST(v_base,private.tt_attendance_instant_for_credit(v_in,v_target));
       v_new_override:=CASE WHEN pg_catalog.jsonb_typeof(v_base_override)='number'
        THEN pg_catalog.to_jsonb(v_target) ELSE 'null'::jsonb END;
      END IF;
      SELECT pg_catalog.jsonb_object_agg(e.key,e.value||pg_catalog.jsonb_build_object(
        'minutes',CASE WHEN e.value ? 'paidPolicy' THEN (e.value->>'minutes')::integer
         ELSE private.tt_ot_paid_minutes((e.value->>'minutes')::integer) END,
        'requestedMinutes',COALESCE((e.value->>'requestedMinutes')::integer,(e.value->>'minutes')::integer),
        'paidPolicy','CP-TT-SHIFT-OT-PAY-01',
        'extendedClockOutAt',pg_catalog.to_char(v_new_out AT TIME ZONE 'UTC',v_fmt),
        'expectedCreditedMsOverride',v_new_override))
      INTO v_ledger FROM pg_catalog.jsonb_each(v_ledger) e;
      v_new:=pg_catalog.jsonb_set(v_new,'{clockOut,timestamp}',
        pg_catalog.to_jsonb(pg_catalog.to_char(v_new_out AT TIME ZONE 'UTC',v_fmt)),true)
       ||pg_catalog.jsonb_build_object('overtimeAdjustments',v_ledger,
        'updatedAt',pg_catalog.to_char(v_now AT TIME ZONE 'UTC',v_fmt));
      IF v_new_override='null'::jsonb THEN v_new:=v_new-'creditedMsOverride';
      ELSE v_new:=v_new||pg_catalog.jsonb_build_object('creditedMsOverride',v_new_override); END IF;
      v_count:=v_count+1;
      v_changed_records:=v_changed_records||pg_catalog.jsonb_build_array(
       pg_catalog.jsonb_build_object('before',v_rec,'after',v_new,'owner',v_owner));
     ELSE
      v_new:=v_rec;                                     -- nothing at or above 4 hours
     END IF;
    END IF;
   END IF;
   v_rows:=v_rows||pg_catalog.jsonb_build_array(v_new);
  END LOOP;
  IF v_count=0 THEN
   IF v_review>0 THEN RAISE NOTICE 'Workspace %: % log(s) need manual OT pay review',s.workspace_id,v_review; END IF;
   CONTINUE;
  END IF;
  v_state:=pg_catalog.jsonb_set(v_state,'{records}',v_rows,true);
  IF NOT COALESCE(public.module_state_invariants_valid('time-tracker','timetracker.attendance.v1',v_state::text),false) THEN
   RAISE EXCEPTION 'OT pay recalculation violates attendance invariants (workspace %)',s.workspace_id USING ERRCODE='23514';
  END IF;
  INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by,updated_at)
  VALUES(s.workspace_id,'time-tracker','timetracker.attendance.v1.backup','shared','*',s.value,1,NULL,v_now)
  ON CONFLICT ON CONSTRAINT module_state_entries_pkey DO UPDATE
  SET value=EXCLUDED.value,revision=public.module_state_entries.revision+1,updated_at=v_now;
  UPDATE public.module_state_entries SET value=v_state::text,revision=revision+1,updated_at=v_now
  WHERE workspace_id=s.workspace_id AND module_id='time-tracker' AND state_key='timetracker.attendance.v1'
   AND scope='shared' AND owner_key='*'
  RETURNING revision INTO v_next;
  IF v_next IS NULL OR v_next<=s.revision THEN
   RAISE EXCEPTION 'Attendance revision did not advance during OT pay recalculation' USING ERRCODE='55000'; END IF;
  FOR v_entry IN SELECT ord,value FROM pg_catalog.jsonb_array_elements(v_changed_records) WITH ORDINALITY x(value,ord) LOOP
   SELECT a.board_id INTO v_board FROM private.tt_auto_clockout_sessions a
   WHERE a.workspace_id=s.workspace_id ORDER BY (a.record_id::text=v_entry.value#>>'{after,id}') DESC,a.updated_at DESC LIMIT 1;
   IF v_board IS NULL THEN
    SELECT b.id INTO v_board FROM public.work_boards b
    WHERE b.workspace_id=s.workspace_id AND b.description LIKE '[APSYNTRA:MODULE:timetracker:v1]%' LIMIT 1;
   END IF;
   IF v_board IS NULL THEN
    RAISE NOTICE 'No TimeTracker board for workspace %: audit/projection skipped',s.workspace_id; CONTINUE; END IF;
   INSERT INTO private.tt_attendance_admin_audit(workspace_id,board_id,actor_id,action,record_ids,
    base_revision,committed_revision,before_records,after_records,reason,committed_at)
   VALUES(s.workspace_id,v_board,(v_entry.value->>'owner')::uuid,'edit',ARRAY[v_entry.value#>>'{after,id}'],
    s.revision,v_next,pg_catalog.jsonb_build_array(v_entry.value->'before'),
    pg_catalog.jsonb_build_array(v_entry.value->'after'),
    'System recalculation: paid OT = requested minus a 30-minute break for requests of 4 hours or more (CP-TT-SHIFT-OT-PAY-01)',v_now);
   BEGIN
    PERFORM private.tt_attendance_admin_sync_projection(v_board,s.workspace_id,(v_entry.value->>'owner')::uuid,
     v_entry.value->'after',v_next);
   EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Board projection not refreshed for log % (%): it refreshes on the next change',
     v_entry.value#>>'{after,id}',SQLERRM;
   END;
  END LOOP;
  RAISE NOTICE 'Workspace %: OT pay recalculated on % log(s); % need manual review',s.workspace_id,v_count,v_review;
 END LOOP;
END;
$recalculate$;

-- 3. Attendance time from approved OT uses paid minutes.
DO $paid_patch$
DECLARE d text; old text; new text; target text;
BEGIN
 target:='private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:='v_total:=v_total+v_req.duration_minutes;';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'v_total:=v_total+private.tt_ot_paid_minutes(v_req.duration_minutes);');

 target:='private.tt_ot_bound_entitlements(uuid,uuid,uuid,timestamptz,uuid)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:='pg_catalog.jsonb_object_agg(r.id::text,r.duration_minutes)';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'pg_catalog.jsonb_object_agg(r.id::text,private.tt_ot_paid_minutes(r.duration_minutes))');

 target:='private.tt_ot_request_completed_credit(jsonb,public.timetracker_ot_requests)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,'p_request.duration_minutes'))<>3
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,'sum(r.duration_minutes)'))<>2 THEN
  RAISE EXCEPTION 'Baseline differs: %',target USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,'p_request.duration_minutes','private.tt_ot_paid_minutes(p_request.duration_minutes)');
 EXECUTE pg_catalog.replace(d,'sum(r.duration_minutes)','sum(private.tt_ot_paid_minutes(r.duration_minutes))');

 -- Every grant/revoke caller passes the requested duration; convert once, here.
 target:='private.tt_ot_reconcile_completed_record(jsonb,uuid,integer,text,uuid,timestamptz,jsonb)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:='pg_catalog.jsonb_build_object(''ledgerVersion'',2,''mode'',''extended'',';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'pg_catalog.jsonb_build_object(''ledgerVersion'',2,''paidPolicy'',''CP-TT-SHIFT-OT-PAY-01'',''mode'',''extended'',');

 target:='private.tt_ot_auto_record_ledger(jsonb,jsonb,uuid,timestamptz)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:='''ledgerVersion'',2,''requestId'',v_entry.key';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'''ledgerVersion'',2,''paidPolicy'',''CP-TT-SHIFT-OT-PAY-01'',''requestId'',v_entry.key');

 target:='private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:=E'  RAISE EXCEPTION ''Invalid overtime attendance adjustment'' USING ERRCODE=''22023'';\n END IF;\n';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 OR pg_catalog.strpos(d,'tt_ot_paid_minutes')>0 THEN
  RAISE EXCEPTION 'Baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,old||E' -- CP-TT-SHIFT-OT-PAY-01: attendance uses the paid duration.\n p_minutes:=private.tt_ot_paid_minutes(p_minutes);\n');
END;
$paid_patch$;

-- 4. Shift rules.
CREATE OR REPLACE FUNCTION private.tt_late_cutoff_minutes(p_workspace uuid,p_user uuid,p_clock_in timestamptz)
RETURNS integer LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_rule text:=private.tt_late_rule(p_workspace,p_user);
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
BEGIN
 IF v_rule='flexible' THEN RETURN NULL; END IF;
 IF v_rule='extended' THEN RETURN 600; END IF;
 -- Grace: 9 hours or more of approved PAID OT on the previous day.
 IF COALESCE((SELECT sum(private.tt_ot_paid_minutes(r.duration_minutes))
   FROM public.timetracker_ot_requests r
   WHERE r.workspace_id=p_workspace AND r.owner_id=p_user AND r.ot_date=v_day-1
    AND r.status='Approved' AND r.duration_minutes IS NOT NULL),0)>=540 THEN
  RETURN 600;
 END IF;
 RETURN 480;
END;
$f$;

-- Paid shift start for a clock-in: Standard arrivals by 8:00 AM snap to 6/7/8 AM.
CREATE OR REPLACE FUNCTION private.tt_shift_credit_start(p_workspace uuid,p_user uuid,p_clock_in timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_local timestamp; v_minute integer; v_start integer;
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in) THEN RETURN p_clock_in; END IF;
 IF private.tt_late_rule(p_workspace,p_user) IS DISTINCT FROM 'standard' THEN RETURN p_clock_in; END IF;
 v_local:=p_clock_in AT TIME ZONE 'Asia/Manila';
 v_minute:=EXTRACT(hour FROM v_local)::integer*60+EXTRACT(minute FROM v_local)::integer;
 IF v_minute>480 THEN RETURN p_clock_in; END IF;
 v_start:=CASE WHEN v_minute<=360 THEN 360 WHEN v_minute<=420 THEN 420 ELSE 480 END;
 RETURN (v_local::date+pg_catalog.make_interval(mins=>v_start)) AT TIME ZONE 'Asia/Manila';
END;
$f$;

-- Regular shift end. Idempotent for the session trigger.
CREATE OR REPLACE FUNCTION private.tt_late_aware_threshold(p_workspace uuid,p_user uuid,p_clock_in timestamptz,p_nine_hour timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_rule text; v_cut integer; v_local timestamp; v_minute integer; v_start timestamptz;
BEGIN
 IF p_clock_in IS NULL OR p_nine_hour IS NULL THEN RETURN p_nine_hour; END IF;
 v_rule:=private.tt_late_rule(p_workspace,p_user);
 -- Extended (late is shown, never deducted) and Flexible: 9 paid hours from clock-in.
 IF v_rule IS DISTINCT FROM 'standard' THEN RETURN p_nine_hour; END IF;
 v_cut:=private.tt_late_cutoff_minutes(p_workspace,p_user,p_clock_in);
 v_local:=p_clock_in AT TIME ZONE 'Asia/Manila';
 v_minute:=EXTRACT(hour FROM v_local)::integer*60+EXTRACT(minute FROM v_local)::integer;
 IF v_minute<=480 THEN
  -- 6:00 -> 4 PM, 7:00 -> 5 PM, 8:00 -> 6 PM (9 paid hours + lunch).
  v_start:=private.tt_shift_credit_start(p_workspace,p_user,p_clock_in);
  RETURN v_start+INTERVAL '10 hours';
 END IF;
 IF v_minute<=v_cut OR v_minute>=v_cut+600 THEN RETURN p_nine_hour; END IF;
 RETURN LEAST(p_nine_hour,(v_local::date+pg_catalog.make_interval(mins=>v_cut+600)) AT TIME ZONE 'Asia/Manila');
END;
$f$;

-- OT starts when the regular shift ends, for every rule.
CREATE OR REPLACE FUNCTION private.tt_ot_start(p_workspace uuid,p_user uuid,p_clock_in timestamptz,p_shift_end timestamptz)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path=''
AS $f$ SELECT p_shift_end $f$;

-- 5. Work Duration from the paid shift start, for a log being closed.
CREATE OR REPLACE FUNCTION private.tt_apply_shift_credit(p_workspace uuid,p_user uuid,p_record jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_in timestamptz; v_out timestamptz; v_start timestamptz; v_override bigint;
 v_ledger jsonb; v_entry record; v_new_ledger jsonb:='{}'::jsonb;
BEGIN
 IF p_record IS NULL OR p_workspace IS NULL OR p_user IS NULL
  OR p_record->'clockOut' IS NULL OR p_record->'clockOut'='null'::jsonb
  OR pg_catalog.jsonb_typeof(p_record->'creditedMsOverride')='number'
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockIn,timestamp}','timestamptz'),false)
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockOut,timestamp}','timestamptz'),false) THEN
  RETURN p_record; END IF;
 v_in:=(p_record#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(p_record#>>'{clockOut,timestamp}')::timestamptz;
 v_start:=private.tt_shift_credit_start(p_workspace,p_user,v_in);
 -- The paid start may also be a few seconds BEFORE clock-in (8:00:59 counts as 8:00).
 IF v_start IS NULL OR v_start=v_in OR v_out<v_in THEN RETURN p_record; END IF;
 v_override:=CASE WHEN v_out<=v_start THEN 0 ELSE private.tt_attendance_credited_ms(v_start,v_out) END;
 v_ledger:=CASE WHEN pg_catalog.jsonb_typeof(p_record->'overtimeAdjustments')='object'
  THEN p_record->'overtimeAdjustments' ELSE '{}'::jsonb END;
 -- Keep the OT ledger verifiable: its baseline and result now carry the paid-start credit.
 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) LOOP
  IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_entry.value->>'previousClockOutAt','timestamptz'),false) THEN
   RETURN p_record; END IF;
  v_new_ledger:=v_new_ledger||pg_catalog.jsonb_build_object(v_entry.key,v_entry.value||pg_catalog.jsonb_build_object(
   'previousCreditedMsOverride',CASE WHEN (v_entry.value->>'previousClockOutAt')::timestamptz<=v_start THEN 0
    ELSE private.tt_attendance_credited_ms(v_start,(v_entry.value->>'previousClockOutAt')::timestamptz) END,
   'expectedCreditedMsOverride',v_override));
 END LOOP;
 RETURN p_record||pg_catalog.jsonb_build_object('creditedMsOverride',v_override)
  ||CASE WHEN v_new_ledger='{}'::jsonb THEN '{}'::jsonb
   ELSE pg_catalog.jsonb_build_object('overtimeAdjustments',v_new_ledger) END;
END;
$f$;

DO $close_patch$
DECLARE d text; old text; target text;
BEGIN
 -- Automatic clock-out (with or without OT).
 target:='private.tt_process_auto_clockouts()';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:=E'          v_session.employee_id,v_now);\n';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 OR pg_catalog.strpos(d,'tt_ot_auto_record_ledger')=0
  OR pg_catalog.strpos(d,'tt_apply_shift_credit')>0 THEN
  RAISE EXCEPTION 'Auto clock-out scheduler baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,old||E'        v_record:=private.tt_apply_shift_credit(v_session.workspace_id,v_session.employee_id,v_record);\n');

 -- Employee clock-out.
 target:='public.timetracker_commit_attendance_raw_gps03(text,text,text,text,jsonb,text,jsonb)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:=E'      case when elem->>''id''=active_id then\n        (\n          elem\n';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,E'        )\n      else elem end'))<>2 THEN
  RAISE EXCEPTION 'Attendance write baseline differs: %',target USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E'      case when elem->>''id''=active_id then\n        private.tt_apply_shift_credit(ws,caller,(\n          elem\n');
 EXECUTE pg_catalog.replace(d,E'        )\n      else elem end',E'        ))\n      else elem end');

 -- Admin past-date log: "standard" clock-out follows the shift rule; credit from the paid start.
 target:='public.timetracker_attendance_admin_create_historical(uuid,uuid,date,timestamptz,timestamptz,text,text,text,text,bigint,uuid)';
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:='  v_clock_out_at:=private.tt_auto_clockout_threshold(p_clock_in_at);';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,E'\n v_state:=pg_catalog.jsonb_set(v_state,''{records}'','))<>2 THEN
  RAISE EXCEPTION 'Historical attendance baseline differs: %',target USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,'  v_clock_out_at:=private.tt_late_aware_threshold(v_ws,p_employee_id,p_clock_in_at,private.tt_auto_clockout_threshold(p_clock_in_at));');
 EXECUTE pg_catalog.replace(d,E'\n v_state:=pg_catalog.jsonb_set(v_state,''{records}'',',
  E'\n v_record:=private.tt_apply_shift_credit(v_ws,p_employee_id,v_record);\n v_state:=pg_catalog.jsonb_set(v_state,''{records}'',');
END;
$close_patch$;

-- 6. Late-policy snapshot: grace days need >= 9h approved paid OT.
DO $snapshot_patch$
DECLARE d text; old text; target constant text:='public.timetracker_late_policy_snapshot(uuid)';
BEGIN
 d:=pg_catalog.pg_get_functiondef(target::regprocedure);
 old:=E'  ''otDays'',coalesce((SELECT jsonb_agg(DISTINCT jsonb_build_object(''userId'',r.owner_id,''date'',r.ot_date))\n'
  ||E'   FROM public.timetracker_ot_requests r\n'
  ||E'   WHERE r.workspace_id=v_ws AND r.status=''Approved'' AND r.ot_date>=(now() AT TIME ZONE ''Asia/Manila'')::date-400\n'
  ||E'     AND (v_all OR r.owner_id=v_actor)),''[]''::jsonb));';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Late policy snapshot baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,
  E'  ''otDays'',coalesce((SELECT jsonb_agg(jsonb_build_object(''userId'',g.owner_id,''date'',g.ot_date))\n'
  ||E'   FROM (SELECT r.owner_id,r.ot_date FROM public.timetracker_ot_requests r\n'
  ||E'    WHERE r.workspace_id=v_ws AND r.status=''Approved'' AND r.duration_minutes IS NOT NULL\n'
  ||E'     AND r.ot_date>=(now() AT TIME ZONE ''Asia/Manila'')::date-400 AND (v_all OR r.owner_id=v_actor)\n'
  ||E'    GROUP BY r.owner_id,r.ot_date HAVING sum(private.tt_ot_paid_minutes(r.duration_minutes))>=540) g),''[]''::jsonb));');
END;
$snapshot_patch$;

-- Open sessions re-evaluate their OT end with paid minutes on the next scheduler run.
UPDATE private.tt_auto_clockout_sessions SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,updated_at=pg_catalog.clock_timestamp()
WHERE status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR');

REVOKE ALL ON FUNCTION private.tt_late_cutoff_minutes(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_shift_credit_start(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_ot_start(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_apply_shift_credit(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean) FROM PUBLIC,anon,authenticated;

DO $postflight$
BEGIN
 IF private.tt_ot_paid_minutes(239)<>239 OR private.tt_ot_paid_minutes(240)<>210 OR private.tt_ot_paid_minutes(570)<>540
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure),'tt_apply_shift_credit')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_commit_attendance_raw_gps03(text,text,text,text,jsonb,text,jsonb)'::regprocedure),'tt_apply_shift_credit')=0
 THEN RAISE EXCEPTION 'CP-TT-SHIFT-OT-PAY-01 incomplete' USING ERRCODE='55000'; END IF;
END;
$postflight$;

COMMIT;
