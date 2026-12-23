-- CP-TT-CRM-02A.8 disposable FRT QA cleanup fixture.
-- Recreates only the historical acceptance workspace and its four synthetic
-- FRT QA users/memberships plus three test company rows. The immediately
-- following production migration validates and removes exactly these rows.
-- No request, liquidation, attachment, voucher, or audit data is created.
BEGIN;

DO $fixture$
DECLARE
  v_workspace uuid := '20000000-0000-4000-8000-000000000001'::uuid;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.workspaces
    WHERE name = 'FRT-ACCEPTANCE-QA-v0.5.0'
  ) THEN
    RAISE EXCEPTION 'FRT replay fixture requires an unused QA workspace name';
  END IF;

  INSERT INTO public.workspaces(id, name)
  VALUES (v_workspace, 'FRT-ACCEPTANCE-QA-v0.5.0');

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
    ('20000000-0000-4000-8000-000000000011'::uuid, NULL, 'authenticated', 'authenticated',
     'frt.qa.user1@example.invalid', '', now(),
     '{"provider":"email","providers":["email"]}'::jsonb,
     '{"display_name":"FRT QA Fixture User One"}'::jsonb, now(), now(), false, false, false),
    ('20000000-0000-4000-8000-000000000012'::uuid, NULL, 'authenticated', 'authenticated',
     'frt.qa.user2@example.invalid', '', now(),
     '{"provider":"email","providers":["email"]}'::jsonb,
     '{"display_name":"FRT QA Fixture User Two"}'::jsonb, now(), now(), false, false, false),
    ('20000000-0000-4000-8000-000000000013'::uuid, NULL, 'authenticated', 'authenticated',
     'frt.qa.user3@example.invalid', '', now(),
     '{"provider":"email","providers":["email"]}'::jsonb,
     '{"display_name":"FRT QA Fixture User Three"}'::jsonb, now(), now(), false, false, false),
    ('20000000-0000-4000-8000-000000000014'::uuid, NULL, 'authenticated', 'authenticated',
     'frt.qa.user4@example.invalid', '', now(),
     '{"provider":"email","providers":["email"]}'::jsonb,
     '{"display_name":"FRT QA Fixture User Four"}'::jsonb, now(), now(), false, false, false);

  INSERT INTO public.workspace_members(workspace_id, user_id, active)
  VALUES
    (v_workspace, '20000000-0000-4000-8000-000000000011'::uuid, true),
    (v_workspace, '20000000-0000-4000-8000-000000000012'::uuid, true),
    (v_workspace, '20000000-0000-4000-8000-000000000013'::uuid, true),
    (v_workspace, '20000000-0000-4000-8000-000000000014'::uuid, true);

  INSERT INTO public.frt_memberships(workspace_id, user_id, role, enabled, status, display_name, email)
  VALUES
    (v_workspace, '20000000-0000-4000-8000-000000000011'::uuid, 'REQUESTOR', true, 'active',
     'FRT QA Fixture User One', 'frt.qa.user1@example.invalid'),
    (v_workspace, '20000000-0000-4000-8000-000000000012'::uuid, 'REQUESTOR', true, 'active',
     'FRT QA Fixture User Two', 'frt.qa.user2@example.invalid'),
    (v_workspace, '20000000-0000-4000-8000-000000000013'::uuid, 'REQUESTOR', true, 'active',
     'FRT QA Fixture User Three', 'frt.qa.user3@example.invalid'),
    (v_workspace, '20000000-0000-4000-8000-000000000014'::uuid, 'REQUESTOR', true, 'active',
     'FRT QA Fixture User Four', 'frt.qa.user4@example.invalid');

  INSERT INTO public.frt_companies(workspace_id, code, name, display_order)
  VALUES
    (v_workspace, 'WAO', 'Replay Fixture WAO', 1),
    (v_workspace, 'WASS', 'Replay Fixture WASS', 2),
    (v_workspace, 'PSTI', 'Replay Fixture PSTI', 3);

  IF (SELECT count(*) FROM public.workspace_members WHERE workspace_id = v_workspace) <> 4
     OR (SELECT count(*) FROM public.frt_memberships WHERE workspace_id = v_workspace) <> 4
     OR (SELECT count(*) FROM public.frt_companies WHERE workspace_id = v_workspace) <> 3
     OR EXISTS (SELECT 1 FROM public.frt_requests WHERE workspace_id = v_workspace)
     OR EXISTS (SELECT 1 FROM public.frt_request_items WHERE workspace_id = v_workspace)
     OR EXISTS (SELECT 1 FROM public.frt_liquidations WHERE workspace_id = v_workspace)
     OR EXISTS (SELECT 1 FROM public.frt_liquidation_items WHERE workspace_id = v_workspace)
     OR EXISTS (SELECT 1 FROM public.frt_comments WHERE workspace_id = v_workspace)
     OR EXISTS (SELECT 1 FROM public.frt_attachments WHERE workspace_id = v_workspace)
     OR EXISTS (SELECT 1 FROM public.frt_voucher_counters WHERE workspace_id = v_workspace)
     OR EXISTS (SELECT 1 FROM public.frt_audit_logs WHERE workspace_id = v_workspace)
  THEN
    RAISE EXCEPTION 'FRT disposable QA fixture failed its exact 4-user/4-membership/3-company precondition';
  END IF;
END;
$fixture$;

COMMIT;
