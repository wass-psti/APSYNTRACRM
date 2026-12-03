-- CP-TT-OT-NO-CUTOFF-02: administrative OT filed by a System Admin for an
-- employee follows the same no-cutoff rule as employee filing.
--
--  * Administrative duration OT may be filed for today and up to 7 days ahead
--    (previously past dates only), as well as any past date.
--  * Approved administrative OT on a date with an ACTIVE log now extends the
--    automatic clock-out to nine hours + approved OT, exactly like employee OT.
--    Completed logs already received the hours (CP-TT-OT-NO-CUTOFF-01); a log
--    closed by the nine-hour auto clock-out with a future extended end is
--    reopened and closed by the scheduler.
--  * Rejecting an approved administrative request caps an active log at the
--    nine-hour mark again (completed logs are deducted, as before).
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamp with time zone,timestamp with time zone,jsonb)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_process_auto_clockouts()') IS NULL THEN
  RAISE EXCEPTION 'Administrative OT no-cutoff prerequisites missing (apply 20261203130000 first)' USING ERRCODE='55000';
 END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy; retry migration after worker exits' USING ERRCODE='55P03';
 END IF;
END;
$preflight$;

DO $patch$
DECLARE d text; old text;
BEGIN
 -- Filing window: any past date, today, or the next 7 days.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)'::regprocedure);
 old:=' IF p_date IS NULL OR p_date>=v_today';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Administrative OT date gate drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,' IF p_date IS NULL OR p_date>v_today+7');
 d:=pg_catalog.replace(d,'Manual duration OT requires a past date,','Manual duration OT requires a date no later than 7 days ahead,');
 EXECUTE d;

 -- Approval may reopen a nine-hour auto clock-out, now that the worker honours
 -- administrative OT for active logs.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_decide_manual_duration(uuid,uuid,text)'::regprocedure);
 old:='v_req.ot_date,v_req.duration_minutes,NULL,''grant'',false);';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Administrative OT decision source drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'v_req.ot_date,v_req.duration_minutes,NULL,''grant'',true);');

 -- Worker candidates: approved administrative OT also schedules the extended
 -- cutoff before the nine-hour threshold.
 d:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
 old:='AND r.ot_policy=''duration-v1'' AND r.status=''Approved''';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Worker OT candidate policy drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'AND r.ot_policy IN (''duration-v1'',''manual-duration-v1'') AND r.status=''Approved''');
END;
$patch$;
REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;

-- Approved OT minutes for the employee's open log: an employee request first
-- (bound to this log or unbound), otherwise an administrative request for the
-- same Philippine date that has not already been added to another log.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_worker_minutes(p_workspace uuid,p_owner uuid,
 p_record_id uuid,p_clock_in timestamptz,p_threshold timestamptz,p_state jsonb)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_req public.timetracker_ot_requests%ROWTYPE;
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
BEGIN
 IF private.tt_role_in_workspace(p_owner,p_workspace) IS NOT DISTINCT FROM 'OJT' THEN RETURN 0; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_day) r
  WHERE r->>'id'=p_record_id::text AND (r#>>'{clockIn,timestamp}')::timestamptz=p_clock_in
  AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN RETURN 0; END IF;
 SELECT * INTO v_req FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_workspace AND r.owner_id=p_owner AND r.ot_date=v_day
  AND r.ot_policy='duration-v1' AND r.status='Approved' AND r.submitted_at<=r.decided_at
  AND (r.attendance_record_id IS NULL OR r.attendance_record_id=p_record_id)
 ORDER BY r.attendance_record_id NULLS LAST,r.decided_at
 LIMIT 1
 FOR UPDATE NOWAIT;
 IF FOUND THEN
  IF v_req.attendance_record_id IS NOT NULL THEN
   IF v_req.attendance_clock_in_at<>p_clock_in THEN
    UPDATE public.timetracker_ot_requests SET attendance_clock_in_at=p_clock_in WHERE id=v_req.id
     AND (p_clock_in AT TIME ZONE 'Asia/Manila')::date=ot_date;
    IF NOT FOUND THEN RETURN 0; END IF;
   END IF;
  ELSE
   UPDATE public.timetracker_ot_requests SET attendance_record_id=p_record_id,
    attendance_clock_in_at=p_clock_in WHERE id=v_req.id;
  END IF;
  RETURN v_req.duration_minutes;
 END IF;
 -- Administrative OT cannot store a record binding (policy shape), so skip a
 -- request whose hours were already added to a different log.
 SELECT * INTO v_req FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_workspace AND r.owner_id=p_owner AND r.ot_date=v_day
  AND r.ot_policy='manual-duration-v1' AND r.status='Approved' AND r.submitted_at<=r.decided_at
  AND NOT EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(
    CASE WHEN pg_catalog.jsonb_typeof(p_state->'records')='array' THEN p_state->'records' ELSE '[]'::jsonb END) x
   WHERE x->>'ownerId'='cloud:'||p_owner::text AND x->>'id'<>p_record_id::text
    AND pg_catalog.jsonb_typeof(x->'overtimeAdjustments')='object'
    AND (x->'overtimeAdjustments') ? r.id::text)
 ORDER BY r.decided_at
 LIMIT 1
 FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RETURN 0; END IF;
 RETURN v_req.duration_minutes;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

COMMENT ON FUNCTION public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text) IS
 'System Admin / platform Admin duration OT for an employee: any past date, today, or up to 7 days ahead. Approval adds the hours to the employee/date log (active logs: auto clock-out at nine hours + OT).';

NOTIFY pgrst,'reload schema';
COMMIT;
