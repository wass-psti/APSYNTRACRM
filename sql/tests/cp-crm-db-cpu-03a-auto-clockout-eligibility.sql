\set ON_ERROR_STOP on

CREATE SCHEMA auth;
CREATE SCHEMA private;

CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  status text NOT NULL
);
CREATE TABLE public.workspace_members (
  user_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  active boolean NOT NULL,
  PRIMARY KEY (user_id,workspace_id)
);
CREATE TABLE public.work_boards (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL,
  archived_at timestamptz,
  trashed_at timestamptz
);
CREATE TABLE private.tt_ojt_shared_accounts (
  workspace_id uuid NOT NULL,
  board_id uuid NOT NULL,
  shared_user_id uuid NOT NULL,
  PRIMARY KEY (workspace_id,board_id,shared_user_id)
);
CREATE TABLE private.test_roles (
  user_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id,workspace_id)
);
-- Match the production helper's STABLE SECURITY DEFINER contract. The
-- disposable PostgreSQL server enables track_functions=all so the test can
-- observe exact calls without changing function volatility or behavior.
CREATE OR REPLACE FUNCTION private.tt_role_in_workspace(p_user uuid,p_workspace uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT r.role FROM private.test_roles r
  WHERE r.user_id=p_user AND r.workspace_id=p_workspace
$function$;

INSERT INTO auth.users VALUES
  ('00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005'),
  ('00000000-0000-4000-8000-000000000006'),
  ('00000000-0000-4000-8000-000000000007'),
  ('d613280d-907b-418f-b872-c0f6dd53e580');
INSERT INTO public.profiles VALUES
  ('00000000-0000-4000-8000-000000000002','active'),
  ('00000000-0000-4000-8000-000000000003','active'),
  ('00000000-0000-4000-8000-000000000004','active'),
  ('00000000-0000-4000-8000-000000000005','inactive'),
  ('00000000-0000-4000-8000-000000000006','active'),
  ('00000000-0000-4000-8000-000000000007','active'),
  ('d613280d-907b-418f-b872-c0f6dd53e580','active');
INSERT INTO public.workspace_members VALUES
  ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',true),
  ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',true),
  ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001',true),
  ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001',true),
  ('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000001',false),
  ('00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000001',true),
  ('d613280d-907b-418f-b872-c0f6dd53e580','00000000-0000-4000-8000-000000000001',true);
INSERT INTO public.work_boards VALUES
  ('46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000001',
   'TimeTracker Attendance','active',NULL,NULL);
INSERT INTO private.test_roles VALUES
  ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','Employee'),
  ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','Supervisor'),
  ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','OJT'),
  ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001','Employee'),
  ('d613280d-907b-418f-b872-c0f6dd53e580','00000000-0000-4000-8000-000000000001','Employee');
INSERT INTO private.tt_ojt_shared_accounts VALUES
  ('00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
   '00000000-0000-4000-8000-000000000004');

CREATE OR REPLACE FUNCTION private.tt_auto_clockout_employee_eligible_baseline(
  p_workspace uuid,p_board uuid,p_employee uuid
)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 SELECT EXISTS(
  SELECT 1 FROM public.profiles p JOIN public.workspace_members m
   ON m.user_id=p.id AND m.workspace_id=p_workspace AND m.active
  JOIN auth.users u ON u.id=p.id
  JOIN public.work_boards b ON b.id=p_board AND b.workspace_id=p_workspace
  WHERE p.id=p_employee AND p.status='active'
   AND b.id='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid
   AND b.name='TimeTracker Attendance' AND b.status='active'
   AND b.archived_at IS NULL AND b.trashed_at IS NULL
   AND private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL
   AND private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL
   AND p.id<>'d613280d-907b-418f-b872-c0f6dd53e580'::uuid
   AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_shared_accounts a
    WHERE a.workspace_id=p_workspace AND a.board_id=p_board AND a.shared_user_id=p.id));
$function$;

-- Exact production baseline, including STABLE volatility and empty search_path.
CREATE OR REPLACE FUNCTION private.tt_auto_clockout_employee_eligible(
  p_workspace uuid,p_board uuid,p_employee uuid
)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 SELECT EXISTS(
  SELECT 1 FROM public.profiles p JOIN public.workspace_members m
   ON m.user_id=p.id AND m.workspace_id=p_workspace AND m.active
  JOIN auth.users u ON u.id=p.id
  JOIN public.work_boards b ON b.id=p_board AND b.workspace_id=p_workspace
  WHERE p.id=p_employee AND p.status='active'
   AND b.id='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid
   AND b.name='TimeTracker Attendance' AND b.status='active'
   AND b.archived_at IS NULL AND b.trashed_at IS NULL
   AND private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL
   AND private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL
   AND p.id<>'d613280d-907b-418f-b872-c0f6dd53e580'::uuid
   AND NOT EXISTS(SELECT 1 FROM private.tt_ojt_shared_accounts a
    WHERE a.workspace_id=p_workspace AND a.board_id=p_board AND a.shared_user_id=p.id));
$function$;

DO $baseline$
BEGIN
  IF pg_catalog.md5(pg_catalog.pg_get_functiondef(
    'private.tt_auto_clockout_employee_eligible(uuid,uuid,uuid)'::regprocedure
  )) <> '5a707a52a8ae4987a833f8ba8defc007' THEN
    RAISE EXCEPTION 'Disposable fixture did not reproduce the exact production auto-clockout eligibility baseline';
  END IF;
END;
$baseline$;

\ir ../../supabase/migrations/20261229160000_cp_crm_db_cpu_m3_auto_clockout_eligibility_single_role_check.sql

DO $metadata$
DECLARE
  v_volatility "char";
  v_security_definer boolean;
  v_config text[];
BEGIN
  SELECT p.provolatile,p.prosecdef,p.proconfig
    INTO v_volatility,v_security_definer,v_config
  FROM pg_catalog.pg_proc p
  WHERE p.oid='private.tt_auto_clockout_employee_eligible(uuid,uuid,uuid)'::regprocedure;
  IF v_volatility<>'s' OR v_security_definer IS DISTINCT FROM false
     OR NOT ('search_path=""'=ANY(v_config)) THEN
    RAISE EXCEPTION 'M3 changed eligibility function volatility, security-definer status, or search_path';
  END IF;
END;
$metadata$;

CREATE TEMP TABLE m3_cases (
  case_name text PRIMARY KEY,
  workspace_id uuid NOT NULL,
  board_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  expected boolean NOT NULL
);
INSERT INTO m3_cases VALUES
  ('active employee', '00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000002',true),
  ('active supervisor', '00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000003',true),
  ('shared OJT account excluded', '00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000004',false),
  ('inactive profile excluded', '00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000005',false),
  ('inactive membership excluded', '00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000006',false),
  ('special system account excluded', '00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d613280d-907b-418f-b872-c0f6dd53e580',false),
  ('missing role excluded', '00000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000007',false),
  ('wrong board excluded', '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000002',false),
  ('wrong workspace excluded', '00000000-0000-4000-8000-000000000099','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000002',false);

DO $parity$
BEGIN
  IF EXISTS (
    SELECT 1 FROM m3_cases c
    WHERE private.tt_auto_clockout_employee_eligible_baseline(c.workspace_id,c.board_id,c.employee_id)
      IS DISTINCT FROM private.tt_auto_clockout_employee_eligible(c.workspace_id,c.board_id,c.employee_id)
       OR private.tt_auto_clockout_employee_eligible(c.workspace_id,c.board_id,c.employee_id)
      IS DISTINCT FROM c.expected
  ) THEN
    RAISE EXCEPTION 'M3 changed auto-clockout employee eligibility results';
  END IF;
END;
$parity$;

-- Verify the redundant role lookup is reduced from two invocations to one.
ALTER SYSTEM SET track_functions='all';
SELECT pg_catalog.pg_reload_conf();
SELECT pg_catalog.pg_stat_reset();

CREATE TEMP TABLE m3_call_counts(name text PRIMARY KEY,calls bigint NOT NULL);
SELECT private.tt_auto_clockout_employee_eligible_baseline(
  '00000000-0000-4000-8000-000000000001',
  '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
  '00000000-0000-4000-8000-000000000002'
);
SELECT pg_catalog.pg_stat_force_next_flush();
SELECT pg_catalog.pg_stat_clear_snapshot();
INSERT INTO m3_call_counts
SELECT 'baseline',coalesce((SELECT calls FROM pg_catalog.pg_stat_user_functions
  WHERE funcid='private.tt_role_in_workspace(uuid,uuid)'::regprocedure),0);

SELECT pg_catalog.pg_stat_reset();
SELECT private.tt_auto_clockout_employee_eligible(
  '00000000-0000-4000-8000-000000000001',
  '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
  '00000000-0000-4000-8000-000000000002'
);
SELECT pg_catalog.pg_stat_force_next_flush();
SELECT pg_catalog.pg_stat_clear_snapshot();
INSERT INTO m3_call_counts
SELECT 'optimized',coalesce((SELECT calls FROM pg_catalog.pg_stat_user_functions
  WHERE funcid='private.tt_role_in_workspace(uuid,uuid)'::regprocedure),0);

DO $invocations$
DECLARE old_calls bigint; new_calls bigint;
BEGIN
  SELECT calls INTO old_calls FROM m3_call_counts WHERE name='baseline';
  SELECT calls INTO new_calls FROM m3_call_counts WHERE name='optimized';
  IF old_calls<>2 OR new_calls<>1 THEN
    RAISE EXCEPTION 'Expected role lookup count 2 -> 1; observed % -> %',old_calls,new_calls;
  END IF;
END;
$invocations$;

-- Remove function instrumentation before the alternating runtime benchmark.
ALTER SYSTEM SET track_functions='none';
SELECT pg_catalog.pg_reload_conf();

-- Alternate 15 benchmark pairs across 5,000 eligibility evaluations per run.
CREATE TEMP TABLE m3_perf_samples (
  iteration integer PRIMARY KEY,
  baseline_ms double precision NOT NULL,
  optimized_ms double precision NOT NULL
);

DO $benchmark$
DECLARE
  i integer;
  t0 timestamptz;
  baseline_ms double precision;
  optimized_ms double precision;
  result_count bigint;
  baseline_median double precision;
  optimized_median double precision;
BEGIN
  FOR i IN 1..2 LOOP
    SELECT count(*) INTO result_count
    FROM pg_catalog.generate_series(1,1000) g
    WHERE private.tt_auto_clockout_employee_eligible_baseline(
      '00000000-0000-4000-8000-000000000001',
      '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
      CASE WHEN g%2=0 THEN '00000000-0000-4000-8000-000000000002'::uuid
           ELSE '00000000-0000-4000-8000-000000000003'::uuid END);
    SELECT count(*) INTO result_count
    FROM pg_catalog.generate_series(1,1000) g
    WHERE private.tt_auto_clockout_employee_eligible(
      '00000000-0000-4000-8000-000000000001',
      '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
      CASE WHEN g%2=0 THEN '00000000-0000-4000-8000-000000000002'::uuid
           ELSE '00000000-0000-4000-8000-000000000003'::uuid END);
  END LOOP;

  FOR i IN 1..15 LOOP
    IF i%2=1 THEN
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO result_count
      FROM pg_catalog.generate_series(1,5000) g
      WHERE private.tt_auto_clockout_employee_eligible_baseline(
        '00000000-0000-4000-8000-000000000001',
        '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
        CASE WHEN g%2=0 THEN '00000000-0000-4000-8000-000000000002'::uuid
             ELSE '00000000-0000-4000-8000-000000000003'::uuid END);
      baseline_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO result_count
      FROM pg_catalog.generate_series(1,5000) g
      WHERE private.tt_auto_clockout_employee_eligible(
        '00000000-0000-4000-8000-000000000001',
        '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
        CASE WHEN g%2=0 THEN '00000000-0000-4000-8000-000000000002'::uuid
             ELSE '00000000-0000-4000-8000-000000000003'::uuid END);
      optimized_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
    ELSE
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO result_count
      FROM pg_catalog.generate_series(1,5000) g
      WHERE private.tt_auto_clockout_employee_eligible(
        '00000000-0000-4000-8000-000000000001',
        '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
        CASE WHEN g%2=0 THEN '00000000-0000-4000-8000-000000000002'::uuid
             ELSE '00000000-0000-4000-8000-000000000003'::uuid END);
      optimized_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO result_count
      FROM pg_catalog.generate_series(1,5000) g
      WHERE private.tt_auto_clockout_employee_eligible_baseline(
        '00000000-0000-4000-8000-000000000001',
        '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
        CASE WHEN g%2=0 THEN '00000000-0000-4000-8000-000000000002'::uuid
             ELSE '00000000-0000-4000-8000-000000000003'::uuid END);
      baseline_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
    END IF;
    INSERT INTO m3_perf_samples VALUES(i,baseline_ms,optimized_ms);
  END LOOP;

  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY s.baseline_ms),
         percentile_cont(0.5) WITHIN GROUP (ORDER BY s.optimized_ms)
    INTO baseline_median,optimized_median
  FROM m3_perf_samples AS s;

  RAISE NOTICE 'M3 auto-clockout eligibility median: baseline % ms; optimized % ms; improvement % percent',
    round(baseline_median::numeric,2),
    round(optimized_median::numeric,2),
    round((100*(baseline_median-optimized_median)/NULLIF(baseline_median,0))::numeric,2);

  IF optimized_median >= baseline_median*0.95 THEN
    RAISE EXCEPTION 'M3 performance gate failed: expected at least 5%% median improvement';
  END IF;
END;
$benchmark$;

\echo 'PASS: CP-CRM-DB-CPU-03A auto-clockout eligibility parity, role-call reduction, and disposable PostgreSQL 17 performance gate'
