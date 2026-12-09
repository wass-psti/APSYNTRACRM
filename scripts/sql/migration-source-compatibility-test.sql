\set ON_ERROR_STOP on

-- Fresh Preview replay: the compatibility marker validates the old function,
-- then the canonical migration performs the actual change exactly once.
CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_duration(
  p_owner uuid,
  p_actor uuid,
  p_decision text
)
RETURNS void
LANGUAGE plpgsql
AS $function$
DECLARE
  v_owner uuid := p_owner;
  v_actor uuid := p_actor;
  v_bootstrap boolean := false;
BEGIN
  IF NOT FOUND OR v_owner=v_actor THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;
END;
$function$;

\ir ../../supabase/migrations/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql
\ir ../../supabase/migrations/20261203091000_cp_tt_ot_bootstrap_self_review_recovery.sql

DO $assert$
DECLARE
  definition text;
  old_clause text := $old$IF NOT FOUND OR v_owner=v_actor THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;$old$;
  replacement_clause text := $new$IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;$new$;
  function_comment text;
BEGIN
  definition := pg_catalog.pg_get_functiondef(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure
  );
  function_comment := pg_catalog.obj_description(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure,
    'pg_proc'
  );

  IF pg_catalog.strpos(definition, replacement_clause) = 0
     OR pg_catalog.strpos(definition, old_clause) > 0 THEN
    RAISE EXCEPTION 'Canonical migration did not install the expected function definition';
  END IF;

  IF function_comment IS NULL
     OR pg_catalog.strpos(function_comment, 'Bootstrap Administrators retain') = 0 THEN
    RAISE EXCEPTION 'Canonical migration comment was not installed';
  END IF;
END;
$assert$;

-- Production-like replay: the postcondition is already present. Both sources
-- must remain idempotent and leave the function definition and comment stable.
CREATE TEMP TABLE migration_compatibility_snapshot AS
SELECT
  pg_catalog.pg_get_functiondef(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure
  ) AS definition,
  pg_catalog.obj_description(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure,
    'pg_proc'
  ) AS function_comment;

\ir ../../supabase/migrations/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql
\ir ../../supabase/migrations/20261203091000_cp_tt_ot_bootstrap_self_review_recovery.sql

DO $assert$
DECLARE
  current_definition text;
  current_comment text;
  prior_snapshot record;
BEGIN
  SELECT * INTO prior_snapshot FROM migration_compatibility_snapshot;
  current_definition := pg_catalog.pg_get_functiondef(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure
  );
  current_comment := pg_catalog.obj_description(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure,
    'pg_proc'
  );

  IF current_definition IS DISTINCT FROM prior_snapshot.definition
     OR current_comment IS DISTINCT FROM prior_snapshot.function_comment THEN
    RAISE EXCEPTION 'Compatibility replay changed an already-canonical function';
  END IF;
END;
$assert$;

\echo 'PASS: fresh Preview precondition, canonical application, postcondition, and production-like idempotent replay.'

-- The real chronological predecessor is the multiline clause installed by
-- 20261127110000, not the compact interval-based function from 20261203090000.
CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_duration(
  p_owner uuid,
  p_actor uuid,
  p_decision text
)
RETURNS void
LANGUAGE plpgsql
AS $function$
DECLARE
  v_owner uuid := p_owner;
  v_actor uuid := p_actor;
  v_bootstrap boolean := false;
BEGIN
  IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501'; END IF;
END;
$function$;

CREATE TEMP TABLE legacy_duration_snapshot AS
SELECT pg_catalog.pg_get_functiondef(
  'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure
) AS definition;

\ir ../../supabase/migrations/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql

DO $assert$
BEGIN
  IF pg_catalog.pg_get_functiondef(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure
  ) IS DISTINCT FROM (SELECT definition FROM legacy_duration_snapshot) THEN
    RAISE EXCEPTION 'Historical duration compatibility marker changed the function';
  END IF;
END;
$assert$;
\echo 'PASS: exact historical multiline predecessor remains unchanged.'
