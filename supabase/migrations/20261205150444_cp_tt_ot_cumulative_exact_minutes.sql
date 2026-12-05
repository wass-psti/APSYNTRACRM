-- CP-TT-OT-OVERNIGHT-01D.4.1: atomic exact-minute and cumulative attendance migration.
-- Apply as a single forward migration after current-baseline certification.
-- Existing signed scope and historical attendance records are preserved.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

-- Certified slice 1 from sql/cp-tt-ot-overnight-01d4-staged-exact-placement.sql
DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)') IS NULL
 THEN RAISE EXCEPTION 'Current exact-minute OT baseline required' USING ERRCODE='55000'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy' USING ERRCODE='55P03'; END IF;
 IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests WHERE interval_start_at IS NOT NULL
  AND extract(epoch FROM interval_end_at-interval_start_at)<>duration_minutes*60) THEN
  RAISE EXCEPTION 'Historical interval requires explicit reconciliation' USING ERRCODE='55000'; END IF;
END;
$preflight$;

-- Preserve all existing policy shape and attendance binding semantics.
ALTER TABLE public.timetracker_ot_requests DROP CONSTRAINT tt_ot_policy_shape,
 ADD CONSTRAINT tt_ot_policy_shape CHECK (
  (ot_policy='legacy-range' AND start_time IS NOT NULL AND end_time IS NOT NULL AND end_time>start_time
   AND duration_minutes=(extract(epoch FROM end_time-start_time)/60)::integer AND attendance_record_id IS NULL
   AND attendance_clock_in_at IS NULL AND interval_start_at IS NULL AND interval_end_at IS NULL)
  OR (ot_policy='duration-v1' AND submission_source='employee' AND start_time IS NULL AND end_time IS NULL
   AND submitted_by IS NOT NULL AND submitted_by=owner_id
   AND ((attendance_record_id IS NULL AND attendance_clock_in_at IS NULL)
    OR (attendance_record_id IS NOT NULL AND attendance_clock_in_at IS NOT NULL AND status='Approved'
     AND (attendance_clock_in_at AT TIME ZONE 'Asia/Manila')::date=ot_date))
   AND ((interval_start_at IS NULL AND interval_end_at IS NULL)
    OR (interval_start_at IS NOT NULL AND interval_end_at IS NOT NULL AND interval_end_at>interval_start_at
     AND (interval_start_at AT TIME ZONE 'Asia/Manila')::date=ot_date
     AND extract(epoch FROM interval_end_at-interval_start_at)=duration_minutes*60
     AND duration_minutes BETWEEN 1 AND 480)))
  OR (ot_policy='manual-duration-v1' AND submission_source='manual_admin' AND start_time IS NULL AND end_time IS NULL
   AND submitted_by IS NOT NULL AND attendance_record_id IS NULL AND attendance_clock_in_at IS NULL
   AND ((interval_start_at IS NULL AND interval_end_at IS NULL)
    OR (interval_start_at IS NOT NULL AND interval_end_at IS NOT NULL AND interval_end_at>interval_start_at
     AND (interval_start_at AT TIME ZONE 'Asia/Manila')::date=ot_date
     AND extract(epoch FROM interval_end_at-interval_start_at)=duration_minutes*60
     AND duration_minutes BETWEEN 1 AND 480))
   AND duration_minutes BETWEEN 1 AND 480));

DO $patch$
DECLARE f regprocedure; d text; old text; replacement text;
BEGIN
 FOREACH f IN ARRAY ARRAY[
  'public.timetracker_ot_submit_interval(uuid,date,time,time,text)'::regprocedure,
  'public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)'::regprocedure
 ] LOOP
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(f),E'\r\n',E'\n');
  old:='v_minutes NOT BETWEEN 30 AND 360 OR v_minutes%30<>0';
  replacement:='v_minutes NOT BETWEEN 1 AND 480 OR extract(epoch FROM v_end_at-v_start_at)<>v_minutes*60 OR (v_start_at AT TIME ZONE ''Asia/Manila'')::date<>p_date';
  IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
   RAISE EXCEPTION 'Interval validation source drift: %',f USING ERRCODE='55000'; END IF;
  d:=pg_catalog.replace(d,old,replacement);
  EXECUTE pg_catalog.replace(d,'30–360 minutes in 30-minute increments','1–480 whole minutes');
 END LOOP;

 -- Retain ordinary duration filing; explain what additional ambiguous filings need.
 FOREACH f IN ARRAY ARRAY[
  'public.timetracker_ot_submit_duration(uuid,date,integer,text)'::regprocedure,
  'public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)'::regprocedure
 ] LOOP
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(f),E'\r\n',E'\n');
  IF pg_catalog.strpos(d,'An active OT request already exists')=0 THEN
   RAISE EXCEPTION 'Duration conflict source drift: %',f USING ERRCODE='55000'; END IF;
  d:=pg_catalog.replace(d,'An active OT request already exists for this employee and date',
   'An active OT request already exists for this employee and date. Place the actual intervals or correct the existing request.');
  d:=pg_catalog.replace(d,'An active OT request already exists for this date',
   'An active OT request already exists for this date. Place the actual intervals or correct the existing request.');
  EXECUTE d;
 END LOOP;

 -- Retain a placed request's start time and recalculate its end on edit.
 -- Revalidate before invoking existing attendance grant/revoke behavior.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)'::regprocedure),E'\r\n',E'\n');
 old:=' -- Approved overtime already applied to a log moves with the new duration.';
 replacement:=$new$ IF v_changed AND v_req.interval_start_at IS NOT NULL THEN
  IF v_req.interval_end_at<=pg_catalog.clock_timestamp()
   AND v_req.interval_start_at+p_duration_minutes*INTERVAL '1 minute'>pg_catalog.clock_timestamp() THEN
   RAISE EXCEPTION 'The corrected historical overtime interval must have elapsed' USING ERRCODE='22023';
  END IF;
  IF v_req.status IN ('Submitted','Approved') AND private.tt_ot_interval_conflicts(
   v_ws,v_owner,v_req.ot_date,v_req.interval_start_at,
   v_req.interval_start_at+p_duration_minutes*INTERVAL '1 minute',v_req.id) THEN
   RAISE EXCEPTION 'Corrected overtime overlaps or cannot be separated from another active request' USING ERRCODE='23P01';
  END IF;
 END IF;

$new$||old;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT edit validation anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,replacement);
 old:=$old$  interval_start_at=CASE WHEN v_changed THEN NULL ELSE interval_start_at END,
  interval_end_at=CASE WHEN v_changed THEN NULL ELSE interval_end_at END$old$;
 replacement:=$new$  interval_end_at=CASE WHEN v_changed AND interval_start_at IS NOT NULL
   THEN interval_start_at+p_duration_minutes*INTERVAL '1 minute' ELSE interval_end_at END$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT edit placement anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 FOREACH f IN ARRAY ARRAY[
  'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure,
  'public.timetracker_ot_decide_manual_duration(uuid,uuid,text)'::regprocedure
 ] LOOP
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(f),E'\r\n',E'\n');
  old:=' UPDATE public.timetracker_ot_requests SET status=p_decision,';
  replacement:=$new$ IF p_decision='Approved' AND private.tt_ot_interval_conflicts(
  v_ws,v_owner,v_req.ot_date,v_req.interval_start_at,v_req.interval_end_at,v_req.id) THEN
  RAISE EXCEPTION 'Overtime overlaps or cannot be separated from another active request' USING ERRCODE='23P01';
 END IF;
$new$||old;
  IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
   RAISE EXCEPTION 'OT approval placement anchor drift: %',f USING ERRCODE='55000'; END IF;
  EXECUTE pg_catalog.replace(d,old,replacement);
 END LOOP;
END;
$patch$;

-- Historical placement uses the existing edit-request role predicate.
-- Duration, decision, attendance, and approval identity are not modified.
CREATE FUNCTION public.timetracker_ot_place_request(
 p_board_id uuid,p_request_id uuid,p_expected_status text,p_expected_duration_minutes integer,p_start_time time
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_ws uuid; v_actor uuid:=auth.uid(); v_owner uuid; v_req public.timetracker_ot_requests%ROWTYPE;
 v_bootstrap boolean; v_approver boolean; v_start timestamptz; v_end timestamptz;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 v_approver:=COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap;
 IF v_actor IS NULL THEN RAISE EXCEPTION 'Signed TimeTracker session required' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_expected_status IS NULL OR p_expected_status NOT IN ('Submitted','Approved')
  OR p_expected_duration_minutes IS NULL OR p_expected_duration_minutes NOT BETWEEN 1 AND 480
  OR p_start_time IS NULL OR p_start_time>=TIME '24:00' OR extract(second FROM p_start_time)<>0 THEN
  RAISE EXCEPTION 'Select the existing request and its actual historical start (whole minutes)' USING ERRCODE='22023';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests WHERE id=p_request_id AND workspace_id=v_ws;
 IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner FOR UPDATE;
 IF NOT FOUND OR v_req.status IS DISTINCT FROM p_expected_status
  OR v_req.duration_minutes IS DISTINCT FROM p_expected_duration_minutes THEN
  RAISE EXCEPTION 'OT request changed; refresh and try again' USING ERRCODE='PT409'; END IF;
 IF NOT ((v_req.status='Submitted' AND v_req.submitted_by=v_actor)
  OR (v_approver AND (v_req.status='Submitted' OR v_req.owner_id<>v_actor OR v_bootstrap)
   AND (v_req.submission_source='manual_admin' OR EXISTS(SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id=v_ws AND wm.user_id=v_owner AND wm.active)))) THEN
  RAISE EXCEPTION 'Only the filer (while pending) or existing OT approver may record historical placement' USING ERRCODE='42501';
 END IF;
 IF v_req.ot_policy NOT IN ('duration-v1','manual-duration-v1') THEN
  RAISE EXCEPTION 'This request already uses a legacy time range' USING ERRCODE='22023'; END IF;
 v_start:=(v_req.ot_date+p_start_time) AT TIME ZONE 'Asia/Manila';
 v_end:=v_start+v_req.duration_minutes*INTERVAL '1 minute';
 IF v_end>pg_catalog.clock_timestamp() THEN
  RAISE EXCEPTION 'Historical overtime placement must have already elapsed' USING ERRCODE='22023'; END IF;
 IF v_req.interval_start_at IS NOT NULL AND
  (v_req.interval_start_at IS DISTINCT FROM v_start OR v_req.interval_end_at IS DISTINCT FROM v_end) THEN
  RAISE EXCEPTION 'Request already has a recorded interval; review before changing its placement' USING ERRCODE='PT409'; END IF;
 IF v_req.interval_start_at IS NULL THEN
  IF private.tt_ot_interval_conflicts(v_ws,v_owner,v_req.ot_date,v_start,v_end,v_req.id) THEN
   RAISE EXCEPTION 'Historical placement overlaps or cannot be separated from another active request' USING ERRCODE='23P01'; END IF;
  UPDATE public.timetracker_ot_requests SET interval_start_at=v_start,interval_end_at=v_end WHERE id=v_req.id;
  INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
  VALUES(v_ws,v_req.id,v_actor,'edited',pg_catalog.jsonb_build_object(
   'change','historical_placement','status',v_req.status,'durationMinutes',v_req.duration_minutes,
   'previousIntervalStartAt',v_req.interval_start_at,'previousIntervalEndAt',v_req.interval_end_at,
   'intervalStartAt',v_start,'intervalEndAt',v_end,'attendanceChanged',false));
 END IF;
 RETURN pg_catalog.jsonb_build_object('id',v_req.id::text,'workspaceId',v_ws::text,'status',v_req.status,
  'durationMinutes',v_req.duration_minutes,'intervalStartAt',v_start,'intervalEndAt',v_end,
  'otPolicy',v_req.ot_policy,'placedBy',v_actor::text,'unchanged',v_req.interval_start_at IS NOT NULL);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_place_request(uuid,uuid,text,integer,time)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_place_request(uuid,uuid,text,integer,time) TO authenticated;

-- Certified slice 2 from sql/cp-tt-ot-overnight-01d4-staged-cumulative-cutoff.sql
DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_place_request(uuid,uuid,text,integer,time)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_attendance_instant_for_credit(timestamptz,bigint)') IS NULL
  OR pg_catalog.to_regclass('public.tt_ot_duration_record') IS NULL THEN
  RAISE EXCEPTION 'Exact-placement and attendance baseline required' USING ERRCODE='55000'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy' USING ERRCODE='55P03'; END IF;
END;
$preflight$;

-- Multiple request IDs can refer to the same canonical attendance record.
-- Keep the lookup index; retain the signed owner lock and exact date constraint.
DROP INDEX public.tt_ot_duration_record;
CREATE INDEX tt_ot_duration_record ON public.timetracker_ot_requests(workspace_id,attendance_record_id)
 WHERE attendance_record_id IS NOT NULL;

-- Administrative duration requests acquire the same binding shape as employee
-- duration requests, but retain their original submission/approval authority.
DO $shape$
DECLARE d text; old text; replacement text;
BEGIN
 SELECT pg_catalog.pg_get_constraintdef(oid) INTO d FROM pg_catalog.pg_constraint
 WHERE conrelid='public.timetracker_ot_requests'::regclass AND conname='tt_ot_policy_shape';
 old:='(submitted_by IS NOT NULL) AND (attendance_record_id IS NULL) AND (attendance_clock_in_at IS NULL)';
 replacement:='(submitted_by IS NOT NULL) AND (((attendance_record_id IS NULL) AND (attendance_clock_in_at IS NULL)) OR ((attendance_record_id IS NOT NULL) AND (attendance_clock_in_at IS NOT NULL) AND (status = ''Approved''::text) AND (((attendance_clock_in_at AT TIME ZONE ''Asia/Manila''::text))::date = ot_date)))';
 IF d IS NULL OR pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Manual attendance binding constraint drift' USING ERRCODE='55000'; END IF;
 EXECUTE 'ALTER TABLE public.timetracker_ot_requests DROP CONSTRAINT tt_ot_policy_shape, ADD CONSTRAINT tt_ot_policy_shape '||pg_catalog.replace(d,old,replacement);
END;
$shape$;

-- The individual 1–480 minute validation remains in the filing RPC/table.
-- Aggregate cutoff calculation uses the existing credited-time solver and its
-- established 48-hour supported attendance window, not a new daily OT cap.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_cutoff(
 p_clock_in timestamptz,p_threshold timestamptz,p_minutes integer
) RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $f$
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in)
  OR p_threshold IS NULL OR NOT pg_catalog.isfinite(p_threshold)
  OR p_minutes IS NULL OR p_minutes<0 THEN
  RAISE EXCEPTION 'Invalid cumulative duration cutoff inputs' USING ERRCODE='22023'; END IF;
 IF p_minutes=0 THEN RETURN p_threshold; END IF;
 RETURN private.tt_attendance_instant_for_credit(p_clock_in,(540::bigint+p_minutes)*60000);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_cutoff(timestamptz,timestamptz,integer)
 FROM PUBLIC,anon,authenticated,service_role;

-- Active log selection remains authoritative. Sum each applicable approved
-- request once, independent of filing source, and never steal a request bound
-- to (or already credited on) another log. Preserve original PHT work date,
-- including an interval that ends on the following calendar date.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_worker_minutes(
 p_workspace uuid,p_owner uuid,p_record_id uuid,p_clock_in timestamptz,p_threshold timestamptz,p_state jsonb
) RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_req public.timetracker_ot_requests%ROWTYPE;
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
 v_total integer:=0; v_count integer:=0; v_unplaced boolean:=false;
 v_previous_end timestamptz;
BEGIN
 IF private.tt_role_in_workspace(p_owner,p_workspace) IS NOT DISTINCT FROM 'OJT' THEN RETURN 0; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_day) r
  WHERE r->>'id'=p_record_id::text AND (r#>>'{clockIn,timestamp}')::timestamptz=p_clock_in
  AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN RETURN 0; END IF;

 FOR v_req IN SELECT r.* FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=p_workspace AND r.owner_id=p_owner AND r.ot_date=v_day
   AND r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.status='Approved'
   AND r.submitted_at<=r.decided_at
   AND (r.attendance_record_id IS NULL OR r.attendance_record_id=p_record_id)
   AND NOT EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(
    CASE WHEN pg_catalog.jsonb_typeof(p_state->'records')='array' THEN p_state->'records' ELSE '[]'::jsonb END) x
    WHERE x->>'ownerId'='cloud:'||p_owner::text AND x->>'id'<>p_record_id::text
     AND pg_catalog.jsonb_typeof(x->'overtimeAdjustments')='object'
     AND (x->'overtimeAdjustments') ? r.id::text)
  ORDER BY r.interval_start_at NULLS FIRST,r.id
  FOR UPDATE OF r NOWAIT
 LOOP
  -- Guard historical ambiguity even if a row predates the new approval checks.
  IF v_count>0 AND (v_unplaced OR v_req.interval_start_at IS NULL OR v_previous_end>v_req.interval_start_at) THEN
   RAISE EXCEPTION 'Approved overtime intervals require reconciliation before cumulative clock-out' USING ERRCODE='PT409';
  END IF;
  v_unplaced:=v_req.interval_start_at IS NULL;
  v_previous_end:=v_req.interval_end_at;
  UPDATE public.timetracker_ot_requests SET attendance_record_id=p_record_id,attendance_clock_in_at=p_clock_in
   WHERE id=v_req.id AND (attendance_record_id IS NULL OR attendance_record_id=p_record_id)
    AND (p_clock_in AT TIME ZONE 'Asia/Manila')::date=ot_date;
  IF NOT FOUND THEN RAISE EXCEPTION 'OT attendance association changed' USING ERRCODE='PT409'; END IF;
  v_total:=v_total+v_req.duration_minutes;
  v_count:=v_count+1;
 END LOOP;
 RETURN v_total;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Remove only the obsolete single-binding approval guard. Existing scope,
-- overlap checks, selection, lock, audit and adjustment calls remain.
DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure),E'\r\n',E'\n');
 old:=$old$   IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=v_ws AND r.attendance_record_id=v_id AND r.id<>p_request_id) THEN
    RAISE EXCEPTION 'Another approved overtime request is already applied to this attendance log' USING ERRCODE='PT409'; END IF;
$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Single attendance-binding approval anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'');
END;
$patch$;

-- Certified slice 3 from sql/cp-tt-ot-overnight-01d4-staged-completed-ledger.sql
-- Request markers share a verified pre-adjustment baseline and expected
-- current endpoint. Retain historical single-marker evidence; never assume
-- an unmarked, manually completed log contains removable approved credit.
CREATE FUNCTION private.tt_ot_reconcile_completed_record(
 p_record jsonb,p_request uuid,p_minutes integer,p_mode text,p_actor uuid,
 p_now timestamptz,p_prior jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_in timestamptz; v_out timestamptz; v_base timestamptz; v_new timestamptz;
 v_override jsonb; v_base_override jsonb; v_new_override jsonb; v_expected_override jsonb;
 v_ledger jsonb; v_entry record; v_meta jsonb; v_key text:=p_request::text;
 v_base_credit bigint; v_target bigint; v_minutes bigint:=0;
 v_after jsonb; v_normalized jsonb:='{}'::jsonb; v_action text:='none';
 v_fmt constant text:='YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
BEGIN
 IF p_record IS NULL OR p_request IS NULL OR p_actor IS NULL OR p_now IS NULL
  OR p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 480 OR p_mode IS NULL OR p_mode NOT IN ('grant','revoke')
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockIn,timestamp}','timestamptz'),false)
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockOut,timestamp}','timestamptz'),false) THEN
  RAISE EXCEPTION 'Invalid completed OT reconciliation inputs' USING ERRCODE='22023'; END IF;
 v_in:=(p_record#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(p_record#>>'{clockOut,timestamp}')::timestamptz;
 IF NOT pg_catalog.isfinite(v_in) OR NOT pg_catalog.isfinite(v_out) OR v_out<v_in THEN
  RAISE EXCEPTION 'Invalid completed attendance interval' USING ERRCODE='22023'; END IF;
 v_override:=CASE WHEN pg_catalog.jsonb_typeof(p_record->'creditedMsOverride')='number'
  THEN p_record->'creditedMsOverride' ELSE 'null'::jsonb END;
 v_ledger:=CASE WHEN pg_catalog.jsonb_typeof(p_record->'overtimeAdjustments')='object'
  THEN p_record->'overtimeAdjustments' ELSE '{}'::jsonb END;

 -- No identifiable contribution: preserve actual attendance on revocation.
 IF p_mode='revoke' AND NOT (v_ledger ? v_key) THEN
  RETURN pg_catalog.jsonb_build_object('record',p_record,'action','none','reason','no_proven_applied_credit');
 END IF;

 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) ORDER BY key LOOP
  v_meta:=v_entry.value;
  IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'previousClockOutAt','timestamptz'),false)
   OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'extendedClockOutAt','timestamptz'),false)
   OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_meta->>'minutes','integer'),false) THEN
   RAISE EXCEPTION 'Existing overtime adjustment requires reconciliation' USING ERRCODE='PT409'; END IF;
  v_expected_override:=COALESCE(v_meta->'expectedCreditedMsOverride','null'::jsonb);
  IF (v_meta->>'extendedClockOutAt')::timestamptz IS DISTINCT FROM v_out
   OR v_expected_override IS DISTINCT FROM v_override
   OR (v_meta->>'minutes')::integer NOT BETWEEN 1 AND 480 THEN
   RAISE EXCEPTION 'Attendance changed after overtime adjustment; reconcile the existing log before changing credit' USING ERRCODE='PT409'; END IF;
  IF v_base IS NULL THEN
   v_base:=(v_meta->>'previousClockOutAt')::timestamptz;
   v_base_override:=COALESCE(v_meta->'previousCreditedMsOverride','null'::jsonb);
  ELSIF v_base IS DISTINCT FROM (v_meta->>'previousClockOutAt')::timestamptz
   OR v_base_override IS DISTINCT FROM COALESCE(v_meta->'previousCreditedMsOverride','null'::jsonb) THEN
   RAISE EXCEPTION 'Existing overtime adjustments do not share a verified baseline' USING ERRCODE='PT409';
  END IF;
 END LOOP;
 IF v_base IS NULL THEN v_base:=v_out; v_base_override:=v_override; END IF;
 IF v_base<v_in OR v_base>v_out OR NOT pg_catalog.isfinite(v_base)
  OR pg_catalog.jsonb_typeof(v_base_override) NOT IN ('number','null') THEN
  RAISE EXCEPTION 'Existing overtime baseline is invalid' USING ERRCODE='PT409'; END IF;

 IF p_mode='grant' THEN
  -- A bound, already-covered approval may predate the request ledger. Its
  -- actual baseline remains a floor; only approved, bound requests are supplied.
  FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(COALESCE(p_prior,'{}'::jsonb)) LOOP
   IF NOT (v_ledger ? v_entry.key) AND v_entry.key<>v_key THEN
    v_ledger:=v_ledger||pg_catalog.jsonb_build_object(v_entry.key,pg_catalog.jsonb_build_object(
     'requestId',v_entry.key,'minutes',v_entry.value,'appliedAt',p_now,'appliedBy',p_actor::text));
   END IF;
  END LOOP;
  IF v_ledger ? v_key THEN
   IF (v_ledger->v_key->>'minutes')::integer IS DISTINCT FROM p_minutes THEN
    RAISE EXCEPTION 'Existing overtime contribution changed; reverse it before editing' USING ERRCODE='PT409'; END IF;
  ELSE
   v_ledger:=v_ledger||pg_catalog.jsonb_build_object(v_key,pg_catalog.jsonb_build_object(
    'requestId',v_key,'minutes',p_minutes,'appliedAt',p_now,'appliedBy',p_actor::text));
  END IF;
 ELSE
  IF (v_ledger->v_key->>'minutes')::integer IS DISTINCT FROM p_minutes THEN
   RAISE EXCEPTION 'Applied overtime duration changed; reconcile before reversal' USING ERRCODE='PT409'; END IF;
  v_ledger:=v_ledger-v_key;
 END IF;

 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) LOOP
  IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_entry.value->>'minutes','integer'),false)
   OR (v_entry.value->>'minutes')::integer NOT BETWEEN 1 AND 480 THEN
   RAISE EXCEPTION 'Invalid per-request overtime contribution' USING ERRCODE='22023'; END IF;
  v_minutes:=v_minutes+(v_entry.value->>'minutes')::integer;
 END LOOP;
 v_base_credit:=CASE WHEN pg_catalog.jsonb_typeof(v_base_override)='number'
  THEN (v_base_override#>>'{}')::bigint ELSE private.tt_attendance_credited_ms(v_in,v_base) END;
 v_target:=LEAST(v_base_credit,32400000::bigint)+v_minutes*60000;
 v_new:=v_base;
 v_new_override:=v_base_override;
 IF v_target>v_base_credit THEN
  v_new:=GREATEST(v_base,private.tt_attendance_instant_for_credit(v_in,v_target));
  -- Preserve an explicit manual credited-duration correction as an independent
  -- baseline, rather than replacing it with inferred physical elapsed time.
  v_new_override:=CASE WHEN pg_catalog.jsonb_typeof(v_base_override)='number'
   THEN pg_catalog.to_jsonb(v_target) ELSE 'null'::jsonb END;
 END IF;

 FOR v_entry IN SELECT key,value FROM pg_catalog.jsonb_each(v_ledger) LOOP
  v_normalized:=v_normalized||pg_catalog.jsonb_build_object(v_entry.key,v_entry.value||
   pg_catalog.jsonb_build_object('ledgerVersion',2,'mode','extended',
    'previousClockOutAt',pg_catalog.to_char(v_base AT TIME ZONE 'UTC',v_fmt),
    'previousCreditedMsOverride',v_base_override,
    'extendedClockOutAt',pg_catalog.to_char(v_new AT TIME ZONE 'UTC',v_fmt),
    'expectedCreditedMsOverride',v_new_override));
 END LOOP;
 v_after:=pg_catalog.jsonb_set(p_record,'{clockOut,timestamp}',
  pg_catalog.to_jsonb(pg_catalog.to_char(v_new AT TIME ZONE 'UTC',v_fmt)),true);
 IF v_new_override='null'::jsonb THEN v_after:=v_after-'creditedMsOverride';
 ELSE v_after:=v_after||pg_catalog.jsonb_build_object('creditedMsOverride',v_new_override); END IF;
 IF v_normalized='{}'::jsonb THEN v_after:=v_after-'overtimeAdjustments';
 ELSE v_after:=v_after||pg_catalog.jsonb_build_object('overtimeAdjustments',v_normalized); END IF;
 IF v_new IS DISTINCT FROM v_out OR v_new_override IS DISTINCT FROM v_override THEN
  v_action:=CASE WHEN p_mode='grant' THEN 'extended' WHEN v_normalized='{}'::jsonb THEN 'restored' ELSE 'deducted' END;
 END IF;
 RETURN pg_catalog.jsonb_build_object('record',v_after,'action',v_action,'reason','request_ledger_reconciled',
  'approvedMinutes',v_minutes,'targetClockOutAt',v_new);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_reconcile_completed_record(jsonb,uuid,integer,text,uuid,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Exact scheduler closure is independently attributable only when the actual
-- endpoint equals the credited-time cutoff of the bound approved request set.
-- This also permits conservative recovery of historical automatic closures.
CREATE FUNCTION private.tt_ot_auto_record_ledger(
 p_record jsonb,p_entitlements jsonb,p_actor uuid,p_now timestamptz
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_in timestamptz; v_out timestamptz; v_base timestamptz;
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
 IF private.tt_duration_ot_cutoff(v_in,v_base,v_minutes::integer) IS DISTINCT FROM v_out THEN RETURN p_record; END IF;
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
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_auto_record_ledger(jsonb,jsonb,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.tt_ot_bound_entitlements(p_ws uuid,p_owner uuid,p_record uuid,p_start timestamptz,p_exclude uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 SELECT COALESCE(pg_catalog.jsonb_object_agg(r.id::text,r.duration_minutes),'{}'::jsonb)
 FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_ws AND r.owner_id=p_owner AND r.attendance_record_id=p_record
  AND r.attendance_clock_in_at=p_start AND r.status='Approved'
  AND r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.id IS DISTINCT FROM p_exclude
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_bound_entitlements(uuid,uuid,uuid,timestamptz,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE d text; old text; replacement text; first_pos integer; last_pos integer;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)'::regprocedure),E'\r\n',E'\n');
 old:=' v_action text; v_reason text;';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment declaration drift'; END IF;
 d:=pg_catalog.replace(d,old,old||E'\n v_result jsonb; v_prior jsonb; v_record_uuid uuid;');
 old:=$old$ IF p_mode='revoke' THEN
  SELECT r INTO v_before FROM pg_catalog.jsonb_array_elements(v_state->'records') r$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment selection drift'; END IF;
 d:=pg_catalog.replace(d,old,$new$ IF p_mode IN ('grant','revoke') THEN
  SELECT r INTO v_before FROM pg_catalog.jsonb_array_elements(v_state->'records') r$new$);
 old:=' IF v_before IS NULL AND p_record_id IS NULL THEN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment fallback drift'; END IF;
 d:=pg_catalog.replace(d,old,' IF v_before IS NULL AND p_record_id IS NULL AND p_mode=''grant'' THEN');
 old:=$old$ v_adjustments:=CASE WHEN pg_catalog.jsonb_typeof(v_before->'overtimeAdjustments')='object'$old$;
 replacement:=$new$ v_record_uuid:=(v_before->>'id')::uuid;
 IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_before#>>'{clockIn,timestamp}','timestamptz'),false) THEN
  RETURN pg_catalog.jsonb_build_object('action','none','reason','invalid_attendance_times','recordId',v_before->>'id');
 END IF;
 v_in:=(v_before#>>'{clockIn,timestamp}')::timestamptz;
 IF p_mode='grant' THEN
  UPDATE public.timetracker_ot_requests SET attendance_record_id=v_record_uuid,attendance_clock_in_at=v_in
  WHERE id=p_request_id AND workspace_id=p_ws AND owner_id=p_owner AND status='Approved'
   AND ot_date=p_ot_date AND (v_in AT TIME ZONE 'Asia/Manila')::date=ot_date
   AND (attendance_record_id IS NULL OR attendance_record_id=v_record_uuid);
  IF NOT FOUND THEN RAISE EXCEPTION 'OT attendance association changed' USING ERRCODE='PT409'; END IF;
 END IF;
 v_prior:=private.tt_ot_bound_entitlements(p_ws,p_owner,v_record_uuid,v_in,p_request_id);
 -- Recover only exact, attributable automatic closures. If no marker can be
 -- proven, revocation will never deduct from unrelated actual working time.
 IF (v_before->'overtimeAdjustments' IS NULL OR v_before->'overtimeAdjustments'='{}'::jsonb)
  AND v_before#>>'{clockOut,reason}'='approved_overtime_ended' THEN
  v_before:=private.tt_ot_auto_record_ledger(v_before,
   CASE WHEN p_mode='revoke' AND p_record_id=v_record_uuid THEN
    v_prior||pg_catalog.jsonb_build_object(p_request_id::text,p_minutes) ELSE v_prior END,
   p_actor,v_now);
 END IF;
$new$||old;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Adjustment binding anchor drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);

 old:=$old$  IF v_meta IS NULL THEN
   RETURN pg_catalog.jsonb_build_object('action','monitor','recordId',v_before->>'id');
  END IF;$old$;
 replacement:=$new$  UPDATE private.tt_auto_clockout_sessions SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,updated_at=v_now
  WHERE workspace_id=p_ws AND board_id=p_board AND employee_id=p_owner AND record_id=v_record_uuid
   AND status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR');
  IF v_meta IS NULL THEN
   RETURN pg_catalog.jsonb_build_object('action','monitor','recordId',v_before->>'id');
  END IF;$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Active adjustment anchor drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);

 old:=$old$  v_override:=CASE WHEN pg_catalog.jsonb_typeof(v_before->'creditedMsOverride')='number'$old$;
 first_pos:=pg_catalog.strpos(d,old);
 old:=$old$
 END IF;

 v_after:=v_after||pg_catalog.jsonb_build_object('updatedAt',$old$;
 last_pos:=pg_catalog.strpos(d,old);
 IF first_pos=0 OR last_pos<=first_pos OR pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Completed adjustment anchor drift'; END IF;
 replacement:=$new$  v_result:=private.tt_ot_reconcile_completed_record(v_before,p_request_id,p_minutes,p_mode,p_actor,v_now,v_prior);
  v_after:=v_result->'record';
  v_action:=v_result->>'action';
  IF v_after IS NOT DISTINCT FROM v_before THEN
   RETURN pg_catalog.jsonb_build_object('action','none','reason',v_result->>'reason','recordId',v_before->>'id');
  END IF;
  v_new_out:=(v_after#>>'{clockOut,timestamp}')::timestamptz;
  v_clock_out:=v_before->'clockOut';
  -- Preserve the current epoch/activation and nine-hour reopening semantics.
  IF p_mode='grant' AND p_allow_reopen AND v_new_out>v_now
   AND v_clock_out->'automatic'='true'::jsonb
   AND v_clock_out->>'reason'='nine_hour_threshold_grace_expired'
   AND private.tt_auto_clockout_mode() IS NOT DISTINCT FROM 'active'
   AND NOT EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
    WHERE r->>'ownerId'='cloud:'||p_owner::text AND r->>'id'<>v_before->>'id'
     AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN
   SELECT c.activation_epoch,c.activated_at INTO v_epoch,v_activated
   FROM private.tt_auto_clockout_config c WHERE c.config_key='default';
   v_reopen:=v_epoch IS NOT NULL AND EXISTS(
    SELECT 1 FROM private.tt_auto_clockout_sessions s
    WHERE s.workspace_id=p_ws AND s.board_id=p_board AND s.employee_id=p_owner
     AND s.record_id=v_record_uuid AND s.status='COMPLETED'
     AND s.enrollment_epoch=v_epoch AND s.enrollment_clock_in_at>=v_activated);
  END IF;
  IF v_reopen THEN
   v_after:=(v_after-'creditedMsOverride')||pg_catalog.jsonb_build_object('clockOut','null'::jsonb);
   v_action:='reopened';
  END IF;
  v_reason:='Request-keyed overtime '||p_mode||' ('||p_minutes||' min) for '||v_key;
$new$;
 d:=pg_catalog.substr(d,1,first_pos-1)||replacement||pg_catalog.substr(d,last_pos);
 EXECUTE d;

 -- Store exact contribution evidence at both automatic closure paths.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure),E'\r\n',E'\n');
  old:=pg_catalog.substring(d,'v_record:=v_record\|\|pg_catalog\.jsonb_build_object\([[:space:]]+''clockOut'',v_clock_out,''updatedAt'',v_stamp\);');
 IF old IS NULL THEN RAISE EXCEPTION 'Clock-out record assembly anchor missing'; END IF;
 replacement:=old||$new$
         v_record:=private.tt_ot_auto_record_ledger(v_record,
          private.tt_ot_bound_entitlements(v_session.workspace_id,v_session.employee_id,v_session.record_id,v_clock_in,NULL),
          v_session.employee_id,v_now);$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Worker closure ledger anchor drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_auto_clockout_complete(uuid,uuid,jsonb)'::regprocedure),E'\r\n',E'\n');
  old:=pg_catalog.substring(d,'v_record:=v_record\|\|pg_catalog\.jsonb_build_object\([[:space:]]+''clockOut'',v_clock_out,''updatedAt'',v_stamp\);');
 IF old IS NULL THEN RAISE EXCEPTION 'Clock-out record assembly anchor missing'; END IF;
 replacement:=old||$new$
   v_record:=private.tt_ot_auto_record_ledger(v_record,
    private.tt_ot_bound_entitlements(v_workspace,v_actor,p_record_id,
     (v_record#>>'{clockIn,timestamp}')::timestamptz,NULL),v_actor,v_now);$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Foreground closure ledger anchor drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$patch$;
-- Project completed credited minutes once per bound request. The single
-- request behavior retains its original actual/payable distinction.
CREATE FUNCTION private.tt_ot_request_completed_credit(p_state jsonb,p_request public.timetracker_ot_requests)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_original jsonb; v_count integer; v_previous bigint; v_actual bigint; v_allocated bigint;
BEGIN
 IF p_request.attendance_record_id IS NULL OR p_request.attendance_clock_in_at IS NULL THEN RETURN NULL; END IF;
 v_original:=private.tt_duration_ot_completed_credit(p_state,p_request.owner_id,p_request.ot_date,
  p_request.attendance_record_id,p_request.attendance_clock_in_at,p_request.duration_minutes,p_request.decided_at);
 IF v_original IS NULL THEN RETURN NULL; END IF;
 SELECT count(*),COALESCE(sum(r.duration_minutes) FILTER(
  WHERE (COALESCE(r.interval_start_at,'-infinity'::timestamptz),r.id)<
   (COALESCE(p_request.interval_start_at,'-infinity'::timestamptz),p_request.id)),0)
 INTO v_count,v_previous
 FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_request.workspace_id AND r.owner_id=p_request.owner_id
  AND r.attendance_record_id=p_request.attendance_record_id
  AND r.attendance_clock_in_at=p_request.attendance_clock_in_at
  AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1');
 IF v_count<=1 THEN RETURN v_original; END IF;
 v_actual:=(v_original->>'actualMinutes')::bigint;
 v_allocated:=LEAST(p_request.duration_minutes::bigint,GREATEST(0,v_actual-v_previous));
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_allocated,'payableMinutes',v_allocated);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_request_completed_credit(jsonb,public.timetracker_ot_requests)
 FROM PUBLIC,anon,authenticated,service_role;

DO $snapshot$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure),E'\r\n',E'\n');
 old:=$old$'attendanceCredit',CASE WHEN r.ot_policy='duration-v1' AND r.status='Approved' THEN
   private.tt_duration_ot_completed_credit(v_attendance_state,r.owner_id,r.ot_date,r.attendance_record_id,
    r.attendance_clock_in_at,r.duration_minutes,r.decided_at) END$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'OT snapshot credit anchor drift'; END IF;
 d:=pg_catalog.replace(d,old,$new$'attendanceCredit',CASE WHEN r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.status='Approved' THEN
   private.tt_ot_request_completed_credit(v_attendance_state,r) END$new$);
 old:=$old$'durationOtContract','tt-duration-ot-1'$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'OT snapshot contract anchor drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,old||$new$,'exactPlacementOtContract','tt-ot-exact-placement-1'$new$);
END;
$snapshot$;

NOTIFY pgrst,'reload schema';
COMMIT;
