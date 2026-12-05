-- CP-FT-ANALYTICS-01: FuelTrans "Analytics & Audit" server logic.
--
-- 1. Technician analytics: which engineer type claims, resolves and escalates
--    tickets, computed from the trigger-written ticket event log
--    (public.fueltrans_ticket_events_v2) joined to FuelTrans memberships.
--    Claims = a ticket's L1/L2 assignee being set to a person; resolutions and
--    escalations = the actor of the status change. Distinct tickets per person.
-- 2. Downtime cost rates per system type (peso per hour), set by FuelTrans
--    administrators, so "Estimated Loss" uses configured rates only.
--
-- Access: internal FuelTrans roles (admin, fueltrans, watchdog_employee, L1,
-- L2, call center). Client-company and viewer roles get no staff analytics.
-- Rates are written by admins only and every change is audited.
begin;

create table if not exists private.fueltrans_analytics_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  downtime_rates jsonb not null default '{}'::jsonb check (jsonb_typeof(downtime_rates) = 'object'),
  revision integer not null default 1,
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);
alter table private.fueltrans_analytics_settings enable row level security;
revoke all on private.fueltrans_analytics_settings from public, anon, authenticated;

create or replace function private.fueltrans_analytics_role(p_workspace_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_role text;
begin
  if auth.uid() is null or p_workspace_id is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;
  v_role := private.fueltrans_current_role(p_workspace_id);
  if v_role = any (array['admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support','call_center_specialist']) then
    return v_role;
  end if;
  raise exception 'FuelTrans analytics are available to internal support roles only' using errcode = '42501';
end;
$$;
revoke all on function private.fueltrans_analytics_role(uuid) from public, anon;
grant execute on function private.fueltrans_analytics_role(uuid) to authenticated;

-- Engineer type shown in analytics for a membership role.
create or replace function private.fueltrans_role_group(p_role text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case p_role
    when 'global_l1_support' then 'L1 Engineer'
    when 'local_l2_support' then 'L2 Engineer'
    when 'admin' then 'System Admin'
    when 'call_center_specialist' then 'Call Center Agent'
    when 'unioil' then 'Client Company'
    when 'aramco' then 'Client Company'
    when 'rephil' then 'Client Company'
    when 'petron' then 'Client Company'
    when 'fueltrans' then 'Support Staff'
    when 'watchdog_employee' then 'Support Staff'
    when 'viewer' then 'Viewer'
    else 'Former member'
  end;
$$;
revoke all on function private.fueltrans_role_group(text) from public, anon;

create or replace function public.fueltrans_technician_analytics_v1(p_workspace_id uuid, p_from timestamptz default null, p_to timestamptz default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_analytics_role(p_workspace_id);
  v_result jsonb;
begin
  if p_from is not null and p_to is not null and p_to <= p_from then
    raise exception 'The period end must be after its start' using errcode = '22023';
  end if;
  with ev as (
    select e.ticket_id, e.actor_user_id, e.before_state b, e.after_state a
      from public.fueltrans_ticket_events_v2 e
     where e.workspace_id = p_workspace_id
       and (p_from is null or e.recorded_at >= p_from)
       and (p_to is null or e.recorded_at < p_to)
  ), acts as (
    select (a->>'assigned_l1')::uuid as user_id, ticket_id, 'claim_l1'::text as kind from ev
     where nullif(a->>'assigned_l1','') is not null and (b->>'assigned_l1') is distinct from (a->>'assigned_l1')
    union all
    select (a->>'assigned_l2')::uuid, ticket_id, 'claim_l2' from ev
     where nullif(a->>'assigned_l2','') is not null and (b->>'assigned_l2') is distinct from (a->>'assigned_l2')
    union all
    select actor_user_id, ticket_id, 'resolve' from ev
     where actor_user_id is not null and a->>'status' = 'Resolved' and (b->>'status') is distinct from 'Resolved'
    union all
    select actor_user_id, ticket_id, 'escalate' from ev
     where actor_user_id is not null and a->>'status' = 'Escalated to L2' and (b->>'status') is distinct from 'Escalated to L2'
  ), workload as (
    -- Current owner of each unresolved ticket: L2 assignee once at L2, otherwise L1 assignee.
    select case when t.status in ('Escalated to L2','Under L2 Review') and t.assigned_l2 is not null then t.assigned_l2 else t.assigned_l1 end as user_id,
           case when t.status in ('Escalated to L2','Under L2 Review') then 'l2' else 'l1' end as level
      from public.fueltrans_tickets t
     where t.workspace_id = p_workspace_id and t.deleted_at is null and t.archived = false and t.status <> 'Resolved'
  ), per_person as (
    select coalesce(x.user_id, w.user_id) as user_id,
           coalesce(x.claims, 0) as claims, coalesce(x.claims_l1, 0) as claims_l1, coalesce(x.claims_l2, 0) as claims_l2,
           coalesce(x.resolutions, 0) as resolutions, coalesce(x.escalations, 0) as escalations,
           coalesce(w.active, 0) as active
      from (
        select user_id,
               count(distinct ticket_id) filter (where kind in ('claim_l1','claim_l2')) as claims,
               count(distinct ticket_id) filter (where kind = 'claim_l1') as claims_l1,
               count(distinct ticket_id) filter (where kind = 'claim_l2') as claims_l2,
               count(distinct ticket_id) filter (where kind = 'resolve') as resolutions,
               count(distinct ticket_id) filter (where kind = 'escalate') as escalations
          from acts where user_id is not null group by user_id
      ) x
      full join (select user_id, count(*) as active from workload where user_id is not null group by user_id) w on w.user_id = x.user_id
  ), labeled as (
    select p.*, private.fueltrans_role_group(m.role) as role_group, m.role,
           coalesce(nullif(btrim(m.display_name), ''), nullif(btrim(m.email), ''), 'Former member') as name
      from per_person p
      left join public.fueltrans_memberships m on m.workspace_id = p_workspace_id and m.user_id = p.user_id
  )
  select jsonb_build_object(
    'contract', 'fueltrans-technician-analytics-v1',
    'workspaceId', p_workspace_id,
    'from', p_from, 'to', p_to,
    'activeL1', (select count(*) from workload where level = 'l1' and user_id is not null),
    'activeL2', (select count(*) from workload where level = 'l2'),
    'unassignedActive', (select count(*) from workload where user_id is null),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('group', g.role_group, 'people', g.people, 'claims', g.claims,
                  'claimsL1', g.claims_l1, 'claimsL2', g.claims_l2, 'resolutions', g.resolutions, 'escalations', g.escalations, 'active', g.active)
                  order by g.resolutions desc, g.claims desc, g.role_group)
                from (select role_group, count(*) as people, sum(claims) as claims, sum(claims_l1) as claims_l1, sum(claims_l2) as claims_l2,
                             sum(resolutions) as resolutions, sum(escalations) as escalations, sum(active) as active
                        from labeled group by role_group) g), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('userId', l.user_id, 'name', l.name, 'group', l.role_group,
                  'claims', l.claims, 'claimsL1', l.claims_l1, 'claimsL2', l.claims_l2, 'resolutions', l.resolutions,
                  'escalations', l.escalations, 'active', l.active)
                  order by l.resolutions desc, l.claims desc, l.name)
                from (select * from labeled order by resolutions desc, claims desc, name limit 50) l), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.fueltrans_downtime_rates_v1(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_analytics_role(p_workspace_id);
  v_row private.fueltrans_analytics_settings;
begin
  select * into v_row from private.fueltrans_analytics_settings where workspace_id = p_workspace_id;
  return jsonb_build_object('contract', 'fueltrans-downtime-rates-v1', 'workspaceId', p_workspace_id,
    'rates', coalesce(v_row.downtime_rates, '{}'::jsonb), 'revision', coalesce(v_row.revision, 0), 'canEdit', v_role = 'admin');
end;
$$;

create or replace function public.fueltrans_downtime_rates_save_v1(p_workspace_id uuid, p_rates jsonb, p_expected_revision integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_analytics_role(p_workspace_id);
  v_key text;
  v_value jsonb;
  v_row private.fueltrans_analytics_settings;
begin
  if v_role <> 'admin' then
    raise exception 'Only FuelTrans administrators can set downtime cost rates' using errcode = '42501';
  end if;
  if p_rates is null or jsonb_typeof(p_rates) <> 'object' or (select count(*) from jsonb_object_keys(p_rates)) > 20 then
    raise exception 'Invalid downtime rates' using errcode = '22023';
  end if;
  for v_key, v_value in select * from jsonb_each(p_rates) loop
    if length(btrim(v_key)) not between 1 and 40 or jsonb_typeof(v_value) <> 'number'
       or (v_value #>> '{}')::numeric < 0 or (v_value #>> '{}')::numeric > 10000000 then
      raise exception 'Invalid downtime rate for %', v_key using errcode = '22023';
    end if;
  end loop;
  if p_expected_revision = 0 then
    insert into private.fueltrans_analytics_settings (workspace_id, downtime_rates, updated_by)
    values (p_workspace_id, p_rates, auth.uid())
    on conflict (workspace_id) do nothing
    returning * into v_row;
  else
    update private.fueltrans_analytics_settings
       set downtime_rates = p_rates, revision = revision + 1, updated_by = auth.uid(), updated_at = now()
     where workspace_id = p_workspace_id and revision = p_expected_revision
    returning * into v_row;
  end if;
  if v_row.workspace_id is null then
    raise exception 'Downtime rates changed. Refresh and try again.' using errcode = '40001';
  end if;
  insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
  values (p_workspace_id, auth.uid(), 'downtime_rates_updated', 'update', jsonb_build_object('revision', v_row.revision, 'rates', p_rates));
  return jsonb_build_object('rates', v_row.downtime_rates, 'revision', v_row.revision);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.fueltrans_technician_analytics_v1(uuid,timestamptz,timestamptz)',
    'public.fueltrans_downtime_rates_v1(uuid)',
    'public.fueltrans_downtime_rates_save_v1(uuid,jsonb,integer)'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

commit;
