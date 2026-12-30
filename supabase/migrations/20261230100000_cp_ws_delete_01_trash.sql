-- CP-WS-DELETE-01: delete, restore and leave workspaces (Monday-style), 2026-12-30.
--
-- Delete (System Admins and Admins, private.ws_mgmt_is_admin):
--  * soft delete: the workspace disappears for everyone at once, because every
--    access path in APSYNTRA requires an ACTIVE workspace membership. All active
--    memberships are deactivated and remembered in private.ws_mgmt_deleted_members.
--    Boards, app records and audit rows are not touched, so Undo / Restore is exact.
--  * pending workspace invitations are revoked and session choices pointing at the
--    workspace are cleared, so nobody can enter it again by link or stale session.
--  * refused for a protected workspace (Work Management), and when any active member
--    would be left without another active workspace.
--  * restorable from Trash for 30 days. A daily pg_cron job then tries a permanent
--    delete. A workspace that still holds records whose foreign keys do not cascade
--    (audit, HR or order records, for example) is never force-deleted: it stays
--    hidden and inaccessible, and the attempt is logged as purge_blocked.
-- Leave (any member): refused for a protected workspace, for your only workspace,
--  and for the last owner.
-- Change type stays wm_ws_mgmt_update; it is refused for a protected workspace.
--
-- Apply by hand, in one transaction, after 20261229200000_cp_ws_mgmt_01_monday_workspaces.sql.
BEGIN;

DO $ws_delete_preflight$
BEGIN
 IF to_regprocedure('private.ws_mgmt_is_admin(uuid)') IS NULL
  OR to_regprocedure('public.wm_ws_mgmt_directory()') IS NULL
  OR to_regprocedure('public.wm_ws_mgmt_enter(uuid,uuid)') IS NULL
  OR to_regprocedure('public.wm_ws_mgmt_update(uuid,text,text)') IS NULL
  OR to_regprocedure('public.wm_ws01_select(uuid,uuid)') IS NULL
  OR to_regprocedure('private.ws01_signed_actor_session()') IS NULL
  OR to_regclass('private.ws_mgmt_events') IS NULL
  OR to_regclass('private.ws01_session_choices') IS NULL
  OR to_regclass('private.ws01_member_roles') IS NULL
  OR to_regclass('private.ws02d_invitations') IS NULL
  OR to_regnamespace('cron') IS NULL
  OR to_regprocedure('private.apsyntra_bootstrap_workspace_membership_guard()') IS NULL
 THEN
  RAISE EXCEPTION 'CP-WS-DELETE-01 prerequisites missing (apply CP-WS-MGMT-01 first; pg_cron required)'
   USING ERRCODE = '42501';
 END IF;
END $ws_delete_preflight$;

-- ---------------------------------------------------------------------------
-- Tables (server-only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.ws_mgmt_protected_workspaces (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
 reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO private.ws_mgmt_protected_workspaces (workspace_id, reason)
SELECT w.id, 'Main company workspace' FROM public.workspaces w
WHERE w.id = '00000000-0000-4000-8000-000000000001'
ON CONFLICT (workspace_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS private.ws_mgmt_deleted_workspaces (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
 name text NOT NULL,
 deleted_by uuid NOT NULL,
 deleted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 purge_after timestamptz NOT NULL,
 member_count integer NOT NULL DEFAULT 0,
 purge_status text NOT NULL DEFAULT 'pending' CHECK (purge_status IN ('pending','blocked')),
 purge_attempted_at timestamptz,
 purge_error text
);
CREATE TABLE IF NOT EXISTS private.ws_mgmt_deleted_members (
 workspace_id uuid NOT NULL REFERENCES private.ws_mgmt_deleted_workspaces(workspace_id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 PRIMARY KEY (workspace_id, user_id)
);
ALTER TABLE private.ws_mgmt_protected_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ws_mgmt_deleted_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ws_mgmt_deleted_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ws_mgmt_protected_workspaces, private.ws_mgmt_deleted_workspaces,
 private.ws_mgmt_deleted_members FROM PUBLIC, anon, authenticated;

-- Event log keeps every lifecycle step. workspace_id has no FK, so purge events survive.
ALTER TABLE private.ws_mgmt_events DROP CONSTRAINT IF EXISTS ws_mgmt_events_action_check;
ALTER TABLE private.ws_mgmt_events ADD CONSTRAINT ws_mgmt_events_action_check CHECK (action IN (
 'workspace.created','workspace.admin_joined','workspace.updated',
 'workspace.deleted','workspace.restored','workspace.left',
 'workspace.purged','workspace.purge_blocked'));

CREATE OR REPLACE FUNCTION private.ws_mgmt_is_protected(p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM private.ws_mgmt_protected_workspaces p WHERE p.workspace_id = p_workspace); $$;
CREATE OR REPLACE FUNCTION private.ws_mgmt_is_deleted(p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM private.ws_mgmt_deleted_workspaces d WHERE d.workspace_id = p_workspace); $$;
REVOKE ALL ON FUNCTION private.ws_mgmt_is_protected(uuid), private.ws_mgmt_is_deleted(uuid)
 FROM PUBLIC, anon, authenticated;


-- The bootstrap-administrator guard keeps their memberships active everywhere. One
-- narrow exception: membership in a workspace an admin has soft-deleted may go
-- inactive (and come back on restore). Every other rule is unchanged.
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
     AND EXISTS (SELECT 1 FROM private.ws_mgmt_deleted_workspaces d
                 WHERE d.workspace_id = NEW.workspace_id) THEN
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

-- ---------------------------------------------------------------------------
-- Directory: deleted workspaces are hidden; rows say whether they are protected
-- ---------------------------------------------------------------------------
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
   'protected', prot.workspace_id IS NOT NULL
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
 WHERE (m.user_id IS NOT NULL OR v_admin)
   AND NOT EXISTS (SELECT 1 FROM private.ws_mgmt_deleted_workspaces d WHERE d.workspace_id = w.id);

 RETURN pg_catalog.jsonb_build_object(
  'schemaVersion', 1, 'userId', v_actor, 'activeWorkspaceId', v_current,
  'isAdmin', v_admin, 'canCreate', v_create, 'canManage', v_admin,
  'canDelete', v_admin, 'canLeave', v_memberships > 1,
  'rows', v_rows);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_directory() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_directory() TO authenticated;

-- ---------------------------------------------------------------------------
-- Open a workspace: unchanged, except a deleted workspace can never be entered
-- (an admin's open would otherwise reactivate their membership).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_enter(p_workspace_id uuid, p_expected_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_active boolean;
 v_found boolean;
 v_joined boolean := false;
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
  IF NOT private.ws_mgmt_is_admin(v_actor) THEN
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
  INSERT INTO private.ws_mgmt_admin_access (workspace_id, user_id, reactivated)
  VALUES (p_workspace_id, v_actor, v_found)
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET granted_at = clock_timestamp();
  INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
  VALUES (p_workspace_id, v_actor, 'workspace.admin_joined',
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

-- ---------------------------------------------------------------------------
-- Change type (privacy) and rename: refuse type changes on a protected workspace
-- and any change on a deleted one. Wraps the existing CP-WS-MGMT-01 rules.
-- ---------------------------------------------------------------------------
DO $rename_update$
BEGIN
 IF to_regprocedure('private.ws_mgmt_update_v1(uuid,text,text)') IS NULL THEN
  ALTER FUNCTION public.wm_ws_mgmt_update(uuid, text, text) RENAME TO ws_mgmt_update_v1;
  ALTER FUNCTION public.ws_mgmt_update_v1(uuid, text, text) SET SCHEMA private;
 END IF;
END $rename_update$;
REVOKE ALL ON FUNCTION private.ws_mgmt_update_v1(uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_update(p_workspace_id uuid, p_name text, p_privacy text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_privacy text;
BEGIN
 IF private.ws_mgmt_is_deleted(p_workspace_id) THEN
  RAISE EXCEPTION 'Workspace update denied' USING ERRCODE = '42501';
 END IF;
 IF private.ws_mgmt_is_protected(p_workspace_id) THEN
  SELECT coalesce(policy.privacy, 'closed') INTO v_privacy
  FROM public.workspaces w
  LEFT JOIN private.ws01_workspace_policy policy ON policy.workspace_id = w.id
  WHERE w.id = p_workspace_id;
  IF p_privacy IS DISTINCT FROM v_privacy THEN
   RAISE EXCEPTION 'The main workspace type cannot be changed' USING ERRCODE = '42501';
  END IF;
 END IF;
 RETURN private.ws_mgmt_update_v1(p_workspace_id, p_name, p_privacy);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_update(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_update(uuid, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Delete
-- ---------------------------------------------------------------------------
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
 IF NOT private.ws_mgmt_is_admin(v_actor) THEN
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

-- ---------------------------------------------------------------------------
-- Restore (Undo and Trash)
-- ---------------------------------------------------------------------------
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
 IF NOT private.ws_mgmt_is_admin(v_actor) THEN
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

-- ---------------------------------------------------------------------------
-- Trash (admins only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_trash()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_actor uuid := auth.uid(); v_rows jsonb;
BEGIN
 IF v_actor IS NULL OR NOT private.wm_board_config_session_active()
  OR NOT private.ws_mgmt_is_admin(v_actor) THEN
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
 LEFT JOIN public.profiles p ON p.id = d.deleted_by;
 RETURN pg_catalog.jsonb_build_object('schemaVersion', 1, 'rows', v_rows);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_trash() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_trash() TO authenticated;

-- ---------------------------------------------------------------------------
-- Leave
-- ---------------------------------------------------------------------------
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
 IF EXISTS (SELECT 1 FROM private.ws01_member_roles r
   WHERE r.workspace_id = p_workspace_id AND r.user_id = v_actor AND r.relation = 'owner')
  AND NOT EXISTS (SELECT 1 FROM private.ws01_member_roles r
   JOIN public.workspace_members m ON m.workspace_id = r.workspace_id AND m.user_id = r.user_id AND m.active IS TRUE
   WHERE r.workspace_id = p_workspace_id AND r.relation = 'owner' AND r.user_id <> v_actor) THEN
  RAISE EXCEPTION 'The last owner cannot leave the workspace' USING ERRCODE = '23514';
 END IF;

 UPDATE public.workspace_members SET active = false
 WHERE workspace_id = p_workspace_id AND user_id = v_actor;
 DELETE FROM private.ws01_session_choices WHERE workspace_id = p_workspace_id AND actor_id = v_actor;
 DELETE FROM private.ws_mgmt_pins WHERE workspace_id = p_workspace_id AND user_id = v_actor;
 INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
 VALUES (p_workspace_id, v_actor, 'workspace.left', pg_catalog.jsonb_build_object('name', v_name));
 RETURN pg_catalog.jsonb_build_object('schemaVersion', 1, 'workspaceId', p_workspace_id,
  'name', v_name, 'left', true, 'activeWorkspaceId', public.current_workspace_id(v_actor));
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_leave(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_leave(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Daily purge after 30 days (pg_cron). Never forces past a non-cascading FK.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ws_mgmt_purge_due()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE d record; v_purged integer := 0;
BEGIN
 FOR d IN SELECT * FROM private.ws_mgmt_deleted_workspaces
          WHERE purge_after <= clock_timestamp()
            AND (purge_attempted_at IS NULL OR purge_attempted_at < clock_timestamp() - interval '7 days'
                 OR purge_status = 'pending')
          ORDER BY purge_after LIMIT 5
 LOOP
  BEGIN
   IF private.ws_mgmt_is_protected(d.workspace_id) THEN
    RAISE EXCEPTION 'protected' USING ERRCODE = '42501';
   END IF;
   DELETE FROM public.workspaces WHERE id = d.workspace_id;
   INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
   VALUES (d.workspace_id, d.deleted_by, 'workspace.purged', pg_catalog.jsonb_build_object('name', d.name));
   v_purged := v_purged + 1;
  EXCEPTION WHEN foreign_key_violation OR restrict_violation OR insufficient_privilege THEN
   UPDATE private.ws_mgmt_deleted_workspaces
   SET purge_status = 'blocked', purge_attempted_at = clock_timestamp(),
       purge_error = left(SQLERRM, 500)
   WHERE workspace_id = d.workspace_id;
   INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
   VALUES (d.workspace_id, d.deleted_by, 'workspace.purge_blocked',
           pg_catalog.jsonb_build_object('name', d.name, 'reason', left(SQLERRM, 500)));
  END;
 END LOOP;
 RETURN v_purged;
END $$;
REVOKE ALL ON FUNCTION private.ws_mgmt_purge_due() FROM PUBLIC, anon, authenticated;

DO $schedule$
BEGIN
 PERFORM cron.unschedule(j.jobid) FROM cron.job j WHERE j.jobname = 'apsyntra-ws-mgmt-purge';
 PERFORM cron.schedule('apsyntra-ws-mgmt-purge', '23 3 * * *', 'select private.ws_mgmt_purge_due()');
END $schedule$;

COMMIT;
