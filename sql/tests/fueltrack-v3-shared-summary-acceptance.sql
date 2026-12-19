-- Disposable-only VIS-01 contract test. Run after the existing FuelTrack
-- backend, Board-receipt and M3 acceptance suites.
\set ON_ERROR_STOP on

do $$
begin
  if has_function_privilege('anon', 'public.fueltrack_v3_shared_summary_read(uuid,integer)', 'EXECUTE') then
    raise exception 'Anonymous callers unexpectedly have legacy shared summary execute permission';
  end if;
  if not has_function_privilege('authenticated', 'public.fueltrack_v3_shared_summary_read(uuid,integer)', 'EXECUTE') then
    raise exception 'Authenticated callers do not have legacy shared summary execute permission';
  end if;
  if has_function_privilege('anon', 'public.fueltrack_v3_shared_summary_read_v2(uuid,integer)', 'EXECUTE') then
    raise exception 'Anonymous callers unexpectedly have versioned shared summary execute permission';
  end if;
  if not has_function_privilege('authenticated', 'public.fueltrack_v3_shared_summary_read_v2(uuid,integer)', 'EXECUTE') then
    raise exception 'Authenticated callers do not have versioned shared summary execute permission';
  end if;
end;
$$;

set role authenticated;
select set_config('request.jwt.claim.sub','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',false);
select set_config(
  'ft3.shared.peer_request_id',
  (
    public.fueltrack_v3_submit(
      '7af78b3f-67bf-4600-9aa1-9006d19d486e',
      '99999999-9999-4999-8999-999999999999',
      'vehicle',
      '{
        "plate":"SHARED-VIS-01",
        "owner":"Private Peer Owner",
        "origin":"Private Peer Origin",
        "destination":"Private Peer Destination",
        "purpose":"Private peer request detail"
      }'::jsonb
    )->>'id'
  ),
  false
);

do $$
declare
  v_board uuid := '7af78b3f-67bf-4600-9aa1-9006d19d486e';
  v_admin uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_creator uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_peer uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  v_peer_request uuid := current_setting('ft3.shared.peer_request_id')::uuid;
  v_admin_full jsonb;
  v_creator_full jsonb;
  v_peer_full jsonb;
  v_admin_shared jsonb;
  v_admin_legacy jsonb;
  v_creator_shared jsonb;
  v_peer_shared jsonb;
  v_limited jsonb;
  v_admin_ids uuid[];
  v_admin_full_ids uuid[];
  v_creator_full_ids uuid[];
  v_peer_full_ids uuid[];
  v_creator_ids uuid[];
  v_peer_ids uuid[];
  v_creator_owned_ids uuid[];
  v_peer_owned_ids uuid[];
  v_row jsonb;
begin
  perform set_config('request.jwt.claim.sub', v_admin::text, false);
  v_admin_full := public.fueltrack_v3_read(v_board, 200);
  v_admin_shared := public.fueltrack_v3_shared_summary_read_v2(v_board, 200);
  v_admin_legacy := public.fueltrack_v3_shared_summary_read(v_board, 200);

  perform set_config('request.jwt.claim.sub', v_creator::text, false);
  v_creator_full := public.fueltrack_v3_read(v_board, 200);
  v_creator_shared := public.fueltrack_v3_shared_summary_read_v2(v_board, 200);

  perform set_config('request.jwt.claim.sub', v_peer::text, false);
  v_peer_full := public.fueltrack_v3_read(v_board, 200);
  v_peer_shared := public.fueltrack_v3_shared_summary_read_v2(v_board, 200);

  if v_admin_legacy->>'status' <> 'VERIFIED_SHARED_SUMMARY_READ' then
    raise exception 'Legacy shared summary operation no longer returns its established status';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_admin_legacy->'rows') as item(value)
    where (
      select array_agg(key order by key)
      from jsonb_object_keys(item.value) as keys(key)
    ) is distinct from array[
      'created_at','id','is_mine','kind','requestor_name','revision','state','updated_at'
    ]::text[]
  ) then
    raise exception 'Legacy shared summary response shape changed during the versioned rollout';
  end if;

  if v_admin_shared->>'status' <> 'VERIFIED_SHARED_SUMMARY_READ'
     or v_creator_shared->>'status' <> 'VERIFIED_SHARED_SUMMARY_READ'
     or v_peer_shared->>'status' <> 'VERIFIED_SHARED_SUMMARY_READ' then
    raise exception 'Shared summary status did not verify for all three signed roles';
  end if;

  if v_admin_shared->>'role' <> 'Admin'
     or v_creator_shared->>'role' <> 'User'
     or v_peer_shared->>'role' <> 'User' then
    raise exception 'Shared summary role did not match the signed application role';
  end if;

  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_admin_full_ids
    from jsonb_array_elements(v_admin_full->'rows') as item(value);
  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_creator_full_ids
    from jsonb_array_elements(v_creator_full->'rows') as item(value);
  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_peer_full_ids
    from jsonb_array_elements(v_peer_full->'rows') as item(value);

  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_admin_ids
    from jsonb_array_elements(v_admin_shared->'rows') as item(value);
  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_creator_ids
    from jsonb_array_elements(v_creator_shared->'rows') as item(value);
  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_peer_ids
    from jsonb_array_elements(v_peer_shared->'rows') as item(value);

  if v_admin_ids is distinct from v_creator_ids
     or v_admin_ids is distinct from v_peer_ids then
    raise exception 'Admin, creator and non-creator received different shared summary IDs';
  end if;

  if not (v_peer_request = any(v_admin_ids))
     or not (v_peer_request = any(v_creator_ids))
     or not (v_peer_request = any(v_peer_ids)) then
    raise exception 'Peer-created request is missing from a shared summary';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_creator_full->'rows') as item(value)
    where value->>'id' = v_peer_request::text
  ) then
    raise exception 'Creator-scoped full read unexpectedly exposed the peer request';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_peer_full->'rows') as item(value)
    where value->>'id' <> v_peer_request::text
  ) then
    raise exception 'Peer full read unexpectedly exposed another creator request';
  end if;

  if not exists (
    select 1 from jsonb_array_elements(v_creator_shared->'rows') as item(value)
    where value->>'id' = v_peer_request::text and value->>'is_mine' = 'false'
      and value->>'requestor_name' = 'Peer Tester'
  ) then
    raise exception 'Creator did not receive the peer request as a display-name-only summary';
  end if;

  if not exists (
    select 1 from jsonb_array_elements(v_peer_shared->'rows') as item(value)
    where value->>'id' = v_peer_request::text and value->>'is_mine' = 'true'
  ) then
    raise exception 'Peer personal flag was not correct';
  end if;

  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_creator_owned_ids
    from jsonb_array_elements(v_creator_shared->'myRows') as item(value);
  select coalesce(array_agg((value->>'id')::uuid order by (value->>'id')::uuid), array[]::uuid[])
    into v_peer_owned_ids
    from jsonb_array_elements(v_peer_shared->'myRows') as item(value);

  if v_peer_owned_ids is distinct from array[v_peer_request]::uuid[] then
    raise exception 'My Requests projection did not isolate the peer creator';
  end if;

  if (v_peer_shared->'mySummary'->>'total')::integer <> 1
     or (v_admin_shared->'mySummary'->>'total')::integer <> 0
     or (v_creator_shared->'mySummary'->>'total')::integer <> cardinality(v_creator_owned_ids) then
    raise exception 'Personal summary counts did not match each signed requester';
  end if;

  if v_admin_full_ids is distinct from v_admin_ids
     or v_creator_full_ids is distinct from v_creator_owned_ids
     or v_peer_full_ids is distinct from v_peer_owned_ids then
    raise exception 'Existing full read IDs and authorized personal IDs did not reconcile';
  end if;

  -- Exact allowlist: no details, requester UUID, finance or receipt fields.
  for v_row in
    select value from jsonb_array_elements(v_admin_shared->'rows') as item(value)
    union all
    select value from jsonb_array_elements(v_creator_shared->'rows') as item(value)
    union all
    select value from jsonb_array_elements(v_peer_shared->'rows') as item(value)
    union all
    select value from jsonb_array_elements(v_admin_shared->'myRows') as item(value)
    union all
    select value from jsonb_array_elements(v_creator_shared->'myRows') as item(value)
    union all
    select value from jsonb_array_elements(v_peer_shared->'myRows') as item(value)
  loop
    if (
      select array_agg(key order by key)
        from jsonb_object_keys(v_row) as keys(key)
    ) is distinct from array[
      'completed_at','created_at','id','is_mine','kind','reference','requestor_name','revision','state','updated_at'
    ]::text[] then
      raise exception 'Shared summary returned a field outside the proposed allowlist';
    end if;

    if v_row ?| array[
      'details','requested_by','board_item_id','actual_amount','fuel_liters',
      'receipt_number','decided_at','refueled_at','receipt'
    ] then
      raise exception 'Shared summary returned protected request or receipt data';
    end if;

    if coalesce(v_row->>'reference','') = '' or not (v_row ? 'completed_at') then
      raise exception 'Shared summary omitted the safe display reference or completion timestamp';
    end if;

    if v_row->>'state' = 'completed' and nullif(v_row->>'completed_at','') is null then
      raise exception 'Completed shared summary omitted its completion timestamp';
    end if;

    if coalesce(v_row->>'requestor_name','') like '%@%' then
      raise exception 'Shared summary exposed an email-shaped requester value';
    end if;
  end loop;

  if (v_creator_shared->'summary'->>'total')::integer <> cardinality(v_admin_ids)
     or (v_creator_shared->'summary'->>'total')::integer <>
        (v_peer_shared->'summary'->>'total')::integer then
    raise exception 'Shared summary counts differ across authorized readers';
  end if;

  if (v_admin_shared->>'hasMore')::boolean or (v_admin_shared->>'hasMoreMine')::boolean
     or (v_creator_shared->>'hasMore')::boolean or (v_creator_shared->>'hasMoreMine')::boolean
     or (v_peer_shared->>'hasMore')::boolean or (v_peer_shared->>'hasMoreMine')::boolean then
    raise exception 'Unexpected partial state in the small disposable fixture';
  end if;

  -- The shared page is latest-first across the board, while My Requests
  -- is an independent latest-first page for the signed creator.
  perform set_config('request.jwt.claim.sub', v_creator::text, false);
  v_limited := public.fueltrack_v3_shared_summary_read_v2(v_board, 1);
  if jsonb_array_length(v_limited->'rows') <> 1
     or (v_limited->>'limit')::integer <> 1
     or (v_limited->>'hasMore')::boolean is distinct from
        ((v_limited->'summary'->>'total')::integer > 1)
     or jsonb_array_length(v_limited->'myRows') <> 1
     or v_limited->'myRows'->0->>'id' <> v_creator_full->'rows'->0->>'id'
     or v_limited->'myRows'->0->>'is_mine' <> 'true'
     or (v_limited->>'hasMoreMine')::boolean is distinct from
        ((v_limited->'mySummary'->>'total')::integer > 1) then
    raise exception 'Independent shared and personal page limits or partial flags failed';
  end if;

  begin
    perform public.fueltrack_v3_shared_summary_read_v2(v_board, 0);
    raise exception 'Invalid zero page size was unexpectedly accepted';
  exception when invalid_parameter_value then
    null;
  end;

  begin
    perform public.fueltrack_v3_shared_summary_read_v2(
      '00000000-0000-4000-8000-000000000000', 200
    );
    raise exception 'Wrong-board shared summary was unexpectedly accepted';
  exception when insufficient_privilege then
    null;
  end;

  -- Existing action and receipt guards remain authoritative for an ordinary
  -- non-creator even though the shared summary now contains the request ID.
  perform set_config('request.jwt.claim.sub', v_creator::text, false);

  begin
    perform public.fueltrack_v3_decide(v_board, v_peer_request, 1, 'approved', null);
    raise exception 'Ordinary creator unexpectedly approved a peer request';
  exception when insufficient_privilege then
    null;
  end;

  raise notice 'VIS01_OWNER_ACTION_DIAGNOSTIC user=% role=% access=%', auth.uid(),
    public.module_role_for('fueltrack-plus', auth.uid()),
    public.has_module_access('fueltrack-plus', auth.uid());

  begin
    perform public.fueltrack_v3_mark_refueled(v_board, v_peer_request, 1);
    raise exception 'Ordinary creator unexpectedly marked a peer request refueled';
  exception when insufficient_privilege OR serialization_failure then
    null;
  end;

  begin
    perform public.fueltrack_v3_complete(v_board, v_peer_request, 1, 100, 10, null);
    raise exception 'Ordinary creator unexpectedly completed a peer request';
  exception when insufficient_privilege OR serialization_failure then
    null;
  end;

  begin
    perform public.fueltrack_v3_receipt_read(v_board, v_peer_request);
    raise exception 'Ordinary creator unexpectedly read a peer receipt';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.fueltrack_v3_receipt_prepare(v_board, v_peer_request);
    raise exception 'Ordinary creator unexpectedly prepared a peer receipt';
  exception when insufficient_privilege then
    null;
  end;

  perform set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
  begin
    perform public.fueltrack_v3_shared_summary_read_v2(v_board, 200);
    raise exception 'Out-of-workspace user unexpectedly read the shared summary';
  exception when insufficient_privilege then
    null;
  end;

  perform set_config('request.jwt.claim.sub','',false);
  begin
    perform public.fueltrack_v3_shared_summary_read_v2(v_board, 200);
    raise exception 'Signed-out caller unexpectedly read the shared summary';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
select 'FT3_SHARED_SUMMARY_ACCEPTANCE_PASS' as result;
