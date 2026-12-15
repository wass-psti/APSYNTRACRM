-- CP-FRT-COMPANY-MANAGEMENT-01A disposable acceptance.
-- Every update is rolled back; no production financial or company data is used.
BEGIN;

DO $test$
DECLARE
  v_workspace uuid := '00000000-0000-4000-8000-000000000001';
  v_actor uuid := '00000000-0000-4000-8000-000000000002';
  v_code text;
  v_short_name text;
  v_readback text;
  v_legal_name text;
  v_result jsonb;
  v_bootstrap jsonb;
  v_count integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.workspaces WHERE id = v_workspace) THEN
    RAISE EXCEPTION 'Disposable workspace fixture is missing';
  END IF;

  INSERT INTO public.frt_memberships(workspace_id, user_id, role, enabled, status)
  VALUES (v_workspace, v_actor, 'REQUESTOR', true, 'active')
  ON CONFLICT (workspace_id, user_id) DO UPDATE
    SET role = EXCLUDED.role, enabled = true, status = 'active';

  PERFORM set_config('request.jwt.claim.sub', v_actor::text, true);

  SELECT count(*) INTO v_count
    FROM public.frt_companies
   WHERE workspace_id = v_workspace;
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Expected WAO, WASS and PSTI company fixtures; found %', v_count;
  END IF;

  IF (
    SELECT attnotnull
      FROM pg_attribute
     WHERE attrelid = 'public.frt_companies'::regclass
       AND attname = 'short_name'
       AND attnum > 0
       AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Short name must remain nullable for existing workspace company provisioning';
  END IF;

  FOR v_code IN
    SELECT code
      FROM public.frt_companies
     WHERE workspace_id = v_workspace
     ORDER BY display_order
  LOOP
    SELECT short_name INTO STRICT v_readback
      FROM public.frt_companies
     WHERE workspace_id = v_workspace AND code = v_code;
    IF v_readback <> v_code THEN
      RAISE EXCEPTION 'Existing company % was not backfilled to its code', v_code;
    END IF;

    v_short_name := v_code || ' Management';
    v_result := public.frt_update_company_profile_v2(
      v_workspace,
      v_code,
      'CP-FRT ' || v_code || ' Legal Name',
      'Disposable address for ' || v_code,
      '+63 900 000 0000',
      'company@example.test',
      NULL,
      '000-000-000-000',
      v_short_name
    );

    IF v_result->>'saved' <> 'true'
       OR v_result->'company'->>'shortName' <> v_short_name THEN
      RAISE EXCEPTION 'Short-name RPC response mismatch for %: %', v_code, v_result;
    END IF;

    SELECT short_name INTO STRICT v_readback
      FROM public.frt_companies
     WHERE workspace_id = v_workspace AND code = v_code;
    IF v_readback <> v_short_name THEN
      RAISE EXCEPTION 'Short-name persistence mismatch for %', v_code;
    END IF;

    -- The signed bootstrap is the actual frontend read path for company profiles.
    v_bootstrap := public.frt_bootstrap(v_workspace);
    IF NOT EXISTS (
      SELECT 1
        FROM jsonb_array_elements(v_bootstrap->'companies') AS company_row
       WHERE company_row->>'code' = v_code
         AND company_row->>'short_name' = v_short_name
    ) THEN
      RAISE EXCEPTION 'Signed bootstrap did not return the persisted short name for %', v_code;
    END IF;
  END LOOP;

  -- Existing clients using the original eight-argument RPC remain functional.
  v_result := public.frt_update_company_profile(
    v_workspace,
    'WASS',
    'Legacy WASS Legal Name',
    'Legacy address',
    '+63 900 000 0001',
    'legacy@example.test',
    NULL,
    '111-111-111-111'
  );
  IF v_result->>'saved' <> 'true' THEN
    RAISE EXCEPTION 'Legacy eight-argument profile RPC failed: %', v_result;
  END IF;

  SELECT short_name INTO STRICT v_readback
    FROM public.frt_companies
   WHERE workspace_id = v_workspace AND code = 'WASS';
  IF v_readback <> 'WASS Management' THEN
    RAISE EXCEPTION 'Legacy RPC unexpectedly changed the short company name';
  END IF;

  -- Empty short names are rejected without introducing another role tier.
  BEGIN
    PERFORM public.frt_update_company_profile_v2(
      v_workspace,
      'WASS',
      'Valid Legal Name',
      NULL,
      NULL,
      NULL,
      NULL,
      NULL,
      '   '
    );
    RAISE EXCEPTION 'Expected empty short company name to be rejected';
  EXCEPTION WHEN SQLSTATE '22023' THEN
    NULL;
  END;

  SELECT name INTO STRICT v_legal_name
    FROM public.frt_companies
   WHERE workspace_id = v_workspace AND code = 'WASS';
  IF v_legal_name <> 'Legacy WASS Legal Name' THEN
    RAISE EXCEPTION 'Rejected short-name update did not roll back the delegated profile update';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.frt_update_company_profile_v2(uuid,text,text,text,text,text,text,text,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Authenticated role lost the established company-profile RPC access';
  END IF;

  IF has_function_privilege(
    'anon',
    'public.frt_update_company_profile_v2(uuid,text,text,text,text,text,text,text,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Anonymous role unexpectedly received company-profile RPC access';
  END IF;

  RAISE NOTICE 'CP-FRT-COMPANY-MANAGEMENT-01A PASS: 3 company profiles, short-name persistence, legacy RPC compatibility, validation and existing execution scope';
END
$test$;

ROLLBACK;
