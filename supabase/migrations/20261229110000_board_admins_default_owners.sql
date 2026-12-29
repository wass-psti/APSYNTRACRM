-- Admins and System Admins own every board by default (2026-12-29).
--
-- Rule: in each workspace, every active member who is a CRM Admin
-- (apsyntra_crm_effective_role = 'admin') or a System Admin
-- (profiles.platform_role = 'admin_general_manager') is an owner of every board in
-- that workspace, alongside the board's creator.
--
-- Why real membership rows: more than 50 board functions read work_board_members
-- directly, so owner rows give admins the full board functionality everywhere
-- (invite, owner crown, columns, automations, settings) without changing them.
--
-- Bookkeeping: private.wm_board_admin_owner_grants records each owner row this rule
-- added (previous_role NULL) or promoted (previous_role = the earlier role). When
-- someone stops being an admin, only those rows are undone: an added row is removed,
-- a promoted row gets its earlier role back. A creator or an owner invited by hand is
-- never recorded, so it is never touched.
--
-- While someone is an admin, their owner row cannot be removed or demoted by hand.
-- New boards pick up the admins when the creating transaction commits (deferred
-- trigger, so the creator's own owner row is inserted first).
-- Apply by hand. Repository-only until applied.

CREATE TABLE IF NOT EXISTS private.wm_board_admin_owner_grants (
 board_id uuid NOT NULL,
 user_id uuid NOT NULL,
 previous_role text CHECK (previous_role IS NULL OR previous_role IN ('editor','viewer')),
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (board_id, user_id),
 FOREIGN KEY (board_id, user_id) REFERENCES public.work_board_members(board_id, user_id) ON DELETE CASCADE
);
REVOKE ALL ON TABLE private.wm_board_admin_owner_grants FROM PUBLIC, anon, authenticated;

-- Is this person an Admin or System Admin of this workspace (active profile, active member)?
CREATE OR REPLACE FUNCTION private.wm_is_workspace_board_admin(p_user uuid, p_workspace uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT p_user IS NOT NULL AND p_workspace IS NOT NULL AND EXISTS (
  SELECT 1 FROM public.profiles p
  JOIN public.workspace_members wm ON wm.user_id = p.id AND wm.workspace_id = p_workspace AND wm.active IS TRUE
  WHERE p.id = p_user AND p.status = 'active'
   AND (p.platform_role = 'admin_general_manager'
        OR public.apsyntra_crm_effective_role(p.id, p_workspace) = 'admin'));
$$;
REVOKE ALL ON FUNCTION private.wm_is_workspace_board_admin(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Brings owner rows in line with the rule, for one board, one person, or everything (both NULL).
CREATE OR REPLACE FUNCTION private.wm_board_admin_owner_sync(p_board uuid DEFAULT NULL, p_user uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 r record;
 prior text := current_setting('apsyntra.wm_admin_owner_sync', true);
BEGIN
 PERFORM set_config('apsyntra.wm_admin_owner_sync', 'on', true);

 -- 1. Undo rows for people who are no longer admins of the board's workspace.
 FOR r IN
  SELECT g.board_id, g.user_id, g.previous_role
  FROM private.wm_board_admin_owner_grants g
  JOIN public.work_boards b ON b.id = g.board_id
  WHERE (p_board IS NULL OR g.board_id = p_board)
    AND (p_user IS NULL OR g.user_id = p_user)
    AND NOT private.wm_is_workspace_board_admin(g.user_id, b.workspace_id)
 LOOP
  IF r.previous_role IS NULL THEN
   DELETE FROM public.work_board_members WHERE board_id = r.board_id AND user_id = r.user_id AND role = 'owner';
  ELSE
   UPDATE public.work_board_members SET role = r.previous_role, updated_at = clock_timestamp()
   WHERE board_id = r.board_id AND user_id = r.user_id AND role = 'owner';
  END IF;
  DELETE FROM private.wm_board_admin_owner_grants WHERE board_id = r.board_id AND user_id = r.user_id;
 END LOOP;

 -- 2. Make every admin an owner of every board in their workspace.
 FOR r IN
  WITH admins AS (
   SELECT DISTINCT wm.workspace_id, wm.user_id
   FROM public.workspace_members wm
   WHERE wm.active IS TRUE
     AND (p_user IS NULL OR wm.user_id = p_user)
     AND (p_board IS NULL OR wm.workspace_id = (SELECT b0.workspace_id FROM public.work_boards b0 WHERE b0.id = p_board))
     AND private.wm_is_workspace_board_admin(wm.user_id, wm.workspace_id)
  )
  SELECT b.id AS board_id, a.user_id, m.role
  FROM admins a
  JOIN public.work_boards b ON b.workspace_id = a.workspace_id AND (p_board IS NULL OR b.id = p_board)
  LEFT JOIN public.work_board_members m ON m.board_id = b.id AND m.user_id = a.user_id
  WHERE m.role IS DISTINCT FROM 'owner'
 LOOP
  IF r.role IS NULL THEN
   INSERT INTO public.work_board_members (board_id, user_id, role, added_by)
   VALUES (r.board_id, r.user_id, 'owner', NULL)
   ON CONFLICT (board_id, user_id) DO UPDATE SET role = 'owner', updated_at = clock_timestamp();
  ELSE
   UPDATE public.work_board_members SET role = 'owner', updated_at = clock_timestamp()
   WHERE board_id = r.board_id AND user_id = r.user_id;
  END IF;
  INSERT INTO private.wm_board_admin_owner_grants (board_id, user_id, previous_role)
  VALUES (r.board_id, r.user_id, CASE WHEN r.role IN ('editor','viewer') THEN r.role END)
  ON CONFLICT (board_id, user_id) DO NOTHING;
 END LOOP;

 PERFORM set_config('apsyntra.wm_admin_owner_sync', coalesce(prior, ''), true);
END;
$$;
REVOKE ALL ON FUNCTION private.wm_board_admin_owner_sync(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Guard: while someone is an admin, their owner row stays an owner row.
CREATE OR REPLACE FUNCTION private.wm_board_admin_owner_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE ws uuid;
BEGIN
 IF current_setting('apsyntra.wm_admin_owner_sync', true) = 'on' THEN
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
 END IF;
 IF TG_OP = 'UPDATE' AND (NEW.role = 'owner' OR OLD.role <> 'owner') THEN RETURN NEW; END IF;
 IF TG_OP = 'DELETE' AND OLD.role <> 'owner' THEN RETURN OLD; END IF;
 -- A board or profile that is being deleted takes its rows with it.
 SELECT b.workspace_id INTO ws FROM public.work_boards b WHERE b.id = OLD.board_id;
 IF ws IS NULL OR NOT private.wm_is_workspace_board_admin(OLD.user_id, ws) THEN
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
 END IF;
 RAISE EXCEPTION 'Admins and System Admins are owners of every board; they cannot be removed or made editors or viewers'
  USING ERRCODE = '42501';
END;
$$;
REVOKE ALL ON FUNCTION private.wm_board_admin_owner_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS wm_board_admin_owner_guard ON public.work_board_members;
CREATE TRIGGER wm_board_admin_owner_guard
 BEFORE UPDATE OF role OR DELETE ON public.work_board_members
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_admin_owner_guard();

-- Trigger bodies: re-sync for the board or the person whose admin standing may have changed.
CREATE OR REPLACE FUNCTION private.wm_board_admin_owner_on_board()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM public.work_boards WHERE id = NEW.id) THEN
  PERFORM private.wm_board_admin_owner_sync(NEW.id, NULL);
 END IF;
 RETURN NULL;
END;
$$;
CREATE OR REPLACE FUNCTION private.wm_board_admin_owner_on_person()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE who uuid;
BEGIN
 IF TG_TABLE_NAME = 'profiles' THEN
  who := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
 ELSE
  who := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;
 END IF;
 IF who IS NOT NULL AND EXISTS (SELECT 1 FROM public.profiles WHERE id = who) THEN
  PERFORM private.wm_board_admin_owner_sync(NULL, who);
 END IF;
 RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.wm_board_admin_owner_on_board() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.wm_board_admin_owner_on_person() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS wm_board_admin_owner_new_board ON public.work_boards;
CREATE CONSTRAINT TRIGGER wm_board_admin_owner_new_board
 AFTER INSERT ON public.work_boards
 DEFERRABLE INITIALLY DEFERRED
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_admin_owner_on_board();
DROP TRIGGER IF EXISTS wm_board_admin_owner_moved_board ON public.work_boards;
CREATE TRIGGER wm_board_admin_owner_moved_board
 AFTER UPDATE OF workspace_id ON public.work_boards
 FOR EACH ROW WHEN (OLD.workspace_id IS DISTINCT FROM NEW.workspace_id)
 EXECUTE FUNCTION private.wm_board_admin_owner_on_board();

DROP TRIGGER IF EXISTS wm_board_admin_owner_profile ON public.profiles;
CREATE TRIGGER wm_board_admin_owner_profile
 AFTER UPDATE OF platform_role, status ON public.profiles
 FOR EACH ROW WHEN (OLD.platform_role IS DISTINCT FROM NEW.platform_role OR OLD.status IS DISTINCT FROM NEW.status)
 EXECUTE FUNCTION private.wm_board_admin_owner_on_person();
DROP TRIGGER IF EXISTS wm_board_admin_owner_membership ON public.workspace_members;
CREATE TRIGGER wm_board_admin_owner_membership
 AFTER INSERT OR UPDATE OF active, workspace_id OR DELETE ON public.workspace_members
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_admin_owner_on_person();
DROP TRIGGER IF EXISTS wm_board_admin_owner_crm_role ON public.apsyntra_crm_platform_roles;
CREATE TRIGGER wm_board_admin_owner_crm_role
 AFTER INSERT OR UPDATE OF role, workspace_id, user_id OR DELETE ON public.apsyntra_crm_platform_roles
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_admin_owner_on_person();
DROP TRIGGER IF EXISTS wm_board_admin_owner_ws_role ON private.ws01_member_roles;
CREATE TRIGGER wm_board_admin_owner_ws_role
 AFTER INSERT OR UPDATE OR DELETE ON private.ws01_member_roles
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_admin_owner_on_person();
DROP TRIGGER IF EXISTS wm_board_admin_owner_personal_ws ON private.ws02_personal_workspaces;
CREATE TRIGGER wm_board_admin_owner_personal_ws
 AFTER INSERT OR UPDATE OR DELETE ON private.ws02_personal_workspaces
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_admin_owner_on_person();

-- Backfill: every current admin becomes an owner of every board in their workspace.
SELECT private.wm_board_admin_owner_sync(NULL, NULL);
