-- CP-TT-OT-OVERNIGHT-01D.4 — cumulative binding and cutoff candidate.
-- Apply only in disposable validation after the exact-placement candidate.
-- Not a production migration; completed attendance and lifecycle certification
-- must be completed before this candidate can be activated.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_ot_place_request(uuid,uuid,text,integer,time)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_attendance_instant_for_credit(timestamptz,bigint)') IS NULL
  OR pg_catalog.to_regclass('public.tt_ot_duration_record') IS NULL THEN
  RAISE EXCEPTION 'Exact-placement and attendance baseline required' USING ERRCODE='55000'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy' USING ERRCODE='55P03'; END IF;
END;
$preflight$;

-- Multiple request IDs can refer to the same canonical attendance record.
-- Keep the lookup index; retain the signed owner lock and exact date constraint.
DROP INDEX public.tt_ot_duration_record;
CREATE INDEX tt_ot_duration_record ON public.timetracker_ot_requests(workspace_id,attendance_record_id)
 WHERE attendance_record_id IS NOT NULL;

-- Administrative duration requests acquire the same binding shape as employee
-- duration requests, but retain their original submission/approval authority.
DO $shape$
DECLARE d text; old text; replacement text;
BEGIN
 SELECT pg_catalog.pg_get_constraintdef(oid) INTO d FROM pg_catalog.pg_constraint
 WHERE conrelid='public.timetracker_ot_requests'::regclass AND conname='tt_ot_policy_shape';
 old:='(submitted_by IS NOT NULL) AND (attendance_record_id IS NULL) AND (attendance_clock_in_at IS NULL)';
 replacement:='(submitted_by IS NOT NULL) AND (((attendance_record_id IS NULL) AND (attendance_clock_in_at IS NULL)) OR ((attendance_record_id IS NOT NULL) AND (attendance_clock_in_at IS NOT NULL) AND (status = ''Approved''::text) AND (((attendance_clock_in_at AT TIME ZONE ''Asia/Manila''::text))::date = ot_date)))';
 IF d IS NULL OR pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Manual attendance binding constraint drift' USING ERRCODE='55000'; END IF;
 EXECUTE 'ALTER TABLE public.timetracker_ot_requests DROP CONSTRAINT tt_ot_policy_shape, ADD CONSTRAINT tt_ot_policy_shape '||pg_catalog.replace(d,old,replacement);
END;
$shape$;

-- The individual 1–480 minute validation remains in the filing RPC/table.
-- Aggregate cutoff calculation uses the existing credited-time solver and its
-- established 48-hour supported attendance window, not a new daily OT cap.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_cutoff(
 p_clock_in timestamptz,p_threshold timestamptz,p_minutes integer
) RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $f$
BEGIN
 IF p_clock_in IS NULL OR NOT pg_catalog.isfinite(p_clock_in)
  OR p_threshold IS NULL OR NOT pg_catalog.isfinite(p_threshold)
  OR p_minutes IS NULL OR p_minutes<0 THEN
  RAISE EXCEPTION 'Invalid cumulative duration cutoff inputs' USING ERRCODE='22023'; END IF;
 IF p_minutes=0 THEN RETURN p_threshold; END IF;
 RETURN private.tt_attendance_instant_for_credit(p_clock_in,(540::bigint+p_minutes)*60000);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_cutoff(timestamptz,timestamptz,integer)
 FROM PUBLIC,anon,authenticated,service_role;

-- Active log selection remains authoritative. Sum each applicable approved
-- request once, independent of filing source, and never steal a request bound
-- to (or already credited on) another log. Preserve original PHT work date,
-- including an interval that ends on the following calendar date.
CREATE OR REPLACE FUNCTION private.tt_duration_ot_worker_minutes(
 p_workspace uuid,p_owner uuid,p_record_id uuid,p_clock_in timestamptz,p_threshold timestamptz,p_state jsonb
) RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE v_req public.timetracker_ot_requests%ROWTYPE;
 v_day date:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
 v_total integer:=0; v_count integer:=0; v_unplaced boolean:=false;
 v_previous_end timestamptz;
BEGIN
 IF private.tt_role_in_workspace(p_owner,p_workspace) IS NOT DISTINCT FROM 'OJT' THEN RETURN 0; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(p_state,p_owner,v_day) r
  WHERE r->>'id'=p_record_id::text AND (r#>>'{clockIn,timestamp}')::timestamptz=p_clock_in
  AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb)) THEN RETURN 0; END IF;

 FOR v_req IN SELECT r.* FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=p_workspace AND r.owner_id=p_owner AND r.ot_date=v_day
   AND r.ot_policy IN ('duration-v1','manual-duration-v1') AND r.status='Approved'
   AND r.submitted_at<=r.decided_at
   AND (r.attendance_record_id IS NULL OR r.attendance_record_id=p_record_id)
   AND NOT EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(
    CASE WHEN pg_catalog.jsonb_typeof(p_state->'records')='array' THEN p_state->'records' ELSE '[]'::jsonb END) x
    WHERE x->>'ownerId'='cloud:'||p_owner::text AND x->>'id'<>p_record_id::text
     AND pg_catalog.jsonb_typeof(x->'overtimeAdjustments')='object'
     AND (x->'overtimeAdjustments') ? r.id::text)
  ORDER BY r.interval_start_at NULLS FIRST,r.id
  FOR UPDATE OF r NOWAIT
 LOOP
  -- Guard historical ambiguity even if a row predates the new approval checks.
  IF v_count>0 AND (v_unplaced OR v_req.interval_start_at IS NULL OR v_previous_end>v_req.interval_start_at) THEN
   RAISE EXCEPTION 'Approved overtime intervals require reconciliation before cumulative clock-out' USING ERRCODE='PT409';
  END IF;
  v_unplaced:=v_req.interval_start_at IS NULL;
  v_previous_end:=v_req.interval_end_at;
  UPDATE public.timetracker_ot_requests SET attendance_record_id=p_record_id,attendance_clock_in_at=p_clock_in
   WHERE id=v_req.id AND (attendance_record_id IS NULL OR attendance_record_id=p_record_id)
    AND (p_clock_in AT TIME ZONE 'Asia/Manila')::date=ot_date;
  IF NOT FOUND THEN RAISE EXCEPTION 'OT attendance association changed' USING ERRCODE='PT409'; END IF;
  v_total:=v_total+v_req.duration_minutes;
  v_count:=v_count+1;
 END LOOP;
 RETURN v_total;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Remove only the obsolete single-binding approval guard. Existing scope,
-- overlap checks, selection, lock, audit and adjustment calls remain.
DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure),E'\r\n',E'\n');
 old:=$old$   IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=v_ws AND r.attendance_record_id=v_id AND r.id<>p_request_id) THEN
    RAISE EXCEPTION 'Another approved overtime request is already applied to this attendance log' USING ERRCODE='PT409'; END IF;
$old$;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Single attendance-binding approval anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'');
END;
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
