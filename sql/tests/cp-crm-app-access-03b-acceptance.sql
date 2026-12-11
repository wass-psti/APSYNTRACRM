DO $acceptance$
DECLARE
  v_workspace uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_other_workspace uuid := '00000000-0000-4000-8000-000000000002'::uuid;
  v_admin uuid := '11111111-1111-4111-8111-111111111111'::uuid;
  v_target uuid := '22222222-2222-4222-8222-222222222222'::uuid;
  v_protected uuid := '33333333-3333-4333-8333-333333333333'::uuid;
  v_nonmember uuid := '44444444-4444-4444-8444-444444444444'::uuid;
  v_snapshot jsonb;
  v_context jsonb;
  v_result jsonb;
  v_module text;
  v_updated_at timestamptz;
  v_old_timestamp timestamptz;
  v_expected_error boolean;
BEGIN
  PERFORM set_config('app.workspace_id', v_workspace::text, false);
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, false);

  IF NOT has_function_privilege(
    'authenticated',
    'public.apsyntra_auxiliary_access_snapshot_v1(uuid)',
    'EXECUTE'
  ) OR NOT has_function_privilege(
    'authenticated',
    'public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz)',
    'EXECUTE'
  ) OR has_function_privilege(
    'anon',
    'public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Auxiliary access RPC grants do not match the signed application contract';
  END IF;

  v_snapshot := public.apsyntra_auxiliary_access_snapshot_v1(v_workspace);
  IF v_snapshot->>'contract' IS DISTINCT FROM 'apsyntra-auxiliary-access-v1'
     OR v_snapshot->>'workspaceId' IS DISTINCT FROM v_workspace::text
     OR jsonb_array_length(v_snapshot->'assignments') <> 18 THEN
    RAISE EXCEPTION 'Initial signed snapshot is incomplete';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_snapshot->'assignments') assignment
    WHERE assignment->>'userId' = v_target::text
      AND (
        assignment->>'source' IS DISTINCT FROM 'inherited'
        OR (assignment->>'enabled')::boolean IS DISTINCT FROM TRUE
        OR assignment->'updatedAt' IS DISTINCT FROM 'null'::jsonb
      )
  ) THEN
    RAISE EXCEPTION 'Existing workspace access was not preserved as inherited access';
  END IF;

  IF (
    SELECT count(*)
    FROM jsonb_array_elements(v_snapshot->'assignments') assignment
    WHERE assignment->>'userId' = v_target::text
  ) <> 6 THEN
    RAISE EXCEPTION 'Target snapshot does not contain all six applications';
  END IF;

  FOR v_module IN
    SELECT unnest(ARRAY[
      'fm1-ticketing',
      'paseo-de-lomboy',
      'chatroom',
      'daily-department-activity',
      'intracom',
      'inventory'
    ]::text[])
  LOOP
    v_result := public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_target, v_module, TRUE, NULL
    );
    IF v_result->>'contract' IS DISTINCT FROM 'apsyntra-auxiliary-access-change-v1'
       OR (v_result->>'changed')::boolean IS DISTINCT FROM TRUE
       OR v_result->>'source' IS DISTINCT FROM 'explicit'
       OR v_result->>'changeId' IS NULL
       OR v_result->>'updatedAt' IS NULL THEN
      RAISE EXCEPTION 'Explicit grant did not persist for %', v_module;
    END IF;

    v_updated_at := (v_result->>'updatedAt')::timestamptz;
    IF v_module = 'inventory' THEN
      v_old_timestamp := v_updated_at;
    END IF;

    v_result := public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_target, v_module, TRUE, v_updated_at
    );
    IF (v_result->>'changed')::boolean IS DISTINCT FROM FALSE
       OR v_result->>'changeId' IS NOT NULL
       OR (v_result->>'updatedAt')::timestamptz IS DISTINCT FROM v_updated_at THEN
      RAISE EXCEPTION 'Idempotent grant changed %', v_module;
    END IF;

    v_result := public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_target, v_module, FALSE, v_updated_at
    );
    IF (v_result->>'changed')::boolean IS DISTINCT FROM TRUE
       OR (v_result->>'enabled')::boolean IS DISTINCT FROM FALSE THEN
      RAISE EXCEPTION 'Revoke did not persist for %', v_module;
    END IF;

    v_updated_at := (v_result->>'updatedAt')::timestamptz;
    v_result := public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_target, v_module, TRUE, v_updated_at
    );
    IF (v_result->>'changed')::boolean IS DISTINCT FROM TRUE
       OR (v_result->>'enabled')::boolean IS DISTINCT FROM TRUE
       OR v_result->>'source' IS DISTINCT FROM 'explicit' THEN
      RAISE EXCEPTION 'Regrant did not persist for %', v_module;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.apsyntra_workspace_module_roles access
      WHERE access.workspace_id = v_workspace
        AND access.user_id = v_target
        AND access.module_id = v_module
        AND access.role = 'access-only'
        AND access.enabled IS TRUE
    ) THEN
      RAISE EXCEPTION 'Access-only assignment missing after regrant for %', v_module;
    END IF;
  END LOOP;

  IF (SELECT count(*) FROM public.apsyntra_role_change_requests) <> 18
     OR (SELECT count(*) FROM public.apsyntra_role_change_audit) <> 18 THEN
    RAISE EXCEPTION 'Grant/revoke/regrant operations were not fully audited';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.module_role_assignments
    WHERE module_id IN (
      'fm1-ticketing','paseo-de-lomboy','chatroom',
      'daily-department-activity','intracom','inventory'
    )
  ) THEN
    RAISE EXCEPTION 'Auxiliary entry access leaked into the global role assignment table';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.apsyntra_workspace_module_roles
    WHERE workspace_id = v_workspace
      AND user_id = v_target
      AND module_id = 'time-tracker'
      AND role = 'System Admin'
      AND enabled IS TRUE
  ) THEN
    RAISE EXCEPTION 'Existing operational application role was changed';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_target::text, false);
  v_context := public.wm_auth_access_context();
  IF v_context->'auxiliary_application_access' IS NULL
     OR jsonb_object_length(v_context->'auxiliary_application_access') <> 6
     OR EXISTS (
       SELECT 1
       FROM jsonb_each(v_context->'auxiliary_application_access') flag
       WHERE flag.value IS DISTINCT FROM 'true'::jsonb
     ) THEN
    RAISE EXCEPTION 'Signed context did not read back all six regranted applications';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_context->'assignments') assignment
    WHERE assignment->>'module_id' = 'inventory'
      AND assignment->>'role' = 'access-only'
      AND (assignment->>'enabled')::boolean IS TRUE
  ) THEN
    RAISE EXCEPTION 'Signed assignment projection omitted the access-only membership';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_admin::text, false);
  PERFORM public.apsyntra_auxiliary_access_snapshot_v1(v_workspace);
  PERFORM set_config('request.jwt.claim.sub', v_target::text, false);
  v_context := public.wm_auth_access_context();
  IF v_context->'auxiliary_application_access'->>'inventory' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Persisted access did not survive a fresh signed context read';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_admin::text, false);
  SELECT (assignment->>'updatedAt')::timestamptz
  INTO v_updated_at
  FROM jsonb_array_elements(
    public.apsyntra_auxiliary_access_snapshot_v1(v_workspace)->'assignments'
  ) assignment
  WHERE assignment->>'userId' = v_target::text
    AND assignment->>'moduleId' = 'inventory';

  v_result := public.apsyntra_auxiliary_access_set_v1(
    v_workspace, v_target, 'inventory', FALSE, v_updated_at
  );

  PERFORM set_config('request.jwt.claim.sub', v_target::text, false);
  v_context := public.wm_auth_access_context();
  IF v_context->'auxiliary_application_access'->>'inventory' IS DISTINCT FROM 'false'
     OR EXISTS (
       SELECT 1
       FROM jsonb_each(v_context->'auxiliary_application_access') flag
       WHERE flag.key <> 'inventory'
         AND flag.value IS DISTINCT FROM 'true'::jsonb
     ) THEN
    RAISE EXCEPTION 'Selective revocation changed an unrelated application';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_admin::text, false);
  SELECT updated_at INTO v_updated_at
  FROM public.apsyntra_workspace_module_roles
  WHERE workspace_id = v_workspace
    AND user_id = v_target
    AND module_id = 'inventory';

  v_result := public.apsyntra_auxiliary_access_set_v1(
    v_workspace, v_target, 'inventory', TRUE, v_updated_at
  );

  v_expected_error := FALSE;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_target, 'inventory', FALSE, v_old_timestamp
    );
  EXCEPTION WHEN SQLSTATE 'PT409' THEN
    v_expected_error := TRUE;
  END;
  IF NOT v_expected_error THEN
    RAISE EXCEPTION 'Stale auxiliary access revision was accepted';
  END IF;

  v_expected_error := FALSE;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_admin, 'fm1-ticketing', FALSE, NULL
    );
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_expected_error := TRUE;
  END;
  IF NOT v_expected_error THEN
    RAISE EXCEPTION 'Self-targeted access mutation was accepted';
  END IF;

  v_expected_error := FALSE;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_protected, 'fm1-ticketing', FALSE, NULL
    );
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_expected_error := TRUE;
  END;
  IF NOT v_expected_error THEN
    RAISE EXCEPTION 'Protected bootstrap access mutation was accepted';
  END IF;

  v_expected_error := FALSE;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(
      v_workspace, v_nonmember, 'fm1-ticketing', FALSE, NULL
    );
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_expected_error := TRUE;
  END;
  IF NOT v_expected_error THEN
    RAISE EXCEPTION 'Non-member access mutation was accepted';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_target::text, false);
  v_expected_error := FALSE;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_snapshot_v1(v_workspace);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_expected_error := TRUE;
  END;
  IF NOT v_expected_error THEN
    RAISE EXCEPTION 'Non-admin auxiliary access snapshot was accepted';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_admin::text, false);
  PERFORM set_config('app.workspace_id', v_other_workspace::text, false);
  v_expected_error := FALSE;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_snapshot_v1(v_other_workspace);
  EXCEPTION WHEN SQLSTATE '22023' THEN
    v_expected_error := TRUE;
  END;
  IF NOT v_expected_error THEN
    RAISE EXCEPTION 'Auxiliary access was exposed outside Work Management';
  END IF;

  IF (SELECT count(*) FROM public.apsyntra_role_change_requests) <> 20
     OR (SELECT count(*) FROM public.apsyntra_role_change_audit) <> 20 THEN
    RAISE EXCEPTION 'Unexpected audit count after selective revoke and regrant';
  END IF;

  RAISE NOTICE 'PASS: six applications grant/revoke/regrant, idempotency, audit, signed readback, selective revocation and role preservation';
END;
$acceptance$;
