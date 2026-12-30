-- CP-TT-TEAMS-SOURCE-04 (2026-12-30): TimeTracker reads departments from Teams and
-- keeps only the per-employee late rule (Regular / Extended / Flexible).
--
-- 1. "Follow department" is removed. Every active member of a TimeTracker workspace
--    who had no explicit late rule gets the rule they were effectively on, written
--    explicitly and audited, so nobody's lateness changes: Sales & Marketing ->
--    extended, everyone else -> standard (shown as "Regular").
-- 2. private.tt_late_rule no longer follows the department: no explicit rule = standard.
--    timetracker_late_policy_set refuses an empty rule.
-- 3. Departments are configured only in Manage workspace -> Teams
--    (apsyntra_workspace_department_mutate_v1 / apsyntra_workspace_employee_set_v1).
--    Browser EXECUTE on TimeTracker's department writers is revoked; TimeTracker keeps
--    reading the same shared department table, so clock-ins record the Teams department.
-- Filed attendance, leave and OT records keep the department they were filed under.
--
-- Apply by hand, in one transaction, after 20261230110000_cp_ws_teams_directory_02.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $gate$
BEGIN
 IF to_regclass('private.tt_late_policies') IS NULL
  OR to_regclass('private.tt_late_policy_audit') IS NULL
  OR to_regprocedure('private.tt_late_rule(uuid,uuid)') IS NULL
  OR to_regprocedure('private.tt_department_late_rule(text)') IS NULL
  OR to_regprocedure('public.timetracker_late_policy_set(uuid,uuid,text)') IS NULL
  OR to_regprocedure('public.apsyntra_workspace_department_mutate_v1(uuid,text,uuid,text,bigint,integer)') IS NULL
 THEN
  RAISE EXCEPTION 'CP-TT-TEAMS-SOURCE-04 prerequisites missing (apply Teams directory 02 first)'
   USING ERRCODE = '42501';
 END IF;
END $gate$;

-- 1. Write each member's effective rule explicitly.
WITH actor AS (
 SELECT b.user_id FROM public.apsyntra_role_bootstrap_identities b
 JOIN public.profiles p ON p.id = b.user_id ORDER BY b.user_id LIMIT 1
), targets AS (
 SELECT m.workspace_id, m.user_id,
  private.tt_department_late_rule((SELECT d.department FROM private.tt_employee_departments d
    WHERE d.workspace_id = m.workspace_id AND d.user_id = m.user_id)) AS rule
 FROM public.workspace_members m
 JOIN public.profiles p ON p.id = m.user_id AND p.status = 'active'
 WHERE m.active
   AND EXISTS (SELECT 1 FROM private.tt_department_catalog_state s WHERE s.workspace_id = m.workspace_id)
   AND NOT EXISTS (SELECT 1 FROM private.tt_late_policies l
                   WHERE l.workspace_id = m.workspace_id AND l.user_id = m.user_id)
), written AS (
 INSERT INTO private.tt_late_policies (workspace_id, user_id, rule, changed_by)
 SELECT t.workspace_id, t.user_id, t.rule, (SELECT user_id FROM actor) FROM targets t
 ON CONFLICT (workspace_id, user_id) DO NOTHING
 RETURNING workspace_id, user_id, rule
)
INSERT INTO private.tt_late_policy_audit (workspace_id, target_user_id, changed_by, previous_rule, rule)
SELECT w.workspace_id, w.user_id, (SELECT user_id FROM actor), NULL, w.rule FROM written w;

-- 2. No department fallback: an employee without an explicit rule is Regular.
CREATE OR REPLACE FUNCTION private.tt_late_rule(p_workspace uuid, p_user uuid)
RETURNS text
LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 SELECT coalesce(
  (SELECT p.rule FROM private.tt_late_policies p WHERE p.workspace_id = p_workspace AND p.user_id = p_user),
  'standard');
$function$;

CREATE OR REPLACE FUNCTION public.timetracker_late_policy_set(p_board_id uuid, p_target_user_id uuid, p_rule text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_before text;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR private.tt_role_in_workspace(v_actor,v_ws) IS NULL
    OR private.tt_role_in_workspace(v_actor,v_ws) NOT IN ('System Admin','IT Administrator','HR') THEN
  RAISE EXCEPTION 'TimeTracker late policy administration denied' USING ERRCODE='42501';
 END IF;
 -- CP-TT-TEAMS-SOURCE-04: "Follow department" is gone; a rule is always explicit.
 IF p_target_user_id IS NULL OR p_rule IS NULL OR p_rule NOT IN ('standard','extended','flexible') THEN
  RAISE EXCEPTION 'Choose Regular, Extended or Flexible' USING ERRCODE='22023';
 END IF;
 IF private.tt_role_in_workspace(p_target_user_id,v_ws) IS NULL THEN
  RAISE EXCEPTION 'Target must be an active TimeTracker workspace member' USING ERRCODE='42501';
 END IF;
 SELECT rule INTO v_before FROM private.tt_late_policies
  WHERE workspace_id=v_ws AND user_id=p_target_user_id FOR UPDATE;
 INSERT INTO private.tt_late_policies(workspace_id,user_id,rule,changed_by)
 VALUES(v_ws,p_target_user_id,p_rule,v_actor)
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET rule=EXCLUDED.rule,changed_by=EXCLUDED.changed_by,
  updated_at=clock_timestamp();
 IF v_before IS DISTINCT FROM p_rule THEN
  INSERT INTO private.tt_late_policy_audit(workspace_id,target_user_id,changed_by,previous_rule,rule)
  VALUES(v_ws,p_target_user_id,v_actor,v_before,p_rule);
 END IF;
 RETURN jsonb_build_object('contract','tt-late-policy-set-1','workspaceId',v_ws,'actorId',v_actor,
  'targetUserId',p_target_user_id,'override',p_rule,'rule',private.tt_late_rule(v_ws,p_target_user_id));
END;
$function$;
REVOKE ALL ON FUNCTION public.timetracker_late_policy_set(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.timetracker_late_policy_set(uuid,uuid,text) TO authenticated;

-- 3. Departments are configured in Teams only.
DO $revoke$
BEGIN
 IF to_regprocedure('public.timetracker_department_catalog_mutate(uuid,text,uuid,text,bigint,integer)') IS NOT NULL THEN
  REVOKE EXECUTE ON FUNCTION public.timetracker_department_catalog_mutate(uuid,text,uuid,text,bigint,integer) FROM PUBLIC, anon, authenticated;
 END IF;
 IF to_regprocedure('public.timetracker_employee_department_set(uuid,uuid,text)') IS NOT NULL THEN
  REVOKE EXECUTE ON FUNCTION public.timetracker_employee_department_set(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
 END IF;
END $revoke$;

NOTIFY pgrst, 'reload schema';
COMMIT;
