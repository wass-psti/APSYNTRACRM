-- Manage workspace page: one read for the workspace's people and board creators.
-- Read-only. Workspace invitations, owners and removal come with the workspace
-- backend later; until then every active member is listed.
--
-- Who may read: an active member (active profile) of the workspace, with that
-- workspace selected (same rule as apsyntra_workspace_member_avatars).
-- What it returns:
--  * people: every active member with display name, avatar path, department
--    (TimeTracker department) and team names (Teams), and whether their CRM
--    tier is admin (shown as the crown);
--  * boardCreators: the creator of each board the caller can view
--    (public.work_board_access 'view'), for the Content table.
BEGIN;

CREATE OR REPLACE FUNCTION public.apsyntra_workspace_people_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := auth.uid();
BEGIN
 IF actor IS NULL THEN
  RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
 END IF;
 IF p_workspace_id IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN
  RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id = m.user_id
   WHERE m.workspace_id = p_workspace_id AND m.user_id = actor AND m.active IS TRUE AND p.status = 'active') THEN
  RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
 END IF;

 RETURN jsonb_build_object(
  'contract', 'apsyntra-workspace-people-v1',
  'workspaceId', p_workspace_id,
  'workspaceName', (SELECT w.name FROM public.workspaces w WHERE w.id = p_workspace_id),
  'people', coalesce((
   SELECT jsonb_agg(jsonb_build_object(
     'id', p.id,
     'name', coalesce(nullif(btrim(p.display_name), ''), 'Employee'),
     'avatarPath', p.avatar_path,
     'department', (SELECT d.department FROM private.tt_employee_departments d
                    WHERE d.workspace_id = p_workspace_id AND d.user_id = p.id),
     'teams', coalesce((SELECT jsonb_agg(t.name ORDER BY t.name)
                        FROM private.apsyntra_org_team_members tm
                        JOIN private.apsyntra_org_teams t ON t.id = tm.team_id AND t.workspace_id = p_workspace_id
                        WHERE tm.workspace_id = p_workspace_id AND tm.user_id = p.id), '[]'::jsonb),
     'admin', public.apsyntra_crm_effective_role(p.id, p_workspace_id) = 'admin')
    ORDER BY lower(coalesce(nullif(btrim(p.display_name), ''), 'Employee')), p.id)
   FROM public.workspace_members m
   JOIN public.profiles p ON p.id = m.user_id AND p.status = 'active'
   WHERE m.workspace_id = p_workspace_id AND m.active IS TRUE), '[]'::jsonb),
  'boardCreators', coalesce((
   SELECT jsonb_object_agg(b.id::text, b.created_by)
   FROM public.work_boards b
   WHERE b.workspace_id = p_workspace_id AND b.archived_at IS NULL AND b.trashed_at IS NULL
     AND b.created_by IS NOT NULL AND public.work_board_access(b.id, 'view')), '{}'::jsonb)
 );
END;
$$;
REVOKE ALL ON FUNCTION public.apsyntra_workspace_people_v1(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_workspace_people_v1(uuid) TO authenticated;

COMMIT;
