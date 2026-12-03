-- CP-TT-CRM-02A.8 replay-only production routine catalog reconciliation.
-- Source: read-only pg_catalog snapshot of active APSYNTRACRM production on 2026-12-03.
-- This fixture reproduces existing routine definitions and ACLs only in the disposable replay database.
-- It does not alter production, application data, or production migration history.
BEGIN;

-- private.fm1_transition_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_next_status text, p_reason text, p_idempotency_key uuid, p_client_operator text, p_evidence text)
CREATE OR REPLACE FUNCTION private.fm1_transition_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_next_status text, p_reason text, p_idempotency_key uuid, p_client_operator text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid:=private.fm1_assert_workspace(p_workspace_id);
  v_ticket private.fm1_tickets%ROWTYPE;
  v_existing private.fm1_ticket_events%ROWTYPE;
  v_now timestamptz:=clock_timestamp();
  v_previous_status text;
  v_valid boolean:=false;
  v_reopen_metric text;
BEGIN
  IF p_idempotency_key IS NULL OR p_expected_revision IS NULL
    OR p_next_status IS NULL OR p_reason IS NULL
    OR char_length(btrim(p_reason)) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'FM1 transition fields are invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_ticket FROM private.fm1_tickets
  WHERE id=p_ticket_id AND workspace_id=p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FM1 ticket was not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO v_existing FROM private.fm1_ticket_events
  WHERE ticket_id=p_ticket_id AND idempotency_key=p_idempotency_key;
  IF FOUND THEN RETURN jsonb_build_object('ticket',to_jsonb(v_ticket),'idempotent_replay',true); END IF;
  IF v_ticket.revision<>p_expected_revision THEN
    RAISE EXCEPTION 'FM1 ticket revision changed; refresh before retrying' USING ERRCODE='40001';
  END IF;
  v_previous_status:=v_ticket.status;
  v_valid:=CASE v_ticket.status
    WHEN 'New' THEN p_next_status IN ('Triaged','Duplicate','Cancelled')
    WHEN 'Triaged' THEN p_next_status IN ('Assigned','Duplicate','Cancelled')    WHEN 'Assigned' THEN p_next_status IN ('In Progress','Waiting','Duplicate','Cancelled')
    WHEN 'In Progress' THEN p_next_status IN ('Waiting','Restored','Duplicate','Cancelled')
    WHEN 'Waiting' THEN p_next_status IN ('In Progress','Restored','Duplicate','Cancelled')
    WHEN 'Restored' THEN p_next_status IN ('Resolution Review','Reopened','Duplicate','Cancelled')
    WHEN 'Resolution Review' THEN p_next_status IN ('Closed','Reopened','Duplicate','Cancelled')
    WHEN 'Closed' THEN p_next_status='Reopened'
    WHEN 'Reopened' THEN p_next_status IN ('Triaged','Assigned','In Progress','Waiting','Restored','Duplicate','Cancelled')
    ELSE false END;
  IF NOT v_valid THEN
    RAISE EXCEPTION 'FM1 ticket transition % -> % is not valid',v_ticket.status,p_next_status USING ERRCODE='22023';
  END IF;
  IF p_next_status='Restored' AND NOT EXISTS(
    SELECT 1 FROM private.fm1_milestones m
    WHERE m.ticket_id=p_ticket_id AND m.metric='restoration' AND m.qualifies=true
  ) THEN
    RAISE EXCEPTION 'Record verified usable restoration and Client operator evidence before transitioning to Restored'
      USING ERRCODE='22023';
  END IF;
  IF p_next_status='Closed' AND (p_evidence IS NULL OR char_length(btrim(p_evidence))<8) THEN
    RAISE EXCEPTION 'A closure summary is required' USING ERRCODE='22023';
  END IF;

  UPDATE private.fm1_tickets
  SET status=p_next_status,
      closed_at=CASE WHEN p_next_status='Closed' THEN v_now ELSE NULL END,
      revision=revision+1,updated_at=v_now
  WHERE id=p_ticket_id RETURNING * INTO v_ticket;

  PERFORM private.fm1_append_ticket_event(
    p_ticket_id,p_workspace_id,v_actor,'TicketTransitioned',v_now,'crm',p_idempotency_key,
    jsonb_build_object('previous_status',v_previous_status,'next_status',p_next_status,
      'reason',btrim(p_reason),'closure_summary',nullif(btrim(coalesce(p_evidence,'')),'')),
    p_idempotency_key
  );

  IF p_next_status='Reopened' THEN
    v_reopen_metric:=CASE WHEN v_ticket.priority_effective='P4' THEN 'agreed_plan' ELSE 'restoration' END;
    INSERT INTO private.fm1_obligations(
      ticket_id,metric,sequence,priority,target_seconds,clock_mode,starts_at,
      proposed_due_at,due_at,status,decision_state
    )
    SELECT p_ticket_id,v_reopen_metric,coalesce(max(o.sequence),0)+1,
      v_ticket.priority_effective,t.target_seconds,t.clock_mode,v_ticket.received_at,
      NULL,NULL,'needs_review','needs_review'
    FROM private.fm1_obligations o
    CROSS JOIN LATERAL private.fm1_target(v_ticket.priority_effective,v_reopen_metric) t
    WHERE o.ticket_id=p_ticket_id
    GROUP BY t.target_seconds,t.clock_mode;
    PERFORM private.fm1_append_audit_event(
      p_ticket_id,p_workspace_id,v_actor,'RestorationMeasurementReopened',v_now,
      jsonb_build_object('original_received_at',v_ticket.received_at,
        'reason',btrim(p_reason),'calculation_state','needs_review'),p_idempotency_key
    );
  END IF;
  RETURN jsonb_build_object('ticket',to_jsonb(v_ticket),'idempotent_replay',false);
END
$function$;
ALTER FUNCTION private.fm1_transition_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_next_status text, p_reason text, p_idempotency_key uuid, p_client_operator text, p_evidence text) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.fm1_transition_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_next_status text, p_reason text, p_idempotency_key uuid, p_client_operator text, p_evidence text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.fm1_transition_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_next_status text, p_reason text, p_idempotency_key uuid, p_client_operator text, p_evidence text) TO "authenticated";

-- private.frt_has_role(p_workspace_id uuid, VARIADIC p_roles text[])
CREATE OR REPLACE FUNCTION private.frt_has_role(p_workspace_id uuid, VARIADIC p_roles text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
 SELECT COALESCE(private.frt_current_role(p_workspace_id) = ANY(p_roles),false);
$function$;
ALTER FUNCTION private.frt_has_role(p_workspace_id uuid, VARIADIC p_roles text[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.frt_has_role(p_workspace_id uuid, VARIADIC p_roles text[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.frt_has_role(p_workspace_id uuid, VARIADIC p_roles text[]) TO "authenticated";

-- private.tool_traceability_can_comment(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION private.tool_traceability_can_comment(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select coalesce(private.tool_traceability_current_role(p_workspace_id) in('ADMIN','LOGISTICS','USER'),false) $function$;
ALTER FUNCTION private.tool_traceability_can_comment(p_workspace_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.tool_traceability_can_comment(p_workspace_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.tool_traceability_can_comment(p_workspace_id uuid) TO "authenticated";

-- private.tool_traceability_can_manage(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION private.tool_traceability_can_manage(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select coalesce(private.tool_traceability_current_role(p_workspace_id) in('ADMIN','LOGISTICS'),false) $function$;
ALTER FUNCTION private.tool_traceability_can_manage(p_workspace_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.tool_traceability_can_manage(p_workspace_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.tool_traceability_can_manage(p_workspace_id uuid) TO "authenticated";

-- private.tool_traceability_has_access(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION private.tool_traceability_has_access(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select private.tool_traceability_current_role(p_workspace_id) is not null $function$;
ALTER FUNCTION private.tool_traceability_has_access(p_workspace_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.tool_traceability_has_access(p_workspace_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.tool_traceability_has_access(p_workspace_id uuid) TO "authenticated";

-- private.tt_admin_manual_clockin_ready()
CREATE OR REPLACE FUNCTION private.tt_admin_manual_clockin_ready()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT private.tt_auto_clockout_mode() IS NOT DISTINCT FROM 'active';
$function$;
ALTER FUNCTION private.tt_admin_manual_clockin_ready() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.tt_admin_manual_clockin_ready() FROM PUBLIC, anon, authenticated, service_role;

-- private.tt_ojt_attendance_revision_bump()
CREATE OR REPLACE FUNCTION private.tt_ojt_attendance_revision_bump()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 NEW.revision:=OLD.revision+1;
 RETURN NEW;
END $function$;
ALTER FUNCTION private.tt_ojt_attendance_revision_bump() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.tt_ojt_attendance_revision_bump() FROM PUBLIC, anon, authenticated, service_role;

-- public.claim_bootstrap_admin()
CREATE OR REPLACE FUNCTION public.claim_bootstrap_admin()
 RETURNS SETOF profiles
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE caller uuid:=(SELECT auth.uid()); target public.profiles%rowtype;
BEGIN
 IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO target FROM public.profiles WHERE id=caller FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'User profile not found'; END IF;
 IF lower(coalesce(target.email,'')) NOT IN
   ('asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph') THEN
   RAISE EXCEPTION 'Bootstrap administrator reconciliation is not permitted for this account';
 END IF;
 UPDATE public.profiles SET platform_role='admin_general_manager',status='active' WHERE id=caller;
 PERFORM public.sync_module_roles(caller,'admin_general_manager',caller);
 RETURN QUERY SELECT * FROM public.profiles WHERE id=caller;
END;
$function$;
ALTER FUNCTION public.claim_bootstrap_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.claim_bootstrap_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_bootstrap_admin() TO "authenticated";

-- public.current_workspace_id(p_user_id uuid)
CREATE OR REPLACE FUNCTION public.current_workspace_id(p_user_id uuid DEFAULT auth.uid())
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_fallback uuid;
 v_session text;
 v_chosen uuid;
BEGIN
 SELECT m.workspace_id INTO v_fallback
 FROM public.workspace_members m
 JOIN public.profiles p ON p.id=m.user_id
 WHERE m.user_id=p_user_id AND m.active IS TRUE AND p.status='active'
 ORDER BY m.created_at ASC LIMIT 1;
 IF v_fallback IS NULL OR p_user_id IS DISTINCT FROM auth.uid() OR
  NOT EXISTS(SELECT 1 FROM private.ws01_lifecycle_flags
   WHERE id IS TRUE AND selection_enabled IS TRUE)
 THEN RETURN v_fallback; END IF;
 -- Once session-based authority is enabled, NEVER fall back to a workspace
 -- for a revoked, expired, malformed or missing signed session. The former
 -- return-v_fallback would let existing board/module readers retain access.
 v_session:=auth.jwt()->>'session_id';
 IF v_session IS NULL OR v_session !~
   '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
   OR NOT private.wm_board_config_session_active()
 THEN RETURN NULL; END IF;
 SELECT choice.workspace_id INTO v_chosen
 FROM private.ws01_session_choices choice
 JOIN auth.sessions s ON s.id=choice.session_id AND s.user_id=choice.actor_id
 JOIN public.workspace_members m ON m.workspace_id=choice.workspace_id
  AND m.user_id=choice.actor_id AND m.active IS TRUE
 JOIN public.profiles p ON p.id=choice.actor_id AND p.status='active'
 WHERE choice.session_id=v_session::uuid AND choice.actor_id=p_user_id
  AND (s.not_after IS NULL OR s.not_after>now());
 RETURN coalesce(v_chosen,v_fallback);
END $function$;
ALTER FUNCTION public.current_workspace_id(p_user_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.current_workspace_id(p_user_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_workspace_id(p_user_id uuid) TO "authenticated";

-- public.frt_bootstrap(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.frt_bootstrap(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_role text;
BEGIN
 v_role := private.frt_current_role(p_workspace_id);
 IF v_role IS NULL THEN RAISE EXCEPTION 'WatchdogWorkspace access required' USING errcode='42501'; END IF;
 RETURN jsonb_build_object('membership',jsonb_build_object(
   'workspace_id',p_workspace_id,'user_id',auth.uid(), 'role',v_role,
   'enabled',true,'status','active',
   'email',(SELECT p.email FROM public.profiles p WHERE p.id=auth.uid()),
   'display_name',(SELECT p.display_name FROM public.profiles p WHERE p.id=auth.uid())),
   'companies',(SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.display_order),'[]'::jsonb)
       FROM public.frt_companies c WHERE c.workspace_id=p_workspace_id));
END;
$function$;
ALTER FUNCTION public.frt_bootstrap(p_workspace_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.frt_bootstrap(p_workspace_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.frt_bootstrap(p_workspace_id uuid) TO "authenticated";

-- public.is_platform_admin(check_user uuid)
CREATE OR REPLACE FUNCTION public.is_platform_admin(check_user uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(select 1 from public.profiles where id=check_user and platform_role='admin_general_manager' and status='active');
$function$;
ALTER FUNCTION public.is_platform_admin(check_user uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_platform_admin(check_user uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_platform_admin(check_user uuid) TO "authenticated";

-- public.list_user_directory()
CREATE OR REPLACE FUNCTION public.list_user_directory()
 RETURNS TABLE(id uuid, email text, display_name text, platform_role text, status text, created_at timestamp with time zone, updated_at timestamp with time zone, is_bootstrap_admin boolean, is_self boolean, is_last_active_admin boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare caller uuid := auth.uid(); active_admins integer;
begin
  if not public.is_platform_admin(caller) then raise exception 'Administrator access required'; end if;
  select count(*) into active_admins from public.profiles p where p.platform_role='admin_general_manager' and p.status='active';
  return query select p.id,p.email,p.display_name,p.platform_role,p.status,p.created_at,p.updated_at,
    lower(coalesce(p.email,''))='lmsenagan@watchdogautomation.com.ph',
    p.id=caller,
    (p.platform_role='admin_general_manager' and p.status='active' and active_admins<=1)
  from public.profiles p order by lower(coalesce(p.display_name,p.email)),lower(p.email);
end;
$function$;
ALTER FUNCTION public.list_user_directory() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_user_directory() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_user_directory() TO "authenticated";

-- public.timetracker_attendance_admin_create(p_board_id uuid, p_employee_id uuid, p_clock_in_at timestamp with time zone, p_location text, p_work_note text, p_reason text, p_expected_revision bigint)
CREATE OR REPLACE FUNCTION public.timetracker_attendance_admin_create(p_board_id uuid, p_employee_id uuid, p_clock_in_at timestamp with time zone, p_location text, p_work_note text, p_reason text, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid:=auth.uid(); v_ws uuid; v_name text; v_department text;
 v_now timestamptz; v_id uuid:=pg_catalog.gen_random_uuid();
 v_before text; v_rev bigint; v_next bigint; v_state jsonb; v_record jsonb;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
 v_note text:=NULLIF(pg_catalog.btrim(p_work_note),'');
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR public.module_role_for('time-tracker',v_actor) IS DISTINCT FROM 'System Admin'
 THEN RAISE EXCEPTION 'System Admin attendance management required' USING ERRCODE='42501'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock_shared(
  pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Automatic clock-out scheduler is changing; retry manual clock-in'
   USING ERRCODE='55P03';
 END IF;
 IF private.tt_auto_clockout_mode() IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Manual clock-in requires active regular nine-hour auto-clock-out'
   USING ERRCODE='55000';
 END IF;
 IF p_employee_id IS NULL OR p_clock_in_at IS NULL OR NOT pg_catalog.isfinite(p_clock_in_at)
  OR p_expected_revision IS NULL OR p_expected_revision<1
  OR pg_catalog.length(v_reason) NOT BETWEEN 1 AND 500
  OR pg_catalog.length(COALESCE(v_note,''))>500
  OR p_location IS NULL OR p_location NOT IN ('Office-Base Duty','Offsite (Home)',
    'Local Field Works','Out of Town Assignment','International Field Assignments')
  OR (p_location='Offsite (Home)' AND v_note IS NULL)
 THEN RAISE EXCEPTION 'Invalid manual attendance input' USING ERRCODE='22023'; END IF;
 -- Employee lock precedes shared attendance row lock, as in employee commits.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  v_ws::text||':time-tracker:attendance:'||p_employee_id::text,0));
 v_now:=pg_catalog.clock_timestamp();
 IF p_clock_in_at>v_now OR
  (p_clock_in_at AT TIME ZONE 'Asia/Manila')::date<>(v_now AT TIME ZONE 'Asia/Manila')::date
 THEN RAISE EXCEPTION 'Active manual clock-in must be today in Philippine time' USING ERRCODE='22023'; END IF;
 SELECT COALESCE(NULLIF(pg_catalog.btrim(p.display_name),''),p.email,'Workforce member')
 INTO v_name FROM public.profiles p JOIN public.workspace_members wm
  ON wm.user_id=p.id AND wm.workspace_id=v_ws AND wm.active
 WHERE p.id=p_employee_id AND p.status='active'
  AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL
  AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL;
 IF v_name IS NULL OR p_employee_id='d613280d-907b-418f-b872-c0f6dd53e580'::uuid
  OR EXISTS (SELECT 1 FROM private.tt_ojt_shared_accounts a
   WHERE a.workspace_id=v_ws AND a.board_id=p_board_id AND a.shared_user_id=p_employee_id)
 THEN RAISE EXCEPTION 'Active regular employee required' USING ERRCODE='42501'; END IF;
 SELECT d.department INTO v_department FROM private.tt_employee_departments d
 WHERE d.workspace_id=v_ws AND d.user_id=p_employee_id;
 IF v_department IS NULL OR NOT EXISTS (SELECT 1 FROM private.tt_department_catalog c
  WHERE c.workspace_id=v_ws AND c.name=v_department)
 THEN RAISE EXCEPTION 'Verified employee department required' USING ERRCODE='42501'; END IF;

 SELECT e.value,e.revision INTO v_before,v_rev FROM public.module_state_entries e
 WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*' FOR UPDATE;
 IF NOT FOUND OR v_rev IS DISTINCT FROM p_expected_revision
 THEN RAISE EXCEPTION 'TT_ATTENDANCE_REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
 v_state:=v_before::jsonb;
 IF v_state->>'version' IS DISTINCT FROM '1' OR
  pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array'
  OR pg_catalog.jsonb_array_length(v_state->'records')>=25000
 THEN RAISE EXCEPTION 'Attendance state invalid' USING ERRCODE='22023'; END IF;
 IF EXISTS (
  SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
  WHERE r->>'ownerId'='cloud:'||p_employee_id::text
   AND CASE
    WHEN pg_catalog.pg_input_is_valid(r#>>'{clockIn,timestamp}','timestamp with time zone')
    THEN ((r#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date
      =(p_clock_in_at AT TIME ZONE 'Asia/Manila')::date
    ELSE true
   END
 ) THEN
  RAISE EXCEPTION 'Attendance already exists for this employee on the selected Philippine date'
   USING ERRCODE='PT409';
 END IF;
 -- An open session or a historical session ending after the proposed start
 -- would overlap this new ongoing session. Reject rather than replace it.
 IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
  WHERE r->>'ownerId'='cloud:'||p_employee_id::text
   AND (r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb
    OR NULLIF(r#>>'{clockOut,timestamp}','')::timestamptz IS NULL
    OR (r#>>'{clockOut,timestamp}')::timestamptz>p_clock_in_at))
 THEN RAISE EXCEPTION 'Employee already has an active or overlapping attendance session' USING ERRCODE='PT409'; END IF;

 v_record:=pg_catalog.jsonb_build_object(
  'id',v_id::text,'ownerId','cloud:'||p_employee_id::text,'ownerName',v_name,
  'createdAt',pg_catalog.to_char(v_now AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'updatedAt',pg_catalog.to_char(v_now AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'clockIn',pg_catalog.jsonb_build_object(
   'timestamp',pg_catalog.to_char(p_clock_in_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'location',p_location,'department',v_department,'workNote',v_note,
   'geo',pg_catalog.jsonb_build_object('status','not_captured',
    'source','admin-manual-clockin','recordedBy',v_actor::text,'recordedAt',v_now)),
  'clockOut',NULL);
 v_state:=pg_catalog.jsonb_set(v_state,'{records}',
  (v_state->'records')||pg_catalog.jsonb_build_array(v_record),true);
 IF NOT COALESCE(public.module_state_invariants_valid(
  'time-tracker','timetracker.attendance.v1',v_state::text),false)
 THEN RAISE EXCEPTION 'Manual clock-in violates attendance invariants' USING ERRCODE='23514'; END IF;

 INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by,updated_at)
 VALUES(v_ws,'time-tracker','timetracker.attendance.v1.backup','shared','*',v_before,1,v_actor,v_now)
 ON CONFLICT ON CONSTRAINT module_state_entries_pkey DO UPDATE
 SET value=EXCLUDED.value,revision=public.module_state_entries.revision+1,updated_by=v_actor,updated_at=v_now;
 UPDATE public.module_state_entries SET value=v_state::text,revision=revision+1,updated_by=v_actor,updated_at=v_now
 WHERE workspace_id=v_ws AND module_id='time-tracker' AND state_key='timetracker.attendance.v1'
  AND scope='shared' AND owner_key='*' RETURNING revision INTO v_next;
 IF v_next IS NULL OR v_next<=v_rev THEN RAISE EXCEPTION 'Attendance revision did not advance'; END IF;
 INSERT INTO private.tt_attendance_admin_audit(workspace_id,board_id,actor_id,action,record_ids,
  base_revision,committed_revision,before_records,after_records,reason,committed_at)
 VALUES(v_ws,p_board_id,v_actor,'create',ARRAY[v_id::text],v_rev,v_next,
  '[]'::jsonb,pg_catalog.jsonb_build_array(v_record),v_reason,v_now);
 PERFORM private.tt_board_projection_upsert(p_board_id,v_ws,p_employee_id,v_record,v_next,'clock-in');
 RETURN pg_catalog.jsonb_build_object(
  'contract','tt-admin-clockin-1','mode','COMMITTED','actorId',v_actor::text,
  'workspaceId',v_ws::text,'boardId',p_board_id::text,'employeeId',p_employee_id::text,
  'recordId',v_id::text,'revision',v_next,'committedAt',v_now);
END;
$function$;
ALTER FUNCTION public.timetracker_attendance_admin_create(p_board_id uuid, p_employee_id uuid, p_clock_in_at timestamp with time zone, p_location text, p_work_note text, p_reason text, p_expected_revision bigint) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.timetracker_attendance_admin_create(p_board_id uuid, p_employee_id uuid, p_clock_in_at timestamp with time zone, p_location text, p_work_note text, p_reason text, p_expected_revision bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_attendance_admin_create(p_board_id uuid, p_employee_id uuid, p_clock_in_at timestamp with time zone, p_location text, p_work_note text, p_reason text, p_expected_revision bigint) TO "authenticated";

-- public.timetracker_attendance_admin_create_capability(p_board_id uuid)
CREATE OR REPLACE FUNCTION public.timetracker_attendance_admin_create_capability(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_mode text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR private.tt_role_in_workspace(v_actor,v_ws) IS DISTINCT FROM 'System Admin'
 THEN RAISE EXCEPTION 'System Admin attendance management required' USING ERRCODE='42501'; END IF;
 v_mode:=private.tt_auto_clockout_mode();
 RETURN pg_catalog.jsonb_build_object(
  'contract','tt-admin-attendance-capability-3',
  'actorId',v_actor::text,'workspaceId',v_ws::text,'boardId',p_board_id::text,
  'activeReady',v_mode IS NOT DISTINCT FROM 'active',
  'historicalReady',true,'schedulerMode',v_mode);
END;
$function$;
ALTER FUNCTION public.timetracker_attendance_admin_create_capability(p_board_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.timetracker_attendance_admin_create_capability(p_board_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_attendance_admin_create_capability(p_board_id uuid) TO "authenticated";

-- public.timetracker_attendance_admin_create_historical(p_board_id uuid, p_employee_id uuid, p_attendance_day date, p_clock_in_at timestamp with time zone, p_clock_out_at timestamp with time zone, p_clock_out_mode text, p_location text, p_work_note text, p_reason text, p_expected_revision bigint, p_request_id uuid)
CREATE OR REPLACE FUNCTION public.timetracker_attendance_admin_create_historical(p_board_id uuid, p_employee_id uuid, p_attendance_day date, p_clock_in_at timestamp with time zone, p_clock_out_at timestamp with time zone, p_clock_out_mode text, p_location text, p_work_note text, p_reason text, p_expected_revision bigint, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_ws uuid;
 v_name text;
 v_employee_role text;
 v_department text;
 v_now timestamptz;
 v_id uuid:=pg_catalog.gen_random_uuid();
 v_before text;
 v_rev bigint;
 v_next bigint;
 v_state jsonb;
 v_record jsonb;
 v_projection_seed jsonb;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
 v_note text:=NULLIF(pg_catalog.btrim(p_work_note),'');
 v_clock_out_at timestamptz;
 v_method text;
 v_method_label text;
 v_existing private.tt_attendance_admin_audit%ROWTYPE;
 v_existing_record jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR private.tt_role_in_workspace(v_actor,v_ws) IS DISTINCT FROM 'System Admin'
 THEN RAISE EXCEPTION 'System Admin attendance management required' USING ERRCODE='42501'; END IF;

 IF p_employee_id IS NULL OR p_attendance_day IS NULL OR NOT pg_catalog.isfinite(p_attendance_day)
  OR p_clock_in_at IS NULL OR NOT pg_catalog.isfinite(p_clock_in_at)
  OR p_expected_revision IS NULL OR p_expected_revision<1
  OR p_request_id IS NULL
  OR p_clock_out_mode IS NULL OR p_clock_out_mode NOT IN ('standard','actual')
  OR pg_catalog.length(v_reason) NOT BETWEEN 1 AND 500
  OR pg_catalog.length(COALESCE(v_note,''))>500
  OR p_location IS NULL OR p_location NOT IN (
    'Office-Base Duty','Offsite (Home)','Local Field Works',
    'Out of Town Assignment','International Field Assignments')
  OR (p_location='Offsite (Home)' AND v_note IS NULL)
  OR (p_clock_out_mode='standard' AND p_clock_out_at IS NOT NULL)
  OR (p_clock_out_mode='actual' AND
      (p_clock_out_at IS NULL OR NOT pg_catalog.isfinite(p_clock_out_at)))
 THEN RAISE EXCEPTION 'Invalid historical manual attendance input' USING ERRCODE='22023'; END IF;

 -- Serialize duplicate retries first, then use the same employee lock as the
 -- live Clock and automatic worker before touching the shared attendance row.
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended('tt-admin-historical-attendance:'||p_request_id::text,0));
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  v_ws::text||':time-tracker:attendance:'||p_employee_id::text,0));

 v_now:=pg_catalog.clock_timestamp();
 IF p_attendance_day >= (v_now AT TIME ZONE 'Asia/Manila')::date
  OR (p_clock_in_at AT TIME ZONE 'Asia/Manila')::date IS DISTINCT FROM p_attendance_day
  OR p_clock_in_at>v_now
 THEN
  RAISE EXCEPTION 'Historical attendance must be a past Philippine date with a clock-in on that date'
   USING ERRCODE='22023';
 END IF;

 IF p_clock_out_mode='standard' THEN
  -- This is the same authoritative threshold used by the regular auto-clockout
  -- worker: nine credited hours, with the unpaid lunch excluded.
  v_clock_out_at:=private.tt_auto_clockout_threshold(p_clock_in_at);
  v_method:='standard_nine_credited_hours';
  v_method_label:='System-calculated standard (9 credited hours)';
 ELSE
  v_clock_out_at:=p_clock_out_at;
  v_method:='admin_entered_actual';
  v_method_label:='Admin-entered actual clock-out';
 END IF;
 IF v_clock_out_at IS NULL OR NOT pg_catalog.isfinite(v_clock_out_at)
  OR v_clock_out_at<=p_clock_in_at OR v_clock_out_at>v_now
  OR v_clock_out_at>p_clock_in_at+INTERVAL '48 hours'
 THEN
  RAISE EXCEPTION 'Historical clock-out must be after clock-in, already elapsed and within the supported shift window'
   USING ERRCODE='22023';
 END IF;

 SELECT COALESCE(NULLIF(pg_catalog.btrim(p.display_name),''),p.email,'Workforce member'),
  private.tt_role_in_workspace(p.id,v_ws)
 INTO v_name,v_employee_role
 FROM public.profiles p
 JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.workspace_id=v_ws AND wm.active
 WHERE p.id=p_employee_id AND p.status='active'
  AND private.tt_role_in_workspace(p.id,v_ws) IS NOT NULL;
 IF v_name IS NULL OR v_employee_role='OJT'
  OR p_employee_id='d613280d-907b-418f-b872-c0f6dd53e580'::uuid
  OR EXISTS (
   SELECT 1 FROM private.tt_ojt_shared_accounts a
   WHERE a.workspace_id=v_ws AND a.board_id=p_board_id AND a.shared_user_id=p_employee_id
  )
 THEN RAISE EXCEPTION 'Active regular employee required' USING ERRCODE='42501'; END IF;

 SELECT d.department INTO v_department
 FROM private.tt_employee_departments d
 JOIN private.tt_department_catalog c
  ON c.workspace_id=d.workspace_id AND c.name=d.department
 WHERE d.workspace_id=v_ws AND d.user_id=p_employee_id;
 IF v_department IS NULL THEN
  RAISE EXCEPTION 'Verified employee department required' USING ERRCODE='42501';
 END IF;

 SELECT e.value,e.revision INTO v_before,v_rev
 FROM public.module_state_entries e
 WHERE e.workspace_id=v_ws AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Authoritative attendance state unavailable' USING ERRCODE='55000'; END IF;
 v_state:=v_before::jsonb;
 IF v_state->>'version' IS DISTINCT FROM '1'
  OR pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array'
  OR pg_catalog.jsonb_array_length(v_state->'records')>=25000
 THEN RAISE EXCEPTION 'Attendance state invalid' USING ERRCODE='22023'; END IF;

 -- A replay returns the original receipt only when the same immutable request
 -- and payload are still present. A reused key or deleted record fails closed.
 SELECT * INTO v_existing FROM private.tt_attendance_admin_audit
 WHERE mutation_id=p_request_id;
 IF FOUND THEN
  IF v_existing.actor_id=v_actor AND v_existing.workspace_id=v_ws
   AND v_existing.board_id=p_board_id AND v_existing.action='create'
   AND v_existing.reason=v_reason AND v_existing.record_ids IS NOT DISTINCT FROM
      ARRAY(SELECT r->>'id' FROM pg_catalog.jsonb_array_elements(v_existing.after_records) r)
  THEN
   SELECT r INTO v_existing_record
   FROM pg_catalog.jsonb_array_elements(v_existing.after_records) r
   WHERE r->>'ownerId'='cloud:'||p_employee_id::text
    AND r#>>'{clockIn,timestamp}'=pg_catalog.to_char(
      p_clock_in_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    AND r#>>'{clockOut,timestamp}'=pg_catalog.to_char(
      v_clock_out_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    AND r#>>'{clockOut,manualMethod}'=CASE p_clock_out_mode
      WHEN 'standard' THEN 'standard_nine_credited_hours'
      ELSE 'admin_entered_actual' END
    AND r#>>'{clockIn,location}'=p_location
    AND r#>>'{clockIn,workNote}' IS NOT DISTINCT FROM v_note;
   IF v_existing_record IS NOT NULL AND EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') current_record
    WHERE current_record->>'id'=v_existing_record->>'id'
     AND current_record->>'ownerId'='cloud:'||p_employee_id::text
   ) THEN
    RETURN pg_catalog.jsonb_build_object(
     'mode','COMMITTED','contract','tt-admin-historical-attendance-1',
     'replayed',true,'actorId',v_actor::text,'workspaceId',v_ws::text,
     'boardId',p_board_id::text,'employeeId',p_employee_id::text,
     'recordId',v_existing_record->>'id','revision',v_existing.committed_revision,
     'clockOutAt',v_existing_record#>>'{clockOut,timestamp}',
     'clockOutMethod',v_existing_record#>>'{clockOut,manualMethod}',
     'committedAt',v_existing.committed_at);
   END IF;
  END IF;
  RAISE EXCEPTION 'Historical attendance request ID was already used; refresh the Log before retrying'
   USING ERRCODE='PT409';
 END IF;

 IF v_rev IS DISTINCT FROM p_expected_revision THEN
  RAISE EXCEPTION 'TT_ATTENDANCE_REVISION_CONFLICT' USING ERRCODE='40001';
 END IF;

 -- One attendance record per employee and Philippine work date. Also reject
 -- every interval overlap, including an open current-day session; a later
 -- active session is allowed when it begins after this historical clock-out.
 IF EXISTS (
  SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
  WHERE r->>'ownerId'='cloud:'||p_employee_id::text
   AND CASE
    WHEN pg_catalog.pg_input_is_valid(r#>>'{clockIn,timestamp}','timestamp with time zone')
    THEN ((r#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date
      =p_attendance_day
    ELSE true
   END
 ) THEN
  RAISE EXCEPTION 'Attendance already exists for this employee on the selected Philippine date'
   USING ERRCODE='PT409';
 END IF;
 IF EXISTS (
  SELECT 1 FROM pg_catalog.jsonb_array_elements(v_state->'records') r
  WHERE r->>'ownerId'='cloud:'||p_employee_id::text
   AND CASE
    WHEN pg_catalog.pg_input_is_valid(r#>>'{clockIn,timestamp}','timestamp with time zone')
    THEN (r#>>'{clockIn,timestamp}')::timestamptz<v_clock_out_at
    ELSE true
   END
   AND CASE
    WHEN r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb THEN true
    WHEN pg_catalog.pg_input_is_valid(r#>>'{clockOut,timestamp}','timestamp with time zone')
    THEN (r#>>'{clockOut,timestamp}')::timestamptz>p_clock_in_at
    ELSE true
   END
 ) THEN
  RAISE EXCEPTION 'Historical attendance overlaps another session for this employee'
   USING ERRCODE='PT409';
 END IF;

 v_record:=pg_catalog.jsonb_build_object(
  'id',v_id::text,'ownerId','cloud:'||p_employee_id::text,'ownerName',v_name,
  'createdAt',pg_catalog.to_char(v_now AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'updatedAt',pg_catalog.to_char(v_now AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'clockIn',pg_catalog.jsonb_build_object(
   'timestamp',pg_catalog.to_char(p_clock_in_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'location',p_location,'department',v_department,'workNote',v_note,
   'geo',pg_catalog.jsonb_build_object('status','not_captured',
    'source','admin-manual-clockin','recordedBy',v_actor::text,'recordedAt',v_now)),
  'clockOut',pg_catalog.jsonb_build_object(
   'timestamp',pg_catalog.to_char(v_clock_out_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'location',p_location,'department',v_department,
   'automatic',false,'reason','admin_manual_clock_out',
   'manualMethod',v_method,'manualMethodLabel',v_method_label,
   'geo',pg_catalog.jsonb_build_object('status','not_captured',
    'source','admin-manual-clockout','recordedBy',v_actor::text,'recordedAt',v_now)));

 v_state:=pg_catalog.jsonb_set(v_state,'{records}',
  (v_state->'records')||pg_catalog.jsonb_build_array(v_record),true);
 IF NOT COALESCE(public.module_state_invariants_valid(
  'time-tracker','timetracker.attendance.v1',v_state::text),false)
 THEN RAISE EXCEPTION 'Historical attendance violates attendance invariants' USING ERRCODE='23514'; END IF;

 INSERT INTO public.module_state_entries(
  workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by,updated_at)
 VALUES(v_ws,'time-tracker','timetracker.attendance.v1.backup','shared','*',
  v_before,1,v_actor,v_now)
 ON CONFLICT ON CONSTRAINT module_state_entries_pkey DO UPDATE
 SET value=EXCLUDED.value,revision=public.module_state_entries.revision+1,
  updated_by=v_actor,updated_at=v_now;
 UPDATE public.module_state_entries SET value=v_state::text,revision=revision+1,
  updated_by=v_actor,updated_at=v_now
 WHERE workspace_id=v_ws AND module_id='time-tracker'
  AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*'
 RETURNING revision INTO v_next;
 IF v_next IS NULL OR v_next<=v_rev THEN
  RAISE EXCEPTION 'Attendance revision did not advance' USING ERRCODE='55000';
 END IF;

 INSERT INTO private.tt_attendance_admin_audit(
  mutation_id,workspace_id,board_id,actor_id,action,record_ids,
  base_revision,committed_revision,before_records,after_records,reason,committed_at)
 VALUES(p_request_id,v_ws,p_board_id,v_actor,'create',ARRAY[v_id::text],
  v_rev,v_next,'[]'::jsonb,pg_catalog.jsonb_build_array(v_record),v_reason,v_now);

 -- Build the projection row through the existing audited manual clock-in
 -- exception, then finalize it through the already-approved manual clock-out
 -- projection path. Both calls are in this transaction; no ACTIVE state is
 -- externally visible and no scheduler enrollment is written.
 v_projection_seed:=v_record||pg_catalog.jsonb_build_object('clockOut',NULL);
 PERFORM private.tt_board_projection_upsert(
  p_board_id,v_ws,p_employee_id,v_projection_seed,v_next,'clock-in');
 PERFORM private.tt_attendance_admin_sync_projection(
  p_board_id,v_ws,v_actor,v_record,v_next);

 IF EXISTS (
  SELECT 1 FROM private.tt_auto_clockout_sessions
  WHERE workspace_id=v_ws AND board_id=p_board_id AND record_id=v_id
 ) THEN
  RAISE EXCEPTION 'Historical completed attendance must never enter automatic clock-out enrollment'
   USING ERRCODE='55000';
 END IF;

 NOTIFY pgrst,'reload schema';
 RETURN pg_catalog.jsonb_build_object(
  'mode','COMMITTED','contract','tt-admin-historical-attendance-1',
  'replayed',false,'actorId',v_actor::text,'workspaceId',v_ws::text,
  'boardId',p_board_id::text,'employeeId',p_employee_id::text,
  'recordId',v_id::text,'revision',v_next,
  'clockOutAt',pg_catalog.to_char(v_clock_out_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'clockOutMethod',v_method,'committedAt',v_now);
END;
$function$;
ALTER FUNCTION public.timetracker_attendance_admin_create_historical(p_board_id uuid, p_employee_id uuid, p_attendance_day date, p_clock_in_at timestamp with time zone, p_clock_out_at timestamp with time zone, p_clock_out_mode text, p_location text, p_work_note text, p_reason text, p_expected_revision bigint, p_request_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.timetracker_attendance_admin_create_historical(p_board_id uuid, p_employee_id uuid, p_attendance_day date, p_clock_in_at timestamp with time zone, p_clock_out_at timestamp with time zone, p_clock_out_mode text, p_location text, p_work_note text, p_reason text, p_expected_revision bigint, p_request_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_attendance_admin_create_historical(p_board_id uuid, p_employee_id uuid, p_attendance_day date, p_clock_in_at timestamp with time zone, p_clock_out_at timestamp with time zone, p_clock_out_mode text, p_location text, p_work_note text, p_reason text, p_expected_revision bigint, p_request_id uuid) TO "authenticated";

-- public.timetracker_ojt_admin_attendance(p_board_id uuid)
CREATE OR REPLACE FUNCTION public.timetracker_ojt_admin_attendance(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_ws uuid;
BEGIN
 v_ws:=private.tt_ojt_admin(p_board_id);
 RETURN pg_catalog.jsonb_build_object(
  'contract','tt-ojt-admin-attendance-1',
  'actorId',auth.uid()::text,
  'workspaceId',v_ws::text,
  'boardId',p_board_id::text,
  'records',COALESCE((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
     'id',a.id::text,'internId',a.intern_id::text,'name',a.intern_name,
     'closureMethod',a.closure_method,'scheduledCutoff',CASE WHEN a.clock_out_at IS NULL THEN private.tt_ojt_cutoff((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id)) END,'clockIn',a.clock_in_at,'clockOut',a.clock_out_at,
     'location',a.location,'workNote',a.work_note,'revision',a.revision)
     ORDER BY a.clock_in_at DESC)
    FROM (SELECT * FROM private.tt_ojt_attendance
     WHERE workspace_id=v_ws AND board_id=p_board_id
     ORDER BY clock_in_at DESC LIMIT 100) a
   ),'[]'::jsonb)
 );
END $function$;
ALTER FUNCTION public.timetracker_ojt_admin_attendance(p_board_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.timetracker_ojt_admin_attendance(p_board_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_admin_attendance(p_board_id uuid) TO "authenticated";

-- public.timetracker_ojt_admin_mutate(p_board_id uuid, p_record_id uuid, p_action text, p_patch jsonb, p_reason text, p_expected_revision bigint)
CREATE OR REPLACE FUNCTION public.timetracker_ojt_admin_mutate(p_board_id uuid, p_record_id uuid, p_action text, p_patch jsonb, p_reason text, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_ws uuid;
 v_existing private.tt_ojt_attendance%ROWTYPE;
 v_updated private.tt_ojt_attendance%ROWTYPE;
 v_intern uuid;
 v_role text;
 v_now timestamptz:=pg_catalog.clock_timestamp();
 v_clock_in timestamptz;
 v_clock_out timestamptz;
 v_location text;
 v_note text;
 v_reason text:=pg_catalog.btrim(COALESCE(p_reason,''));
 v_revision bigint;
BEGIN
 v_ws:=private.tt_ojt_admin(p_board_id);
 v_role:=public.module_role_for('time-tracker',auth.uid());
 IF p_record_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1
   OR p_action NOT IN ('correct-time','edit','delete') OR p_action IS NULL
   OR p_patch IS NULL OR pg_catalog.jsonb_typeof(p_patch)<>'object'
   OR (p_action IN ('edit','correct-time') AND v_reason='') OR pg_catalog.length(v_reason)>500 THEN
  RAISE EXCEPTION 'Invalid signed intern attendance administration request'
   USING ERRCODE='22023';
 END IF;
 IF p_action IN ('edit','delete') AND NOT (
   v_role='System Admin' OR COALESCE(public.apsyntra_role_is_bootstrap(),false)) THEN
  RAISE EXCEPTION 'System Admin required for intern edit or delete'
   USING ERRCODE='42501';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.jsonb_object_keys(p_patch) AS k(key)
     WHERE k.key NOT IN ('clockInAt','clockOutAt','location','workNote')) OR
    (p_action='correct-time' AND EXISTS(
      SELECT 1 FROM pg_catalog.jsonb_object_keys(p_patch) AS k(key)
      WHERE k.key NOT IN ('clockInAt','clockOutAt'))) OR
    (p_action='delete' AND p_patch<>'{}'::jsonb) OR
    (p_action<>'delete' AND p_patch='{}'::jsonb) THEN
  RAISE EXCEPTION 'Unsupported intern attendance patch'
   USING ERRCODE='22023';
 END IF;
 SELECT intern_id INTO v_intern
 FROM private.tt_ojt_attendance
 WHERE id=p_record_id AND workspace_id=v_ws AND board_id=p_board_id;
 IF v_intern IS NULL THEN
  RAISE EXCEPTION 'Intern attendance record unavailable' USING ERRCODE='PT409';
 END IF;
 -- Matches the intern-scoped lock used by the regular OJT clock-in/out RPC.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  v_ws::text||':tt-ojt:'||v_intern::text,0));
 SELECT * INTO v_existing FROM private.tt_ojt_attendance
 WHERE id=p_record_id AND workspace_id=v_ws AND board_id=p_board_id
 FOR UPDATE;
 IF NOT FOUND OR v_existing.intern_id IS DISTINCT FROM v_intern OR
    v_existing.revision IS DISTINCT FROM p_expected_revision THEN
  RAISE EXCEPTION 'OJT_REVISION_CONFLICT: refresh attendance before making changes'
   USING ERRCODE='40001';
 END IF;
 IF p_action='delete' THEN
  INSERT INTO private.tt_ojt_audit(
    workspace_id,board_id,actor_id,intern_id,record_id,action,
    before_row,after_row,reason)
   VALUES(v_ws,p_board_id,auth.uid(),v_intern,p_record_id,'admin-delete',
     pg_catalog.to_jsonb(v_existing),NULL,v_reason);
  DELETE FROM private.tt_ojt_attendance WHERE id=p_record_id;
  v_revision:=p_expected_revision+1;
 ELSE
  v_clock_in:=v_existing.clock_in_at;
  v_clock_out:=v_existing.clock_out_at;
  v_location:=v_existing.location;
  v_note:=v_existing.work_note;
  IF p_patch ? 'clockInAt' THEN
   IF pg_catalog.jsonb_typeof(p_patch->'clockInAt')<>'string' THEN
    RAISE EXCEPTION 'Invalid corrected clock-in timestamp' USING ERRCODE='22023';
   END IF;
   v_clock_in:=(p_patch->>'clockInAt')::timestamptz;
  END IF;
  IF p_patch ? 'clockOutAt' THEN
   IF pg_catalog.jsonb_typeof(p_patch->'clockOutAt')<>'string' THEN
    RAISE EXCEPTION 'Invalid corrected clock-out timestamp' USING ERRCODE='22023';
   END IF;
   IF v_existing.clock_out_at IS NULL AND p_action='correct-time' THEN
    RAISE EXCEPTION 'Time corrections cannot create a clock-out'
     USING ERRCODE='22023';
   END IF;
   v_clock_out:=(p_patch->>'clockOutAt')::timestamptz;
  END IF;
  IF p_patch ? 'location' THEN
   IF pg_catalog.jsonb_typeof(p_patch->'location')<>'string' THEN
    RAISE EXCEPTION 'Invalid attendance location' USING ERRCODE='22023';
   END IF;
   v_location:=p_patch->>'location';
  END IF;
  IF p_patch ? 'workNote' THEN
   IF pg_catalog.jsonb_typeof(p_patch->'workNote')<>'string' THEN
    RAISE EXCEPTION 'Invalid attendance work note' USING ERRCODE='22023';
   END IF;
   v_note:=NULLIF(pg_catalog.btrim(p_patch->>'workNote'),'');
  END IF;
  
 IF v_clock_in IS DISTINCT FROM v_existing.clock_in_at AND NOT (p_patch ? 'clockOutAt')
 AND v_existing.closure_method IN ('nine_credited_hours','approved_overtime') THEN
  v_clock_out:=private.tt_duration_ot_cutoff(v_clock_in,private.tt_auto_clockout_threshold(v_clock_in),
   coalesce((SELECT minutes FROM private.tt_ojt_duration_requests WHERE record_id=p_record_id AND status='Approved'),0));
 END IF;
 IF v_clock_in IS NULL OR (v_clock_out IS NULL AND v_clock_in IS DISTINCT FROM v_existing.clock_in_at AND (v_clock_in AT TIME ZONE 'Asia/Manila')::date<(v_now AT TIME ZONE 'Asia/Manila')::date) OR v_clock_in>v_now+INTERVAL '2 minutes'
    OR (v_clock_out IS NOT NULL AND
      (v_clock_out<v_clock_in OR v_clock_out>v_now+INTERVAL '2 minutes'))
    OR v_location NOT IN (
      'Office-Base Duty','Offsite (Home)','Local Field Works',
      'Out of Town Assignment','International Field Assignments')
    OR pg_catalog.length(COALESCE(v_note,''))>500
    OR (v_location='Offsite (Home)' AND COALESCE(v_note,'')='') THEN
   RAISE EXCEPTION 'Invalid corrected attendance timestamps, location or work note'
     USING ERRCODE='22023';
  END IF;
  UPDATE private.tt_ojt_attendance SET
   clock_in_at=v_clock_in,clock_out_at=v_clock_out, closure_method=CASE WHEN (p_patch ? 'clockOutAt') AND v_clock_out IS DISTINCT FROM v_existing.clock_out_at THEN 'administrator' ELSE closure_method END,
   location=v_location,work_note=v_note,
   clock_out_actor=CASE WHEN (p_patch ? 'clockOutAt') AND v_clock_out IS DISTINCT FROM v_existing.clock_out_at THEN auth.uid() WHEN v_existing.clock_out_at IS NULL
     AND v_clock_out IS NOT NULL THEN auth.uid() ELSE clock_out_actor END
  WHERE id=p_record_id
  RETURNING * INTO v_updated;
  v_revision:=v_updated.revision;
  INSERT INTO private.tt_ojt_audit(
    workspace_id,board_id,actor_id,intern_id,record_id,action,
    before_row,after_row,reason)
   VALUES(v_ws,p_board_id,auth.uid(),v_intern,p_record_id,
     'admin-'||p_action,pg_catalog.to_jsonb(v_existing),
     pg_catalog.to_jsonb(v_updated),v_reason);
 END IF;
 RETURN pg_catalog.jsonb_build_object('contract','tt-ojt-admin-mutate-1',
   'mode','COMMITTED','actorId',auth.uid()::text,
   'workspaceId',v_ws::text,'boardId',p_board_id::text,
   'recordId',p_record_id::text,'action',p_action,
   'revision',v_revision,'committedAt',v_now);
END $function$;
ALTER FUNCTION public.timetracker_ojt_admin_mutate(p_board_id uuid, p_record_id uuid, p_action text, p_patch jsonb, p_reason text, p_expected_revision bigint) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.timetracker_ojt_admin_mutate(p_board_id uuid, p_record_id uuid, p_action text, p_patch jsonb, p_reason text, p_expected_revision bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_admin_mutate(p_board_id uuid, p_record_id uuid, p_action text, p_patch jsonb, p_reason text, p_expected_revision bigint) TO "authenticated";

-- public.timetracker_ot_decide(p_board_id uuid, p_request_id uuid, p_decision text)
CREATE OR REPLACE FUNCTION public.timetracker_ot_decide(p_board_id uuid, p_request_id uuid, p_decision text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_ws uuid;
 v_actor uuid:=auth.uid();
 v_owner uuid;
 v_source text;
 v_status text;
 v_bootstrap boolean;
 v_manual_admin boolean; v_hr boolean; v_ot_approver boolean;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);
 v_manual_admin:=COALESCE(private.tt_role_in_workspace(v_actor,v_ws)='System Admin',false);
 v_hr:=COALESCE(private.tt_role_in_workspace(v_actor,v_ws)='HR',false);
 v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_actor),false);
 IF p_decision NOT IN ('Approved','Rejected') OR p_request_id IS NULL THEN
  RAISE EXCEPTION 'Invalid OT decision' USING ERRCODE='22023';
 END IF;
 IF NOT v_ot_approver THEN
  RAISE EXCEPTION 'Bootstrap administrator OT approval required' USING ERRCODE='42501';
 END IF;
 SELECT owner_id,submission_source INTO v_owner,v_source
 FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND status='Submitted' AND ot_policy='legacy-range' AND ot_policy='legacy-range';
 IF NOT FOUND THEN
  RAISE EXCEPTION 'OT request changed or not found' USING ERRCODE='PT409';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(
   v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 SELECT owner_id,submission_source INTO v_owner,v_source
 FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND status='Submitted' AND ot_policy='legacy-range' AND ot_policy='legacy-range'
 FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'OT request changed or not found' USING ERRCODE='PT409';
 END IF;
 IF v_owner=v_actor AND NOT v_bootstrap THEN
  RAISE EXCEPTION 'Self-approval is not permitted' USING ERRCODE='42501';
 END IF;
 IF v_source='manual_admin' THEN
  IF NOT v_ot_approver THEN
   RAISE EXCEPTION 'System Admin manual OT review required' USING ERRCODE='42501';
  END IF;
 ELSE
  IF NOT v_ot_approver THEN
   RAISE EXCEPTION 'Bootstrap administrator OT approval required' USING ERRCODE='42501';
  END IF;
 END IF;
 UPDATE public.timetracker_ot_requests SET status=p_decision,
  decided_by=v_actor,decided_at=clock_timestamp()
 WHERE id=p_request_id AND workspace_id=v_ws AND status='Submitted' AND ot_policy='legacy-range' AND ot_policy='legacy-range'
 RETURNING status INTO v_status;
 IF v_status IS NULL THEN
  RAISE EXCEPTION 'Concurrent OT decision conflict' USING ERRCODE='PT409';
 END IF;
 INSERT INTO public.timetracker_ot_audit
  (workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,lower(p_decision),
  jsonb_build_object('submissionSource',v_source));
 RETURN jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,
  'status',v_status,'decidedBy',v_actor::text,'submissionSource',v_source);
END
$function$;
ALTER FUNCTION public.timetracker_ot_decide(p_board_id uuid, p_request_id uuid, p_decision text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.timetracker_ot_decide(p_board_id uuid, p_request_id uuid, p_decision text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_decide(p_board_id uuid, p_request_id uuid, p_decision text) TO "authenticated";

-- public.timetracker_ot_withdraw(p_board_id uuid, p_request_id uuid)
CREATE OR REPLACE FUNCTION public.timetracker_ot_withdraw(p_board_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_ws uuid;
 v_actor uuid:=auth.uid();
 v_owner uuid;
 v_source text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 SELECT owner_id INTO v_owner FROM public.timetracker_ot_requests
 WHERE id=p_request_id AND workspace_id=v_ws AND status='Submitted'
 AND coalesce(submitted_by,CASE WHEN submission_source='employee' THEN owner_id END)=v_actor;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Pending OT request unavailable to its creator' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(v_ws::text||':time-tracker:attendance:'||v_owner::text,0));
 UPDATE public.timetracker_ot_requests SET status='Withdrawn',
  decided_by=v_actor,decided_at=clock_timestamp()
 WHERE id=p_request_id AND workspace_id=v_ws AND status='Submitted'
 AND coalesce(submitted_by,CASE WHEN submission_source='employee' THEN owner_id END)=v_actor
 RETURNING submission_source INTO v_source;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'OT request changed or no longer pending' USING ERRCODE='PT409';
 END IF;
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 VALUES(v_ws,p_request_id,v_actor,'withdrawn',jsonb_build_object('submissionSource',v_source));
 RETURN jsonb_build_object('id',p_request_id::text,'workspaceId',v_ws::text,
  'status','Withdrawn','withdrawnBy',v_actor::text);
END
$function$;
ALTER FUNCTION public.timetracker_ot_withdraw(p_board_id uuid, p_request_id uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.timetracker_ot_withdraw(p_board_id uuid, p_request_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ot_withdraw(p_board_id uuid, p_request_id uuid) TO "authenticated";

-- public.tool_traceability_inventory_set_stock_v2(p_workspace_id uuid, p_tool_id text, p_quantity integer, p_expected_version bigint)
CREATE OR REPLACE FUNCTION public.tool_traceability_inventory_set_stock_v2(p_workspace_id uuid, p_tool_id text, p_quantity integer, p_expected_version bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE t public.tool_traceability_tools%rowtype; old_quantity integer;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS NULL OR NOT private.tool_traceability_can_manage(p_workspace_id) THEN
  RAISE EXCEPTION 'Inventory management denied' USING ERRCODE='42501';
 END IF;
 IF p_tool_id IS NULL OR p_tool_id !~ '^(tt-tool-[a-zA-Z0-9-]{20,100}|[0-9]{1,30})$'
    OR p_quantity IS NULL OR p_quantity<0 OR p_quantity>100000
    OR p_expected_version IS NULL OR p_expected_version<1 THEN
  RAISE EXCEPTION 'Invalid stock adjustment' USING ERRCODE='22023';
 END IF;
 SELECT * INTO t FROM public.tool_traceability_tools
 WHERE workspace_id=p_workspace_id AND id=p_tool_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Equipment not found' USING ERRCODE='P0002'; END IF;
 IF t.version<>p_expected_version THEN RAISE EXCEPTION 'Inventory changed; refresh and retry' USING ERRCODE='40001'; END IF;
 IF p_quantity<t.borrowed_quantity THEN RAISE EXCEPTION 'Stock cannot be below borrowed quantity' USING ERRCODE='22023'; END IF;
 old_quantity:=t.stock_quantity;
 UPDATE public.tool_traceability_tools SET stock_quantity=p_quantity,version=version+1,updated_at=now()
 WHERE workspace_id=p_workspace_id AND id=p_tool_id RETURNING * INTO t;
 INSERT INTO public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
 VALUES(p_workspace_id,'tool',p_tool_id,auth.uid(),'tool_stock_adjusted',
 jsonb_build_object('previous',old_quantity,'new',p_quantity,'version',t.version));
 RETURN private.tool_traceability_tool_json(t);
END $function$;
ALTER FUNCTION public.tool_traceability_inventory_set_stock_v2(p_workspace_id uuid, p_tool_id text, p_quantity integer, p_expected_version bigint) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.tool_traceability_inventory_set_stock_v2(p_workspace_id uuid, p_tool_id text, p_quantity integer, p_expected_version bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.tool_traceability_inventory_set_stock_v2(p_workspace_id uuid, p_tool_id text, p_quantity integer, p_expected_version bigint) TO "authenticated";

-- public.wm_get_board_items_page(p_board_id uuid, p_after_position integer, p_after_id uuid, p_limit integer)
CREATE OR REPLACE FUNCTION public.wm_get_board_items_page(p_board_id uuid, p_after_position integer DEFAULT NULL::integer, p_after_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  out_json jsonb;
  v_counts jsonb := NULL;
  v_limit integer;
BEGIN
  IF (p_after_position IS NULL) <> (p_after_id IS NULL) THEN
    RAISE EXCEPTION 'Cursor position and id must both be supplied' USING ERRCODE = '22023';
  END IF;
  IF p_after_position < 0 THEN
    RAISE EXCEPTION 'Cursor position must be non-negative' USING ERRCODE = '22023';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500 THEN
    RAISE EXCEPTION 'Page size must be between 1 and 500' USING ERRCODE = '22023';
  END IF;
  IF NOT public.work_board_access(p_board_id, 'view') THEN
    RAISE EXCEPTION 'Board access denied' USING ERRCODE = '42501';
  END IF;

  v_limit := p_limit;

  IF p_after_position IS NULL THEN
    WITH item_counts AS MATERIALIZED (
      SELECT i.group_id,
             count(*) AS total_count,
             count(*) FILTER (WHERE i.archived_at IS NULL) AS active_count,
             count(*) FILTER (WHERE i.archived_at IS NOT NULL) AS archived_count
      FROM public.work_board_items i
      WHERE i.board_id = p_board_id
      GROUP BY i.group_id
    ), board_counts AS MATERIALIZED (
      SELECT coalesce(sum(total_count), 0)::bigint AS total_count,
             coalesce(sum(active_count), 0)::bigint AS active_count,
             coalesce(sum(archived_count), 0)::bigint AS archived_count
      FROM item_counts
    ), group_count_payload AS (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'group_id', group_id,
            'total_count', total_count,
            'active_count', active_count,
            'archived_count', archived_count
          ) ORDER BY group_id
        ),
        '[]'::jsonb
      ) AS groups
      FROM item_counts
    )
    SELECT jsonb_build_object(
      'total_count', board_counts.total_count,
      'active_count', board_counts.active_count,
      'archived_count', board_counts.archived_count,
      'groups', group_count_payload.groups
    )
    INTO v_counts
    FROM board_counts
    CROSS JOIN group_count_payload;
  END IF;

  WITH candidates AS MATERIALIZED (
    SELECT i.*
    FROM public.work_board_items i
    WHERE i.board_id = p_board_id
      AND (
        p_after_position IS NULL
        OR (i.position, i.id) > (p_after_position, p_after_id)
      )
    ORDER BY i.position, i.id
    LIMIT v_limit + 1
  ), page AS MATERIALIZED (
    SELECT c.*
    FROM candidates c
    ORDER BY c.position, c.id
    LIMIT v_limit
  ), item_payload AS (
    SELECT coalesce(
      jsonb_agg(to_jsonb(p) ORDER BY p.position, p.id),
      '[]'::jsonb
    ) AS items
    FROM page p
  ), value_payload AS (
    SELECT coalesce(
      jsonb_agg(
        jsonb_build_object(
          'item_id', v.item_id,
          'column_id', v.column_id,
          'value', v.value,
          'updated_at', v.updated_at
        ) ORDER BY v.item_id, v.column_id
      ),
      '[]'::jsonb
    ) AS values_json
    FROM page p
    JOIN public.work_board_item_values v ON v.item_id = p.id
    JOIN public.work_board_columns c
      ON c.id = v.column_id AND c.board_id = p_board_id
  ), page_state AS (
    SELECT count(*) > v_limit AS has_more
    FROM candidates
  ), tail AS (
    SELECT p.position, p.id
    FROM page p
    ORDER BY p.position DESC, p.id DESC
    LIMIT 1
  )
  SELECT jsonb_build_object(
    'items', item_payload.items,
    'values', value_payload.values_json,
    'has_more', page_state.has_more,
    'next_cursor', CASE
      WHEN page_state.has_more AND tail.id IS NOT NULL
      THEN jsonb_build_object('position', tail.position, 'id', tail.id)
      ELSE NULL
    END,
    'counts', v_counts
  )
  INTO out_json
  FROM item_payload
  CROSS JOIN value_payload
  CROSS JOIN page_state
  LEFT JOIN tail ON true;

  RETURN out_json;
END;
$function$;
ALTER FUNCTION public.wm_get_board_items_page(p_board_id uuid, p_after_position integer, p_after_id uuid, p_limit integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wm_get_board_items_page(p_board_id uuid, p_after_position integer, p_after_id uuid, p_limit integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wm_get_board_items_page(p_board_id uuid, p_after_position integer, p_after_id uuid, p_limit integer) TO "authenticated";

-- public.wm_import_board_wizard_extended_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
CREATE OR REPLACE FUNCTION public.wm_import_board_wizard_extended_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  actor uuid := auth.uid();
  b public.work_boards%rowtype;
  target_group uuid;
  gp jsonb;
  match_policy jsonb;
  behavior text;
  match_column_id text;
  match_source text;
  match_target uuid;
  match_type text;
  match_system_key text;
  match_value text;
  current_key text;
  known_keys text[] := array[]::text[];
  mapping jsonb;
  definition jsonb;
  record_row jsonb;
  mappings jsonb;
  new_columns jsonb;
  row_values jsonb;
  map_by_source jsonb := '{}'::jsonb;
  columns_by_source jsonb := '{}'::jsonb;
  column_meta_by_source jsonb := '{}'::jsonb;
  column_meta jsonb;
  source_column_system_key text;
  source_column_key text;
  source_name text;
  source_column_id uuid;
  source_column_type text;
  new_name text;
  new_type text;
  created_column uuid;
  item_name text;
  v_import_item_id uuid;
  version_expected timestamptz;
  matches_found integer;
  position_new integer;
  item_mapping_count integer := 0;
  created_items integer := 0;
  updated_items integer := 0;
  skipped_items integer := 0;
  created_columns integer := 0;
  created_groups integer := 0;
  row_count integer;
  column_count integer;
  mapped_value jsonb;
  col_name text;
  column_options jsonb;
  extended_text text;
  extended_type text;
  extended_limit integer;
begin
  if actor is null or not private.wm_board_config_session_active() then
    raise exception 'Active signed board session required' using errcode = '42501';
  end if;
  if coalesce(jsonb_typeof(p_payload),'') <> 'object' or p_payload->>'contract' is distinct from 'm143-v2' then
    raise exception 'Unsupported wizard import contract' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(p_payload->'mappings'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'rows'),'') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'newColumns'),'') <> 'array' or coalesce(jsonb_typeof(p_payload->'group'),'') <> 'object'
     or coalesce(jsonb_typeof(p_payload->'matches'),'') <> 'object' then
    raise exception 'Wizard import requires mappings, rows, group, columns and matching policy' using errcode = '22023';
  end if;
  row_count := jsonb_array_length(p_payload->'rows');
  if row_count not between 1 and 5000 then raise exception 'Wizard import must contain 1-5000 rows' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'mappings') not between 1 and 31 then
    raise exception 'Wizard mapping count must be 1-31' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload->'newColumns') > 30 then raise exception 'Too many new columns' using errcode = '54000'; end if;
  if jsonb_array_length(p_payload->'newColumns')>0 then
    if not private.wm_board_config_session_active()
       or not public.work_board_access(p_board_id,'manage') then
      raise exception 'Board manage permission required for wizard-created columns'
        using errcode='42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_board_id::text, 0));
  select * into b from public.work_boards where id=p_board_id for update;
  if b.id is null or b.status <> 'active' or not public.work_board_access(p_board_id,'edit') then
    raise exception 'Active Board edit access is required' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or b.updated_at is distinct from p_expected_updated_at then
    raise exception 'Board changed after preview; refresh and review before retry' using errcode = 'PT409';
  end if;
  perform 1 from public.work_board_groups where board_id=p_board_id for update;
  perform 1 from public.work_board_columns where board_id=p_board_id for update;
  perform 1 from public.work_board_items where board_id=p_board_id and archived_at is null for update;
  perform 1 from public.work_board_item_values v
    join public.work_board_items i on i.id=v.item_id
    where i.board_id=p_board_id and i.archived_at is null for update of v;
  perform 1 from public.work_board_members where board_id=p_board_id for share;

  -- Import writes are coalesced into one board invalidation below.
  perform pg_catalog.set_config('apsyntra.realtime_suppress', 'on', true);

  gp := p_payload->'group';
  if gp->>'action' = 'existing' then
    begin target_group := (gp->>'groupId')::uuid;
    exception when others then raise exception 'Invalid destination Group ID' using errcode = '22023'; end;
    if not exists (select 1 from public.work_board_groups where id=target_group and board_id=p_board_id) then
      raise exception 'Destination Group no longer belongs to this Board' using errcode = '23503';
    end if;
  elsif gp->>'action' = 'create' then
    new_name := btrim(coalesce(gp->>'name',''));
    if char_length(new_name) not between 1 and 120 then raise exception 'New Group name length is invalid' using errcode = '22023'; end if;
    if exists (select 1 from public.work_board_groups where board_id=p_board_id and lower(btrim(title))=lower(new_name)) then
      raise exception 'Group name now collides with an existing Group' using errcode = 'PT409';
    end if;
    target_group := public.wm_add_board_group(p_board_id,new_name);
    created_groups := 1;
  else
    raise exception 'Unsupported Group action' using errcode = '22023';
  end if;

  select count(*) into column_count from public.work_board_columns where board_id=p_board_id;
  if column_count + jsonb_array_length(p_payload->'newColumns') > 30 then
    raise exception 'The Board supports at most 30 columns' using errcode = '54000';
  end if;
  -- Source headers and destination targets are unique in this transaction.
  mappings := p_payload->'mappings';
  for mapping in select value from jsonb_array_elements(mappings) loop
    if coalesce(jsonb_typeof(mapping),'') <> 'object' then raise exception 'Invalid mapping object' using errcode = '22023'; end if;
    source_name := btrim(coalesce(mapping->>'source',''));
    if source_name='' or char_length(source_name)>240 or map_by_source ? source_name then
      raise exception 'Missing or repeated source header' using errcode = '22023';
    end if;
    if coalesce(mapping->>'action','') not in ('item','skip','existing','create') then
      raise exception 'Unsupported mapping action' using errcode = '22023';
    end if;
    if mapping->>'action' = 'item' then item_mapping_count := item_mapping_count + 1; end if;
    map_by_source := map_by_source || jsonb_build_object(source_name,mapping);
  end loop;
  if item_mapping_count<>1 then raise exception 'Map exactly one primary Item column' using errcode = '22023'; end if;

  new_columns := p_payload->'newColumns';
  for definition in select value from jsonb_array_elements(new_columns) loop
    if coalesce(jsonb_typeof(definition),'')<>'object' then raise exception 'Invalid new column definition' using errcode = '22023'; end if;
    source_name := btrim(coalesce(definition->>'source',''));
    new_name := btrim(coalesce(definition->>'name',''));
    new_type := definition->>'type';
    if char_length(new_name) not between 1 and 80 or source_name='' or columns_by_source ? source_name
       or coalesce(map_by_source->source_name->>'action','') <> 'create'
       or coalesce(map_by_source->source_name->>'name','') <> new_name
       or coalesce(map_by_source->source_name->>'columnType','') <> new_type then
      raise exception 'New column definition is inconsistent with the reviewed mapping' using errcode = '22023';
    end if;
    if coalesce(new_type,'') not in ('text','long_text','number','date','people','checkbox','timeline','email','url') then
      raise exception 'New choice/status columns require explicit configured option approval' using errcode = '22023';
    end if;
    if exists(select 1 from public.work_board_columns where board_id=p_board_id and lower(name)=lower(new_name)) then
      raise exception 'A proposed column name now conflicts' using errcode = 'PT409';
    end if;
    if coalesce(definition->'config','{}'::jsonb)<>'{}'::jsonb then
      raise exception 'Custom column configuration is not supported by contract m143-v1' using errcode = '22023';
    end if;
    created_column := public.wm_add_board_column(p_board_id,new_name,new_type,'{}'::jsonb);
    select c.name, c.data_type, c.system_key, c.column_key
      into col_name, source_column_type, source_column_system_key, source_column_key
      from public.work_board_columns c
     where c.id=created_column and c.board_id=p_board_id;
    if col_name is null then
      raise exception 'Created import column could not be re-read' using errcode = '23503';
    end if;
    columns_by_source := columns_by_source || jsonb_build_object(source_name,created_column::text);
    column_meta_by_source := column_meta_by_source || jsonb_build_object(source_name,
      jsonb_build_object('id',created_column,'name',col_name,'data_type',source_column_type,
        'system_key',source_column_system_key,'column_key',source_column_key));
    created_columns := created_columns + 1;
  end loop;

  for mapping in select value from jsonb_array_elements(mappings) loop
    source_name := mapping->>'source';
    if mapping->>'action'='create' and not (columns_by_source ? source_name) then
      raise exception 'New column mapping lacks a column definition' using errcode = '22023';
    end if;
    if mapping->>'action'='existing' then
      begin source_column_id := (mapping->>'columnId')::uuid;
      exception when others then raise exception 'Invalid existing column identifier' using errcode = '22023'; end;
      select c.name, c.data_type, c.system_key, c.column_key
        into col_name, source_column_type, source_column_system_key, source_column_key
        from public.work_board_columns c
       where c.id=source_column_id and c.board_id=p_board_id and c.system_key is distinct from 'title';
      if col_name is null then raise exception 'Existing destination column is not available' using errcode = '23503'; end if;
      if exists(select 1 from jsonb_each_text(columns_by_source) x where x.value=source_column_id::text) then
        raise exception 'Two source headers target one destination column' using errcode = '22023';
      end if;
      columns_by_source := columns_by_source || jsonb_build_object(source_name,source_column_id::text);
      column_meta_by_source := column_meta_by_source || jsonb_build_object(source_name,
        jsonb_build_object('id',source_column_id,'name',col_name,'data_type',source_column_type,
          'system_key',source_column_system_key,'column_key',source_column_key));
    end if;
  end loop;

  match_policy := p_payload->'matches';
  behavior := match_policy->>'behavior';
  if coalesce(behavior,'') not in ('add-new','skip','update') then raise exception 'Unknown match policy' using errcode = '22023'; end if;
  match_column_id := match_policy->>'matchColumnId';
  if behavior <> 'add-new' then
    if coalesce(match_column_id,'')='' then raise exception 'Matching column is required' using errcode = '22023'; end if;
    if gp->>'action'='create' and behavior='update' then raise exception 'Cannot update against a newly created Group' using errcode = '22023'; end if;
    if match_column_id<>'item' then
      begin match_target:=match_column_id::uuid;
      exception when others then raise exception 'Invalid match column identifier' using errcode = '22023'; end;
      select data_type,system_key into match_type,match_system_key
        from public.work_board_columns where id=match_target and board_id=p_board_id;
      if match_type not in ('text','email','url','dropdown','status') then
        raise exception 'Matching currently supports Item, Text, Email, URL, Dropdown or Status only' using errcode = '22023';
      end if;
      select x.key into match_source from jsonb_each(columns_by_source) x where x.value#>>'{}'=match_target::text;
      if match_source is null then raise exception 'Match column must be included in the mapped import' using errcode = '22023'; end if;
    else
      select value->>'source' into match_source from jsonb_each(map_by_source) x(key,value) where value->>'action'='item';
    end if;
  end if;

  if behavior <> 'update' then
    select coalesce(max(position),-1)+1 into position_new
      from public.work_board_items
      where board_id=p_board_id and group_id=target_group and archived_at is null;
  end if;

  for record_row in select value from jsonb_array_elements(p_payload->'rows') loop
    if coalesce(jsonb_typeof(record_row),'')<>'object' or coalesce(jsonb_typeof(record_row->'values'),'')<>'object' then
      raise exception 'Invalid import row payload' using errcode='22023';
    end if;
    item_name := btrim(coalesce(record_row->>'title',''));
    if char_length(item_name) not between 1 and 240 then raise exception 'Imported Item name is invalid' using errcode='22023'; end if;
    row_values := record_row->'values';
    for source_name in select jsonb_object_keys(row_values) loop
      if not (columns_by_source ? source_name) then
        raise exception 'Imported values contain an unmapped column' using errcode='22023';
      end if;
    end loop;
    v_import_item_id := null;
    if behavior <> 'add-new' then
      if match_column_id = 'item' then match_value := lower(btrim(item_name));
      else match_value := lower(btrim(coalesce(row_values->match_source #>> '{}',''))); end if;
      if match_value is null or match_value='' then raise exception 'Matching value must not be empty' using errcode='22023'; end if;
      if match_value = any(known_keys) then raise exception 'Ambiguous repeated source match value' using errcode='PT409'; end if;
      known_keys := array_append(known_keys,match_value);
      if match_column_id='item' then
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i
          where i.board_id=p_board_id and i.group_id=target_group and i.archived_at is null
            and lower(btrim(i.title))=match_value;
      elsif match_system_key='status' then
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i
          where i.board_id=p_board_id and i.group_id=target_group and i.archived_at is null
            and lower(btrim(coalesce(i.status,'')))=match_value;
      else
        select count(*),min(i.id::text)::uuid into matches_found,v_import_item_id
          from public.work_board_items i join public.work_board_item_values v on v.item_id=i.id and v.column_id=match_target
          where i.board_id=p_board_id and i.group_id=target_group and i.archived_at is null
            and lower(btrim(coalesce(v.value#>>'{}','')))=match_value;
      end if;
      if matches_found>1 then raise exception 'Match is ambiguous in target Group' using errcode='PT409'; end if;
      if (behavior='skip' and matches_found=1) or (behavior='update' and matches_found=0) then
        skipped_items := skipped_items+1;
        continue;
      end if;
    end if;

    if behavior='update' then
      if v_import_item_id is null then raise exception 'Expected a unique matching Item' using errcode='PT409'; end if;
      if nullif(record_row->>'expected_item_updated_at','') is null then
        raise exception 'Update requires the current Item version from reviewed preview' using errcode='PT409';
      end if;
      begin version_expected := (record_row->>'expected_item_updated_at')::timestamptz;
      exception when others then raise exception 'Invalid expected Item version' using errcode='22023'; end;
      if not exists(select 1 from public.work_board_items
         where id=v_import_item_id and board_id=p_board_id and updated_at=version_expected and archived_at is null) then
        raise exception 'An Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if exists(select 1 from public.work_board_items
        where board_id=p_board_id and group_id=target_group and archived_at is null
        and id<>v_import_item_id and lower(btrim(title))=lower(btrim(item_name))) then
        raise exception 'Update would collide with an existing Item title' using errcode='PT409';
      end if;
      update public.work_board_items
         set title=item_name,updated_by=actor,updated_at=clock_timestamp()
       where id=v_import_item_id;
      updated_items := updated_items+1;
    else
      insert into public.work_board_items(board_id,group_id,title,position,created_by,updated_by)
      values(p_board_id,target_group,item_name,position_new,actor,actor)
      returning id into v_import_item_id;
      position_new := position_new + 1;
      created_items := created_items+1;
    end if;
    -- Empty imported cells preserve existing values on update (non-destructive).
    for mapping in select value from jsonb_array_elements(mappings) loop
      source_name := mapping->>'source';
      if mapping->>'action' not in ('existing','create') then continue; end if;
      mapped_value := row_values->source_name;
      if mapped_value is null or mapped_value='null'::jsonb then continue; end if;
      source_column_id := (columns_by_source->>source_name)::uuid;
      column_meta := column_meta_by_source->source_name;
      if coalesce(jsonb_typeof(column_meta),'') <> 'object'
         or column_meta->>'id' is distinct from source_column_id::text
         or column_meta->>'name' is null
         or column_meta->>'data_type' is null then
        raise exception 'Import destination column metadata is unavailable' using errcode = '23503';
      end if;
      if jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
        extended_text := mapped_value->>'__aps_extended_ref_v1';
        if column_meta->>'system_key' is not null then
          raise exception 'Extended references require a custom column' using errcode = '22023';
        end if;
        extended_type := column_meta->>'data_type';
        if extended_type not in ('text','long_text','url') or
           jsonb_typeof(mapped_value->'__aps_extended_ref_v1')<>'string' or
           char_length(extended_text)>131072 or char_length(extended_text)<1 then
          raise exception 'Invalid extended reference value or destination type'
            using errcode='22023';
        end if;
        extended_limit:=case extended_type when 'text' then 1000
          when 'url' then 2000 else 5000 end;
        if char_length(extended_text)<=extended_limit then
          raise exception 'Extended reference marker is unnecessary for this value'
            using errcode='22023';
        end if;
        if extended_type='url' and extended_text !~* '^https?://[^[:space:]]+$' then
          raise exception 'Extended URL requires a valid HTTP(S) reference'
            using errcode='22023';
        end if;
        delete from public.work_board_item_values v
          where v.item_id=v_import_item_id and v.column_id=source_column_id;
        insert into public.work_board_import_extended_refs(
          board_id,item_id,column_id,content,updated_by)
        values (p_board_id,v_import_item_id,source_column_id,extended_text,actor)
        on conflict(item_id,column_id) do update set
          content=excluded.content,updated_by=excluded.updated_by,
          updated_at=clock_timestamp();
      else
        delete from public.work_board_import_extended_refs r
          where r.item_id=v_import_item_id and r.column_id=source_column_id;
        perform private.wm_import_set_board_cell_cached(p_board_id,v_import_item_id,source_column_id,mapped_value,column_meta->>'system_key',column_meta->>'name',column_meta->>'column_key');
      end if;
    end loop;
  end loop;

  update public.work_boards set updated_at=clock_timestamp(),updated_by=actor where id=p_board_id;
  perform public.work_board_log(p_board_id,'items.imported.wizard','Wizard import committed','board',p_board_id::text,
    jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'columns_created',created_columns,'groups_created',created_groups));
  if created_items + updated_items + created_columns + created_groups > 0 then
    perform realtime.send(
      pg_catalog.jsonb_build_object(
        'board_id', p_board_id,
        'entity', 'board',
        'entity_id', p_board_id::text,
        'item_id', null,
        'action', 'BULK_IMPORT',
        'actor_id', actor,
        'occurred_at', clock_timestamp(),
        'change_count', created_items + updated_items + created_columns + created_groups
      ),
      'board-change',
      'board:' || p_board_id::text,
      true
    );
  end if;

  return jsonb_build_object('created',created_items,'updated',updated_items,'skipped',skipped_items,'rejected',0,
    'affected',created_items+updated_items,'columnsCreated',created_columns,'groupsCreated',created_groups);
end $function$;
ALTER FUNCTION public.wm_import_board_wizard_extended_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wm_import_board_wizard_extended_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wm_import_board_wizard_extended_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb) TO "authenticated";

-- public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb)
CREATE OR REPLACE FUNCTION public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  i public.work_board_items%rowtype;
  c public.work_board_columns%rowtype;
  current_value jsonb;
  next_title text;
begin
  -- Lock the item to serialize compare-and-set decisions for both system and
  -- custom cells belonging to this item.
  select * into i from public.work_board_items where id=p_item_id for update;
  if i.id is null or not public.work_board_access(i.board_id,'edit') then
    raise exception 'Board edit access denied' using errcode='42501';
  end if;

  -- A NULL column id represents the intrinsic item title. Modern Boards may
  -- intentionally have an empty/custom-only schema, so title concurrency cannot
  -- depend on the presence of a legacy system title column.
  if p_column_id is null then
    current_value:=to_jsonb(i.title);
  else
    select * into c from public.work_board_columns where id=p_column_id and board_id=i.board_id;
    if c.id is null then raise exception 'Column does not belong to this board'; end if;

    if c.system_key='title' then current_value:=to_jsonb(i.title);
    elsif c.system_key='status' then current_value:=coalesce(to_jsonb(i.status),'null'::jsonb);
    elsif c.system_key='assignee' then current_value:=coalesce(to_jsonb(i.assignee_id::text),'null'::jsonb);
    elsif c.system_key='due_date' then current_value:=coalesce(to_jsonb(i.due_date::text),'null'::jsonb);
    elsif c.system_key='notes' then current_value:=to_jsonb(coalesce(i.notes,''));
    else
      select value into current_value from public.work_board_item_values where item_id=i.id and column_id=c.id;
      current_value:=coalesce(current_value,'null'::jsonb);
    end if;
  end if;

  if current_value is distinct from coalesce(p_expected_value,'null'::jsonb) then
    raise exception 'This Board value changed in another session. Reload the latest value before saving.' using errcode='PT409';
  end if;

  if p_column_id is null then
    if p_value is null or jsonb_typeof(p_value)<>'string' then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    next_title:=btrim(p_value#>>'{}');
    if char_length(next_title) not between 1 and 240 then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    update public.work_board_items set title=next_title,updated_by=auth.uid(),updated_at=now() where id=i.id;
    update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=i.board_id;
    perform public.work_board_log(i.board_id,'item.cell_updated','Item name updated','item',i.id::text,jsonb_build_object('column_id',null,'column_name','Item','column_key','title'));
  else
    perform public.wm_set_board_cell(p_item_id,p_column_id,p_value);
  end if;
end $function$;
ALTER FUNCTION public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb) TO "authenticated";

-- public.wm_set_board_group_accent(p_group_id uuid, p_accent_color text)
CREATE OR REPLACE FUNCTION public.wm_set_board_group_accent(p_group_id uuid, p_accent_color text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare bid uuid; color text:=lower(btrim(coalesce(p_accent_color,'')));
begin
  select board_id into bid from public.work_board_groups where id=p_group_id;
  if bid is null or not public.work_board_access(bid,'edit') then
    raise exception 'Board edit access denied' using errcode='42501';
  end if;
  if color !~ '^#[0-9a-f]{6}$' then raise exception 'Invalid group accent color'; end if;
  update public.work_board_groups set accent_color=color,updated_at=now() where id=p_group_id;
  update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=bid;
  perform public.work_board_log(bid,'group.color_updated','Group color updated','group',p_group_id::text,jsonb_build_object('accent_color',color));
end $function$;
ALTER FUNCTION public.wm_set_board_group_accent(p_group_id uuid, p_accent_color text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wm_set_board_group_accent(p_group_id uuid, p_accent_color text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wm_set_board_group_accent(p_group_id uuid, p_accent_color text) TO "authenticated";

-- public.work_board_access(p_board_id uuid, p_required text)
CREATE OR REPLACE FUNCTION public.work_board_access(p_board_id uuid, p_required text DEFAULT 'view'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller uuid:=auth.uid(); member_role text; ws uuid; board_ws uuid; cap text;
BEGIN
 IF caller IS NULL THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p
               WHERE p.id=caller AND p.status='active') THEN RETURN false; END IF;
 SELECT workspace_id INTO board_ws FROM public.work_boards WHERE id=p_board_id;
 IF board_ws IS NULL THEN RETURN false; END IF;
 ws:=public.current_workspace_id(caller);
 IF ws IS NULL OR ws<>board_ws THEN RETURN false; END IF;
 IF p_required IS NULL OR p_required NOT IN ('view','edit','manage') THEN RETURN false; END IF;
 cap:=public.apsyntra_crm_explicit_role(caller,ws);
 IF cap='viewer' AND p_required IN ('edit','manage') THEN RETURN false; END IF;
 IF cap IN ('employee','supervisor') AND p_required='manage' THEN RETURN false; END IF;
 IF public.is_platform_admin(caller) THEN RETURN true; END IF;
 SELECT role INTO member_role FROM public.work_board_members
  WHERE board_id=p_board_id AND user_id=caller;
 IF p_required='manage' THEN RETURN coalesce(member_role='owner',false); END IF;
 IF p_required='edit' THEN RETURN coalesce(member_role IN ('owner','editor'),false); END IF;
 RETURN coalesce(member_role IN ('owner','editor','viewer'),false);
END;
$function$;
ALTER FUNCTION public.work_board_access(p_board_id uuid, p_required text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.work_board_access(p_board_id uuid, p_required text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.work_board_access(p_board_id uuid, p_required text) TO "authenticated";

-- public.work_board_realtime_broadcast_change()
CREATE OR REPLACE FUNCTION public.work_board_realtime_broadcast_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  row_data jsonb;
  old_data jsonb;
  board_id uuid;
  item_id uuid;
  entity text;
  entity_id text;
  actor_id uuid;
begin
  if pg_catalog.current_setting('apsyntra.realtime_suppress', true) = 'on' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  actor_id := auth.uid();
  row_data := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  old_data := case when tg_op='INSERT' then '{}'::jsonb else to_jsonb(old) end;

  if tg_table_name='work_board_members' and tg_op='UPDATE'
     and coalesce(row_data->>'role','') = coalesce(old_data->>'role','') then
    return new;
  end if;

  entity := case tg_table_name
    when 'work_boards' then 'board'
    when 'work_board_members' then 'member'
    when 'work_board_groups' then 'group'
    when 'work_board_items' then 'item'
    when 'work_board_columns' then 'column'
    when 'work_board_item_values' then 'cell'
    when 'work_board_item_updates' then 'update'
    when 'work_board_item_files' then 'file'
    else null
  end;
  if entity is null then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;

  if tg_table_name='work_boards' then
    board_id := nullif(row_data->>'id','')::uuid;
  else
    board_id := nullif(row_data->>'board_id','')::uuid;
  end if;

  item_id := nullif(row_data->>'item_id','')::uuid;
  if tg_table_name='work_board_items' then item_id := nullif(row_data->>'id','')::uuid; end if;
  if board_id is null and item_id is not null then
    select i.board_id into board_id from public.work_board_items i where i.id=item_id;
  end if;
  if board_id is null then
    if tg_op='DELETE' then return old; end if;
    return new;
  end if;

  entity_id := case tg_table_name
    when 'work_boards' then row_data->>'id'
    when 'work_board_members' then row_data->>'user_id'
    when 'work_board_groups' then row_data->>'id'
    when 'work_board_items' then row_data->>'id'
    when 'work_board_columns' then row_data->>'id'
    when 'work_board_item_values' then concat_ws(':', row_data->>'item_id', row_data->>'column_id')
    when 'work_board_item_updates' then row_data->>'id'
    when 'work_board_item_files' then row_data->>'id'
    else null
  end;

  perform realtime.send(
    jsonb_build_object(
      'board_id', board_id,
      'entity', entity,
      'entity_id', nullif(entity_id,''),
      'item_id', item_id,
      'action', tg_op,
      'actor_id', actor_id,
      'occurred_at', clock_timestamp()
    ),
    'board-change',
    'board:' || board_id::text,
    true
  );

  if tg_op='DELETE' then return old; end if;
  return new;
end $function$;
ALTER FUNCTION public.work_board_realtime_broadcast_change() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.work_board_realtime_broadcast_change() FROM PUBLIC, anon, authenticated, service_role;

-- public.work_board_realtime_topic_access(p_topic text)
CREATE OR REPLACE FUNCTION public.work_board_realtime_topic_access(p_topic text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  board_text text;
  board_id uuid;
begin
  if auth.uid() is null then return false; end if;
  if coalesce(p_topic,'') !~* '^board:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then return false; end if;
  board_text := split_part(p_topic, ':', 2);
  begin
    board_id := board_text::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  return public.work_board_access(board_id, 'view');
end $function$;
ALTER FUNCTION public.work_board_realtime_topic_access(p_topic text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.work_board_realtime_topic_access(p_topic text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.work_board_realtime_topic_access(p_topic text) TO "authenticated";

COMMIT;
