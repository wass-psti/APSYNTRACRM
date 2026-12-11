-- CP-CRM-APP-ACCESS-03B: signed, workspace-scoped entry access for six native apps.
-- Preserve each application's domain memberships and operational role model.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '20s';

ALTER TABLE public.apsyntra_workspace_module_roles
  DROP CONSTRAINT IF EXISTS apsyntra_workspace_module_roles_module_id_check;

ALTER TABLE public.apsyntra_workspace_module_roles
  ADD CONSTRAINT apsyntra_workspace_module_roles_module_id_check
  CHECK (module_id = ANY (ARRAY[
    'time-tracker'::text,
    'fueltrack-plus'::text,
    'tradelink'::text,
    'order-intake'::text,
    'employee-eval'::text,
    'aps-aims'::text,
    'fm1-ticketing'::text,
    'paseo-de-lomboy'::text,
    'chatroom'::text,
    'daily-department-activity'::text,
    'intracom'::text,
    'inventory'::text
  ]));

CREATE OR REPLACE FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(
  p_workspace_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_assignments jsonb;
BEGIN
  PERFORM public.apsyntra_role_require_scope(p_workspace_id);

  IF p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Auxiliary application access is available only in Work Management'
      USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'userId', wm.user_id,
        'moduleId', app.module_id,
        'enabled', coalesce(access.enabled, true),
        'source', CASE WHEN access.user_id IS NULL THEN 'inherited' ELSE 'explicit' END,
        'updatedAt', access.updated_at
      )
      ORDER BY wm.user_id, app.module_id
    ),
    '[]'::jsonb
  )
  INTO v_assignments
  FROM public.workspace_members wm
  JOIN public.profiles p
    ON p.id = wm.user_id
   AND p.status = 'active'
  CROSS JOIN (VALUES
    ('fm1-ticketing'::text),
    ('paseo-de-lomboy'::text),
    ('chatroom'::text),
    ('daily-department-activity'::text),
    ('intracom'::text),
    ('inventory'::text)
  ) AS app(module_id)
  LEFT JOIN public.apsyntra_workspace_module_roles access
    ON access.workspace_id = wm.workspace_id
   AND access.user_id = wm.user_id
   AND access.module_id = app.module_id
  WHERE wm.workspace_id = p_workspace_id
    AND wm.active IS TRUE;

  RETURN jsonb_build_object(
    'contract', 'apsyntra-auxiliary-access-v1',
    'workspaceId', p_workspace_id,
    'assignments', v_assignments
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.apsyntra_auxiliary_access_set_v1(
  p_workspace_id uuid,
  p_target_user_id uuid,
  p_module_id text,
  p_enabled boolean,
  p_expected_updated_at timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_existing public.apsyntra_workspace_module_roles%ROWTYPE;
  v_exists boolean := false;
  v_changed boolean := false;
  v_before jsonb;
  v_after jsonb;
  v_change_id uuid;
BEGIN
  PERFORM public.apsyntra_role_require_scope(p_workspace_id);

  IF p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
     OR p_target_user_id IS NULL
     OR p_target_user_id = v_actor
     OR p_module_id IS NULL
     OR p_module_id NOT IN (
       'fm1-ticketing',
       'paseo-de-lomboy',
       'chatroom',
       'daily-department-activity',
       'intracom',
       'inventory'
     )
     OR p_enabled IS NULL
     OR EXISTS (
       SELECT 1
       FROM public.apsyntra_role_bootstrap_identities protected
       WHERE protected.user_id = p_target_user_id
     )
  THEN
    RAISE EXCEPTION 'Protected, self, or invalid auxiliary application target'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    JOIN public.profiles p ON p.id = wm.user_id
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = p_target_user_id
      AND wm.active IS TRUE
      AND p.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Target outside active workspace'
      USING ERRCODE = '42501';
  END IF;

  -- Match the existing central module-role lock key; the row remains
  -- workspace-scoped and is never written to the global legacy assignment table.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_target_user_id::text || ':module:' || p_module_id,
      0
    )
  );

  SELECT *
  INTO v_existing
  FROM public.apsyntra_workspace_module_roles
  WHERE workspace_id = p_workspace_id
    AND user_id = p_target_user_id
    AND module_id = p_module_id
  FOR UPDATE;

  v_exists := FOUND;

  IF v_exists THEN
    IF v_existing.role IS DISTINCT FROM 'access-only' THEN
      RAISE EXCEPTION 'Existing application role is not an access-only entry'
        USING ERRCODE = 'PT409';
    END IF;

    IF v_existing.updated_at IS DISTINCT FROM p_expected_updated_at THEN
      RAISE EXCEPTION 'Stale auxiliary application access assignment'
        USING ERRCODE = 'PT409';
    END IF;

    v_before := jsonb_build_object(
      'role', v_existing.role,
      'enabled', v_existing.enabled,
      'updatedAt', v_existing.updated_at,
      'source', 'explicit'
    );
  ELSE
    IF p_expected_updated_at IS NOT NULL THEN
      RAISE EXCEPTION 'Stale auxiliary application access assignment'
        USING ERRCODE = 'PT409';
    END IF;

    -- Existing workspace membership already provides inherited entry access.
    -- Persist an explicit true/false override only when an administrator acts.
    v_before := jsonb_build_object(
      'role', 'access-only',
      'enabled', true,
      'updatedAt', NULL,
      'source', 'inherited'
    );
  END IF;

  IF NOT v_exists THEN
    INSERT INTO public.apsyntra_workspace_module_roles (
      workspace_id,
      user_id,
      module_id,
      role,
      enabled,
      assigned_by,
      updated_at
    )
    VALUES (
      p_workspace_id,
      p_target_user_id,
      p_module_id,
      'access-only',
      p_enabled,
      v_actor,
      clock_timestamp()
    )
    RETURNING * INTO v_existing;

    v_changed := true;
  ELSIF v_existing.enabled IS DISTINCT FROM p_enabled THEN
    UPDATE public.apsyntra_workspace_module_roles
    SET enabled = p_enabled,
        assigned_by = v_actor,
        updated_at = clock_timestamp()
    WHERE workspace_id = p_workspace_id
      AND user_id = p_target_user_id
      AND module_id = p_module_id
    RETURNING * INTO v_existing;

    v_changed := true;
  END IF;

  v_after := jsonb_build_object(
    'role', v_existing.role,
    'enabled', v_existing.enabled,
    'updatedAt', v_existing.updated_at,
    'source', 'explicit'
  );

  IF v_changed THEN
    INSERT INTO public.apsyntra_role_change_requests (
      workspace_id,
      proposed_by,
      operation,
      payload,
      status
    )
    VALUES (
      p_workspace_id,
      v_actor,
      CASE WHEN p_enabled THEN 'assignment.assign' ELSE 'assignment.revoke' END,
      jsonb_build_object(
        'targetUserId', p_target_user_id,
        'scope', 'module',
        'resourceId', p_module_id,
        'accessOnly', true,
        'previous', v_before,
        'result', v_after,
        'requestedEnabled', p_enabled
      ),
      'applied'
    )
    RETURNING id INTO v_change_id;

    INSERT INTO public.apsyntra_role_change_audit (
      change_id,
      workspace_id,
      actor_id,
      event,
      detail
    )
    VALUES (
      v_change_id,
      p_workspace_id,
      v_actor,
      'applied',
      jsonb_build_object(
        'targetUserId', p_target_user_id,
        'scope', 'module',
        'resourceId', p_module_id,
        'accessOnly', true,
        'before', v_before,
        'after', v_after,
        'applied', true
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'contract', 'apsyntra-auxiliary-access-change-v1',
    'workspaceId', p_workspace_id,
    'targetUserId', p_target_user_id,
    'moduleId', p_module_id,
    'enabled', v_existing.enabled,
    'changed', v_changed,
    'source', 'explicit',
    'updatedAt', v_existing.updated_at,
    'changeId', v_change_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid, uuid, text, boolean, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid, uuid, text, boolean, timestamptz)
  TO authenticated;

-- Extend the existing signed context with a six-key access projection.
-- The existing assignments, workspace identity and revision sources are retained.
CREATE OR REPLACE FUNCTION public.wm_auth_access_context()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_workspace uuid;
  v_profile jsonb;
  v_assignments jsonb;
  v_auxiliary_application_access jsonb;
  v_revision timestamptz;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'id', p.id,
    'email', p.email,
    'display_name', p.display_name,
    'avatar_path', p.avatar_path,
    'platform_role', p.platform_role,
    'status', p.status,
    'created_at', p.created_at,
    'updated_at', p.updated_at
  ), p.updated_at
  INTO v_profile, v_revision
  FROM public.profiles p
  WHERE p.id = v_actor;

  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'Authenticated profile is missing' USING ERRCODE = 'P0002';
  END IF;

  -- Resolve the stable workspace once and reuse it throughout this request.
  v_workspace := public.current_workspace_id(v_actor);

  -- Preserve the authoritative Material Tracker assignment projection.
  WITH assignments AS (
    SELECT m.user_id, m.module_id, m.role, m.enabled, m.updated_at
    FROM public.module_role_assignments m
    WHERE m.user_id = v_actor
      AND NOT EXISTS (
        SELECT 1
        FROM public.apsyntra_charter_workspace_roles charter
        WHERE charter.user_id = v_actor
          AND charter.workspace_id = v_workspace
          AND m.module_id = 'charter-navigator'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.apsyntra_workspace_module_roles scoped
        WHERE scoped.user_id = m.user_id
          AND scoped.module_id = m.module_id
          AND scoped.workspace_id = v_workspace
      )
    UNION ALL
    SELECT scoped.user_id, scoped.module_id, scoped.role, scoped.enabled, scoped.updated_at
    FROM public.apsyntra_workspace_module_roles scoped
    JOIN public.workspace_members wm
      ON wm.user_id = scoped.user_id
     AND wm.workspace_id = scoped.workspace_id
     AND wm.active IS TRUE
    WHERE scoped.user_id = v_actor
      AND scoped.workspace_id = v_workspace
    UNION ALL
    SELECT charter.user_id, 'charter-navigator'::text, charter.role, charter.enabled, charter.updated_at
    FROM public.apsyntra_charter_workspace_roles charter
    JOIN public.workspace_members w
      ON w.user_id = charter.user_id
     AND w.workspace_id = charter.workspace_id
     AND w.active
    WHERE charter.user_id = v_actor
      AND charter.workspace_id = v_workspace
    UNION ALL
    SELECT mt.user_id, 'material-tracker'::text, mt.role,
      (mt.enabled = TRUE AND mt.status = 'active') AS enabled, mt.updated_at
    FROM public.material_tracker_memberships mt
    JOIN public.workspace_members wm
      ON wm.workspace_id = mt.workspace_id
     AND wm.user_id = mt.user_id
     AND wm.active = TRUE
    WHERE mt.user_id = v_actor
  )
  SELECT coalesce(
    jsonb_agg(jsonb_build_object(
      'user_id', a.user_id,
      'module_id', a.module_id,
      'role', a.role,
      'enabled', a.enabled,
      'updated_at', a.updated_at
    ) ORDER BY a.module_id),
    '[]'::jsonb
  ), greatest(v_revision, max(a.updated_at))
  INTO v_assignments, v_revision
  FROM assignments a;

  -- Preserve host-authoritative active workspace resolution.
  IF v_profile->>'status' = 'active' THEN
    IF v_workspace IS NOT NULL AND NOT EXISTS (
      SELECT 1
      FROM public.workspace_members wm
      WHERE wm.workspace_id = v_workspace
        AND wm.user_id = v_actor
        AND wm.active
    ) THEN
      v_workspace := NULL;
    END IF;
  ELSE
    v_workspace := NULL;
  END IF;

  IF v_workspace = '00000000-0000-4000-8000-000000000001'::uuid THEN
    SELECT jsonb_object_agg(
      app.module_id,
      coalesce(scoped.enabled, TRUE)
      ORDER BY app.module_id
    )
    INTO v_auxiliary_application_access
    FROM (VALUES
      ('fm1-ticketing'::text),
      ('paseo-de-lomboy'::text),
      ('chatroom'::text),
      ('daily-department-activity'::text),
      ('intracom'::text),
      ('inventory'::text)
    ) AS app(module_id)
    LEFT JOIN public.apsyntra_workspace_module_roles scoped
      ON scoped.workspace_id = v_workspace
     AND scoped.user_id = v_actor
     AND scoped.module_id = app.module_id;
  ELSE
    v_auxiliary_application_access := NULL;
  END IF;

  RETURN jsonb_build_object(
    'schema_version', '1.43.3-profile-avatar',
    'user_id', v_actor,
    'workspace_id', v_workspace,
    'profile', v_profile,
    'assignments', v_assignments,
    'auxiliary_application_access', v_auxiliary_application_access,
    'revision', coalesce(v_revision, now())
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.wm_auth_access_context()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wm_auth_access_context()
  TO authenticated;

COMMIT;
