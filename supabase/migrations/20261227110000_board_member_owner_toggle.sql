-- Board invite dialog: make an invited member an owner, or remove them from the
-- owners, from the crown in "Invite to this board".
--
-- Who may change it: whoever can manage the board (public.work_board_access
-- 'manage': a board owner, or a platform administrator).
-- Rules: the person must already be invited to the board; a board always keeps
-- at least one owner; an owner who is removed from the owners stays on the board
-- as an editor. Every change is written to the board activity log.
BEGIN;

CREATE OR REPLACE FUNCTION public.wm_set_board_member_owner(p_board_id uuid, p_user_id uuid, p_owner boolean)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 actor uuid := auth.uid();
 role_now text;
 owner_count int;
 next_role text;
BEGIN
 IF actor IS NULL OR p_board_id IS NULL OR p_user_id IS NULL OR p_owner IS NULL THEN
  RAISE EXCEPTION 'Board, person and owner choice are required' USING ERRCODE = '22023';
 END IF;
 IF NOT public.work_board_access(p_board_id, 'manage') THEN
  RAISE EXCEPTION 'Board management access denied' USING ERRCODE = '42501';
 END IF;
 -- One owner change at a time per board, so two managers cannot remove the last owners together.
 PERFORM 1 FROM public.work_boards WHERE id = p_board_id FOR UPDATE;
 SELECT role INTO role_now FROM public.work_board_members
 WHERE board_id = p_board_id AND user_id = p_user_id FOR UPDATE;
 IF role_now IS NULL THEN
  RAISE EXCEPTION 'Invite this person to the board first' USING ERRCODE = '22023';
 END IF;

 IF p_owner THEN
  IF role_now = 'owner' THEN
   RETURN jsonb_build_object('boardId', p_board_id, 'userId', p_user_id, 'role', 'owner', 'changed', false);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.work_boards b
    JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id AND wm.user_id = p_user_id AND wm.active IS TRUE
    JOIN public.profiles p ON p.id = p_user_id AND p.status = 'active'
    WHERE b.id = p_board_id) THEN
   RAISE EXCEPTION 'Only an active workspace member can own this board' USING ERRCODE = '22023';
  END IF;
  next_role := 'owner';
 ELSE
  IF role_now <> 'owner' THEN
   RETURN jsonb_build_object('boardId', p_board_id, 'userId', p_user_id, 'role', role_now, 'changed', false);
  END IF;
  SELECT count(*) INTO owner_count FROM public.work_board_members WHERE board_id = p_board_id AND role = 'owner';
  IF owner_count <= 1 THEN
   RAISE EXCEPTION 'A board needs at least one owner' USING ERRCODE = '22023';
  END IF;
  next_role := 'editor';
 END IF;

 UPDATE public.work_board_members SET role = next_role, updated_at = now()
 WHERE board_id = p_board_id AND user_id = p_user_id;
 PERFORM public.work_board_log(p_board_id, 'member.updated',
  CASE WHEN next_role = 'owner' THEN 'Board owner added' ELSE 'Board owner removed' END,
  'member', p_user_id::text, jsonb_build_object('role', next_role, 'previousRole', role_now));
 RETURN jsonb_build_object('boardId', p_board_id, 'userId', p_user_id, 'role', next_role, 'changed', true);
END;
$$;
REVOKE ALL ON FUNCTION public.wm_set_board_member_owner(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wm_set_board_member_owner(uuid, uuid, boolean) TO authenticated;

COMMIT;
