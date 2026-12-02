BEGIN;
SET LOCAL lock_timeout='5s';

-- One entitlement per attendance UUID. The composite FK prevents a request
-- from being associated with a sibling intern even under a shared auth.uid().
ALTER TABLE private.tt_ojt_attendance
 ADD CONSTRAINT tt_ojt_attendance_identity UNIQUE(workspace_id,board_id,intern_id,id),
 ADD COLUMN closure_method text CHECK (closure_method IN
 ('nine_credited_hours','approved_overtime','intern','administrator'));

CREATE TABLE private.tt_ojt_duration_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL, board_id uuid NOT NULL, intern_id uuid NOT NULL,
 record_id uuid NOT NULL UNIQUE, minutes integer NOT NULL CHECK(minutes BETWEEN 30 AND 360 AND minutes%30=0),
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 500),
 filed_by uuid NOT NULL REFERENCES public.profiles(id),
 filed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted','Approved','Rejected')),
 reviewer uuid REFERENCES public.profiles(id), decided_at timestamptz,
 FOREIGN KEY(workspace_id,board_id,intern_id,record_id) REFERENCES
 private.tt_ojt_attendance(workspace_id,board_id,intern_id,id) ON DELETE CASCADE
);
ALTER TABLE private.tt_ojt_duration_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX tt_ojt_requests_by_board ON private.tt_ojt_duration_requests(workspace_id,board_id);
REVOKE ALL ON private.tt_ojt_duration_requests FROM PUBLIC,anon,authenticated;

-- Historical manual closure is identified only from immutable action evidence.
UPDATE private.tt_ojt_attendance a SET closure_method=CASE
 WHEN EXISTS(SELECT 1 FROM private.tt_ojt_audit e WHERE e.record_id=a.id
  AND e.intern_id=a.intern_id AND e.action='clock-out') THEN 'intern'
 WHEN EXISTS(SELECT 1 FROM private.tt_ojt_audit e WHERE e.record_id=a.id
  AND e.intern_id=a.intern_id AND e.action='admin-edit'
  AND e.before_row->>'clock_out_at' IS NULL AND e.after_row->>'clock_out_at' IS NOT NULL)
 THEN 'administrator' END
WHERE a.clock_out_at IS NOT NULL AND a.clock_out_actor IS NOT NULL;

CREATE FUNCTION private.tt_ojt_cutoff(a private.tt_ojt_attendance)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT private.tt_duration_ot_cutoff(a.clock_in_at,private.tt_auto_clockout_threshold(a.clock_in_at),
 COALESCE((SELECT r.minutes FROM private.tt_ojt_duration_requests r WHERE r.record_id=a.id
 AND r.intern_id=a.intern_id AND r.workspace_id=a.workspace_id AND r.board_id=a.board_id
 AND r.status='Approved'),0))
$$;
REVOKE ALL ON FUNCTION private.tt_ojt_cutoff(private.tt_ojt_attendance) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.tt_process_ojt_auto_clockouts()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE candidate record; prior private.tt_ojt_attendance; updated private.tt_ojt_attendance;
 deadline timestamptz; method text; processed integer:=0;
BEGIN
 FOR candidate IN SELECT a.id,a.workspace_id,a.intern_id FROM private.tt_ojt_attendance a
 WHERE a.clock_out_at IS NULL AND a.clock_in_at<=now()-interval '9 hours'
 AND private.tt_ojt_cutoff(a)<=now()
 ORDER BY a.workspace_id,a.intern_id LIMIT 250 LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(candidate.workspace_id::text||':tt-ojt:'||candidate.intern_id::text,0));
  SELECT * INTO prior FROM private.tt_ojt_attendance WHERE id=candidate.id FOR UPDATE;
  IF NOT FOUND OR prior.clock_out_at IS NOT NULL THEN CONTINUE; END IF;
  deadline:=private.tt_ojt_cutoff(prior);
  IF deadline>clock_timestamp() THEN CONTINUE; END IF;
  method:=CASE WHEN deadline>private.tt_auto_clockout_threshold(prior.clock_in_at)
    THEN 'approved_overtime' ELSE 'nine_credited_hours' END;
  UPDATE private.tt_ojt_attendance SET clock_out_at=deadline,closure_method=method,
   clock_out_actor=NULL,clock_out_geo=jsonb_build_object('status','not_captured','source','server-auto-clockout','reason',method)
   WHERE id=prior.id AND clock_out_at IS NULL RETURNING * INTO updated;
  IF FOUND THEN
   INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,record_id,action,before_row,after_row,reason)
   VALUES(prior.workspace_id,prior.board_id,prior.shared_user_id,prior.intern_id,prior.id,
    'server-auto-clock-out',to_jsonb(prior),to_jsonb(updated),method);
   processed:=processed+1;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('processed',processed);
END $$;

CREATE FUNCTION public.timetracker_ojt_manual_attendance(p_board_id uuid,p_intern_id uuid,p_record_id uuid,
 p_clock_in timestamptz,p_clock_out timestamptz,p_location text,p_note text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid:=private.tt_ojt_admin(p_board_id); person private.tt_ojt_interns; a private.tt_ojt_attendance;
 today date:=(now() AT TIME ZONE 'Asia/Manila')::date; day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
 finish timestamptz:=p_clock_out; method text;
BEGIN
 IF public.module_role_for('time-tracker',auth.uid()) IS DISTINCT FROM 'System Admin' THEN
  RAISE EXCEPTION 'System Admin required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||p_intern_id::text,0));
 SELECT i.* INTO person FROM private.tt_ojt_interns i JOIN private.tt_ojt_shared_accounts g USING(workspace_id,board_id,shared_user_id)
 WHERE i.id=p_intern_id AND i.workspace_id=ws AND i.board_id=p_board_id AND i.active AND g.enabled;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active intern required' USING ERRCODE='42501'; END IF;
 IF p_record_id IS NULL OR day IS NULL OR p_clock_in>now() OR p_location IS NULL OR p_location NOT IN (
  'Office-Base Duty','Offsite (Home)','Local Field Works',
  'Out of Town Assignment','International Field Assignments')
 OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 500
 OR length(coalesce(p_note,''))>500 OR (p_location='Offsite (Home)' AND trim(coalesce(p_note,''))='')
 OR (day=today AND finish IS NOT NULL) THEN RAISE EXCEPTION 'Invalid manual entry'; END IF;
 IF day=today AND NOT EXISTS (
  SELECT 1 FROM cron.job WHERE jobname='tt-ojt-auto-clockout-9h' AND active
 ) THEN RAISE EXCEPTION 'OJT automatic clock-out scheduler is not active'; END IF;
 IF day<today THEN
  finish:=coalesce(finish,private.tt_auto_clockout_threshold(p_clock_in));
  IF finish<=p_clock_in OR finish>now() OR finish>p_clock_in+interval '48 hours' THEN RAISE EXCEPTION 'Invalid historical clock-out'; END IF;
  method:='administrator';
 END IF;
 SELECT * INTO a FROM private.tt_ojt_attendance WHERE id=p_record_id;
 IF FOUND THEN
  IF a.workspace_id<>ws OR a.board_id<>p_board_id OR a.intern_id<>p_intern_id OR NOT EXISTS(
   SELECT 1 FROM private.tt_ojt_audit e WHERE e.record_id=p_record_id AND e.action='admin-create' AND e.actor_id=auth.uid()
   AND e.reason=trim(p_reason) AND (e.after_row->>'clock_in_at')::timestamptz=p_clock_in
   AND (e.after_row->>'clock_out_at')::timestamptz IS NOT DISTINCT FROM finish AND e.after_row->>'location'=p_location
   AND e.after_row->>'work_note' IS NOT DISTINCT FROM nullif(trim(p_note),''))
  THEN RAISE EXCEPTION 'Manual entry ID conflict'; END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM private.tt_ojt_attendance b WHERE b.intern_id=p_intern_id AND b.clock_in_at<coalesce(finish,'infinity')
   AND coalesce(b.clock_out_at,'infinity')>p_clock_in) THEN RAISE EXCEPTION 'Attendance overlaps an existing session'; END IF;
  INSERT INTO private.tt_ojt_attendance(id,workspace_id,board_id,intern_id,shared_user_id,intern_name,clock_in_at,
   clock_out_at,closure_method,clock_in_actor,clock_out_actor,clock_in_geo,location,work_note)
  VALUES(p_record_id,ws,p_board_id,person.id,person.shared_user_id,person.display_name,p_clock_in,finish,method,
   auth.uid(),CASE WHEN finish IS NOT NULL THEN auth.uid() END,'{"status":"not_captured","source":"administrator"}',p_location,nullif(trim(p_note),''))
  RETURNING * INTO a;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,record_id,action,after_row,reason)
  VALUES(ws,p_board_id,auth.uid(),person.id,a.id,'admin-create',to_jsonb(a),trim(p_reason));
 END IF;
 RETURN jsonb_build_object('recordId',a.id,'clockOutMethod',method);
END $$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_manual_attendance(uuid,uuid,uuid,timestamptz,timestamptz,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_manual_attendance(uuid,uuid,uuid,timestamptz,timestamptz,text,text,text) TO authenticated;

CREATE FUNCTION public.timetracker_ojt_file_ot(p_board_id uuid,p_intern_id uuid,p_record_id uuid,p_minutes integer,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid:=private.tt_ojt_shared(p_board_id); a private.tt_ojt_attendance; req private.tt_ojt_duration_requests;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||p_intern_id::text,0));
 SELECT a0.* INTO a FROM private.tt_ojt_attendance a0 JOIN private.tt_ojt_interns i
 ON i.id=a0.intern_id AND i.workspace_id=a0.workspace_id AND i.board_id=a0.board_id AND i.shared_user_id=a0.shared_user_id
 WHERE a0.id=p_record_id AND i.id=p_intern_id AND i.active AND a0.shared_user_id=auth.uid()
 AND a0.workspace_id=ws AND a0.board_id=p_board_id FOR UPDATE OF a0;
 IF NOT FOUND THEN RAISE EXCEPTION 'Selected intern attendance unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO private.tt_ojt_duration_requests(workspace_id,board_id,intern_id,record_id,minutes,reason,filed_by)
 VALUES(ws,p_board_id,p_intern_id,a.id,p_minutes,trim(p_reason),auth.uid()) RETURNING * INTO req;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,record_id,action,after_row,reason)
 VALUES(ws,p_board_id,auth.uid(),p_intern_id,a.id,'ot-filed',to_jsonb(req),req.reason);
 RETURN req.id;
END $$;

CREATE FUNCTION public.timetracker_ojt_withdraw_ot(p_board_id uuid,p_intern_id uuid,p_request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid:=private.tt_ojt_shared(p_board_id); req private.tt_ojt_duration_requests;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||p_intern_id::text,0));
 DELETE FROM private.tt_ojt_duration_requests r USING private.tt_ojt_interns i
 WHERE r.id=p_request_id AND r.intern_id=p_intern_id AND r.board_id=p_board_id AND r.workspace_id=ws
 AND r.filed_by=auth.uid() AND r.status='Submitted' AND i.id=p_intern_id AND i.active
 AND i.workspace_id=ws AND i.board_id=p_board_id AND i.shared_user_id=auth.uid() RETURNING r.* INTO req;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pending intern request unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,reason)
 VALUES(ws,p_board_id,p_intern_id,req.record_id,auth.uid(),'ot-withdrawn',to_jsonb(req),'Withdrawn by filing intern');
END $$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_withdraw_ot(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_withdraw_ot(uuid,uuid,uuid) TO authenticated;

CREATE FUNCTION public.timetracker_ojt_decide_ot(p_board_id uuid,p_request_id uuid,p_expected_status text,p_expected_at timestamptz,p_decision text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id); req private.tt_ojt_duration_requests; changed private.tt_ojt_duration_requests;
 a private.tt_ojt_attendance; revised private.tt_ojt_attendance; deadline timestamptz; method text;
BEGIN
 IF NOT (COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('HR','System Admin'),false)
 OR COALESCE(public.apsyntra_role_is_bootstrap(),false) OR COALESCE(public.is_platform_admin(auth.uid()),false))
 THEN RAISE EXCEPTION 'Overtime reviewer required' USING ERRCODE='42501'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('Approved','Rejected') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
 SELECT * INTO req FROM private.tt_ojt_duration_requests WHERE id=p_request_id AND workspace_id=ws AND board_id=p_board_id;
 IF NOT FOUND OR req.filed_by=auth.uid() THEN RAISE EXCEPTION 'Overtime review unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||req.intern_id::text,0));
 SELECT * INTO req FROM private.tt_ojt_duration_requests WHERE id=p_request_id FOR UPDATE;
 IF NOT FOUND OR req.status IS DISTINCT FROM p_expected_status OR req.decided_at IS DISTINCT FROM p_expected_at
 OR req.status=p_decision THEN RAISE EXCEPTION 'Refresh overtime decision' USING ERRCODE='40001'; END IF;
 SELECT * INTO STRICT a FROM private.tt_ojt_attendance WHERE id=req.record_id AND intern_id=req.intern_id AND workspace_id=ws AND board_id=p_board_id FOR UPDATE;
 UPDATE private.tt_ojt_duration_requests SET status=p_decision,reviewer=auth.uid(),decided_at=clock_timestamp()
 WHERE id=req.id RETURNING * INTO changed;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
 VALUES(ws,p_board_id,a.intern_id,a.id,auth.uid(),'ot-decision',to_jsonb(req),to_jsonb(changed),p_decision);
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

CREATE FUNCTION private.tt_ojt_ot_rows(ws uuid,board uuid,review boolean)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object(
 'id','ojt:'||r.id,'ownerId','ojt:'||a.intern_id,'name',a.intern_name,'filedByName',a.intern_name,
 'date',(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date,'attendanceRecordId','ojt:'||a.id,
 'attendanceClockInAt',a.clock_in_at,'otPolicy','duration-v1','task',r.reason,
 'durationMinutes',r.minutes,'status',r.status,'submittedBy',r.filed_by,
 'reviewerName',pr.display_name,'decidedBy',r.reviewer,'decidedAt',r.decided_at,
 'canReviewOt',review AND r.status='Submitted' AND r.filed_by<>auth.uid(),
 'canEditDecision',review AND r.status<>'Submitted' AND r.filed_by<>auth.uid()
 ) ORDER BY r.filed_at DESC),'[]'::jsonb)
 FROM private.tt_ojt_duration_requests r JOIN private.tt_ojt_attendance a ON a.id=r.record_id
 LEFT JOIN public.profiles pr ON pr.id=r.reviewer WHERE r.workspace_id=ws AND r.board_id=board
$$;
REVOKE ALL ON FUNCTION private.tt_ojt_ot_rows(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.timetracker_ojt_file_ot(uuid,uuid,uuid,integer,text),
 public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_file_ot(uuid,uuid,uuid,integer,text),
 public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text) TO authenticated;

REVOKE ALL ON FUNCTION private.tt_process_ojt_auto_clockouts() FROM PUBLIC,anon,authenticated;

-- Extend the deployed signed readers without changing their security gates or limits.
DO $patch$
DECLARE target regprocedure; definition text; anchor text; replacement text;
BEGIN
 FOREACH target IN ARRAY ARRAY[
  'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure,
  'public.timetracker_ojt_admin_attendance(uuid)'::regprocedure,
  'public.timetracker_ojt_snapshot(uuid,uuid)'::regprocedure
 ] LOOP
  definition:=pg_get_functiondef(target);
  anchor:='''clockIn'',a.clock_in_at';
  replacement:='''closureMethod'',a.closure_method,''scheduledCutoff'',CASE WHEN a.clock_out_at IS NULL THEN private.tt_ojt_cutoff((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id)) END,'||anchor;
  IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OJT read contract %',target; END IF;
  EXECUTE replace(definition,anchor,replacement);
 END LOOP;
 target:='public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure;
 definition:=pg_get_functiondef(target);
 anchor:='''overtime'',v_ot';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected shared OT contract'; END IF;
 EXECUTE replace(definition,anchor,'''ojtParity'',true,'||anchor||' || private.tt_ojt_ot_rows(v_ws,p_board_id,false)');
 target:='public.timetracker_ot_snapshot(uuid)'::regprocedure;
 definition:=pg_get_functiondef(target);
 anchor:='''durationOtContract''';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OT capability contract'; END IF;
 EXECUTE replace(definition,anchor,'''ojtOvertime'',CASE WHEN v_ot_approver THEN private.tt_ojt_ot_rows(v_ws,p_board_id,true) ELSE ''[]''::jsonb END,'||anchor);
 target:='public.timetracker_ojt_commit(uuid,uuid,text,uuid,text,jsonb,text)'::regprocedure;
 definition:=pg_get_functiondef(target);
 anchor:='clock_out_at=v_stamp,clock_out_geo=p_geo';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OJT commit contract'; END IF;
 EXECUTE replace(definition,anchor,'closure_method=''intern'','||anchor);
 target:='public.timetracker_ojt_admin_mutate(uuid,uuid,text,jsonb,text,bigint)'::regprocedure;
 definition:=pg_get_functiondef(target);
 anchor:='OR pg_catalog.length(v_reason)>500';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OJT correction contract'; END IF;
 definition:=replace(definition,anchor,'OR (p_action IN (''edit'',''correct-time'') AND v_reason='''') '||anchor);
 anchor:='clock_in_at=v_clock_in,clock_out_at=v_clock_out,';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OJT update contract'; END IF;
 definition:=replace(definition,anchor,anchor||' closure_method=CASE WHEN v_clock_out IS DISTINCT FROM v_existing.clock_out_at THEN ''administrator'' ELSE closure_method END,');
 -- A clock-in-only correction to a scheduler-closed record follows its bound OT.
 -- An explicit admin clock-out is authoritative and has its own provenance.
 anchor:='IF v_clock_in IS NULL OR';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OJT correction validation'; END IF;
 definition:=replace(definition,anchor,$recalc$
 IF v_clock_in IS DISTINCT FROM v_existing.clock_in_at AND NOT (p_patch ? 'clockOutAt')
 AND v_existing.closure_method IN ('nine_credited_hours','approved_overtime') THEN
  v_clock_out:=private.tt_duration_ot_cutoff(v_clock_in,private.tt_auto_clockout_threshold(v_clock_in),
   coalesce((SELECT minutes FROM private.tt_ojt_duration_requests WHERE record_id=p_record_id AND status='Approved'),0));
 END IF;
 $recalc$||anchor);
 definition:=replace(definition,'WHEN v_clock_out IS DISTINCT FROM v_existing.clock_out_at THEN',
  'WHEN (p_patch ? ''clockOutAt'') AND v_clock_out IS DISTINCT FROM v_existing.clock_out_at THEN');
 anchor:='clock_out_actor=CASE WHEN v_existing.clock_out_at IS NULL AND v_clock_out IS NOT NULL THEN auth.uid() ELSE clock_out_actor END';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OJT clock-out actor contract'; END IF;
 definition:=replace(definition,anchor,'clock_out_actor=CASE WHEN (p_patch ? ''clockOutAt'') AND v_clock_out IS DISTINCT FROM v_existing.clock_out_at THEN auth.uid() WHEN v_existing.clock_out_at IS NULL AND v_clock_out IS NOT NULL THEN auth.uid() ELSE clock_out_actor END');
 anchor:='IF v_clock_in IS NULL OR';
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected OJT date validation'; END IF;
 EXECUTE replace(definition,anchor,anchor||' (v_clock_out IS NULL AND v_clock_in IS DISTINCT FROM v_existing.clock_in_at AND (v_clock_in AT TIME ZONE ''Asia/Manila'')::date<(v_now AT TIME ZONE ''Asia/Manila'')::date) OR');
END $patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
