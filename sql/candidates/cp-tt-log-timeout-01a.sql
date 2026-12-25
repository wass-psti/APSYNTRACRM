-- CP-TT-LOG-TIMEOUT-01A: parse shared attendance once and reuse the matching employee/day records.
-- Do not change signed scope, authority conditions, response fields, or configured statement timeouts.
DO $guard$
BEGIN
 IF pg_catalog.md5(pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure)) <> '604147efa6d2764e093a54e0ed4cfd14' THEN
  RAISE EXCEPTION 'TimeTracker OT snapshot has drifted; reconcile and revalidate before applying.';
 END IF;
END
$guard$;

CREATE OR REPLACE FUNCTION public.timetracker_ot_snapshot(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_user uuid:=auth.uid();
 v_ws uuid;
 v_bootstrap boolean;
 v_manual_admin boolean; v_hr boolean; v_ot_approver boolean; v_attendance_state jsonb;
 v_rows jsonb;
 v_can_file boolean; v_may_self_decide boolean;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_bootstrap:=false;
 v_manual_admin:=COALESCE(private.tt_role_in_workspace(v_user,v_ws)='System Admin',false)
  OR COALESCE(public.is_platform_admin(v_user),false);
 v_hr:=COALESCE(private.tt_role_in_workspace(v_user,v_ws)='HR',false);
 v_ot_approver:=private.tt_ot_can_decide(v_user,v_ws,NULL);
 v_can_file:=private.tt_ot_can_file_on_behalf(v_user,v_ws);
 v_may_self_decide:=private.tt_ot_authority_may_self_decide(v_user,v_ws);
 SELECT e.value::jsonb INTO v_attendance_state FROM public.module_state_entries e
 WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
 AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';

 WITH attendance_rows AS MATERIALIZED (
  SELECT x.elem,x.record_order,x.elem->>'ownerId' AS owner_key,
   CASE WHEN pg_catalog.pg_input_is_valid(x.elem#>>'{clockIn,timestamp}','timestamp with time zone')
    THEN ((x.elem#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date END AS attendance_day
  FROM pg_catalog.jsonb_array_elements(
   CASE WHEN pg_catalog.jsonb_typeof(v_attendance_state->'records')='array'
    THEN v_attendance_state->'records' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS x(elem,record_order)
 ), attendance_days AS MATERIALIZED (
  SELECT owner_key,attendance_day,pg_catalog.jsonb_build_object('records',pg_catalog.jsonb_agg(elem ORDER BY record_order)) AS state
  FROM attendance_rows WHERE attendance_day IS NOT NULL
  GROUP BY owner_key,attendance_day
 ), request_owners AS MATERIALIZED (
  SELECT DISTINCT r.owner_id FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=v_ws AND r.status<>'Withdrawn'
 ), owner_permissions AS MATERIALIZED (
  SELECT owner_id,private.tt_ot_can_decide(v_user,v_ws,owner_id) AS can_decide FROM request_owners
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',r.id::text,
  'ownerId','cloud:'||r.owner_id::text,
  'name',coalesce(p.display_name,'Former workforce member'),
  'date',r.ot_date::text,
    'durationMinutes',r.duration_minutes,'otPolicy',r.ot_policy,'intervalStartAt',r.interval_start_at,'intervalEndAt',r.interval_end_at,
  'attendanceRecordId',r.attendance_record_id,
  'attendanceClockInAt',r.attendance_clock_in_at,
  'attendanceCredit',CASE WHEN r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.status='Approved' THEN
   private.tt_ot_request_completed_credit(ad.state,r) END,
  'attendanceFound',ad.state IS NOT NULL,'canEditRequest',((r.status='Submitted' AND r.submitted_by=v_user) OR (op.can_decide AND r.status IN ('Submitted','Approved','Rejected') AND (r.submission_source='manual_admin' OR wm.user_id IS NOT NULL) AND (r.status='Submitted' OR r.owner_id<>v_user OR v_bootstrap OR v_may_self_decide))),'canDeleteRequest',(op.can_decide AND r.status IN ('Submitted','Approved','Rejected') AND (r.submission_source='manual_admin' OR wm.user_id IS NOT NULL)),'canEditDecision',(op.can_decide AND r.status IN ('Approved','Rejected')
    AND (r.submission_source='manual_admin' OR wm.user_id IS NOT NULL)
    AND (r.owner_id<>v_user OR v_bootstrap OR v_may_self_decide)),
  'canReviewOt',(op.can_decide AND r.status='Submitted'
    AND (r.submission_source='manual_admin' OR wm.user_id IS NOT NULL)
    AND (r.owner_id<>v_user OR v_bootstrap OR v_may_self_decide)), 
  'canReviewDuration',(op.can_decide AND r.ot_policy IN ('duration-v1','manual-duration-v1')
    AND r.status='Submitted' AND (r.owner_id<>v_user OR v_bootstrap OR v_may_self_decide)
    AND (r.submission_source='manual_admin' OR wm.user_id IS NOT NULL)),
  'task',r.reason,
  'status',r.status,
  'submissionSource',r.submission_source,
  'isManual',(r.submission_source='manual_admin'),
  'submittedAt',r.submitted_at,
  'canWithdraw',(r.status='Submitted' AND coalesce(r.submitted_by,CASE WHEN r.submission_source='employee' THEN r.owner_id END)=v_user),
  'submittedBy',CASE WHEN v_bootstrap OR
    (v_can_file AND r.submission_source='manual_admin')
    THEN r.submitted_by::text ELSE NULL END,
  'submittedByName',CASE WHEN v_bootstrap OR
    (v_can_file AND r.submission_source='manual_admin')
    THEN coalesce(submitter.display_name,'TimeTracker administrator') ELSE NULL END,
  'filedByName',(SELECT pr.display_name FROM public.profiles pr
    WHERE pr.id=coalesce(r.submitted_by,CASE WHEN r.submission_source='employee' THEN r.owner_id END)),
  'reviewerName',CASE WHEN r.status IN ('Approved','Rejected') THEN
    (SELECT pr.display_name FROM public.profiles pr WHERE pr.id=r.decided_by) ELSE NULL END,
  'decidedAt',r.decided_at,
  'decidedBy',CASE WHEN v_bootstrap OR
    (v_can_file AND r.submission_source='manual_admin')
    THEN r.decided_by::text ELSE NULL END)
  ORDER BY r.ot_date DESC,r.submitted_at DESC),'[]'::jsonb)
 INTO v_rows
 FROM public.timetracker_ot_requests r
 LEFT JOIN public.profiles p ON p.id=r.owner_id
 LEFT JOIN public.workspace_members wm ON wm.user_id=r.owner_id
  AND wm.workspace_id=v_ws AND wm.active
 LEFT JOIN public.profiles submitter ON submitter.id=r.submitted_by
 LEFT JOIN owner_permissions op ON op.owner_id IS NOT DISTINCT FROM r.owner_id
 LEFT JOIN attendance_days ad ON ad.owner_key='cloud:'||r.owner_id::text AND ad.attendance_day=r.ot_date
 WHERE r.workspace_id=v_ws AND r.status<>'Withdrawn' AND (
   v_bootstrap
   OR (r.submission_source='manual_admin' AND (v_can_file OR op.can_decide))
   OR (wm.user_id IS NOT NULL AND (r.owner_id=v_user OR v_can_file OR op.can_decide))
  );

 RETURN jsonb_build_object(
  'mode','ACTIVE',
  'workspaceId',v_ws::text,
  'actorId',v_user::text,
  'scope',CASE WHEN v_ot_approver OR v_can_file THEN 'AUTHORIZED_WORKSPACE_TEAM'
    ELSE 'OWN_OT_ONLY' END,
  'bootstrapApprover',false,'ojtInterns',CASE WHEN v_can_file THEN private.tt_ojt_active_interns(v_ws,p_board_id) ELSE '[]'::jsonb END,'ojtOvertime',CASE WHEN v_ot_approver OR v_can_file THEN private.tt_ojt_ot_rows(v_ws,p_board_id,true) ELSE '[]'::jsonb END,'durationOtContract','tt-duration-ot-1','exactPlacementOtContract','tt-ot-exact-placement-1',
  'durationOtHrApprover',(v_hr AND v_ot_approver),'durationOtApprover',v_ot_approver,'departmentOtApprover',COALESCE(private.tt_ot_authority_is_approver(v_user,v_ws),false),'otSelfApprover',COALESCE(v_may_self_decide,false),'otApprovalDepartments',COALESCE((SELECT pg_catalog.jsonb_agg(a.department ORDER BY a.department) FROM private.tt_ot_approval_authority a WHERE a.workspace_id=v_ws AND a.user_id=v_user AND a.enabled AND a.scope='department'),'[]'::jsonb),
  'manualOtManager',v_can_file,
  'rows',v_rows
 );
END
$function$
;
