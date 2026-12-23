-- CP-MS-CRM-06A candidate: NOT APPLIED. Keep the existing immutable ledger.
-- A board observation is not an ECB/provider observation.
begin;
alter table private.mrh_fx_snapshots drop constraint mrh_fx_provenance_check;
alter table private.mrh_fx_snapshots add constraint mrh_fx_provenance_check check (
  (provenance in ('provider_reported','board_reported') and provider is not null and length(provider) between 1 and 120
   and provider=btrim(provider) and observation_ref is not null and length(observation_ref) between 1 and 240
   and observation_ref=btrim(observation_ref) and observed_at is not null and retrieved_at is not null
   and isfinite(observed_at) and isfinite(retrieved_at) and observed_at<=retrieved_at and retrieved_at<=recorded_at
   and usd_revision is null and eur_revision is null
   and (provenance='provider_reported' or (provider='CRM FOREX board'
      and observation_ref ~ '^forex-board:USD:[0-9a-f-]{36}:[0-9]{4}-[0-9]{2}-[0-9]{2}:EUR:[0-9a-f-]{36}:[0-9]{4}-[0-9]{2}-[0-9]{2}$')))
  or
  (provenance='legacy_unverified' and provider is null and observation_ref is null
   and observed_at is null and retrieved_at is null
   and usd_revision is not null and usd_revision>0 and eur_revision is not null and eur_revision>0)
);
create function private.mrh_forex_board_date(p_value jsonb)
returns date language plpgsql immutable set search_path='' as $$
declare d text;
begin
 if jsonb_typeof(p_value) is distinct from 'string' then return null;end if;
 d:=p_value#>>'{}';
 if length(d)<>10 or d !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null;end if;
 begin
  if to_char(d::date,'YYYY-MM-DD')<>d then return null;end if;
  return d::date;
 exception when datetime_field_overflow or invalid_datetime_format then return null;
 end;
end $$;

-- Resolve both observations within one stable MVCC read. Ignore undated and
-- archived rows. Reject future dates and invalid/conflicting rates at the latest
-- eligible date rather than silently choosing an older rate.
create function private.mrh_forex_board_pair(p_workspace uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare
 b constant uuid:='3419881a-a980-4df4-89de-28a467955148';
 dc constant uuid:='3cd6aac0-ce8d-4b10-8e6e-0f8ea9de847f';
 rc constant uuid:='8828635f-8588-48d5-a94a-72015c486900';
 ug constant uuid:='03f50e68-8d67-46e0-84b2-b42abcf97dad';
 eg constant uuid:='17853b6b-38e5-4468-b294-e992e5fd2123';
 pair jsonb; today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
begin
 if not exists(select 1 from public.work_boards where id=b and workspace_id=p_workspace and status='active')
 or not exists(select 1 from public.work_board_groups where id=ug and board_id=b and title='USD')
 or not exists(select 1 from public.work_board_groups where id=eg and board_id=b and title='EUR')
 or not exists(select 1 from public.work_board_columns where id=dc and board_id=b and name='Date' and data_type='date')
 or not exists(select 1 from public.work_board_columns where id=rc and board_id=b and name='Exchange Rate' and data_type='number') then
  raise exception 'FOREX board structure unavailable' using errcode='PT409';
 end if;
 with observations as materialized (
  select i.id,i.group_id,private.mrh_forex_board_date(d.value) as day,
   case when jsonb_typeof(r.value)='number' then private.mrh_fx_parse_rate(trim_scale((r.value#>>'{}')::numeric)::text) end as rate
  from public.work_board_items i
  left join public.work_board_item_values d on d.item_id=i.id and d.column_id=dc
  left join public.work_board_item_values r on r.item_id=i.id and r.column_id=rc
  where i.board_id=b and i.group_id in (ug,eg) and i.archived_at is null
 ), latest as (
  select group_id,max(day) as day from observations where day<=today group by group_id
 ), valid as (
  select o.group_id,o.day,min(o.rate) as rate,(array_agg(o.id order by o.id))[1] as id
  from observations o join latest l on l.group_id=o.group_id and l.day=o.day
  group by o.group_id,o.day
  having count(*)=count(o.rate) and count(distinct o.rate)=1
 )
 select jsonb_object_agg(case group_id when ug then 'usd' else 'eur' end,
   jsonb_build_object('itemId',id,'date',to_char(day,'YYYY-MM-DD'),'rate',rate::numeric(20,8)::text))
 into pair from valid;
 if pair is null or not (pair ? 'usd' and pair ? 'eur') then
  raise exception 'Latest USD or EUR board rate missing, invalid or conflicting' using errcode='PT409';
 end if;
 return pair||jsonb_build_object('boardId',b,'workspaceId',p_workspace,'provider','CRM FOREX board');
end $$;

-- Read only the two configured board observations under existing board view
-- permissions. No new membership, grants to source tables, or arbitrary board IDs.
create function public.mrh_read_forex_board_rates(p_board_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare w uuid;
begin
 if auth.uid() is null or p_board_id is distinct from '617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid
 or not coalesce(public.work_board_access(p_board_id,'view'),false)
 or not coalesce(public.work_board_access('3419881a-a980-4df4-89de-28a467955148','view'),false) then
  raise exception 'FOREX board read denied' using errcode='42501';
 end if;
 select workspace_id into w from public.work_boards where id=p_board_id and status='active';
 if w is null then raise exception 'Material Sourcing unavailable' using errcode='PT409';end if;
 return private.mrh_forex_board_pair(w);
end $$;

-- Capture only on an explicit pricing save path, never on a read or page open.
-- The existing insert routine deduplicates identical immutable observations.
create function public.mrh_capture_forex_board_fx(p_item uuid)
returns jsonb language plpgsql volatile security definer set search_path='' set timezone='UTC' as $$
declare
 b constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 w uuid; pair jsonb; u jsonb; e jsonb; ref text; snap uuid; retrieved timestamptz;
begin
 w:=private.mrh_sourcing_scope(b,p_item);
 if not coalesce(public.work_board_access(b,'edit'),false) then raise exception 'FX capture denied' using errcode='42501';end if;
 if private.mrh_fx_material_workspace(p_item) is distinct from w then raise exception 'Material scope changed' using errcode='PT409';end if;
 pair:=public.mrh_read_forex_board_rates(b);
 u:=pair->'usd';e:=pair->'eur';
 ref:='forex-board:USD:'||(u->>'itemId')||':'||(u->>'date')||':EUR:'||(e->>'itemId')||':'||(e->>'date');
 retrieved:=clock_timestamp();
 snap:=private.mrh_fx_insert(w,p_item,'board_reported',(u->>'rate')::numeric,(e->>'rate')::numeric,
  'CRM FOREX board',ref,greatest((u->>'date')::date,(e->>'date')::date)::timestamp at time zone 'Asia/Manila',
  retrieved,null,null);
 return private.mrh_fx_read(w,p_item,snap);
end $$;
revoke all on function private.mrh_forex_board_date(jsonb),private.mrh_forex_board_pair(uuid) from public,anon,authenticated;
revoke all on function public.mrh_read_forex_board_rates(uuid),public.mrh_capture_forex_board_fx(uuid) from public,anon,authenticated;
grant execute on function public.mrh_read_forex_board_rates(uuid),public.mrh_capture_forex_board_fx(uuid) to authenticated;
commit;
