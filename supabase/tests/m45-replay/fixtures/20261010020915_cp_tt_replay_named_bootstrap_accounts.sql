-- CP-TT-CRM-02A.8 disposable replay fixture.
-- Creates only two non-login synthetic auth identities in the isolated Supabase stack.
-- This supplies the pre-existing-account dependency expected by the following
-- production migration without importing production account IDs or records.
BEGIN;

DO $fixture$
DECLARE
  v_workspace uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_existing integer;
BEGIN
  SELECT count(*) INTO v_existing
  FROM auth.users
  WHERE lower(email) IN (
    'lmsenagan@watchdogautomation.com.ph',
    'asenagan@watchdogautomation.com.ph'
  );

  IF v_existing <> 0 THEN
    RAISE EXCEPTION 'Replay fixture expects a clean auth.users table; found % matching accounts', v_existing;
  END IF;

  INSERT INTO auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    is_super_admin,
    is_sso_user,
    is_anonymous
  )
  VALUES
    (
      '10000000-0000-4000-8000-000000000001'::uuid,
      NULL,
      'authenticated',
      'authenticated',
      'lmsenagan@watchdogautomation.com.ph',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"display_name":"Replay Fixture Administrator One"}'::jsonb,
      now(),
      now(),
      false,
      false,
      false
    ),
    (
      '10000000-0000-4000-8000-000000000002'::uuid,
      NULL,
      'authenticated',
      'authenticated',
      'asenagan@watchdogautomation.com.ph',
      '',
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"display_name":"Replay Fixture Administrator Two"}'::jsonb,
      now(),
      now(),
      false,
      false,
      false
    );

  -- Mirror the two existing production bootstrap identities in this disposable
  -- database. These synthetic users cannot authenticate because their password
  -- hashes are empty; no production identity or credential is copied.
  UPDATE public.profiles
  SET platform_role = 'admin_general_manager',
      status = 'active'
  WHERE id IN (
    '10000000-0000-4000-8000-000000000001'::uuid,
    '10000000-0000-4000-8000-000000000002'::uuid
  );

  PERFORM public.sync_module_roles(
    '10000000-0000-4000-8000-000000000001'::uuid,
    'admin_general_manager',
    NULL
  );
  PERFORM public.sync_module_roles(
    '10000000-0000-4000-8000-000000000002'::uuid,
    'admin_general_manager',
    NULL
  );

  SELECT count(*) INTO v_existing
  FROM auth.users u
  JOIN public.profiles p ON p.id = u.id
  JOIN public.workspace_members w
    ON w.workspace_id = v_workspace
   AND w.user_id = u.id
  WHERE lower(u.email) IN (
      'lmsenagan@watchdogautomation.com.ph',
      'asenagan@watchdogautomation.com.ph'
    )
    AND u.email_confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
    AND p.platform_role = 'admin_general_manager'
    AND p.status = 'active'
    AND w.active;

  IF v_existing <> 2 THEN
    RAISE EXCEPTION 'Replay fixture failed to establish two active verified workspace identities; found %', v_existing;
  END IF;
END;
$fixture$;

COMMIT;
