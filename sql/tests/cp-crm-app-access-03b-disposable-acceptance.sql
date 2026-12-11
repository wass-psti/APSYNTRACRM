-- CP-CRM-APP-ACCESS-03B disposable SQL acceptance.
-- Exercises the existing signed role service, persisted readback and self projection.
BEGIN;
DO $test$
DECLARE
  v_workspace uuid := '00000000-0000-4000-8000-000000000001';
  v_other_workspace uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_actor uuid := '00000000-0000-4000-8000-000000000001';
  v_target uuid := '11111111-1111-4111-8111-111111111111';
  v_foreign uuid := '22222222-2222-4222-8222-222222222222';
  v_protected uuid := '33333333-3333-4333-8333-333333333333';
  v_ordinary uuid := '44444444-4444-4444-8444-444444444444';
  v_snapshot jsonb;
  v_item jsonb;
  v_change jsonb;
  v_updated timestamptz;
  v_access jsonb;
  v_access_again jsonb;
  v_count bigint;
  v_members_before bigint;
  v_members_after bigint;
  v_global_before bigint;
  v_global_after bigint;
  v_time_tracker_revision timestamptz;
  v_loop record;
BEGIN
  PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
  PERFORM set_config('app.workspace_id',v_workspace::text,true);

  INSERT INTO public.apsyntra_workspace_module_roles(
    workspace_id,user_id,module_id,role,enabled,assigned_by,updated_at
  ) VALUES (
    v_workspace,v_target,'time-tracker','Supervisor',true,v_actor,'2026-12-11 00:00:00+00'::timestamptz
  ) ON CONFLICT(workspace_id,user_id,module_id) DO NOTHING;
  SELECT updated_at INTO v_time_tracker_revision
  FROM public.apsyntra_workspace_module_roles
  WHERE workspace_id=v_workspace AND user_id=v_target AND module_id='time-tracker';

  SELECT count(*) INTO v_members_before FROM public.workspace_members;
  SELECT count(*) INTO v_global_before FROM public.module_role_assignments;

  v_snapshot:=public.apsyntra_auxiliary_access_snapshot_v1(v_workspace);
  IF v_snapshot->>'contract'<>'apsyntra-auxiliary-access-v1' THEN
    RAISE EXCEPTION 'Unexpected auxiliary snapshot contract';
  END IF;
  IF v_snapshot->>'workspaceId'<>v_workspace::text THEN
    RAISE EXCEPTION 'Auxiliary snapshot workspace mismatch';
  END IF;
  SELECT jsonb_array_length(v_snapshot->'assignments') INTO v_count;
  IF v_count<>24 THEN RAISE EXCEPTION 'Expected 24 inherited assignments, found %',v_count; END IF;
  SELECT count(DISTINCT value->>'moduleId') INTO v_count
  FROM jsonb_array_elements(v_snapshot->'assignments') AS x(value);
  IF v_count<>6 THEN RAISE EXCEPTION 'Expected six auxiliary application ids'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_snapshot->'assignments') AS x(value)
    WHERE value->>'source'<>'inherited'
       OR value->>'enabled'<>'true'
       OR value->'updatedAt'<>'null'::jsonb
  ) THEN RAISE EXCEPTION 'Initial membership must preserve inherited access'; END IF;

  -- First revocation must create an explicit false override from inherited true.
  v_change:=public.apsyntra_auxiliary_access_set_v1(
    v_workspace,v_target,'fm1-ticketing',false,NULL
  );
  IF v_change->>'contract'<>'apsyntra-auxiliary-access-change-v1'
     OR v_change->>'source'<>'explicit'
     OR v_change->>'enabled'<>'false'
     OR v_change->>'changed'<>'true'
     OR v_change->>'changeId' IS NULL
     OR v_change->>'updatedAt' IS NULL THEN
    RAISE EXCEPTION 'Individual revocation did not return authoritative change receipt';
  END IF;
  v_updated:=(v_change->>'updatedAt')::timestamptz;

  v_snapshot:=public.apsyntra_auxiliary_access_snapshot_v1(v_workspace);
  SELECT value INTO v_item
  FROM jsonb_array_elements(v_snapshot->'assignments') AS x(value)
  WHERE value->>'userId'=v_target::text AND value->>'moduleId'='fm1-ticketing';
  IF v_item->>'source'<>'explicit' OR v_item->>'enabled'<>'false'
     OR (v_item->>'updatedAt')::timestamptz IS DISTINCT FROM v_updated THEN
    RAISE EXCEPTION 'Persisted individual revocation readback mismatch';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.apsyntra_role_change_audit
    WHERE change_id=(v_change->>'changeId')::uuid
  ) THEN RAISE EXCEPTION 'Signed role-management audit receipt missing'; END IF;

  -- A second independent self-read represents refresh/re-login/another device.
  PERFORM set_config('request.jwt.claim.sub',v_target::text,true);
  PERFORM set_config('app.workspace_id',v_workspace::text,true);
  v_access:=public.apsyntra_auxiliary_access_my_v1()->'access';
  v_access_again:=public.apsyntra_auxiliary_access_my_v1()->'access';
  IF v_access->>'fm1-ticketing'<>'false'
     OR v_access->>'paseo-de-lomboy'<>'true'
     OR v_access->>'chatroom'<>'true'
     OR v_access->>'daily-department-activity'<>'true'
     OR v_access->>'intracom'<>'true'
     OR v_access->>'inventory'<>'true'
     OR v_access_again IS DISTINCT FROM v_access THEN
    RAISE EXCEPTION 'Self access projection failed refresh/re-login persistence';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
  PERFORM set_config('app.workspace_id',v_workspace::text,true);

  -- A stale revision must not overwrite the persisted revoke.
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(
      v_workspace,v_target,'fm1-ticketing',true,NULL
    );
    RAISE EXCEPTION 'Expected stale revision conflict';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;

  -- Regrant uses the exact revision returned by the authoritative write.
  v_change:=public.apsyntra_auxiliary_access_set_v1(
    v_workspace,v_target,'fm1-ticketing',true,v_updated
  );
  v_updated:=(v_change->>'updatedAt')::timestamptz;
  v_snapshot:=public.apsyntra_auxiliary_access_snapshot_v1(v_workspace);
  SELECT value INTO v_item
  FROM jsonb_array_elements(v_snapshot->'assignments') AS x(value)
  WHERE value->>'userId'=v_target::text AND value->>'moduleId'='fm1-ticketing';
  IF v_item->>'enabled'<>'true' OR v_item->>'source'<>'explicit'
     OR (v_item->>'updatedAt')::timestamptz IS DISTINCT FROM v_updated THEN
    RAISE EXCEPTION 'Regrant was not persisted';
  END IF;

  -- Simulate the individual writes used by the bulk planner, with selective revocation.
  FOR v_loop IN
    SELECT * FROM (VALUES
      (v_target,'chatroom'),
      (v_target,'inventory'),
      (v_ordinary,'intracom'),
      (v_ordinary,'daily-department-activity'),
      (v_ordinary,'paseo-de-lomboy')
    ) AS selected(user_id,module_id)
  LOOP
    v_change:=public.apsyntra_auxiliary_access_set_v1(
      v_workspace,v_loop.user_id,v_loop.module_id,false,NULL
    );
    IF v_change->>'changed'<>'true' OR v_change->>'enabled'<>'false' THEN
      RAISE EXCEPTION 'Bulk-style selective revoke failed for % / %',v_loop.user_id,v_loop.module_id;
    END IF;
  END LOOP;

  SELECT updated_at INTO v_updated
  FROM public.apsyntra_workspace_module_roles
  WHERE workspace_id=v_workspace AND user_id=v_ordinary AND module_id='intracom';
  v_change:=public.apsyntra_auxiliary_access_set_v1(
    v_workspace,v_ordinary,'intracom',true,v_updated
  );

  v_snapshot:=public.apsyntra_auxiliary_access_snapshot_v1(v_workspace);
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_snapshot->'assignments') AS x(value)
    WHERE value->>'userId'=v_target::text
      AND value->>'moduleId' IN ('chatroom','inventory')
      AND value->>'enabled'<>'false'
  ) THEN RAISE EXCEPTION 'Selective target revocations were not preserved'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_snapshot->'assignments') AS x(value)
    WHERE value->>'userId'=v_ordinary::text
      AND value->>'moduleId' IN ('intracom','daily-department-activity','paseo-de-lomboy')
      AND value->>'enabled'<>CASE WHEN value->>'moduleId'='intracom' THEN 'true' ELSE 'false' END
  ) THEN RAISE EXCEPTION 'Selective bulk regrant/revocation readback mismatch'; END IF;

  -- The access-only invariant rejects privileged roles through both service and table paths.
  BEGIN
    PERFORM public.apsyntra_role_manage_user_access(
      v_workspace,v_target,'module','chatroom','Manager',true,NULL
    );
    RAISE EXCEPTION 'Expected access-only role validation failure';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    INSERT INTO public.apsyntra_workspace_module_roles(
      workspace_id,user_id,module_id,role,enabled,assigned_by
    ) VALUES(v_workspace,v_target,'chatroom','Admin',true,v_actor);
    RAISE EXCEPTION 'Expected access-only table constraint failure';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Existing protection and workspace scope remain effective.
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(v_workspace,v_actor,'chatroom',false,NULL);
    RAISE EXCEPTION 'Expected self-assignment denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(v_workspace,v_protected,'chatroom',false,NULL);
    RAISE EXCEPTION 'Expected protected bootstrap identity denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(v_workspace,v_foreign,'chatroom',false,NULL);
    RAISE EXCEPTION 'Expected inactive workspace member denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(v_other_workspace,v_target,'chatroom',false,NULL);
    RAISE EXCEPTION 'Expected wrong workspace denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;

  -- A non-admin member cannot call the signed management service.
  PERFORM set_config('request.jwt.claim.sub',v_ordinary::text,true);
  PERFORM set_config('app.workspace_id',v_workspace::text,true);
  BEGIN
    PERFORM public.apsyntra_auxiliary_access_set_v1(v_workspace,v_target,'chatroom',false,NULL);
    RAISE EXCEPTION 'Expected non-admin denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;

  -- Access-only writes do not modify workspace membership, global roles or existing scoped roles.
  PERFORM set_config('request.jwt.claim.sub',v_actor::text,true);
  PERFORM set_config('app.workspace_id',v_workspace::text,true);
  SELECT count(*) INTO v_members_after FROM public.workspace_members;
  SELECT count(*) INTO v_global_after FROM public.module_role_assignments;
  IF v_members_after<>v_members_before THEN RAISE EXCEPTION 'Workspace membership changed'; END IF;
  IF v_global_after<>v_global_before THEN RAISE EXCEPTION 'Global module-role assignments changed'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.module_role_assignments
    WHERE module_id IN ('fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory')
  ) THEN RAISE EXCEPTION 'Auxiliary access leaked into global role assignments'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.apsyntra_workspace_module_roles
    WHERE module_id IN ('fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory') AND role<>'access-only'
  ) THEN RAISE EXCEPTION 'An auxiliary application received an elevated role'; END IF;
  IF (SELECT updated_at FROM public.apsyntra_workspace_module_roles
      WHERE workspace_id=v_workspace AND user_id=v_target AND module_id='time-tracker')
      IS DISTINCT FROM v_time_tracker_revision THEN
    RAISE EXCEPTION 'Existing application-specific role was modified';
  END IF;

  -- Protected bootstrap identities retain inherited access on all six applications.
  PERFORM set_config('request.jwt.claim.sub',v_protected::text,true);
  v_access:=public.apsyntra_auxiliary_access_my_v1()->'access';
  IF v_access IS NULL OR EXISTS (
    SELECT 1 FROM jsonb_each_text(v_access) AS x(key,value) WHERE value<>'true'
  ) THEN RAISE EXCEPTION 'Protected bootstrap application access was narrowed'; END IF;
END;
$test$;
ROLLBACK;
