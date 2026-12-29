-- CP-WS-MGMT-01: Monday-style workspace management (2026-12-29).
--
-- Who manages workspaces: System Admins (profiles.platform_role =
-- 'admin_general_manager') and Admins (an explicit CRM role 'admin' in
-- public.apsyntra_crm_platform_roles for a workspace they are an active member
-- of). The automatic CRM Admin that every owner gets in their own personal Main
-- Workspace does NOT count, otherwise every account would qualify.
--
-- What they can do:
--  * see every workspace (wm_ws_mgmt_directory),
--  * open any workspace (wm_ws_mgmt_enter). If they are not a member yet, they
--    are added as an active member first, recorded in private.ws_mgmt_admin_access,
--    and then the normal signed selection (wm_ws01_select) runs,
--  * create workspaces (wm_ws_mgmt_create, which wraps wm_ws01_create),
--  * rename a workspace and change its privacy (wm_ws_mgmt_update).
-- Everyone keeps: their own memberships in the directory, opening a workspace they
-- belong to, and pinning (wm_ws_mgmt_pin). Recents are recorded on every open.
--
-- Creation is now admin-only: authenticated EXECUTE on wm_ws01_create is revoked,
-- so the only way to create a workspace from the app is wm_ws_mgmt_create.
-- "Open" privacy stays metadata: nobody joins a workspace by themselves.
--
-- Apply by hand, in one transaction. Repository-only until applied.
BEGIN;

DO $ws_mgmt_preflight$
BEGIN
 IF to_regprocedure('public.wm_ws01_create(text,text,uuid)') IS NULL
  OR to_regprocedure('public.wm_ws01_select(uuid,uuid)') IS NULL
  OR to_regprocedure('public.current_workspace_id(uuid)') IS NULL
  OR to_regprocedure('private.ws01_signed_actor_session()') IS NULL
  OR to_regprocedure('private.wm_board_config_session_active()') IS NULL
  OR to_regclass('private.ws01_workspace_policy') IS NULL
  OR to_regclass('private.ws01_member_roles') IS NULL
  OR to_regclass('public.apsyntra_crm_platform_roles') IS NULL
 THEN
  RAISE EXCEPTION 'CP-WS-MGMT-01 prerequisites missing (ws01 lifecycle, selection or CRM roles)'
   USING ERRCODE = '42501';
 END IF;
END $ws_mgmt_preflight$;

-- ---------------------------------------------------------------------------
-- Tables (server-only; no grants to anon/authenticated)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.ws_mgmt_pins (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 pinned_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (user_id, workspace_id)
);
CREATE TABLE IF NOT EXISTS private.ws_mgmt_recents (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 opened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (user_id, workspace_id)
);
-- One row per membership that an admin's "open workspace" created or reactivated.
CREATE TABLE IF NOT EXISTS private.ws_mgmt_admin_access (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 reactivated boolean NOT NULL DEFAULT false,
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (workspace_id, user_id)
);
CREATE TABLE IF NOT EXISTS private.ws_mgmt_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 action text NOT NULL CHECK (action IN (
  'workspace.created','workspace.admin_joined','workspace.updated')),
 detail jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS ws_mgmt_events_workspace_time
 ON private.ws_mgmt_events (workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ws_mgmt_recents_user_time
 ON private.ws_mgmt_recents (user_id, opened_at DESC);

ALTER TABLE private.ws_mgmt_pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ws_mgmt_recents ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ws_mgmt_admin_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.ws_mgmt_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ws_mgmt_pins, private.ws_mgmt_recents,
 private.ws_mgmt_admin_access, private.ws_mgmt_events FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Who is a workspace manager (System Admin or Admin)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ws_mgmt_is_admin(p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT p_user IS NOT NULL AND EXISTS (
  SELECT 1 FROM public.profiles p
  WHERE p.id = p_user AND p.status = 'active'
   AND (
    p.platform_role = 'admin_general_manager'
    OR EXISTS (
     SELECT 1
     FROM public.apsyntra_crm_platform_roles a
     JOIN public.workspace_members wm
       ON wm.workspace_id = a.workspace_id AND wm.user_id = a.user_id AND wm.active IS TRUE
     WHERE a.user_id = p.id AND lower(btrim(a.role)) = 'admin'
    )
   )
 );
$$;
REVOKE ALL ON FUNCTION private.ws_mgmt_is_admin(uuid) FROM PUBLIC, anon, authenticated;

-- Shared name/privacy validation (same rules as wm_ws01_create).
CREATE OR REPLACE FUNCTION private.ws_mgmt_clean_name(p_name text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE v text := pg_catalog.btrim(p_name);
BEGIN
 IF v IS NULL OR pg_catalog.char_length(v) NOT BETWEEN 2 AND 80 OR v ~ '[[:cntrl:]<>]' THEN
  RAISE EXCEPTION 'Workspace name must be 2-80 characters' USING ERRCODE = '22023';
 END IF;
 RETURN v;
END $$;
REVOKE ALL ON FUNCTION private.ws_mgmt_clean_name(text) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Directory: admins see every workspace; everyone else sees their memberships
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

 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'id', w.id,
   'name', w.name,
   'relation', CASE WHEN m.user_id IS NULL THEN NULL ELSE coalesce(r.relation, 'member') END,
   'isMember', m.user_id IS NOT NULL,
   'privacy', coalesce(policy.privacy, 'closed'),
   'active', w.id = v_current,
   'pinned', pin.workspace_id IS NOT NULL,
   'lastOpenedAt', recent.opened_at
  ) ORDER BY pg_catalog.lower(w.name), w.id), '[]'::jsonb)
 INTO v_rows
 FROM public.workspaces w
 LEFT JOIN public.workspace_members m
   ON m.workspace_id = w.id AND m.user_id = v_actor AND m.active IS TRUE
 LEFT JOIN private.ws01_member_roles r ON r.workspace_id = w.id AND r.user_id = v_actor
 LEFT JOIN private.ws01_workspace_policy policy ON policy.workspace_id = w.id
 LEFT JOIN private.ws_mgmt_pins pin ON pin.workspace_id = w.id AND pin.user_id = v_actor
 LEFT JOIN private.ws_mgmt_recents recent ON recent.workspace_id = w.id AND recent.user_id = v_actor
 WHERE m.user_id IS NOT NULL OR v_admin;

 RETURN pg_catalog.jsonb_build_object(
  'schemaVersion', 1, 'userId', v_actor, 'activeWorkspaceId', v_current,
  'isAdmin', v_admin, 'canCreate', v_create, 'canManage', v_admin,
  'rows', v_rows);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_directory() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_directory() TO authenticated;

-- ---------------------------------------------------------------------------
-- Open (switch to) a workspace. Admins join first when they are not members.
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
 IF NOT EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = p_workspace_id) THEN
  RAISE EXCEPTION 'Foreign workspace selection denied' USING ERRCODE = '42501';
 END IF;

 SELECT m.active INTO v_active FROM public.workspace_members m
 WHERE m.workspace_id = p_workspace_id AND m.user_id = v_actor FOR UPDATE;
 v_found := FOUND;

 IF v_active IS DISTINCT FROM true THEN
  IF NOT private.ws_mgmt_is_admin(v_actor) THEN
   RAISE EXCEPTION 'Foreign workspace selection denied' USING ERRCODE = '42501';
  END IF;
  -- Refuse a stale request before changing any membership.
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
-- Create (admins only). Wraps the existing idempotent wm_ws01_create.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_create(p_name text, p_privacy text, p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_receipt jsonb;
BEGIN
 PERFORM private.ws01_signed_actor_session();
 IF NOT private.ws_mgmt_is_admin(v_actor) THEN
  RAISE EXCEPTION 'Only System Admins and Admins can create workspaces' USING ERRCODE = '42501';
 END IF;
 PERFORM private.ws_mgmt_clean_name(p_name);
 v_receipt := public.wm_ws01_create(p_name, p_privacy, p_request_id);
 IF (v_receipt->>'idempotent')::boolean IS FALSE THEN
  INSERT INTO private.ws_mgmt_events (workspace_id, actor_id, action, detail)
  VALUES ((v_receipt->>'workspaceId')::uuid, v_actor, 'workspace.created',
          pg_catalog.jsonb_build_object('privacy', p_privacy));
 END IF;
 RETURN v_receipt;
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_create(text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_create(text, text, uuid) TO authenticated;

-- The old direct entry point no longer accepts app calls; wm_ws_mgmt_create
-- (SECURITY DEFINER, owned by postgres) still calls it internally.
REVOKE EXECUTE ON FUNCTION public.wm_ws01_create(text, text, uuid) FROM authenticated;

-- ---------------------------------------------------------------------------
-- Rename / change privacy (admins only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_update(p_workspace_id uuid, p_name text, p_privacy text)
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
 IF NOT private.ws_mgmt_is_admin(v_actor) THEN
  RAISE EXCEPTION 'Only System Admins and Admins can change workspaces' USING ERRCODE = '42501';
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
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_update(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_update(uuid, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Pin / unpin (anyone, for workspaces they can see)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wm_ws_mgmt_pin(p_workspace_id uuid, p_pinned boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_actor uuid := auth.uid();
BEGIN
 PERFORM private.ws01_signed_actor_session();
 IF p_workspace_id IS NULL OR p_pinned IS NULL THEN
  RAISE EXCEPTION 'Invalid pin request' USING ERRCODE = '22023';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.workspace_members m
   WHERE m.workspace_id = p_workspace_id AND m.user_id = v_actor AND m.active IS TRUE)
  AND NOT (private.ws_mgmt_is_admin(v_actor)
           AND EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = p_workspace_id)) THEN
  RAISE EXCEPTION 'Workspace not visible' USING ERRCODE = '42501';
 END IF;
 IF p_pinned THEN
  INSERT INTO private.ws_mgmt_pins (user_id, workspace_id) VALUES (v_actor, p_workspace_id)
  ON CONFLICT (user_id, workspace_id) DO NOTHING;
 ELSE
  DELETE FROM private.ws_mgmt_pins WHERE user_id = v_actor AND workspace_id = p_workspace_id;
 END IF;
 RETURN pg_catalog.jsonb_build_object('schemaVersion', 1, 'workspaceId', p_workspace_id, 'pinned', p_pinned);
END $$;
REVOKE ALL ON FUNCTION public.wm_ws_mgmt_pin(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_ws_mgmt_pin(uuid, boolean) TO authenticated;

-- Seed recents with each person's current membership history so the first
-- "Recent workspaces" list is not empty.
INSERT INTO private.ws_mgmt_recents (user_id, workspace_id, opened_at)
SELECT c.actor_id, c.workspace_id, max(coalesce(c.updated_at, now()))
FROM private.ws01_session_choices c
JOIN public.workspace_members m ON m.workspace_id = c.workspace_id AND m.user_id = c.actor_id AND m.active
GROUP BY c.actor_id, c.workspace_id
ON CONFLICT (user_id, workspace_id) DO UPDATE SET opened_at = greatest(private.ws_mgmt_recents.opened_at, excluded.opened_at);

DO $ws_mgmt_verify$
BEGIN
 IF has_function_privilege('anon', 'public.wm_ws_mgmt_directory()', 'EXECUTE')
  OR has_function_privilege('anon', 'public.wm_ws_mgmt_enter(uuid,uuid)', 'EXECUTE')
  OR has_function_privilege('anon', 'public.wm_ws_mgmt_create(text,text,uuid)', 'EXECUTE')
  OR has_function_privilege('authenticated', 'public.wm_ws01_create(text,text,uuid)', 'EXECUTE')
  OR NOT has_function_privilege('authenticated', 'public.wm_ws_mgmt_directory()', 'EXECUTE')
  OR NOT has_function_privilege('authenticated', 'public.wm_ws_mgmt_create(text,text,uuid)', 'EXECUTE')
  OR has_table_privilege('authenticated', 'private.ws_mgmt_admin_access', 'SELECT,INSERT,UPDATE,DELETE')
 THEN
  RAISE EXCEPTION 'CP-WS-MGMT-01 grant postcondition failed' USING ERRCODE = '42501';
 END IF;
END $ws_mgmt_verify$;

NOTIFY pgrst, 'reload schema';
COMMIT;
