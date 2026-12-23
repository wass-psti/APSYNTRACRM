-- CP-TT-ARRIVAL-POLICY-READ-PARITY: align signed employee and administrator arrival labels.
-- Regular readers already see active TimeTracker peers in the signed attendance directory.
-- Expose only their effective rule; keep override, department and OT-day details scoped.
-- Do not modify attendance, time calculations, scheduler, policy settings or write authority.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';

CREATE OR REPLACE FUNCTION public.timetracker_late_policy_snapshot(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_role text; v_all boolean;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_role:=private.tt_role_in_workspace(v_actor,v_ws);
 IF v_actor IS NULL OR v_role IS NULL THEN
  RAISE EXCEPTION 'TimeTracker access required' USING ERRCODE='42501';
 END IF;
 v_all:=v_role IN ('System Admin','IT Administrator','HR','Supervisor','Finance');
 RETURN jsonb_build_object(
  'contract','tt-late-policy-1',
  

  'shiftChanges',coalesce((

   SELECT jsonb_agg(

    jsonb_build_object(
     'userId',s.employee_id,
     'expectedAt',s.expected_at,
     'setAt',s.saved_at
    )

   )

   FROM (

    SELECT DISTINCT ON (
     c.employee_id,
     c.work_day
    )

     c.employee_id,
     c.work_day,
     c.kind,
     c.expected_at,
     c.saved_at

    FROM private.tt_shift_changes c

    WHERE c.workspace_id=v_ws

    AND (

     v_all

     OR c.employee_id=v_actor

     OR EXISTS (

      SELECT
      FROM private.tt_auto_clockout_sessions a

      WHERE a.workspace_id=v_ws

      AND a.employee_id=c.employee_id

      AND (
       a.clock_in_at AT TIME ZONE 'Asia/Manila'
      )::date=c.work_day

     )

    )

    ORDER BY
     c.employee_id,
     c.work_day,
     c.id DESC

   ) s

   WHERE s.kind='change'

  ),'[]'::jsonb),

  'workspaceId',v_ws,'boardId',p_board_id,'actorId',v_actor,
  'canManage',v_role IN ('System Admin','IT Administrator','HR'),
  'standardMinutes',480,'extendedMinutes',600,'shiftEndMinutes',1080,
  'employees',coalesce((SELECT jsonb_agg(jsonb_build_object(
     'userId',m.user_id,
     'rule',private.tt_late_rule(v_ws,m.user_id),
     'override',CASE WHEN v_all OR m.user_id=v_actor THEN
      (SELECT p.rule FROM private.tt_late_policies p WHERE p.workspace_id=v_ws AND p.user_id=m.user_id) END,
     'department',CASE WHEN v_all OR m.user_id=v_actor THEN
      (SELECT d.department FROM private.tt_employee_departments d WHERE d.workspace_id=v_ws AND d.user_id=m.user_id) END)
    ORDER BY m.user_id)
   FROM public.workspace_members m JOIN public.profiles pr ON pr.id=m.user_id
   WHERE m.workspace_id=v_ws AND m.active AND pr.status='active'
    AND (v_all OR m.user_id=v_actor OR private.tt_role_in_workspace(m.user_id,v_ws) IS NOT NULL)),'[]'::jsonb),
  'otDays',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',g.owner_id,'date',g.ot_date))
   FROM (SELECT r.owner_id,r.ot_date FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=v_ws AND r.status='Approved' AND r.duration_minutes IS NOT NULL
     AND r.ot_date>=(now() AT TIME ZONE 'Asia/Manila')::date-400 AND (v_all OR r.owner_id=v_actor)
    GROUP BY r.owner_id,r.ot_date HAVING sum(private.tt_ot_paid_minutes(r.duration_minutes))>=540) g),'[]'::jsonb));
END;
$function$;

REVOKE ALL ON FUNCTION public.timetracker_late_policy_snapshot(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_late_policy_snapshot(uuid) TO authenticated;

COMMIT;
