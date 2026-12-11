-- Disposable-only Work Management fixture for CP-CRM-APP-ACCESS-03B.
-- The production migration is applied after this file; no production data is touched.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY
);
INSERT INTO public.workspaces(id) VALUES
 ('00000000-0000-4000-8000-000000000001'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
ON CONFLICT DO NOTHING;
INSERT INTO auth.users(id)
SELECT id FROM public.profiles
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.apsyntra_workspace_module_roles (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module_id text NOT NULL,
  role text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  assigned_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT apsyntra_workspace_module_roles_pkey PRIMARY KEY(workspace_id,user_id,module_id),
  CONSTRAINT apsyntra_workspace_module_roles_module_id_check
    CHECK (module_id IN (
      'time-tracker','fueltrack-plus','tradelink','order-intake','employee-eval','aps-aims'
    ))
);
ALTER TABLE public.apsyntra_workspace_module_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apsyntra_workspace_module_roles FROM PUBLIC,anon,authenticated;

INSERT INTO public.workspace_members(workspace_id,user_id,active)
VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',true),
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',true),
 ('00000000-0000-4000-8000-000000000001','33333333-3333-4333-8333-333333333333',true),
 ('00000000-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444',true)
ON CONFLICT DO NOTHING;
