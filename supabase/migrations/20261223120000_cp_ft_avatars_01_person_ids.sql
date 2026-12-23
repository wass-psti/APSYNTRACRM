-- CP-FT-AVATARS-01 — people's account ids for FuelTrack+ profile pictures.
--
-- Part 1: fueltrack_v3_shared_summary_read_v2
-- Add to each shared FuelTrack summary row:
--   requestor_id   the requestor's account id, so FuelTrack+ can show their
--                  profile picture the same way Fund Tracker does
--                  (CP-FRT-REQUESTOR-AVATAR-01A);
--   refueler_id,   who marked the request Refueling Done, and when — the
--   refueler_name, reference register's "Refueled by / at" column. The name
--   refueled_at    uses the same display-name rule as requestor_name, so an
--                  email address is never returned.
--
-- Account ids are already visible to every workspace member through the
-- signed co-member avatar read, and refueled_by/refueled_at are existing
-- columns; no private request details, roles, grants or policies change.
-- Only the column list of fueltrack_v3_shared_summary_read_v2 changes, and the frontend accepts the rows with or without it, so this can
-- be applied before or after the matching frontend release.
create or replace function public.fueltrack_v3_shared_summary_read_v2(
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
    raise exception 'FuelTrack authentication required' using errcode = '42501';
  end if;
  if v_limit < 1 or v_limit > 200 then
    raise exception 'FuelTrack shared summary page size must be between 1 and 200'
      using errcode = '22023';
  end if;

  v_workspace := public.fueltrack_v3_guard(p_board_id, false, false);
  v_role := public.module_role_for('fueltrack-plus', v_user);
  if coalesce(v_role, '') not in ('Admin', 'User') then
    raise exception 'FuelTrack shared summary access denied' using errcode = '42501';
  end if;

  with scoped as materialized (
    select
      r.id, r.kind, r.state, r.revision,
      case
        when nullif(btrim(p.display_name), '') is not null
         and position('@' in btrim(p.display_name)) = 0
          then btrim(p.display_name)
        else 'Member'
      end as requestor_name,
      case
        when r.kind = 'vehicle'
          then coalesce(nullif(left(btrim(r.details->>'plate'), 100), ''), 'Vehicle request')
        when r.kind = 'container'
          then 'Container × ' || coalesce(nullif(r.details->>'containerCount', ''), '1')
        else 'Fuel request'
      end as reference,
      r.created_at, coalesce(r.updated_at, r.created_at) as updated_at,
      r.completed_at, (r.requested_by = v_user) as is_mine,
      r.requested_by as requestor_id,
      r.refueled_by as refueler_id,
      case
        when r.refueled_by is null then null
        when nullif(btrim(q.display_name), '') is not null
         and position('@' in btrim(q.display_name)) = 0
          then btrim(q.display_name)
        else 'Member'
      end as refueler_name,
      r.refueled_at
    from public.fueltrack_v3_requests r
    left join public.profiles p on p.id = r.requested_by
    left join public.profiles q on q.id = r.refueled_by
    where r.workspace_id = v_workspace and r.board_id = p_board_id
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
    select coalesce(jsonb_agg(to_jsonb(page_row)
      order by page_row.created_at desc, page_row.id desc),'[]'::jsonb) as rows
    from (
      select id, kind, state, revision, requestor_name, reference,
        created_at, updated_at, completed_at, is_mine, requestor_id,
        refueler_id, refueler_name, refueled_at
      from scoped order by created_at desc, id desc limit v_limit
    ) as page_row
  ),
  personal_page as (
    select coalesce(jsonb_agg(to_jsonb(page_row)
      order by page_row.created_at desc, page_row.id desc),'[]'::jsonb) as rows
    from (
      select id, kind, state, revision, requestor_name, reference,
        created_at, updated_at, completed_at, true as is_mine, requestor_id,
        refueler_id, refueler_name, refueled_at
      from scoped where is_mine
      order by created_at desc, id desc limit v_limit
    ) as page_row
  )
  select counts.total, counts.my_total, shared_page.rows, personal_page.rows,
    jsonb_build_object('total',counts.total,'submitted',counts.submitted,
      'approved',counts.approved,'rejected',counts.rejected,
      'refuelingDone',counts.refueling_done,'completed',counts.completed),
    jsonb_build_object('total',counts.my_total,'submitted',counts.my_submitted,
      'approved',counts.my_approved,'rejected',counts.my_rejected,
      'refuelingDone',counts.my_refueling_done,'completed',counts.my_completed)
  into v_total,v_my_total,v_rows,v_my_rows,v_summary,v_my_summary
  from counts cross join shared_page cross join personal_page;

  return jsonb_build_object(
    'status','VERIFIED_SHARED_SUMMARY_READ','boardId',p_board_id,
    'workspaceId',v_workspace,'role',v_role,'rows',v_rows,'myRows',v_my_rows,
    'summary',v_summary,'mySummary',v_my_summary,
    'hasMore',v_total>v_limit,'hasMoreMine',v_my_total>v_limit,'limit',v_limit
  );
end;
$function$;

revoke all on function public.fueltrack_v3_shared_summary_read_v2(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.fueltrack_v3_shared_summary_read_v2(uuid, integer)
  to authenticated;

comment on function public.fueltrack_v3_shared_summary_read_v2(uuid, integer) is
  'CP-FT-AVATARS-01: signed field-limited shared FuelTrack summary with safe display references, completion timestamps, requestor account ids for profile pictures and the refueler display name and time; no private request details or mutation authority.';

-- Part 2: fueltrack_v3_audit_read
-- Return each event's actor_id beside actor_name so the Activity timeline can
-- show the actor's profile picture. The function is otherwise byte-for-byte
-- the production definition (baseline 2026-12-02); access stays Admin-only
-- through fueltrack_v3_guard(p_board_id,true,false), and grants are restated
-- unchanged.
create or replace function public.fueltrack_v3_audit_read(
 p_board_id uuid,p_before_id bigint default null,p_limit integer default 100
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_ws uuid; v_events jsonb; v_next bigint; v_has_more boolean;
begin
 v_ws:=public.fueltrack_v3_guard(p_board_id,true,false);
 if p_limit is null or p_limit<1 or p_limit>200 or
    (p_before_id is not null and p_before_id<1) then
   raise exception 'Invalid audit page' using errcode='22023';end if;
 with page as (
  select a.id,a.request_id,a.operation,a.to_state,a.from_state,
   a.revision,a.occurred_at,a.actor_id,
   coalesce(p.display_name,p.email,'Actor unavailable') as actor_name
  from public.fueltrack_v3_audit_events a
  left join public.profiles p on p.id=a.actor_id
  where a.workspace_id=v_ws and a.board_id=p_board_id
    and (p_before_id is null or a.id<p_before_id)
  order by a.id desc limit p_limit+1
 ), used as (
   select * from page order by id desc limit p_limit
 )
 select
   coalesce((select jsonb_agg(jsonb_build_object(
    'event_id','ft3-'||id::text,
    'sequence',id,
    'event_type','request_'||operation,
    'title','Fuel request '||operation,
    'message',coalesce(from_state,'new')||' → '||to_state,
    'request_id',request_id,
    'actor_name',actor_name,
    'actor_id',actor_id,
    'occurred_at',occurred_at) order by id desc) from used),'[]'::jsonb),
   (select min(id) from used),
   (select count(*)>p_limit from page)
 into v_events,v_next,v_has_more;
 return jsonb_build_object('status','VERIFIED_READ','boardId',p_board_id,
  'workspaceId',v_ws,'events',v_events,'nextCursor',v_next,
  'hasMore',v_has_more);
end; $$;

revoke all on function public.fueltrack_v3_audit_read(uuid,bigint,integer)
  from public, anon, authenticated;
grant execute on function public.fueltrack_v3_audit_read(uuid,bigint,integer)
  to authenticated;
