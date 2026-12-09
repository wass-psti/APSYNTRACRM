\set ON_ERROR_STOP on
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'CREATE ROLE authenticated NOLOGIN';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'CREATE ROLE anon NOLOGIN';
  END IF;
END;
$roles$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY, email text, display_name text, avatar_path text,
  platform_role text, status text NOT NULL, created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE TABLE public.workspace_members (
  workspace_id uuid NOT NULL, user_id uuid NOT NULL, active boolean NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE TABLE public.module_role_assignments (
  user_id uuid NOT NULL, module_id text NOT NULL, role text NOT NULL,
  enabled boolean NOT NULL, updated_at timestamptz NOT NULL
);
CREATE TABLE public.apsyntra_charter_workspace_roles (
  user_id uuid NOT NULL, workspace_id uuid NOT NULL, role text NOT NULL,
  enabled boolean NOT NULL, updated_at timestamptz NOT NULL
);
CREATE TABLE public.apsyntra_workspace_module_roles (
  user_id uuid NOT NULL, module_id text NOT NULL, workspace_id uuid NOT NULL,
  role text NOT NULL, enabled boolean NOT NULL, updated_at timestamptz NOT NULL
);
CREATE TABLE public.material_tracker_memberships (
  user_id uuid NOT NULL, workspace_id uuid NOT NULL, role text NOT NULL,
  enabled boolean NOT NULL, status text NOT NULL, updated_at timestamptz NOT NULL
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE SET search_path TO ''
AS $function$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$function$;

CREATE OR REPLACE FUNCTION public.current_workspace_id(p_user_id uuid DEFAULT auth.uid())
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_workspace uuid;
BEGIN
  SELECT wm.workspace_id INTO v_workspace
  FROM public.workspace_members wm
  WHERE wm.user_id = p_user_id AND wm.active IS TRUE
  ORDER BY wm.created_at ASC LIMIT 1;
  RETURN v_workspace;
END;
$function$;

CREATE OR REPLACE FUNCTION public.wm_auth_access_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_workspace uuid;
  v_profile jsonb;
  v_assignments jsonb;
  v_revision timestamptz;
begin
  if v_actor is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', p.id,
    'email', p.email,
    'display_name', p.display_name,
    'avatar_path', p.avatar_path,
    'platform_role', p.platform_role,
    'status', p.status,
    'created_at', p.created_at,
    'updated_at', p.updated_at
  ), p.updated_at
  into v_profile, v_revision
  from public.profiles p
  where p.id = v_actor;

  if v_profile is null then
    raise exception 'Authenticated profile is missing' using errcode = 'P0002';
  end if;

  -- Preserve the authoritative Material Tracker assignment projection.
  with assignments as (
    select m.user_id, m.module_id, m.role, m.enabled, m.updated_at
    from public.module_role_assignments m
    where m.user_id = v_actor
      and not exists (select 1 from public.apsyntra_charter_workspace_roles charter
        where charter.user_id=v_actor and charter.workspace_id=public.current_workspace_id(v_actor)
          and m.module_id='charter-navigator')
      and not exists (select 1 from public.apsyntra_workspace_module_roles scoped
        where scoped.user_id = v_actor and scoped.module_id = m.module_id
          and scoped.workspace_id = public.current_workspace_id(v_actor))
    union all
    select scoped.user_id,scoped.module_id,scoped.role,scoped.enabled,scoped.updated_at
    from public.apsyntra_workspace_module_roles scoped
    join public.workspace_members wm on wm.user_id=scoped.user_id
      and wm.workspace_id=scoped.workspace_id and wm.active is true
    where scoped.user_id=v_actor
      and scoped.workspace_id=public.current_workspace_id(v_actor)
    union all
    select charter.user_id,'charter-navigator'::text,charter.role,charter.enabled,charter.updated_at
    from public.apsyntra_charter_workspace_roles charter
    join public.workspace_members w on w.user_id=charter.user_id and w.workspace_id=charter.workspace_id and w.active
    where charter.user_id=v_actor and charter.workspace_id=public.current_workspace_id(v_actor)
    union all
    select mt.user_id, 'material-tracker'::text, mt.role,
      (mt.enabled = true and mt.status = 'active') as enabled, mt.updated_at
    from public.material_tracker_memberships mt
    join public.workspace_members wm
      on wm.workspace_id = mt.workspace_id
     and wm.user_id = mt.user_id
     and wm.active = true
    where mt.user_id = v_actor
  )
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'user_id', a.user_id,
      'module_id', a.module_id,
      'role', a.role,
      'enabled', a.enabled,
      'updated_at', a.updated_at
    ) order by a.module_id),
    '[]'::jsonb
  ), greatest(v_revision, max(a.updated_at))
  into v_assignments, v_revision
  from assignments a;

  -- Preserve host-authoritative active workspace resolution.
  if v_profile->>'status' = 'active' then
    v_workspace := public.current_workspace_id(v_actor);
    if v_workspace is not null and not exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = v_workspace
        and wm.user_id = v_actor
        and wm.active
    ) then
      v_workspace := null;
    end if;
  end if;

  return jsonb_build_object(
    'schema_version', '1.43.3-profile-avatar',
    'user_id', v_actor,
    'workspace_id', v_workspace,
    'profile', v_profile,
    'assignments', v_assignments,
    'revision', coalesce(v_revision, now())
  );
end;
$function$;


DO $reference$
DECLARE v_definition text;
BEGIN
  v_definition := pg_catalog.pg_get_functiondef('public.wm_auth_access_context()'::regprocedure);
  IF pg_catalog.strpos(v_definition, 'FUNCTION public.wm_auth_access_context()') = 0 THEN
    RAISE EXCEPTION 'Could not create the reference auth-context function';
  END IF;
  v_definition := pg_catalog.replace(
    v_definition,
    'FUNCTION public.wm_auth_access_context()',
    'FUNCTION public.wm_auth_access_context_reference()'
  );
  EXECUTE v_definition;
END;
$reference$;

REVOKE ALL ON FUNCTION public.wm_auth_access_context() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wm_auth_access_context() TO authenticated;

INSERT INTO public.profiles (
  id,email,display_name,avatar_path,platform_role,status,created_at,updated_at
) VALUES
  ('11111111-1111-4111-8111-111111111111','active@example.test','Active User',NULL,'member','active','2026-12-01T00:00:00Z','2026-12-08T00:00:00Z'),
  ('22222222-2222-4222-8222-222222222222','inactive@example.test','Inactive User',NULL,'member','inactive','2026-12-01T00:00:00Z','2026-12-08T00:00:00Z');

INSERT INTO public.workspace_members (workspace_id,user_id,active,created_at) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',TRUE,'2026-12-01T00:00:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222',TRUE,'2026-12-01T00:00:00Z');

INSERT INTO public.module_role_assignments (user_id,module_id,role,enabled,updated_at) VALUES
  ('11111111-1111-4111-8111-111111111111','charter-navigator','Editor',TRUE,'2026-12-08T00:00:00Z'),
  ('22222222-2222-4222-8222-222222222222','charter-navigator','Editor',TRUE,'2026-12-08T00:00:00Z');

INSERT INTO public.apsyntra_charter_workspace_roles (user_id,workspace_id,role,enabled,updated_at) VALUES
  ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Manager',TRUE,'2026-12-08T00:00:00Z'),
  ('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Manager',TRUE,'2026-12-08T00:00:00Z');

INSERT INTO public.apsyntra_workspace_module_roles (user_id,module_id,workspace_id,role,enabled,updated_at) VALUES
  ('11111111-1111-4111-8111-111111111111','charter-navigator','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Manager',TRUE,'2026-12-08T00:00:00Z'),
  ('22222222-2222-4222-8222-222222222222','charter-navigator','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Manager',TRUE,'2026-12-08T00:00:00Z');

INSERT INTO public.material_tracker_memberships (user_id,workspace_id,role,enabled,status,updated_at) VALUES
  ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Editor',TRUE,'active','2026-12-08T00:00:00Z'),
  ('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Editor',TRUE,'active','2026-12-08T00:00:00Z');
