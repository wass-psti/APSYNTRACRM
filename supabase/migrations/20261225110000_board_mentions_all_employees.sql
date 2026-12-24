-- Revision 148: @mentions in board updates reach every active employee.
--
-- Board invitations are not established yet, so, like the People column
-- (20261224150000), the mention directory and the mention checks now include
-- every active member (with an active profile) of the board's workspace.
-- The previous version already required board members to be active members
-- of the same workspace, so everyone who could be mentioned before still can.
-- The signed-in author is still left out.
--
-- private.wm_board_update_mention_people_v1 is the single source used by the
-- mention directory, posting, replies, scheduled updates and the mention
-- commit, so replacing it is the whole change. Same signature and return type.
-- Apply by hand, after 20261225090000_board_files_column.

create or replace function private.wm_board_update_mention_people_v1(p_board_id uuid)
 returns table(id uuid, label text)
 language sql
 stable security definer
 set search_path to ''
as $function$
 select distinct on (p.id) p.id, coalesce(nullif(btrim(p.display_name), ''), 'Employee')
 from public.work_boards b
 join public.workspace_members w on w.workspace_id = b.workspace_id and w.active
 join public.profiles p on p.id = w.user_id and p.status = 'active'
 where b.id = p_board_id and p.id <> auth.uid()
 order by p.id;
$function$;

revoke all on function private.wm_board_update_mention_people_v1(uuid) from public, anon, authenticated;
