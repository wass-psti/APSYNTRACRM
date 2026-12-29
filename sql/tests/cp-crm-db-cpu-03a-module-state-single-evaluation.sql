\set ON_ERROR_STOP on

CREATE SCHEMA auth;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT nullif(pg_catalog.current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  display_name text,
  status text NOT NULL DEFAULT 'active'
);
CREATE TABLE public.workspace_members (
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL,
  active boolean NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);
CREATE TABLE public.test_module_roles (
  user_id uuid NOT NULL,
  module_id text NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, module_id)
);
CREATE TABLE public.module_state_entries (
  workspace_id uuid NOT NULL,
  module_id text NOT NULL,
  state_key text NOT NULL,
  scope text NOT NULL,
  owner_key text NOT NULL,
  value text NOT NULL,
  revision bigint NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, module_id, state_key, scope, owner_key)
);
CREATE SEQUENCE public.test_visibility_calls_seq MINVALUE 0 START 0;

CREATE OR REPLACE FUNCTION public.current_workspace_id(p_user uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT wm.workspace_id
  FROM public.workspace_members wm
  WHERE wm.user_id = p_user AND wm.active
  ORDER BY wm.workspace_id
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.module_role_for(p_module_id text, p_user_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT r.role
  FROM public.test_module_roles r
  WHERE r.module_id = p_module_id AND r.user_id = p_user_id
$$;

CREATE OR REPLACE FUNCTION public.has_module_access(p_module_id text, p_user_id uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_user_id IS NOT NULL
    AND public.current_workspace_id(p_user_id) IS NOT NULL
    AND public.module_role_for(p_module_id, p_user_id) IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.apsyntra_role_is_bootstrap()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT false $$;

-- VOLATILE only in this disposable fixture so the test can count evaluations.
-- The production helper is STABLE; its result and filtering behavior are the same.
CREATE OR REPLACE FUNCTION public.module_state_visible_value(
  p_module_id text,
  p_state_key text,
  p_value text,
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  r text := public.module_role_for(p_module_id,p_user_id);
  actor_id text := 'cloud:'||p_user_id::text;
  actor_email text;
  actor_name text;
  j jsonb;
BEGIN
  IF pg_catalog.current_setting('test.count_visibility_calls',true) = 'on' THEN
    PERFORM pg_catalog.nextval('public.test_visibility_calls_seq'::regclass);
  END IF;
  IF p_value IS NULL THEN RETURN p_value; END IF;
  SELECT lower(p.email),coalesce(p.display_name,p.email)
    INTO actor_email,actor_name
  FROM public.profiles p WHERE p.id=p_user_id;
  BEGIN
    j:=p_value::jsonb;
  EXCEPTION WHEN others THEN
    RETURN p_value;
  END;

  IF p_module_id='time-tracker' THEN
    IF p_state_key IN ('timetracker.rbac.v1','timetracker.rbac.v1.backup') THEN
      RETURN NULL;
    END IF;
    IF p_state_key IN ('timetracker.attendance.v1','timetracker.attendance.v1.backup')
       AND r IN ('Employee','OJT') THEN
      RETURN pg_catalog.jsonb_set(j,'{records}',
        coalesce((SELECT pg_catalog.jsonb_agg(x)
          FROM pg_catalog.jsonb_array_elements(coalesce(j->'records','[]'::jsonb)) x
          WHERE x->>'ownerId'=actor_id),'[]'::jsonb),true)::text;
    END IF;
    IF p_state_key IN ('timetracker.audit.v1','timetracker.audit.v1.backup',
      'timetracker.ot.activity.v1','timetracker.ot.activity.v1.backup')
      AND r IN ('Employee','OJT') THEN
      RETURN coalesce((SELECT pg_catalog.jsonb_agg(x)
        FROM pg_catalog.jsonb_array_elements(coalesce(j,'[]'::jsonb)) x
        WHERE coalesce(x->>'ownerId',x->>'actorId')=actor_id),'[]'::jsonb)::text;
    END IF;
  ELSIF p_module_id='fueltrack-plus' THEN
    IF p_state_key='fueltrackplus.userroles.v3' THEN RETURN NULL; END IF;
    IF p_state_key='fueltrackplus.activity.v3' AND r<>'Admin' THEN RETURN '[]'; END IF;
    IF p_state_key='fueltrackplus.requests.v3' AND r='User' THEN
      RETURN coalesce((SELECT pg_catalog.jsonb_agg(x)
        FROM pg_catalog.jsonb_array_elements(coalesce(j,'[]'::jsonb)) x
        WHERE x->>'createdByUserId'=p_user_id::text
          OR (coalesce(x->>'createdByUserId','')='' AND
              lower(coalesce(x->>'createdBy','')) IN (actor_email,lower(actor_name)))),'[]'::jsonb)::text;
    END IF;
    IF p_state_key='fueltrackplus.inventory.v3' AND r='User' THEN RETURN '[]'; END IF;
  END IF;
  RETURN p_value;
END;
$function$;

CREATE OR REPLACE FUNCTION public.timetracker_strip_nonprivileged_geo(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT p_value $$;
CREATE OR REPLACE FUNCTION public.timetracker_strip_nonprivileged_audit_geo(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT p_value $$;
CREATE OR REPLACE FUNCTION public.timetracker_strip_nonprivileged_cache_geo(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT p_value $$;

INSERT INTO public.profiles(id,email,display_name) VALUES
  ('00000000-0000-4000-8000-000000000002','employee@example.test','Employee'),
  ('00000000-0000-4000-8000-000000000003','supervisor@example.test','Supervisor');
INSERT INTO public.workspace_members(workspace_id,user_id,active) VALUES
  ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',true),
  ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003',false);
INSERT INTO public.test_module_roles(user_id,module_id,role) VALUES
  ('00000000-0000-4000-8000-000000000002','time-tracker','Employee'),
  ('00000000-0000-4000-8000-000000000003','time-tracker','Supervisor'),
  ('00000000-0000-4000-8000-000000000002','fueltrack-plus','User');

INSERT INTO public.module_state_entries VALUES
  ('00000000-0000-4000-8000-000000000001','time-tracker','timetracker.attendance.v1','shared','*',
   '{"records":[{"id":"e1","ownerId":"cloud:00000000-0000-4000-8000-000000000002"},{"id":"s1","ownerId":"cloud:00000000-0000-4000-8000-000000000003"}]}',1,now()),
  ('00000000-0000-4000-8000-000000000001','time-tracker','timetracker.audit.v1','shared','*',
   '[{"id":"a1","ownerId":"cloud:00000000-0000-4000-8000-000000000002"},{"id":"a2","ownerId":"cloud:00000000-0000-4000-8000-000000000003"}]',1,now()),
  ('00000000-0000-4000-8000-000000000001','time-tracker','timetracker.rbac.v1','shared','*',
   '{"roles":[]}',1,now()),
  ('00000000-0000-4000-8000-000000000001','time-tracker','timetracker.auto-gps-cache.v1','shared','*',
   '{"records":[{"id":"g1","ownerId":"cloud:00000000-0000-4000-8000-000000000002"}]}',1,now()),
  ('00000000-0000-4000-8000-000000000001','time-tracker','timetracker.holidays.v1','shared','*',
   '{"holidays":[]}',1,now()),
  ('00000000-0000-4000-8000-000000000001','time-tracker','timetracker.employee-private.v1','user',
   '00000000-0000-4000-8000-000000000002','{"private":true}',1,now()),
  ('00000000-0000-4000-8000-000000000001','time-tracker','timetracker.other-private.v1','user',
   '00000000-0000-4000-8000-000000000003','{"private":false}',1,now()),
  ('00000000-0000-4000-8000-000000000001','fueltrack-plus','fueltrackplus.userroles.v3','shared','*',
   '{"roles":[]}',1,now()),
  ('00000000-0000-4000-8000-000000000001','fueltrack-plus','fueltrackplus.activity.v3','shared','*',
   '[{"id":"activity-1"}]',1,now());

-- Keep an executable copy of the pre-M3 behavior for exact parity comparison.
CREATE OR REPLACE FUNCTION public.list_module_state_baseline(p_module_id text)
RETURNS TABLE(state_key text, value text, scope text, revision bigint, updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  ws uuid;
  gps_privileged boolean := false;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_module_access(p_module_id, caller) THEN
    RAISE EXCEPTION 'module access denied' USING ERRCODE = '42501';
  END IF;
  ws := public.current_workspace_id(caller);
  IF p_module_id = 'time-tracker' THEN
    gps_privileged := public.apsyntra_role_is_bootstrap()
      OR public.module_role_for('time-tracker', caller) = 'Supervisor';
  END IF;

  RETURN QUERY
  SELECT e.state_key,
    CASE
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND e.state_key IN ('timetracker.attendance.v1', 'timetracker.attendance.v1.backup')
      THEN public.timetracker_strip_nonprivileged_geo(
        public.module_state_visible_value(p_module_id, e.state_key, e.value, caller))
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND e.state_key IN ('timetracker.audit.v1', 'timetracker.audit.v1.backup')
      THEN public.timetracker_strip_nonprivileged_audit_geo(
        public.module_state_visible_value(p_module_id, e.state_key, e.value, caller))
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND e.state_key = 'timetracker.auto-gps-cache.v1'
      THEN public.timetracker_strip_nonprivileged_cache_geo(
        public.module_state_visible_value(p_module_id, e.state_key, e.value, caller))
      ELSE public.module_state_visible_value(p_module_id, e.state_key, e.value, caller)
    END AS value, e.scope, e.revision, e.updated_at
  FROM public.module_state_entries e
  WHERE e.workspace_id = ws AND e.module_id = p_module_id
    AND (e.scope = 'shared' OR (e.scope = 'user' AND e.owner_key = caller::text))
    AND NOT (p_module_id = 'fueltrack-plus' AND e.state_key = 'fueltrackplus.activity.v3')
    AND public.module_state_visible_value(p_module_id, e.state_key, e.value, caller) IS NOT NULL
  ORDER BY e.state_key, e.scope;
END;
$function$;

-- The migration requires the exact live production function definition.
CREATE OR REPLACE FUNCTION public.list_module_state(p_module_id text)
RETURNS TABLE(state_key text, value text, scope text, revision bigint, updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  ws uuid;
  gps_privileged boolean := false;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_module_access(p_module_id, caller) THEN
    RAISE EXCEPTION 'module access denied' USING ERRCODE = '42501';
  END IF;
  ws := public.current_workspace_id(caller);
  IF p_module_id = 'time-tracker' THEN
    gps_privileged := public.apsyntra_role_is_bootstrap()
      OR public.module_role_for('time-tracker', caller) = 'Supervisor';
  END IF;

  RETURN QUERY
  SELECT e.state_key,
    CASE
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND e.state_key IN ('timetracker.attendance.v1', 'timetracker.attendance.v1.backup')
      THEN public.timetracker_strip_nonprivileged_geo(
        public.module_state_visible_value(p_module_id, e.state_key, e.value, caller))
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND e.state_key IN ('timetracker.audit.v1', 'timetracker.audit.v1.backup')
      THEN public.timetracker_strip_nonprivileged_audit_geo(
        public.module_state_visible_value(p_module_id, e.state_key, e.value, caller))
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND e.state_key = 'timetracker.auto-gps-cache.v1'
      THEN public.timetracker_strip_nonprivileged_cache_geo(
        public.module_state_visible_value(p_module_id, e.state_key, e.value, caller))
      ELSE public.module_state_visible_value(p_module_id, e.state_key, e.value, caller)
    END AS value, e.scope, e.revision, e.updated_at
  FROM public.module_state_entries e
  WHERE e.workspace_id = ws AND e.module_id = p_module_id
    AND (e.scope = 'shared' OR (e.scope = 'user' AND e.owner_key = caller::text))
    AND NOT (p_module_id = 'fueltrack-plus' AND e.state_key = 'fueltrackplus.activity.v3')
    AND public.module_state_visible_value(p_module_id, e.state_key, e.value, caller) IS NOT NULL
  ORDER BY e.state_key, e.scope;
END;
$function$;

-- Assert the exact production baseline hash before applying the migration.
DO $baseline$
BEGIN
  IF pg_catalog.md5(pg_catalog.pg_get_functiondef(
    'public.list_module_state(text)'::regprocedure
  )) <> '4c50740bd81e40a4568b48686195e7f9' THEN
    RAISE EXCEPTION 'Disposable fixture did not reproduce the exact production list_module_state baseline';
  END IF;
END;
$baseline$;

\ir ../../supabase/migrations/20261229160000_cp_crm_db_cpu_m3_module_state_single_evaluation.sql

SELECT pg_catalog.set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
SELECT pg_catalog.set_config('test.count_visibility_calls','on',false);
SELECT pg_catalog.setval('public.test_visibility_calls_seq',0,false);

CREATE TEMP TABLE baseline_result AS
SELECT * FROM public.list_module_state_baseline('time-tracker');
CREATE TEMP TABLE m3_eval_counts (name text PRIMARY KEY, calls bigint NOT NULL);
INSERT INTO m3_eval_counts SELECT 'baseline',last_value FROM public.test_visibility_calls_seq;

SELECT pg_catalog.setval('public.test_visibility_calls_seq',0,false);
CREATE TEMP TABLE optimized_result AS
SELECT * FROM public.list_module_state('time-tracker');
INSERT INTO m3_eval_counts SELECT 'optimized',last_value FROM public.test_visibility_calls_seq;

DO $parity$
DECLARE
  candidate_rows bigint;
  visible_rows bigint;
  baseline_calls bigint;
  optimized_calls bigint;
BEGIN
  IF EXISTS (SELECT * FROM baseline_result EXCEPT ALL SELECT * FROM optimized_result)
     OR EXISTS (SELECT * FROM optimized_result EXCEPT ALL SELECT * FROM baseline_result) THEN
    RAISE EXCEPTION 'M3 changed TimeTracker module-state output';
  END IF;

  SELECT count(*) INTO candidate_rows
  FROM public.module_state_entries
  WHERE workspace_id='00000000-0000-4000-8000-000000000001'
    AND module_id='time-tracker'
    AND (scope='shared' OR (scope='user' AND owner_key='00000000-0000-4000-8000-000000000002'));
  SELECT count(*) INTO visible_rows FROM baseline_result;
  SELECT calls INTO baseline_calls FROM m3_eval_counts WHERE name='baseline';
  SELECT calls INTO optimized_calls FROM m3_eval_counts WHERE name='optimized';

  RAISE NOTICE 'M3 helper invocation counts: baseline %, optimized %, candidate rows %, visible rows %',
    baseline_calls,optimized_calls,candidate_rows,visible_rows;
  IF baseline_calls <= optimized_calls THEN
    RAISE EXCEPTION 'M3 did not reduce visibility helper invocations; baseline %, optimized %',
      baseline_calls,optimized_calls;
  END IF;
  IF optimized_calls <> candidate_rows THEN
    RAISE EXCEPTION 'M3 should evaluate visibility once per candidate row; expected %, observed %',
      candidate_rows,optimized_calls;
  END IF;
END;
$parity$;

-- Repeat parity for a privileged TimeTracker role and FuelTrack+ User behavior.
TRUNCATE baseline_result, optimized_result;
SELECT pg_catalog.set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
INSERT INTO baseline_result SELECT * FROM public.list_module_state_baseline('time-tracker');
INSERT INTO optimized_result SELECT * FROM public.list_module_state('time-tracker');
DO $supervisor$
BEGIN
  IF EXISTS (SELECT * FROM baseline_result EXCEPT ALL SELECT * FROM optimized_result)
     OR EXISTS (SELECT * FROM optimized_result EXCEPT ALL SELECT * FROM baseline_result) THEN
    RAISE EXCEPTION 'M3 changed Supervisor TimeTracker module-state output';
  END IF;
END;
$supervisor$;

TRUNCATE baseline_result, optimized_result;
SELECT pg_catalog.set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
INSERT INTO baseline_result SELECT * FROM public.list_module_state_baseline('fueltrack-plus');
INSERT INTO optimized_result SELECT * FROM public.list_module_state('fueltrack-plus');
SELECT pg_catalog.set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
DO $fueltrack$
BEGIN
  IF EXISTS (SELECT * FROM baseline_result EXCEPT ALL SELECT * FROM optimized_result)
     OR EXISTS (SELECT * FROM optimized_result EXCEPT ALL SELECT * FROM baseline_result) THEN
    RAISE EXCEPTION 'M3 changed FuelTrack+ module-state output';
  END IF;
END;
$fueltrack$;

-- Restore a large attendance document and benchmark the old/new path in
-- alternating order. The test is isolated to this disposable PostgreSQL 17 DB.
UPDATE public.module_state_entries
SET value = (
  SELECT pg_catalog.jsonb_build_object('records',pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'id',g::text,
      'ownerId',CASE WHEN g % 100 = 0
        THEN 'cloud:00000000-0000-4000-8000-000000000002'
        ELSE 'cloud:00000000-0000-4000-8000-000000000003' END,
      'clockIn',pg_catalog.jsonb_build_object('timestamp','2026-12-29T08:00:00Z'),
      'clockOut',pg_catalog.jsonb_build_object('timestamp','2026-12-29T17:00:00Z'),
      'geo',pg_catalog.jsonb_build_object('lat',10.0,'long',20.0)
    ) ORDER BY g
  ))::text
  FROM pg_catalog.generate_series(1,20000) g
)
WHERE workspace_id='00000000-0000-4000-8000-000000000001'
  AND module_id='time-tracker' AND state_key='timetracker.attendance.v1'
  AND scope='shared' AND owner_key='*';

SELECT pg_catalog.set_config('test.count_visibility_calls','off',false);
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
  ignored_rows bigint;
  baseline_median double precision;
  optimized_median double precision;
BEGIN
  FOR i IN 1..2 LOOP
    PERFORM count(*) FROM public.list_module_state_baseline('time-tracker');
    PERFORM count(*) FROM public.list_module_state('time-tracker');
  END LOOP;

  FOR i IN 1..15 LOOP
    IF i % 2 = 1 THEN
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO ignored_rows FROM public.list_module_state_baseline('time-tracker');
      baseline_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO ignored_rows FROM public.list_module_state('time-tracker');
      optimized_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
    ELSE
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO ignored_rows FROM public.list_module_state('time-tracker');
      optimized_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
      t0:=pg_catalog.clock_timestamp();
      SELECT count(*) INTO ignored_rows FROM public.list_module_state_baseline('time-tracker');
      baseline_ms:=extract(epoch FROM pg_catalog.clock_timestamp()-t0)*1000;
    END IF;
    INSERT INTO m3_perf_samples VALUES(i,baseline_ms,optimized_ms);
  END LOOP;

  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY baseline_ms),
         percentile_cont(0.5) WITHIN GROUP (ORDER BY optimized_ms)
    INTO baseline_median,optimized_median
  FROM m3_perf_samples;

  RAISE NOTICE 'M3 baseline median: % ms; optimized median: % ms; improvement: % percent',
    round(baseline_median::numeric,2),
    round(optimized_median::numeric,2),
    round((100*(baseline_median-optimized_median)/NULLIF(baseline_median,0))::numeric,2);

  IF optimized_median >= baseline_median*0.90 THEN
    RAISE EXCEPTION 'M3 performance gate failed: expected at least 10%% median improvement';
  END IF;
END;
$benchmark$;

-- Existing signed-session and module-access rejection behavior remains unchanged.
SELECT pg_catalog.set_config('request.jwt.claim.sub','',false);
DO $denial$
BEGIN
  BEGIN
    PERFORM * FROM public.list_module_state('time-tracker');
    RAISE EXCEPTION 'Unauthenticated list_module_state call unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$denial$;

\echo 'PASS: CP-CRM-DB-CPU-03A exact output parity, once-per-row visibility evaluation, and disposable PostgreSQL 17 performance gate'
