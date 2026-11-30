-- CP-TT-OT-RECONCILE-02: permanently bind OT to one attendance UUID and
-- atomically reconcile automatic completion, including late approval/rejection.
-- Forward only. Never rewrites manual clock-outs or changes production records
-- during migration; all attendance changes occur inside signed OT decision RPCs.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

SELECT pg_catalog.pg_advisory_xact_lock(
 pg_catalog.hashtextextended('tt-auto-clockout-control',0));
SELECT pg_catalog.pg_advisory_xact_lock(
 pg_catalog.hashtextextended('tt-auto-clockout-worker',0));

DO $preflight$
BEGIN
 IF EXISTS(
  SELECT 1 FROM public.timetracker_ot_requests
  WHERE ot_policy IN ('duration-v1','manual-duration-v1')
   AND status IN ('Submitted','Approved')
  GROUP BY workspace_id,owner_id,ot_date HAVING count(*)>1
 ) THEN
  RAISE EXCEPTION 'Duplicate live duration OT requests exist for one employee/date; reconcile before migration'
   USING ERRCODE='55000';
 END IF;
 IF EXISTS(
  SELECT 1 FROM public.timetracker_ot_requests
  WHERE attendance_record_id IS NOT NULL AND status<>'Withdrawn'
  GROUP BY workspace_id,attendance_record_id HAVING count(*)>1
 ) THEN
  RAISE EXCEPTION 'Multiple live OT requests reference one attendance UUID; reconcile before migration'
   USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- A request may be bound while Submitted. Once set, the UUID and original
-- clock-in are immutable across approval, rejection, reapproval and deletion.
ALTER TABLE public.timetracker_ot_requests
 DROP CONSTRAINT tt_ot_policy_shape,
 ADD CONSTRAINT tt_ot_policy_shape CHECK (
  (ot_policy='legacy-range' AND start_time IS NOT NULL AND end_time IS NOT NULL
   AND end_time>start_time
   AND duration_minutes=(extract(epoch FROM end_time-start_time)/60)::integer
   AND attendance_record_id IS NULL AND attendance_clock_in_at IS NULL)
  OR (
   ot_policy='duration-v1' AND submission_source='employee'
   AND start_time IS NULL AND end_time IS NULL AND submitted_by IS NOT NULL
   AND submitted_by=owner_id
   AND duration_minutes BETWEEN 30 AND 360 AND duration_minutes%30=0
   AND ((attendance_record_id IS NULL AND attendance_clock_in_at IS NULL)
    OR (attendance_record_id IS NOT NULL AND attendance_clock_in_at IS NOT NULL
     AND (attendance_clock_in_at AT TIME ZONE 'Asia/Manila')::date=ot_date)))
  OR (
   ot_policy='manual-duration-v1' AND submission_source='manual_admin'
   AND start_time IS NULL AND end_time IS NULL AND submitted_by IS NOT NULL
   AND duration_minutes BETWEEN 30 AND 360 AND duration_minutes%30=0
   AND ((attendance_record_id IS NULL AND attendance_clock_in_at IS NULL)
    OR (attendance_record_id IS NOT NULL AND attendance_clock_in_at IS NOT NULL
     AND (attendance_clock_in_at AT TIME ZONE 'Asia/Manila')::date=ot_date)))
 );

DROP INDEX IF EXISTS public.tt_ot_duration_live_day;
DROP INDEX IF EXISTS public.tt_ot_manual_duration_live_day;
DROP INDEX IF EXISTS public.tt_ot_duration_record;
CREATE UNIQUE INDEX tt_ot_duration_live_day
 ON public.timetracker_ot_requests(workspace_id,owner_id,ot_date)
 WHERE ot_policy IN ('duration-v1','manual-duration-v1')
  AND status IN ('Submitted','Approved');
CREATE UNIQUE INDEX tt_ot_duration_record
 ON public.timetracker_ot_requests(workspace_id,attendance_record_id)
 WHERE attendance_record_id IS NOT NULL AND status<>'Withdrawn';

ALTER TABLE public.timetracker_ot_audit
 DROP CONSTRAINT IF EXISTS timetracker_ot_audit_event_check,
 ADD CONSTRAINT timetracker_ot_audit_event_check
 CHECK(event IN ('submitted','approved','rejected','withdrawn','decision_edited','deleted'));

-- Resolve by employee + original Philippine clock-in date. One Active session
-- always wins. Multiple completed sessions require an explicit UUID. A global
-- >1 Active state is an integrity conflict, never a candidate-selection rule.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_resolve_record(
 p_state jsonb,p_owner uuid,p_day date,p_requested_record_id uuid,p_reference_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_total integer:=0;
 v_active integer:=0;
 v_active_at integer:=0;
 v_all_active integer:=0;
 v_record jsonb;
 v_selected jsonb;
BEGIN
 IF p_owner IS NULL OR p_day IS NULL OR
  pg_catalog.jsonb_typeof(p_state->'records') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Employee, Philippine work date and canonical attendance are required'
   USING ERRCODE='22023';
 END IF;

 SELECT count(*) INTO v_all_active
 FROM pg_catalog.jsonb_array_elements(p_state->'records') r
 WHERE r->>'ownerId'='cloud:'||p_owner::text
  AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb);
 IF v_all_active>1 THEN
  RAISE EXCEPTION 'Multiple Active attendance sessions exist for this employee'
   USING ERRCODE='PT409';
 END IF;

 SELECT count(*),
  count(*) FILTER(WHERE r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)
 INTO v_total,v_active
 FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r;

 IF v_active>1 THEN
  RAISE EXCEPTION 'Multiple Active attendance sessions match this Philippine date'
   USING ERRCODE='PT409';
 END IF;
 IF v_active=1 THEN
  SELECT r INTO v_selected
  FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
  WHERE r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb;
  IF p_requested_record_id IS NOT NULL
   AND (v_selected->>'id')::uuid IS DISTINCT FROM p_requested_record_id THEN
   RAISE EXCEPTION 'The currently Active session is the only eligible OT target'
    USING ERRCODE='PT409';
  END IF;
  RETURN v_selected;
 END IF;

 -- Preserve the record that was Active when a legacy/pre-filed request was
 -- submitted, even if the scheduler completed it before the approval arrived.
 IF p_reference_at IS NOT NULL THEN
  SELECT count(*) INTO v_active_at
  FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
  WHERE pg_catalog.pg_input_is_valid(r#>>'{clockIn,timestamp}','timestamp with time zone')
   AND (r#>>'{clockIn,timestamp}')::timestamptz<=p_reference_at
   AND (
    r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb
    OR (pg_catalog.pg_input_is_valid(r#>>'{clockOut,timestamp}','timestamp with time zone')
     AND (r#>>'{clockOut,timestamp}')::timestamptz>p_reference_at)
   );
  IF v_active_at>1 THEN
   RAISE EXCEPTION 'More than one attendance session was Active when OT was filed'
    USING ERRCODE='PT409';
  END IF;
  IF v_active_at=1 THEN
   SELECT r INTO v_selected
   FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
   WHERE pg_catalog.pg_input_is_valid(r#>>'{clockIn,timestamp}','timestamp with time zone')
    AND (r#>>'{clockIn,timestamp}')::timestamptz<=p_reference_at
    AND (
     r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb
     OR (pg_catalog.pg_input_is_valid(r#>>'{clockOut,timestamp}','timestamp with time zone')
      AND (r#>>'{clockOut,timestamp}')::timestamptz>p_reference_at)
    );
   IF p_requested_record_id IS NOT NULL
    AND (v_selected->>'id')::uuid IS DISTINCT FROM p_requested_record_id THEN
    RAISE EXCEPTION 'Selected attendance record was not Active when OT was filed'
     USING ERRCODE='PT409';
   END IF;
   RETURN v_selected;
  END IF;
 END IF;

 IF p_requested_record_id IS NOT NULL THEN
  SELECT r INTO v_selected
  FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
  WHERE r->>'id'=p_requested_record_id::text;
  IF v_selected IS NULL THEN
   RAISE EXCEPTION 'Selected attendance UUID does not match this employee and Philippine date'
    USING ERRCODE='PT409';
  END IF;
  RETURN v_selected;
 END IF;

 IF v_total=0 THEN RETURN NULL; END IF;
 IF v_total=1 THEN
  SELECT r INTO v_selected
  FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r;
  RETURN v_selected;
 END IF;
 RAISE EXCEPTION 'Multiple completed attendance records match; explicitly select the intended session'
  USING ERRCODE='PT409';
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_resolve_record(jsonb,uuid,date,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

-- One transaction owns canonical state, backup, revision, immutable audit,
-- board projection and scheduler. Only server-audited automatic closures may
-- reopen. Employee/admin manual clock-outs are deliberately left untouched.
CREATE OR REPLACE FUNCTION private.tt_ot_reconcile_attendance(
 p_board_id uuid,p_workspace_id uuid,p_owner uuid,p_record_id uuid,
 p_clock_in timestamptz,p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_current_value text;
 v_revision bigint;
 v_new_revision bigint;
 v_state jsonb;
 v_record jsonb;
 v_new_record jsonb;
 v_updated_records jsonb;
 v_updated_state jsonb;
 v_clock_out jsonb;
 v_clock_out_at timestamptz;
 v_minutes integer:=0;
 v_base timestamptz;
 v_cutoff timestamptz;
 v_now timestamptz:=pg_catalog.clock_timestamp();
 v_stamp text;
 v_reason text;
 v_is_closed boolean;
 v_reopen boolean:=false;
 v_close boolean:=false;
 v_changed boolean:=false;
 v_other_active integer:=0;
 v_mode text;
 v_activated_at timestamptz;
 v_epoch uuid;
 v_backup_revision bigint;
 v_session private.tt_auto_clockout_sessions%ROWTYPE;
 v_session_found boolean:=false;
BEGIN
 IF p_board_id IS NULL OR p_workspace_id IS NULL OR p_owner IS NULL
  OR p_record_id IS NULL OR p_clock_in IS NULL OR p_actor IS NULL
  OR NOT pg_catalog.isfinite(p_clock_in) THEN
  RAISE EXCEPTION 'Invalid OT attendance reconciliation identity' USING ERRCODE='22023';
 END IF;
 IF NOT private.tt_auto_clockout_employee_eligible(p_workspace_id,p_board_id,p_owner)
  OR private.tt_role_in_workspace(p_owner,p_workspace_id) IS DISTINCT FROM 'OJT' THEN
  -- The explicit role test is retained for workspaces with a dedicated OJT role;
  -- shared OJT identities are excluded by the signed eligibility predicate.
  IF NOT private.tt_auto_clockout_employee_eligible(p_workspace_id,p_board_id,p_owner) THEN
   RETURN pg_catalog.jsonb_build_object('applied',false,'reason','employee_not_eligible');
  END IF;
 END IF;

 SELECT COALESCE(sum(r.duration_minutes),0)::integer INTO v_minutes
 FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_workspace_id AND r.owner_id=p_owner
  AND r.attendance_record_id=p_record_id
  AND r.ot_policy IN ('duration-v1','manual-duration-v1')
  AND r.status='Approved';

 v_base:=private.tt_auto_clockout_threshold(p_clock_in);
 v_cutoff:=private.tt_duration_ot_cutoff(p_clock_in,v_base,v_minutes);
 v_reason:=CASE WHEN v_minutes>0 THEN 'approved_overtime_ended'
  ELSE 'nine_hour_threshold_grace_expired' END;

 SELECT e.value,e.revision INTO v_current_value,v_revision
 FROM public.module_state_entries e
 WHERE e.workspace_id=p_workspace_id AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
 FOR UPDATE;
 IF v_current_value IS NULL OR NOT pg_catalog.pg_input_is_valid(v_current_value,'jsonb') THEN
  RAISE EXCEPTION 'Canonical attendance state is unavailable' USING ERRCODE='55000';
 END IF;
 v_state:=v_current_value::jsonb;
 SELECT r INTO v_record FROM pg_catalog.jsonb_array_elements(v_state->'records') r
 WHERE r->>'id'=p_record_id::text AND r->>'ownerId'='cloud:'||p_owner::text;
 IF v_record IS NULL OR
  NOT pg_catalog.pg_input_is_valid(v_record#>>'{clockIn,timestamp}','timestamp with time zone')
  OR (v_record#>>'{clockIn,timestamp}')::timestamptz IS DISTINCT FROM p_clock_in
  OR ((v_record#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date
    IS DISTINCT FROM (p_clock_in AT TIME ZONE 'Asia/Manila')::date THEN
  RAISE EXCEPTION 'Associated attendance UUID or original clock-in timestamp changed'
   USING ERRCODE='PT409';
 END IF;

 v_is_closed:=pg_catalog.jsonb_typeof(v_record->'clockOut')='object';
 IF v_is_closed THEN
  IF NOT private.tt_is_server_clockout_evidence(p_workspace_id,v_record) THEN
   RETURN pg_catalog.jsonb_build_object('applied',false,'reason','manual_clockout_preserved',
    'recordId',p_record_id::text,'approvedMinutes',v_minutes);
  END IF;
  IF NOT pg_catalog.pg_input_is_valid(v_record#>>'{clockOut,timestamp}','timestamp with time zone') THEN
   RAISE EXCEPTION 'Automatic clock-out timestamp is invalid' USING ERRCODE='55000';
  END IF;
  v_clock_out_at:=(v_record#>>'{clockOut,timestamp}')::timestamptz;
 END IF;

 SELECT count(*) INTO v_other_active
 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
 WHERE r->>'ownerId'='cloud:'||p_owner::text
  AND r->>'id'<>p_record_id::text
  AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb);
 IF (v_is_closed AND v_now<v_cutoff AND v_other_active>0)
  OR (NOT v_is_closed AND v_other_active>0) THEN
  RAISE EXCEPTION 'OT reconciliation cannot create a second Active session'
   USING ERRCODE='PT409';
 END IF;

 v_reopen:=v_is_closed AND v_now<v_cutoff;
 v_close:=v_now>=v_cutoff AND (
  NOT v_is_closed OR v_clock_out_at IS DISTINCT FROM v_cutoff
  OR v_record#>>'{clockOut,reason}' IS DISTINCT FROM v_reason
 );
 v_stamp:=pg_catalog.to_char(v_now AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

 IF v_reopen THEN
  v_new_record:=v_record||pg_catalog.jsonb_build_object('clockOut',NULL,'updatedAt',v_stamp);
  v_changed:=true;
 ELSIF v_close THEN
  v_clock_out:=pg_catalog.jsonb_build_object(
   'location',COALESCE(v_record#>>'{clockIn,location}',''),
   'department',COALESCE(v_record#>>'{clockIn,department}',''),
   'timestamp',pg_catalog.to_char(v_cutoff AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'automatic',true,'reason',v_reason,
   'geo',pg_catalog.jsonb_build_object('status','not_captured',
    'source','server-auto-clockout','generatedAt',v_stamp)
  );
  v_new_record:=v_record||pg_catalog.jsonb_build_object('clockOut',v_clock_out,'updatedAt',v_stamp);
  v_changed:=true;
 ELSE
  v_new_record:=v_record;
 END IF;

 IF v_changed THEN
  SELECT COALESCE(pg_catalog.jsonb_agg(
   CASE WHEN elem->>'id'=p_record_id::text THEN v_new_record ELSE elem END
   ORDER BY ord),'[]'::jsonb)
  INTO v_updated_records
  FROM pg_catalog.jsonb_array_elements(v_state->'records')
   WITH ORDINALITY AS a(elem,ord);
  v_updated_state:=pg_catalog.jsonb_set(v_state,'{records}',v_updated_records,true);
  IF NOT public.module_state_invariants_valid(
   'time-tracker','timetracker.attendance.v1',v_updated_state::text) THEN
   RAISE EXCEPTION 'OT attendance reconciliation violates canonical invariants';
  END IF;

  INSERT INTO public.module_state_entries(
   workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by,updated_at)
  VALUES(p_workspace_id,'time-tracker','timetracker.attendance.v1.backup','shared','*',
   v_current_value,1,p_owner,v_now)
  ON CONFLICT ON CONSTRAINT module_state_entries_pkey DO UPDATE
   SET value=EXCLUDED.value,revision=public.module_state_entries.revision+1,
    updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at
  RETURNING revision INTO v_backup_revision;

  UPDATE public.module_state_entries
  SET value=v_updated_state::text,revision=revision+1,updated_by=p_owner,updated_at=v_now
  WHERE workspace_id=p_workspace_id AND module_id='time-tracker'
   AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*'
  RETURNING revision INTO v_new_revision;
  IF v_new_revision IS NULL OR v_new_revision<=v_revision THEN
   RAISE EXCEPTION 'OT attendance reconciliation revision did not advance';
  END IF;

  INSERT INTO public.timetracker_attendance_mutation_audit(
   workspace_id,board_id,actor_id,record_id,action,revision,committed_at,
   offsite_note_supplied,source)
  VALUES(p_workspace_id,p_board_id,p_owner,p_record_id::text,
   CASE WHEN v_reopen THEN 'clock-in' ELSE 'clock-out' END,
   v_new_revision,v_now,false,'automatic');

  IF EXISTS(SELECT 1 FROM private.tt_attendance_board_projection p
   WHERE p.board_id=p_board_id AND p.workspace_id=p_workspace_id AND p.record_id=p_record_id) THEN
   PERFORM private.tt_attendance_admin_sync_projection(
    p_board_id,p_workspace_id,p_owner,v_new_record,v_new_revision);
  END IF;
 ELSE
  v_new_revision:=v_revision;
 END IF;

 SELECT activation_epoch,activated_at INTO v_epoch,v_activated_at
 FROM private.tt_auto_clockout_config WHERE config_key='default';
 v_mode:=private.tt_auto_clockout_mode();
 IF v_mode IS DISTINCT FROM 'active' OR v_activated_at IS NULL
  OR v_activated_at='infinity'::timestamptz OR p_clock_in<v_activated_at THEN
  RAISE EXCEPTION 'Automatic clock-out scheduler is not active for this attendance session'
   USING ERRCODE='55000';
 END IF;

 SELECT * INTO v_session FROM private.tt_auto_clockout_sessions q
 WHERE q.board_id=p_board_id AND q.record_id=p_record_id FOR UPDATE;
 v_session_found:=FOUND;
 IF NOT v_session_found THEN
  INSERT INTO private.tt_auto_clockout_sessions(
   workspace_id,board_id,record_id,employee_id,status,clock_in_at,threshold_at,
   grace_started_at,grace_deadline_at,overtime_cutoff_at,enrollment_epoch,enrollment_clock_in_at,
   last_evaluated_at,completed_at,clock_out_reason)
  VALUES(p_workspace_id,p_board_id,p_record_id,p_owner,
   CASE WHEN v_now>=v_cutoff THEN 'COMPLETED'
    WHEN v_now>=v_base AND v_minutes>0 THEN 'OVERTIME' ELSE 'MONITORING' END,
   p_clock_in,v_base,CASE WHEN v_now>=v_base THEN v_base ELSE NULL END,
   CASE WHEN v_now>=v_base THEN v_base ELSE NULL END,
   CASE WHEN v_minutes>0 THEN v_cutoff ELSE NULL END,v_epoch,p_clock_in,
   CASE WHEN v_now>=v_cutoff THEN v_now ELSE NULL END,
   CASE WHEN v_now>=v_cutoff THEN v_now ELSE NULL END,
   CASE WHEN v_now>=v_cutoff THEN v_reason ELSE NULL END)
  ON CONFLICT(board_id,record_id) DO NOTHING;
  SELECT * INTO v_session FROM private.tt_auto_clockout_sessions q
  WHERE q.board_id=p_board_id AND q.record_id=p_record_id FOR UPDATE;
  v_session_found:=FOUND;
 END IF;
 IF NOT v_session_found OR v_session.workspace_id IS DISTINCT FROM p_workspace_id
  OR v_session.employee_id IS DISTINCT FROM p_owner
  OR v_session.clock_in_at IS DISTINCT FROM p_clock_in
  OR v_session.status='CANCELLED' THEN
  RAISE EXCEPTION 'Scheduler association changed; attendance requires administrator review'
   USING ERRCODE='PT409';
 END IF;

 -- Safely backfill an otherwise coherent live enrollment created after the
 -- current activation. Do not revive a cancelled or previous-epoch session.
 IF v_session.enrollment_epoch IS NULL AND v_session.enrollment_clock_in_at IS NULL
  AND v_session.created_at>=v_activated_at AND v_session.clock_in_at=p_clock_in THEN
  UPDATE private.tt_auto_clockout_sessions
  SET enrollment_epoch=v_epoch,enrollment_clock_in_at=p_clock_in
  WHERE board_id=p_board_id AND record_id=p_record_id;
  SELECT * INTO v_session FROM private.tt_auto_clockout_sessions q
  WHERE q.board_id=p_board_id AND q.record_id=p_record_id FOR UPDATE;
 END IF;
 IF v_session.enrollment_epoch IS DISTINCT FROM v_epoch
  OR v_session.enrollment_clock_in_at IS DISTINCT FROM p_clock_in THEN
  RAISE EXCEPTION 'Scheduler enrollment epoch or original clock-in changed'
   USING ERRCODE='PT409';
 END IF;
 IF v_now<v_cutoff AND v_mode IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Scheduler must be active before reactivating attendance'
   USING ERRCODE='55000';
 END IF;

 UPDATE private.tt_auto_clockout_sessions
 SET status=CASE WHEN v_now>=v_cutoff THEN 'COMPLETED'
   WHEN v_now>=v_base AND v_minutes>0 THEN 'OVERTIME' ELSE 'MONITORING' END,
  clock_in_at=p_clock_in,threshold_at=v_base,
  grace_started_at=CASE WHEN v_now>=v_base THEN v_base ELSE NULL END,
  grace_deadline_at=v_base,
  overtime_cutoff_at=CASE WHEN v_minutes>0 THEN v_cutoff ELSE NULL END,
  pending_at=NULL,scheduled_clock_out_at=NULL,
  last_evaluated_at=CASE WHEN v_now>=v_cutoff THEN v_now ELSE NULL END,
  completed_at=CASE WHEN v_now>=v_cutoff THEN v_now ELSE NULL END,
  clock_out_reason=CASE WHEN v_now>=v_cutoff THEN v_reason ELSE NULL END,
  last_error=NULL,updated_at=v_now
 WHERE board_id=p_board_id AND record_id=p_record_id
  AND workspace_id=p_workspace_id AND employee_id=p_owner
  AND status<>'CANCELLED';
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Active attendance could not be reconciled with the scheduler'
   USING ERRCODE='55000';
 END IF;

 RETURN pg_catalog.jsonb_build_object(
  'applied',true,'recordId',p_record_id::text,'approvedMinutes',v_minutes,
  'expectedClockOutAt',v_cutoff,'status',CASE WHEN v_now>=v_cutoff THEN 'Completed' ELSE 'Active' END,
  'reactivated',v_reopen,'clockedOut',v_close,'revision',v_new_revision);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_reconcile_attendance(uuid,uuid,uuid,uuid,timestamptz,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

-- Employee and administrative duration filing now require an existing exact
-- attendance log. A single Active record wins; multiple completed records need
-- an explicit UUID supplied by the UI. Future pre-filing is retired for new rows.
CREATE OR REPLACE FUNCTION private.tt_ot_submit_duration_request(
 p_board_id uuid,p_workspace_id uuid,p_actor uuid,p_owner uuid,p_date date,
 p_duration_minutes integer,p_reason text,p_policy text,p_attendance_record_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_today date:=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
 v_state jsonb;
 v_record jsonb;
 v_record_id uuid;
 v_start timestamptz;
 v_id uuid;
 v_source text;
BEGIN
 IF p_policy NOT IN ('duration-v1','manual-duration-v1') OR p_actor IS NULL
  OR p_owner IS NULL OR p_date IS NULL
  OR p_duration_minutes NOT BETWEEN 30 AND 360 OR p_duration_minutes%30<>0
  OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Invalid duration overtime request' USING ERRCODE='22023';
 END IF;
 IF p_policy='duration-v1' THEN
  IF p_owner<>p_actor OR p_date<v_today-1 OR p_date>v_today THEN
   RAISE EXCEPTION 'Employee OT is limited to their own existing log for yesterday or today'
    USING ERRCODE='22023';
  END IF;
  v_source:='employee';
 ELSE
  IF p_date>=v_today THEN
   RAISE EXCEPTION 'Administrative duration OT requires a historical Philippine work date'
    USING ERRCODE='22023';
  END IF;
  IF NOT (
   COALESCE(private.tt_role_in_workspace(p_actor,p_workspace_id) IN
    ('HR','IT Administrator','System Admin'),false)
   OR COALESCE(public.is_platform_admin(p_actor),false)
  ) THEN
   RAISE EXCEPTION 'HR, IT Administrator or System Admin filing scope required'
    USING ERRCODE='42501';
  END IF;
  v_source:='manual_admin';
 END IF;
 IF NOT private.tt_auto_clockout_employee_eligible(p_workspace_id,p_board_id,p_owner)
  OR private.tt_role_in_workspace(p_owner,p_workspace_id) IS NULL
  OR private.tt_role_in_workspace(p_owner,p_workspace_id)='OJT' THEN
  RAISE EXCEPTION 'Selected employee is not eligible for regular duration OT'
   USING ERRCODE='42501';
 END IF;

 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(p_workspace_id::text||':time-tracker:attendance:'||p_owner::text,0));
 SELECT e.value::jsonb INTO v_state FROM public.module_state_entries e
 WHERE e.workspace_id=p_workspace_id AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
 FOR UPDATE;
 IF v_state IS NULL OR pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Canonical attendance records are unavailable' USING ERRCODE='55000';
 END IF;
 v_record:=private.tt_duration_ot_resolve_record(
  v_state,p_owner,p_date,p_attendance_record_id,pg_catalog.clock_timestamp());
 IF v_record IS NULL THEN
  RAISE EXCEPTION 'No matching attendance record exists for this employee and Philippine date'
   USING ERRCODE='PT409';
 END IF;
 v_record_id:=(v_record->>'id')::uuid;
 v_start:=(v_record#>>'{clockIn,timestamp}')::timestamptz;

 BEGIN
  INSERT INTO public.timetracker_ot_requests(
   workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,
   submitted_by,submission_source,ot_policy,attendance_record_id,attendance_clock_in_at)
  VALUES(p_workspace_id,p_owner,p_date,NULL,NULL,p_duration_minutes,v_reason,
   p_actor,v_source,p_policy,v_record_id,v_start)
  RETURNING id INTO v_id;
 EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'An OT request already exists for this employee/date or attendance session'
   USING ERRCODE='PT409';
 END;

 INSERT INTO public.timetracker_ot_audit(
  workspace_id,request_id,actor_id,event,details)
 VALUES(p_workspace_id,v_id,p_actor,'submitted',pg_catalog.jsonb_build_object(
  'otPolicy',p_policy,'submissionSource',v_source,'workDate',p_date,
  'durationMinutes',p_duration_minutes,'attendanceRecordId',v_record_id,
  'attendanceClockInAt',v_start));

 RETURN pg_catalog.jsonb_build_object(
  'id',v_id::text,'workspaceId',p_workspace_id::text,
  'ownerId','cloud:'||p_owner::text,'submittedBy',p_actor::text,
  'submissionSource',v_source,'status','Submitted','otPolicy',p_policy,
  'durationMinutes',p_duration_minutes,'attendanceRecordId',v_record_id,
  'attendanceClockInAt',v_start);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_submit_duration_request(uuid,uuid,uuid,uuid,date,integer,text,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.timetracker_ot_submit_duration(
 p_board_id uuid,p_date date,p_duration_minutes integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid();
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_actor)
  OR private.tt_role_in_workspace(v_actor,v_ws) IS DISTINCT FROM 'Employee' THEN
  RAISE EXCEPTION 'Regular employee OT scope required' USING ERRCODE='42501';
 END IF;
 RETURN private.tt_ot_submit_duration_request(
  p_board_id,v_ws,v_actor,v_actor,p_date,p_duration_minutes,p_reason,'duration-v1',NULL);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_duration(uuid,date,integer,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_duration(uuid,date,integer,text) TO authenticated;

CREATE FUNCTION public.timetracker_ot_submit_duration_for_record(
 p_board_id uuid,p_date date,p_duration_minutes integer,p_reason text,p_attendance_record_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid();
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_actor)
  OR private.tt_role_in_workspace(v_actor,v_ws) IS DISTINCT FROM 'Employee' THEN
  RAISE EXCEPTION 'Regular employee OT scope required' USING ERRCODE='42501';
 END IF;
 IF p_attendance_record_id IS NULL THEN
  RAISE EXCEPTION 'Explicit attendance UUID required' USING ERRCODE='22023';
 END IF;
 RETURN private.tt_ot_submit_duration_request(
  p_board_id,v_ws,v_actor,v_actor,p_date,p_duration_minutes,p_reason,
  'duration-v1',p_attendance_record_id);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_duration_for_record(uuid,date,integer,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_duration_for_record(uuid,date,integer,text,uuid)
 TO authenticated;

CREATE OR REPLACE FUNCTION public.timetracker_ot_submit_manual_duration(
 p_board_id uuid,p_owner_id uuid,p_date date,p_duration_minutes integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid();
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (
  COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN
   ('HR','IT Administrator','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false)
 ) THEN
  RAISE EXCEPTION 'HR, IT Administrator or System Admin manual OT submission required'
   USING ERRCODE='42501';
 END IF;
 IF p_owner_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.profiles p JOIN public.workspace_members wm
   ON wm.user_id=p.id AND wm.workspace_id=v_ws AND wm.active
  WHERE p.id=p_owner_id AND p.status='active'
   AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL
 ) THEN
  RAISE EXCEPTION 'Select an active TimeTracker employee in this workspace' USING ERRCODE='22023';
 END IF;
 RETURN private.tt_ot_submit_duration_request(
  p_board_id,v_ws,v_actor,p_owner_id,p_date,p_duration_minutes,p_reason,
  'manual-duration-v1',NULL);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)
 TO authenticated;

CREATE FUNCTION public.timetracker_ot_submit_manual_duration_for_record(
 p_board_id uuid,p_owner_id uuid,p_date date,p_duration_minutes integer,p_reason text,
 p_attendance_record_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid();
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (
  COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN
   ('HR','IT Administrator','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false)
 ) THEN
  RAISE EXCEPTION 'HR, IT Administrator or System Admin manual OT submission required'
   USING ERRCODE='42501';
 END IF;
 IF p_owner_id IS NULL OR p_attendance_record_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.profiles p JOIN public.workspace_members wm
   ON wm.user_id=p.id AND wm.workspace_id=v_ws AND wm.active
  WHERE p.id=p_owner_id AND p.status='active'
   AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL
 ) THEN
  RAISE EXCEPTION 'Select an active TimeTracker employee and attendance record' USING ERRCODE='22023';
 END IF;
 RETURN private.tt_ot_submit_duration_request(
  p_board_id,v_ws,v_actor,p_owner_id,p_date,p_duration_minutes,p_reason,
  'manual-duration-v1',p_attendance_record_id);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_manual_duration_for_record(uuid,uuid,date,integer,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_manual_duration_for_record(uuid,uuid,date,integer,text,uuid)
 TO authenticated;

CREATE OR REPLACE FUNCTION private.tt_ot_apply_request_decision(
 p_board_id uuid,p_request_id uuid,p_policy text,p_decision text,p_actor uuid,
 p_expected_status text DEFAULT NULL,p_expected_decided_at timestamptz DEFAULT NULL,
 p_is_edit boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_ws uuid;
 v_req public.timetracker_ot_requests%ROWTYPE;
 v_owner uuid;
 v_state jsonb;
 v_record jsonb;
 v_record_id uuid;
 v_clock_in timestamptz;
 v_now timestamptz:=pg_catalog.clock_timestamp();
 v_today date:=(v_now AT TIME ZONE 'Asia/Manila')::date;
 v_attendance_result jsonb;
 v_previous_status text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF p_actor IS NULL OR p_policy NOT IN ('duration-v1','manual-duration-v1')
  OR p_decision NOT IN ('Approved','Rejected') THEN
  RAISE EXCEPTION 'Invalid duration OT decision' USING ERRCODE='22023';
 END IF;

 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy=p_policy;
 IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;

 PERFORM pg_catalog.pg_advisory_xact_lock_shared(
  pg_catalog.hashtextextended('tt-auto-clockout-control',0));
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('tt-auto-clockout-worker',0));
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));

 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner
  AND ot_policy=p_policy FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'OT request changed' USING ERRCODE='PT409'; END IF;
 v_previous_status:=v_req.status;

 IF p_is_edit THEN
  IF v_req.status IS DISTINCT FROM p_expected_status
   OR v_req.decided_at IS DISTINCT FROM p_expected_decided_at
   OR v_req.status NOT IN ('Approved','Rejected')
   OR v_req.status=p_decision THEN
   RAISE EXCEPTION 'OT decision changed; refresh and try again' USING ERRCODE='PT409';
  END IF;
 ELSE
  IF v_req.status<>'Submitted' THEN
   RAISE EXCEPTION 'OT request is no longer pending' USING ERRCODE='PT409';
  END IF;
 END IF;

 IF NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_owner)
  OR private.tt_role_in_workspace(v_owner,v_ws) IS NULL
  OR private.tt_role_in_workspace(v_owner,v_ws)='OJT' THEN
  RAISE EXCEPTION 'Employee no longer eligible for duration OT' USING ERRCODE='42501';
 END IF;

 IF v_req.attendance_record_id IS NOT NULL THEN
  v_record_id:=v_req.attendance_record_id;
  v_clock_in:=v_req.attendance_clock_in_at;
 ELSE
  SELECT e.value::jsonb INTO v_state FROM public.module_state_entries e
  WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
   AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
  FOR UPDATE;
  IF v_state IS NOT NULL THEN
   v_record:=private.tt_duration_ot_resolve_record(
    v_state,v_owner,v_req.ot_date,NULL,v_req.submitted_at);
  END IF;
  IF v_record IS NOT NULL THEN
   v_record_id:=(v_record->>'id')::uuid;
   v_clock_in:=(v_record#>>'{clockIn,timestamp}')::timestamptz;
  ELSIF p_policy='manual-duration-v1' OR v_req.ot_date<=v_today THEN
   RAISE EXCEPTION 'Duration OT requires a matching attendance record'
    USING ERRCODE='PT409';
  END IF;
 END IF;

 UPDATE public.timetracker_ot_requests
 SET status=p_decision,decided_by=p_actor,decided_at=v_now,
  attendance_record_id=COALESCE(attendance_record_id,v_record_id),
  attendance_clock_in_at=COALESCE(attendance_clock_in_at,v_clock_in)
 WHERE id=p_request_id AND workspace_id=v_ws
 RETURNING * INTO v_req;

 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,p_actor,
  CASE WHEN p_is_edit THEN 'decision_edited' ELSE pg_catalog.lower(p_decision) END,
  pg_catalog.jsonb_build_object(
   'previousStatus',v_previous_status,'status',p_decision,'otPolicy',p_policy,
   'submissionSource',v_req.submission_source,'attendanceRecordId',v_req.attendance_record_id,
   'attendanceClockInAt',v_req.attendance_clock_in_at,
   'durationMinutes',v_req.duration_minutes,'previousDecidedAt',p_expected_decided_at));

 IF v_req.attendance_record_id IS NOT NULL THEN
  v_attendance_result:=private.tt_ot_reconcile_attendance(
   p_board_id,v_ws,v_owner,v_req.attendance_record_id,v_req.attendance_clock_in_at,p_actor);
 END IF;

 RETURN pg_catalog.jsonb_build_object(
  'id',p_request_id::text,'workspaceId',v_ws::text,'status',p_decision,
  'previousStatus',v_previous_status,'decidedBy',p_actor::text,
  'otPolicy',p_policy,'submissionSource',v_req.submission_source,
  'attendanceRecordId',v_req.attendance_record_id,
  'attendanceReconciliation',v_attendance_result);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ot_apply_request_decision(uuid,uuid,text,text,uuid,text,timestamptz,boolean)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_duration(
 p_board_id uuid,p_request_id uuid,p_decision text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_owner uuid;
 v_bootstrap boolean:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (
  COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap
 ) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy='duration-v1';
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';
 END IF;
 RETURN private.tt_ot_apply_request_decision(
  p_board_id,p_request_id,'duration-v1',p_decision,v_actor);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_manual_duration(
 p_board_id uuid,p_request_id uuid,p_decision text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_owner uuid;
 v_bootstrap boolean:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (
  COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap
 ) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy='manual-duration-v1';
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'Manual duration request unavailable or self-review prohibited'
   USING ERRCODE='42501';
 END IF;
 RETURN private.tt_ot_apply_request_decision(
  p_board_id,p_request_id,'manual-duration-v1',p_decision,v_actor);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_decide_manual_duration(uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_decide_manual_duration(uuid,uuid,text)
 TO authenticated;

-- Finalized duration decisions are corrected without ever clearing their
-- permanent attendance association. Legacy range requests keep their old path.
CREATE OR REPLACE FUNCTION public.timetracker_ot_edit_decision(
 p_board_id uuid,p_request_id uuid,p_expected_status text,
 p_expected_decided_at timestamptz,p_decision text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_ws uuid; v_actor uuid:=auth.uid();
 v_bootstrap boolean:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 v_owner uuid; v_req public.timetracker_ot_requests%ROWTYPE; v_receipt jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR NOT (
  COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap
 ) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501';
 END IF;
 IF p_request_id IS NULL OR p_expected_status NOT IN ('Approved','Rejected')
  OR p_decision NOT IN ('Approved','Rejected') OR p_expected_status=p_decision
  OR p_expected_decided_at IS NULL THEN
  RAISE EXCEPTION 'Invalid OT decision correction' USING ERRCODE='22023';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws;
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'OT request unavailable or self-review prohibited' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner;
 IF v_req.status IS DISTINCT FROM p_expected_status
  OR v_req.decided_at IS DISTINCT FROM p_expected_decided_at THEN
  RAISE EXCEPTION 'OT decision changed; refresh and try again' USING ERRCODE='PT409';
 END IF;
 IF v_req.submission_source<>'manual_admin' AND NOT EXISTS(
  SELECT 1 FROM public.workspace_members wm WHERE wm.workspace_id=v_ws
   AND wm.user_id=v_owner AND wm.active) THEN
  RAISE EXCEPTION 'OT request is outside the signed review scope' USING ERRCODE='42501';
 END IF;
 IF v_req.ot_policy IN ('duration-v1','manual-duration-v1') THEN
  RETURN private.tt_ot_apply_request_decision(
   p_board_id,p_request_id,v_req.ot_policy,p_decision,v_actor,
   p_expected_status,p_expected_decided_at,true);
 END IF;

 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 UPDATE public.timetracker_ot_requests SET status='Submitted',decided_by=NULL,decided_at=NULL
 WHERE id=p_request_id AND workspace_id=v_ws;
 v_receipt:=public.timetracker_ot_decide(p_board_id,p_request_id,p_decision);
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,'decision_edited',pg_catalog.jsonb_build_object(
  'previousStatus',v_req.status,'previousDecidedAt',v_req.decided_at,
  'previousDecidedBy',v_req.decided_by,'status',p_decision,'otPolicy',v_req.ot_policy));
 RETURN v_receipt||pg_catalog.jsonb_build_object(
  'previousStatus',v_req.status,'otPolicy',v_req.ot_policy,
  'submissionSource',v_req.submission_source);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)
 TO authenticated;

-- Deleting a finalized request withdraws its duration entitlement and performs
-- the same atomic attendance recalculation. Audit history is retained.
CREATE FUNCTION public.timetracker_ot_delete_finalized(
 p_board_id uuid,p_request_id uuid,p_expected_status text,p_expected_decided_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_ws uuid; v_actor uuid:=auth.uid();
 v_bootstrap boolean:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 v_owner uuid; v_req public.timetracker_ot_requests%ROWTYPE; v_reconcile jsonb;
 v_now timestamptz:=pg_catalog.clock_timestamp();
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR NOT (
  COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap
 ) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501';
 END IF;
 IF p_expected_status NOT IN ('Approved','Rejected') OR p_expected_decided_at IS NULL THEN
  RAISE EXCEPTION 'Only finalized OT requests can be deleted' USING ERRCODE='22023';
 END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws;
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'OT request unavailable or self-removal prohibited' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock_shared(
  pg_catalog.hashtextextended('tt-auto-clockout-control',0));
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('tt-auto-clockout-worker',0));
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT * INTO v_req FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner FOR UPDATE;
 IF NOT FOUND OR v_req.status IS DISTINCT FROM p_expected_status
  OR v_req.decided_at IS DISTINCT FROM p_expected_decided_at THEN
  RAISE EXCEPTION 'OT request changed; refresh and try again' USING ERRCODE='PT409';
 END IF;
 IF v_req.submission_source<>'manual_admin' AND NOT EXISTS(
  SELECT 1 FROM public.workspace_members wm WHERE wm.workspace_id=v_ws
   AND wm.user_id=v_owner AND wm.active) THEN
  RAISE EXCEPTION 'OT request is outside the signed review scope' USING ERRCODE='42501';
 END IF;

 UPDATE public.timetracker_ot_requests SET status='Withdrawn',
  decided_by=v_actor,decided_at=v_now
 WHERE id=p_request_id AND workspace_id=v_ws;

 IF v_req.attendance_record_id IS NOT NULL THEN
  v_reconcile:=private.tt_ot_reconcile_attendance(
   p_board_id,v_ws,v_owner,v_req.attendance_record_id,v_req.attendance_clock_in_at,v_actor);
 END IF;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,'deleted',pg_catalog.jsonb_build_object(
  'previousStatus',v_req.status,'previousDecidedAt',v_req.decided_at,
  'previousDecidedBy',v_req.decided_by,'attendanceRecordId',v_req.attendance_record_id,
  'attendanceReconciliation',v_reconcile));
 RETURN pg_catalog.jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,
  'status','Withdrawn','deletedBy',v_actor::text,'attendanceRecordId',v_req.attendance_record_id,
  'attendanceReconciliation',v_reconcile);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_delete_finalized(uuid,uuid,text,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_delete_finalized(uuid,uuid,text,timestamptz)
 TO authenticated;

-- Repair previously approved, unbound requests only when the original
-- submission-time Active session or a single same-date record is unambiguous.
CREATE OR REPLACE FUNCTION private.tt_reconcile_unbound_approved_ot()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_candidate record;
 v_req public.timetracker_ot_requests%ROWTYPE;
 v_state jsonb;
 v_record jsonb;
 v_record_id uuid;
 v_clock_in timestamptz;
 v_count integer:=0;
 v_ws uuid;
 v_board uuid:='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
BEGIN
 IF NOT pg_catalog.pg_try_advisory_xact_lock(
  pg_catalog.hashtextextended('tt-auto-clockout-worker',0)) THEN RETURN 0; END IF;
 FOR v_candidate IN
  SELECT r.id,r.workspace_id,r.owner_id
  FROM public.timetracker_ot_requests r
  WHERE r.status='Approved' AND r.attendance_record_id IS NULL
   AND r.ot_policy IN ('duration-v1','manual-duration-v1')
   AND r.ot_date<=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date
  ORDER BY r.submitted_at LIMIT 50
 LOOP
  BEGIN
   v_ws:=v_candidate.workspace_id;
   IF NOT pg_catalog.pg_try_advisory_xact_lock(
    pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_candidate.owner_id::text,0))
   THEN CONTINUE; END IF;

   SELECT * INTO v_req FROM public.timetracker_ot_requests r
   WHERE r.id=v_candidate.id AND r.workspace_id=v_ws FOR UPDATE SKIP LOCKED;
   IF NOT FOUND OR v_req.attendance_record_id IS NOT NULL THEN CONTINUE; END IF;

   SELECT e.value::jsonb INTO v_state FROM public.module_state_entries e
   WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
    AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
   FOR UPDATE NOWAIT;
   IF v_state IS NULL THEN CONTINUE; END IF;

   v_record:=private.tt_duration_ot_resolve_record(
    v_state,v_req.owner_id,v_req.ot_date,NULL,v_req.submitted_at);
   IF v_record IS NULL THEN CONTINUE; END IF;
   v_record_id:=(v_record->>'id')::uuid;
   v_clock_in:=(v_record#>>'{clockIn,timestamp}')::timestamptz;

   UPDATE public.timetracker_ot_requests SET attendance_record_id=v_record_id,
    attendance_clock_in_at=v_clock_in
   WHERE id=v_req.id AND workspace_id=v_ws AND attendance_record_id IS NULL;
   IF NOT FOUND THEN CONTINUE; END IF;

   PERFORM private.tt_ot_reconcile_attendance(
    v_board,v_ws,v_req.owner_id,v_record_id,v_clock_in,v_req.decided_by);
   v_count:=v_count+1;
  EXCEPTION WHEN SQLSTATE 'PT409' OR lock_not_available OR deadlock_detected
   OR unique_violation THEN
   -- Ambiguous, duplicate or busy sessions are retried, never guessed.
   NULL;
  END;
 END LOOP;
 RETURN v_count;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_reconcile_unbound_approved_ot()
 FROM PUBLIC,anon,authenticated,service_role;

-- The regular 30-second reconciler also repairs old unbound approved requests.
DO $reconciler$
DECLARE d text; old text; replacement text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('private.tt_reconcile_auto_clockout_sessions()'::regprocedure);
 old:='v_added integer:=0; v_skipped integer:=0; v_count integer;';
 replacement:='v_added integer:=0; v_skipped integer:=0; v_count integer; v_ot_reconciled integer:=0;';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Auto-clockout reconciler declaration drift' USING ERRCODE='55000';
 END IF;
 d:=pg_catalog.replace(d,old,replacement);
 old:='RETURN pg_catalog.jsonb_build_object(''added'',v_added,''skipped'',v_skipped,''suspended'',false);';
 replacement:='v_ot_reconciled:=private.tt_reconcile_unbound_approved_ot(); RETURN pg_catalog.jsonb_build_object(''added'',v_added,''skipped'',v_skipped,''suspended'',false,''otReconciled'',v_ot_reconciled);';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Auto-clockout reconciler return drift' USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$reconciler$;

-- Duration OT remains bound to the exact record, including administrative
-- historical requests. The worker accepts late approvals; the scheduler helper
-- still controls the actual cutoff and never crosses employee sessions.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_worker_minutes(
 p_workspace uuid,p_owner uuid,p_record_id uuid,p_clock_in timestamptz,
 p_threshold timestamptz,p_state jsonb)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_req public.timetracker_ot_requests%ROWTYPE;
 v_record jsonb;
 v_target jsonb;
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
BEGIN
 IF p_threshold IS DISTINCT FROM private.tt_auto_clockout_threshold(p_clock_in)
  OR NOT private.tt_auto_clockout_employee_eligible(p_workspace,
    '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,p_owner)
  OR private.tt_role_in_workspace(p_owner,p_workspace)='OJT' THEN
  RETURN 0;
 END IF;

 SELECT r INTO v_record
 FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_day) r
 WHERE r->>'id'=p_record_id::text;
 IF v_record IS NULL OR
  (v_record->'clockOut' IS NOT NULL AND v_record->'clockOut'<>'null'::jsonb)
  OR (v_record#>>'{clockIn,timestamp}')::timestamptz IS DISTINCT FROM p_clock_in THEN
  RETURN 0;
 END IF;

 SELECT * INTO v_req FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_workspace AND r.owner_id=p_owner AND r.ot_date=v_day
  AND r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.status='Approved'
  AND r.decided_at IS NOT NULL AND r.submitted_at<=r.decided_at
 FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RETURN 0; END IF;

 IF v_req.attendance_record_id IS NOT NULL THEN
  IF v_req.attendance_record_id IS DISTINCT FROM p_record_id
   OR v_req.attendance_clock_in_at IS DISTINCT FROM p_clock_in THEN RETURN 0; END IF;
 ELSE
  BEGIN
   v_target:=private.tt_duration_ot_resolve_record(
    p_state,p_owner,v_day,NULL,v_req.submitted_at);
  EXCEPTION WHEN SQLSTATE 'PT409' THEN RETURN 0;
  END;
  IF v_target IS NULL OR (v_target->>'id')::uuid IS DISTINCT FROM p_record_id THEN
   RETURN 0;
  END IF;
  UPDATE public.timetracker_ot_requests SET attendance_record_id=p_record_id,
   attendance_clock_in_at=p_clock_in
  WHERE id=v_req.id AND workspace_id=p_workspace AND attendance_record_id IS NULL;
  IF NOT FOUND THEN RETURN 0; END IF;
 END IF;
 RETURN v_req.duration_minutes;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Late decisions are valid completed credits. The amount is still capped by
-- actual elapsed work after the nine-hour regular cutoff.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_completed_credit(
 p_state jsonb,p_owner uuid,p_day date,p_id uuid,p_start timestamptz,
 p_approved integer,p_decided timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_row jsonb; v_count integer; v_out timestamptz; v_actual bigint;
BEGIN
 IF p_id IS NULL OR p_start IS NULL OR p_decided IS NULL OR p_approved IS NULL
  OR p_approved<0 OR p_approved>360 THEN RETURN NULL; END IF;
 SELECT count(*) INTO v_count
 FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_row
 FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF (v_row#>>'{clockIn,timestamp}')::timestamptz IS DISTINCT FROM p_start
  OR NOT COALESCE(pg_catalog.pg_input_is_valid(v_row#>>'{clockOut,timestamp}','timestamp with time zone'),false)
 THEN RETURN NULL; END IF;
 v_out:=(v_row#>>'{clockOut,timestamp}')::timestamptz;
 IF NOT pg_catalog.isfinite(v_out) OR v_out<p_start THEN RETURN NULL; END IF;
 v_actual:=GREATEST(0,(private.tt_attendance_credited_ms(p_start,v_out)-32400000)/60000);
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_actual,
  'payableMinutes',LEAST(p_approved::bigint,v_actual));
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

-- Signed snapshot adds filer/reviewer names and a delete capability for
-- authorized approvers. IT Admin may file for others but cannot approve/delete.
DO $snapshot$
DECLARE d text; old text; replacement text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure);
 FOR old,replacement IN VALUES
 ('v_manual_admin boolean; v_hr boolean; v_ot_approver boolean; v_attendance_state jsonb;',
  'v_manual_admin boolean; v_hr boolean; v_ot_approver boolean; v_attendance_state jsonb; v_manual_filer boolean;'),
 ('v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_user),false);',
  'v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_user),false);\n v_manual_filer:=v_manual_admin OR COALESCE(private.tt_role_in_workspace(v_user,v_ws) IN (''HR'',''IT Administrator''),false);'),
 ('''manualOtManager'',v_manual_admin,',
  '''manualOtManager'',v_manual_filer,'),
 ($old$LEFT JOIN public.profiles submitter ON submitter.id=r.submitted_by$old$,
  $new$LEFT JOIN public.profiles submitter ON submitter.id=r.submitted_by
 LEFT JOIN public.profiles decision_actor ON decision_actor.id=r.decided_by$new$),
 ('''submittedByName'',CASE WHEN v_ot_approver OR v_bootstrap THEN COALESCE(submitter.display_name,''TimeTracker administrator'') ELSE NULL END,',
  '''submittedByName'',CASE WHEN r.submitted_by IS NOT NULL THEN COALESCE(submitter.display_name,''TimeTracker member'') ELSE NULL END,'),
 ('''decidedBy'',CASE WHEN v_ot_approver OR v_bootstrap THEN r.decided_by::text ELSE NULL END',
  '''decidedBy'',CASE WHEN v_ot_approver OR v_bootstrap THEN r.decided_by::text ELSE NULL END,
  ''decidedByName'',CASE WHEN r.decided_by IS NOT NULL THEN COALESCE(decision_actor.display_name,''Reviewer unavailable'') ELSE NULL END'),
 ('''canEditDecision'',',
  '''canDeleteDecision'',(v_ot_approver AND r.status IN (''Approved'',''Rejected'')
    AND (r.submission_source=''manual_admin'' OR wm.user_id IS NOT NULL)
    AND (r.owner_id<>v_user OR v_bootstrap)),
  ''canEditDecision'',')
 LOOP
  IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
   RAISE EXCEPTION 'OT snapshot reconciliation baseline drift: %',old USING ERRCODE='55000';
  END IF;
  d:=pg_catalog.replace(d,old,replacement);
 END LOOP;
 EXECUTE d;
END;
$snapshot$;

COMMENT ON FUNCTION private.tt_duration_ot_resolve_record(jsonb,uuid,date,uuid,timestamptz) IS
 'Selects one exact attendance UUID by employee and Philippine clock-in date; ambiguous completed sessions require explicit selection.';
COMMENT ON FUNCTION private.tt_ot_reconcile_attendance(uuid,uuid,uuid,uuid,timestamptz,uuid) IS
 'Atomically recalculates automatic attendance completion from the bound approved duration OT requests; preserves manual clock-outs.';
COMMENT ON FUNCTION public.timetracker_ot_delete_finalized(uuid,uuid,text,timestamptz) IS
 'Deletes a finalized OT request by withdrawing its entitlement, retaining audit history and reconciling the exact attendance UUID.';

NOTIFY pgrst,'reload schema';
COMMIT;
