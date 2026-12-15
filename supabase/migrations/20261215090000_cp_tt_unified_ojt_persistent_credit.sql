-- CP-TT-UNIFIED-OJT-POLICY-03: persistent session policy and credit.
-- Requires all three #1538 migrations. No closed historical records backfilled.
-- Deploy as a reviewed unit only after disposable acceptance and admin integration.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

ALTER TABLE private.tt_ojt_interns ADD COLUMN late_rule text NOT NULL DEFAULT 'standard'
 CHECK(late_rule IN ('standard','extended','flexible'));
-- No new write grants or public management RPC; authorized exemption UI is a separate task.
ALTER TABLE private.tt_ojt_attendance
 ADD COLUMN policy_version text,
 ADD COLUMN effective_late_rule text CHECK(effective_late_rule IN ('standard','extended','flexible')),
 ADD COLUMN policy_previous_paid_ot_minutes bigint CHECK(policy_previous_paid_ot_minutes>=0),
 ADD COLUMN policy_snapshot jsonb,
 ADD COLUMN credited_regular_ms bigint CHECK(credited_regular_ms>=0),
 ADD COLUMN credited_ot_ms bigint CHECK(credited_ot_ms>=0),
 ADD COLUMN credited_total_ms bigint GENERATED ALWAYS AS (credited_regular_ms+credited_ot_ms) STORED,
 ADD COLUMN credit_calculated_at timestamptz,
 ADD CONSTRAINT tt_ojt_policy_credit_complete CHECK (
  (policy_version IS NULL AND effective_late_rule IS NULL AND policy_previous_paid_ot_minutes IS NULL
   AND policy_snapshot IS NULL AND credited_regular_ms IS NULL AND credited_ot_ms IS NULL AND credit_calculated_at IS NULL)
  OR (policy_version IS NOT NULL AND policy_version='CP-TT-UNIFIED-OJT-POLICY-01' AND effective_late_rule IS NOT NULL
   AND policy_previous_paid_ot_minutes IS NOT NULL AND policy_snapshot IS NOT NULL
   AND jsonb_typeof(policy_snapshot)='object' AND
    ((clock_out_at IS NULL AND credited_regular_ms IS NULL AND credited_ot_ms IS NULL AND credit_calculated_at IS NULL)
     OR (clock_out_at IS NOT NULL AND credited_regular_ms IS NOT NULL AND credited_ot_ms IS NOT NULL AND credit_calculated_at IS NOT NULL)))
 );

CREATE OR REPLACE FUNCTION private.tt_ojt_policy_preview(a private.tt_ojt_attendance)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_day date; v_requested integer:=0; v_previous bigint:=0;
 v_bound_count integer; v_unbound_count integer; v_session_count integer; v_rule text;
BEGIN
 v_day:=(a.clock_in_at AT TIME ZONE 'Asia/Manila')::date;
 SELECT count(*),COALESCE(max(r.minutes),0) INTO v_bound_count,v_requested
 FROM private.tt_ojt_duration_requests r
 WHERE r.workspace_id=a.workspace_id AND r.board_id=a.board_id
  AND r.intern_id=a.intern_id AND r.record_id=a.id AND r.status='Approved';
 IF v_bound_count>1 THEN RAISE EXCEPTION 'Ambiguous bound OJT OT' USING ERRCODE='55000'; END IF;
 IF v_bound_count=0 THEN
  SELECT count(*),COALESCE(max(r.minutes),0) INTO v_unbound_count,v_requested
  FROM private.tt_ojt_duration_requests r
  WHERE r.workspace_id=a.workspace_id AND r.board_id=a.board_id AND r.intern_id=a.intern_id
   AND r.ot_date=v_day AND r.record_id IS NULL AND r.status='Approved';
  IF v_unbound_count>0 THEN
   SELECT count(*) INTO v_session_count FROM private.tt_ojt_attendance x
   WHERE x.workspace_id=a.workspace_id AND x.board_id=a.board_id AND x.intern_id=a.intern_id
    AND (x.clock_in_at AT TIME ZONE 'Asia/Manila')::date=v_day
    AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=x.id);
   -- During BEFORE INSERT the candidate row is not visible yet.
   IF NOT EXISTS(SELECT 1 FROM private.tt_ojt_attendance x WHERE x.id=a.id) THEN v_session_count:=v_session_count+1; END IF;
   IF v_unbound_count<>1 OR v_session_count<>1 OR EXISTS(
    SELECT 1 FROM private.tt_ojt_duration_requests r WHERE r.record_id=a.id)
   THEN RAISE EXCEPTION 'Ambiguous unbound OJT OT; review binding' USING ERRCODE='55000'; END IF;
  END IF;
 END IF;
 SELECT COALESCE(sum(private.tt_ot_paid_minutes(r.minutes)),0) INTO v_previous
 FROM private.tt_ojt_duration_requests r
 WHERE r.workspace_id=a.workspace_id AND r.board_id=a.board_id AND r.intern_id=a.intern_id
  AND r.ot_date=v_day-1 AND r.status='Approved';
 IF a.policy_version IS NOT NULL THEN
  v_rule:=a.effective_late_rule;
  v_previous:=COALESCE(a.policy_previous_paid_ot_minutes,v_previous);
 ELSE
  SELECT i.late_rule INTO v_rule FROM private.tt_ojt_interns i
   WHERE i.id=a.intern_id AND i.workspace_id=a.workspace_id AND i.board_id=a.board_id;
  v_rule:=COALESCE(v_rule,'standard');
 END IF;
 RETURN private.tt_calculate_shift_policy(a.clock_in_at,v_rule,v_previous,v_requested);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_policy_preview(private.tt_ojt_attendance)
 FROM PUBLIC,anon,authenticated,service_role;


-- Calculate actual eligible credit, not scheduled entitlement. Preserve the
-- real clock-out even if it exceeds the approved cutoff. No unapproved OT.
CREATE FUNCTION private.tt_ojt_finalize_credit(p jsonb,p_out timestamptz)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE s timestamptz:=(p->>'shiftCreditStart')::timestamptz;
 e timestamptz:=(p->>'regularShiftEnd')::timestamptz;
 c timestamptz:=(p->>'scheduledCutoff')::timestamptz;
 r bigint; o bigint;
BEGIN
 IF p_out IS NULL OR s IS NULL OR e IS NULL OR c IS NULL OR s>e OR e>c THEN
  RAISE EXCEPTION 'Invalid OJT credit inputs' USING ERRCODE='22023'; END IF;
 r:=CASE WHEN p_out<=s THEN 0 ELSE private.tt_attendance_credited_ms(s,LEAST(e,p_out)) END;
 o:=CASE WHEN p_out<=e THEN 0 ELSE LEAST((p->>'paidOtMinutes')::bigint*60000,
  private.tt_attendance_credited_ms(e,LEAST(c,p_out))) END;
 RETURN jsonb_build_object('creditedRegularMs',r,'creditedOtMs',o,'creditedTotalMs',r+o);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_finalize_credit(jsonb,timestamptz) FROM PUBLIC,anon,authenticated,service_role;

-- Freeze rule and previous-day grace at session adoption. Explicit clock-in
-- correction to another Manila date may re-resolve prior-day grace; same-day
-- correction preserves it. Existing closed unversioned records stay untouched.
CREATE FUNCTION private.tt_ojt_capture_policy_credit()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE p jsonb; credit jsonb;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.policy_version IS NULL AND OLD.clock_out_at IS NOT NULL THEN
   IF NEW.policy_version IS NOT NULL THEN
    RAISE EXCEPTION 'Historical OJT policy adoption requires separate audited repair' USING ERRCODE='55000'; END IF;
   RETURN NEW;
  END IF;
  IF OLD.policy_version IS NOT NULL THEN
   NEW.policy_version:=OLD.policy_version;
   NEW.effective_late_rule:=OLD.effective_late_rule;
   NEW.policy_previous_paid_ot_minutes:=OLD.policy_previous_paid_ot_minutes;
   IF (NEW.clock_in_at AT TIME ZONE 'Asia/Manila')::date IS DISTINCT FROM
      (OLD.clock_in_at AT TIME ZONE 'Asia/Manila')::date THEN
    NEW.policy_previous_paid_ot_minutes:=NULL;
   END IF;
   IF NEW.clock_in_at IS NOT DISTINCT FROM OLD.clock_in_at
    AND NEW.clock_out_at IS NOT DISTINCT FROM OLD.clock_out_at
    AND NEW.policy_snapshot IS NOT DISTINCT FROM OLD.policy_snapshot THEN
    RETURN NEW;
   END IF;
  END IF;
 END IF;
 p:=private.tt_ojt_policy_preview(NEW);
 NEW.policy_version:='CP-TT-UNIFIED-OJT-POLICY-01';
 NEW.effective_late_rule:=p->>'rule';
 NEW.policy_previous_paid_ot_minutes:=(p->>'previousPaidOtMinutes')::bigint;
 NEW.policy_snapshot:=p;
 IF NEW.clock_out_at IS NULL THEN
  NEW.credited_regular_ms:=NULL; NEW.credited_ot_ms:=NULL; NEW.credit_calculated_at:=NULL;
 ELSE
  credit:=private.tt_ojt_finalize_credit(p,NEW.clock_out_at);
  NEW.credited_regular_ms:=(credit->>'creditedRegularMs')::bigint;
  NEW.credited_ot_ms:=(credit->>'creditedOtMs')::bigint;
  NEW.credit_calculated_at:=pg_catalog.clock_timestamp();
 END IF;
 RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_capture_policy_credit() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tt_ojt_capture_policy_credit BEFORE INSERT OR UPDATE ON private.tt_ojt_attendance
 FOR EACH ROW EXECUTE FUNCTION private.tt_ojt_capture_policy_credit();

-- Date-based approved OT is bound at insertion or closure, including manual
-- closures. Existing writers hold the intern-scoped lock; the AFTER trigger
-- runs once the row is visible to the request FK.
CREATE FUNCTION private.tt_ojt_capture_ot_binding()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
BEGIN
 IF NEW.policy_version IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN
  PERFORM private.tt_ojt_bind_approved_ot(NEW,NEW.clock_in_actor);
 ELSIF NEW.clock_out_at IS NOT NULL AND OLD.clock_out_at IS DISTINCT FROM NEW.clock_out_at THEN
  PERFORM private.tt_ojt_bind_approved_ot(NEW,COALESCE(NEW.clock_out_actor,NEW.shared_user_id));
 END IF;
 RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_capture_ot_binding() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tt_ojt_capture_ot_binding AFTER INSERT OR UPDATE ON private.tt_ojt_attendance
 FOR EACH ROW EXECUTE FUNCTION private.tt_ojt_capture_ot_binding();

-- Protect pre-existing closed records before any approved OT mutation can
-- rewrite their cutoff. Explicit HR review is required for legacy entitlements.
-- For a versioned manually closed session, keep the real timestamp and refresh
-- eligible credits only, with a distinct audit record.
DO $reconcile$
DECLARE d text; anchor constant text:=' IF NOT (a.clock_out_at IS NULL OR a.closure_method IN (''nine_credited_hours'',''approved_overtime'')';
BEGIN
 d:=pg_catalog.pg_get_functiondef('private.tt_ojt_reconcile_ot_session(uuid,uuid,uuid,uuid,date,text)'::regprocedure);
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,anchor))<>2 THEN
  RAISE EXCEPTION 'OJT reconciliation baseline drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,anchor,$new$
 IF a.clock_out_at IS NOT NULL AND a.policy_version IS NULL THEN
  RAISE EXCEPTION 'Legacy closed OJT attendance requires historical OT review' USING ERRCODE='PT409';
 END IF;
 IF a.clock_out_at IS NOT NULL AND a.policy_version IS NOT NULL
  AND NOT (COALESCE(a.closure_method IN ('nine_credited_hours','approved_overtime'),false)
   OR (a.closure_method IS NULL AND a.clock_out_actor IS NULL AND COALESCE(a.clock_out_geo->>'source','')='server-auto-clockout')) THEN
  PERFORM private.tt_ojt_bind_approved_ot(a,auth.uid());
  UPDATE private.tt_ojt_attendance SET policy_snapshot=NULL WHERE id=a.id RETURNING * INTO revised;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
   VALUES(ws,board,p_intern,a.id,auth.uid(),'ot-reconciled',pg_catalog.to_jsonb(a),pg_catalog.to_jsonb(revised),p_reason);
  RETURN;
 END IF;
$new$||anchor);
 -- Different requested durations can produce the same paid cutoff (210 vs 240).
 -- Refresh the finalized snapshot even when the timestamps do not change.
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,' IF a.clock_out_at IS DISTINCT FROM deadline OR a.closure_method IS DISTINCT FROM method THEN'))<>2
 OR pg_catalog.cardinality(pg_catalog.string_to_array(d,'SET clock_out_at=deadline,closure_method=method,clock_out_actor=NULL,'))<>2
 THEN RAISE EXCEPTION 'OJT finalization refresh baseline drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,' IF a.clock_out_at IS DISTINCT FROM deadline OR a.closure_method IS DISTINCT FROM method THEN',
  ' IF a.clock_out_at IS DISTINCT FROM deadline OR a.closure_method IS DISTINCT FROM method OR (a.policy_version IS NOT NULL AND a.clock_out_at IS NOT NULL AND a.policy_snapshot IS DISTINCT FROM policy) THEN');
 d:=pg_catalog.replace(d,'SET clock_out_at=deadline,closure_method=method,clock_out_actor=NULL,',
  'SET clock_out_at=deadline,closure_method=method,clock_out_actor=NULL,policy_snapshot=NULL,');
 EXECUTE d;
END;
$reconcile$;

-- Signed completed policy is frozen. Do not derive old closed records using
-- today's late rules. Active rows still have dynamic current OT entitlement.
CREATE FUNCTION private.tt_ojt_signed_policy(a private.tt_ojt_attendance)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 SELECT CASE WHEN a.clock_out_at IS NULL THEN private.tt_ojt_active_policy(a)
  WHEN a.policy_version IS NOT NULL THEN a.policy_snapshot||jsonb_build_object(
   'policyVersion',a.policy_version,'creditedRegularMs',a.credited_regular_ms,
   'creditedOtMs',a.credited_ot_ms,'creditedTotalMs',a.credited_total_ms)
  ELSE NULL END
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_signed_policy(private.tt_ojt_attendance) FROM PUBLIC,anon,authenticated,service_role;
DO $readers$
DECLARE target regprocedure; d text;
 old constant text:='''shiftPolicy'',private.tt_ojt_active_policy((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id))';
BEGIN
 FOREACH target IN ARRAY ARRAY[
 'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure,
 'public.timetracker_ojt_admin_attendance(uuid)'::regprocedure,
 'public.timetracker_ojt_snapshot(uuid,uuid)'::regprocedure
 ] LOOP
  d:=pg_catalog.pg_get_functiondef(target);
  IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
   RAISE EXCEPTION 'Signed OJT credit contract drift: %',target USING ERRCODE='55000'; END IF;
  EXECUTE pg_catalog.replace(d,old,'''shiftPolicy'',private.tt_ojt_signed_policy((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id))');
 END LOOP;
END;
$readers$;

-- No implicit historical correction. Explicitly adopt only active sessions,
-- under the ordinary intern lock, preserving all their timestamps and audit.
DO $adopt$
DECLARE candidate record; a private.tt_ojt_attendance; updated private.tt_ojt_attendance;
BEGIN
 FOR candidate IN SELECT id,workspace_id,intern_id FROM private.tt_ojt_attendance
  WHERE clock_out_at IS NULL AND policy_version IS NULL ORDER BY workspace_id,intern_id,id LOOP
  IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended(candidate.workspace_id::text||':tt-ojt:'||candidate.intern_id::text,0)) THEN
   RAISE EXCEPTION 'Active OJT session busy; retry migration' USING ERRCODE='55P03'; END IF;
  SELECT * INTO a FROM private.tt_ojt_attendance WHERE id=candidate.id AND clock_out_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN CONTINUE; END IF;
  UPDATE private.tt_ojt_attendance SET policy_snapshot=NULL WHERE id=a.id RETURNING * INTO updated;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
   VALUES(a.workspace_id,a.board_id,a.intern_id,a.id,a.shared_user_id,'ot-reconciled',
   pg_catalog.to_jsonb(a),pg_catalog.to_jsonb(updated),'Adopt unified policy for active session; timestamps unchanged');
 END LOOP;
END;
$adopt$;

-- Independent actual credit assertions, including partial OT and early closure.
DO $test$
DECLARE p jsonb; c jsonb;
BEGIN
 p:=private.tt_calculate_shift_policy('2026-12-11 07:46:33+08','standard',0,300);
 c:=private.tt_ojt_finalize_credit(p,'2026-12-11 20:00+08');
 IF (c->>'creditedRegularMs')::bigint<>32400000 OR (c->>'creditedOtMs')::bigint<>7200000
  OR (c->>'creditedTotalMs')::bigint<>39600000 THEN RAISE EXCEPTION 'Partial OT credit mismatch'; END IF;
 c:=private.tt_ojt_finalize_credit(p,'2026-12-11 23:00+08');
 IF (c->>'creditedTotalMs')::bigint<>48600000 THEN RAISE EXCEPTION 'OT entitlement cap mismatch'; END IF;
 c:=private.tt_ojt_finalize_credit(p,'2026-12-11 07:55+08');
 IF (c->>'creditedTotalMs')::bigint<>0 THEN RAISE EXCEPTION 'Pre-shift closure mismatch'; END IF;
END;
$test$;
NOTIFY pgrst,'reload schema';
COMMIT;
