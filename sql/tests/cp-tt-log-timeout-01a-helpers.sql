-- Exact production scope, attendance matching, credit and permission helper bodies.
-- Test-only dependencies: the existing disposable OT harness provides platform plumbing.
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('session_id',NULLIF(current_setting('harness.session',true),''))
$$;
CREATE TABLE private.tt_ot_approval_authority(workspace_id uuid,user_id uuid,enabled boolean,scope text,department text,may_self_approve boolean);
ALTER TABLE private.tt_auto_clockout_sessions ADD COLUMN threshold_at timestamptz, ADD COLUMN clock_in_at timestamptz;
DROP FUNCTION private.tt_duration_ot_matching_records(jsonb,uuid,date);
DROP FUNCTION private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz);
CREATE OR REPLACE FUNCTION private.tt_ot_paid_minutes(p_requested integer)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN p_requested IS NULL THEN NULL
  WHEN p_requested>=240 THEN p_requested-30 ELSE p_requested END
$function$
;

CREATE OR REPLACE FUNCTION private.tt_attendance_credited_ms(p_in timestamp with time zone, p_out timestamp with time zone)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE d date; lunch_start timestamptz; lunch_end timestamptz;
 overlap_start timestamptz; overlap_end timestamptz;
 total_ms numeric; break_ms numeric:=0;
BEGIN
 IF p_in IS NULL OR p_out IS NULL OR p_out<=p_in THEN RETURN 0; END IF;
 IF p_out>p_in+INTERVAL '370 days' THEN
  RAISE EXCEPTION 'Attendance duration exceeds supported policy window' USING ERRCODE='22023';
 END IF;
 FOR d IN SELECT (p_in AT TIME ZONE 'Asia/Manila')::date+n
  FROM pg_catalog.generate_series(
   0,(p_out AT TIME ZONE 'Asia/Manila')::date-
     (p_in AT TIME ZONE 'Asia/Manila')::date) n LOOP
  lunch_start:=(d::timestamp+INTERVAL '12 hours') AT TIME ZONE 'Asia/Manila';
  lunch_end:=lunch_start+INTERVAL '1 hour';
  overlap_start:=GREATEST(p_in,lunch_start);
  overlap_end:=LEAST(p_out,lunch_end);
  IF overlap_end>overlap_start THEN
   break_ms:=break_ms+EXTRACT(epoch FROM overlap_end-overlap_start)*1000;
  END IF;
 END LOOP;
 total_ms:=EXTRACT(epoch FROM p_out-p_in)*1000-break_ms;
 RETURN GREATEST(0,pg_catalog.floor(total_ms))::bigint;
END $function$
;

CREATE OR REPLACE FUNCTION public.timetracker_ot_require_scope(p_board_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_user uuid:=auth.uid();
 v_ws uuid;
 v_session_text text;
BEGIN
 IF v_user IS NULL OR p_board_id IS NULL THEN
  RAISE EXCEPTION 'Signed OT application access required' USING ERRCODE='42501';
 END IF;
 v_session_text:=auth.jwt()->>'session_id';
 IF v_session_text IS NULL OR
    v_session_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
    NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id=v_session_text::uuid
      AND s.user_id=v_user AND (s.not_after IS NULL OR s.not_after>clock_timestamp())) THEN
  RAISE EXCEPTION 'Current signed session required' USING ERRCODE='42501';
 END IF;
 v_ws:=public.current_workspace_id(v_user);
 IF v_ws IS NULL
  OR p_board_id IS DISTINCT FROM '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid
  OR public.has_module_access('time-tracker',v_user) IS DISTINCT FROM TRUE
  OR public.module_role_for('time-tracker',v_user) IS NULL
  OR NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id
      AND b.workspace_id=v_ws AND b.name='TimeTracker Attendance'
      AND b.description LIKE '[APSYNTRA:MODULE:timetracker:v1]%'
      AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
  RAISE EXCEPTION 'Signed TimeTracker application, board or workspace access denied'
   USING ERRCODE='42501';
 END IF;
 RETURN v_ws;
END;
$function$
;

CREATE OR REPLACE FUNCTION private.tt_duration_ot_matching_records(p_state jsonb, p_owner uuid, p_day date)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT x.elem FROM pg_catalog.jsonb_array_elements(
  CASE WHEN pg_catalog.jsonb_typeof(p_state->'records')='array'
   THEN p_state->'records' ELSE '[]'::jsonb END) x(elem)
 WHERE x.elem->>'ownerId'='cloud:'||p_owner::text
 AND CASE WHEN pg_catalog.pg_input_is_valid(x.elem#>>'{clockIn,timestamp}','timestamp with time zone')
  THEN ((x.elem#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date=p_day
  ELSE false END;
$function$
;

CREATE OR REPLACE FUNCTION private.tt_ot_authority_is_approver(p_user uuid, p_workspace uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS(
  SELECT 1 FROM private.tt_ot_approval_authority a
  JOIN public.profiles p ON p.id=a.user_id AND p.status='active'
  JOIN public.workspace_members wm ON wm.user_id=a.user_id
   AND wm.workspace_id=a.workspace_id AND wm.active
  WHERE a.workspace_id=p_workspace AND a.user_id=p_user AND a.enabled
   AND private.tt_role_in_workspace(p_user,p_workspace) IS NOT NULL);
$function$
;

CREATE OR REPLACE FUNCTION private.tt_ot_authority_may_self_decide(p_user uuid, p_workspace uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT private.tt_ot_authority_is_approver(p_user,p_workspace)
  AND EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_user
    AND a.enabled AND a.may_self_approve);
$function$
;

CREATE OR REPLACE FUNCTION private.tt_ot_can_decide(p_actor uuid, p_workspace uuid, p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT CASE
  WHEN NOT private.tt_ot_authority_is_approver(p_actor,p_workspace) THEN false
  WHEN p_owner IS NULL THEN true -- capability probe only; never a request target
  WHEN p_owner=p_actor THEN private.tt_ot_authority_may_self_decide(p_actor,p_workspace)
  ELSE EXISTS(
   SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_actor AND a.enabled
    AND (a.scope='all' OR (a.scope='department' AND EXISTS(
     SELECT 1 FROM private.tt_employee_departments d
     WHERE d.workspace_id=p_workspace AND d.user_id=p_owner
      AND pg_catalog.lower(pg_catalog.btrim(d.department))=
          pg_catalog.lower(pg_catalog.btrim(a.department))))))
 END;
$function$
;

CREATE OR REPLACE FUNCTION private.tt_ot_can_file_on_behalf(p_actor uuid, p_workspace uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS(
  SELECT 1 FROM public.profiles p JOIN public.workspace_members wm ON wm.user_id=p.id
  WHERE p.id=p_actor AND p.status='active' AND wm.workspace_id=p_workspace AND wm.active
   AND private.tt_role_in_workspace(p_actor,p_workspace) IS NOT NULL)
 AND (COALESCE(private.tt_role_in_workspace(p_actor,p_workspace)
    IN ('System Admin','IT Administrator','HR'),false)
  OR COALESCE(public.is_platform_admin(p_actor),false)
  OR (p_actor=auth.uid() AND COALESCE(public.apsyntra_role_is_bootstrap(),false)));
$function$
;

CREATE OR REPLACE FUNCTION private.tt_duration_ot_completed_credit(p_state jsonb, p_owner uuid, p_day date, p_id uuid, p_start timestamp with time zone, p_approved integer, p_decided timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_row jsonb; v_count integer; v_in timestamptz; v_out timestamptz; v_credited bigint; v_actual bigint;
 v_shift timestamptz; v_regular bigint:=32400000;
BEGIN
 IF p_id IS NULL OR p_start IS NULL OR p_approved IS NULL THEN RETURN NULL; END IF;
 SELECT count(*) INTO v_count FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF v_count<>1 THEN RETURN NULL; END IF;
 SELECT r INTO v_row FROM private.tt_duration_ot_matching_records(p_state,p_owner,p_day) r
 WHERE r->>'id'=p_id::text;
 IF NOT COALESCE(pg_catalog.pg_input_is_valid(v_row#>>'{clockOut,timestamp}','timestamp with time zone'),false)
 THEN RETURN NULL; END IF;
 v_in:=(v_row#>>'{clockIn,timestamp}')::timestamptz;
 v_out:=(v_row#>>'{clockOut,timestamp}')::timestamptz;
 IF NOT pg_catalog.isfinite(v_out) OR v_out<v_in THEN RETURN NULL; END IF;
 v_credited:=CASE WHEN pg_catalog.jsonb_typeof(v_row->'creditedMsOverride')='number'
  THEN (v_row->>'creditedMsOverride')::bigint
  ELSE private.tt_attendance_credited_ms(v_in,v_out) END;
 SELECT s.threshold_at INTO v_shift FROM private.tt_auto_clockout_sessions s
 WHERE s.record_id=p_id AND s.employee_id=p_owner AND s.clock_in_at=v_in
 ORDER BY s.updated_at DESC LIMIT 1;
 IF v_shift IS NOT NULL THEN
  v_regular:=LEAST(32400000::bigint,private.tt_attendance_credited_ms(v_in,v_shift));
 END IF;
 v_actual:=GREATEST(0,(v_credited-v_regular)/60000);
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_actual,
  'payableMinutes',LEAST(p_approved::bigint,v_actual));
END;
$function$
;

CREATE OR REPLACE FUNCTION private.tt_ot_request_completed_credit(p_state jsonb, p_request timetracker_ot_requests)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_original jsonb; v_count integer; v_previous bigint; v_actual bigint; v_allocated bigint;
BEGIN
 IF p_request.attendance_record_id IS NULL OR p_request.attendance_clock_in_at IS NULL THEN RETURN NULL; END IF;
 v_original:=private.tt_duration_ot_completed_credit(p_state,p_request.owner_id,p_request.ot_date,
  p_request.attendance_record_id,p_request.attendance_clock_in_at,private.tt_ot_paid_minutes(p_request.duration_minutes),p_request.decided_at);
 IF v_original IS NULL THEN RETURN NULL; END IF;
 SELECT count(*),COALESCE(sum(private.tt_ot_paid_minutes(r.duration_minutes)) FILTER(
  WHERE (COALESCE(r.interval_start_at,'-infinity'::timestamptz),r.id)<
   (COALESCE(p_request.interval_start_at,'-infinity'::timestamptz),p_request.id)),0)
 INTO v_count,v_previous
 FROM public.timetracker_ot_requests r
 WHERE r.workspace_id=p_request.workspace_id AND r.owner_id=p_request.owner_id
  AND r.attendance_record_id=p_request.attendance_record_id
  AND r.attendance_clock_in_at=p_request.attendance_clock_in_at
  AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1');
 IF v_count<=1 THEN RETURN v_original; END IF;
 v_actual:=(v_original->>'actualMinutes')::bigint;
 v_allocated:=LEAST(private.tt_ot_paid_minutes(p_request.duration_minutes)::bigint,GREATEST(0,v_actual-v_previous));
 RETURN pg_catalog.jsonb_build_object('actualMinutes',v_allocated,'payableMinutes',v_allocated);
END;
$function$
;

