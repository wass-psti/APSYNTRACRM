-- CP-CRM-DB-QUERY-01A — staged candidate; apply ONLY to disposable acceptance DB.
-- Keep list_module_state(text) and all existing grants unchanged.
-- TimeTracker's native non-Clock snapshot consumes exactly two shared keys.
BEGIN;
DO $preflight$
BEGIN
 IF to_regnamespace('private') IS NULL
 OR to_regprocedure('public.timetracker_ot_require_scope(uuid)') IS NULL
 OR to_regprocedure('public.module_state_visible_value(text,text,text,uuid)') IS NULL
 OR to_regprocedure('public.timetracker_strip_nonprivileged_geo(text)') IS NULL
 OR to_regprocedure('public.list_module_state(text)') IS NULL
 OR to_regclass('public.module_state_entries') IS NULL THEN
  RAISE EXCEPTION 'CP-CRM-DB-QUERY-01A read prerequisites are unavailable' USING ERRCODE='55000';
 END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION private.timetracker_native_state_pair_v1(p_board_id uuid)
RETURNS TABLE(state_key text, value text, scope text, revision bigint, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
 caller uuid:=auth.uid();
 ws uuid;
 gps_privileged boolean;
BEGIN
 -- Reuse the existing signed active-session, native module, board and
 -- current-workspace scope contract. It also enforces the current role.
 ws:=public.timetracker_ot_require_scope(p_board_id);
 -- This is exactly the privilege rule used by list_module_state today.
 gps_privileged:=public.apsyntra_role_is_bootstrap()
  OR public.module_role_for('time-tracker',caller)='Supervisor';
 RETURN QUERY
 WITH visible AS MATERIALIZED (
  SELECT e.state_key,
   public.module_state_visible_value('time-tracker',e.state_key,e.value,caller) AS projected_value,
   e.scope,e.revision,e.updated_at
  FROM public.module_state_entries e
  WHERE e.workspace_id=ws AND e.module_id='time-tracker'
   AND e.scope='shared' AND e.state_key IN ('timetracker.attendance.v1','timetracker.ot.v1')
 )
 SELECT e.state_key,
  CASE WHEN NOT gps_privileged AND e.state_key='timetracker.attendance.v1'
   THEN public.timetracker_strip_nonprivileged_geo(e.projected_value)
   ELSE e.projected_value END,
  e.scope,e.revision,e.updated_at
 FROM visible e WHERE e.projected_value IS NOT NULL
 ORDER BY e.state_key,e.scope;
END;
$function$;

-- Same private implementation / exposed invoker pattern as the existing
-- TimeTracker Clock snapshot. New functions only; no existing ACL changes.
CREATE OR REPLACE FUNCTION public.timetracker_native_state_pair_v1(p_board_id uuid)
RETURNS TABLE(state_key text, value text, scope text, revision bigint, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path=''
AS $function$
 SELECT s.state_key,s.value,s.scope,s.revision,s.updated_at
 FROM private.timetracker_native_state_pair_v1(p_board_id) s
 ORDER BY s.state_key,s.scope;
$function$;

REVOKE ALL ON FUNCTION private.timetracker_native_state_pair_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.timetracker_native_state_pair_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.timetracker_native_state_pair_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.timetracker_native_state_pair_v1(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
