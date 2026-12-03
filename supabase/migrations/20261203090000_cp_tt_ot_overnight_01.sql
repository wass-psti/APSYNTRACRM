-- CP-TT-OT-OVERNIGHT-01: exact Philippine overtime intervals across midnight.
BEGIN; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='90s';
DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_submit_duration(uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_decide_duration(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_snapshot(uuid)') IS NULL
  OR pg_catalog.to_regclass('public.timetracker_ot_requests') IS NULL
  OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.timetracker_ot_requests'::regclass AND conname='tt_ot_policy_shape') THEN
  RAISE EXCEPTION 'Overnight OT prerequisites missing' USING ERRCODE='55000'; END IF;
 IF pg_catalog.to_regprocedure('public.timetracker_ot_submit_interval(uuid,date,time,time,text)') IS NOT NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)') IS NOT NULL THEN
  RAISE EXCEPTION 'Overnight OT RPC already exists; inspect before replay' USING ERRCODE='55000'; END IF;
END;$preflight$;
ALTER TABLE public.timetracker_ot_requests ADD COLUMN interval_start_at timestamptz,ADD COLUMN interval_end_at timestamptz;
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
   AND duration_minutes BETWEEN 30 AND 360 AND duration_minutes%30=0));
CREATE FUNCTION public.timetracker_ot_submit_interval(p_board_id uuid,p_date date,p_start_time time without time zone,p_end_time time without time zone,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid;v_actor uuid:=auth.uid();v_now timestamptz:=pg_catalog.clock_timestamp();v_today date;
 v_start_at timestamptz;v_end_at timestamptz;v_minutes integer;v_id uuid;v_state jsonb;v_count integer;v_record jsonb;v_clock_in timestamptz;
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
 IF p_date>=v_today THEN
  SELECT e.value::jsonb INTO v_state FROM public.module_state_entries e WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
   AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
  IF v_state IS NULL OR pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Canonical attendance unavailable' USING ERRCODE='55000';END IF;
  SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(v_state,v_actor,p_date);
  IF v_count>1 THEN RAISE EXCEPTION 'Ambiguous attendance' USING ERRCODE='PT409';END IF;
  IF v_count=1 THEN
   SELECT r INTO v_record FROM private.tt_duration_ot_matching_records(v_state,v_actor,p_date) r;
   v_clock_in:=(v_record#>>'{clockIn,timestamp}')::timestamptz;
   IF (v_record->'clockOut' IS NOT NULL AND v_record->'clockOut'<>'null'::jsonb) OR v_now>=private.tt_auto_clockout_threshold(v_clock_in) THEN
    RAISE EXCEPTION 'File OT before the regular shift ends' USING ERRCODE='PT409';END IF;
  END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r WHERE r.workspace_id=v_ws AND r.owner_id=v_actor AND r.ot_date=p_date AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this date' USING ERRCODE='23505';END IF;
 INSERT INTO public.timetracker_ot_requests(workspace_id,owner_id,ot_date,duration_minutes,reason,submitted_by,submission_source,ot_policy,interval_start_at,interval_end_at)
 VALUES(v_ws,v_actor,p_date,v_minutes,v_reason,v_actor,'employee','duration-v1',v_start_at,v_end_at) RETURNING id INTO v_id;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,v_id,v_actor,'submitted',pg_catalog.jsonb_build_object('otPolicy','duration-v1','workDate',p_date,'startAt',v_start_at,'endAt',v_end_at,'durationMinutes',v_minutes));
 RETURN pg_catalog.jsonb_build_object('id',v_id::text,'workspaceId',v_ws::text,'ownerId','cloud:'||v_actor::text,'status','Submitted','otPolicy','duration-v1',
  'durationMinutes',v_minutes,'intervalStartAt',v_start_at,'intervalEndAt',v_end_at);
END;$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_interval(uuid,date,time,time,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_interval(uuid,date,time,time,text) TO authenticated;
CREATE FUNCTION public.timetracker_ot_submit_manual_interval(p_board_id uuid,p_owner_id uuid,p_date date,p_start_time time without time zone,p_end_time time without time zone,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid;v_actor uuid:=auth.uid();v_now timestamptz:=pg_catalog.clock_timestamp();v_today date;v_start_at timestamptz;v_end_at timestamptz;v_minutes integer;v_id uuid;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws)='System Admin',false) OR COALESCE(public.is_platform_admin(v_actor),false)) THEN
  RAISE EXCEPTION 'System Admin or platform Admin manual OT submission required' USING ERRCODE='42501';END IF;
 IF p_owner_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.workspace_id=v_ws AND wm.active
  WHERE p.id=p_owner_id AND p.status='active' AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL) THEN
  RAISE EXCEPTION 'Select an active TimeTracker employee in this workspace' USING ERRCODE='22023';END IF;
 v_today:=(v_now AT TIME ZONE 'Asia/Manila')::date;
 IF p_date IS NULL OR p_date>=v_today OR p_start_time IS NULL OR p_end_time IS NULL OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Manual interval OT requires a past date, start/end times and a valid reason' USING ERRCODE='22023';END IF;
 v_start_at:=(p_date+p_start_time) AT TIME ZONE 'Asia/Manila';
 v_end_at:=(p_date+(CASE WHEN p_end_time<=p_start_time THEN 1 ELSE 0 END)+p_end_time) AT TIME ZONE 'Asia/Manila';
 v_minutes:=(extract(epoch FROM v_end_at-v_start_at)/60)::integer;
 IF v_minutes NOT BETWEEN 30 AND 360 OR v_minutes%30<>0 OR v_end_at>v_now THEN
  RAISE EXCEPTION 'Manual overtime interval must have elapsed and be 30–360 minutes in 30-minute increments' USING ERRCODE='22023';END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||p_owner_id::text,0));
 IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r WHERE r.workspace_id=v_ws AND r.owner_id=p_owner_id AND r.ot_date=p_date AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this employee and date' USING ERRCODE='23505';END IF;
 INSERT INTO public.timetracker_ot_requests(workspace_id,owner_id,ot_date,duration_minutes,reason,submitted_by,submission_source,ot_policy,interval_start_at,interval_end_at)
 VALUES(v_ws,p_owner_id,p_date,v_minutes,v_reason,v_actor,'manual_admin','manual-duration-v1',v_start_at,v_end_at) RETURNING id INTO v_id;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,v_id,v_actor,'submitted',pg_catalog.jsonb_build_object('submissionSource','manual_admin','otPolicy','manual-duration-v1','ownerId',p_owner_id::text,'otDate',p_date::text,
  'startAt',v_start_at,'endAt',v_end_at,'durationMinutes',v_minutes));
 RETURN pg_catalog.jsonb_build_object('id',v_id::text,'workspaceId',v_ws::text,'ownerId','cloud:'||p_owner_id::text,'submittedBy',v_actor::text,'submissionSource','manual_admin',
  'status','Submitted','otPolicy','manual-duration-v1','durationMinutes',v_minutes,'intervalStartAt',v_start_at,'intervalEndAt',v_end_at);
END;$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_duration(p_board_id uuid,p_request_id uuid,p_decision text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_ws uuid;v_actor uuid:=auth.uid();v_owner uuid;v_bootstrap boolean;v_req public.timetracker_ot_requests%ROWTYPE;
 v_state jsonb;v_count integer;v_record jsonb;v_id uuid;v_start timestamptz;v_now timestamptz:=pg_catalog.clock_timestamp();
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false) OR COALESCE(public.is_platform_admin(v_actor),false) OR v_bootstrap) THEN
  RAISE EXCEPTION 'Authorized TimeTracker OT approver required' USING ERRCODE='42501';END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('Approved','Rejected') THEN RAISE EXCEPTION 'Invalid decision' USING ERRCODE='22023';END IF;
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests WHERE id=p_request_id AND workspace_id=v_ws AND ot_policy='duration-v1' AND status='Submitted';
 IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT * INTO v_req FROM public.timetracker_ot_requests WHERE id=p_request_id AND workspace_id=v_ws AND owner_id=v_owner AND ot_policy='duration-v1' AND status='Submitted' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request no longer pending' USING ERRCODE='PT409';END IF;
 IF p_decision='Approved' AND (v_req.interval_end_at IS NULL OR v_req.interval_end_at>v_now) THEN
  IF NOT private.tt_auto_clockout_employee_eligible(v_ws,p_board_id,v_owner) OR private.tt_role_in_workspace(v_owner,v_ws) IS NOT DISTINCT FROM 'OJT' THEN RAISE EXCEPTION 'Employee no longer eligible' USING ERRCODE='42501';END IF;
  SELECT e.value::jsonb INTO v_state FROM public.module_state_entries e WHERE e.workspace_id=v_ws AND e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
  IF v_state IS NULL OR pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Canonical attendance unavailable' USING ERRCODE='55000';END IF;
  SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(v_state,v_owner,v_req.ot_date);
  IF v_count>1 THEN RAISE EXCEPTION 'Ambiguous attendance' USING ERRCODE='PT409';END IF;
  IF v_count=1 THEN
   SELECT r INTO v_record FROM private.tt_duration_ot_matching_records(v_state,v_owner,v_req.ot_date) r;
   v_id:=(v_record->>'id')::uuid;v_start:=(v_record#>>'{clockIn,timestamp}')::timestamptz;
   IF v_id IS NULL OR (v_record->'clockOut' IS NOT NULL AND v_record->'clockOut'<>'null'::jsonb) OR v_now>=private.tt_auto_clockout_threshold(v_start) THEN RAISE EXCEPTION 'Attendance closed or regular cutoff passed' USING ERRCODE='PT409';END IF;
  ELSIF v_req.ot_date<(v_now AT TIME ZONE 'Asia/Manila')::date THEN RAISE EXCEPTION 'Unmatched historical request' USING ERRCODE='PT409';END IF;
  IF v_start IS NOT NULL AND v_now>=private.tt_auto_clockout_threshold(v_start) THEN RAISE EXCEPTION 'Approval cutoff passed' USING ERRCODE='PT409';END IF;
 END IF;
 UPDATE public.timetracker_ot_requests SET status=p_decision,decided_by=v_actor,decided_at=v_now,attendance_record_id=v_id,attendance_clock_in_at=v_start WHERE id=p_request_id;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,pg_catalog.lower(p_decision),pg_catalog.jsonb_build_object('otPolicy','duration-v1','attendanceRecordId',v_id,'intervalStartAt',v_req.interval_start_at,'intervalEndAt',v_req.interval_end_at,'durationMinutes',v_req.duration_minutes));
 RETURN pg_catalog.jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,'status',p_decision,'decidedBy',v_actor::text,'otPolicy','duration-v1','attendanceRecordId',v_id);
END;$f$;
REVOKE ALL ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_decide_duration(uuid,uuid,text) TO authenticated;
DO $snapshot$
DECLARE d text;old text;replacement text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure);
 old:='''durationMinutes'',r.duration_minutes,''otPolicy'',r.ot_policy,';
 replacement:=old||'''intervalStartAt'',r.interval_start_at,''intervalEndAt'',r.interval_end_at,';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'OT snapshot projection drift';END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;$snapshot$;
COMMENT ON COLUMN public.timetracker_ot_requests.interval_start_at IS 'Actual overtime start instant in UTC; ot_date remains original Philippine start date.';
COMMENT ON COLUMN public.timetracker_ot_requests.interval_end_at IS 'Actual overtime end instant in UTC, including next-day time.';
NOTIFY pgrst,'reload schema';COMMIT;
