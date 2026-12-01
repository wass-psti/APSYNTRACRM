-- REVIEW CANDIDATE ONLY. Not in migration replay directory.
-- Exact deployed scoped-six writer fingerprint must match. No grant or new endpoint.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
DO $patch$
DECLARE
 source text:=pg_catalog.pg_get_functiondef('public.apsyntra_role_scoped_six_set(uuid,uuid,text,text,boolean,timestamptz)'::regprocedure);
 decl constant text:=' v_change uuid;';
 anchor constant text:=' INSERT INTO public.apsyntra_role_change_requests(';
 addition constant text:=$sync$
 -- Employee Evaluation already uses a linked domain role for its existing RPCs.
 -- Mirror only the explicitly authorized enabled scoped assignment, atomically.
 -- Revocation leaves the stored domain role intact; no implicit identity creation.
 -- Platform administrators retain their independent existing effective-role override.
 IF p_module_id='employee-eval' AND v_result.enabled IS TRUE
  AND NOT public.is_platform_admin(p_target_user_id) THEN
  SELECT * INTO v_linked_employee
   FROM public.employee_evaluation_employees e
   WHERE e.workspace_id=p_workspace_id AND e.auth_user_id=p_target_user_id AND e.active
   FOR UPDATE;
  IF FOUND AND v_linked_employee.role IS DISTINCT FROM v_result.role THEN
   -- Preserve the existing employee-update direct-report invariant.
   IF v_result.role='employee' AND EXISTS(
    SELECT 1 FROM public.employee_evaluation_employees e
    WHERE e.workspace_id=p_workspace_id AND e.supervisor_id=v_linked_employee.id AND e.active
   ) THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_DIRECT_REPORTS_PRESENT' USING ERRCODE='22023';
   END IF;
   UPDATE public.employee_evaluation_employees e
    SET role=v_result.role,revision=e.revision+1,updated_at=pg_catalog.clock_timestamp()
    WHERE e.id=v_linked_employee.id AND e.workspace_id=p_workspace_id;
   INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary,actor_user_id,metadata)
   VALUES(p_workspace_id,'UPDATE','employee',v_linked_employee.id::text,
    'Employee role synchronized with authorized scoped assignment',v_actor,
    pg_catalog.jsonb_build_object('previousRevision',v_linked_employee.revision,
    'revision',v_linked_employee.revision+1,'roleChanged',true,
    'previousRole',v_linked_employee.role,'role',v_result.role,'source','workspace_module_roles'));
  END IF;
 END IF;
$sync$;
BEGIN
 IF pg_catalog.md5(source)<>'33fb8baede3ef04db981ef758ebeb016'
 OR (length(source)-length(replace(source,decl,'')))/length(decl)<>1
 OR (length(source)-length(replace(source,anchor,'')))/length(anchor)<>1
 THEN RAISE EXCEPTION 'Employee Evaluation scoped writer source drift; review candidate' USING ERRCODE='55000'; END IF;
 source:=replace(source,decl,decl||E'\n v_linked_employee public.employee_evaluation_employees%rowtype;');
 source:=replace(source,anchor,addition||anchor);
 EXECUTE source;
END $patch$;
COMMIT;
