-- CP-TT-LRM-READ-01:
-- Preserve existing all-employee balance and ledger visibility for System Admin,
-- while keeping every review, filing-on-behalf, and balance mutation HR-only.

CREATE OR REPLACE FUNCTION public.timetracker_lrm_snapshot(p_workspace uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_role text := private.tt_lrm_role(p_workspace);
  v_review boolean := v_role = 'HR';
  v_read_all boolean := v_role IN ('HR', 'System Admin');
BEGIN
  RETURN jsonb_build_object(
    'contract', 'tt-lrm-1',
    'workspace_id', p_workspace,
    'actor_id', v_actor,
    'role', v_role,
    'can_review', v_review,
    'can_view_all_balances', v_read_all,
    'visibility', 'workspace',
    'today', (now() AT TIME ZONE 'Asia/Manila')::date,
    'profile', (
      SELECT jsonb_build_object('id', p.id, 'name', p.display_name, 'department', d.department)
      FROM public.profiles p
      LEFT JOIN private.tt_employee_departments d
        ON d.user_id = p.id AND d.workspace_id = p_workspace
      WHERE p.id = v_actor
    ),
    'types', (
      SELECT jsonb_agg(to_jsonb(t) ORDER BY t.name)
      FROM private.tt_lrm_types t
    ),
    'employees', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object('id', p.id, 'name', p.display_name, 'department', d.department)
        ORDER BY p.display_name
      )
      FROM public.profiles p
      LEFT JOIN private.tt_employee_departments d
        ON d.user_id = p.id AND d.workspace_id = p_workspace
      WHERE private.tt_lrm_is_employee(p_workspace, p.id)
    ), '[]'::jsonb),
    'requests', coalesce((
      SELECT jsonb_agg(to_jsonb(r) ORDER BY r.submitted_at DESC)
      FROM private.tt_lrm_requests r
      WHERE r.workspace_id = p_workspace
    ), '[]'::jsonb),
    'balances', coalesce((
      SELECT jsonb_agg(to_jsonb(b) || jsonb_build_object('remaining', b.allocated - b.used))
      FROM private.tt_lrm_balances b
      WHERE b.workspace_id = p_workspace
        AND (v_read_all OR b.employee_id = v_actor)
    ), '[]'::jsonb),
    'history', coalesce((
      SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC)
      FROM private.tt_lrm_history h
      JOIN private.tt_lrm_requests r
        ON r.id = h.request_id AND r.workspace_id = h.workspace_id
      WHERE h.workspace_id = p_workspace
    ), '[]'::jsonb),
    'ledger', coalesce((
      SELECT jsonb_agg(to_jsonb(l) ORDER BY l.created_at DESC)
      FROM private.tt_lrm_ledger l
      WHERE l.workspace_id = p_workspace
        AND (v_read_all OR l.employee_id = v_actor)
    ), '[]'::jsonb),
    'notifications', coalesce((
      SELECT jsonb_agg(to_jsonb(n) ORDER BY n.created_at DESC)
      FROM private.tt_lrm_notifications n
      WHERE n.workspace_id = p_workspace
        AND n.recipient_id = v_actor
    ), '[]'::jsonb)
  );
END;
$function$;

DO $function$
DECLARE
  v_definition text := pg_get_functiondef('public.timetracker_lrm_snapshot(uuid)'::regprocedure);
BEGIN
  IF position('can_view_all_balances' in v_definition) = 0
     OR position('v_read_all' in v_definition) = 0
     OR position('System Admin' in v_definition) = 0
     OR position('v_review' in v_definition) = 0 THEN
    RAISE EXCEPTION 'TimeTracker leave read/review visibility contract is not installed';
  END IF;
END;
$function$;
