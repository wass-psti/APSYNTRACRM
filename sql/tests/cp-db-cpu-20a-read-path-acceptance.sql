\set ON_ERROR_STOP on
SET track_functions = 'all';
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
SELECT pg_stat_reset_single_function_counters('public.current_workspace_id(uuid)'::regprocedure);

CREATE TEMP TABLE active_reference AS
SELECT public.wm_auth_access_context_reference() AS payload;
SELECT pg_stat_force_next_flush();
SELECT pg_stat_clear_snapshot();
CREATE TEMP TABLE active_reference_calls AS
SELECT calls FROM pg_stat_user_functions
WHERE funcid = 'public.current_workspace_id(uuid)'::regprocedure;

SELECT pg_stat_reset_single_function_counters('public.current_workspace_id(uuid)'::regprocedure);
\ir ../../supabase/migrations/20261209063527_cp_db_cpu_20a_workspace_context_single_resolution.sql

CREATE TEMP TABLE active_optimized AS
SELECT public.wm_auth_access_context() AS payload;
SELECT pg_stat_force_next_flush();
SELECT pg_stat_clear_snapshot();
CREATE TEMP TABLE active_optimized_calls AS
SELECT calls FROM pg_stat_user_functions
WHERE funcid = 'public.current_workspace_id(uuid)'::regprocedure;

DO $active_acceptance$
DECLARE
  v_reference_calls bigint;
  v_optimized_calls bigint;
  v_reference jsonb;
  v_optimized jsonb;
BEGIN
  SELECT calls INTO v_reference_calls FROM active_reference_calls;
  SELECT calls INTO v_optimized_calls FROM active_optimized_calls;
  SELECT payload INTO v_reference FROM active_reference;
  SELECT payload INTO v_optimized FROM active_optimized;
  IF v_reference_calls <> 12 THEN
    RAISE EXCEPTION 'Expected twelve baseline workspace resolver calls in the disposable fixture, observed %', v_reference_calls;
  END IF;
  IF v_optimized_calls <> 1 THEN
    RAISE EXCEPTION 'Expected one optimized workspace resolver call, observed %', v_optimized_calls;
  END IF;
  IF v_reference IS DISTINCT FROM v_optimized THEN
    RAISE EXCEPTION 'Active-user auth-context JSON changed after optimization';
  END IF;
  IF v_optimized->>'workspace_id' IS DISTINCT FROM 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' THEN
    RAISE EXCEPTION 'Active workspace was not preserved';
  END IF;
END;
$active_acceptance$;

SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
CREATE TEMP TABLE inactive_reference AS
SELECT public.wm_auth_access_context_reference() AS payload;
CREATE TEMP TABLE inactive_optimized AS
SELECT public.wm_auth_access_context() AS payload;

DO $inactive_acceptance$
DECLARE v_reference jsonb; v_optimized jsonb;
BEGIN
  SELECT payload INTO v_reference FROM inactive_reference;
  SELECT payload INTO v_optimized FROM inactive_optimized;
  IF v_reference IS DISTINCT FROM v_optimized THEN
    RAISE EXCEPTION 'Inactive-user auth-context JSON changed after optimization';
  END IF;
  IF v_optimized->>'workspace_id' IS NOT NULL THEN
    RAISE EXCEPTION 'Inactive profile must not retain a workspace in the auth-context response';
  END IF;
END;
$inactive_acceptance$;

SELECT 'CP-DB-CPU-20A PostgreSQL 17 acceptance passed' AS result;
