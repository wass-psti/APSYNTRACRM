-- VIS-01 production migration.
-- Owner-approved existing FuelTrack+ Admin/User shared-summary contract.
-- Exposes only request identity/type/status/revision/display-name/timestamps/is_mine;
-- existing workspace/board checks, full reads and action RPCs remain unchanged.
create or replace function public.fueltrack_v3_shared_summary_read(
  p_board_id uuid,
  p_limit integer default 200
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_role text;
  v_limit integer := coalesce(p_limit, 200);
  v_total bigint;
  v_my_total bigint;
  v_rows jsonb;
  v_my_rows jsonb;
  v_summary jsonb;
  v_my_summary jsonb;
begin
  if v_user is null then
    raise exception 'FuelTrack authentication required'
      using errcode = '42501';
  end if;

  if v_limit < 1 or v_limit > 200 then
    raise exception 'FuelTrack shared summary page size must be between 1 and 200'
      using errcode = '22023';
  end if;

  -- Reuse the existing FuelTrack application, workspace and exact-board guard.
  -- Do not add grants, roles, board membership, or mutation capabilities here.
  v_workspace := public.fueltrack_v3_guard(p_board_id, false, false);
  v_role := public.module_role_for('fueltrack-plus', v_user);

  if coalesce(v_role, '') not in ('Admin', 'User') then
    raise exception 'FuelTrack shared summary access denied'
      using errcode = '42501';
  end if;

  -- Build the shared and personal projections from one materialized scoped read.
  -- This avoids repeatedly scanning the same board for each aggregate and row page.
  -- Never fall back to profiles.email when a display name is unavailable.
  with scoped as materialized (
    select
      r.id,
      r.kind,
      r.state,
      r.revision,
      case
        when nullif(btrim(p.display_name), '') is not null
         and position('@' in btrim(p.display_name)) = 0
          then btrim(p.display_name)
        else 'Member'
      end as requestor_name,
      r.created_at,
      coalesce(r.updated_at, r.created_at) as updated_at,
      (r.requested_by = v_user) as is_mine
    from public.fueltrack_v3_requests r
    left join public.profiles p on p.id = r.requested_by
    where r.workspace_id = v_workspace
      and r.board_id = p_board_id
  ),
  counts as (
    select
      count(*)::bigint as total,
      count(*) filter (where is_mine)::bigint as my_total,
      count(*) filter (where state = 'submitted')::bigint as submitted,
      count(*) filter (where state = 'approved')::bigint as approved,
      count(*) filter (where state = 'rejected')::bigint as rejected,
      count(*) filter (where state = 'refueling_done')::bigint as refueling_done,
      count(*) filter (where state = 'completed')::bigint as completed,
      count(*) filter (where is_mine and state = 'submitted')::bigint as my_submitted,
      count(*) filter (where is_mine and state = 'approved')::bigint as my_approved,
      count(*) filter (where is_mine and state = 'rejected')::bigint as my_rejected,
      count(*) filter (where is_mine and state = 'refueling_done')::bigint as my_refueling_done,
      count(*) filter (where is_mine and state = 'completed')::bigint as my_completed
    from scoped
  ),
  shared_page as (
    select coalesce(
      jsonb_agg(to_jsonb(page_row) order by page_row.created_at desc, page_row.id desc),
      '[]'::jsonb
    ) as rows
    from (
      select id, kind, state, revision, requestor_name, created_at, updated_at, is_mine
      from scoped
      order by created_at desc, id desc
      limit v_limit
    ) as page_row
  ),
  personal_page as (
    select coalesce(
      jsonb_agg(to_jsonb(page_row) order by page_row.created_at desc, page_row.id desc),
      '[]'::jsonb
    ) as rows
    from (
      select id, kind, state, revision, requestor_name, created_at, updated_at, true as is_mine
      from scoped
      where is_mine
      order by created_at desc, id desc
      limit v_limit
    ) as page_row
  )
  select
    counts.total,
    counts.my_total,
    shared_page.rows,
    personal_page.rows,
    jsonb_build_object(
      'total', counts.total,
      'submitted', counts.submitted,
      'approved', counts.approved,
      'rejected', counts.rejected,
      'refuelingDone', counts.refueling_done,
      'completed', counts.completed
    ),
    jsonb_build_object(
      'total', counts.my_total,
      'submitted', counts.my_submitted,
      'approved', counts.my_approved,
      'rejected', counts.my_rejected,
      'refuelingDone', counts.my_refueling_done,
      'completed', counts.my_completed
    )
  into v_total, v_my_total, v_rows, v_my_rows, v_summary, v_my_summary
  from counts
  cross join shared_page
  cross join personal_page;

  return jsonb_build_object(
    'status', 'VERIFIED_SHARED_SUMMARY_READ',
    'boardId', p_board_id,
    'workspaceId', v_workspace,
    'role', v_role,
    'rows', v_rows,
    'myRows', v_my_rows,
    'summary', v_summary,
    'mySummary', v_my_summary,
    'hasMore', v_total > v_limit,
    'hasMoreMine', v_my_total > v_limit,
    'limit', v_limit
  );
end;
$function$;

revoke all on function public.fueltrack_v3_shared_summary_read(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.fueltrack_v3_shared_summary_read(uuid, integer)
  to authenticated;

comment on function public.fueltrack_v3_shared_summary_read(uuid, integer) is
  'VIS-01 production: owner-approved signed field-limited FuelTrack request summary for the existing workspace and exact-board audience; no private details, financial fields, receipt metadata or mutation authority.';
