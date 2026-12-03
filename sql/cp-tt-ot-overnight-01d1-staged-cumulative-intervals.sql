-- CP-TT-OT-OVERNIGHT-01D.1: disposable cumulative interval candidate.
-- Apply after 01D. One unplaced duration request represents the ordinary
-- extension; additional placed requests are independent timestamp intervals.
-- Only continuously covered credited time extends automatic attendance.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $preflight$
BEGIN
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy; retry after worker exits' USING ERRCODE='55P03';
 END IF;
 IF pg_catalog.to_regprocedure('private.tt_ot_regular_extension_range(timestamptz,integer)') IS NULL
  OR pg_catalog.to_regclass('public.tt_ot_duration_record') IS NULL THEN
  RAISE EXCEPTION '01D reconciliation prerequisites missing';
 END IF;
END;
$preflight$;

-- Multiple requests may bind the exact same attendance record; the employee
-- transaction lock and actual interval checks still prevent overlapping writes.
DROP INDEX public.tt_ot_duration_record;
CREATE INDEX tt_ot_duration_record ON public.timetracker_ot_requests(workspace_id,attendance_record_id)
 WHERE attendance_record_id IS NOT NULL;

-- The original work date still identifies an interval's Philippine start day.
-- An explicitly placed next-day interval may bind the preceding overnight shift.
DO $shape$
DECLARE d text;old text;replacement text;
BEGIN
 SELECT pg_catalog.pg_get_constraintdef(oid) INTO d FROM pg_catalog.pg_constraint
 WHERE conrelid='public.timetracker_ot_requests'::regclass AND conname='tt_ot_policy_shape';
 old:=$old$((attendance_clock_in_at AT TIME ZONE 'Asia/Manila'::text))::date = ot_date$old$;
 replacement:=$new$(((attendance_clock_in_at AT TIME ZONE 'Asia/Manila'::text))::date = ot_date OR
  (interval_start_at IS NOT NULL AND ((attendance_clock_in_at AT TIME ZONE 'Asia/Manila'::text))::date = ot_date-1))$new$;
 IF d IS NULL OR pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Attendance binding constraint source drift'; END IF;
 EXECUTE 'ALTER TABLE public.timetracker_ot_requests DROP CONSTRAINT tt_ot_policy_shape, ADD CONSTRAINT tt_ot_policy_shape '||pg_catalog.replace(d,old,replacement);
END;
$shape$;

CREATE FUNCTION private.tt_ot_effective_range(p_request public.timetracker_ot_requests)
RETURNS tstzrange LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
BEGIN
 IF p_request.interval_start_at IS NOT NULL AND p_request.interval_end_at IS NOT NULL THEN
  RETURN pg_catalog.tstzrange(p_request.interval_start_at,p_request.interval_end_at,'[)');
 END IF;
 IF p_request.ot_policy='legacy-range' AND p_request.start_time IS NOT NULL AND p_request.end_time IS NOT NULL THEN
  RETURN pg_catalog.tstzrange((p_request.ot_date+p_request.start_time) AT TIME ZONE 'Asia/Manila',
   (p_request.ot_date+p_request.end_time) AT TIME ZONE 'Asia/Manila','[)');
 END IF;
 IF p_request.ot_policy='duration-v1' THEN
  RETURN private.tt_ot_regular_extension_range(private.tt_ot_regular_clock_in(
   p_request.workspace_id,p_request.owner_id,p_request.ot_date,p_request.attendance_clock_in_at),
   p_request.duration_minutes);
 END IF;
 RETURN NULL;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_effective_range(public.timetracker_ot_requests)
 FROM PUBLIC,anon,authenticated,service_role;

-- One predicate for both filing orders and both approval paths. An unknown
-- historical duration keeps the existing same-date ambiguity fallback.
CREATE OR REPLACE FUNCTION private.tt_ot_interval_conflicts(
 p_workspace_id uuid,p_owner_id uuid,p_work_date date,p_start_at timestamptz,p_end_at timestamptz,
 p_exclude_request_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SET search_path=''
AS $f$
 SELECT EXISTS(
  SELECT 1 FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=p_workspace_id AND r.owner_id=p_owner_id
   AND r.status IN ('Submitted','Approved') AND r.id IS DISTINCT FROM p_exclude_request_id
   AND r.ot_date BETWEEN p_work_date-1 AND p_work_date+1
   AND CASE WHEN p_start_at IS NULL OR p_end_at IS NULL THEN r.ot_date=p_work_date
    ELSE COALESCE(private.tt_ot_effective_range(r) && pg_catalog.tstzrange(p_start_at,p_end_at,'[)'),r.ot_date=p_work_date)
   END
 );
$f$;
CREATE OR REPLACE FUNCTION private.tt_ot_manual_interval_conflicts(p_ws uuid,p_owner uuid,p_day date,p_start timestamptz,p_end timestamptz,p_exclude uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=''
AS $f$
 SELECT private.tt_ot_interval_conflicts(p_ws,p_owner,p_day,p_start,p_end,p_exclude);
$f$;

-- Only use the preceding day when its exact canonical record is unambiguous,
-- still open, and the explicit interval can fall within its existing cutoff
-- window. Otherwise the independent interval retains its own work date.
CREATE FUNCTION private.tt_ot_previous_explicit_record(p_state jsonb,p_owner uuid,p_day date,p_start timestamptz,p_end timestamptz,p_decided timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_record jsonb;v_count integer;v_start timestamptz;v_base timestamptz;
BEGIN
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day-1);
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_record FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day-1) r;
 IF v_record->'clockOut' IS NOT NULL AND v_record->'clockOut'<>'null'::jsonb THEN RETURN NULL; END IF;
 v_start:=(v_record#>>'{clockIn,timestamp}')::timestamptz;
 v_base:=private.tt_auto_clockout_threshold(v_start);
 IF p_decided>=v_base OR p_end<=v_base OR p_start>=private.tt_duration_ot_cutoff(v_start,v_base,360) THEN RETURN NULL; END IF;
 RETURN v_record;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_previous_explicit_record(jsonb,uuid,date,timestamptz,timestamptz,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

-- Resolve the exact wall-clock cutoff without rounding a partially covered
-- minute or counting an unpaid break twice. The established six credited
-- overtime hour automatic cutoff ceiling remains unchanged.
CREATE FUNCTION private.tt_duration_ot_worker_cutoff(p_workspace uuid,p_owner uuid,p_record_id uuid,p_clock_in timestamptz,p_threshold timestamptz,p_state jsonb)
RETURNS timestamptz LANGUAGE plpgsql VOLATILE SET search_path=''
AS $f$
DECLARE
 v_req public.timetracker_ot_requests%ROWTYPE;
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
 v_count integer;
 v_cursor timestamptz:=p_threshold;
 v_limit timestamptz;
 v_start timestamptz;
 v_end timestamptz;
BEGIN
 IF private.tt_role_in_workspace(p_owner,p_workspace) IS NOT DISTINCT FROM 'OJT' THEN RETURN p_threshold; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_day) r
  WHERE r->>'id'=p_record_id::text AND (r#>>'{clockIn,timestamp}')::timestamptz=p_clock_in
   AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN RETURN p_threshold; END IF;
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_day);
 v_limit:=private.tt_duration_ot_cutoff(p_clock_in,p_threshold,360);
 -- An ordinary duration-only request is anchored once. Historical duplicate
 -- unplaced approvals cannot supply a deterministic independent placement.
 IF (SELECT count(*) FROM public.timetracker_ot_requests r WHERE r.workspace_id=p_workspace
  AND r.owner_id=p_owner AND r.ot_date=v_day AND r.ot_policy='duration-v1' AND r.status='Approved'
  AND r.interval_start_at IS NULL AND r.decided_at<p_threshold AND r.submitted_at<=r.decided_at)>1 THEN
  RETURN p_threshold;
 END IF;
 FOR v_req IN
  SELECT r.* FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=p_workspace AND r.owner_id=p_owner
   AND (r.ot_date=v_day OR (r.ot_date=v_day+1 AND r.interval_start_at IS NOT NULL))
   AND r.ot_policy='duration-v1' AND r.status='Approved'
   AND r.decided_at<p_threshold AND r.submitted_at<=r.decided_at
  ORDER BY COALESCE(r.interval_start_at,p_threshold),r.id
  FOR UPDATE NOWAIT
 LOOP
  IF v_req.attendance_record_id IS NOT NULL THEN
   IF v_req.attendance_record_id<>p_record_id OR v_req.attendance_clock_in_at<>p_clock_in THEN CONTINUE; END IF;
  ELSE
   IF v_count<>1 THEN CONTINUE; END IF;
   IF v_req.ot_date<>v_day AND EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_req.ot_date)) THEN CONTINUE; END IF;
  END IF;
  v_start:=COALESCE(v_req.interval_start_at,p_threshold);
  v_end:=LEAST(COALESCE(v_req.interval_end_at,private.tt_duration_ot_cutoff(p_clock_in,p_threshold,v_req.duration_minutes)),v_limit);
  IF v_end<=v_cursor OR v_start>=v_limit THEN CONTINUE; END IF;
  -- The clock cannot bridge an unapproved working-time gap. A wholly unpaid
  -- lunch gap contains no credited work and may be traversed.
  IF v_start>v_cursor AND private.tt_attendance_credited_ms(v_cursor,v_start)>0 THEN CONTINUE; END IF;
  IF v_req.attendance_record_id IS NULL THEN
   UPDATE public.timetracker_ot_requests SET attendance_record_id=p_record_id,attendance_clock_in_at=p_clock_in
    WHERE id=v_req.id;
  END IF;
  v_cursor:=v_end;
  IF v_cursor>=v_limit THEN EXIT; END IF;
 END LOOP;
 RETURN v_cursor;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_cutoff(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Existing callers and tests can still inspect credited whole minutes.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_worker_minutes(p_workspace uuid,p_owner uuid,p_record_id uuid,p_clock_in timestamptz,p_threshold timestamptz,p_state jsonb)
RETURNS integer LANGUAGE plpgsql VOLATILE SET search_path=''
AS $f$
DECLARE v_cutoff timestamptz;
BEGIN
 v_cutoff:=private.tt_duration_ot_worker_cutoff(p_workspace,p_owner,p_record_id,p_clock_in,p_threshold,p_state);
 RETURN (private.tt_attendance_credited_ms(p_threshold,v_cutoff)/60000)::integer;
END;
$f$;

-- Per-request credit uses actual completed attendance, the precise request
-- interval, and deterministic allocation of any historical/corrected overlap.
-- The unchanged single ordinary-request credit remains backward compatible.
CREATE FUNCTION private.tt_ot_request_completed_credit(p_state jsonb,p_request public.timetracker_ot_requests)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE
 v_day date;v_base timestamptz;v_out timestamptz;v_record jsonb;v_original jsonb;
 v_range tstzrange;v_other_range tstzrange;v_claim tstzmultirange;
 v_other public.timetracker_ot_requests%ROWTYPE;v_actual bigint;
BEGIN
 IF p_request.attendance_record_id IS NULL OR p_request.attendance_clock_in_at IS NULL THEN RETURN NULL; END IF;
 v_day:=(p_request.attendance_clock_in_at AT TIME ZONE 'Asia/Manila')::date;
 v_original:=private.tt_duration_ot_completed_credit(p_state,p_request.owner_id,v_day,p_request.attendance_record_id,
  p_request.attendance_clock_in_at,p_request.duration_minutes,p_request.decided_at);
 IF v_original IS NULL THEN RETURN NULL; END IF;
 IF p_request.interval_start_at IS NULL AND NOT EXISTS(
  SELECT 1 FROM public.timetracker_ot_requests r WHERE r.workspace_id=p_request.workspace_id
   AND r.owner_id=p_request.owner_id AND r.attendance_record_id=p_request.attendance_record_id
   AND r.attendance_clock_in_at=p_request.attendance_clock_in_at AND r.id<>p_request.id
   AND r.ot_policy='duration-v1' AND r.status='Approved'
 ) THEN RETURN v_original; END IF;
 v_base:=private.tt_auto_clockout_threshold(p_request.attendance_clock_in_at);
 SELECT r INTO v_record FROM private.tt_duration_ot_matching_records(p_state,p_request.owner_id,v_day) r
  WHERE r->>'id'=p_request.attendance_record_id::text;
 v_out:=(v_record#>>'{clockOut,timestamp}')::timestamptz;
 v_range:=private.tt_ot_effective_range(p_request);
 IF v_range IS NULL THEN RETURN NULL; END IF;
 IF v_out<=v_base THEN RETURN pg_catalog.jsonb_build_object('actualMinutes',0,'payableMinutes',0); END IF;
 v_claim:=pg_catalog.tstzmultirange(v_range*pg_catalog.tstzrange(v_base,v_out,'[)'));
 FOR v_other IN
  SELECT r.* FROM public.timetracker_ot_requests r WHERE r.workspace_id=p_request.workspace_id
   AND r.owner_id=p_request.owner_id AND r.attendance_record_id=p_request.attendance_record_id
   AND r.attendance_clock_in_at=p_request.attendance_clock_in_at AND r.id<>p_request.id
   AND r.ot_policy='duration-v1' AND r.status='Approved' AND r.decided_at<v_base
 LOOP
  v_other_range:=private.tt_ot_effective_range(v_other);
  IF v_other_range IS NOT NULL AND (pg_catalog.lower(v_other_range),v_other.id)<(pg_catalog.lower(v_range),p_request.id) THEN
   v_claim:=v_claim-pg_catalog.tstzmultirange(v_other_range);
  END IF;
 END LOOP;
 -- Integer division must not round a partial credited minute upward.
 v_actual:=pg_catalog.floor(COALESCE((SELECT sum(private.tt_attendance_credited_ms(pg_catalog.lower(piece),pg_catalog.upper(piece))) FROM pg_catalog.unnest(v_claim) piece),0)/60000)::bigint;
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_actual,'payableMinutes',LEAST(p_request.duration_minutes::bigint,v_actual));
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_request_completed_credit(jsonb,public.timetracker_ot_requests)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE d text;old text;replacement text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_duration(uuid,date,integer,text)'::regprocedure);
 old:=$old$AND r.status IN ('Submitted','Approved') AND r.submission_source<>'manual_admin') THEN$old$;
 replacement:=$new$AND r.status IN ('Submitted','Approved') AND r.ot_policy='duration-v1' AND r.interval_start_at IS NULL) THEN$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Ordinary submission source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure);
 old:=$old$  IF v_count=1 THEN
   SELECT r INTO v_record FROM private.tt_duration_ot_matching_records(v_state,v_owner,v_req.ot_date) r;$old$;
 replacement:=$new$  IF v_count=0 AND v_req.interval_start_at IS NOT NULL THEN
   v_record:=private.tt_ot_previous_explicit_record(v_state,v_owner,v_req.ot_date,v_req.interval_start_at,v_req.interval_end_at,v_now);
   IF v_record IS NOT NULL THEN v_count:=1; END IF;
  END IF;
  IF v_count=1 THEN
   IF v_record IS NULL THEN SELECT r INTO v_record FROM private.tt_duration_ot_matching_records(v_state,v_owner,v_req.ot_date) r; END IF;$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Overnight approval binding source drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);
 old:=$old$ IF p_decision='Approved' AND v_req.interval_start_at IS NULL
  AND private.tt_ot_regular_manual_conflicts(v_ws,v_owner,v_req.ot_date,v_start,v_req.duration_minutes) THEN
  RAISE EXCEPTION 'Overtime interval overlaps or cannot be separated from an existing administrative request' USING ERRCODE='PT409';
 END IF;$old$;
 replacement:=$new$ IF p_decision='Approved' AND private.tt_ot_interval_conflicts(v_ws,v_owner,v_req.ot_date,
  COALESCE(v_req.interval_start_at,pg_catalog.lower(private.tt_ot_regular_extension_range(v_start,v_req.duration_minutes))),
  COALESCE(v_req.interval_end_at,pg_catalog.upper(private.tt_ot_regular_extension_range(v_start,v_req.duration_minutes))),v_req.id) THEN
  RAISE EXCEPTION 'Overtime interval overlaps or cannot be separated from an existing active request' USING ERRCODE='PT409';
 END IF;$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Approval interval recheck source drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);
 old:=$old$ UPDATE public.timetracker_ot_requests SET status=p_decision,decided_by=v_actor,decided_at=v_now,attendance_record_id=v_id,attendance_clock_in_at=v_start WHERE id=p_request_id;$old$;
 replacement:=old||$new$
 IF p_decision='Approved' AND v_id IS NOT NULL THEN
  UPDATE private.tt_auto_clockout_sessions SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,updated_at=pg_catalog.clock_timestamp()
  WHERE workspace_id=v_ws AND board_id=p_board_id AND employee_id=v_owner AND record_id=v_id
   AND clock_in_at=v_start AND status='MONITORING' AND threshold_at>v_now;
 END IF;$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Approval cutoff refresh source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)'::regprocedure);
 old:=$old$ IF p_decision='Approved' AND (CASE
  WHEN v_req.ot_policy='duration-v1' AND v_req.interval_start_at IS NULL THEN
   EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=v_ws AND r.owner_id=v_owner AND r.ot_date=v_req.ot_date
     AND r.id<>v_req.id AND r.status IN ('Submitted','Approved') AND r.submission_source<>'manual_admin')
   OR private.tt_ot_regular_manual_conflicts(v_ws,v_owner,v_req.ot_date,
    private.tt_ot_regular_clock_in(v_ws,v_owner,v_req.ot_date,v_req.attendance_clock_in_at),v_req.duration_minutes)
  WHEN v_req.submission_source='manual_admin' AND v_req.interval_start_at IS NOT NULL THEN
   private.tt_ot_manual_interval_conflicts(v_ws,v_owner,v_req.ot_date,v_req.interval_start_at,v_req.interval_end_at,v_req.id)
  ELSE private.tt_ot_interval_conflicts(
  v_ws,v_owner,v_req.ot_date,
  CASE WHEN v_req.interval_start_at IS NOT NULL THEN v_req.interval_start_at
   WHEN v_req.ot_policy='legacy-range' AND v_req.start_time IS NOT NULL
    THEN (v_req.ot_date+v_req.start_time) AT TIME ZONE 'Asia/Manila' END,
  CASE WHEN v_req.interval_end_at IS NOT NULL THEN v_req.interval_end_at
   WHEN v_req.ot_policy='legacy-range' AND v_req.end_time IS NOT NULL
    THEN (v_req.ot_date+v_req.end_time) AT TIME ZONE 'Asia/Manila' END,
  v_req.id) END) THEN$old$;
 IF old IS NULL OR pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Decision correction guard source drift'; END IF;
 replacement:=$new$ IF p_decision='Approved' AND private.tt_ot_interval_conflicts(v_ws,v_owner,v_req.ot_date,
  pg_catalog.lower(private.tt_ot_effective_range(v_req)),pg_catalog.upper(private.tt_ot_effective_range(v_req)),v_req.id) THEN$new$;
 EXECUTE pg_catalog.replace(d,old,replacement);

 d:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
 old:=$old$private.tt_duration_ot_cutoff(v_clock_in,v_threshold,private.tt_duration_ot_worker_minutes(
        v_session.workspace_id,v_session.employee_id,v_session.record_id,v_clock_in,v_threshold,v_state))$old$;
 replacement:=$new$private.tt_duration_ot_worker_cutoff(v_session.workspace_id,v_session.employee_id,v_session.record_id,v_clock_in,v_threshold,v_state)$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Exact worker cutoff source drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);
 old:=$old$AND r.ot_date=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date$old$;
 replacement:=$new$AND (r.ot_date=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date OR
           (r.interval_start_at IS NOT NULL AND r.ot_date=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date+1))$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Overnight worker candidate source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure);
 old:=$old$private.tt_duration_ot_completed_credit(v_attendance_state,r.owner_id,r.ot_date,r.attendance_record_id,
    r.attendance_clock_in_at,r.duration_minutes,r.decided_at)$old$;
 replacement:=$new$private.tt_ot_request_completed_credit(v_attendance_state,r)$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'Request credit projection source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$patch$;
COMMIT;
