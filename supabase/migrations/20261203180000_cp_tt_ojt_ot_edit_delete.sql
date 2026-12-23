-- CP-TT-OJT-OT-EDIT-DELETE-01
--
-- Intern (OJT) overtime requests get the same management actions as
-- employee overtime:
--  * System Admin / HR (and platform admin / bootstrap) can edit the reason and
--    exact duration (1 minute to 8 hours) at any stage.
--  * They can delete an intern OT request at any stage.
--  * If the request was approved and is linked to a session, the session's
--    automatic clock-out is recalculated (9 h + remaining approved OT), the
--    same way an approval or rejection already does.
--  * Intern OT rows carry canEditRequest / canDeleteRequest for reviewers.
--
-- Requires 20261203170000. Anchors are single-line only.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ojt_ot_rows(uuid,uuid,boolean)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ojt_cutoff(private.tt_ojt_attendance)') IS NULL THEN
  RAISE EXCEPTION 'Intern OT prerequisites missing (apply 20261203170000 first)' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regprocedure('public.timetracker_ojt_edit_ot(uuid,uuid,text,integer,text)') IS NOT NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ojt_delete_ot(uuid,uuid,text)') IS NOT NULL THEN
  RAISE EXCEPTION 'Intern OT edit/delete RPC already exists; inspect before replay' USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- Who may manage intern OT (same gate as intern OT decisions).
CREATE FUNCTION private.tt_ojt_ot_manager(ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.apsyntra_role_is_bootstrap(),false)
  OR COALESCE(public.is_platform_admin(auth.uid()),false)
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_ot_manager(uuid) FROM PUBLIC,anon,authenticated;

-- Re-apply the automatic clock-out of one intern session after its approved
-- OT changed. Mirrors timetracker_ojt_decide_ot: only sessions that are still
-- open or were closed automatically are adjusted; manual clock-outs stay.
CREATE FUNCTION private.tt_ojt_reconcile_ot_session(ws uuid,board uuid,p_record uuid,p_intern uuid,p_date date,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE a private.tt_ojt_attendance; revised private.tt_ojt_attendance; deadline timestamptz; method text;
BEGIN
 IF p_record IS NOT NULL THEN
  SELECT * INTO a FROM private.tt_ojt_attendance WHERE id=p_record AND workspace_id=ws AND board_id=board FOR UPDATE;
 ELSE
  -- Unlinked request: the intern's session that day that has no linked request.
  SELECT x.* INTO a FROM private.tt_ojt_attendance x
  WHERE x.workspace_id=ws AND x.board_id=board AND x.intern_id=p_intern
   AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=p_date
   AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=x.id)
  ORDER BY (x.clock_out_at IS NULL) DESC,x.clock_in_at DESC LIMIT 1 FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RETURN; END IF;
 IF NOT (a.clock_out_at IS NULL OR a.closure_method IN ('nine_credited_hours','approved_overtime')
  OR (a.closure_method IS NULL AND a.clock_out_actor IS NULL AND a.clock_out_geo->>'source'='server-auto-clockout')) THEN
  RETURN;
 END IF;
 deadline:=private.tt_ojt_cutoff(a);
 method:=CASE WHEN deadline>private.tt_duration_ot_cutoff(a.clock_in_at,private.tt_auto_clockout_threshold(a.clock_in_at),0)
  THEN 'approved_overtime' ELSE 'nine_credited_hours' END;
 IF a.clock_out_at IS NOT NULL AND EXISTS(SELECT 1 FROM private.tt_ojt_attendance b WHERE b.intern_id=a.intern_id AND b.id<>a.id
  AND b.clock_in_at<deadline AND (b.clock_out_at IS NULL OR b.clock_out_at>a.clock_in_at))
 THEN RAISE EXCEPTION 'Overtime overlaps another session' USING ERRCODE='PT409'; END IF;
 IF deadline>pg_catalog.clock_timestamp() THEN deadline:=NULL; method:=NULL; END IF;
 IF a.clock_out_at IS DISTINCT FROM deadline OR a.closure_method IS DISTINCT FROM method THEN
  UPDATE private.tt_ojt_attendance SET clock_out_at=deadline,closure_method=method,clock_out_actor=NULL,
   clock_out_geo=CASE WHEN method IS NOT NULL THEN pg_catalog.jsonb_build_object('source','server-auto-clockout','status','not_captured','reason',method) END
  WHERE id=a.id RETURNING * INTO revised;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
  VALUES(ws,board,a.intern_id,a.id,auth.uid(),'ot-reconciled',pg_catalog.to_jsonb(a),pg_catalog.to_jsonb(revised),p_reason);
 END IF;
END $f$;
REVOKE ALL ON FUNCTION private.tt_ojt_reconcile_ot_session(uuid,uuid,uuid,uuid,date,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.timetracker_ojt_edit_ot(p_board_id uuid,p_request_id uuid,p_expected_status text,p_minutes integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id); req private.tt_ojt_duration_requests;
 changed private.tt_ojt_duration_requests; v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
BEGIN
 IF NOT private.tt_ojt_ot_manager(ws) THEN
  RAISE EXCEPTION 'System Admin or HR is required to edit intern overtime' USING ERRCODE='42501'; END IF;
 IF p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 480 OR pg_catalog.length(v_reason) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Overtime needs 1 minute to 8 hours and a reason of 10 to 500 characters' USING ERRCODE='22023'; END IF;
 SELECT * INTO req FROM private.tt_ojt_duration_requests WHERE id=p_request_id AND workspace_id=ws AND board_id=p_board_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Intern overtime request unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ws::text||':tt-ojt:'||req.intern_id::text,0));
 SELECT * INTO req FROM private.tt_ojt_duration_requests WHERE id=p_request_id FOR UPDATE;
 IF NOT FOUND OR req.status IS DISTINCT FROM p_expected_status THEN
  RAISE EXCEPTION 'Overtime request changed; refresh and try again' USING ERRCODE='40001'; END IF;
 UPDATE private.tt_ojt_duration_requests SET minutes=p_minutes,reason=v_reason
 WHERE id=req.id RETURNING * INTO changed;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
 VALUES(ws,p_board_id,req.intern_id,req.record_id,auth.uid(),'ot-edited',pg_catalog.to_jsonb(req),pg_catalog.to_jsonb(changed),v_reason);
 IF changed.status='Approved' AND changed.minutes<>req.minutes THEN
  PERFORM private.tt_ojt_reconcile_ot_session(ws,p_board_id,changed.record_id,changed.intern_id,changed.ot_date,'ot-edited');
 END IF;
 RETURN pg_catalog.jsonb_build_object('id','ojt:'||changed.id::text,'status',changed.status,
  'durationMinutes',changed.minutes,'editedBy',auth.uid()::text);
END $f$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_edit_ot(uuid,uuid,text,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_edit_ot(uuid,uuid,text,integer,text) TO authenticated;

CREATE FUNCTION public.timetracker_ojt_delete_ot(p_board_id uuid,p_request_id uuid,p_expected_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $f$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id); req private.tt_ojt_duration_requests;
BEGIN
 IF NOT private.tt_ojt_ot_manager(ws) THEN
  RAISE EXCEPTION 'System Admin or HR is required to delete intern overtime' USING ERRCODE='42501'; END IF;
 SELECT * INTO req FROM private.tt_ojt_duration_requests WHERE id=p_request_id AND workspace_id=ws AND board_id=p_board_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Intern overtime request unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ws::text||':tt-ojt:'||req.intern_id::text,0));
 DELETE FROM private.tt_ojt_duration_requests WHERE id=p_request_id AND status IS NOT DISTINCT FROM p_expected_status
 RETURNING * INTO req;
 IF NOT FOUND THEN RAISE EXCEPTION 'Overtime request changed; refresh and try again' USING ERRCODE='40001'; END IF;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,reason)
 VALUES(ws,p_board_id,req.intern_id,req.record_id,auth.uid(),'ot-deleted',pg_catalog.to_jsonb(req),'Deleted by System Admin / HR');
 IF req.status='Approved' THEN
  PERFORM private.tt_ojt_reconcile_ot_session(ws,p_board_id,req.record_id,req.intern_id,req.ot_date,'ot-deleted');
 END IF;
 RETURN pg_catalog.jsonb_build_object('id','ojt:'||req.id::text,'previousStatus',req.status,
  'status','Withdrawn','deletedBy',auth.uid()::text);
END $f$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_delete_ot(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_delete_ot(uuid,uuid,text) TO authenticated;

-- Reviewers (System Admin / HR) can edit and delete intern rows.
DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.pg_get_functiondef('private.tt_ojt_ot_rows(uuid,uuid,boolean)'::regprocedure);
 old:=' ''canEditDecision'',review AND r.status<>''Submitted''';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
  OR pg_catalog.strpos(d,'canEditRequest')>0 OR pg_catalog.strpos(d,'r.filed_by<>auth.uid()')>0 THEN
  RAISE EXCEPTION 'Intern OT row flags drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,old||', ''canEditRequest'',review, ''canDeleteRequest'',review');
 EXECUTE d;
END;
$patch$;
REVOKE ALL ON FUNCTION private.tt_ojt_ot_rows(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;

COMMIT;
