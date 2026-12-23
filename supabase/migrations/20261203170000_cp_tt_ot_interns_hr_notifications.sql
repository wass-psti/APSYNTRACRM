-- CP-TT-OT-INTERNS-NOTIFY-01
--
--  * System Admin and HR can file overtime for employees AND interns (OJT).
--  * Overtime no longer needs a matching attendance log. Requests without a log
--    for that date show "No log found" and can still be approved or rejected.
--    If a log appears later for that date, approved OT applies to it.
--  * Intern OT follows the same exact-minute rule (1 minute to 8 hours).
--  * timetracker_notifications(): bell notifications. Pending OT requests are
--    shown to HR and System Admin; pending leave requests to HR only.
--
-- Requires 20261203160000. Anchors are single-line only.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regclass('private.tt_ojt_duration_requests') IS NULL
  OR pg_catalog.to_regclass('private.tt_ojt_interns') IS NULL
  OR pg_catalog.to_regclass('private.tt_lrm_requests') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamp with time zone,text)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ojt_ot_rows(uuid,uuid,boolean)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ojt_scope(uuid)') IS NULL THEN
  RAISE EXCEPTION 'Intern OT / notification prerequisites missing (apply 20261203160000 first)' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regprocedure('public.timetracker_notifications(uuid)') IS NOT NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text)') IS NOT NULL THEN
  RAISE EXCEPTION 'Intern OT / notification RPC already exists; inspect before replay' USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- ---------------------------------------------------------------------------
-- Intern OT: optional attendance link, work date, exact minutes
-- ---------------------------------------------------------------------------
ALTER TABLE private.tt_ojt_duration_requests ADD COLUMN ot_date date;
UPDATE private.tt_ojt_duration_requests r SET ot_date=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date
FROM private.tt_ojt_attendance a WHERE a.id=r.record_id AND r.ot_date IS NULL;
ALTER TABLE private.tt_ojt_duration_requests
 ALTER COLUMN record_id DROP NOT NULL,
 ALTER COLUMN ot_date SET NOT NULL,
 DROP CONSTRAINT tt_ojt_duration_requests_minutes_check,
 ADD CONSTRAINT tt_ojt_duration_requests_minutes_check CHECK (minutes BETWEEN 1 AND 480);
CREATE INDEX tt_ojt_requests_by_intern_day ON private.tt_ojt_duration_requests(workspace_id,board_id,intern_id,ot_date);

-- Intern self-filing (shared account) still links a session; derive its date.
CREATE FUNCTION private.tt_ojt_request_set_date() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $f$
BEGIN
 IF NEW.ot_date IS NULL AND NEW.record_id IS NOT NULL THEN
  SELECT (a.clock_in_at AT TIME ZONE 'Asia/Manila')::date INTO NEW.ot_date
  FROM private.tt_ojt_attendance a WHERE a.id=NEW.record_id;
 END IF;
 RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION private.tt_ojt_request_set_date() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tt_ojt_request_set_date BEFORE INSERT ON private.tt_ojt_duration_requests
 FOR EACH ROW EXECUTE FUNCTION private.tt_ojt_request_set_date();

-- The intern's auto clock-out honours approved OT linked to the session, or
-- an approved unlinked request for the same Philippine date.
CREATE OR REPLACE FUNCTION private.tt_ojt_cutoff(a private.tt_ojt_attendance)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT private.tt_duration_ot_cutoff(a.clock_in_at,private.tt_auto_clockout_threshold(a.clock_in_at),
 COALESCE((SELECT r.minutes FROM private.tt_ojt_duration_requests r
  WHERE r.intern_id=a.intern_id AND r.workspace_id=a.workspace_id AND r.board_id=a.board_id
   AND r.status='Approved'
   AND (r.record_id=a.id OR (r.record_id IS NULL AND r.ot_date=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date))
  ORDER BY r.record_id NULLS LAST,r.decided_at LIMIT 1),0))
$$;
REVOKE ALL ON FUNCTION private.tt_ojt_cutoff(private.tt_ojt_attendance) FROM PUBLIC,anon,authenticated;

-- Active, enabled interns for the OT employee picker.
CREATE FUNCTION private.tt_ojt_active_interns(ws uuid,board uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',i.id::text,'name',i.display_name)
  ORDER BY pg_catalog.lower(i.display_name)),'[]'::jsonb)
 FROM private.tt_ojt_interns i
 JOIN private.tt_ojt_shared_accounts g ON g.workspace_id=i.workspace_id AND g.board_id=i.board_id
  AND g.shared_user_id=i.shared_user_id AND g.enabled
 WHERE i.workspace_id=ws AND i.board_id=board AND i.active
$$;
REVOKE ALL ON FUNCTION private.tt_ojt_active_interns(uuid,uuid) FROM PUBLIC,anon,authenticated;

-- System Admin / HR file intern OT by date; the log is optional.
CREATE FUNCTION public.timetracker_ojt_file_ot_admin(p_board_id uuid,p_intern_id uuid,p_date date,
 p_minutes integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $f$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id); v_actor uuid:=auth.uid(); person private.tt_ojt_interns;
 v_record uuid; v_today date:=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,'')); req private.tt_ojt_duration_requests;
BEGIN
 IF NOT (COALESCE(private.tt_role_in_workspace(v_actor,ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR COALESCE(public.apsyntra_role_is_bootstrap(),false)) THEN
  RAISE EXCEPTION 'System Admin or HR is required to file intern overtime' USING ERRCODE='42501'; END IF;
 IF p_intern_id IS NULL OR p_date IS NULL OR p_date>v_today+7
  OR p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 480
  OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Intern OT requires a date no later than 7 days ahead, 1 minute to 8 hours and a valid reason' USING ERRCODE='22023';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ws::text||':tt-ojt:'||p_intern_id::text,0));
 SELECT i.* INTO person FROM private.tt_ojt_interns i
 JOIN private.tt_ojt_shared_accounts g ON g.workspace_id=i.workspace_id AND g.board_id=i.board_id
  AND g.shared_user_id=i.shared_user_id AND g.enabled
 WHERE i.id=p_intern_id AND i.workspace_id=ws AND i.board_id=p_board_id AND i.active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Select an active intern' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.workspace_id=ws AND r.board_id=p_board_id
  AND r.intern_id=p_intern_id AND r.ot_date=p_date AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this intern and date' USING ERRCODE='23505'; END IF;
 -- Link the intern's session that day (active first) when one exists and is free.
 SELECT a.id INTO v_record FROM private.tt_ojt_attendance a
 WHERE a.workspace_id=ws AND a.board_id=p_board_id AND a.intern_id=p_intern_id
  AND (a.clock_in_at AT TIME ZONE 'Asia/Manila')::date=p_date
  AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=a.id)
 ORDER BY (a.clock_out_at IS NULL) DESC,a.clock_in_at DESC LIMIT 1;
 INSERT INTO private.tt_ojt_duration_requests(workspace_id,board_id,intern_id,record_id,ot_date,minutes,reason,filed_by)
 VALUES(ws,p_board_id,p_intern_id,v_record,p_date,p_minutes,v_reason,v_actor) RETURNING * INTO req;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,record_id,action,after_row,reason)
 VALUES(ws,p_board_id,v_actor,p_intern_id,v_record,'ot-filed',pg_catalog.to_jsonb(req),req.reason);
 RETURN pg_catalog.jsonb_build_object('id','ojt:'||req.id::text,'internId',p_intern_id::text,
  'ownerId','ojt:'||p_intern_id::text,'status','Submitted','durationMinutes',p_minutes,
  'attendanceFound',v_record IS NOT NULL,'submittedBy',v_actor::text);
END $f$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text) TO authenticated;

-- Intern OT decisions work with or without a log. An approver may decide
-- requests they filed for an intern (as with administrative employee OT).
CREATE OR REPLACE FUNCTION public.timetracker_ojt_decide_ot(p_board_id uuid,p_request_id uuid,p_expected_status text,p_expected_at timestamptz,p_decision text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id); req private.tt_ojt_duration_requests; changed private.tt_ojt_duration_requests;
 a private.tt_ojt_attendance; revised private.tt_ojt_attendance; deadline timestamptz; method text;
BEGIN
 IF NOT (COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('HR','System Admin'),false)
 OR COALESCE(public.apsyntra_role_is_bootstrap(),false) OR COALESCE(public.is_platform_admin(auth.uid()),false))
 THEN RAISE EXCEPTION 'Overtime reviewer required' USING ERRCODE='42501'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('Approved','Rejected') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
 SELECT * INTO req FROM private.tt_ojt_duration_requests WHERE id=p_request_id AND workspace_id=ws AND board_id=p_board_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Overtime review unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||req.intern_id::text,0));
 SELECT * INTO req FROM private.tt_ojt_duration_requests WHERE id=p_request_id FOR UPDATE;
 IF NOT FOUND OR req.status IS DISTINCT FROM p_expected_status OR req.decided_at IS DISTINCT FROM p_expected_at
 OR req.status=p_decision THEN RAISE EXCEPTION 'Refresh overtime decision' USING ERRCODE='40001'; END IF;
 -- Bind to the intern's session for that date if one has appeared since filing.
 IF req.record_id IS NULL THEN
  SELECT x.* INTO a FROM private.tt_ojt_attendance x
  WHERE x.workspace_id=ws AND x.board_id=p_board_id AND x.intern_id=req.intern_id
   AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=req.ot_date
   AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=x.id)
  ORDER BY (x.clock_out_at IS NULL) DESC,x.clock_in_at DESC LIMIT 1 FOR UPDATE;
 ELSE
  SELECT * INTO a FROM private.tt_ojt_attendance WHERE id=req.record_id AND intern_id=req.intern_id
   AND workspace_id=ws AND board_id=p_board_id FOR UPDATE;
 END IF;
 UPDATE private.tt_ojt_duration_requests SET status=p_decision,reviewer=auth.uid(),decided_at=clock_timestamp(),
  record_id=COALESCE(record_id,a.id)
 WHERE id=req.id RETURNING * INTO changed;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
 VALUES(ws,p_board_id,req.intern_id,a.id,auth.uid(),'ot-decision',to_jsonb(req),to_jsonb(changed),p_decision);
 IF a.id IS NULL THEN RETURN; END IF;
 IF a.clock_out_at IS NULL OR a.closure_method IN ('nine_credited_hours','approved_overtime')
 OR (a.closure_method IS NULL AND a.clock_out_actor IS NULL AND a.clock_out_geo->>'source'='server-auto-clockout') THEN
  deadline:=private.tt_ojt_cutoff(a);
  method:=CASE WHEN p_decision='Approved' THEN 'approved_overtime' ELSE 'nine_credited_hours' END;
  IF a.clock_out_at IS NOT NULL AND EXISTS(SELECT 1 FROM private.tt_ojt_attendance b WHERE b.intern_id=a.intern_id AND b.id<>a.id
   AND b.clock_in_at<deadline AND (b.clock_out_at IS NULL OR b.clock_out_at>a.clock_in_at))
  THEN RAISE EXCEPTION 'Overtime overlaps another session' USING ERRCODE='PT409'; END IF;
  IF deadline>clock_timestamp() THEN deadline:=NULL; method:=NULL; END IF;
  IF a.clock_out_at IS DISTINCT FROM deadline OR a.closure_method IS DISTINCT FROM method THEN
   UPDATE private.tt_ojt_attendance SET clock_out_at=deadline,closure_method=method,clock_out_actor=NULL,
   clock_out_geo=CASE WHEN method IS NOT NULL THEN jsonb_build_object('source','server-auto-clockout','status','not_captured','reason',method) END
   WHERE id=a.id RETURNING * INTO revised;
   INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
   VALUES(ws,p_board_id,a.intern_id,a.id,auth.uid(),'ot-reconciled',to_jsonb(a),to_jsonb(revised),p_decision);
  END IF;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION private.tt_ojt_ot_rows(ws uuid,board uuid,review boolean)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object(
 'id','ojt:'||r.id,'ownerId','ojt:'||r.intern_id,'name',COALESCE(a.intern_name,i.display_name,'Intern'),
 'filedByName',COALESCE(filer.display_name,a.intern_name,i.display_name),
 'date',r.ot_date,'attendanceRecordId',CASE WHEN a.id IS NOT NULL THEN 'ojt:'||a.id END,
 'attendanceClockInAt',a.clock_in_at,'attendanceFound',(a.id IS NOT NULL OR EXISTS(
   SELECT 1 FROM private.tt_ojt_attendance x WHERE x.workspace_id=r.workspace_id AND x.board_id=r.board_id
    AND x.intern_id=r.intern_id AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=r.ot_date)),
 'otPolicy','duration-v1','task',r.reason,
 'durationMinutes',r.minutes,'status',r.status,'submittedBy',r.filed_by,
 'reviewerName',pr.display_name,'decidedBy',r.reviewer,'decidedAt',r.decided_at,
 'canReviewOt',review AND r.status='Submitted',
 'canEditDecision',review AND r.status<>'Submitted'
 ) ORDER BY r.filed_at DESC),'[]'::jsonb)
 FROM private.tt_ojt_duration_requests r
 LEFT JOIN private.tt_ojt_attendance a ON a.id=r.record_id
 LEFT JOIN private.tt_ojt_interns i ON i.id=r.intern_id
 LEFT JOIN public.profiles pr ON pr.id=r.reviewer
 LEFT JOIN public.profiles filer ON filer.id=r.filed_by
 WHERE r.workspace_id=ws AND r.board_id=board
$$;
REVOKE ALL ON FUNCTION private.tt_ojt_ot_rows(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;

-- ---------------------------------------------------------------------------
-- HR can file administrative employee OT; snapshot flags and intern picker
-- ---------------------------------------------------------------------------
DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)'::regprocedure);
 old:='COALESCE(private.tt_role_in_workspace(v_actor,v_ws)=''System Admin'',false)';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Administrative OT role gate drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,'COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN (''System Admin'',''HR''),false)');
 d:=pg_catalog.replace(d,'System Admin or platform Admin manual OT submission required','System Admin, HR or platform Admin manual OT submission required');
 EXECUTE d;

 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure);
 old:='''manualOtManager'',v_manual_admin,';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT snapshot manual-manager anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,'''manualOtManager'',(v_manual_admin OR v_hr),');
 old:='''canEditRequest'',(';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT snapshot capability anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,'''attendanceFound'',EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(v_attendance_state,r.owner_id,r.ot_date)),'||old);
 old:='''ojtOvertime'',CASE WHEN v_ot_approver';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT snapshot intern anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,'''ojtInterns'',CASE WHEN v_ot_approver THEN private.tt_ojt_active_interns(v_ws,p_board_id) ELSE ''[]''::jsonb END,'||old);
 EXECUTE d;
END;
$patch$;

-- ---------------------------------------------------------------------------
-- Bell notifications
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.timetracker_notifications(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE v_ws uuid; v_actor uuid:=auth.uid(); v_role text; v_ot boolean; v_leave boolean;
 v_ot_items jsonb:='[]'::jsonb; v_leave_items jsonb:='[]'::jsonb; v_ot_count integer:=0; v_leave_count integer:=0;
BEGIN
 IF v_actor IS NULL THEN RAISE EXCEPTION 'Signed TimeTracker session required' USING ERRCODE='42501'; END IF;
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_role:=private.tt_role_in_workspace(v_actor,v_ws);
 v_ot:=COALESCE(v_role IN ('HR','System Admin'),false) OR COALESCE(public.is_platform_admin(v_actor),false)
  OR COALESCE(public.apsyntra_role_is_bootstrap(),false);
 v_leave:=COALESCE(v_role='HR',false);
 IF v_ot THEN
  WITH pending AS (
   SELECT r.id::text AS id,COALESCE(p.display_name,'Employee') AS name,r.ot_date AS day,
    r.duration_minutes AS minutes,r.submitted_at AS at
   FROM public.timetracker_ot_requests r
   LEFT JOIN public.profiles p ON p.id=r.owner_id
   WHERE r.workspace_id=v_ws AND r.status='Submitted' AND r.owner_id<>v_actor
    AND (r.submission_source='manual_admin' OR EXISTS(SELECT 1 FROM public.workspace_members wm
     WHERE wm.workspace_id=v_ws AND wm.user_id=r.owner_id AND wm.active))
   UNION ALL
   SELECT 'ojt:'||r.id::text,COALESCE(i.display_name,'Intern')||' (OJT)',r.ot_date,r.minutes,r.filed_at
   FROM private.tt_ojt_duration_requests r
   LEFT JOIN private.tt_ojt_interns i ON i.id=r.intern_id
   WHERE r.workspace_id=v_ws AND r.board_id=p_board_id AND r.status='Submitted'
  )
  SELECT count(*)::integer,COALESCE(jsonb_agg(jsonb_build_object('kind','ot','view','ot','id',x.id,'name',x.name,
    'date',x.day::text,'minutes',x.minutes,'at',x.at) ORDER BY x.at DESC) FILTER (WHERE x.rn<=50),'[]'::jsonb)
  INTO v_ot_count,v_ot_items
  FROM (SELECT pending.*,row_number() OVER (ORDER BY pending.at DESC) rn FROM pending) x;
 END IF;
 IF v_leave THEN
  SELECT count(*)::integer,COALESCE(jsonb_agg(jsonb_build_object('kind','leave','view','leave','id',x.id::text,
    'name',x.employee_name,'date',x.start_date::text,'endDate',x.end_date::text,'days',x.working_days,
    'type',x.type_id,'at',x.submitted_at) ORDER BY x.submitted_at DESC) FILTER (WHERE x.rn<=50),'[]'::jsonb)
  INTO v_leave_count,v_leave_items
  FROM (SELECT l.*,row_number() OVER (ORDER BY l.submitted_at DESC) rn FROM private.tt_lrm_requests l
   WHERE l.workspace_id=v_ws AND l.status='Pending' AND l.employee_id<>v_actor) x;
 END IF;
 RETURN pg_catalog.jsonb_build_object('contract','tt-notifications-1','actorId',v_actor::text,
  'workspaceId',v_ws::text,'boardId',p_board_id::text,'otEnabled',v_ot,'leaveEnabled',v_leave,
  'otPending',v_ot_count,'leavePending',v_leave_count,'items',v_ot_items||v_leave_items);
END $f$;
REVOKE ALL ON FUNCTION public.timetracker_notifications(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_notifications(uuid) TO authenticated;
COMMENT ON FUNCTION public.timetracker_notifications(uuid) IS
 'Bell notifications: pending OT (employees and interns) for HR / System Admin / platform Admin / Bootstrap; pending leave for HR only.';

NOTIFY pgrst,'reload schema';
COMMIT;
