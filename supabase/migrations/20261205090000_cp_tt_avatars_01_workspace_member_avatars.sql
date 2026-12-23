-- CP-TT-AVATARS-01: profile pictures for workspace co-members.
--
-- Storage already lets an active member read a co-member's avatar object
-- (private.profile_avatar_can_read). This read returns only the matching object
-- paths, so the CRM can show employees' photos instead of initials.
--  * Caller must be authenticated, active, and an active member of the
--    requested workspace, which must be their current workspace.
--  * Only active members with an avatar are returned; paths keep the existing
--    owner-shaped constraint (<user-uuid>/<object-uuid>.webp).
--  * No names, emails or roles are returned.
begin;

create or replace function public.apsyntra_workspace_member_avatars(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;
  if p_workspace_id is null or p_workspace_id is distinct from public.current_workspace_id(v_actor) then
    raise exception 'Workspace access denied' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.workspace_members m
    join public.profiles p on p.id = m.user_id
    where m.workspace_id = p_workspace_id
      and m.user_id = v_actor
      and m.active = true
      and p.status = 'active'
  ) then
    raise exception 'Workspace access denied' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'contract', 'apsyntra-member-avatars-v1',
    'workspaceId', p_workspace_id,
    'avatars', coalesce((
      select jsonb_agg(jsonb_build_object('userId', p.id, 'avatarPath', p.avatar_path) order by p.id)
      from public.workspace_members m
      join public.profiles p on p.id = m.user_id
      where m.workspace_id = p_workspace_id
        and m.active = true
        and p.status = 'active'
        and p.avatar_path is not null
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.apsyntra_workspace_member_avatars(uuid) from public;
revoke all on function public.apsyntra_workspace_member_avatars(uuid) from anon;
grant execute on function public.apsyntra_workspace_member_avatars(uuid) to authenticated;

comment on function public.apsyntra_workspace_member_avatars(uuid) is
  'CP-TT-AVATARS-01: avatar object paths of active co-members in the caller''s current workspace.';

commit;
