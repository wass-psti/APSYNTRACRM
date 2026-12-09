-- CP-INTRACOM-NATIVE-01B.4 migration-source compatibility marker.
-- The original production-applied SQL remains byte-preserved under
-- supabase/applied-only/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql.
-- The canonical replayable migration is 20261203091000 and contains that SQL.
-- This same-version marker validates the exact precondition or postcondition;
-- it does not execute the archived SQL or mutate the function. The canonical
-- migration performs the change once on a fresh Preview database.

DO $compat$
DECLARE
  definition text;
  -- Earlier duration RPC, patched by 20261127110000 before overnight replacement.
  legacy_clause text := $legacy$IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN
  RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501'; END IF;$legacy$;
  old_clause text := $old$IF NOT FOUND OR v_owner=v_actor THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;$old$;
  replacement_clause text := $new$IF NOT FOUND OR (v_owner=v_actor AND NOT v_bootstrap) THEN RAISE EXCEPTION 'Request unavailable or self-approval prohibited' USING ERRCODE='42501';END IF;$new$;
BEGIN
  definition := pg_catalog.pg_get_functiondef(
    'public.timetracker_ot_decide_duration(uuid,uuid,text)'::regprocedure
  );

  IF pg_catalog.cardinality(pg_catalog.string_to_array(definition, legacy_clause)) = 2
     AND pg_catalog.strpos(definition, old_clause) = 0
     AND pg_catalog.strpos(definition, replacement_clause) = 0 THEN
    RAISE NOTICE 'Historical Bootstrap duration self-review condition verified; overnight migration follows.';
  ELSIF pg_catalog.cardinality(pg_catalog.string_to_array(definition, replacement_clause)) = 2
     AND pg_catalog.strpos(definition, old_clause) = 0
     AND pg_catalog.strpos(definition, legacy_clause) = 0 THEN
    RAISE NOTICE 'Canonical Bootstrap OT self-review condition is already present.';
  ELSIF pg_catalog.cardinality(pg_catalog.string_to_array(definition, old_clause)) = 2
     AND pg_catalog.strpos(definition, replacement_clause) = 0
     AND pg_catalog.strpos(definition, legacy_clause) = 0 THEN
    RAISE NOTICE 'Expected precondition verified; canonical migration 20261203091000 applies the change.';
  ELSE
    RAISE EXCEPTION 'Bootstrap OT compatibility source drift' USING ERRCODE='55000';
  END IF;
END;
$compat$;
