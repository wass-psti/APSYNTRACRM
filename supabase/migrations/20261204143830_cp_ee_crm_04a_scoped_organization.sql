-- Review-only, additive scoped metadata. No new table, grant, endpoint or mutation.
-- Activation requires exact live baseline and reviewed production approval.
BEGIN;
DO $guard$
BEGIN
 IF md5(pg_get_functiondef('public.employee_evaluation_management_snapshot()'::regprocedure)) <> 'cfffc5bfcc2a817e36f9f544e27a4d89'
 OR md5(pg_get_functiondef('public.employee_evaluation_my_snapshot()'::regprocedure)) <> 'ba6f93e8c3a975d15dae01cae90a8344'
 THEN RAISE EXCEPTION 'Employee Evaluation snapshot baseline changed; re-review'; END IF;
END;
$guard$;
CREATE OR REPLACE FUNCTION public.employee_evaluation_management_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_actor public.employee_evaluation_employees%ROWTYPE;
  v_employees jsonb;
  v_evaluations jsonb;
  v_activity jsonb;
  v_settings jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  v_workspace := public.current_workspace_id(v_user);
  IF v_workspace IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = v_workspace AND wm.user_id = v_user AND wm.active = true
  ) OR NOT public.has_module_access('employee-eval', v_user) THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_actor FROM public.employee_evaluation_employees e
    WHERE e.workspace_id = v_workspace AND e.auth_user_id = v_user AND e.active = true;
  IF NOT FOUND OR v_actor.role NOT IN ('admin','supervisor') THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_MANAGEMENT_DENIED' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(e) - 'auth_user_id' ORDER BY e.name, e.id), '[]'::jsonb)
    INTO v_employees FROM public.employee_evaluation_employees e
    WHERE e.workspace_id = v_workspace
      AND (v_actor.role = 'admin' OR e.id = v_actor.id
           OR (e.supervisor_id = v_actor.id AND e.active = true));
  SELECT COALESCE(jsonb_agg(to_jsonb(ev) ORDER BY ev.created_at DESC, ev.id), '[]'::jsonb)
    INTO v_evaluations FROM public.employee_evaluation_evaluations ev
    WHERE ev.workspace_id = v_workspace
      AND (v_actor.role = 'admin' OR EXISTS (
        SELECT 1 FROM public.employee_evaluation_employees report
        WHERE report.id = ev.employee_id AND report.workspace_id = v_workspace
          AND report.supervisor_id = v_actor.id AND report.active = true
      ));
  SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC, a.id), '[]'::jsonb)
    INTO v_activity FROM public.employee_evaluation_activity a
    WHERE a.workspace_id = v_workspace AND v_actor.role = 'admin';
  SELECT to_jsonb(s) INTO v_settings FROM public.employee_evaluation_settings s WHERE s.workspace_id = v_workspace;
  RETURN jsonb_build_object('schemaVersion', 2,
    'organization', jsonb_build_object(
      'contract','cp-ee-organization-v1','actorId',v_user,'workspaceId',v_workspace,
      'rows',COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'employeeId',e.id,'departmentName',d.department,
          'teams',COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name,t.id)
            FROM private.apsyntra_org_team_members m
            JOIN private.apsyntra_org_teams t ON t.workspace_id=m.workspace_id AND t.id=m.team_id
            WHERE m.workspace_id=e.workspace_id AND m.user_id=e.auth_user_id
          ),'[]'::jsonb)
        ) ORDER BY e.id)
        FROM public.employee_evaluation_employees e
        JOIN public.workspace_members wm ON wm.workspace_id=e.workspace_id AND wm.user_id=e.auth_user_id AND wm.active
        JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
        LEFT JOIN private.tt_employee_departments d ON d.workspace_id=e.workspace_id AND d.user_id=e.auth_user_id
        WHERE e.workspace_id=v_workspace AND (EXISTS (SELECT 1 FROM jsonb_array_elements(v_employees) AS authorized(row) WHERE authorized.row->>'id'=e.id::text))
      ),'[]'::jsonb)
    ),
    'actor', to_jsonb(v_actor) - 'auth_user_id',
    'employees', v_employees,
    'evaluations', v_evaluations,
    'activity', v_activity,
    'settings', COALESCE(v_settings, '{}'::jsonb));
END;
$function$;

CREATE OR REPLACE FUNCTION public.employee_evaluation_my_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_employee public.employee_evaluation_employees%ROWTYPE;
  v_evaluations jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  v_workspace := public.current_workspace_id(v_user);
  IF v_workspace IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = v_workspace AND wm.user_id = v_user AND wm.active = true
  ) OR NOT public.has_module_access('employee-eval', v_user) THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_employee FROM public.employee_evaluation_employees e
  WHERE e.workspace_id = v_workspace AND e.auth_user_id = v_user AND e.active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_MAPPING_REQUIRED' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(ev) ORDER BY ev.created_at DESC), '[]'::jsonb)
  INTO v_evaluations
  FROM public.employee_evaluation_evaluations ev
  WHERE ev.workspace_id = v_workspace AND ev.employee_id = v_employee.id;
  RETURN jsonb_build_object(
    'schemaVersion', 2,
    'organization', jsonb_build_object(
      'contract','cp-ee-organization-v1','actorId',v_user,'workspaceId',v_workspace,
      'rows',COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'employeeId',e.id,'departmentName',d.department,
          'teams',COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name,t.id)
            FROM private.apsyntra_org_team_members m
            JOIN private.apsyntra_org_teams t ON t.workspace_id=m.workspace_id AND t.id=m.team_id
            WHERE m.workspace_id=e.workspace_id AND m.user_id=e.auth_user_id
          ),'[]'::jsonb)
        ) ORDER BY e.id)
        FROM public.employee_evaluation_employees e
        JOIN public.workspace_members wm ON wm.workspace_id=e.workspace_id AND wm.user_id=e.auth_user_id AND wm.active
        JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
        LEFT JOIN private.tt_employee_departments d ON d.workspace_id=e.workspace_id AND d.user_id=e.auth_user_id
        WHERE e.workspace_id=v_workspace AND (e.id=v_employee.id)
      ),'[]'::jsonb)
    ),
    'employee', to_jsonb(v_employee) - 'auth_user_id',
    'evaluations', v_evaluations
  );
END;
$function$;
COMMIT;
