-- CP-FT-ROLES-01: FuelTrans Support role configuration.
--
-- Gives FuelTrans system administrators a working role editor inside the
-- FuelTrans app and seeds the current L1/L2 engineer roster.
--
--  * private.fueltrans_system_admins: accounts that always stay FuelTrans
--    "admin" (Lex Mariun B. Señagan and Lucky Ampalayohan). Together with the
--    existing apsyntra_role_bootstrap_identities they cannot be changed from
--    the role editor.
--  * public.fueltrans_role_roster_v1(workspace): active workspace members with
--    their FuelTrans role and CRM profile picture path. FuelTrans admins see
--    every member (to assign roles); L1/L2 engineers and other internal roles
--    see only the admin/L1/L2 roster (Shift Handover). Client roles see nothing.
--  * public.fueltrans_role_assign_v1(...): FuelTrans admin (with CRM manage
--    access) assigns an internal FuelTrans role to an active workspace member,
--    creating the membership if needed, or removes FuelTrans access
--    (p_role = null). Optimistic concurrency, advisory lock, audit event.
--  * Seed: in every workspace that already uses FuelTrans, keep the system
--    admins as admin and assign the engineer roster below. A name must match
--    exactly one active workspace member, otherwise it is skipped with a
--    NOTICE. Existing admins and client-managed memberships are never changed.
--
-- Safe to re-run. No table grants, RLS policies or existing functions change.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists private.fueltrans_system_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  canonical_email text not null unique,
  created_at timestamptz not null default now()
);
revoke all on table private.fueltrans_system_admins from public, anon, authenticated;
comment on table private.fueltrans_system_admins is
  'CP-FT-ROLES-01: FuelTrans system administrators. Always FuelTrans admin; protected from the role editor.';

insert into private.fueltrans_system_admins (user_id, canonical_email)
select p.id, lower(btrim(p.email))
from public.profiles p
where lower(btrim(p.email)) in (
  'lmsenagan@watchdogautomation.com.ph',
  'lampalayohan@watchdogautomation.com.ph'
)
on conflict (user_id) do nothing;

create or replace function private.fueltrans_is_protected_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null and (
    exists (select 1 from private.fueltrans_system_admins s where s.user_id = p_user_id)
    or exists (select 1 from public.apsyntra_role_bootstrap_identities b where b.user_id = p_user_id)
  );
$$;
revoke all on function private.fueltrans_is_protected_admin(uuid) from public, anon, authenticated;

-- Words of a person's name, lower-case, accents and punctuation removed.
create or replace function private.fueltrans_name_tokens(p_name text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_remove(regexp_split_to_array(
    btrim(regexp_replace(
      lower(translate(coalesce(p_name, ''), 'ñÑáéíóúÁÉÍÓÚàèìòùäëïöü', 'nnaeiouaeiouaeiouaeiou')),
      '[^a-z]+', ' ', 'g')),
    ' '), ''), '{}'::text[]);
$$;
revoke all on function private.fueltrans_name_tokens(text) from public, anon, authenticated;

create or replace function public.fueltrans_role_roster_v1(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_admin boolean;
begin
  if v_actor is null or p_workspace_id is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;
  v_role := private.fueltrans_current_role(p_workspace_id);
  if v_role is null or v_role in ('unioil', 'aramco', 'rephil', 'petron') then
    raise exception 'FuelTrans internal membership required' using errcode = '42501';
  end if;
  v_admin := v_role = 'admin';

  return jsonb_build_object(
    'contract', 'fueltrans-role-roster-v1',
    'workspaceId', p_workspace_id,
    'canManage', v_admin and coalesce(private.fueltrans_crm_access(p_workspace_id, 'manage'), false),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', p.id,
        'name', coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(m.display_name), ''), split_part(p.email, '@', 1)),
        'email', case when v_admin then p.email else null end,
        'avatarPath', p.avatar_path,
        'role', m.role,
        'enabled', coalesce(m.enabled and m.status = 'active', false),
        'status', m.status,
        'clientManaged', coalesce(m.client_code is not null or m.role in ('unioil', 'aramco', 'rephil', 'petron'), false),
        'protected', private.fueltrans_is_protected_admin(p.id),
        'updatedAt', m.updated_at
      ) order by lower(coalesce(nullif(btrim(p.display_name), ''), p.email)))
      from public.workspace_members w
      join public.profiles p on p.id = w.user_id and p.status = 'active'
      left join public.fueltrans_memberships m on m.workspace_id = w.workspace_id and m.user_id = w.user_id
      where w.workspace_id = p_workspace_id
        and w.active
        and (v_admin or (m.enabled and m.status = 'active'
          and m.role in ('admin', 'global_l1_support', 'local_l2_support')))
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.fueltrans_role_roster_v1(uuid) from public, anon, authenticated;
grant execute on function public.fueltrans_role_roster_v1(uuid) to authenticated;

create or replace function public.fueltrans_role_assign_v1(
  p_workspace_id uuid,
  p_target_user_id uuid,
  p_role text,
  p_expected_updated_at timestamptz default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_member public.fueltrans_memberships%rowtype;
  v_found boolean;
  v_name text;
  v_email text;
  v_before jsonb;
  v_after jsonb;
begin
  if v_actor is null or p_workspace_id is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;
  if private.fueltrans_current_role(p_workspace_id) is distinct from 'admin'
     or private.fueltrans_crm_access(p_workspace_id, 'manage') is distinct from true then
    raise exception 'FuelTrans administrator role required' using errcode = '42501';
  end if;
  if p_target_user_id is null or p_target_user_id = v_actor then
    raise exception 'You cannot change your own FuelTrans role' using errcode = '42501';
  end if;
  if private.fueltrans_is_protected_admin(p_target_user_id) then
    raise exception 'Protected FuelTrans system administrator' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in (
    'admin', 'fueltrans', 'watchdog_employee', 'global_l1_support',
    'local_l2_support', 'call_center_specialist', 'viewer') then
    raise exception 'Unsupported FuelTrans role' using errcode = '22023';
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), split_part(p.email, '@', 1)), p.email
  into v_name, v_email
  from public.workspace_members w
  join public.profiles p on p.id = w.user_id
  where w.workspace_id = p_workspace_id and w.user_id = p_target_user_id
    and w.active and p.status = 'active';
  if not found then
    raise exception 'User not active in this workspace' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_workspace_id::text || ':fueltrans:' || p_target_user_id::text, 0));

  select * into v_member from public.fueltrans_memberships
  where workspace_id = p_workspace_id and user_id = p_target_user_id
  for update;
  v_found := found;

  if (case when v_found then v_member.updated_at end) is distinct from p_expected_updated_at then
    raise exception 'FuelTrans role changed since it was loaded. Refresh and retry.' using errcode = 'PT409';
  end if;
  if v_found and (v_member.client_code is not null or v_member.role in ('unioil', 'aramco', 'rephil', 'petron')) then
    raise exception 'Client-managed FuelTrans membership cannot be changed here' using errcode = '42501';
  end if;
  v_before := case when v_found then jsonb_build_object(
    'role', v_member.role, 'enabled', v_member.enabled, 'status', v_member.status) end;

  if p_role is null then
    if not v_found then
      raise exception 'No FuelTrans membership exists to remove' using errcode = 'PT409';
    end if;
    update public.fueltrans_memberships
    set enabled = false, status = 'inactive', assigned_by = v_actor, updated_at = clock_timestamp()
    where workspace_id = p_workspace_id and user_id = p_target_user_id
    returning * into v_member;
  else
    insert into public.fueltrans_memberships (
      workspace_id, user_id, role, enabled, status, assigned_by,
      display_name, email, created_at, updated_at)
    values (
      p_workspace_id, p_target_user_id, p_role, true, 'active', v_actor,
      v_name, v_email, clock_timestamp(), clock_timestamp())
    on conflict (workspace_id, user_id) do update set
      role = excluded.role, enabled = true, status = 'active',
      assigned_by = v_actor,
      display_name = coalesce(public.fueltrans_memberships.display_name, excluded.display_name),
      email = coalesce(public.fueltrans_memberships.email, excluded.email),
      updated_at = clock_timestamp()
    returning * into v_member;
  end if;

  v_after := jsonb_build_object('role', v_member.role, 'enabled', v_member.enabled, 'status', v_member.status);
  insert into public.fueltrans_audit_events (
    workspace_id, actor_user_id, target_user_id, event_type, action, user_name, details)
  values (
    p_workspace_id, v_actor, p_target_user_id, 'role_configuration',
    case when p_role is null then 'remove_access' else 'assign_role' end, v_name,
    jsonb_build_object('before', v_before, 'after', v_after, 'source', 'cp-ft-roles-01'));

  return jsonb_build_object(
    'contract', 'fueltrans-role-assign-v1',
    'workspaceId', p_workspace_id,
    'userId', p_target_user_id,
    'role', v_member.role,
    'enabled', v_member.enabled and v_member.status = 'active',
    'updatedAt', v_member.updated_at);
end;
$$;
revoke all on function public.fueltrans_role_assign_v1(uuid, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.fueltrans_role_assign_v1(uuid, uuid, text, timestamptz) to authenticated;

-- Seed system admins and the engineer roster in workspaces that use FuelTrans.
do $seed$
declare
  v_ws uuid;
  v_entry record;
  v_match uuid[];
  v_existing public.fueltrans_memberships%rowtype;
  v_changed integer;
begin
  for v_ws in select distinct workspace_id from public.fueltrans_memberships loop
    -- System admins stay admin wherever they are active workspace members.
    insert into public.fueltrans_memberships (
      workspace_id, user_id, role, enabled, status, display_name, email, created_at, updated_at)
    select v_ws, p.id, 'admin', true, 'active', p.display_name, p.email, clock_timestamp(), clock_timestamp()
    from private.fueltrans_system_admins s
    join public.profiles p on p.id = s.user_id and p.status = 'active'
    join public.workspace_members w on w.user_id = p.id and w.workspace_id = v_ws and w.active
    on conflict (workspace_id, user_id) do update set
      role = 'admin', enabled = true, status = 'active', client_code = null, updated_at = clock_timestamp()
    where public.fueltrans_memberships.role is distinct from 'admin'
       or not public.fueltrans_memberships.enabled
       or public.fueltrans_memberships.status <> 'active';

    for v_entry in
      select * from (values
        ('jelou', 'enson', 'global_l1_support'),
        ('benjie', 'go', 'global_l1_support'),
        ('dale', 'rusiana', 'local_l2_support'),
        ('john', 'ng', 'local_l2_support'),
        ('julian', 'pagsuguiron', 'local_l2_support')
      ) as t(first_name, last_name, role)
    loop
      select array_agg(p.id) into v_match
      from public.workspace_members w
      join public.profiles p on p.id = w.user_id and p.status = 'active'
      where w.workspace_id = v_ws and w.active
        and private.fueltrans_name_tokens(p.display_name) @> array[v_entry.first_name, v_entry.last_name];

      if coalesce(array_length(v_match, 1), 0) <> 1 then
        raise notice 'CP-FT-ROLES-01: % % not assigned in workspace % (% matching members)',
          v_entry.first_name, v_entry.last_name, v_ws, coalesce(array_length(v_match, 1), 0);
        continue;
      end if;
      if private.fueltrans_is_protected_admin(v_match[1]) then continue; end if;

      select * into v_existing from public.fueltrans_memberships
      where workspace_id = v_ws and user_id = v_match[1];
      if found and (v_existing.role = 'admin' or v_existing.client_code is not null
                    or v_existing.role in ('unioil', 'aramco', 'rephil', 'petron')) then
        raise notice 'CP-FT-ROLES-01: % % kept as % in workspace %',
          v_entry.first_name, v_entry.last_name, v_existing.role, v_ws;
        continue;
      end if;

      insert into public.fueltrans_memberships (
        workspace_id, user_id, role, enabled, status, display_name, email, created_at, updated_at)
      select v_ws, p.id, v_entry.role, true, 'active', p.display_name, p.email, clock_timestamp(), clock_timestamp()
      from public.profiles p where p.id = v_match[1]
      on conflict (workspace_id, user_id) do update set
        role = excluded.role, enabled = true, status = 'active', updated_at = clock_timestamp()
      where public.fueltrans_memberships.role is distinct from excluded.role
         or not public.fueltrans_memberships.enabled
         or public.fueltrans_memberships.status <> 'active';
      get diagnostics v_changed = row_count;
      if v_changed = 0 then continue; end if;

      insert into public.fueltrans_audit_events (
        workspace_id, actor_user_id, target_user_id, event_type, action, user_name, details)
      values (v_ws, null, v_match[1], 'role_configuration', 'seed_role', null,
        jsonb_build_object('role', v_entry.role, 'source', 'cp-ft-roles-01'));
    end loop;
  end loop;
end
$seed$;

commit;

notify pgrst, 'reload schema';
