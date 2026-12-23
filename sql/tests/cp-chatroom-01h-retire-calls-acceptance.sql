-- Disposable PostgreSQL only: the historical calling suite leaves a synthetic invitation.
UPDATE private.chatroom_calls SET status='cancelled',ended_at=clock_timestamp(),end_reason='disposable_fixture_cleanup' WHERE ended_at IS NULL;
CREATE TEMP TABLE retirement_before AS
SELECT
  (SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM private.chatroom_calls c) AS history,
  (SELECT jsonb_agg(jsonb_build_array(p.proname,pg_get_functiondef(p.oid),p.proacl::text) ORDER BY p.proname,pg_get_function_identity_arguments(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'chatroom_%' AND p.proname NOT LIKE 'chatroom_call_%') AS messaging,
  (SELECT jsonb_agg(to_jsonb(p) ORDER BY policyname) FROM pg_policies p WHERE schemaname='realtime' AND tablename='messages') AS policies;
\ir ../../supabase/migrations/20261209140100_cp_chatroom_01h_retire_calls.sql
SELECT public.chatroom_test_assert((SELECT history FROM retirement_before) IS NOT DISTINCT FROM (SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM private.chatroom_calls c),'call history unchanged');
SELECT public.chatroom_test_assert((SELECT messaging FROM retirement_before) IS NOT DISTINCT FROM (SELECT jsonb_agg(jsonb_build_array(p.proname,pg_get_functiondef(p.oid),p.proacl::text) ORDER BY p.proname,pg_get_function_identity_arguments(p.oid)) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'chatroom_%' AND p.proname NOT LIKE 'chatroom_call_%'),'messaging RPCs unchanged');
SELECT public.chatroom_test_assert((SELECT policies FROM retirement_before) IS NOT DISTINCT FROM (SELECT jsonb_agg(to_jsonb(p) ORDER BY policyname) FROM pg_policies p WHERE schemaname='realtime' AND tablename='messages'),'Realtime policies unchanged');
SELECT public.chatroom_test_assert(NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'chatroom_call_%' AND (has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('anon',p.oid,'EXECUTE'))),'all seven calling endpoints retired');
SET ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_call_start_v1(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid());
    RAISE EXCEPTION 'Stale client calling still executable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'CP_CHATROOM_01H_RETIREMENT_PASS' AS result;
