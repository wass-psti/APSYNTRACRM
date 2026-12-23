-- CP-TT-UNIFIED-OJT-POLICY-04: administrative attendance parity.
-- Requires the four unified OJT migrations. No production attendance backfill.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

-- Preview a new manual record using the actual intern identity. Its ID is
-- supplied by the existing signed, idempotent admin RPC. The capture triggers
-- will persist the same policy and bind any eligible unlinked approved OT.
CREATE FUNCTION private.tt_ojt_manual_default_cutoff(
 p_ws uuid,p_board uuid,p_intern uuid,p_record uuid,p_in timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE candidate private.tt_ojt_attendance;
BEGIN
 candidate.id:=p_record;
 candidate.workspace_id:=p_ws;
 candidate.board_id:=p_board;
 candidate.intern_id:=p_intern;
 candidate.clock_in_at:=p_in;
 RETURN (private.tt_ojt_policy_preview(candidate)->>'scheduledCutoff')::timestamptz;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_manual_default_cutoff(uuid,uuid,uuid,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

-- Do not replace authorization, revision checks or the existing audit writer.
-- Legacy automatic closures require an explicit corrected clock-out: their
-- policy version is not known. Versioned records use their frozen rule/grace.
-- A corrected date with an OT link is a separate reviewed reassociation, not
-- an implicit change to the approved request's work date.
CREATE FUNCTION private.tt_ojt_admin_corrected_cutoff(
 a private.tt_ojt_attendance,p_in timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE candidate private.tt_ojt_attendance:=a;
BEGIN
 IF a.policy_version IS NULL THEN
  RAISE EXCEPTION 'Legacy automatic attendance: specify the verified corrected clock-out'
   USING ERRCODE='PT409';
 END IF;
 candidate.clock_in_at:=p_in;
 IF (p_in AT TIME ZONE 'Asia/Manila')::date IS DISTINCT FROM
    (a.clock_in_at AT TIME ZONE 'Asia/Manila')::date THEN
  candidate.policy_previous_paid_ot_minutes:=NULL;
 END IF;
 RETURN private.tt_ojt_cutoff(candidate);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_admin_corrected_cutoff(private.tt_ojt_attendance,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

DO $admin$
DECLARE d text;
 old constant text:='v_clock_out:=private.tt_duration_ot_cutoff(v_clock_in,private.tt_auto_clockout_threshold(v_clock_in),';
 stop_at integer; start_at integer;
 anchor constant text:='IF v_clock_in IS NULL OR';
 update_anchor constant text:='UPDATE private.tt_ojt_attendance SET';
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ojt_admin_mutate(uuid,uuid,text,jsonb,text,bigint)'::regprocedure);
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,anchor))<>2
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,update_anchor))<>2
 THEN RAISE EXCEPTION 'OJT administrative baseline drift' USING ERRCODE='55000'; END IF;
 start_at:=pg_catalog.strpos(d,old);
 stop_at:=pg_catalog.strpos(pg_catalog.substring(d,start_at),';');
 IF stop_at=0 THEN RAISE EXCEPTION 'OJT correction statement missing'; END IF;
 d:=pg_catalog.left(d,start_at-1)||'v_clock_out:=private.tt_ojt_admin_corrected_cutoff(v_existing,v_clock_in);'
   ||pg_catalog.substring(d,start_at+stop_at);
 -- Block movement across Manila work dates while any request is linked or
 -- approved/unbound on either date. Prevent silent entitlement reassignment.
 -- Existing admin lock covers the attendance and OT operations.
 d:=pg_catalog.replace(d,anchor,$guard$
 IF v_clock_in IS DISTINCT FROM v_existing.clock_in_at AND
   (v_clock_in AT TIME ZONE 'Asia/Manila')::date IS DISTINCT FROM
   (v_existing.clock_in_at AT TIME ZONE 'Asia/Manila')::date AND EXISTS(
    SELECT 1 FROM private.tt_ojt_duration_requests q
    WHERE q.workspace_id=v_ws AND q.board_id=p_board_id AND q.intern_id=v_intern
     AND (q.record_id=p_record_id OR
      (q.record_id IS NULL AND q.status='Approved' AND q.ot_date IN (
       (v_existing.clock_in_at AT TIME ZONE 'Asia/Manila')::date,
       (v_clock_in AT TIME ZONE 'Asia/Manila')::date))))
 THEN RAISE EXCEPTION 'Review OJT overtime work-date binding before correcting the date' USING ERRCODE='PT409'; END IF;
 $guard$||anchor);
 -- Explicit clock-outs and manual historical records keep their timestamps.
 -- Overlap is checked for time edits, not note-only edits of legacy data.
 d:=pg_catalog.replace(d,update_anchor,$overlap$
 IF (v_clock_in IS DISTINCT FROM v_existing.clock_in_at OR v_clock_out IS DISTINCT FROM v_existing.clock_out_at)
 AND EXISTS(SELECT 1 FROM private.tt_ojt_attendance b
  WHERE b.workspace_id=v_ws AND b.board_id=p_board_id AND b.intern_id=v_intern AND b.id<>p_record_id
    AND b.clock_in_at<COALESCE(v_clock_out,'infinity'::timestamptz)
    AND COALESCE(b.clock_out_at,'infinity'::timestamptz)>v_clock_in)
 THEN RAISE EXCEPTION 'Corrected OJT attendance overlaps another session' USING ERRCODE='PT409'; END IF;
 $overlap$||update_anchor);
 EXECUTE d;
END;
$admin$;

DO $manual$
DECLARE d text;
 old constant text:='finish:=coalesce(finish,private.tt_auto_clockout_threshold(p_clock_in));';
 audit_anchor constant text:='VALUES(ws,p_board_id,auth.uid(),person.id,a.id,''admin-create'',to_jsonb(a),trim(p_reason));';
 replay_anchor constant text:='AND e.reason=trim(p_reason) AND (e.after_row->>''clock_in_at'')::timestamptz=p_clock_in';
BEGIN
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ojt_manual_attendance(uuid,uuid,uuid,timestamptz,timestamptz,text,text,text)'::regprocedure);
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
 OR pg_catalog.cardinality(pg_catalog.string_to_array(d,audit_anchor))<>2
 OR pg_catalog.cardinality(pg_catalog.string_to_array(d,replay_anchor))<>2
 THEN RAISE EXCEPTION 'OJT manual creation baseline drift' USING ERRCODE='55000'; END IF;
 -- Retrying a previously committed default must use its original audited
 -- clock-out, not today's rule or OT entitlement. Existing receipt validation
 -- below still checks scope, actor, reason, clock-in, location and note.
 d:=pg_catalog.replace(d,old,$default$
 IF finish IS NULL THEN
  SELECT (e.after_row->>'clock_out_at')::timestamptz INTO finish
  FROM private.tt_ojt_audit e
  WHERE e.record_id=p_record_id AND e.workspace_id=ws AND e.board_id=p_board_id
   AND e.intern_id=p_intern_id AND e.actor_id=auth.uid() AND e.action='admin-create'
   AND (NOT (e.after_row ? 'requestedClockOut') OR e.after_row->'requestedClockOut'='null'::jsonb)
  ORDER BY e.id LIMIT 1;
  IF finish IS NULL THEN
   finish:=private.tt_ojt_manual_default_cutoff(ws,p_board_id,p_intern_id,p_record_id,p_clock_in);
  END IF;
 END IF;
 $default$);
 d:=pg_catalog.replace(d,replay_anchor,replay_anchor||
  ' AND (NOT (e.after_row ? ''requestedClockOut'') OR (e.after_row->>''requestedClockOut'')::timestamptz IS NOT DISTINCT FROM p_clock_out)');
 d:=pg_catalog.replace(d,audit_anchor,
  'VALUES(ws,p_board_id,auth.uid(),person.id,a.id,''admin-create'',to_jsonb(a)||jsonb_build_object(''requestedClockOut'',p_clock_out),trim(p_reason));');
 EXECUTE d;
END;
$manual$;
NOTIFY pgrst,'reload schema';
COMMIT;
