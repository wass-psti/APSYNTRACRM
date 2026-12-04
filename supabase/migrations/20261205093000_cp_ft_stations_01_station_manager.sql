-- CP-FT-STATIONS-01: FuelTrans Station Manager (station registry).
--
-- Replaces the ticket-derived "Recorded Stations" view with an authoritative,
-- administrator-maintained registry, matching the original FuelTrans portal:
-- AnyDesk access, a 51-detail deployment tracker, Permit to Use and documents.
-- No stations are seeded: administrators add them.
--
-- Security model
--  * Tables live in the private schema; no direct grants. Every read and write
--    goes through the SECURITY DEFINER functions below.
--  * Station details: active internal FuelTrans roles (admin, fueltrans,
--    watchdog_employee, global_l1_support, local_l2_support,
--    call_center_specialist). Client and viewer roles have no access.
--  * AnyDesk passwords are never returned by list/detail reads. They are
--    revealed one station at a time to admin, L1, L2 and call-center roles,
--    and every reveal is written to fueltrans_audit_events.
--  * Create, edit, remove, documents and deployment variables: admin only.
--  * Optimistic concurrency via a revision number on every mutable row.
begin;

create table if not exists private.fueltrans_stations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  network text not null check (network in ('UNIOIL','ARAMCO','PETRON','REPHIL')),
  site_id text not null check (site_id ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$'),
  name text not null check (length(btrim(name)) between 1 and 160),
  anydesk_pos text check (anydesk_pos is null or anydesk_pos ~ '^[0-9 ]{6,20}$|^[A-Za-z0-9@._-]{3,80}$'),
  anydesk_bos text check (anydesk_bos is null or anydesk_bos ~ '^[0-9 ]{6,20}$|^[A-Za-z0-9@._-]{3,80}$'),
  anydesk_password text check (anydesk_password is null or length(anydesk_password) between 1 and 200),
  deployment jsonb not null default '{}'::jsonb check (jsonb_typeof(deployment) = 'object'),
  has_ptu boolean not null default false,
  revision integer not null default 1,
  created_by uuid not null,
  updated_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists fueltrans_stations_site_uq
  on private.fueltrans_stations (workspace_id, upper(site_id));

create table if not exists private.fueltrans_station_documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  station_id uuid not null references private.fueltrans_stations(id) on delete cascade,
  kind text not null check (kind in ('deployment','permit')),
  name text not null check (length(btrim(name)) between 1 and 160),
  mime text check (mime is null or mime in ('application/pdf','image/png','image/jpeg','image/webp')),
  content_base64 text check (content_base64 is null or length(content_base64) <= 2100000),
  link text check (link is null or (length(link) <= 2000 and link ~ '^https://[^[:space:]<>"]{3,}$')),
  size_bytes integer check (size_bytes is null or size_bytes between 1 and 1572864),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  check ((content_base64 is not null and mime is not null and size_bytes is not null and link is null)
      or (content_base64 is null and link is not null))
);
create index if not exists fueltrans_station_documents_station_idx
  on private.fueltrans_station_documents (station_id, kind, created_at);

create table if not exists private.fueltrans_station_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  variables jsonb not null check (jsonb_typeof(variables) = 'array'),
  revision integer not null default 1,
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);

alter table private.fueltrans_stations enable row level security;
alter table private.fueltrans_station_documents enable row level security;
alter table private.fueltrans_station_settings enable row level security;
revoke all on private.fueltrans_stations, private.fueltrans_station_documents,
  private.fueltrans_station_settings from public, anon, authenticated;

-- Role gate shared by every function below.
create or replace function private.fueltrans_station_role(p_workspace_id uuid, p_need text)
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
  if p_need = 'read' and v_role = any (array['admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support','call_center_specialist']) then
    return v_role;
  elsif p_need = 'secret' and v_role = any (array['admin','global_l1_support','local_l2_support','call_center_specialist']) then
    return v_role;
  elsif p_need = 'write' and v_role = 'admin' then
    return v_role;
  end if;
  raise exception 'FuelTrans station access is not permitted for this role' using errcode = '42501';
end;
$$;
revoke all on function private.fueltrans_station_role(uuid, text) from public, anon;
grant execute on function private.fueltrans_station_role(uuid, text) to authenticated;

create or replace function private.fueltrans_station_json(s private.fueltrans_stations)
returns jsonb
language sql
stable
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'id', s.id, 'workspaceId', s.workspace_id, 'network', s.network, 'siteId', s.site_id,
    'name', s.name, 'anydeskPos', s.anydesk_pos, 'anydeskBos', s.anydesk_bos,
    'hasPassword', s.anydesk_password is not null, 'deployment', s.deployment,
    'hasPtu', s.has_ptu, 'revision', s.revision, 'updatedAt', s.updated_at,
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'name', d.name, 'mime', d.mime,
        'sizeBytes', d.size_bytes, 'isLink', d.link is not null, 'createdAt', d.created_at)
        order by d.created_at, d.id)
      from private.fueltrans_station_documents d where d.station_id = s.id), '[]'::jsonb));
$$;
revoke all on function private.fueltrans_station_json(private.fueltrans_stations) from public, anon;

-- Full registry for the workspace (no passwords).
create or replace function public.fueltrans_station_list_v1(p_workspace_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_role text := private.fueltrans_station_role(p_workspace_id, 'read');
begin
  return jsonb_build_object(
    'contract', 'fueltrans-stations-v1', 'workspaceId', p_workspace_id, 'role', v_role,
    'canEdit', v_role = 'admin',
    'canRevealSecrets', v_role = any (array['admin','global_l1_support','local_l2_support','call_center_specialist']),
    'variables', (select v.variables from private.fueltrans_station_settings v where v.workspace_id = p_workspace_id),
    'variablesRevision', coalesce((select v.revision from private.fueltrans_station_settings v where v.workspace_id = p_workspace_id), 0),
    'stations', coalesce((select jsonb_agg(private.fueltrans_station_json(s) order by s.network, upper(s.site_id))
      from private.fueltrans_stations s where s.workspace_id = p_workspace_id), '[]'::jsonb));
end;
$$;

-- One AnyDesk password, audited.
create or replace function public.fueltrans_station_secret_v1(p_workspace_id uuid, p_station_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_station_role(p_workspace_id, 'secret');
  v_station private.fueltrans_stations;
begin
  select * into v_station from private.fueltrans_stations
   where id = p_station_id and workspace_id = p_workspace_id;
  if not found then raise exception 'Station not found' using errcode = 'P0002'; end if;
  insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
  values (p_workspace_id, auth.uid(), 'station_secret_viewed', 'reveal',
          jsonb_build_object('stationId', v_station.id, 'siteId', v_station.site_id, 'network', v_station.network, 'role', v_role));
  return jsonb_build_object('stationId', v_station.id, 'password', v_station.anydesk_password);
end;
$$;

-- Create or update a station. Keys absent from p_station keep their value; the
-- password changes only when "anydeskPassword" is present (null clears it).
create or replace function public.fueltrans_station_save_v1(p_workspace_id uuid, p_station jsonb, p_expected_revision integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_station_role(p_workspace_id, 'write');
  v_actor uuid := auth.uid();
  v_id uuid;
  v_row private.fueltrans_stations;
  v_deployment jsonb;
  v_key text;
  v_value jsonb;
begin
  if p_station is null or jsonb_typeof(p_station) <> 'object' then
    raise exception 'Invalid station' using errcode = '22023';
  end if;
  v_deployment := p_station->'deployment';
  if v_deployment is not null then
    if jsonb_typeof(v_deployment) <> 'object' or (select count(*) from jsonb_object_keys(v_deployment)) > 200 then
      raise exception 'Invalid deployment details' using errcode = '22023';
    end if;
    for v_key, v_value in select * from jsonb_each(v_deployment) loop
      if v_key !~ '^[a-z][a-z0-9_]{0,63}$' or jsonb_typeof(v_value) <> 'string' or length(v_value #>> '{}') > 4000 then
        raise exception 'Invalid deployment detail %', v_key using errcode = '22023';
      end if;
    end loop;
    select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_deployment
      from jsonb_each(v_deployment) e(k, v) where length(btrim(v #>> '{}')) > 0;
  end if;

  if nullif(p_station->>'id', '') is null then
    if p_expected_revision is not null and p_expected_revision <> 0 then
      raise exception 'New stations start at revision 0' using errcode = '22023';
    end if;
    insert into private.fueltrans_stations (workspace_id, network, site_id, name, anydesk_pos, anydesk_bos,
      anydesk_password, deployment, has_ptu, created_by, updated_by)
    values (p_workspace_id, upper(btrim(p_station->>'network')), btrim(p_station->>'siteId'), btrim(p_station->>'name'),
      nullif(btrim(coalesce(p_station->>'anydeskPos', '')), ''), nullif(btrim(coalesce(p_station->>'anydeskBos', '')), ''),
      nullif(p_station->>'anydeskPassword', ''), coalesce(v_deployment, '{}'::jsonb),
      coalesce((p_station->>'hasPtu')::boolean, false), v_actor, v_actor)
    returning * into v_row;
    insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
    values (p_workspace_id, v_actor, 'station_created', 'create', jsonb_build_object('stationId', v_row.id, 'siteId', v_row.site_id, 'network', v_row.network));
    return private.fueltrans_station_json(v_row);
  end if;

  v_id := (p_station->>'id')::uuid;
  update private.fueltrans_stations s set
    network = case when p_station ? 'network' then upper(btrim(p_station->>'network')) else s.network end,
    site_id = case when p_station ? 'siteId' then btrim(p_station->>'siteId') else s.site_id end,
    name = case when p_station ? 'name' then btrim(p_station->>'name') else s.name end,
    anydesk_pos = case when p_station ? 'anydeskPos' then nullif(btrim(coalesce(p_station->>'anydeskPos', '')), '') else s.anydesk_pos end,
    anydesk_bos = case when p_station ? 'anydeskBos' then nullif(btrim(coalesce(p_station->>'anydeskBos', '')), '') else s.anydesk_bos end,
    anydesk_password = case when p_station ? 'anydeskPassword' then nullif(p_station->>'anydeskPassword', '') else s.anydesk_password end,
    deployment = coalesce(v_deployment, s.deployment),
    has_ptu = case when p_station ? 'hasPtu' then coalesce((p_station->>'hasPtu')::boolean, false) else s.has_ptu end,
    revision = s.revision + 1, updated_by = v_actor, updated_at = now()
  where s.id = v_id and s.workspace_id = p_workspace_id and s.revision = p_expected_revision
  returning * into v_row;
  if not found then
    raise exception 'Station changed or was removed. Refresh and try again.' using errcode = '40001';
  end if;
  insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
  values (p_workspace_id, v_actor, 'station_updated', 'update', jsonb_build_object('stationId', v_row.id, 'siteId', v_row.site_id,
    'fields', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(p_station) k where k not in ('id','anydeskPassword')),
    'passwordChanged', p_station ? 'anydeskPassword'));
  return private.fueltrans_station_json(v_row);
end;
$$;

create or replace function public.fueltrans_station_delete_v1(p_workspace_id uuid, p_station_id uuid, p_expected_revision integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_station_role(p_workspace_id, 'write');
  v_row private.fueltrans_stations;
begin
  delete from private.fueltrans_stations
   where id = p_station_id and workspace_id = p_workspace_id and revision = p_expected_revision
  returning * into v_row;
  if not found then raise exception 'Station changed or was removed. Refresh and try again.' using errcode = '40001'; end if;
  insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
  values (p_workspace_id, auth.uid(), 'station_removed', 'delete', jsonb_build_object('stationId', v_row.id, 'siteId', v_row.site_id, 'network', v_row.network));
  return jsonb_build_object('stationId', v_row.id, 'removed', true);
end;
$$;

-- Documents: a small inline file (PDF/image up to 1.5 MB) or an https link.
create or replace function public.fueltrans_station_document_add_v1(p_workspace_id uuid, p_station_id uuid, p_document jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_station_role(p_workspace_id, 'write');
  v_doc private.fueltrans_station_documents;
begin
  if not exists (select 1 from private.fueltrans_stations where id = p_station_id and workspace_id = p_workspace_id) then
    raise exception 'Station not found' using errcode = 'P0002';
  end if;
  if (select count(*) from private.fueltrans_station_documents where station_id = p_station_id) >= 40 then
    raise exception 'A station can hold at most 40 documents' using errcode = '22023';
  end if;
  insert into private.fueltrans_station_documents (workspace_id, station_id, kind, name, mime, content_base64, link, size_bytes, created_by)
  values (p_workspace_id, p_station_id, p_document->>'kind', btrim(p_document->>'name'), nullif(p_document->>'mime', ''),
    nullif(p_document->>'contentBase64', ''), nullif(p_document->>'link', ''), nullif(p_document->>'sizeBytes', '')::integer, auth.uid())
  returning * into v_doc;
  insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
  values (p_workspace_id, auth.uid(), 'station_document_added', 'create', jsonb_build_object('stationId', p_station_id, 'documentId', v_doc.id, 'kind', v_doc.kind, 'name', v_doc.name));
  return jsonb_build_object('id', v_doc.id, 'kind', v_doc.kind, 'name', v_doc.name, 'mime', v_doc.mime,
    'sizeBytes', v_doc.size_bytes, 'isLink', v_doc.link is not null, 'createdAt', v_doc.created_at);
end;
$$;

create or replace function public.fueltrans_station_document_get_v1(p_workspace_id uuid, p_document_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_station_role(p_workspace_id, 'read');
  v_doc private.fueltrans_station_documents;
begin
  select * into v_doc from private.fueltrans_station_documents where id = p_document_id and workspace_id = p_workspace_id;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('id', v_doc.id, 'name', v_doc.name, 'mime', v_doc.mime, 'contentBase64', v_doc.content_base64, 'link', v_doc.link);
end;
$$;

create or replace function public.fueltrans_station_document_delete_v1(p_workspace_id uuid, p_document_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_station_role(p_workspace_id, 'write');
  v_doc private.fueltrans_station_documents;
begin
  delete from private.fueltrans_station_documents where id = p_document_id and workspace_id = p_workspace_id returning * into v_doc;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
  values (p_workspace_id, auth.uid(), 'station_document_removed', 'delete', jsonb_build_object('stationId', v_doc.station_id, 'documentId', v_doc.id, 'name', v_doc.name));
  return jsonb_build_object('id', v_doc.id, 'removed', true);
end;
$$;

-- Deployment variables (categories and fields); null means the built-in catalogue.
create or replace function public.fueltrans_station_variables_save_v1(p_workspace_id uuid, p_variables jsonb, p_expected_revision integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_role text := private.fueltrans_station_role(p_workspace_id, 'write');
  v_category jsonb;
  v_field jsonb;
  v_keys text[] := '{}';
  v_row private.fueltrans_station_settings;
begin
  if p_variables is null or jsonb_typeof(p_variables) <> 'array' or jsonb_array_length(p_variables) not between 1 and 30 then
    raise exception 'Invalid deployment variables' using errcode = '22023';
  end if;
  for v_category in select * from jsonb_array_elements(p_variables) loop
    if jsonb_typeof(v_category) <> 'object' or coalesce(v_category->>'key', '') !~ '^[a-z][a-z0-9_]{0,63}$'
       or length(btrim(coalesce(v_category->>'label', ''))) not between 1 and 80
       or jsonb_typeof(v_category->'fields') <> 'array' or jsonb_array_length(v_category->'fields') > 60 then
      raise exception 'Invalid deployment category' using errcode = '22023';
    end if;
    for v_field in select * from jsonb_array_elements(v_category->'fields') loop
      if coalesce(v_field->>'key', '') !~ '^[a-z][a-z0-9_]{0,63}$' or length(btrim(coalesce(v_field->>'label', ''))) not between 1 and 80
         or v_field->>'key' = any (v_keys) then
        raise exception 'Invalid or duplicate deployment field' using errcode = '22023';
      end if;
      v_keys := v_keys || (v_field->>'key');
    end loop;
  end loop;
  if p_expected_revision = 0 then
    insert into private.fueltrans_station_settings (workspace_id, variables, updated_by)
    values (p_workspace_id, p_variables, auth.uid())
    on conflict (workspace_id) do nothing
    returning * into v_row;
  else
    update private.fueltrans_station_settings set variables = p_variables, revision = revision + 1,
      updated_by = auth.uid(), updated_at = now()
     where workspace_id = p_workspace_id and revision = p_expected_revision
    returning * into v_row;
  end if;
  if v_row.workspace_id is null then
    raise exception 'Deployment variables changed. Refresh and try again.' using errcode = '40001';
  end if;
  insert into public.fueltrans_audit_events (workspace_id, actor_user_id, event_type, action, details)
  values (p_workspace_id, auth.uid(), 'station_variables_updated', 'update', jsonb_build_object('revision', v_row.revision, 'fields', cardinality(v_keys)));
  return jsonb_build_object('variables', v_row.variables, 'revision', v_row.revision);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.fueltrans_station_list_v1(uuid)',
    'public.fueltrans_station_secret_v1(uuid,uuid)',
    'public.fueltrans_station_save_v1(uuid,jsonb,integer)',
    'public.fueltrans_station_delete_v1(uuid,uuid,integer)',
    'public.fueltrans_station_document_add_v1(uuid,uuid,jsonb)',
    'public.fueltrans_station_document_get_v1(uuid,uuid)',
    'public.fueltrans_station_document_delete_v1(uuid,uuid)',
    'public.fueltrans_station_variables_save_v1(uuid,jsonb,integer)'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

commit;
