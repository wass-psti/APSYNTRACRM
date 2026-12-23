-- Disposable PostgreSQL only, after the existing owner workflow tests.
-- Supply a distinct bootstrap identity, not the existing regular FuelTrack Admin.
\set ON_ERROR_STOP on
ALTER TABLE public.profiles ADD COLUMN platform_role text DEFAULT 'admin_general_manager',
 ADD COLUMN status text DEFAULT 'active';
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL);
CREATE TABLE public.apsyntra_role_bootstrap_identities(
 user_id uuid PRIMARY KEY REFERENCES auth.users(id),canonical_email text NOT NULL);
REVOKE ALL ON public.apsyntra_role_bootstrap_identities FROM PUBLIC,anon,authenticated;
INSERT INTO auth.users VALUES
 ('ffffffff-ffff-4fff-8fff-ffffffffffff','bootstrap@example.test'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','admin@example.test');
INSERT INTO public.profiles(id,display_name,email)
 VALUES('ffffffff-ffff-4fff-8fff-ffffffffffff','Bootstrap Tester','bootstrap@example.test');
INSERT INTO public.apsyntra_role_bootstrap_identities VALUES
 ('ffffffff-ffff-4fff-8fff-ffffffffffff','bootstrap@example.test');
-- Match the production bootstrap predicate, but with disposable identities.
CREATE OR REPLACE FUNCTION public.apsyntra_role_is_bootstrap()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
  JOIN auth.users u ON u.id=b.user_id JOIN public.profiles p ON p.id=b.user_id
  WHERE b.user_id=auth.uid() AND lower(u.email)=b.canonical_email
   AND lower(p.email)=b.canonical_email AND p.status='active'
   AND p.platform_role='admin_general_manager'
 );
$$;
REVOKE ALL ON FUNCTION public.apsyntra_role_is_bootstrap() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_role_is_bootstrap() TO authenticated;
-- Introduce the additional test actor without changing production grants.
CREATE OR REPLACE FUNCTION public.current_workspace_id(p_user_id uuid)
RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN p_user_id IN ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,
 'ffffffff-ffff-4fff-8fff-ffffffffffff'::uuid)
 THEN '11111111-1111-4111-8111-111111111111'::uuid
 WHEN p_user_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid
 THEN '22222222-2222-4222-8222-222222222222'::uuid ELSE NULL END;
$$;
CREATE OR REPLACE FUNCTION public.has_module_access(p_module_id text,p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_module_id='fueltrack-plus' AND p_user_id IN
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,
 'ffffffff-ffff-4fff-8fff-ffffffffffff'::uuid);
$$;
CREATE OR REPLACE FUNCTION public.module_role_for(p_module_id text,p_user_id uuid)
RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN p_module_id='fueltrack-plus' AND p_user_id IN
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'ffffffff-ffff-4fff-8fff-ffffffffffff'::uuid) THEN 'Admin'
 WHEN p_module_id='fueltrack-plus' AND p_user_id IN
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid,
 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid) THEN 'User' ELSE NULL END;
$$;

-- Record the existing historical completions before the new gate is applied.
SELECT set_config('ft3.required_existing_completed',
 (SELECT count(*) FROM public.fueltrack_v3_requests WHERE state='completed')::text,false);
