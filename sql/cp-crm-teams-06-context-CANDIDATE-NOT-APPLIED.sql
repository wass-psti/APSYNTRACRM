-- REVIEW CANDIDATE ONLY. Do not activate against production before acceptance.
-- Exact baseline guard; no new grants, roles, tables, or data writes.
BEGIN;
DO $guard$
BEGIN
 IF md5(pg_get_functiondef('public.wm_auth_access_context()'::regprocedure)) <> '7b3cdce3596b480a03279a6622e8117f'
 THEN RAISE EXCEPTION 'CP-CRM-TEAMS-06 baseline changed; re-review before activation'; END IF;
END;
$guard$;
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
  v_organization jsonb;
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

  -- Optional self-only organizational metadata. Existing context authority,
  -- assignments, role claims and response revision are not changed.
  if v_workspace is not null then
    begin
      if private.ws01_signed_actor_session() is not null
         and exists(select 1 from private.tt_department_catalog c where c.workspace_id=v_workspace) then
        select case when d.department is not null and c.id is null then null
          else jsonb_build_object('contract','apsyntra-self-organization-v1',
            'actorId',v_actor,'workspaceId',v_workspace,
            'departmentId',c.id,'departmentName',d.department) end
        into v_organization
        from (select 1) as anchor
        left join private.tt_employee_departments d on d.workspace_id=v_workspace and d.user_id=v_actor
        left join private.tt_department_catalog c on c.workspace_id=v_workspace and c.name=d.department;
      end if;
    exception when insufficient_privilege then
      -- Do not weaken the signed metadata guard or change the old context
      -- contract if the optional guard denies this session.
      v_organization := null;
    end;
  end if;

  return jsonb_build_object(
    'schema_version', '1.43.3-profile-avatar',
    'organization', v_organization,
    'user_id', v_actor,
    'workspace_id', v_workspace,
    'profile', v_profile,
    'assignments', v_assignments,
    'revision', coalesce(v_revision, now())
  );
end;
$function$;
COMMIT;
