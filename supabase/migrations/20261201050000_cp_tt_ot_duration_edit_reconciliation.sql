-- CP-TT-OT-DURATION-EDIT-02
-- Allow HR/System Admin to correct both a finalized duration and its decision.
-- The permanent attendance UUID/clock-in binding is immutable; every edit
-- recalculates that exact attendance record and writes an immutable audit event.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

CREATE OR REPLACE FUNCTION public.timetracker_ot_edit_duration(
 p_board_id uuid,
 p_request_id uuid,
 p_expected_status text,
 p_expected_decided_at timestamptz,
 p_expected_duration_minutes integer,
 p_duration_minutes integer,
 p_decision text,
 p_attendance_record_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path=''
AS $f$
DECLARE
 v_ws uuid;
 v_actor uuid:=auth.uid();
 v_bootstrap boolean:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 v_owner uuid;
 v_req public.timetracker_ot_requests%ROWTYPE;
 v_state jsonb;
 v_record jsonb;
 v_record_id uuid;
 v_clock_in timestamptz;
 v_now timestamptz;
 v_previous_decided_by uuid;
 v_attendance_result jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR NOT (
  COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap
 ) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501';
 END IF;

 IF p_request_id IS NULL OR p_expected_status IS NULL
  OR p_expected_status NOT IN ('Approved','Rejected')
  OR p_expected_decided_at IS NULL
  OR p_expected_duration_minutes IS NULL
  OR p_expected_duration_minutes NOT BETWEEN 30 AND 360
  OR p_expected_duration_minutes%30<>0
  OR p_duration_minutes IS NULL
  OR p_duration_minutes NOT BETWEEN 30 AND 360
  OR p_duration_minutes%30<>0
  OR p_decision IS NULL OR p_decision NOT IN ('Approved','Rejected')
 THEN
  RAISE EXCEPTION 'Invalid finalized duration OT correction' USING ERRCODE='22023';
 END IF;

 -- Read the immutable owner first, then acquire the same lock order used by
 -- approval, deletion and the automatic worker before locking the request row.
 SELECT owner_id INTO v_owner
 FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws
  AND ot_policy IN ('duration-v1','manual-duration-v1');
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'OT request unavailable or self-review prohibited' USING ERRCODE='42501';
 END IF;

 PERFORM pg_catalog.pg_advisory_xact_lock_shared(
  pg_catalog.hashtextextended('tt-auto-clockout-control',0));
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('tt-auto-clockout-worker',0));
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));

 SELECT * INTO v_req
 FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner
  AND ot_policy IN ('duration-v1','manual-duration-v1')
 FOR UPDATE;
 IF NOT FOUND
  OR v_req.status IS DISTINCT FROM p_expected_status
  OR v_req.decided_at IS DISTINCT FROM p_expected_decided_at
  OR v_req.duration_minutes IS DISTINCT FROM p_expected_duration_minutes
  OR v_req.status NOT IN ('Approved','Rejected') THEN
  RAISE EXCEPTION 'OT decision or duration changed; refresh and try again' USING ERRCODE='PT409';
 END IF;
 IF v_req.status=p_decision AND v_req.duration_minutes=p_duration_minutes THEN
  RAISE EXCEPTION 'No OT changes were supplied' USING ERRCODE='22023';
 END IF;

 IF NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_owner)
  OR private.tt_role_in_workspace(v_owner,v_ws) IS NULL
  OR private.tt_role_in_workspace(v_owner,v_ws)='OJT' THEN
  RAISE EXCEPTION 'Employee no longer eligible for duration OT' USING ERRCODE='42501';
 END IF;
 IF v_req.submission_source<>'manual_admin' AND NOT EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id=v_ws AND wm.user_id=v_owner AND wm.active
 ) THEN
  RAISE EXCEPTION 'OT request is outside the signed review scope' USING ERRCODE='42501';
 END IF;

 -- An established binding is immutable. Only legacy unbound rows may be
 -- resolved here, and then only by the original submission-time priority or
 -- an explicit same-date attendance UUID supplied by the reviewer.
 IF v_req.attendance_record_id IS NOT NULL THEN
  v_record_id:=v_req.attendance_record_id;
  v_clock_in:=v_req.attendance_clock_in_at;
  IF v_clock_in IS NULL OR NOT pg_catalog.isfinite(v_clock_in)
   OR (p_attendance_record_id IS NOT NULL
       AND p_attendance_record_id IS DISTINCT FROM v_record_id) THEN
   RAISE EXCEPTION 'Permanent OT attendance binding cannot be changed' USING ERRCODE='PT409';
  END IF;
 ELSE
  SELECT e.value::jsonb INTO v_state
  FROM public.module_state_entries e
  WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
   AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
  FOR UPDATE;
  IF v_state IS NULL THEN
   RAISE EXCEPTION 'Canonical attendance state is unavailable' USING ERRCODE='55000';
  END IF;
  v_record:=private.tt_duration_ot_resolve_record(
   v_state,v_owner,v_req.ot_date,p_attendance_record_id,v_req.submitted_at);
  IF v_record IS NULL THEN
   RAISE EXCEPTION 'A unique or explicitly selected attendance record is required'
    USING ERRCODE='PT409';
  END IF;
  v_record_id:=(v_record->>'id')::uuid;
  v_clock_in:=(v_record#>>'{clockIn,timestamp}')::timestamptz;
  IF p_attendance_record_id IS NOT NULL
   AND v_record_id IS DISTINCT FROM p_attendance_record_id THEN
   RAISE EXCEPTION 'Selected attendance record conflicts with the original-session priority'
    USING ERRCODE='PT409';
  END IF;
 END IF;
 IF v_record_id IS NULL OR v_clock_in IS NULL OR NOT pg_catalog.isfinite(v_clock_in) THEN
  RAISE EXCEPTION 'OT attendance association is incomplete' USING ERRCODE='PT409';
 END IF;

 v_previous_decided_by:=v_req.decided_by;
 v_now:=pg_catalog.clock_timestamp();
 UPDATE public.timetracker_ot_requests
 SET duration_minutes=p_duration_minutes,
  status=p_decision,
  decided_by=v_actor,
  decided_at=v_now,
  attendance_record_id=COALESCE(attendance_record_id,v_record_id),
  attendance_clock_in_at=COALESCE(attendance_clock_in_at,v_clock_in)
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner
 RETURNING * INTO v_req;
 IF NOT FOUND OR v_req.attendance_record_id IS DISTINCT FROM v_record_id
  OR v_req.attendance_clock_in_at IS DISTINCT FROM v_clock_in THEN
  RAISE EXCEPTION 'OT request binding changed during correction' USING ERRCODE='PT409';
 END IF;

 INSERT INTO public.timetracker_ot_audit(
  workspace_id,request_id,actor_id,event,details
 )
 VALUES(
  v_ws,p_request_id,v_actor,'decision_edited',
  pg_catalog.jsonb_build_object(
   'previousStatus',p_expected_status,
   'status',p_decision,
   'previousDurationMinutes',p_expected_duration_minutes,
   'durationMinutes',p_duration_minutes,
   'previousDecidedAt',p_expected_decided_at,
   'previousDecidedBy',v_previous_decided_by,
   'otPolicy',v_req.ot_policy,
   'submissionSource',v_req.submission_source,
   'attendanceRecordId',v_record_id::text,
   'attendanceClockInAt',v_clock_in
  )
 );

 -- Reconciliation, canonical backup/revision, immutable attendance audit,
 -- projection and scheduler cutoff commit atomically with the OT edit.
 v_attendance_result:=private.tt_ot_reconcile_attendance(
  p_board_id,v_ws,v_owner,v_record_id,v_clock_in,v_actor);

 RETURN pg_catalog.jsonb_build_object(
  'id',p_request_id::text,
  'workspaceId',v_ws::text,
  'previousStatus',p_expected_status,
  'status',p_decision,
  'previousDurationMinutes',p_expected_duration_minutes,
  'durationMinutes',p_duration_minutes,
  'decidedBy',v_actor::text,
  'decidedAt',v_now,
  'otPolicy',v_req.ot_policy,
  'submissionSource',v_req.submission_source,
  'attendanceRecordId',v_record_id::text,
  'attendanceClockInAt',v_clock_in,
  'attendanceReconciliation',v_attendance_result
 );
END;
$f$;

REVOKE ALL ON FUNCTION public.timetracker_ot_edit_duration(
 uuid,uuid,text,timestamptz,integer,integer,text,uuid
) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_edit_duration(
 uuid,uuid,text,timestamptz,integer,integer,text,uuid
) TO authenticated;

COMMENT ON FUNCTION public.timetracker_ot_edit_duration(
 uuid,uuid,text,timestamptz,integer,integer,text,uuid
) IS
 'Edits a finalized duration OT decision and amount atomically; preserves the permanent attendance UUID and original clock-in, recalculates the same session and records immutable reviewer audit history.';

NOTIFY pgrst,'reload schema';
COMMIT;
