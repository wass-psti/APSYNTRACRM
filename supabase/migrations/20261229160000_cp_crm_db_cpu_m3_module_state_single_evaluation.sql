BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- CP-CRM-DB-CPU-03A
-- Reuse the already-computed visibility projection instead of invoking
-- module_state_visible_value once in WHERE and again in the SELECT expression.
-- The materialized CTE preserves the existing filters, transformations,
-- SECURITY DEFINER context, and returned columns while evaluating visibility
-- exactly once per candidate module-state row.

DO $patch$
DECLARE
  d text;
  old_block constant text := $old$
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
$old$;
  new_block constant text := $new$
  RETURN QUERY
  WITH visible AS MATERIALIZED (
    SELECT
      e.state_key,
      public.module_state_visible_value(
        p_module_id, e.state_key, e.value, caller
      ) AS visible_value,
      e.scope,
      e.revision,
      e.updated_at
    FROM public.module_state_entries e
    WHERE e.workspace_id = ws AND e.module_id = p_module_id
      AND (e.scope = 'shared' OR (e.scope = 'user' AND e.owner_key = caller::text))
      AND NOT (p_module_id = 'fueltrack-plus' AND e.state_key = 'fueltrackplus.activity.v3')
  )
  -- CP-CRM-DB-CPU-03A: materialization prevents duplicate visibility evaluation.
  SELECT visible.state_key,
    CASE
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND visible.state_key IN ('timetracker.attendance.v1', 'timetracker.attendance.v1.backup')
      THEN public.timetracker_strip_nonprivileged_geo(visible.visible_value)
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND visible.state_key IN ('timetracker.audit.v1', 'timetracker.audit.v1.backup')
      THEN public.timetracker_strip_nonprivileged_audit_geo(visible.visible_value)
      WHEN p_module_id = 'time-tracker' AND NOT gps_privileged
        AND visible.state_key = 'timetracker.auto-gps-cache.v1'
      THEN public.timetracker_strip_nonprivileged_cache_geo(visible.visible_value)
      ELSE visible.visible_value
    END AS value,
    visible.scope,
    visible.revision,
    visible.updated_at
  FROM visible
  WHERE visible.visible_value IS NOT NULL
  ORDER BY visible.state_key, visible.scope;
$new$;
BEGIN
  d := pg_catalog.pg_get_functiondef(
    'public.list_module_state(text)'::regprocedure
  );

  IF pg_catalog.strpos(d, 'CP-CRM-DB-CPU-03A: materialization prevents duplicate visibility evaluation.') > 0 THEN
    RAISE NOTICE 'CP-CRM-DB-CPU-03A is already installed; no change required';
    RETURN;
  END IF;

  IF pg_catalog.md5(d) <> '4c50740bd81e40a4568b48686195e7f9' THEN
    RAISE EXCEPTION
      'list_module_state baseline mismatch; inspect the live function before applying M3 (md5=%)',
      pg_catalog.md5(d)
      USING ERRCODE = '55000';
  END IF;

  IF pg_catalog.cardinality(pg_catalog.string_to_array(d, old_block)) <> 2 THEN
    RAISE EXCEPTION
      'list_module_state visibility block did not match exactly once; no changes applied'
      USING ERRCODE = '55000';
  END IF;

  d := pg_catalog.replace(d, old_block, new_block);

  IF pg_catalog.strpos(d, 'CP-CRM-DB-CPU-03A: materialization prevents duplicate visibility evaluation.') = 0
     OR pg_catalog.cardinality(pg_catalog.string_to_array(d, 'public.module_state_visible_value(')) <> 2 THEN
    RAISE EXCEPTION
      'M3 rewrite validation failed; expected one materialized visibility evaluation'
      USING ERRCODE = '55000';
  END IF;

  EXECUTE d;
END;
$patch$;

COMMIT;
