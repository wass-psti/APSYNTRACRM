-- Board join links: "Copy link" from a board owner now carries a join token.
-- Opening it adds the signed-in person to that board with the link's role.
--
-- Access rules (every rule must pass; the link only supplies board membership):
--  1. The person must already be an active member (active profile) of the
--     board's workspace. A link never creates workspace membership, a CRM tier
--     or any application role.
--  2. Their selected workspace must be the board's workspace (same rule as
--     public.work_board_access).
--  3. The CRM tier still caps what they can do: a link set to "Editor" adds a
--     CRM-viewer tier person as a viewer.
--  4. The link adds Viewer or Editor only, never Owner, and never changes an
--     existing membership (no upgrade, no downgrade).
--  5. Someone removed after joining through a link cannot rejoin with that same
--     link. An owner can invite them again, or reset the link.
--  6. Only people who can manage the board (owner or platform administrator)
--     can read, create, change, reset or turn off the link. Resetting makes
--     every copy of the old link stop working.
--  7. Joins are recorded in the board activity log.
BEGIN;

CREATE TABLE IF NOT EXISTS private.wm_board_join_links (
 board_id uuid PRIMARY KEY REFERENCES public.work_boards(id) ON DELETE CASCADE,
 token text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{64}$'),
 link_role text NOT NULL DEFAULT 'viewer' CHECK (link_role IN ('viewer', 'editor')),
 enabled boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.wm_board_join_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_join_links FROM PUBLIC, anon, authenticated;

-- Who joined through which link (rule 5).
CREATE TABLE IF NOT EXISTS private.wm_board_link_joins (
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 token text NOT NULL,
 joined_role text NOT NULL CHECK (joined_role IN ('viewer', 'editor')),
 joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (board_id, user_id, token)
);
ALTER TABLE private.wm_board_link_joins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_link_joins FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_join_link_new_token()
RETURNS text LANGUAGE sql VOLATILE SET search_path = ''
AS $$ SELECT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') $$;
REVOKE ALL ON FUNCTION private.wm_board_join_link_new_token() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_join_link_view(p_board_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = ''
AS $$
 SELECT jsonb_build_object(
  'contract', 'wm-board-join-link-v1',
  'boardId', p_board_id,
  'enabled', coalesce(l.enabled, false),
  'role', coalesce(l.link_role, 'viewer'),
  'token', CASE WHEN l.enabled THEN l.token END,
  'updatedAt', l.updated_at)
 FROM (SELECT 1) one
 LEFT JOIN private.wm_board_join_links l ON l.board_id = p_board_id;
$$;
REVOKE ALL ON FUNCTION private.wm_board_join_link_view(uuid) FROM PUBLIC, anon, authenticated;

-- Managers: read the link (null token when off).
CREATE OR REPLACE FUNCTION public.wm_board_join_link_read(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.work_board_access(p_board_id, 'manage') THEN
  RAISE EXCEPTION 'Board management access denied' USING ERRCODE = '42501';
 END IF;
 RETURN private.wm_board_join_link_view(p_board_id);
END;
$$;

-- Managers: turn the link on (creating it on first use), set its role, reset
-- it to a new token, or turn it off. p_action: 'enable' | 'reset' | 'disable'.
-- p_role: 'viewer' | 'editor' | NULL (keep the current role).
CREATE OR REPLACE FUNCTION public.wm_board_join_link_set(p_board_id uuid, p_action text, p_role text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := auth.uid();
BEGIN
 IF actor IS NULL OR NOT public.work_board_access(p_board_id, 'manage') THEN
  RAISE EXCEPTION 'Board management access denied' USING ERRCODE = '42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('enable', 'reset', 'disable') THEN
  RAISE EXCEPTION 'Choose enable, reset or disable' USING ERRCODE = '22023';
 END IF;
 IF p_role IS NOT NULL AND p_role NOT IN ('viewer', 'editor') THEN
  RAISE EXCEPTION 'A link can add viewers or editors only' USING ERRCODE = '22023';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.work_boards b WHERE b.id = p_board_id
                AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
  RAISE EXCEPTION 'Board not found' USING ERRCODE = '22023';
 END IF;

 IF p_action = 'disable' THEN
  UPDATE private.wm_board_join_links SET enabled = false, updated_by = actor, updated_at = clock_timestamp()
  WHERE board_id = p_board_id;
 ELSE
  INSERT INTO private.wm_board_join_links (board_id, token, link_role, enabled, created_by, updated_by)
  VALUES (p_board_id, private.wm_board_join_link_new_token(), coalesce(p_role, 'viewer'), true, actor, actor)
  ON CONFLICT (board_id) DO UPDATE SET
   token = CASE WHEN p_action = 'reset' THEN private.wm_board_join_link_new_token() ELSE private.wm_board_join_links.token END,
   link_role = coalesce(p_role, private.wm_board_join_links.link_role),
   enabled = true, updated_by = actor, updated_at = clock_timestamp();
 END IF;
 PERFORM public.work_board_log(p_board_id, 'link.updated',
  CASE p_action WHEN 'disable' THEN 'Board link turned off' WHEN 'reset' THEN 'Board link reset'
   ELSE 'Board link turned on' END,
  'board', p_board_id::text,
  jsonb_build_object('action', p_action, 'role', (SELECT link_role FROM private.wm_board_join_links WHERE board_id = p_board_id)));
 RETURN private.wm_board_join_link_view(p_board_id);
END;
$$;

-- Anyone signed in: join a board through its link (rules 1-5 and 7).
CREATE OR REPLACE FUNCTION public.wm_board_join_by_link(p_board_id uuid, p_token text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := auth.uid();
 link private.wm_board_join_links%ROWTYPE;
 board_ws uuid;
 role_now text;
 cap text;
 grant_role text;
BEGIN
 IF actor IS NULL THEN
  RAISE EXCEPTION 'Sign in to open this board' USING ERRCODE = '42501';
 END IF;
 IF p_board_id IS NULL OR p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'This board link is not valid' USING ERRCODE = '22023', HINT = 'LINK_INVALID';
 END IF;
 SELECT * INTO link FROM private.wm_board_join_links WHERE board_id = p_board_id;
 IF NOT FOUND OR link.token <> p_token THEN
  RAISE EXCEPTION 'This board link is not valid. Ask a board owner for a new link.' USING ERRCODE = '22023', HINT = 'LINK_INVALID';
 END IF;
 IF NOT link.enabled THEN
  RAISE EXCEPTION 'This board link has been turned off. Ask a board owner to invite you.' USING ERRCODE = '22023', HINT = 'LINK_OFF';
 END IF;
 SELECT b.workspace_id INTO board_ws FROM public.work_boards b
 WHERE b.id = p_board_id AND b.archived_at IS NULL AND b.trashed_at IS NULL;
 IF board_ws IS NULL THEN
  RAISE EXCEPTION 'This board is no longer available' USING ERRCODE = '22023', HINT = 'LINK_INVALID';
 END IF;
 -- Rule 1: an existing, active member of the board's workspace.
 IF NOT EXISTS (
   SELECT 1 FROM public.profiles p
   JOIN public.workspace_members wm ON wm.user_id = p.id AND wm.workspace_id = board_ws AND wm.active IS TRUE
   WHERE p.id = actor AND p.status = 'active') THEN
  RAISE EXCEPTION 'This board belongs to a workspace you are not a member of' USING ERRCODE = '42501', HINT = 'NOT_WORKSPACE_MEMBER';
 END IF;
 -- Rule 2: the board's workspace is the selected one.
 IF public.current_workspace_id(actor) IS DISTINCT FROM board_ws THEN
  RAISE EXCEPTION 'Switch to the board''s workspace, then open the link again' USING ERRCODE = '42501',
   HINT = 'SWITCH_WORKSPACE', DETAIL = board_ws::text;
 END IF;

 PERFORM 1 FROM public.work_boards WHERE id = p_board_id FOR UPDATE;
 SELECT role INTO role_now FROM public.work_board_members WHERE board_id = p_board_id AND user_id = actor;
 -- Rule 4: an existing membership is never changed.
 IF role_now IS NOT NULL THEN
  RETURN jsonb_build_object('contract', 'wm-board-join-v1', 'boardId', p_board_id, 'role', role_now, 'joined', false);
 END IF;
 -- Rule 5: removed after joining through this same link.
 IF EXISTS (SELECT 1 FROM private.wm_board_link_joins j
            WHERE j.board_id = p_board_id AND j.user_id = actor AND j.token = link.token) THEN
  RAISE EXCEPTION 'You were removed from this board. Ask a board owner to invite you again.' USING ERRCODE = '42501', HINT = 'REMOVED';
 END IF;
 -- Rule 3: never above the CRM tier.
 cap := public.apsyntra_crm_explicit_role(actor, board_ws);
 grant_role := CASE WHEN cap = 'viewer' THEN 'viewer' ELSE link.link_role END;

 INSERT INTO public.work_board_members (board_id, user_id, role, added_by)
 VALUES (p_board_id, actor, grant_role, link.updated_by)
 ON CONFLICT (board_id, user_id) DO NOTHING;
 INSERT INTO private.wm_board_link_joins (board_id, user_id, token, joined_role)
 VALUES (p_board_id, actor, link.token, grant_role)
 ON CONFLICT DO NOTHING;
 PERFORM public.work_board_log(p_board_id, 'member.joined_by_link', 'Joined the board with a board link',
  'member', actor::text, jsonb_build_object('role', grant_role, 'linkRole', link.link_role));
 RETURN jsonb_build_object('contract', 'wm-board-join-v1', 'boardId', p_board_id, 'role', grant_role, 'joined', true);
END;
$$;

REVOKE ALL ON FUNCTION public.wm_board_join_link_read(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.wm_board_join_link_set(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.wm_board_join_by_link(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wm_board_join_link_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_join_link_set(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_join_by_link(uuid, text) TO authenticated;

COMMIT;
