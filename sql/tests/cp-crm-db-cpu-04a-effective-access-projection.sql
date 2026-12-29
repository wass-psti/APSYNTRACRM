\set ON_ERROR_STOP on
SET client_min_messages TO warning;

ALTER SYSTEM SET track_functions = 'all';
SELECT pg_reload_conf();

CREATE TABLE public.m4_role_fixture (
  module_id text PRIMARY KEY,
  actor_id uuid NOT NULL,
  module_role text,
  has_access boolean NOT NULL
);

INSERT INTO public.m4_role_fixture(module_id,actor_id,module_role,has_access) VALUES
  ('time-tracker','00000000-0000-4000-8000-000000000001','HR',true),
  ('fund-released-tracker','00000000-0000-4000-8000-000000000001','Finance',true),
  ('fueltrack-plus','00000000-0000-4000-8000-000000000001','Employee',false),
  ('tradelink','00000000-0000-4000-8000-000000000001',NULL,true);

CREATE TABLE public.m4_resolved_roles (
  id text PRIMARY KEY,
  role text
);

INSERT INTO public.m4_resolved_roles(id,role) VALUES
  ('boards','Admin'),
  ('chatroom','Employee'),
  ('fund-released-tracker','Finance'),
  ('fueltrack-plus','Employee'),
  ('intracom','Supervisor'),
  ('material-sourcing','Requestor'),
  ('order-intake',NULL),
  ('project-leads','Supervisor'),
  ('time-tracker','Employee'),
  ('tool-traceability','Employee'),
  ('tradelink','Vendor'),
  ('work-tracer','Viewer');

CREATE OR REPLACE FUNCTION public.module_role_for(p_module_id text,p_user_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_role text;
BEGIN
  SELECT f.module_role INTO v_role
  FROM public.m4_role_fixture f
  WHERE f.module_id=p_module_id AND f.actor_id=p_user_id;
  RETURN v_role;
END;
$function$;

CREATE OR REPLACE FUNCTION public.has_module_access(p_module_id text,p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_role text;
  v_allowed boolean;
BEGIN
  -- Match production's nested role resolution while retaining the fixture's
  -- independent access decision (including an allowed module with no role).
  v_role:=public.module_role_for(p_module_id,p_user_id);
  SELECT f.has_access INTO v_allowed
  FROM public.m4_role_fixture f
  WHERE f.module_id=p_module_id AND f.actor_id=p_user_id;
  RETURN v_allowed;
END;
$function$;

CREATE OR REPLACE FUNCTION public.m4_access_projection_baseline()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_actor constant uuid := '00000000-0000-4000-8000-000000000001';
  v_result jsonb;
BEGIN
  WITH resolved_roles AS MATERIALIZED (
    SELECT id,role FROM public.m4_resolved_roles
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'moduleId', id,
        'role', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN CASE WHEN public.has_module_access(id,v_actor) IS TRUE THEN public.module_role_for(id,v_actor) ELSE NULL END ELSE role END,
        'allowed', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN public.has_module_access(id,v_actor) IS TRUE AND public.module_role_for(id,v_actor) IS NOT NULL ELSE role IS NOT NULL END
      ) ORDER BY id
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM resolved_roles;
  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.m4_access_projection_candidate()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_actor constant uuid := '00000000-0000-4000-8000-000000000001';
  v_result jsonb;
BEGIN
  WITH resolved_roles AS MATERIALIZED (
    SELECT id,role FROM public.m4_resolved_roles
  ), access_projection AS MATERIALIZED (
    SELECT
      resolved.id,
      resolved.role,
      CASE
        WHEN resolved.id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink')
          THEN public.has_module_access(resolved.id,v_actor) IS TRUE
        ELSE NULL
      END AS has_access,
      CASE
        WHEN resolved.id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink')
          THEN public.module_role_for(resolved.id,v_actor)
        ELSE NULL
      END AS module_role
    FROM resolved_roles resolved
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'moduleId', id,
        'role', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN CASE WHEN has_access IS TRUE THEN module_role ELSE NULL END ELSE role END,
        'allowed', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN has_access IS TRUE AND module_role IS NOT NULL ELSE role IS NOT NULL END
      ) ORDER BY id
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM access_projection;
  RETURN v_result;
END;
$function$;

DO $parity$
DECLARE
  v_baseline jsonb;
  v_candidate jsonb;
  v_baseline_has bigint;
  v_baseline_role bigint;
  v_candidate_has bigint;
  v_candidate_role bigint;
BEGIN
  v_baseline:=public.m4_access_projection_baseline();
  v_candidate:=public.m4_access_projection_candidate();
  IF v_baseline IS DISTINCT FROM v_candidate THEN
    RAISE EXCEPTION 'M4 output parity failed: baseline %, candidate %',v_baseline,v_candidate;
  END IF;

  PERFORM pg_catalog.pg_stat_reset();
  PERFORM public.m4_access_projection_baseline();
  PERFORM pg_catalog.pg_stat_force_next_flush();
  SELECT calls INTO v_baseline_has FROM pg_catalog.pg_stat_user_functions
    WHERE funcid='public.has_module_access(text,uuid)'::regprocedure;
  SELECT calls INTO v_baseline_role FROM pg_catalog.pg_stat_user_functions
    WHERE funcid='public.module_role_for(text,uuid)'::regprocedure;

  PERFORM pg_catalog.pg_stat_reset();
  PERFORM public.m4_access_projection_candidate();
  PERFORM pg_catalog.pg_stat_force_next_flush();
  SELECT calls INTO v_candidate_has FROM pg_catalog.pg_stat_user_functions
    WHERE funcid='public.has_module_access(text,uuid)'::regprocedure;
  SELECT calls INTO v_candidate_role FROM pg_catalog.pg_stat_user_functions
    WHERE funcid='public.module_role_for(text,uuid)'::regprocedure;

  IF v_baseline_has<>8 OR v_baseline_role<>16
     OR v_candidate_has<>4 OR v_candidate_role<>8 THEN
    RAISE EXCEPTION 'M4 call-count mismatch: baseline has_module_access %, module_role_for %; candidate has_module_access %, module_role_for %',
      v_baseline_has,v_baseline_role,v_candidate_has,v_candidate_role;
  END IF;

  RAISE NOTICE 'M4 exact JSON parity passed; helper calls reduced: has_module_access 8 -> 4, module_role_for 16 -> 8.';
END;
$parity$;

CREATE TEMP TABLE m4_benchmark_results (
  pair integer NOT NULL,
  variant text NOT NULL,
  elapsed_ms numeric NOT NULL
);

DO $benchmark$
DECLARE
  pair_no integer;
  iteration integer;
  started_at timestamptz;
  result_value jsonb;
  baseline_median numeric;
  candidate_median numeric;
BEGIN
  FOR pair_no IN 1..15 LOOP
    IF pair_no % 2 = 1 THEN
      started_at:=clock_timestamp();
      FOR iteration IN 1..1000 LOOP
        result_value:=public.m4_access_projection_baseline();
      END LOOP;
      INSERT INTO m4_benchmark_results VALUES
        (pair_no,'baseline',extract(epoch FROM clock_timestamp()-started_at)*1000);

      started_at:=clock_timestamp();
      FOR iteration IN 1..1000 LOOP
        result_value:=public.m4_access_projection_candidate();
      END LOOP;
      INSERT INTO m4_benchmark_results VALUES
        (pair_no,'candidate',extract(epoch FROM clock_timestamp()-started_at)*1000);
    ELSE
      started_at:=clock_timestamp();
      FOR iteration IN 1..1000 LOOP
        result_value:=public.m4_access_projection_candidate();
      END LOOP;
      INSERT INTO m4_benchmark_results VALUES
        (pair_no,'candidate',extract(epoch FROM clock_timestamp()-started_at)*1000);

      started_at:=clock_timestamp();
      FOR iteration IN 1..1000 LOOP
        result_value:=public.m4_access_projection_baseline();
      END LOOP;
      INSERT INTO m4_benchmark_results VALUES
        (pair_no,'baseline',extract(epoch FROM clock_timestamp()-started_at)*1000);
    END IF;
  END LOOP;

  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY elapsed_ms)
    INTO baseline_median FROM m4_benchmark_results WHERE variant='baseline';
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY elapsed_ms)
    INTO candidate_median FROM m4_benchmark_results WHERE variant='candidate';

  RAISE NOTICE 'M4 median benchmark: baseline % ms; candidate % ms; improvement %%%',
    round(baseline_median,2),round(candidate_median,2),
    round((1-candidate_median/nullif(baseline_median,0))*100,2);

  IF candidate_median>=baseline_median*0.95 THEN
    RAISE EXCEPTION 'M4 benchmark failed the required 5%% median improvement';
  END IF;
END;
$benchmark$;

SELECT 'CP_CRM_DB_CPU_04A_EFFECTIVE_ACCESS_PASS' AS acceptance_result;
