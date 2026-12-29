-- CP-CRM-DB-CPU-04A — Reuse effective-access projection evaluations.
-- Removes duplicate stable helper evaluations only; access rules and JSON shape are unchanged.
-- No indexes, caches, schema objects, policies, or data are added or changed.

DO $m4$
DECLARE
  v_function_oid regprocedure := 'public.apsyntra_crm_my_effective_access()'::regprocedure;
  v_definition text;
  v_old_cte_anchor text := $old_cte$
    ) module_rank
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
$old_cte$;
  v_new_cte_anchor text := $new_cte$
    ) module_rank
  ), access_projection AS MATERIALIZED (
    -- CP-CRM-DB-CPU-04A: evaluate access and role once per special module.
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
$new_cte$;
  v_old_projection text := $old_projection$
        'role', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN CASE WHEN public.has_module_access(id,v_actor) IS TRUE THEN public.module_role_for(id,v_actor) ELSE NULL END ELSE role END,
        'allowed', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN public.has_module_access(id,v_actor) IS TRUE AND public.module_role_for(id,v_actor) IS NOT NULL ELSE role IS NOT NULL END
$old_projection$;
  v_new_projection text := $new_projection$
        'role', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN CASE WHEN has_access IS TRUE THEN module_role ELSE NULL END ELSE role END,
        'allowed', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN has_access IS TRUE AND module_role IS NOT NULL ELSE role IS NOT NULL END
$new_projection$;
  v_volatility "char";
  v_security_definer boolean;
  v_config text[];
BEGIN
  PERFORM pg_catalog.set_config('lock_timeout','5s',true);
  PERFORM pg_catalog.set_config('statement_timeout','120s',true);

  SELECT p.provolatile,p.prosecdef,p.proconfig
    INTO v_volatility,v_security_definer,v_config
  FROM pg_catalog.pg_proc p
  WHERE p.oid=v_function_oid;

  IF v_volatility IS DISTINCT FROM 's'
     OR v_security_definer IS DISTINCT FROM true
     OR NOT (COALESCE(v_config,'{}'::text[]) @> ARRAY['search_path=""']::text[]) THEN
    RAISE EXCEPTION 'M4 function metadata drift; stop without changing production';
  END IF;

  v_definition:=pg_catalog.pg_get_functiondef(v_function_oid);

  IF pg_catalog.md5(v_definition) IS DISTINCT FROM 'b55785edc5f262496a1f5e4787c5cd9e' THEN
    RAISE EXCEPTION 'M4 production function hash mismatch; stop without changing production';
  END IF;

  IF pg_catalog.cardinality(pg_catalog.string_to_array(v_definition,v_old_cte_anchor))<>2
     OR pg_catalog.cardinality(pg_catalog.string_to_array(v_definition,v_old_projection))<>2
     OR pg_catalog.cardinality(pg_catalog.string_to_array(v_definition,'  FROM resolved_roles;'))<>2 THEN
    RAISE EXCEPTION 'M4 exact source anchor mismatch; stop without changing production';
  END IF;

  v_definition:=pg_catalog.replace(v_definition,v_old_cte_anchor,v_new_cte_anchor);
  v_definition:=pg_catalog.replace(v_definition,v_old_projection,v_new_projection);
  v_definition:=pg_catalog.replace(v_definition,'  FROM resolved_roles;','  FROM access_projection;');

  IF pg_catalog.strpos(v_definition,'CP-CRM-DB-CPU-04A: evaluate access and role once per special module')=0
     OR pg_catalog.strpos(v_definition,'public.has_module_access(id,v_actor)')>0
     OR pg_catalog.strpos(v_definition,'public.module_role_for(id,v_actor)')>0
     OR pg_catalog.strpos(v_definition,'FROM access_projection;')=0 THEN
    RAISE EXCEPTION 'M4 rewrite verification failed; stop without changing production';
  END IF;

  EXECUTE v_definition;

  SELECT p.provolatile,p.prosecdef,p.proconfig
    INTO v_volatility,v_security_definer,v_config
  FROM pg_catalog.pg_proc p
  WHERE p.oid=v_function_oid;

  IF v_volatility IS DISTINCT FROM 's'
     OR v_security_definer IS DISTINCT FROM true
     OR NOT (COALESCE(v_config,'{}'::text[]) @> ARRAY['search_path=""']::text[]) THEN
    RAISE EXCEPTION 'M4 changed function metadata; transaction must roll back';
  END IF;
END;
$m4$;
