\set ON_ERROR_STOP on
-- Disposable only; after existing lifecycle fixture and rollback.
\i supabase/migrations/20261129124430_cp_tt_crm_01a2_atomic_custody.sql
CREATE ROLE tt_gateway LOGIN NOINHERIT PASSWORD 'disposable_gateway';
GRANT anon,authenticated TO tt_gateway;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('test.actor',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION public.tool_traceability_create_request_with_team_v2(uuid,jsonb) TO authenticated;
INSERT INTO public.tool_traceability_tools(id,workspace_id,name,creator_user_id)
SELECT id,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,'11111111-1111-4111-8111-111111111111'
FROM unnest(array['fixture-gateway-baseline','fixture-gateway-race','fixture-gateway-quantity']) id;
