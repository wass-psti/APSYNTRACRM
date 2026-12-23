-- CP-TT-OT-NO-CUTOFF-01: overtime filing without a shift-end cutoff, and approved
-- overtime that always reaches the matching attendance log.
--
--  * Employees may file duration OT at any time of day, for the past 30 days
--    through the next 7 days. The "file before the regular shift ends" cutoff
--    and the "approve before the nine-hour threshold" cutoff are removed.
--  * Approval matches the employee and Philippine work date. When more than one
--    log exists for that date, the ACTIVE log is preferred, otherwise the latest.
--     - Active log: the request is bound to the log and the server auto clock-out
--       moves from the nine-credited-hour mark to nine hours + approved OT
--       (e.g. 07:00 clock-in + 3h OT => 20:00 instead of 17:00).
--     - Completed log: the approved OT is added to the log. A log closed by the
--       nine-hour auto clock-out whose extended end is still in the future is
--       reopened and closed by the scheduler at the extended end; otherwise the
--       clock-out is moved to the extended end.
--  * Rejection adds nothing and the nine-hour auto clock-out stays in force.
--    Rejecting a previously approved request deducts the overtime from a
--    completed log; an active log stops at the nine-hour mark again.
--
-- Forward-only. Preserves locks, activation epochs, audit history, projection,
-- reviewer scope and Bootstrap self-review parity.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_submit_duration(uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_interval(uuid,date,time,time,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_decide_duration(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamp with time zone,text)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_process_auto_clockouts()') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamp with time zone,timestamp with time zone,jsonb)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamp with time zone,integer,timestamp with time zone)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_duration_ot_matching_records(jsonb,uuid,date)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_attendance_credited_ms(timestamp with time zone,timestamp with time zone)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_attendance_admin_sync_projection(uuid,uuid,uuid,jsonb,bigint)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_interval_conflicts(uuid,uuid,date,timestamp with time zone,timestamp with time zone,uuid)') IS NULL
  OR pg_catalog.to_regclass('private.tt_auto_clockout_sessions') IS NULL
  OR pg_catalog.to_regclass('private.tt_auto_clockout_config') IS NULL
  OR pg_catalog.to_regclass('private.tt_attendance_admin_audit') IS NULL
  OR pg_catalog.to_regclass('public.timetracker_ot_requests') IS NULL THEN
  RAISE EXCEPTION 'OT no-cutoff prerequisites missing' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regprocedure('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)') IS NOT NULL THEN
  RAISE EXCEPTION 'OT attendance adjustment already exists; inspect before replay' USING ERRCODE='55000';
 END IF;
 -- Serialize with the auto clock-out worker and operator controls.
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy; retry migration after worker exits' USING ERRCODE='55P03';
 END IF;
END;
$preflight$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Earliest instant after p_in whose credited (lunch-excluded) duration reaches
-- p_target_ms. Same authoritative lunch policy as the nine-hour threshold.
CREATE FUNCTION private.tt_attendance_instant_for_credit(p_in timestamptz,p_target_ms bigint)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE lo integer:=0; hi integer:=172800000; mid integer;
BEGIN
 IF p_in IS NULL OR NOT pg_catalog.isfinite(p_in) OR p_target_ms IS NULL OR p_target_ms<0 THEN
  RAISE EXCEPTION 'Invalid credited-duration target' USING ERRCODE='22023';
 END IF;
 IF p_target_ms=0 THEN RETURN p_in; END IF;
 IF private.tt_attendance_credited_ms(p_in,p_in+hi*INTERVAL '1 millisecond')<p_target_ms THEN
  RAISE EXCEPTION 'Credited-duration target outside the supported 48-hour window' USING ERRCODE='22023';
 END IF;
 WHILE lo<hi LOOP
  mid:=lo+(hi-lo)/2;
  IF private.tt_attendance_credited_ms(p_in,p_in+mid*INTERVAL '1 millisecond')>=p_target_ms
  THEN hi:=mid; ELSE lo:=mid+1; END IF;
 END LOOP;
 RETURN p_in+lo*INTERVAL '1 millisecond';
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_attendance_instant_for_credit(timestamptz,bigint)
 FROM PUBLIC,anon,authenticated,service_role;

-- One attendance log for an employee and Philippine work date. When several
-- logs share the date, the active log wins; otherwise the latest clock-in.
CREATE FUNCTION private.tt_ot_select_attendance_record(p_state jsonb,p_owner uuid,p_day date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 SELECT r FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE COALESCE(r->>'id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 ORDER BY (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb) DESC,
  (r#>>'{clockIn,timestamp}')::timestamptz DESC
 LIMIT 1;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_select_attendance_record(jsonb,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;

-- Adds approved OT to, or removes revoked OT from, a COMPLETED attendance log.
-- Active logs are governed by the auto clock-out worker and are only reported.
-- Callers must already hold the employee attendance advisory lock.
CREATE FUNCTION private.tt_ot_attendance_adjust(
 p_ws uuid,p_board uuid,p_actor uuid,p_owner uuid,p_request_id uuid,
 p_ot_date date,p_minutes integer,p_record_id uuid,p_mode text,p_allow_reopen boolean)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_fmt constant text:='YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
 v_now timestamptz:=pg_catalog.clock_timestamp();
 v_current text; v_rev bigint; v_next bigint; v_state jsonb; v_rows jsonb;
 v_before jsonb; v_after jsonb; v_clock_out jsonb;
 v_in timestamptz; v_out timestamptz; v_new_out timestamptz;
 v_credit bigint; v_target bigint; v_override jsonb;
 v_adjustments jsonb; v_meta jsonb; v_key text:=p_request_id::text;
 v_epoch uuid; v_activated timestamptz; v_reopen boolean:=false;
 v_action text; v_reason text;
BEGIN
 IF p_ws IS NULL OR p_board IS NULL OR p_actor IS NULL OR p_owner IS NULL OR p_request_id IS NULL
  OR p_minutes IS NULL OR p_minutes NOT BETWEEN 30 AND 360
  OR p_mode IS NULL OR p_mode NOT IN ('grant','revoke') THEN
  RAISE EXCEPTION 'Invalid overtime attendance adjustment' USING ERRCODE='22023';
 END IF;

 SELECT e.value,e.revision INTO v_current,v_rev FROM public.module_state_entries e
 WHERE e.workspace_id=p_ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
 FOR UPDATE;
 IF NOT FOUND THEN
  RETURN pg_catalog.jsonb_build_object('action','none','reason','attendance_unavailable');
 END IF;
 v_state:=v_current::jsonb;
 IF pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Canonical attendance unavailable' USING ERRCODE='55000';
 END IF;

 -- Locate the log: an exact earlier adjustment first, then the bound log,
 -- then the employee/date match (active preferred).
 IF p_mode='revoke' THEN
  SELECT r INTO v_before FROM pg_catalog.jsonb_array_elements(v_state->'records') r
  WHERE r->>'ownerId'='cloud:'||p_owner::text
   AND pg_catalog.jsonb_typeof(r->'overtimeAdjustments')='object'
   AND (r->'overtimeAdjustments') ? v_key
  LIMIT 1;
 END IF;
 IF v_before IS NULL AND p_record_id IS NOT NULL THEN
  SELECT r INTO v_before FROM pg_catalog.jsonb_array_elements(v_state->'records') r
  WHERE r->>'id'=p_record_id::text AND r->>'ownerId'='cloud:'||p_owner::text
  LIMIT 1;
 END IF;
 IF v_before IS NULL AND p_record_id IS NULL THEN
  v_before:=private.tt_ot_select_attendance_record(v_state,p_owner,p_ot_date);
 END IF;
 IF v_before IS NULL THEN
  RETURN pg_catalog.jsonb_build_object('action','none','reason','no_matching_attendance');
 END IF;

 v_adjustments:=CASE WHEN pg_catalog.jsonb_typeof(v_before->'overtimeAdjustments')='object'
  THEN v_before->'overtimeAdjustments' ELSE '{}'::jsonb END;
 v_meta:=v_adjustments->v_key;

 -- Active session: the worker extends (or, after revocation, caps) the
 -- automatic clock-out. Drop any stale adjustment marker for this request.
 IF v_before->'clockOut' IS NULL OR v_before->'clockOut'='null'::jsonb THEN
  IF v_meta IS NULL THEN
   RETURN pg_catalog.jsonb_build_object('action','monitor','recordId',v_before->>'id');
  END IF;
  v_after:=v_before||pg_catalog.jsonb_build_object('overtimeAdjustments',v_adjustments-v_key);
  IF v_after->'overtimeAdjustments'='{}'::jsonb THEN v_after:=v_after-'overtimeAdjustments'; END IF;
  v_action:='monitor';
 ELSE
  IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_before#>>'{clockIn,timestamp}','timestamp with time zone'),false)
   OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_before#>>'{clockOut,timestamp}','timestamp with time zone'),false) THEN
   RETURN pg_catalog.jsonb_build_object('action','none','reason','invalid_attendance_times','recordId',v_before->>'id');
  END IF;
  v_in:=(v_before#>>'{clockIn,timestamp}')::timestamptz;
  v_out:=(v_before#>>'{clockOut,timestamp}')::timestamptz;
  IF v_out<v_in THEN
   RETURN pg_catalog.jsonb_build_object('action','none','reason','invalid_attendance_times','recordId',v_before->>'id');
  END IF;
  v_override:=CASE WHEN pg_catalog.jsonb_typeof(v_before->'creditedMsOverride')='number'
   THEN v_before->'creditedMsOverride' END;
  v_credit:=COALESCE((v_override#>>'{}')::bigint,private.tt_attendance_credited_ms(v_in,v_out));
  v_clock_out:=v_before->'clockOut';

  IF p_mode='grant' THEN
   -- Idempotent: the same request already extended this exact clock-out.
   IF v_meta IS NOT NULL AND v_meta->>'mode'='extended'
    AND COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'extendedClockOutAt','timestamp with time zone'),false)
    AND (v_meta->>'extendedClockOutAt')::timestamptz=v_out THEN
    RETURN pg_catalog.jsonb_build_object('action','none','reason','already_applied','recordId',v_before->>'id');
   END IF;
   -- Approved OT replaces any unapproved time beyond the regular nine hours;
   -- a log is never shortened by an approval.
   v_target:=LEAST(v_credit,32400000::bigint)+p_minutes::bigint*60000;
   v_new_out:=private.tt_attendance_instant_for_credit(v_in,v_target);
   IF v_new_out<=v_out AND v_override IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('action','none','reason','already_covered','recordId',v_before->>'id');
   END IF;
   v_new_out:=GREATEST(v_new_out,v_out);

   -- A nine-hour automatic clock-out whose extended end is still ahead is
   -- reopened so the scheduler closes it at nine hours + approved OT.
   IF p_allow_reopen AND v_new_out>v_now
    AND v_clock_out->'automatic'='true'::jsonb
    AND v_clock_out->>'reason'='nine_hour_threshold_grace_expired'
    AND private.tt_auto_clockout_mode() IS NOT DISTINCT FROM 'active'
    AND NOT EXISTS (
     SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
     WHERE r->>'ownerId'='cloud:'||p_owner::text AND r->>'id'<>v_before->>'id'
      AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN
    SELECT c.activation_epoch,c.activated_at INTO v_epoch,v_activated
    FROM private.tt_auto_clockout_config c WHERE c.config_key='default';
    v_reopen:=v_epoch IS NOT NULL AND EXISTS (
     SELECT 1 FROM private.tt_auto_clockout_sessions s
     WHERE s.workspace_id=p_ws AND s.board_id=p_board AND s.employee_id=p_owner
      AND s.record_id::text=v_before->>'id' AND s.status='COMPLETED'
      AND s.enrollment_epoch=v_epoch AND s.enrollment_clock_in_at>=v_activated);
   END IF;

   v_meta:=pg_catalog.jsonb_build_object(
    'requestId',v_key,'minutes',p_minutes,'mode',CASE WHEN v_reopen THEN 'reopened' ELSE 'extended' END,
    'appliedAt',pg_catalog.to_char(v_now AT TIME ZONE 'UTC',v_fmt),'appliedBy',p_actor::text,
    'previousClockOutAt',pg_catalog.to_char(v_out AT TIME ZONE 'UTC',v_fmt),
    'previousCreditedMsOverride',COALESCE(v_override,'null'::jsonb),
    'extendedClockOutAt',pg_catalog.to_char(v_new_out AT TIME ZONE 'UTC',v_fmt));
   v_after:=(v_before-'creditedMsOverride')||pg_catalog.jsonb_build_object(
    'overtimeAdjustments',v_adjustments||pg_catalog.jsonb_build_object(v_key,v_meta));
   IF v_reopen THEN
    v_after:=v_after||pg_catalog.jsonb_build_object('clockOut','null'::jsonb);
    v_action:='reopened';
   ELSE
    v_after:=pg_catalog.jsonb_set(v_after,'{clockOut,timestamp}',
     pg_catalog.to_jsonb(pg_catalog.to_char(v_new_out AT TIME ZONE 'UTC',v_fmt)),true);
    v_action:='extended';
   END IF;
   v_reason:='Approved overtime ('||p_minutes||' min) added to attendance for OT request '||v_key;
  ELSE
   -- Revoke: restore the exact pre-approval end when untouched since, else
   -- deduct the overtime, never below the regular nine credited hours.
   IF v_meta IS NOT NULL AND v_meta->>'mode'='extended'
    AND COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'extendedClockOutAt','timestamp with time zone'),false)
    AND COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'previousClockOutAt','timestamp with time zone'),false)
    AND (v_meta->>'extendedClockOutAt')::timestamptz=v_out THEN
    v_new_out:=(v_meta->>'previousClockOutAt')::timestamptz;
    v_after:=v_before-'creditedMsOverride';
    IF pg_catalog.jsonb_typeof(v_meta->'previousCreditedMsOverride')='number' THEN
     v_after:=v_after||pg_catalog.jsonb_build_object('creditedMsOverride',v_meta->'previousCreditedMsOverride');
    END IF;
    v_action:='restored';
   ELSE
    v_target:=GREATEST(LEAST(v_credit,32400000::bigint),v_credit-p_minutes::bigint*60000);
    IF v_target<v_credit THEN
     v_new_out:=LEAST(private.tt_attendance_instant_for_credit(v_in,v_target),v_out);
     v_after:=v_before-'creditedMsOverride';
     v_action:='deducted';
    ELSIF v_meta IS NOT NULL THEN
     v_after:=v_before;
     v_action:='none';
    ELSE
     RETURN pg_catalog.jsonb_build_object('action','none','reason','nothing_to_deduct','recordId',v_before->>'id');
    END IF;
   END IF;
   IF v_new_out IS NOT NULL THEN
    v_after:=pg_catalog.jsonb_set(v_after,'{clockOut,timestamp}',
     pg_catalog.to_jsonb(pg_catalog.to_char(v_new_out AT TIME ZONE 'UTC',v_fmt)),true);
   END IF;
   v_after:=v_after||pg_catalog.jsonb_build_object('overtimeAdjustments',v_adjustments-v_key);
   v_reason:='Revoked overtime ('||p_minutes||' min) removed from attendance for OT request '||v_key;
  END IF;
  IF v_after->'overtimeAdjustments'='{}'::jsonb THEN v_after:=v_after-'overtimeAdjustments'; END IF;
 END IF;

 v_after:=v_after||pg_catalog.jsonb_build_object('updatedAt',pg_catalog.to_char(v_now AT TIME ZONE 'UTC',v_fmt));
 SELECT pg_catalog.jsonb_agg(CASE WHEN a.elem->>'id'=v_before->>'id' THEN v_after ELSE a.elem END ORDER BY a.ord)
 INTO v_rows FROM pg_catalog.jsonb_array_elements(v_state->'records') WITH ORDINALITY a(elem,ord);
 v_state:=pg_catalog.jsonb_set(v_state,'{records}',v_rows,true);
 IF NOT COALESCE(public.module_state_invariants_valid('time-tracker','timetracker.attendance.v1',v_state::text),false) THEN
  RAISE EXCEPTION 'Overtime attendance adjustment violates attendance invariants' USING ERRCODE='23514';
 END IF;

 INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by,updated_at)
 VALUES(p_ws,'time-tracker','timetracker.attendance.v1.backup','shared','*',v_current,1,p_actor,v_now)
 ON CONFLICT ON CONSTRAINT module_state_entries_pkey DO UPDATE
 SET value=EXCLUDED.value,revision=public.module_state_entries.revision+1,updated_by=p_actor,updated_at=v_now;
 UPDATE public.module_state_entries SET value=v_state::text,revision=revision+1,updated_by=p_actor,updated_at=v_now
 WHERE workspace_id=p_ws AND module_id='time-tracker' AND state_key='timetracker.attendance.v1'
  AND scope='shared' AND owner_key='*'
 RETURNING revision INTO v_next;
 IF v_next IS NULL OR v_next<=v_rev THEN
  RAISE EXCEPTION 'Attendance revision did not advance' USING ERRCODE='55000';
 END IF;

 IF v_action<>'none' AND v_action<>'monitor' THEN
  INSERT INTO private.tt_attendance_admin_audit(workspace_id,board_id,actor_id,action,record_ids,
   base_revision,committed_revision,before_records,after_records,reason,committed_at)
  VALUES(p_ws,p_board,p_actor,'edit',ARRAY[v_before->>'id'],v_rev,v_next,
   pg_catalog.jsonb_build_array(v_before),pg_catalog.jsonb_build_array(v_after),v_reason,v_now);
 END IF;

 IF v_reopen THEN
  UPDATE private.tt_auto_clockout_sessions SET status='MONITORING',
   grace_started_at=NULL,grace_deadline_at=NULL,overtime_cutoff_at=NULL,
   pending_at=NULL,scheduled_clock_out_at=NULL,completed_at=NULL,clock_out_reason=NULL,
   last_evaluated_at=NULL,last_error=NULL,updated_at=v_now
  WHERE workspace_id=p_ws AND board_id=p_board AND employee_id=p_owner
   AND record_id::text=v_before->>'id';
 END IF;

 PERFORM private.tt_attendance_admin_sync_projection(p_board,p_ws,p_actor,v_after,v_next);

 RETURN pg_catalog.jsonb_build_object('action',v_action,'recordId',v_before->>'id',
  'clockOutBefore',v_before#>>'{clockOut,timestamp}','clockOutAfter',v_after#>>'{clockOut,timestamp}',
  'revision',v_next);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)
 FROM PUBLIC,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- Filing: no shift-end cutoff
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.timetracker_ot_submit_duration(p_board_id uuid,p_date date,
 p_duration_minutes integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_today date; v_id uuid;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_actor)
    OR private.tt_role_in_workspace(v_actor,v_ws) IS NOT DISTINCT FROM 'OJT' THEN
  RAISE EXCEPTION 'Regular employee OT scope required' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_actor::text,0));
 v_today:=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 -- No time-of-day cutoff: an employee may file before, during or after the
 -- shift. The window only bounds stale back-filing and far-future requests.
 IF p_date IS NULL OR p_date<v_today-30 OR p_date>v_today+7
  OR p_duration_minutes IS NULL OR p_duration_minutes NOT BETWEEN 30 AND 360
  OR p_duration_minutes % 30 <> 0
  OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Select a date within the past 30 or next 7 days, 30–360 minutes in 30-minute increments, and a valid reason' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=v_ws AND r.owner_id=v_actor AND r.ot_date=p_date
  AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this date' USING ERRCODE='23505'; END IF;
 INSERT INTO public.timetracker_ot_requests(workspace_id,owner_id,ot_date,duration_minutes,
  reason,submitted_by,submission_source,ot_policy)
 VALUES(v_ws,v_actor,p_date,p_duration_minutes,v_reason,v_actor,'employee','duration-v1')
 RETURNING id INTO v_id;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,v_id,v_actor,'submitted',pg_catalog.jsonb_build_object(
  'otPolicy','duration-v1','workDate',p_date,'durationMinutes',p_duration_minutes));
 RETURN pg_catalog.jsonb_build_object('id',v_id::text,'workspaceId',v_ws::text,
  'ownerId','cloud:'||v_actor::text,'status','Submitted','otPolicy','duration-v1',
  'durationMinutes',p_duration_minutes);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_duration(uuid,date,integer,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_duration(uuid,date,integer,text) TO authenticated;

-- The interval RPC keeps its own window and overlap checks (CP-TT-OT-OVERNIGHT-01
-- and -01B); only the shift-end and ambiguity cutoffs are removed. Replaced as a
-- whole so the migration does not depend on stored source line endings.
CREATE OR REPLACE FUNCTION public.timetracker_ot_submit_interval(p_board_id uuid,p_date date,
 p_start_time time without time zone,p_end_time time without time zone,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid;v_actor uuid:=auth.uid();v_now timestamptz:=pg_catalog.clock_timestamp();v_today date;
 v_start_at timestamptz;v_end_at timestamptz;v_minutes integer;v_id uuid;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_actor) OR private.tt_role_in_workspace(v_actor,v_ws) IS NOT DISTINCT FROM 'OJT' THEN
  RAISE EXCEPTION 'Regular employee OT scope required' USING ERRCODE='42501';END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_actor::text,0));
 v_today:=(v_now AT TIME ZONE 'Asia/Manila')::date;
 IF p_date IS NULL OR p_start_time IS NULL OR p_end_time IS NULL OR p_date<v_today-1 OR p_date>v_today+7 OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Choose yesterday or a date within the next 7 days and provide a valid interval and reason' USING ERRCODE='22023';END IF;
 v_start_at:=(p_date+p_start_time) AT TIME ZONE 'Asia/Manila';
 v_end_at:=(p_date+(CASE WHEN p_end_time<=p_start_time THEN 1 ELSE 0 END)+p_end_time) AT TIME ZONE 'Asia/Manila';
 v_minutes:=(extract(epoch FROM v_end_at-v_start_at)/60)::integer;
 IF v_minutes NOT BETWEEN 30 AND 360 OR v_minutes%30<>0 THEN RAISE EXCEPTION 'Overtime interval must be 30–360 minutes in 30-minute increments' USING ERRCODE='22023';END IF;
 IF p_date<v_today AND v_end_at>v_now THEN RAISE EXCEPTION 'A previous-day overtime interval must have ended already' USING ERRCODE='22023';END IF;
 -- CP-TT-OT-NO-CUTOFF-01: no shift-end cutoff; several logs on one date are
 -- resolved at approval (active log preferred).
 IF private.tt_ot_interval_conflicts(v_ws,v_actor,p_date,v_start_at,v_end_at,NULL) THEN
  RAISE EXCEPTION 'Overtime interval overlaps an existing active request for this employee' USING ERRCODE='23P01'; END IF;
 INSERT INTO public.timetracker_ot_requests(workspace_id,owner_id,ot_date,duration_minutes,reason,submitted_by,submission_source,ot_policy,interval_start_at,interval_end_at)
 VALUES(v_ws,v_actor,p_date,v_minutes,v_reason,v_actor,'employee','duration-v1',v_start_at,v_end_at) RETURNING id INTO v_id;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,v_id,v_actor,'submitted',pg_catalog.jsonb_build_object('otPolicy','duration-v1','workDate',p_date,'startAt',v_start_at,'endAt',v_end_at,'durationMinutes',v_minutes));
 RETURN pg_catalog.jsonb_build_object('id',v_id::text,'workspaceId',v_ws::text,'ownerId','cloud:'||v_actor::text,'status','Submitted','otPolicy','duration-v1',
  'durationMinutes',v_minutes,'intervalStartAt',v_start_at,'intervalEndAt',v_end_at);
END;$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_interval(uuid,date,time,time,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_interval(uuid,date,time,time,text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Decisions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_duration(p_board_id uuid,p_request_id uuid,p_decision text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_owner uuid; v_bootstrap boolean;
 v_req public.timetracker_ot_requests%ROWTYPE;
 v_state jsonb; v_record jsonb; v_id uuid; v_start timestamptz;
 v_now timestamptz:=pg_catalog.clock_timestamp(); v_adjust jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
   OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('Approved','Rejected') THEN
  RAISE EXCEPTION 'Invalid decision' USING ERRCODE='22023'; END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy='duration-v1' AND status='Submitted';
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner
  AND ot_policy='duration-v1' AND status='Submitted' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request no longer pending' USING ERRCODE='PT409'; END IF;

 IF p_decision='Approved' THEN
  SELECT e.value::jsonb INTO v_state FROM public.module_state_entries e
  WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
   AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
  IF v_state IS NULL OR pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'Canonical attendance unavailable' USING ERRCODE='55000'; END IF;
  -- Match employee and Philippine work date; prefer the active log. There is
  -- no approval cutoff: active and completed logs are both eligible.
  v_record:=private.tt_ot_select_attendance_record(v_state,v_owner,v_req.ot_date);
  IF v_record IS NOT NULL THEN
   v_id:=(v_record->>'id')::uuid;
   v_start:=(v_record#>>'{clockIn,timestamp}')::timestamptz;
   IF (v_record->'clockOut' IS NULL OR v_record->'clockOut'='null'::jsonb)
    AND (NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_owner)
     OR private.tt_role_in_workspace(v_owner,v_ws) IS NOT DISTINCT FROM 'OJT') THEN
    RAISE EXCEPTION 'Employee no longer eligible' USING ERRCODE='42501'; END IF;
   IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=v_ws AND r.attendance_record_id=v_id AND r.id<>p_request_id) THEN
    RAISE EXCEPTION 'Another approved overtime request is already applied to this attendance log' USING ERRCODE='PT409'; END IF;
  END IF;
 END IF;

 UPDATE public.timetracker_ot_requests SET status=p_decision,decided_by=v_actor,decided_at=v_now,
  attendance_record_id=v_id,attendance_clock_in_at=v_start
 WHERE id=p_request_id;

 -- Completed logs receive the hours now; active logs are extended by the worker.
 IF p_decision='Approved' AND v_id IS NOT NULL THEN
  v_adjust:=private.tt_ot_attendance_adjust(v_ws,p_board_id,v_actor,v_owner,p_request_id,
   v_req.ot_date,v_req.duration_minutes,v_id,'grant',true);
  -- An active log approved before its threshold gets a fresh evaluation.
  UPDATE private.tt_auto_clockout_sessions SET last_evaluated_at=NULL,updated_at=v_now
  WHERE workspace_id=v_ws AND board_id=p_board_id AND employee_id=v_owner AND record_id=v_id
   AND status IN ('MONITORING','GRACE','OVERTIME','ERROR');
 END IF;

 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,pg_catalog.lower(p_decision),pg_catalog.jsonb_build_object(
  'otPolicy','duration-v1','attendanceRecordId',v_id,'intervalStartAt',v_req.interval_start_at,
  'intervalEndAt',v_req.interval_end_at,'durationMinutes',v_req.duration_minutes,
  'attendanceAdjustment',v_adjust));
 RETURN pg_catalog.jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,
  'status',p_decision,'decidedBy',v_actor::text,'otPolicy','duration-v1',
  'attendanceRecordId',v_id,'attendanceAdjustment',v_adjust);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) TO authenticated;
COMMENT ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) IS
 'Approves/rejects employee duration OT (HR, System Admin, platform Admin; Bootstrap self-review parity). No approval cutoff: approval binds the employee/date log (active preferred); active logs auto clock-out at nine hours + OT, completed logs receive the hours immediately.';

-- Administrative (manual) duration OT now also adds approved hours to the
-- employee's completed log for that date. It never reopens a session.
CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_manual_duration(p_board_id uuid,p_request_id uuid,p_decision text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_owner uuid; v_bootstrap boolean;
 v_status text; v_req public.timetracker_ot_requests%ROWTYPE; v_adjust jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
   OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501';
 END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('Approved','Rejected') OR p_request_id IS NULL THEN
  RAISE EXCEPTION 'Invalid manual duration OT decision' USING ERRCODE='22023';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy='manual-duration-v1' AND status='Submitted';
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'Manual duration request unavailable or self-approval prohibited' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy='manual-duration-v1'
  AND status='Submitted' FOR UPDATE;
 IF NOT FOUND OR (v_req.owner_id=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'Manual duration request changed or self-approval prohibited' USING ERRCODE='PT409';
 END IF;
 UPDATE public.timetracker_ot_requests SET status=p_decision,decided_by=v_actor,
  decided_at=pg_catalog.clock_timestamp()
 WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy='manual-duration-v1' AND status='Submitted'
 RETURNING status INTO v_status;
 IF v_status IS NULL THEN
  RAISE EXCEPTION 'Concurrent manual duration decision conflict' USING ERRCODE='PT409';
 END IF;
 IF p_decision='Approved' THEN
  v_adjust:=private.tt_ot_attendance_adjust(v_ws,p_board_id,v_actor,v_owner,p_request_id,
   v_req.ot_date,v_req.duration_minutes,NULL,'grant',false);
 END IF;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,pg_catalog.lower(p_decision),
  pg_catalog.jsonb_build_object('submissionSource','manual_admin','otPolicy','manual-duration-v1',
   'attendanceAdjustment',v_adjust));
 RETURN pg_catalog.jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,'status',v_status,
  'decidedBy',v_actor::text,'submissionSource','manual_admin','otPolicy','manual-duration-v1',
  'attendanceAdjustment',v_adjust);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_decide_manual_duration(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_decide_manual_duration(uuid,uuid,text) TO authenticated;

-- Approved -> Rejected corrections deduct the overtime from a completed log.
DO $edit$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamp with time zone,text)'::regprocedure);
 old:=' v_receipt jsonb;';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT decision edit declaration drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,old||E'\n v_adjust jsonb;');
 old:=' -- Preserve the previous immutable decision and association in the audit trail.';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT decision edit audit anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,$new$ -- CP-TT-OT-NO-CUTOFF-01: a rejected approval removes its hours. Completed
 -- logs are restored/deducted now; active logs return to the nine-hour cutoff
 -- through the scheduler, which re-evaluates entitlement on its next run.
 IF v_req.status='Approved' AND p_decision='Rejected'
  AND v_req.ot_policy IN ('duration-v1','manual-duration-v1') THEN
  v_adjust:=private.tt_ot_attendance_adjust(v_ws,p_board_id,v_actor,v_owner,p_request_id,
   v_req.ot_date,v_req.duration_minutes,v_req.attendance_record_id,'revoke',false);
  UPDATE private.tt_auto_clockout_sessions SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,
   updated_at=pg_catalog.clock_timestamp()
  WHERE workspace_id=v_ws AND board_id=p_board_id AND employee_id=v_owner
   AND status IN ('MONITORING','GRACE','OVERTIME','ERROR')
   AND record_id::text=COALESCE(v_adjust->>'recordId',v_req.attendance_record_id::text);
  v_receipt:=v_receipt||pg_catalog.jsonb_build_object('attendanceAdjustment',v_adjust);
 END IF;

$new$||old);
 EXECUTE d;
END;
$edit$;

-- ---------------------------------------------------------------------------
-- Auto clock-out worker: approvals after the nine-hour threshold still count
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.tt_duration_ot_worker_minutes(p_workspace uuid,p_owner uuid,
 p_record_id uuid,p_clock_in timestamptz,p_threshold timestamptz,p_state jsonb)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_req public.timetracker_ot_requests%ROWTYPE;
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
BEGIN
 IF private.tt_role_in_workspace(p_owner,p_workspace) IS NOT DISTINCT FROM 'OJT' THEN RETURN 0; END IF;
 -- The worker processes the employee's open log; an unbound approval for the
 -- same date belongs to it (the active log is preferred over completed ones).
 IF NOT EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_day) r
  WHERE r->>'id'=p_record_id::text AND (r#>>'{clockIn,timestamp}')::timestamptz=p_clock_in
  AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN RETURN 0; END IF;
 SELECT * INTO v_req FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_workspace AND r.owner_id=p_owner AND r.ot_date=v_day
  AND r.ot_policy='duration-v1' AND r.status='Approved' AND r.submitted_at<=r.decided_at
  AND (r.attendance_record_id IS NULL OR r.attendance_record_id=p_record_id)
 ORDER BY r.attendance_record_id NULLS LAST,r.decided_at
 LIMIT 1
 FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RETURN 0; END IF;
 IF v_req.attendance_record_id IS NOT NULL THEN
  IF v_req.attendance_clock_in_at<>p_clock_in THEN
   -- Clock-in was corrected after binding; follow the corrected start.
   UPDATE public.timetracker_ot_requests SET attendance_clock_in_at=p_clock_in WHERE id=v_req.id
    AND (p_clock_in AT TIME ZONE 'Asia/Manila')::date=ot_date;
   IF NOT FOUND THEN RETURN 0; END IF;
  END IF;
 ELSE
  UPDATE public.timetracker_ot_requests SET attendance_record_id=p_record_id,
   attendance_clock_in_at=p_clock_in WHERE id=v_req.id;
 END IF;
 RETURN v_req.duration_minutes;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

DO $worker$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
 old:='AND r.decided_at<s.threshold_at AND r.submitted_at<=r.decided_at';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Worker duration OT candidate source drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'AND r.submitted_at<=r.decided_at');
END;
$worker$;
REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;

-- Credit read-out for approved requests no longer depends on approval timing.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_completed_credit(p_state jsonb,p_owner uuid,p_day date,
 p_id uuid,p_start timestamptz,p_approved integer,p_decided timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_row jsonb; v_count integer; v_out timestamptz; v_credited bigint; v_actual bigint;
BEGIN
 IF p_id IS NULL OR p_start IS NULL OR p_approved IS NULL THEN RETURN NULL; END IF;
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_row FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_row#>>'{clockOut,timestamp}','timestamp with time zone'),false)
 THEN RETURN NULL; END IF;
 v_out:=(v_row#>>'{clockOut,timestamp}')::timestamptz;
 IF NOT pg_catalog.isfinite(v_out) OR v_out<(v_row#>>'{clockIn,timestamp}')::timestamptz THEN RETURN NULL; END IF;
 v_credited:=CASE WHEN pg_catalog.jsonb_typeof(v_row->'creditedMsOverride')='number'
  THEN (v_row->>'creditedMsOverride')::bigint
  ELSE private.tt_attendance_credited_ms((v_row#>>'{clockIn,timestamp}')::timestamptz,v_out) END;
 v_actual:=GREATEST(0,(v_credited-32400000)/60000);
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_actual,
  'payableMinutes',LEAST(p_approved::bigint,v_actual));
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

COMMENT ON FUNCTION private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean) IS
 'Adds approved OT to (grant) or removes revoked OT from (revoke) a completed attendance log, with audit, backup and Board projection. Active logs are left to the auto clock-out worker.';

NOTIFY pgrst,'reload schema';
COMMIT;
