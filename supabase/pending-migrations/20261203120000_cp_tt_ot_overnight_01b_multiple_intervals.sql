-- CP-TT-OT-OVERNIGHT-01B: allow multiple non-overlapping intervals per employee.
-- Duration-only legacy requests retain one-active-request-per-day behavior.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regclass('public.tt_ot_duration_live_day') IS NULL
  OR pg_catalog.to_regclass('public.tt_ot_manual_duration_live_day') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_interval(uuid,date,time,time,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamp with time zone,text)') IS NULL THEN
  RAISE EXCEPTION 'OT multiple-interval prerequisites missing' USING ERRCODE='55000';
 END IF;

 -- Refuse rollout if the existing active history already contains overlapping
 -- timestamped intervals. The current production preflight returned zero pairs.
 IF EXISTS (
  WITH active AS (
   SELECT r.workspace_id,r.owner_id,r.id,
    CASE WHEN r.interval_start_at IS NOT NULL THEN r.interval_start_at
     WHEN r.ot_policy='legacy-range' AND r.start_time IS NOT NULL
      THEN (r.ot_date+r.start_time) AT TIME ZONE 'Asia/Manila' END AS starts_at,
    CASE WHEN r.interval_end_at IS NOT NULL THEN r.interval_end_at
     WHEN r.ot_policy='legacy-range' AND r.end_time IS NOT NULL
      THEN (r.ot_date+r.end_time) AT TIME ZONE 'Asia/Manila' END AS ends_at
   FROM public.timetracker_ot_requests r
   WHERE r.status IN ('Submitted','Approved')
  )
  SELECT 1 FROM active a JOIN active b
   ON b.workspace_id=a.workspace_id AND b.owner_id=a.owner_id AND b.id>a.id
   AND a.starts_at IS NOT NULL AND b.starts_at IS NOT NULL
   AND a.starts_at<b.ends_at AND a.ends_at>b.starts_at
 ) THEN
  RAISE EXCEPTION 'Existing active OT intervals overlap; reconcile records before enabling multiple intervals'
   USING ERRCODE='55000';
 END IF;

 -- Duration-only requests have no timestamps. If one is already active beside
 -- another active request for the same employee/work date, do not guess whether
 -- their actual work periods overlap.
 IF EXISTS (
  SELECT 1
  FROM public.timetracker_ot_requests a
  JOIN public.timetracker_ot_requests b
   ON b.workspace_id=a.workspace_id AND b.owner_id=a.owner_id
   AND b.ot_date=a.ot_date AND b.id>a.id
  WHERE a.status IN ('Submitted','Approved')
   AND b.status IN ('Submitted','Approved')
   AND (
    (a.ot_policy IN ('duration-v1','manual-duration-v1') AND a.interval_start_at IS NULL)
    OR (b.ot_policy IN ('duration-v1','manual-duration-v1') AND b.interval_start_at IS NULL)
   )
 ) THEN
  RAISE EXCEPTION 'Existing duration-only and interval requests share an active employee work date; reconcile records before enabling multiple intervals'
   USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- The old indexes imposed employee/day uniqueness independently for each
-- duration policy. Transactional employee advisory locks plus interval checks
-- now enforce the intended rule. Duration-only RPCs retain their explicit
-- same-day active-request checks.
DROP INDEX public.tt_ot_duration_live_day;
DROP INDEX public.tt_ot_manual_duration_live_day;

CREATE INDEX IF NOT EXISTS tt_ot_active_employee_interval_lookup
 ON public.timetracker_ot_requests(workspace_id,owner_id,ot_date)
 WHERE status IN ('Submitted','Approved');

CREATE OR REPLACE FUNCTION private.tt_ot_interval_conflicts(
 p_workspace_id uuid,
 p_owner_id uuid,
 p_work_date date,
 p_start_at timestamptz,
 p_end_at timestamptz,
 p_exclude_request_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
 SELECT EXISTS (
  SELECT 1
  FROM public.timetracker_ot_requests r
  WHERE r.workspace_id=p_workspace_id
   AND r.owner_id=p_owner_id
   AND r.status IN ('Submitted','Approved')
   AND r.id IS DISTINCT FROM p_exclude_request_id
   AND r.ot_date BETWEEN p_work_date-1 AND p_work_date+1
   AND CASE
    WHEN p_start_at IS NULL OR p_end_at IS NULL THEN
     r.ot_date=p_work_date
    WHEN r.interval_start_at IS NOT NULL AND r.interval_end_at IS NOT NULL THEN
     p_start_at<r.interval_end_at AND p_end_at>r.interval_start_at
    WHEN r.ot_policy='legacy-range' AND r.start_time IS NOT NULL AND r.end_time IS NOT NULL THEN
     p_start_at<((r.ot_date+r.end_time) AT TIME ZONE 'Asia/Manila')
     AND p_end_at>((r.ot_date+r.start_time) AT TIME ZONE 'Asia/Manila')
    ELSE
     r.ot_date=p_work_date
   END
 );
$function$;

REVOKE ALL ON FUNCTION private.tt_ot_interval_conflicts(uuid,uuid,date,timestamp with time zone,timestamp with time zone,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE
 d text;
 old text;
 replacement text;
BEGIN
 -- Employee interval submission.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_interval(uuid,date,time,time,text)'::regprocedure);
 old:=$old$ IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r WHERE r.workspace_id=v_ws AND r.owner_id=v_actor AND r.ot_date=p_date AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this date' USING ERRCODE='23505';END IF;$old$;
 replacement:=$new$ IF private.tt_ot_interval_conflicts(v_ws,v_actor,p_date,v_start_at,v_end_at,NULL) THEN
  RAISE EXCEPTION 'Overtime interval overlaps an existing active request for this employee' USING ERRCODE='23P01'; END IF;$new$;
 IF pg_catalog.strpos(d,old)=0 THEN RAISE EXCEPTION 'Employee interval duplicate guard source changed' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- Administrative interval submission, including current-day 01A behavior.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)'::regprocedure);
 old:=$old$ IF EXISTS(SELECT 1 FROM public.timetracker_ot_requests r WHERE r.workspace_id=v_ws AND r.owner_id=p_owner_id AND r.ot_date=p_date AND r.status IN ('Submitted','Approved')) THEN
  RAISE EXCEPTION 'An active OT request already exists for this employee and date' USING ERRCODE='23505';END IF;$old$;
 replacement:=$new$ IF private.tt_ot_interval_conflicts(v_ws,p_owner_id,p_date,v_start_at,v_end_at,NULL) THEN
  RAISE EXCEPTION 'Overtime interval overlaps an existing active request for this employee' USING ERRCODE='23P01';END IF;$new$;
 IF pg_catalog.strpos(d,old)=0 THEN RAISE EXCEPTION 'Administrative interval duplicate guard source changed' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- Retired legacy interval entry points remain overlap-safe if invoked.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit(uuid,date,time,time,text)'::regprocedure);
 old:=$old$ INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,
   submitted_by,submission_source)$old$;
 replacement:=$new$ IF private.tt_ot_interval_conflicts(
  v_ws,v_actor,p_date,(p_date+p_start) AT TIME ZONE 'Asia/Manila',
  (p_date+p_end) AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Overtime interval overlaps an existing active request for this employee' USING ERRCODE='23P01';
 END IF;
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,
   submitted_by,submission_source)$new$;
 IF pg_catalog.strpos(d,old)=0 THEN RAISE EXCEPTION 'Legacy employee interval insert source changed' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_submit_manual(uuid,uuid,date,time,time,text)'::regprocedure);
 old:=$old$ INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,
   submitted_by,submission_source)$old$;
 replacement:=$new$ IF private.tt_ot_interval_conflicts(
  v_ws,p_owner_id,p_date,(p_date+p_start) AT TIME ZONE 'Asia/Manila',
  (p_date+p_end) AT TIME ZONE 'Asia/Manila',NULL) THEN
  RAISE EXCEPTION 'Overtime interval overlaps an existing active request for this employee' USING ERRCODE='23P01';
 END IF;
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,
   submitted_by,submission_source)$new$;
 IF pg_catalog.strpos(d,old)=0 THEN RAISE EXCEPTION 'Legacy administrative interval insert source changed' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- Re-approving a previously rejected request must not bypass the new rule.
 d:=pg_catalog.pg_get_functiondef('public.timetracker_ot_edit_decision(uuid,uuid,text,timestamp with time zone,text)'::regprocedure);
 old:=$old$ -- Reuse the existing decision RPCs inside this transaction. The temporary$old$;
 replacement:=$new$ IF p_decision='Approved' AND private.tt_ot_interval_conflicts(
  v_ws,v_owner,v_req.ot_date,
  CASE WHEN v_req.interval_start_at IS NOT NULL THEN v_req.interval_start_at
   WHEN v_req.ot_policy='legacy-range' AND v_req.start_time IS NOT NULL
    THEN (v_req.ot_date+v_req.start_time) AT TIME ZONE 'Asia/Manila' END,
  CASE WHEN v_req.interval_end_at IS NOT NULL THEN v_req.interval_end_at
   WHEN v_req.ot_policy='legacy-range' AND v_req.end_time IS NOT NULL
    THEN (v_req.ot_date+v_req.end_time) AT TIME ZONE 'Asia/Manila' END,
  v_req.id) THEN
  RAISE EXCEPTION 'Cannot approve this request because its interval overlaps another active overtime request'
   USING ERRCODE='PT409';
 END IF;

 -- Reuse the existing decision RPCs inside this transaction. The temporary$new$;
 IF pg_catalog.strpos(d,old)=0 THEN RAISE EXCEPTION 'OT decision edit insertion point changed' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$patch$;

COMMENT ON FUNCTION private.tt_ot_interval_conflicts(uuid,uuid,date,timestamp with time zone,timestamp with time zone,uuid)
 IS 'Checks active employee overtime intervals, including adjacent work dates and legacy same-day ranges; duration-only rows block same-day stacking.';

COMMIT;
