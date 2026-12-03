-- CP-TT-OT-OVERNIGHT-01D: first reconciliation slice, disposable candidate.
-- Preserve one regular-duration extension per employee/work date, and allow it
-- to coexist with explicit, disjoint administrative OT. Do not change the
-- scheduler, request schema, role grants or historical rows in this slice.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('private.tt_ot_interval_conflicts(uuid,uuid,date,timestamptz,timestamptz,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_duration_ot_cutoff(timestamptz,timestamptz,integer)') IS NULL THEN
  RAISE EXCEPTION '01D requires the deployed interval and duration cutoff contracts';
 END IF;
END;
$preflight$;

-- The ordinary duration represents a continuous credited-time extension of the
-- regular attendance cutoff, not an invented midnight or wall-clock interval.
CREATE FUNCTION private.tt_ot_regular_extension_range(p_clock_in timestamptz,p_minutes integer)
RETURNS tstzrange LANGUAGE sql STABLE SET search_path=''
AS $f$
 SELECT CASE WHEN p_clock_in IS NOT NULL AND p_minutes BETWEEN 30 AND 360 THEN
  pg_catalog.tstzrange(private.tt_auto_clockout_threshold(p_clock_in),
   private.tt_duration_ot_cutoff(p_clock_in,private.tt_auto_clockout_threshold(p_clock_in),p_minutes),'[)')
 END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_regular_extension_range(timestamptz,integer)
 FROM PUBLIC,anon,authenticated,service_role;

-- A bound attendance timestamp is authoritative. For an unbound request, use
-- exactly one open canonical record for the Philippine work date, or no range.
CREATE FUNCTION private.tt_ot_regular_clock_in(p_ws uuid,p_owner uuid,p_day date,p_bound timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path=''
AS $f$
DECLARE v_state jsonb;v_count integer;v_record jsonb;
BEGIN
 IF p_bound IS NOT NULL THEN RETURN p_bound; END IF;
 SELECT e.value::jsonb INTO v_state FROM public.module_state_entries e
 WHERE e.workspace_id=p_ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(v_state,p_owner,p_day);
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_record FROM private.tt_duration_ot_matching_records(v_state,p_owner,p_day) r;
 IF v_record->'clockOut' IS NOT NULL AND v_record->'clockOut'<>'null'::jsonb THEN RETURN NULL; END IF;
 RETURN (v_record#>>'{clockIn,timestamp}')::timestamptz;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_regular_clock_in(uuid,uuid,date,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

-- Compare actual administrative ranges against the proposed regular extension.
-- Unknown historical durations retain the conservative same-date fallback.
CREATE FUNCTION private.tt_ot_regular_manual_conflicts(p_ws uuid,p_owner uuid,p_day date,p_clock_in timestamptz,p_minutes integer)
RETURNS boolean LANGUAGE sql STABLE SET search_path=''
AS $f$
 SELECT EXISTS (
  SELECT 1 FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=p_ws AND r.owner_id=p_owner AND r.submission_source='manual_admin'
   AND r.status IN ('Submitted','Approved') AND r.ot_date BETWEEN p_day-1 AND p_day+1
   AND CASE
    WHEN p_clock_in IS NULL THEN r.ot_date=p_day
    WHEN r.interval_start_at IS NOT NULL AND r.interval_end_at IS NOT NULL THEN
     private.tt_ot_regular_extension_range(p_clock_in,p_minutes) &&
      pg_catalog.tstzrange(r.interval_start_at,r.interval_end_at,'[)')
    WHEN r.ot_policy='legacy-range' AND r.start_time IS NOT NULL AND r.end_time IS NOT NULL THEN
     private.tt_ot_regular_extension_range(p_clock_in,p_minutes) &&
      pg_catalog.tstzrange((r.ot_date+r.start_time) AT TIME ZONE 'Asia/Manila',
       (r.ot_date+r.end_time) AT TIME ZONE 'Asia/Manila','[)')
    ELSE r.ot_date=p_day
   END
 );
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_regular_manual_conflicts(uuid,uuid,date,timestamptz,integer)
 FROM PUBLIC,anon,authenticated,service_role;

-- Administrative explicit intervals use known ordinary attendance extensions
-- in either filing order. All other existing conflict semantics are retained.
CREATE FUNCTION private.tt_ot_manual_interval_conflicts(p_ws uuid,p_owner uuid,p_day date,p_start timestamptz,p_end timestamptz,p_exclude uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=''
AS $f$
 SELECT EXISTS (
  SELECT 1 FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=p_ws AND r.owner_id=p_owner AND r.status IN ('Submitted','Approved')
   AND r.id IS DISTINCT FROM p_exclude AND r.ot_date BETWEEN p_day-1 AND p_day+1
   AND CASE
    WHEN p_start IS NULL OR p_end IS NULL THEN r.ot_date=p_day
    WHEN r.interval_start_at IS NOT NULL AND r.interval_end_at IS NOT NULL THEN
     p_start<r.interval_end_at AND p_end>r.interval_start_at
    WHEN r.ot_policy='legacy-range' AND r.start_time IS NOT NULL AND r.end_time IS NOT NULL THEN
     p_start<((r.ot_date+r.end_time) AT TIME ZONE 'Asia/Manila')
     AND p_end>((r.ot_date+r.start_time) AT TIME ZONE 'Asia/Manila')
    WHEN r.ot_policy='duration-v1' THEN COALESCE(
     pg_catalog.tstzrange(p_start,p_end,'[)') &&
      private.tt_ot_regular_extension_range(private.tt_ot_regular_clock_in(r.workspace_id,r.owner_id,r.ot_date,r.attendance_clock_in_at),r.duration_minutes),
     r.ot_date=p_day)
    ELSE r.ot_date=p_day
   END
 );
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_manual_interval_conflicts(uuid,uuid,date,timestamptz,timestamptz,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE d text;old text;replacement text;
BEGIN
 -- Preserve the existing one-active-employee-duration contract; only replace
 -- the unconditional manual/employee date collision with real interval checks.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_duration(uuid,date,integer,text)'::regprocedure);
 old:=$old$  AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this date' USING ERRCODE='23505'; END IF;$old$;
 replacement:=$new$  AND r.status IN ('Submitted','Approved') AND r.submission_source<>'manual_admin') THEN
  RAISE EXCEPTION 'An active OT request already exists for this date' USING ERRCODE='23505'; END IF;
 IF private.tt_ot_interval_conflicts(v_ws,v_actor,p_date,
  pg_catalog.lower(private.tt_ot_regular_extension_range(v_start,p_duration_minutes)),
  pg_catalog.upper(private.tt_ot_regular_extension_range(v_start,p_duration_minutes)),NULL) THEN
  RAISE EXCEPTION 'Overtime interval overlaps or cannot be separated from an existing active request' USING ERRCODE='23P01';
 END IF;$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Regular duration submission source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- Check again at approval using the existing canonical attendance resolution.
 -- Manual overtime never contributes to the ordinary attendance extension.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure);
 old:=$old$ UPDATE public.timetracker_ot_requests SET status=p_decision,decided_by=v_actor,decided_at=v_now,attendance_record_id=v_id,attendance_clock_in_at=v_start WHERE id=p_request_id;$old$;
 replacement:=$new$ IF p_decision='Approved' AND v_req.interval_start_at IS NULL
  AND private.tt_ot_regular_manual_conflicts(v_ws,v_owner,v_req.ot_date,v_start,v_req.duration_minutes) THEN
  RAISE EXCEPTION 'Overtime interval overlaps or cannot be separated from an existing administrative request' USING ERRCODE='PT409';
 END IF;
 UPDATE public.timetracker_ot_requests SET status=p_decision,decided_by=v_actor,decided_at=v_now,attendance_record_id=v_id,attendance_clock_in_at=v_start WHERE id=p_request_id;$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Regular duration approval source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- Existing explicit manual filing supports the reverse filing order.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)'::regprocedure);
 old:='private.tt_ot_interval_conflicts(v_ws,p_owner_id,p_date,v_start_at,v_end_at,NULL)';
 replacement:='private.tt_ot_manual_interval_conflicts(v_ws,p_owner_id,p_date,v_start_at,v_end_at,NULL)';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Manual interval submission source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- First manual approval must also use the current interval evidence.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)'::regprocedure);
 old:=$old$ UPDATE public.timetracker_ot_requests SET status=p_decision,$old$;
 replacement:=$new$ IF p_decision='Approved' AND EXISTS (
  SELECT 1 FROM public.timetracker_ot_requests r WHERE r.id=p_request_id
   AND r.workspace_id=v_ws AND r.interval_start_at IS NOT NULL
   AND private.tt_ot_manual_interval_conflicts(v_ws,v_owner,r.ot_date,r.interval_start_at,r.interval_end_at,r.id)
 ) THEN
  RAISE EXCEPTION 'Cannot approve this request because its interval overlaps another active overtime request' USING ERRCODE='PT409';
 END IF;
 UPDATE public.timetracker_ot_requests SET status=p_decision,$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Manual interval approval source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- Corrected decisions use the same two specialized conflict paths, with
 -- the ordinary duration approval RPC retaining the authoritative recheck.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)'::regprocedure);
 old:=$old$ IF p_decision='Approved' AND private.tt_ot_interval_conflicts(
  v_ws,v_owner,v_req.ot_date,$old$;
 replacement:=$new$ IF p_decision='Approved' AND (CASE
  WHEN v_req.ot_policy='duration-v1' AND v_req.interval_start_at IS NULL THEN
   EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=v_ws AND r.owner_id=v_owner AND r.ot_date=v_req.ot_date
     AND r.id<>v_req.id AND r.status IN ('Submitted','Approved') AND r.submission_source<>'manual_admin')
   OR private.tt_ot_regular_manual_conflicts(v_ws,v_owner,v_req.ot_date,
    private.tt_ot_regular_clock_in(v_ws,v_owner,v_req.ot_date,v_req.attendance_clock_in_at),v_req.duration_minutes)
  WHEN v_req.submission_source='manual_admin' AND v_req.interval_start_at IS NOT NULL THEN
   private.tt_ot_manual_interval_conflicts(v_ws,v_owner,v_req.ot_date,v_req.interval_start_at,v_req.interval_end_at,v_req.id)
  ELSE private.tt_ot_interval_conflicts(
  v_ws,v_owner,v_req.ot_date,$new$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Decision correction source drift'; END IF;
 d:=pg_catalog.replace(d,old,replacement);
 old:='  v_req.id) THEN';
 replacement:='  v_req.id) END) THEN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Decision correction end source drift'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$patch$;
COMMIT;
