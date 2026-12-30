-- CP-WS-OPTIONS-02: workspace options for owners, and Open workspaces people can join.
--
-- Builds on CP-WS-DELETE-01 (20261230100000), which must be applied first.
--  * Rename, Change type and Delete: an owner of the workspace, as well as System
--    Admins and Admins. Adding a workspace stays with System Admins and Admins.
--  * Type now means something. Open: anyone in the company (an active member of the
--    main workspace) sees it in Browse and can join as a member. Closed: by invite.
--    Personal workspaces and the main workspace can never be joined this way.
--  * Before this, Open was only a label. Workspaces already labelled Open are set to
--    Closed once, on the first run, so none becomes joinable without a decision.
--  * Trash: an owner sees and restores the workspaces they deleted themselves.
--  * Leave: an owner who leaves comes back as a member. The built-in administrators
--    can now leave a workspace too, but never the main one.
--
-- Apply by hand. One transaction, safe to run twice.
BEGIN;

DO $ws_options_preflight$
BEGIN
 IF to_regprocedure('public.wm_ws_mgmt_delete(uuid)') IS NULL
  OR to_regprocedure('public.wm_ws_mgmt_leave(uuid)') IS NULL
  OR to_regprocedure('private.ws_mgmt_update_v1(uuid,text,text)') IS NULL
  OR to_regclass('private.ws_mgmt_protected_workspaces') IS NULL
  OR to_regclass('private.ws02_personal_workspaces') IS NULL
 THEN
  RAISE EXCEPTION 'Apply 20261230100000_cp_ws_delete_01_trash.sql first'
   USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM private.ws_mgmt_protected_workspaces) THEN
  RAISE EXCEPTION 'The main workspace is not marked as protected' USING ERRCODE = '42501';
 END IF;
 IF to_regprocedure('private.ws_mgmt_can_join(uuid,uuid)') IS NULL THEN
  UPDATE private.ws01_workspace_policy SET privacy = 'closed' WHERE privacy = 'open';
 END IF;
END $ws_options_preflight$;

ALTER TABLE private.ws_mgmt_events DROP CONSTRAINT IF EXISTS ws_mgmt_events_action_check;
ALTER TABLE private.ws_mgmt_events ADD CONSTRAINT ws_mgmt_events_action_check CHECK (action IN (
 'workspace.created','workspace.admin_joined','workspace.updated',
 'workspace.deleted','workspace.restored','workspace.left','workspace.joined',
 'workspace.purged','workspace.purge_blocked'));

-- Holds a row only while wm_ws_mgmt_leave runs, so the administrator guard can tell
-- a person leaving from someone else switching their access off.
CREATE TABLE IF NOT EXISTS private.ws_mgmt_leaving (
 workspace_id uuid NOT NULL,
 user_id uuid NOT NULL,
 PRIMARY KEY (workspace_id, user_id)
);
ALTER TABLE private.ws_mgmt_leaving ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ws_mgmt_leaving FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ws_mgmt_can_manage(p_user uuid, p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT private.ws_mgmt_is_admin(p_user) OR EXISTS (
  SELECT 1 FROM public.workspace_members m
  JOIN private.ws01_member_roles r ON r.workspace_id = m.workspace_id AND r.user_id = m.user_id
  JOIN public.profiles p ON p.id = m.user_id AND p.status = 'active'
  WHERE m.workspace_id = p_workspace AND m.user_id = p_user AND m.active IS TRUE AND r.relation = 'owner');
$$;
CREATE OR REPLACE FUNCTION private.ws_mgmt_can_join(p_user uuid, p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT EXISTS (SELECT 1 FROM private.ws01_workspace_policy p
   WHERE p.workspace_id = p_workspace AND p.privacy = 'open')
  AND NOT private.ws_mgmt_is_protected(p_workspace)
  AND NOT private.ws_mgmt_is_deleted(p_workspace)
  AND NOT EXISTS (SELECT 1 FROM private.ws02_personal_workspaces x WHERE x.workspace_id = p_workspace)
  AND EXISTS (SELECT 1 FROM public.workspace_members m
   JOIN private.ws_mgmt_protected_workspaces main ON main.workspace_id = m.workspace_id
   JOIN public.profiles u ON u.id = m.user_id AND u.status = 'active'
   WHERE m.user_id = p_user AND m.active IS TRUE);
$$;
CREATE OR REPLACE FUNCTION private.ws_mgmt_is_last_owner(p_user uuid, p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT EXISTS (SELECT 1 FROM private.ws01_member_roles r
   WHERE r.workspace_id = p_workspace AND r.user_id = p_user AND r.relation = 'owner')
  AND NOT EXISTS (SELECT 1 FROM private.ws01_member_roles r
   JOIN public.workspace_members m ON m.workspace_id = r.workspace_id AND m.user_id = r.user_id AND m.active IS TRUE
   WHERE r.workspace_id = p_workspace AND r.relation = 'owner' AND r.user_id <> p_user);
$$;
REVOKE ALL ON FUNCTION private.ws_mgmt_can_manage(uuid, uuid), private.ws_mgmt_can_join(uuid, uuid),
 private.ws_mgmt_is_last_owner(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.apsyntra_bootstrap_workspace_membership_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id = OLD.user_id
    ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator workspace membership cannot be removed'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
     AND NEW.workspace_id IS NOT DISTINCT FROM OLD.workspace_id
     AND NEW.active IS FALSE
     AND (EXISTS (SELECT 1 FROM private.ws_mgmt_deleted_workspaces d
                  WHERE d.workspace_id = NEW.workspace_id)
          OR EXISTS (SELECT 1 FROM private.ws_mgmt_leaving l
                     WHERE l.workspace_id = NEW.workspace_id AND l.user_id = NEW.user_id
                      AND NOT private.ws_mgmt_is_protected(l.workspace_id))) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND EXISTS (
       SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
       WHERE b.user_id = OLD.user_id
     )
     AND (
       NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
       OR NEW.active IS DISTINCT FROM TRUE
     ) THEN
    RAISE EXCEPTION 'Bootstrap Administrator workspace membership cannot be moved or disabled'
      USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
    WHERE b.user_id = NEW.user_id
  ) AND NEW.active IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Bootstrap Administrator workspace membership must remain active'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.apsyntra_bootstrap_workspace_membership_guard() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.ws_mgmt_update_v1(p_workspace_id uuid, p_name text, p_privacy text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_name text;
 v_old_name text;
 v_old_privacy text;
BEGIN
 PERFORM private.ws01_signed_actor_session();
 IF NOT private.ws_mgmt_can_manage(v_actor, p_workspace_id) THEN
  RAISE EXCEPTION 'Only an owner of this workspace or an admin can change it' USING ERRCODE = '42501';
 END IF;
 v_name := private.ws_mgmt_clean_name(p_name);
 IF p_workspace_id IS NULL OR p_privacy IS NULL OR p_privacy NOT IN ('open', 'closed') THEN
  RAISE EXCEPTION 'Invalid workspace settings' USING ERRCODE = '22023';
 END IF;
 SELECT w.name INTO v_old_name FROM public.workspaces w WHERE w.id = p_workspace_id FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Workspace not found' USING ERRCODE = '42501';
 END IF;
 SELECT coalesce(policy.privacy, 'closed') INTO v_old_privacy
 FROM (SELECT 1) one
 LEFT JOIN private.ws01_workspace_policy policy ON policy.workspace_id = p_workspace_id;

 IF v_old_name IS DISTINCT FROM v_name THEN
  UPDATE public.workspaces SET name = v_name WHERE id = p_workspace_id;
 END IF;
 INSERT INTO private.ws01_workspace_policy (workspace_id, privacy, created_by)
 VALUES (p_workspace_id, p_privacy, v_actor)
 ON CONFLICT (workspace_id) DO UPDATE SET privacy = excluded.privacy;

 IF v_old_name IS DISTINCT FROM v_name OR v_old_privacy IS DISTINCT FROM p_privacy THEN
  INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
  VALUES (p_workspace_id, v_actor, 'workspace.updated', pg_catalog.jsonb_build_object(
   'name', pg_catalog.jsonb_build_object('from', v_old_name, 'to', v_name),
   'privacy', pg_catalog.jsonb_build_object('from', v_old_privacy, 'to', p_privacy)));
 END IF;

 RETURN pg_catalog.jsonb_build_object('schemaVersion', 1, 'workspaceId', p_workspace_id,
  'name', v_name, 'privacy', p_privacy,
  'updated', v_old_name IS DISTINCT FROM v_name OR v_old_privacy IS DISTINCT FROM p_privacy);
END $$;
REVOKE ALL ON FUNCTION private.ws_mgmt_update_v1(uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_directory()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_current uuid;
 v_admin boolean;
 v_create boolean;
 v_rows jsonb;
 v_memberships integer;
BEGIN
 IF v_actor IS NULL OR NOT private.wm_board_config_session_active()
  OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_actor AND p.status = 'active') THEN
  RAISE EXCEPTION 'Signed workspace directory denied' USING ERRCODE = '42501';
 END IF;
 v_current := public.current_workspace_id(v_actor);
 IF v_current IS NULL THEN
  RAISE EXCEPTION 'Active workspace membership required' USING ERRCODE = '42501';
 END IF;
 v_admin := private.ws_mgmt_is_admin(v_actor);
 v_create := v_admin AND EXISTS (
  SELECT 1 FROM private.ws01_lifecycle_flags f WHERE f.id IS TRUE AND f.creation_enabled IS TRUE);
 SELECT count(*) INTO v_memberships
 FROM public.workspace_members m
 WHERE m.user_id = v_actor AND m.active IS TRUE AND NOT private.ws_mgmt_is_deleted(m.workspace_id);

 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'id', w.id,
   'name', w.name,
   'relation', CASE WHEN m.user_id IS NULL THEN NULL ELSE coalesce(r.relation, 'member') END,
   'isMember', m.user_id IS NOT NULL,
   'privacy', coalesce(policy.privacy, 'closed'),
   'active', w.id = v_current,
   'pinned', pin.workspace_id IS NOT NULL,
   'lastOpenedAt', recent.opened_at,
   'protected', prot.workspace_id IS NOT NULL,
   'canManage', private.ws_mgmt_can_manage(v_actor, w.id),
   'canJoin', m.user_id IS NULL AND private.ws_mgmt_can_join(v_actor, w.id),
   'lastOwner', m.user_id IS NOT NULL AND private.ws_mgmt_is_last_owner(v_actor, w.id),
   'empty', NOT EXISTS (SELECT 1 FROM public.work_boards b WHERE b.workspace_id = w.id)
     AND NOT EXISTS (SELECT 1 FROM public.workspace_members o
      WHERE o.workspace_id = w.id AND o.active IS TRUE AND o.user_id <> v_actor)
  ) ORDER BY pg_catalog.lower(w.name), w.id), '[]'::jsonb)
 INTO v_rows
 FROM public.workspaces w
 LEFT JOIN public.workspace_members m
   ON m.workspace_id = w.id AND m.user_id = v_actor AND m.active IS TRUE
 LEFT JOIN private.ws01_member_roles r ON r.workspace_id = w.id AND r.user_id = v_actor
 LEFT JOIN private.ws01_workspace_policy policy ON policy.workspace_id = w.id
 LEFT JOIN private.ws_mgmt_pins pin ON pin.workspace_id = w.id AND pin.user_id = v_actor
 LEFT JOIN private.ws_mgmt_recents recent ON recent.workspace_id = w.id AND recent.user_id = v_actor
 LEFT JOIN private.ws_mgmt_protected_workspaces prot ON prot.workspace_id = w.id
 WHERE (m.user_id IS NOT NULL OR v_admin OR private.ws_mgmt_can_join(v_actor, w.id))
   AND NOT EXISTS (SELECT 1 FROM private.ws_mgmt_deleted_workspaces d WHERE d.workspace_id = w.id);

 RETURN pg_catalog.jsonb_build_object(
  'schemaVersion', 1, 'userId', v_actor, 'activeWorkspaceId', v_current,
  'isAdmin', v_admin, 'canCreate', v_create, 'canManage', v_admin,
  'canDelete', v_admin, 'canLeave', v_memberships > 1,
  'canTrash', v_admin OR EXISTS (SELECT 1 FROM private.ws_mgmt_deleted_workspaces d WHERE d.deleted_by = v_actor),
  'rows', v_rows);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_directory() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_directory() TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_enter(p_workspace_id uuid, p_expected_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_active boolean;
 v_found boolean;
 v_joined boolean := false;
 v_admin boolean;
 v_receipt jsonb;
BEGIN
 PERFORM private.ws01_signed_actor_session();
 IF p_workspace_id IS NULL OR p_expected_workspace_id IS NULL THEN
  RAISE EXCEPTION 'Missing workspace scope' USING ERRCODE = '22023';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = p_workspace_id)
  OR private.ws_mgmt_is_deleted(p_workspace_id) THEN
  RAISE EXCEPTION 'Foreign workspace selection denied' USING ERRCODE = '42501';
 END IF;

 SELECT m.active INTO v_active FROM public.workspace_members m
 WHERE m.workspace_id = p_workspace_id AND m.user_id = v_actor FOR UPDATE;
 v_found := FOUND;

 IF v_active IS DISTINCT FROM true THEN
  v_admin := private.ws_mgmt_is_admin(v_actor);
  IF NOT v_admin THEN
   -- Hold the type still, so a workspace being closed cannot be joined meanwhile.
   PERFORM 1 FROM private.ws01_workspace_policy p WHERE p.workspace_id = p_workspace_id FOR SHARE;
  END IF;
  IF NOT v_admin AND NOT private.ws_mgmt_can_join(v_actor, p_workspace_id) THEN
   RAISE EXCEPTION 'Foreign workspace selection denied' USING ERRCODE = '42501';
  END IF;
  IF public.current_workspace_id(v_actor) IS DISTINCT FROM p_expected_workspace_id THEN
   RAISE EXCEPTION 'Stale workspace context' USING ERRCODE = '40001';
  END IF;
  IF v_found THEN
   UPDATE public.workspace_members SET active = true
   WHERE workspace_id = p_workspace_id AND user_id = v_actor;
  ELSE
   INSERT INTO public.workspace_members (workspace_id, user_id, active)
   VALUES (p_workspace_id, v_actor, true);
  END IF;
  INSERT INTO private.ws01_member_roles (workspace_id, user_id, relation)
  VALUES (p_workspace_id, v_actor, 'member')
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
  IF v_admin THEN
   INSERT INTO private.ws_mgmt_admin_access (workspace_id, user_id, reactivated)
   VALUES (p_workspace_id, v_actor, v_found)
   ON CONFLICT (workspace_id, user_id) DO UPDATE SET granted_at = clock_timestamp();
  END IF;
  INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
  VALUES (p_workspace_id, v_actor, CASE WHEN v_admin THEN 'workspace.admin_joined' ELSE 'workspace.joined' END,
          pg_catalog.jsonb_build_object('reactivated', v_found));
  v_joined := true;
 END IF;

 v_receipt := public.wm_ws01_select(p_workspace_id, p_expected_workspace_id);

 INSERT INTO private.ws_mgmt_recents (user_id, workspace_id, opened_at)
 VALUES (v_actor, p_workspace_id, clock_timestamp())
 ON CONFLICT (user_id, workspace_id) DO UPDATE SET opened_at = excluded.opened_at;

 RETURN v_receipt || pg_catalog.jsonb_build_object('joined', v_joined);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_enter(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_enter(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_delete(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_name text;
 v_stranded integer;
 v_members integer;
 v_row private.ws_mgmt_deleted_workspaces;
BEGIN
 PERFORM private.ws01_signed_actor_session();
 IF NOT private.ws_mgmt_can_manage(v_actor, p_workspace_id) THEN
  RAISE EXCEPTION 'Workspace delete denied' USING ERRCODE = '42501';
 END IF;
 SELECT w.name INTO v_name FROM public.workspaces w WHERE w.id = p_workspace_id FOR UPDATE;
 IF NOT FOUND OR private.ws_mgmt_is_deleted(p_workspace_id) THEN
  RAISE EXCEPTION 'Workspace not found' USING ERRCODE = 'P0002';
 END IF;
 IF private.ws_mgmt_is_protected(p_workspace_id) THEN
  RAISE EXCEPTION 'The main workspace cannot be deleted' USING ERRCODE = '42501';
 END IF;

 -- Lock this workspace's memberships, then refuse if anyone would be stranded.
 PERFORM 1 FROM public.workspace_members m WHERE m.workspace_id = p_workspace_id FOR UPDATE;
 SELECT count(*) FILTER (WHERE NOT EXISTS (
          SELECT 1 FROM public.workspace_members o
          WHERE o.user_id = m.user_id AND o.active IS TRUE AND o.workspace_id <> p_workspace_id
            AND NOT private.ws_mgmt_is_deleted(o.workspace_id))),
        count(*)
 INTO v_stranded, v_members
 FROM public.workspace_members m
 WHERE m.workspace_id = p_workspace_id AND m.active IS TRUE;
 IF v_stranded > 0 THEN
  RAISE EXCEPTION 'Workspace delete would leave % member(s) without a workspace', v_stranded
   USING ERRCODE = '23514', DETAIL = 'stranded:' || v_stranded;
 END IF;

 INSERT INTO private.ws_mgmt_deleted_workspaces
  (workspace_id, name, deleted_by, purge_after, member_count)
 VALUES (p_workspace_id, v_name, v_actor, clock_timestamp() + interval '30 days', v_members)
 RETURNING * INTO v_row;
 INSERT INTO private.ws_mgmt_deleted_members (workspace_id, user_id)
 SELECT m.workspace_id, m.user_id FROM public.workspace_members m
 WHERE m.workspace_id = p_workspace_id AND m.active IS TRUE;
 UPDATE public.workspace_members SET active = false
 WHERE workspace_id = p_workspace_id AND active IS TRUE;
 DELETE FROM private.ws01_session_choices WHERE workspace_id = p_workspace_id;
 UPDATE private.ws02d_invitations
 SET state = 'revoked', revoked_by = v_actor, revoked_at = clock_timestamp()
 WHERE workspace_id = p_workspace_id AND state = 'pending';
 INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
 VALUES (p_workspace_id, v_actor, 'workspace.deleted',
         pg_catalog.jsonb_build_object('name', v_name, 'members', v_members,
          'purgeAfter', v_row.purge_after));

 RETURN pg_catalog.jsonb_build_object(
  'schemaVersion', 1, 'workspaceId', p_workspace_id, 'name', v_name, 'deleted', true,
  'memberCount', v_members,
  'deletedAt', pg_catalog.to_char(v_row.deleted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'purgeAfter', pg_catalog.to_char(v_row.purge_after AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'activeWorkspaceId', public.current_workspace_id(v_actor));
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_delete(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_delete(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_restore(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_row private.ws_mgmt_deleted_workspaces;
 v_restored integer;
BEGIN
 PERFORM private.ws01_signed_actor_session();
 -- Admins restore anything; an owner can undo a delete they made themselves.
 IF NOT private.ws_mgmt_is_admin(v_actor) AND NOT EXISTS (
   SELECT 1 FROM private.ws_mgmt_deleted_workspaces d
   WHERE d.workspace_id = p_workspace_id AND d.deleted_by = v_actor) THEN
  RAISE EXCEPTION 'Workspace restore denied' USING ERRCODE = '42501';
 END IF;
 SELECT * INTO v_row FROM private.ws_mgmt_deleted_workspaces d
 WHERE d.workspace_id = p_workspace_id FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Deleted workspace not found' USING ERRCODE = 'P0002';
 END IF;

 -- Reactivate exactly the memberships the deletion deactivated, for people who are
 -- still active users.
 UPDATE public.workspace_members m SET active = true
 FROM private.ws_mgmt_deleted_members d
 JOIN public.profiles p ON p.id = d.user_id AND p.status = 'active'
 WHERE d.workspace_id = p_workspace_id
   AND m.workspace_id = d.workspace_id AND m.user_id = d.user_id AND m.active IS FALSE;
 GET DIAGNOSTICS v_restored = ROW_COUNT;

 DELETE FROM private.ws_mgmt_deleted_workspaces WHERE workspace_id = p_workspace_id;
 INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
 VALUES (p_workspace_id, v_actor, 'workspace.restored',
         pg_catalog.jsonb_build_object('name', v_row.name, 'members', v_restored));

 RETURN pg_catalog.jsonb_build_object(
  'schemaVersion', 1, 'workspaceId', p_workspace_id, 'name', v_row.name,
  'restored', true, 'restoredMembers', v_restored,
  'actorIsMember', EXISTS (SELECT 1 FROM public.workspace_members m
    WHERE m.workspace_id = p_workspace_id AND m.user_id = v_actor AND m.active IS TRUE));
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_restore(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_restore(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_trash()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_actor uuid := auth.uid(); v_rows jsonb;
BEGIN
 IF v_actor IS NULL OR NOT private.wm_board_config_session_active()
  OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_actor AND p.status = 'active') THEN
  RAISE EXCEPTION 'Workspace trash denied' USING ERRCODE = '42501';
 END IF;
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'id', d.workspace_id, 'name', d.name,
   'deletedAt', pg_catalog.to_char(d.deleted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
   'purgeAfter', pg_catalog.to_char(d.purge_after AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
   'deletedBy', coalesce(nullif(pg_catalog.btrim(p.display_name), ''), 'An admin'),
   'memberCount', d.member_count,
   'purgeStatus', d.purge_status
  ) ORDER BY d.deleted_at DESC), '[]'::jsonb)
 INTO v_rows
 FROM private.ws_mgmt_deleted_workspaces d
 LEFT JOIN public.profiles p ON p.id = d.deleted_by
 WHERE private.ws_mgmt_is_admin(v_actor) OR d.deleted_by = v_actor;
 RETURN pg_catalog.jsonb_build_object('schemaVersion', 1, 'rows', v_rows);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_trash() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_trash() TO authenticated;

CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_leave(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_actor uuid := auth.uid(); v_name text;
BEGIN
 PERFORM private.ws01_signed_actor_session();
 SELECT w.name INTO v_name FROM public.workspaces w WHERE w.id = p_workspace_id;
 IF NOT FOUND OR private.ws_mgmt_is_deleted(p_workspace_id) OR NOT EXISTS (
   SELECT 1 FROM public.workspace_members m
   WHERE m.workspace_id = p_workspace_id AND m.user_id = v_actor AND m.active IS TRUE) THEN
  RAISE EXCEPTION 'Workspace membership not found' USING ERRCODE = 'P0002';
 END IF;
 IF private.ws_mgmt_is_protected(p_workspace_id) THEN
  RAISE EXCEPTION 'You cannot leave the main workspace' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.workspace_members o
   WHERE o.user_id = v_actor AND o.active IS TRUE AND o.workspace_id <> p_workspace_id
     AND NOT private.ws_mgmt_is_deleted(o.workspace_id)) THEN
  RAISE EXCEPTION 'You cannot leave your only workspace' USING ERRCODE = '23514';
 END IF;
 IF private.ws_mgmt_is_last_owner(v_actor, p_workspace_id) THEN
  RAISE EXCEPTION 'The last owner cannot leave the workspace' USING ERRCODE = '23514';
 END IF;

 -- Coming back later starts as a plain member, not with an old owner role.
 UPDATE private.ws01_member_roles SET relation = 'member'
 WHERE workspace_id = p_workspace_id AND user_id = v_actor AND relation = 'owner';
 INSERT INTO private.ws_mgmt_leaving (workspace_id, user_id) VALUES (p_workspace_id, v_actor)
 ON CONFLICT (workspace_id, user_id) DO NOTHING;
 UPDATE public.workspace_members SET active = false
 WHERE workspace_id = p_workspace_id AND user_id = v_actor;
 DELETE FROM private.ws_mgmt_leaving WHERE workspace_id = p_workspace_id AND user_id = v_actor;
 DELETE FROM private.ws01_session_choices WHERE workspace_id = p_workspace_id AND actor_id = v_actor;
 DELETE FROM private.ws_mgmt_pins WHERE workspace_id = p_workspace_id AND user_id = v_actor;
 INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
 VALUES (p_workspace_id, v_actor, 'workspace.left', pg_catalog.jsonb_build_object('name', v_name));
 RETURN pg_catalog.jsonb_build_object('schemaVersion', 1, 'workspaceId', p_workspace_id,
  'name', v_name, 'left', true, 'activeWorkspaceId', public.current_workspace_id(v_actor));
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_leave(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_leave(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
