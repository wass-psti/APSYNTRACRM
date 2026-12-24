-- Revision 141: named filter/sort views per board, so "Save as new view" in the
-- advanced filter panel persists instead of living only in the browser tab.
-- Applied to the APSYNTRACRM project on 2026-12-23 (UTC).
create table if not exists public.work_board_views (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.work_boards(id) on delete cascade,
  name text not null,
  filters jsonb not null default '{}'::jsonb,
  sort jsonb not null default '[]'::jsonb,
  position integer not null default 0,
  created_by uuid not null references public.profiles(id),
  updated_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_board_views_name_check
    check (char_length(btrim(name)) between 1 and 80),
  constraint work_board_views_position_check check (position >= 0),
  constraint work_board_views_board_name_key unique (board_id, name)
);

create index if not exists work_board_views_board_idx
  on public.work_board_views(board_id, position);

alter table public.work_board_views enable row level security;

drop policy if exists work_board_views_read on public.work_board_views;
create policy work_board_views_read on public.work_board_views
  for select using (public.work_board_access(board_id, 'read'));

-- Writes go through the RPCs below, which re-check edit access themselves.
drop policy if exists work_board_views_write on public.work_board_views;
create policy work_board_views_write on public.work_board_views
  for all using (public.work_board_access(board_id, 'edit'))
  with check (public.work_board_access(board_id, 'edit'));

create or replace function public.wm_board_views_read(p_board_id uuid)
returns setof public.work_board_views
language sql
stable
security definer
set search_path = public
as $$
  select v.* from public.work_board_views v
  where v.board_id = p_board_id and public.work_board_access(p_board_id, 'read')
  order by v.position, v.created_at;
$$;

create or replace function public.wm_board_view_save(
  p_board_id uuid, p_view_id uuid, p_name text, p_filters jsonb, p_sort jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  nm text := btrim(coalesce(p_name, ''));
  target uuid;
  next_position integer;
begin
  if not public.work_board_access(p_board_id, 'edit') then
    raise exception 'Board edit access denied' using errcode = '42501';
  end if;
  if char_length(nm) not between 1 and 80 then
    raise exception 'A view name must contain 1-80 characters';
  end if;
  if coalesce(jsonb_typeof(p_filters), 'object') <> 'object' then
    raise exception 'View filters must be an object';
  end if;
  if coalesce(jsonb_typeof(p_sort), 'array') <> 'array' then
    raise exception 'View sort must be an array';
  end if;
  -- A board full of views is almost certainly a runaway client, not intent.
  if p_view_id is null and
     (select count(*) from public.work_board_views where board_id = p_board_id) >= 40 then
    raise exception 'A board can hold at most 40 saved views';
  end if;

  if p_view_id is null then
    select coalesce(max(position) + 1, 0) into next_position
    from public.work_board_views where board_id = p_board_id;
    insert into public.work_board_views(board_id, name, filters, sort, position, created_by, updated_by)
    values (p_board_id, nm, coalesce(p_filters, '{}'::jsonb), coalesce(p_sort, '[]'::jsonb),
            next_position, auth.uid(), auth.uid())
    returning id into target;
    perform public.work_board_log(p_board_id, 'view.created', 'Board view created',
      'view', target::text, jsonb_build_object('name', nm));
  else
    update public.work_board_views
    set name = nm,
        filters = coalesce(p_filters, '{}'::jsonb),
        sort = coalesce(p_sort, '[]'::jsonb),
        updated_by = auth.uid(),
        updated_at = now()
    where id = p_view_id and board_id = p_board_id
    returning id into target;
    if target is null then raise exception 'View does not belong to this board'; end if;
    perform public.work_board_log(p_board_id, 'view.updated', 'Board view updated',
      'view', target::text, jsonb_build_object('name', nm));
  end if;
  return target;
end
$$;

create or replace function public.wm_board_view_delete(p_board_id uuid, p_view_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare removed text;
begin
  if not public.work_board_access(p_board_id, 'edit') then
    raise exception 'Board edit access denied' using errcode = '42501';
  end if;
  delete from public.work_board_views
  where id = p_view_id and board_id = p_board_id
  returning name into removed;
  if removed is null then raise exception 'View does not belong to this board'; end if;
  perform public.work_board_log(p_board_id, 'view.deleted', 'Board view deleted',
    'view', p_view_id::text, jsonb_build_object('name', removed));
end
$$;

grant execute on function public.wm_board_views_read(uuid) to authenticated;
grant execute on function public.wm_board_view_save(uuid, uuid, text, jsonb, jsonb) to authenticated;
grant execute on function public.wm_board_view_delete(uuid, uuid) to authenticated;
grant select on public.work_board_views to authenticated;
