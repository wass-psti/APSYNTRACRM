-- VIS-01 candidate only. Keep outside supabase/migrations until explicit
-- production approval and deployment. This function returns a minimal, signed
-- same-workspace/same-board summary; the existing full read and action RPCs stay
-- unchanged.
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

  select count(*)
    into v_total
    from public.fueltrack_v3_requests r
   where r.workspace_id = v_workspace
     and r.board_id = p_board_id;

  select count(*)
    into v_my_total
    from public.fueltrack_v3_requests r
   where r.workspace_id = v_workspace
     and r.board_id = p_board_id
     and r.requested_by = v_user;

  -- Only the proposed VIS-01 summary fields are returned. Production activation
  -- remains gated on approval of this exact audience and field allowlist. In particular,
  -- never fall back to profiles.email when a display name is unavailable.
  select coalesce(
    jsonb_agg(to_jsonb(page_row) order by page_row.created_at desc, page_row.id desc),
    '[]'::jsonb
  )
    into v_rows
    from (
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
      order by r.created_at desc, r.id desc
      limit v_limit
    ) as page_row;

  select coalesce(
    jsonb_agg(to_jsonb(page_row) order by page_row.created_at desc, page_row.id desc),
    '[]'::jsonb
  )
    into v_my_rows
    from (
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
        true as is_mine
      from public.fueltrack_v3_requests r
      left join public.profiles p on p.id = r.requested_by
      where r.workspace_id = v_workspace
        and r.board_id = p_board_id
        and r.requested_by = v_user
      order by r.created_at desc, r.id desc
      limit v_limit
    ) as page_row;

  select jsonb_build_object(
    'total', count(*),
    'submitted', count(*) filter (where r.state = 'submitted'),
    'approved', count(*) filter (where r.state = 'approved'),
    'rejected', count(*) filter (where r.state = 'rejected'),
    'refuelingDone', count(*) filter (where r.state = 'refueling_done'),
    'completed', count(*) filter (where r.state = 'completed')
  )
    into v_summary
    from public.fueltrack_v3_requests r
   where r.workspace_id = v_workspace
     and r.board_id = p_board_id;

  select jsonb_build_object(
    'total', count(*),
    'submitted', count(*) filter (where r.state = 'submitted'),
    'approved', count(*) filter (where r.state = 'approved'),
    'rejected', count(*) filter (where r.state = 'rejected'),
    'refuelingDone', count(*) filter (where r.state = 'refueling_done'),
    'completed', count(*) filter (where r.state = 'completed')
  )
    into v_my_summary
    from public.fueltrack_v3_requests r
   where r.workspace_id = v_workspace
     and r.board_id = p_board_id
     and r.requested_by = v_user;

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
  'VIS-01 candidate: signed field-limited FuelTrack request summary for the existing workspace and exact-board audience; no private details, financial fields, receipt metadata or mutation authority.';
