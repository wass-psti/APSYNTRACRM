-- CP-TT-OT-UI-02: deleted overtime requests are permanently deleted.
--
-- * timetracker_ot_delete_request (System Admin / HR) and timetracker_ot_withdraw (the
--   creator removing a pending request) now DELETE the request row instead of keeping it
--   as 'Withdrawn'. Attendance is still reverted first (approved OT is removed from the log).
-- * The OT audit trail is kept: the audit row records who deleted it, when, the employee,
--   date, requested and paid minutes and the reason. The audit table no longer has a
--   foreign key to the request, so its history survives the deletion.
-- * Requests already soft-deleted ('Withdrawn') are purged; their audit rows already exist.
-- Requires CP-TT-SHIFT-OT-PAY-01 (private.tt_ot_paid_minutes).
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='120s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_delete_request(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_withdraw(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_paid_minutes(integer)') IS NULL
 THEN RAISE EXCEPTION 'OT delete baseline (and CP-TT-SHIFT-OT-PAY-01) required' USING ERRCODE='55000'; END IF;
END;
$preflight$;

-- The audit keeps its own copy of the request id; it must outlive the request.
ALTER TABLE public.timetracker_ot_audit DROP CONSTRAINT IF EXISTS timetracker_ot_audit_request_id_fkey;

DO $patch$
DECLARE d text; old text; target text;
BEGIN
 target:='public.timetracker_ot_delete_request(uuid,uuid,text)';
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(target::regprocedure),E'\r\n',E'\n');
 old:=E' UPDATE public.timetracker_ot_requests SET status=''Withdrawn'',decided_by=v_actor,decided_at=v_now,\n'
  ||E'  attendance_record_id=NULL,attendance_clock_in_at=NULL\n WHERE id=p_request_id;\n';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT delete baseline differs: %',target USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E' DELETE FROM public.timetracker_ot_requests WHERE id=p_request_id AND workspace_id=v_ws;\n');
 old:=E'''durationMinutes'',v_req.duration_minutes,''reason'',v_req.reason,';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT delete audit baseline differs: %',target USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E'''durationMinutes'',v_req.duration_minutes,''paidMinutes'',private.tt_ot_paid_minutes(v_req.duration_minutes),\n'
  ||E'  ''ownerId'',v_owner::text,''ownerName'',(SELECT p.display_name FROM public.profiles p WHERE p.id=v_owner),\n'
  ||E'  ''submittedBy'',v_req.submitted_by,''submittedAt'',v_req.submitted_at,''permanent'',true,''reason'',v_req.reason,');
 old:=E'RETURN pg_catalog.jsonb_build_object(''id'',p_request_id::text,''workspaceId'',v_ws::text,''status'',''Withdrawn'',';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'OT delete receipt baseline differs: %',target USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,E'RETURN pg_catalog.jsonb_build_object(''id'',p_request_id::text,''workspaceId'',v_ws::text,''status'',''Deleted'',');

 target:='public.timetracker_ot_withdraw(uuid,uuid)';
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(target::regprocedure),E'\r\n',E'\n');
 old:=E' UPDATE public.timetracker_ot_requests SET status=''Withdrawn'',\n  decided_by=v_actor,decided_at=clock_timestamp()\n WHERE';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,E' RETURNING submission_source INTO v_source;'))<>2 THEN
  RAISE EXCEPTION 'OT withdraw baseline differs: %',target USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E' DELETE FROM public.timetracker_ot_requests\n WHERE');
 d:=pg_catalog.replace(d,E'jsonb_build_object(''submissionSource'',v_source)',
  E'jsonb_build_object(''submissionSource'',v_source,''permanent'',true)');
 EXECUTE pg_catalog.replace(d,E'''status'',''Withdrawn'',''withdrawnBy''',E'''status'',''Deleted'',''withdrawnBy''');
END;
$patch$;

-- Intern OT rows carry their filing time, shown as "Filed …" under the name.
DO $filed$
DECLARE d text; old text:='''submittedBy'',r.filed_by,';
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('private.tt_ojt_ot_rows(uuid,uuid,boolean)'::regprocedure),E'\r\n',E'\n');
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Intern OT row drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'''submittedBy'',r.filed_by,''submittedAt'',r.filed_at,');
END;
$filed$;

-- Purge requests that were soft-deleted before this change (audit rows already record them).
DO $purge$
DECLARE v_count integer;
BEGIN
 PERFORM pg_catalog.set_config('apsyntra.realtime_suppress','on',true);
 DELETE FROM public.timetracker_ot_requests WHERE status='Withdrawn';
 GET DIAGNOSTICS v_count=ROW_COUNT;
 PERFORM pg_catalog.set_config('apsyntra.realtime_suppress','off',true);
 RAISE NOTICE 'Purged % previously deleted overtime request(s)',v_count;
END;
$purge$;

DO $postflight$
BEGIN
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_ot_delete_request(uuid,uuid,text)'::regprocedure),'DELETE FROM public.timetracker_ot_requests')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_ot_withdraw(uuid,uuid)'::regprocedure),'DELETE FROM public.timetracker_ot_requests')=0
  OR EXISTS(SELECT 1 FROM public.timetracker_ot_requests WHERE status='Withdrawn')
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('private.tt_ojt_ot_rows(uuid,uuid,boolean)'::regprocedure),'''submittedAt'',r.filed_at')=0
 THEN RAISE EXCEPTION 'CP-TT-OT-UI-02 permanent delete incomplete' USING ERRCODE='55000'; END IF;
END;
$postflight$;

COMMIT;
