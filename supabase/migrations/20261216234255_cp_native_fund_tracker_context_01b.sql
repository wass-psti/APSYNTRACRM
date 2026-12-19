-- CP-NATIVE-APPLICATION-CONTEXT-01B: Fund Tracker pilot (not registered for production).
-- Retain the signed profile, owning workspace, active membership and existing
-- module-access/role gates. The result contains no board, group or column data.
CREATE OR REPLACE FUNCTION private.native_fund_tracker_context()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_workspace uuid;
 v_module text := 'fund-released-tracker';
 v_role text;
BEGIN
 IF v_actor IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id=v_actor AND p.status='active'
 ) THEN RAISE EXCEPTION 'Active signed profile required' USING ERRCODE='42501'; END IF;

 v_workspace := public.current_workspace_id(v_actor);
 IF v_workspace IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
    OR NOT EXISTS (
     SELECT 1 FROM public.workspace_members m
     WHERE m.workspace_id=v_workspace AND m.user_id=v_actor AND m.active IS TRUE
    ) THEN RAISE EXCEPTION 'Active membership in the application workspace required' USING ERRCODE='42501'; END IF;

 IF public.has_module_access(v_module,v_actor) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Native application assignment is not active' USING ERRCODE='42501';
 END IF;
 v_role := public.module_role_for(v_module,v_actor);
 IF v_role IS NULL THEN
  RAISE EXCEPTION 'Native application role is unavailable' USING ERRCODE='42501';
 END IF;

 RETURN pg_catalog.jsonb_build_object(
  'contract','native-app-context-v1','moduleId',v_module,
  'userId',v_actor,'workspaceId',v_workspace,'role',v_role
 );
END;
$function$;

CREATE OR REPLACE FUNCTION public.native_fund_tracker_context()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $function$
 SELECT private.native_fund_tracker_context();
$function$;

REVOKE ALL ON FUNCTION private.native_fund_tracker_context() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.native_fund_tracker_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.native_fund_tracker_context() TO authenticated;
GRANT EXECUTE ON FUNCTION public.native_fund_tracker_context() TO authenticated;
