-- Revision 143: deleted columns join the same account trash as boards and
-- groups, with a real 30-day retention window.
-- Applied to the APSYNTRACRM project on 2026-12-23 (UTC).
--
-- The nightly purge job is NOT created here. Schedule it once per database:
--   select cron.schedule('wm-recoverable-column-retention-purge','20 2 * * *',
--     $$select private.wm_purge_expired_recoverable_columns();$$);
-- Without it, expired snapshots stop being readable (the read RPC filters
-- them) but are not physically removed.

-- Revision 143: deleted columns join the same account trash as boards and
-- groups, and the 30-day promise in the delete dialog becomes real.
--
-- Retention is derived from removed_at rather than stored, so there is no
-- schema change to the existing private snapshot table and no backfill.

create or replace function private.wm_recoverable_column_retention()
returns interval
language sql
immutable
set search_path = private, public
as $$ select interval '30 days' $$;

-- Drops snapshots past the retention window that were never restored. Cells
-- are removed by the existing foreign key cascade.
create or replace function private.wm_purge_expired_recoverable_columns()
returns integer
language plpgsql
security definer
set search_path = private, public
as $$
declare removed integer;
begin
  delete from private.wm_recoverable_deleted_columns
  where restored_at is null
    and removed_at < now() - private.wm_recoverable_column_retention();
  get diagnostics removed = row_count;
  return removed;
end
$$;

revoke all on function private.wm_purge_expired_recoverable_columns() from public;

-- Workspace-scoped trash rows for deleted columns, shaped like the existing
-- group history contract so the client can merge them without special cases.
create or replace function public.wm_r143_column_history_v1(p_workspace_id uuid, p_tab text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  actor uuid := auth.uid();
  ws uuid;
  result jsonb;
begin
  if actor is null or private.wm_board_config_session_active() is distinct from true then
    raise exception 'Signed active session required' using errcode = '42501';
  end if;
  ws := public.current_workspace_id(actor);
  if ws is null or ws is distinct from p_workspace_id
     or not exists(select 1 from public.profiles p where p.id = actor and p.status = 'active') then
    raise exception 'Active workspace required' using errcode = '42501';
  end if;
  -- Deleted columns are a trash concept only; the archive tab has none.
  if p_tab is null or p_tab not in ('archive', 'trash') then
    raise exception 'Invalid column history tab' using errcode = '22023';
  end if;
  if p_tab = 'archive' then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_at desc, r.id), '[]'::jsonb)
  into result
  from (
    select
      d.deletion_id                        as id,
      d.board_id                           as board_id,
      p_workspace_id                       as workspace_id,
      'Columns'::text                      as type,
      'trash'::text                        as tab,
      coalesce(d.column_snapshot->>'name', 'Column') as title,
      b.name                               as board_name,
      coalesce(pr.display_name, pr.email, '') as actor_name,
      d.value_count                        as value_count,
      d.removed_at                         as occurred_at,
      d.removed_at                         as updated_at,
      (d.removed_at + private.wm_recoverable_column_retention()) as expires_at,
      (public.work_board_access(d.board_id, 'manage') is true
        and b.status = 'active'
        and not private.wm_board_is_protected(d.board_id))       as can_restore,
      (public.work_board_access(d.board_id, 'manage') is true)   as can_delete
    from private.wm_recoverable_deleted_columns d
    join public.work_boards b on b.id = d.board_id
    left join public.profiles pr on pr.id = d.removed_by
    where b.workspace_id = p_workspace_id
      and d.restored_at is null
      and d.removed_at >= now() - private.wm_recoverable_column_retention()
      and public.work_board_access(d.board_id, 'view') is true
  ) r;

  return result;
end
$$;

-- Permanent deletion of one trashed column snapshot, from the Trash window.
create or replace function public.wm_r143_column_purge_v1(p_workspace_id uuid, p_deletion_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  actor uuid := auth.uid();
  ws uuid;
  d private.wm_recoverable_deleted_columns%rowtype;
  board_name text;
begin
  if actor is null or private.wm_board_config_session_active() is distinct from true then
    raise exception 'Signed active session required' using errcode = '42501';
  end if;
  ws := public.current_workspace_id(actor);
  if ws is null or ws is distinct from p_workspace_id then
    raise exception 'Active workspace required' using errcode = '42501';
  end if;

  select * into d from private.wm_recoverable_deleted_columns
  where deletion_id = p_deletion_id for update;
  if d.deletion_id is null or d.restored_at is not null then
    raise exception 'Trashed column not found' using errcode = '42501';
  end if;
  select b.name into board_name from public.work_boards b
  where b.id = d.board_id and b.workspace_id = p_workspace_id;
  if board_name is null then
    raise exception 'Trashed column not found' using errcode = '42501';
  end if;
  if not public.work_board_access(d.board_id, 'manage') then
    raise exception 'Board management required' using errcode = '42501';
  end if;

  delete from private.wm_recoverable_deleted_columns where deletion_id = p_deletion_id;

  perform public.work_board_log(d.board_id, 'column.purged',
    'Trashed column permanently deleted', 'column', d.column_id::text,
    jsonb_build_object('deletion_id', p_deletion_id,
      'column_name', d.column_snapshot->>'name', 'value_rows', d.value_count));

  return jsonb_build_object('deletion_id', p_deletion_id, 'action', 'purge');
end
$$;

grant execute on function public.wm_r143_column_history_v1(uuid, text) to authenticated;
grant execute on function public.wm_r143_column_purge_v1(uuid, uuid) to authenticated;;
