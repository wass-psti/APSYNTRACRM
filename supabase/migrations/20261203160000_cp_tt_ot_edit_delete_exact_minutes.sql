-- CP-TT-OT-EXACT-01: exact-minute overtime, request editing and deletion.
--
--  * Overtime is any whole number of minutes from 1 minute to 8 hours (480 min)
--    for employee and administrative duration requests. Interval requests keep
--    their own 30-minute rule.
--  * Editing reason and duration (timetracker_ot_edit_request):
--     - the filer (employee, or the admin who filed it) while the request is pending;
--     - System Admin / HR / platform Admin / Bootstrap at any stage. When an
--       approved request's duration changes, the old overtime is removed from the
--       attendance log and the new overtime is applied (completed logs now;
--       active logs through the auto clock-out scheduler).
--  * Deleting (timetracker_ot_delete_request): System Admin / HR / platform Admin /
--    Bootstrap at any stage. Deleting an approved request removes its overtime
--    from the log. The row is kept as 'Withdrawn' with a 'deleted' audit event.
--
-- Requires 20261203130000 and 20261203150000. Anchors are single-line only.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_duration(uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_snapshot(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_duration_ot_cutoff(timestamp with time zone,timestamp with time zone,integer)') IS NULL
  OR pg_catalog.to_regclass('public.timetracker_ot_requests') IS NULL
  OR pg_catalog.to_regclass('public.timetracker_ot_audit') IS NULL THEN
  RAISE EXCEPTION 'Exact-minute OT prerequisites missing (apply 20261203130000 and 20261203150000 first)' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regprocedure('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)') IS NOT NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_delete_request(uuid,uuid,text)') IS NOT NULL THEN
  RAISE EXCEPTION 'OT edit/delete RPC already exists; inspect before replay' USING ERRCODE='55000';
 END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy; retry migration after worker exits' USING ERRCODE='55P03';
 END IF;
END;
$preflight$;

-- ---------------------------------------------------------------------------
-- Constraints: 1..480 minutes; audit events for edits and deletions
-- ---------------------------------------------------------------------------
ALTER TABLE public.timetracker_ot_requests
 DROP CONSTRAINT timetracker_ot_requests_duration_minutes_check,
 ADD CONSTRAINT timetracker_ot_requests_duration_minutes_check CHECK (duration_minutes BETWEEN 1 AND 480);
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
     AND duration_minutes=(extract(epoch FROM interval_end_at-interval_start_at)/60)::integer
     AND duration_minutes BETWEEN 30 AND 360 AND duration_minutes%30=0)))
  OR (ot_policy='manual-duration-v1' AND submission_source='manual_admin' AND start_time IS NULL AND end_time IS NULL
   AND submitted_by IS NOT NULL AND attendance_record_id IS NULL AND attendance_clock_in_at IS NULL
   AND ((interval_start_at IS NULL AND interval_end_at IS NULL)
    OR (interval_start_at IS NOT NULL AND interval_end_at IS NOT NULL AND interval_end_at>interval_start_at
     AND (interval_start_at AT TIME ZONE 'Asia/Manila')::date=ot_date
     AND duration_minutes=(extract(epoch FROM interval_end_at-interval_start_at)/60)::integer
     AND duration_minutes BETWEEN 30 AND 360 AND duration_minutes%30=0))
   AND duration_minutes BETWEEN 1 AND 480));
ALTER TABLE public.timetracker_ot_audit
 DROP CONSTRAINT timetracker_ot_audit_event_check,
 ADD CONSTRAINT timetracker_ot_audit_event_check
 CHECK(event IN ('submitted','approved','rejected','withdrawn','decision_edited','edited','deleted'));

-- ---------------------------------------------------------------------------
-- Exact-minute cutoff and attendance adjustment
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.tt_duration_ot_cutoff(p_clock_in timestamptz,p_threshold timestamptz,p_minutes integer)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE lo integer:=0; hi integer:=172800000; mid integer; target bigint;
BEGIN
 IF p_minutes=0 THEN RETURN p_threshold; END IF;
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in)
  OR p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 480 THEN
  RAISE EXCEPTION 'Invalid duration cutoff inputs' USING ERRCODE='22023'; END IF;
 target:=(540+p_minutes)::bigint*60000;
 IF private.tt_attendance_credited_ms(p_clock_in,p_clock_in+hi*INTERVAL '1 millisecond')<target THEN
  RAISE EXCEPTION 'Extended credited threshold outside supported window'; END IF;
 WHILE lo<hi LOOP
  mid:=lo+(hi-lo)/2;
  IF private.tt_attendance_credited_ms(p_clock_in,p_clock_in+mid*INTERVAL '1 millisecond')>=target
  THEN hi:=mid; ELSE lo:=mid+1; END IF;
 END LOOP;
 RETURN p_clock_in+lo*INTERVAL '1 millisecond';
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_cutoff(timestamptz,timestamptz,integer)
 FROM PUBLIC,anon,authenticated,service_role;

DO $adjust$
DECLARE d text; old text:='OR p_minutes IS NULL OR p_minutes NOT BETWEEN 30 AND 360';
BEGIN
 d:=pg_catalog.pg_get_functiondef('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)'::regprocedure);
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT attendance adjustment range drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'OR p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 480');
END;
$adjust$;
REVOKE ALL ON FUNCTION private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)
 FROM PUBLIC,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- Filing with exact minutes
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
 IF p_date IS NULL OR p_date<v_today-30 OR p_date>v_today+7
  OR p_duration_minutes IS NULL OR p_duration_minutes NOT BETWEEN 1 AND 480
  OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Select a date within the past 30 or next 7 days, 1 minute to 8 hours, and a valid reason' USING ERRCODE='22023';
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

CREATE OR REPLACE FUNCTION public.timetracker_ot_submit_manual_duration(
 p_board_id uuid,p_owner_id uuid,p_date date,p_duration_minutes integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_today date; v_id uuid;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws)='System Admin',false)
   OR COALESCE(public.is_platform_admin(v_actor),false)) THEN
  RAISE EXCEPTION 'System Admin or platform Admin manual OT submission required' USING ERRCODE='42501';
 END IF;
 IF p_owner_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.profiles p
  JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.workspace_id=v_ws AND wm.active
  WHERE p.id=p_owner_id AND p.status='active' AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL) THEN
  RAISE EXCEPTION 'Select an active TimeTracker employee in this workspace' USING ERRCODE='22023';
 END IF;
 v_today:=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 IF p_date IS NULL OR p_date>v_today+7
  OR p_duration_minutes IS NULL OR p_duration_minutes NOT BETWEEN 1 AND 480
  OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Manual duration OT requires a date no later than 7 days ahead, 1 minute to 8 hours and a valid reason'
   USING ERRCODE='22023';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||p_owner_id::text,0));
 IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=v_ws AND r.owner_id=p_owner_id AND r.ot_date=p_date AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this employee and date' USING ERRCODE='23505';
 END IF;
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,submitted_by,submission_source,ot_policy)
 VALUES(v_ws,p_owner_id,p_date,NULL,NULL,p_duration_minutes,v_reason,v_actor,'manual_admin','manual-duration-v1')
 RETURNING id INTO v_id;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,v_id,v_actor,'submitted',pg_catalog.jsonb_build_object(
  'submissionSource','manual_admin','otPolicy','manual-duration-v1',
  'ownerId',p_owner_id::text,'otDate',p_date::text,'durationMinutes',p_duration_minutes));
 RETURN pg_catalog.jsonb_build_object('id',v_id::text,'workspaceId',v_ws::text,'ownerId','cloud:'||p_owner_id::text,
  'submittedBy',v_actor::text,'submissionSource','manual_admin','status','Submitted',
  'otPolicy','manual-duration-v1','durationMinutes',p_duration_minutes);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Edit reason and exact duration
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.timetracker_ot_edit_request(p_board_id uuid,p_request_id uuid,
 p_expected_status text,p_duration_minutes integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_bootstrap boolean; v_approver boolean;
 v_owner uuid; v_req public.timetracker_ot_requests%ROWTYPE; v_changed boolean;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,'')); v_out jsonb; v_in jsonb;
 v_apply boolean:=false;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 v_approver:=COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap;
 IF v_actor IS NULL THEN RAISE EXCEPTION 'Signed TimeTracker session required' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_expected_status IS NULL OR p_expected_status NOT IN ('Submitted','Approved','Rejected')
  OR p_duration_minutes IS NULL OR p_duration_minutes NOT BETWEEN 1 AND 480
  OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Enter 1 minute to 8 hours and a reason of 10–500 characters' USING ERRCODE='22023';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests WHERE id=p_request_id AND workspace_id=v_ws;
 IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner FOR UPDATE;
 IF NOT FOUND OR v_req.status IS DISTINCT FROM p_expected_status THEN
  RAISE EXCEPTION 'OT request changed; refresh and try again' USING ERRCODE='PT409';
 END IF;
 -- Filer while pending; approvers at any stage (no post-decision self-edit
 -- except Bootstrap, matching decision-correction rules).
 IF NOT ((v_req.status='Submitted' AND v_req.submitted_by=v_actor)
   OR (v_approver AND (v_req.status='Submitted' OR v_req.owner_id<>v_actor OR v_bootstrap)
    AND (v_req.submission_source='manual_admin' OR EXISTS(SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id=v_ws AND wm.user_id=v_owner AND wm.active)))) THEN
  RAISE EXCEPTION 'Only the filer (while pending) or System Admin / HR may edit this OT request' USING ERRCODE='42501';
 END IF;
 v_changed:=p_duration_minutes IS DISTINCT FROM v_req.duration_minutes;
 IF v_req.ot_policy='legacy-range' AND v_changed THEN
  RAISE EXCEPTION 'Only the reason of a legacy time-range request can be edited' USING ERRCODE='22023';
 END IF;
 IF NOT v_changed AND v_reason=v_req.reason THEN
  RETURN pg_catalog.jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,'status',v_req.status,
   'durationMinutes',v_req.duration_minutes,'reason',v_req.reason,'editedBy',v_actor::text,
   'otPolicy',v_req.ot_policy,'unchanged',true);
 END IF;

 -- Approved overtime already applied to a log moves with the new duration.
 v_apply:=v_changed AND v_req.status='Approved'
  AND (v_req.ot_policy='manual-duration-v1'
   OR (v_req.ot_policy='duration-v1' AND v_req.attendance_record_id IS NOT NULL));
 IF v_apply THEN
  v_out:=private.tt_ot_attendance_adjust(v_ws,p_board_id,v_actor,v_owner,p_request_id,
   v_req.ot_date,v_req.duration_minutes,v_req.attendance_record_id,'revoke',false);
 END IF;
 UPDATE public.timetracker_ot_requests SET duration_minutes=p_duration_minutes,reason=v_reason,
  interval_start_at=CASE WHEN v_changed THEN NULL ELSE interval_start_at END,
  interval_end_at=CASE WHEN v_changed THEN NULL ELSE interval_end_at END
 WHERE id=p_request_id;
 IF v_apply THEN
  v_in:=private.tt_ot_attendance_adjust(v_ws,p_board_id,v_actor,v_owner,p_request_id,
   v_req.ot_date,p_duration_minutes,v_req.attendance_record_id,'grant',true);
 END IF;
 -- Active sessions re-evaluate the extended cutoff with the new duration.
 IF v_changed AND v_req.status='Approved' THEN
  UPDATE private.tt_auto_clockout_sessions SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,
   updated_at=pg_catalog.clock_timestamp()
  WHERE workspace_id=v_ws AND board_id=p_board_id AND employee_id=v_owner
   AND status IN ('MONITORING','GRACE','OVERTIME','ERROR');
 END IF;

 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,'edited',pg_catalog.jsonb_build_object(
  'status',v_req.status,'otPolicy',v_req.ot_policy,
  'previousDurationMinutes',v_req.duration_minutes,'durationMinutes',p_duration_minutes,
  'previousReason',v_req.reason,'reason',v_reason,
  'previousIntervalStartAt',v_req.interval_start_at,'previousIntervalEndAt',v_req.interval_end_at,
  'attendanceRemoved',v_out,'attendanceApplied',v_in));
 RETURN pg_catalog.jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,'status',v_req.status,
  'durationMinutes',p_duration_minutes,'reason',v_reason,'editedBy',v_actor::text,'otPolicy',v_req.ot_policy,
  'attendanceRemoved',v_out,'attendanceApplied',v_in);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_edit_request(uuid,uuid,text,integer,text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Delete at any stage (System Admin / HR)
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.timetracker_ot_delete_request(p_board_id uuid,p_request_id uuid,p_expected_status text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_owner uuid;
 v_req public.timetracker_ot_requests%ROWTYPE; v_out jsonb; v_now timestamptz:=pg_catalog.clock_timestamp();
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
   OR COALESCE(public.is_platform_admin(v_actor),false)
   OR COALESCE(public.apsyntra_role_is_bootstrap(),false)) THEN
  RAISE EXCEPTION 'System Admin or HR is required to delete OT requests' USING ERRCODE='42501';
 END IF;
 IF p_request_id IS NULL OR p_expected_status IS NULL OR p_expected_status NOT IN ('Submitted','Approved','Rejected') THEN
  RAISE EXCEPTION 'Invalid OT deletion' USING ERRCODE='22023';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests WHERE id=p_request_id AND workspace_id=v_ws;
 IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner FOR UPDATE;
 IF NOT FOUND OR v_req.status IS DISTINCT FROM p_expected_status THEN
  RAISE EXCEPTION 'OT request changed; refresh and try again' USING ERRCODE='PT409';
 END IF;
 IF v_req.submission_source<>'manual_admin' AND NOT EXISTS(SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id=v_ws AND wm.user_id=v_owner AND wm.active) THEN
  RAISE EXCEPTION 'OT request is outside the signed review scope' USING ERRCODE='42501';
 END IF;
 IF v_req.status='Approved' AND (v_req.ot_policy='manual-duration-v1'
   OR (v_req.ot_policy='duration-v1' AND v_req.attendance_record_id IS NOT NULL)) THEN
  v_out:=private.tt_ot_attendance_adjust(v_ws,p_board_id,v_actor,v_owner,p_request_id,
   v_req.ot_date,v_req.duration_minutes,v_req.attendance_record_id,'revoke',false);
 END IF;
 UPDATE public.timetracker_ot_requests SET status='Withdrawn',decided_by=v_actor,decided_at=v_now,
  attendance_record_id=NULL,attendance_clock_in_at=NULL
 WHERE id=p_request_id;
 IF v_req.status='Approved' THEN
  UPDATE private.tt_auto_clockout_sessions SET overtime_cutoff_at=NULL,last_evaluated_at=NULL,updated_at=v_now
  WHERE workspace_id=v_ws AND board_id=p_board_id AND employee_id=v_owner
   AND status IN ('MONITORING','GRACE','OVERTIME','ERROR');
 END IF;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,'deleted',pg_catalog.jsonb_build_object(
  'previousStatus',v_req.status,'previousDecidedBy',v_req.decided_by,'previousDecidedAt',v_req.decided_at,
  'otPolicy',v_req.ot_policy,'submissionSource',v_req.submission_source,'otDate',v_req.ot_date,
  'durationMinutes',v_req.duration_minutes,'reason',v_req.reason,
  'previousAttendanceRecordId',v_req.attendance_record_id,'attendanceRemoved',v_out));
 RETURN pg_catalog.jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,'status','Withdrawn',
  'previousStatus',v_req.status,'deletedBy',v_actor::text,'attendanceRemoved',v_out);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_delete_request(uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_delete_request(uuid,uuid,text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Signed snapshot capabilities for the new actions
-- ---------------------------------------------------------------------------
DO $snapshot$
DECLARE d text; old text:='''canEditDecision'',(v_ot_approver AND r.status IN (''Approved'',''Rejected'')';
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure);
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT snapshot capability anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,
  '''canEditRequest'',((r.status=''Submitted'' AND r.submitted_by=v_user) OR (v_ot_approver AND r.status IN (''Submitted'',''Approved'',''Rejected'') AND (r.submission_source=''manual_admin'' OR wm.user_id IS NOT NULL) AND (r.status=''Submitted'' OR r.owner_id<>v_user OR v_bootstrap))),'||
  '''canDeleteRequest'',(v_ot_approver AND r.status IN (''Submitted'',''Approved'',''Rejected'') AND (r.submission_source=''manual_admin'' OR wm.user_id IS NOT NULL)),'||
  old);
END;
$snapshot$;

COMMENT ON FUNCTION public.timetracker_ot_edit_request(uuid,uuid,text,integer,text) IS
 'Edits reason and exact duration (1–480 min): filer while pending, System Admin/HR any stage. Approved duration changes move the applied overtime on the attendance log.';
COMMENT ON FUNCTION public.timetracker_ot_delete_request(uuid,uuid,text) IS
 'System Admin/HR delete an OT request at any stage (kept as Withdrawn, audited). Approved overtime is removed from the attendance log.';

NOTIFY pgrst,'reload schema';
COMMIT;
