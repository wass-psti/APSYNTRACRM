-- CP-WS-VIEW-ONLY-01 (2026-12-30): Workspace Management is read-only for everyone except
-- workspace owners, Admins and System Admins.
--
-- Before this, a TimeTracker "IT Administrator" could also edit departments and job titles
-- in Teams. That exception is removed here. Both Teams managers now use one rule, so the
-- page and the database agree. No rows are changed, and TimeTracker's own permissions are
-- not touched.
-- Apply after 20261230110000_cp_ws_teams_directory_02.
BEGIN;
DO $gate$
BEGIN
 IF to_regprocedure('private.apsyntra_workspace_teams_manager(uuid,uuid)') IS NULL
  OR to_regprocedure('private.apsyntra_workspace_role_manager(uuid,uuid)') IS NULL
  OR to_regprocedure('public.apsyntra_crm_effective_role(uuid,uuid)') IS NULL THEN
  RAISE EXCEPTION 'CP-WS-VIEW-ONLY-01 prerequisites missing (apply Teams directory 02 first)'
   USING ERRCODE = '42501';
 END IF;
END $gate$;

CREATE OR REPLACE FUNCTION private.apsyntra_workspace_teams_manager(p_actor uuid, p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
 SELECT p_actor IS NOT NULL AND p_workspace IS NOT NULL AND EXISTS (
   SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id = m.user_id
   WHERE m.workspace_id = p_workspace AND m.user_id = p_actor AND m.active IS TRUE AND p.status = 'active')
 AND (private.apsyntra_workspace_role_manager(p_actor, p_workspace)
      OR public.apsyntra_crm_effective_role(p_actor, p_workspace) = 'admin'
      OR coalesce(public.module_role_for('time-tracker', p_actor), '') = 'System Admin');
$f$;
REVOKE ALL ON FUNCTION private.apsyntra_workspace_teams_manager(uuid,uuid)
 FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
