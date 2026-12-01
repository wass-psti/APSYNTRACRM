-- Rollback-only acceptance: late OT filed against a completed automatic session.
-- Also verifies explicit ambiguity handling, sole-Active priority, permanent UUID
-- binding, duration edits, reapproval, manual-clockout preservation and audit.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'apsyntra_tt_manual_hybrid_disposable' THEN
  RAISE EXCEPTION 'Disposable hybrid database required';
 END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.apsyntra_scoped_module_role(
 p_module_id text,p_user_id uuid,p_workspace_id uuid
)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $role$
 SELECT CASE WHEN public.is_platform_admin(p_user_id) THEN 'System Admin'
  WHEN p_user_id='21000000-0000-4000-8000-000000000003'::uuid THEN 'HR'
  ELSE 'Employee' END
$role$;

DO $late$
<<late_case>>
DECLARE
 ws constant uuid:='10000000-0000-4000-8000-000000000001';
 board constant uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
 admin constant uuid:='20000000-0000-4000-8000-000000000001';
 emp constant uuid:='21000000-0000-4000-8000-000000000001';
 hr constant uuid:='21000000-0000-4000-8000-000000000003';
 admin_session constant uuid:='22000000-0000-4000-8000-000000000002';
 emp_session constant uuid:='22000000-0000-4000-8000-000000000001';
 hr_session uuid:=gen_random_uuid();
 today date:=(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 admin_start timestamptz;
 started timestamptz;
 other_start timestamptz;
 other_end timestamptz;
 work_day date;
 base_cutoff timestamptz;
 generated_at timestamptz;
 generated_text text;
 start_text text;
 other_start_text text;
 other_end_text text;
 record_id uuid;
 other_id uuid:=gen_random_uuid();
 request_id uuid;
 epoch uuid;
 revision_before bigint;
 revision_after bigint;
 state jsonb;
 record jsonb;
 automatic_record jsonb;
 other_record jsonb;
 records jsonb;
 probe_state jsonb;
 active_probe jsonb;
 other_active_probe jsonb;
 resolved jsonb;
 receipt jsonb;
 queue jsonb;
 decided timestamptz;
 manual_out timestamptz;
 actual_out timestamptz;
 request_status text;
BEGIN
 INSERT INTO auth.sessions(id,user_id) VALUES(hr_session,hr);
 IF private.tt_role_in_workspace(hr,ws) IS DISTINCT FROM 'HR'
  OR private.tt_role_in_workspace(emp,ws) IS DISTINCT FROM 'Employee' THEN
  RAISE EXCEPTION 'Fixture scoped roles unavailable';
 END IF;

 PERFORM private.tt_activate_isolated_auto_clockout(today,0);
 -- Hold the worker lock for the duration of this rollback-only test so the
 -- fixture's synthetic completed session cannot be processed concurrently.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('tt-auto-clockout-worker',0));

 admin_start:=date_trunc('milliseconds',GREATEST(
  today::timestamp AT TIME ZONE 'Asia/Manila',
  pg_catalog.clock_timestamp()-INTERVAL '30 seconds'));

 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM set_config('request.jwt.claim.session_id',admin_session::text,true);
 PERFORM set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
  'sub',admin::text,'session_id',admin_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','System Admin',true);
 SELECT revision INTO revision_before FROM public.module_state_entries
 WHERE workspace_id=ws AND module_id='time-tracker'
  AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 receipt:=public.timetracker_attendance_admin_create(
  board,emp,admin_start,'Office-Base Duty',NULL,'Late OT reconciliation fixture',revision_before);
 record_id:=(receipt->>'recordId')::uuid;
 IF record_id IS NULL OR receipt->>'mode' IS DISTINCT FROM 'COMMITTED' THEN
  RAISE EXCEPTION 'Fixture active session creation failed: %',receipt;
 END IF;
 PERFORM private.tt_reconcile_auto_clockout_sessions();

 started:=date_trunc('milliseconds',pg_catalog.clock_timestamp()-INTERVAL '9 hours');
 IF (started AT TIME ZONE 'Asia/Manila')::time<TIME '02:00' THEN
  started:=date_trunc('milliseconds',started-INTERVAL '2 hours');
 END IF;
 work_day:=(started AT TIME ZONE 'Asia/Manila')::date;
 other_start:=started-INTERVAL '1 hour';
 other_end:=started-INTERVAL '30 minutes';
 base_cutoff:=private.tt_auto_clockout_threshold(started);
 generated_at:=date_trunc('milliseconds',pg_catalog.clock_timestamp());
 generated_text:=pg_catalog.to_char(generated_at AT TIME ZONE 'UTC',
  'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 start_text:=pg_catalog.to_char(started AT TIME ZONE 'UTC',
  'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 other_start_text:=pg_catalog.to_char(other_start AT TIME ZONE 'UTC',
  'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 other_end_text:=pg_catalog.to_char(other_end AT TIME ZONE 'UTC',
  'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

 UPDATE private.tt_auto_clockout_config
 SET activated_at=started-INTERVAL '1 minute'
 WHERE config_key='default'
 RETURNING activation_epoch INTO epoch;
 IF epoch IS NULL THEN RAISE EXCEPTION 'Scheduler activation epoch unavailable'; END IF;

 SELECT e.value::jsonb,e.revision INTO state,revision_before
 FROM public.module_state_entries e
 WHERE e.workspace_id=ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
 FOR UPDATE;
 SELECT r INTO record FROM pg_catalog.jsonb_array_elements(state->'records') r
 WHERE r->>'id'=late_case.record_id::text AND r->>'ownerId'='cloud:'||emp::text;
 IF record IS NULL THEN RAISE EXCEPTION 'Fixture attendance record disappeared'; END IF;

 automatic_record:=record||pg_catalog.jsonb_build_object(
  'createdAt',start_text,
  'updatedAt',generated_text,
  'clockIn',(record->'clockIn')||pg_catalog.jsonb_build_object(
   'timestamp',start_text,
   'geo',(record#>'{clockIn,geo}')||pg_catalog.jsonb_build_object('recordedAt',start_text)),
  'clockOut',pg_catalog.jsonb_build_object(
   'location',COALESCE(record#>>'{clockIn,location}','Office-Base Duty'),
   'department',COALESCE(record#>>'{clockIn,department}',''),
   'timestamp',pg_catalog.to_char(base_cutoff AT TIME ZONE 'UTC',
    'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'automatic',true,
   'reason','nine_hour_threshold_grace_expired',
   'geo',pg_catalog.jsonb_build_object(
    'status','not_captured','source','server-auto-clockout','generatedAt',generated_text)
  )
 );

 other_record:=automatic_record||pg_catalog.jsonb_build_object(
  'id',other_id::text,
  'createdAt',other_start_text,
  'updatedAt',generated_text,
  'clockIn',(automatic_record->'clockIn')||pg_catalog.jsonb_build_object(
   'timestamp',other_start_text,
   'geo',(automatic_record#>'{clockIn,geo}')||pg_catalog.jsonb_build_object('recordedAt',other_start_text)),
  'clockOut',pg_catalog.jsonb_build_object(
   'location',COALESCE(automatic_record#>>'{clockIn,location}','Office-Base Duty'),
   'department',COALESCE(automatic_record#>>'{clockIn,department}',''),
   'timestamp',other_end_text,
   'automatic',false,
   'reason','admin-manual-clockout',
   'manualMethod','actual',
   'manualReason','Completed-session ambiguity fixture',
   'geo',pg_catalog.jsonb_build_object(
    'status','not_captured','source','admin-manual-clockout','generatedAt',generated_text)
  )
 );

 SELECT COALESCE(pg_catalog.jsonb_agg(
  CASE WHEN elem->>'id'=late_case.record_id::text THEN automatic_record ELSE elem END
  ORDER BY ord),'[]'::jsonb)
 INTO records
 FROM pg_catalog.jsonb_array_elements(state->'records') WITH ORDINALITY a(elem,ord);
 records:=records||pg_catalog.jsonb_build_array(other_record);
 state:=pg_catalog.jsonb_set(state,'{records}',records,true);
 IF NOT public.module_state_invariants_valid(
  'time-tracker','timetracker.attendance.v1',state::text) THEN
  RAISE EXCEPTION 'Synthetic late-OT attendance state violates canonical invariants';
 END IF;
 UPDATE public.module_state_entries
 SET value=state::text,revision=revision+1,updated_by=admin,updated_at=generated_at
 WHERE workspace_id=ws AND module_id='time-tracker'
  AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*'
 RETURNING revision INTO revision_after;
 IF revision_after IS NULL OR revision_after<=revision_before THEN
  RAISE EXCEPTION 'Synthetic attendance fixture revision did not advance';
 END IF;
 INSERT INTO public.timetracker_attendance_mutation_audit(
  workspace_id,board_id,actor_id,record_id,action,revision,committed_at,
  offsite_note_supplied,source
 )
 VALUES(ws,board,emp,late_case.record_id::text,'clock-out',revision_after,generated_at,false,'automatic');

 UPDATE private.tt_auto_clockout_sessions
 SET status='COMPLETED',
  clock_in_at=started,
  threshold_at=base_cutoff,
  grace_started_at=base_cutoff,
  grace_deadline_at=base_cutoff,
  overtime_cutoff_at=NULL,
  enrollment_epoch=epoch,
  enrollment_clock_in_at=started,
  pending_at=NULL,
  scheduled_clock_out_at=NULL,
  last_evaluated_at=generated_at,
  completed_at=generated_at,
  clock_out_reason='nine_hour_threshold_grace_expired',
  last_error=NULL,
  updated_at=generated_at
 WHERE workspace_id=ws AND board_id=board AND record_id=late_case.record_id
  AND employee_id=emp;
 IF NOT FOUND THEN RAISE EXCEPTION 'Fixture scheduler session was not enrolled'; END IF;

 active_probe:=automatic_record||pg_catalog.jsonb_build_object('clockOut',NULL);
 probe_state:=pg_catalog.jsonb_set(state,'{records}',
  pg_catalog.jsonb_build_array(active_probe,other_record),true);
 resolved:=private.tt_duration_ot_resolve_record(
  probe_state,emp,work_day,NULL,pg_catalog.clock_timestamp());
 IF resolved->>'id' IS DISTINCT FROM late_case.record_id::text THEN
  RAISE EXCEPTION 'Sole Active attendance did not take priority: %',resolved;
 END IF;
 other_active_probe:=other_record||pg_catalog.jsonb_build_object('clockOut',NULL);
 other_active_probe:=pg_catalog.jsonb_set(other_active_probe,'{clockIn,timestamp}',
  pg_catalog.to_jsonb(pg_catalog.to_char((other_start-INTERVAL '1 day') AT TIME ZONE 'UTC',
   'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),true);
 probe_state:=pg_catalog.jsonb_set(state,'{records}',
  pg_catalog.jsonb_build_array(active_probe,other_active_probe),true);
 BEGIN
  PERFORM private.tt_duration_ot_resolve_record(
   probe_state,emp,work_day,NULL,pg_catalog.clock_timestamp());
  RAISE EXCEPTION 'Multiple Active attendance sessions unexpectedly resolved';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;

 PERFORM set_config('request.jwt.claim.sub',emp::text,true);
 PERFORM set_config('request.jwt.claim.session_id',emp_session::text,true);
 PERFORM set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
  'sub',emp::text,'session_id',emp_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','Employee',true);
 BEGIN
  PERFORM public.timetracker_ot_submit_duration(
   board,work_day,180,'Ambiguous completed sessions require explicit selection');
  RAISE EXCEPTION 'Ambiguous date-only OT filing unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 receipt:=public.timetracker_ot_submit_duration_for_record(
  board,work_day,180,'Late OT filed after automatic nine-hour closure',late_case.record_id);
 request_id:=(receipt->>'id')::uuid;
 IF request_id IS NULL OR receipt->>'attendanceRecordId' IS DISTINCT FROM late_case.record_id::text THEN
  RAISE EXCEPTION 'Late OT filing did not bind to the selected original attendance: %',receipt;
 END IF;

 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 PERFORM set_config('request.jwt.claim.session_id',hr_session::text,true);
 PERFORM set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
  'sub',hr::text,'session_id',hr_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','HR',true);
 receipt:=public.timetracker_ot_decide_duration(board,request_id,'Approved');
 IF receipt->>'status' IS DISTINCT FROM 'Approved'
  OR receipt->>'attendanceRecordId' IS DISTINCT FROM late_case.record_id::text
  OR receipt#>>'{attendanceReconciliation,applied}' IS DISTINCT FROM 'true'
  OR receipt#>>'{attendanceReconciliation,reactivated}' IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'Late approval did not reopen the exact completed automatic session: %',receipt;
 END IF;
 SELECT e.value::jsonb INTO state FROM public.module_state_entries e
 WHERE e.workspace_id=ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
 SELECT r INTO record FROM pg_catalog.jsonb_array_elements(state->'records') r
 WHERE r->>'id'=late_case.record_id::text;
 SELECT to_jsonb(q) INTO queue FROM private.tt_auto_clockout_sessions q
 WHERE q.board_id=board AND q.record_id=late_case.record_id;
 IF record->'clockOut' IS DISTINCT FROM 'null'::jsonb
  OR queue->>'status' IS DISTINCT FROM 'OVERTIME'
  OR (queue->>'overtime_cutoff_at')::timestamptz IS DISTINCT FROM base_cutoff+INTERVAL '3 hours' THEN
  RAISE EXCEPTION 'Late approval did not restore Active status and extended cutoff: record %, queue %',record,queue;
 END IF;

 SELECT decided_at INTO decided FROM public.timetracker_ot_requests WHERE id=request_id;
 receipt:=public.timetracker_ot_edit_duration(
  board,request_id,'Approved',decided,180,240,'Approved',late_case.record_id);
 IF receipt->>'previousDurationMinutes' IS DISTINCT FROM '180'
  OR receipt->>'durationMinutes' IS DISTINCT FROM '240'
  OR receipt->>'attendanceRecordId' IS DISTINCT FROM late_case.record_id::text
  OR receipt#>>'{attendanceReconciliation,applied}' IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'Approved duration edit failed: %',receipt;
 END IF;
 SELECT to_jsonb(q) INTO queue FROM private.tt_auto_clockout_sessions q
 WHERE q.board_id=board AND q.record_id=late_case.record_id;
 IF (queue->>'overtime_cutoff_at')::timestamptz IS DISTINCT FROM base_cutoff+INTERVAL '4 hours'
 THEN RAISE EXCEPTION 'Duration edit did not update the same scheduler cutoff: %',queue; END IF;
 BEGIN
  PERFORM public.timetracker_ot_edit_duration(
   board,request_id,'Approved',decided,180,300,'Approved',late_case.record_id);
  RAISE EXCEPTION 'Stale OT duration edit unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 SELECT decided_at INTO decided FROM public.timetracker_ot_requests WHERE id=request_id;
 BEGIN
  PERFORM public.timetracker_ot_edit_duration(
   board,request_id,'Approved',decided,240,300,'Approved',other_id);
  RAISE EXCEPTION 'OT attendance UUID rebinding unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;

 PERFORM set_config('request.jwt.claim.sub',emp::text,true);
 PERFORM set_config('request.jwt.claim.session_id',emp_session::text,true);
 PERFORM set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
  'sub',emp::text,'session_id',emp_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','Employee',true);
 BEGIN
  PERFORM public.timetracker_ot_edit_duration(
   board,request_id,'Approved',decided,240,300,'Approved',late_case.record_id);
  RAISE EXCEPTION 'Employee OT duration edit unexpectedly succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;

 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 PERFORM set_config('request.jwt.claim.session_id',hr_session::text,true);
 PERFORM set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
  'sub',hr::text,'session_id',hr_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','HR',true);
 SELECT decided_at INTO decided FROM public.timetracker_ot_requests WHERE id=request_id;
 receipt:=public.timetracker_ot_edit_duration(
  board,request_id,'Approved',decided,240,240,'Rejected',late_case.record_id);
 IF receipt->>'status' IS DISTINCT FROM 'Rejected'
  OR receipt#>>'{attendanceReconciliation,clockedOut}' IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'Rejecting OT did not restore the nine-hour cutoff: %',receipt;
 END IF;
 SELECT decided_at INTO decided FROM public.timetracker_ot_requests WHERE id=request_id;
 receipt:=public.timetracker_ot_edit_duration(
  board,request_id,'Rejected',decided,240,300,'Approved',late_case.record_id);
 IF receipt->>'status' IS DISTINCT FROM 'Approved'
  OR receipt#>>'{attendanceReconciliation,reactivated}' IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'Reapproval did not reopen the original session: %',receipt;
 END IF;

 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
 PERFORM set_config('request.jwt.claim.session_id',admin_session::text,true);
 PERFORM set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
  'sub',admin::text,'session_id',admin_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','System Admin',true);
 SELECT revision INTO revision_before FROM public.module_state_entries
 WHERE workspace_id=ws AND module_id='time-tracker'
  AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*';
 manual_out:=date_trunc('milliseconds',pg_catalog.clock_timestamp());
 PERFORM public.timetracker_attendance_admin_clock_out(
  board,late_case.record_id,manual_out,'Late OT test actual manual clock-out',revision_before);
 SELECT e.value::jsonb INTO state FROM public.module_state_entries e
 WHERE e.workspace_id=ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
 SELECT (r#>>'{clockOut,timestamp}')::timestamptz INTO actual_out
 FROM pg_catalog.jsonb_array_elements(state->'records') r WHERE r->>'id'=late_case.record_id::text;
 IF actual_out IS DISTINCT FROM manual_out THEN
  RAISE EXCEPTION 'Manual clock-out fixture did not close at the actual time';
 END IF;

 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 PERFORM set_config('request.jwt.claim.session_id',hr_session::text,true);
 PERFORM set_config('request.jwt.claims',pg_catalog.jsonb_build_object(
  'sub',hr::text,'session_id',hr_session::text,'role','authenticated')::text,true);
 PERFORM set_config('app.tt_admin_test_role','HR',true);
 SELECT decided_at INTO decided FROM public.timetracker_ot_requests WHERE id=request_id;
 receipt:=public.timetracker_ot_edit_duration(
  board,request_id,'Approved',decided,300,330,'Approved',late_case.record_id);
 IF receipt#>>'{attendanceReconciliation,reason}' IS DISTINCT FROM 'manual_clockout_preserved' THEN
  RAISE EXCEPTION 'Duration edit did not preserve manual clock-out: %',receipt;
 END IF;
 SELECT e.value::jsonb INTO state FROM public.module_state_entries e
 WHERE e.workspace_id=ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
 SELECT (r#>>'{clockOut,timestamp}')::timestamptz INTO actual_out
 FROM pg_catalog.jsonb_array_elements(state->'records') r WHERE r->>'id'=late_case.record_id::text;
 IF actual_out IS DISTINCT FROM manual_out THEN
  RAISE EXCEPTION 'OT duration edit rewrote a manual clock-out';
 END IF;

 SELECT status,decided_at INTO request_status,decided
 FROM public.timetracker_ot_requests WHERE id=request_id;
 receipt:=public.timetracker_ot_delete_finalized(board,request_id,request_status,decided);
 IF receipt->>'status' IS DISTINCT FROM 'Withdrawn'
  OR receipt#>>'{attendanceReconciliation,reason}' IS DISTINCT FROM 'manual_clockout_preserved'
  OR NOT EXISTS(SELECT 1 FROM public.timetracker_ot_audit a
   WHERE a.request_id=request_id AND a.event='deleted')
  OR NOT EXISTS(SELECT 1 FROM public.timetracker_ot_audit a
   WHERE a.request_id=request_id AND a.event='decision_edited'
    AND a.details ? 'previousDurationMinutes') THEN
  RAISE EXCEPTION 'OT deletion/audit did not preserve the finalized manual session: %',receipt;
 END IF;

 RAISE NOTICE 'PASS: late Completed OT filing, explicit ambiguity selection, Active priority, global Active conflict, permanent UUID, duration edits, rejection/reapproval, manual clock-out preservation and immutable audit';
END;
$late$;
ROLLBACK;
