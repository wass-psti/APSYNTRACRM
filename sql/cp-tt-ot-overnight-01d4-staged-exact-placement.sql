-- CP-TT-OT-OVERNIGHT-01D.4 — exact-minute placement candidate.
-- Disposable certification only; not a registered production migration.
-- Do not activate separately from cumulative attendance reconciliation.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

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
NOTIFY pgrst,'reload schema';
COMMIT;
