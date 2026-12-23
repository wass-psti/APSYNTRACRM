-- CP-TT-OT-OVERNIGHT-01A: allow only completed current-day administrative intervals.
BEGIN;
CREATE OR REPLACE FUNCTION public.timetracker_ot_submit_manual_interval(p_board_id uuid,p_owner_id uuid,p_date date,p_start_time time without time zone,p_end_time time without time zone,p_reason text)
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
 IF p_date IS NULL OR p_date>v_today OR p_start_time IS NULL OR p_end_time IS NULL OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Manual interval OT requires today or a past date, start/end times and a valid reason' USING ERRCODE='22023';END IF;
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
COMMIT;
