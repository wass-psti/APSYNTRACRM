-- CP-TT-UNIFIED-OJT-POLICY-01: OJT scheduler and OT lifecycle integration (draft).
-- No historical bulk correction. Do not deploy before signed reads/UI and regression gates.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

-- Bind a date-based approved request to exactly one eligible attendance record.
-- Callers hold the same intern-scoped advisory lock as the clock and OT RPCs.
-- Audit the binding, independently of the attendance closure audit.
CREATE FUNCTION private.tt_ojt_bind_approved_ot(a private.tt_ojt_attendance,p_actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE r private.tt_ojt_duration_requests; changed private.tt_ojt_duration_requests;
 v_day date; v_count integer;
BEGIN
 v_day:=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date;
 IF EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests q WHERE q.record_id=a.id) THEN RETURN; END IF;
 SELECT count(*) INTO v_count FROM private.tt_ojt_duration_requests q
 WHERE q.workspace_id=a.workspace_id AND q.board_id=a.board_id AND q.intern_id=a.intern_id
 AND q.ot_date=v_day AND q.status='Approved' AND q.record_id IS NULL;
 IF v_count=0 THEN RETURN; END IF;
 IF v_count<>1 OR (SELECT count(*) FROM private.tt_ojt_attendance x
 WHERE x.workspace_id=a.workspace_id AND x.board_id=a.board_id AND x.intern_id=a.intern_id
 AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=v_day
 AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests q WHERE q.record_id=x.id))<>1
 THEN RAISE EXCEPTION 'Ambiguous date-based OJT overtime' USING ERRCODE='PT409'; END IF;
 SELECT * INTO STRICT r FROM private.tt_ojt_duration_requests q
 WHERE q.workspace_id=a.workspace_id AND q.board_id=a.board_id AND q.intern_id=a.intern_id
 AND q.ot_date=v_day AND q.status='Approved' AND q.record_id IS NULL FOR UPDATE;
 UPDATE private.tt_ojt_duration_requests SET record_id=a.id
 WHERE id=r.id AND record_id IS NULL RETURNING * INTO STRICT changed;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
 VALUES(a.workspace_id,a.board_id,a.intern_id,a.id,p_actor,'ot-reconciled',
 pg_catalog.to_jsonb(r),pg_catalog.to_jsonb(changed),'Approved OT bound to unique intern/date session');
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_bind_approved_ot(private.tt_ojt_attendance,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.tt_ojt_cutoff(a private.tt_ojt_attendance)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path=''
AS $f$
 SELECT (private.tt_ojt_policy_preview(a)->>'scheduledCutoff')::timestamptz
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_cutoff(private.tt_ojt_attendance) FROM PUBLIC,anon,authenticated,service_role;

-- No elapsed-nine-hour prefilter. Isolate errors per intern so ambiguous
-- requests or data defects cannot stop the remaining automatic closures.
-- Only lock open sessions, in the same order and scope as existing writes.
CREATE OR REPLACE FUNCTION private.tt_process_ojt_auto_clockouts()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE candidate record; prior private.tt_ojt_attendance; updated private.tt_ojt_attendance;
 deadline timestamptz; method text; policy jsonb;
 processed integer:=0; errors integer:=0;
BEGIN
 FOR candidate IN SELECT a.id,a.workspace_id,a.intern_id FROM private.tt_ojt_attendance a
 WHERE a.clock_out_at IS NULL AND a.clock_in_at<=pg_catalog.clock_timestamp()
 ORDER BY a.workspace_id,a.intern_id,a.clock_in_at,a.id LOOP
  EXIT WHEN processed>=250;
  BEGIN
   IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended(
    candidate.workspace_id::text||':tt-ojt:'||candidate.intern_id::text,0)) THEN CONTINUE; END IF;
   SELECT * INTO prior FROM private.tt_ojt_attendance WHERE id=candidate.id
    AND workspace_id=candidate.workspace_id AND intern_id=candidate.intern_id FOR UPDATE;
   IF NOT FOUND OR prior.clock_out_at IS NOT NULL THEN CONTINUE; END IF;
   policy:=private.tt_ojt_policy_preview(prior);
   deadline:=(policy->>'scheduledCutoff')::timestamptz;
   IF deadline>pg_catalog.clock_timestamp() THEN CONTINUE; END IF;
   PERFORM private.tt_ojt_bind_approved_ot(prior,prior.shared_user_id);
   policy:=private.tt_ojt_policy_preview(prior);
   deadline:=(policy->>'scheduledCutoff')::timestamptz;
   IF deadline>pg_catalog.clock_timestamp() THEN CONTINUE; END IF;
   IF EXISTS(SELECT 1 FROM private.tt_ojt_attendance b
    WHERE b.workspace_id=prior.workspace_id AND b.board_id=prior.board_id
     AND b.intern_id=prior.intern_id AND b.id<>prior.id
     AND b.clock_in_at<deadline AND COALESCE(b.clock_out_at,'infinity'::timestamptz)>prior.clock_in_at)
   THEN RAISE EXCEPTION 'OJT automatic closure overlaps another session' USING ERRCODE='PT409'; END IF;
   method:=CASE WHEN (policy->>'paidOtMinutes')::integer>0 THEN 'approved_overtime' ELSE 'nine_credited_hours' END;
   UPDATE private.tt_ojt_attendance SET clock_out_at=deadline,closure_method=method,
    clock_out_actor=NULL,clock_out_geo=pg_catalog.jsonb_build_object('status','not_captured','source','server-auto-clockout','reason',method)
    WHERE id=prior.id AND clock_out_at IS NULL RETURNING * INTO updated;
   IF FOUND THEN
    INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,record_id,action,before_row,after_row,reason)
    VALUES(prior.workspace_id,prior.board_id,prior.shared_user_id,prior.intern_id,prior.id,
     'server-auto-clock-out',pg_catalog.to_jsonb(prior),pg_catalog.to_jsonb(updated),method);
    processed:=processed+1;
   END IF;
  EXCEPTION WHEN OTHERS THEN
   errors:=errors+1;
   RAISE WARNING 'OJT auto-clockout failed for record % (SQLSTATE %)',candidate.id,SQLSTATE;
  END;
 END LOOP;
 RETURN pg_catalog.jsonb_build_object('processed',processed,'errors',errors);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_process_ojt_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;

-- All explicit OT changes use this reconciliation path. Preserve manual closures.
-- Unbound request edits/deletions must not pick an arbitrary attendance session.
CREATE OR REPLACE FUNCTION private.tt_ojt_reconcile_ot_session(ws uuid,board uuid,p_record uuid,p_intern uuid,p_date date,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE a private.tt_ojt_attendance; revised private.tt_ojt_attendance;
 deadline timestamptz; method text; policy jsonb; v_count integer;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(ws::text||':tt-ojt:'||p_intern::text,0));
 IF p_record IS NOT NULL THEN
  SELECT * INTO a FROM private.tt_ojt_attendance WHERE id=p_record AND workspace_id=ws
   AND board_id=board AND intern_id=p_intern FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bound OJT session unavailable' USING ERRCODE='PT409'; END IF;
 ELSE
  SELECT count(*) INTO v_count FROM private.tt_ojt_attendance x
   WHERE x.workspace_id=ws AND x.board_id=board AND x.intern_id=p_intern
    AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=p_date
    AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests q WHERE q.record_id=x.id);
  IF v_count=0 THEN RETURN; END IF;
  IF v_count<>1 THEN RAISE EXCEPTION 'Ambiguous OJT session for OT reconciliation' USING ERRCODE='PT409'; END IF;
  SELECT x.* INTO STRICT a FROM private.tt_ojt_attendance x
   WHERE x.workspace_id=ws AND x.board_id=board AND x.intern_id=p_intern
    AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=p_date
    AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests q WHERE q.record_id=x.id)
   FOR UPDATE;
 END IF;
 IF NOT (a.clock_out_at IS NULL OR a.closure_method IN ('nine_credited_hours','approved_overtime')
  OR (a.closure_method IS NULL AND a.clock_out_actor IS NULL AND a.clock_out_geo->>'source'='server-auto-clockout')) THEN RETURN; END IF;
 PERFORM private.tt_ojt_bind_approved_ot(a,auth.uid());
 policy:=private.tt_ojt_policy_preview(a);
 deadline:=(policy->>'scheduledCutoff')::timestamptz;
 method:=CASE WHEN (policy->>'paidOtMinutes')::integer>0 THEN 'approved_overtime' ELSE 'nine_credited_hours' END;
 IF EXISTS(SELECT 1 FROM private.tt_ojt_attendance b
  WHERE b.workspace_id=ws AND b.board_id=board AND b.intern_id=p_intern AND b.id<>a.id
   AND b.clock_in_at<deadline AND COALESCE(b.clock_out_at,'infinity'::timestamptz)>a.clock_in_at)
 THEN RAISE EXCEPTION 'Overtime overlaps another session' USING ERRCODE='PT409'; END IF;
 IF deadline>pg_catalog.clock_timestamp() THEN deadline:=NULL; method:=NULL; END IF;
 IF a.clock_out_at IS DISTINCT FROM deadline OR a.closure_method IS DISTINCT FROM method THEN
  UPDATE private.tt_ojt_attendance SET clock_out_at=deadline,closure_method=method,clock_out_actor=NULL,
   clock_out_geo=CASE WHEN method IS NOT NULL THEN pg_catalog.jsonb_build_object('source','server-auto-clockout','status','not_captured','reason',method) END
   WHERE id=a.id RETURNING * INTO revised;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
   VALUES(ws,board,p_intern,a.id,auth.uid(),'ot-reconciled',pg_catalog.to_jsonb(a),pg_catalog.to_jsonb(revised),p_reason);
 END IF;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_reconcile_ot_session(uuid,uuid,uuid,uuid,date,text) FROM PUBLIC,anon,authenticated,service_role;

-- Preserve the existing signed authorization/optimistic status checks and audit.
-- Redirect the final attendance adjustment to the same function used by edit/delete.
DO $patch$
DECLARE d text; marker constant text:=' IF a.id IS NULL THEN RETURN; END IF;';
 v_pos integer; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
 'public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text)'::regprocedure),E'\r\n',E'\n');
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,marker))<>2
 OR pg_catalog.strpos(d,'deadline:=private.tt_ojt_cutoff(a);')=0
 OR pg_catalog.strpos(d,'''ot-decision''')=0
 THEN RAISE EXCEPTION 'OJT decision baseline drift' USING ERRCODE='55000'; END IF;
 -- Refuse ambiguous unlinked selections before existing request mutation.
 old:=' IF req.record_id IS NULL THEN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN RAISE EXCEPTION 'OJT binding baseline drift'; END IF;
 d:=pg_catalog.replace(d,old,old||E'\n  IF (SELECT count(*) FROM private.tt_ojt_attendance x WHERE x.workspace_id=ws AND x.board_id=p_board_id AND x.intern_id=req.intern_id\n   AND (x.clock_in_at AT TIME ZONE ''Asia/Manila'')::date=req.ot_date\n   AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=x.id))>1\n  THEN RAISE EXCEPTION ''Ambiguous OJT OT session'' USING ERRCODE=''PT409''; END IF;');
 v_pos:=pg_catalog.strpos(d,marker);
 d:=pg_catalog.left(d,v_pos-1)||E' IF a.id IS NULL THEN RETURN; END IF;\n PERFORM private.tt_ojt_reconcile_ot_session(ws,p_board_id,a.id,req.intern_id,req.ot_date,p_decision);\nEND\n$function$';
 EXECUTE d;
END;
$patch$;

COMMIT;
