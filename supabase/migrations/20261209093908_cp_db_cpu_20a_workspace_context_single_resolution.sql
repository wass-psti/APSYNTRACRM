-- CP-DB-CPU-20A: resolve the stable workspace once per auth-context request.
-- This is a behavior-preserving read-path optimization. It does not change roles,
-- grants, RLS policies, session validation, or the function's JSON contract.
DO $cp_db_cpu_20a$
DECLARE
  v_function_oid oid;
  v_owner oid;
  v_acl pg_catalog.aclitem[];
  v_config text[];
  v_volatility text;
  v_security_definer boolean;
  v_return_type oid;
  v_language oid;
  v_definition text;
  v_after_definition text;
  v_after_owner oid;
  v_after_acl pg_catalog.aclitem[];
  v_after_config text[];
  v_after_volatility text;
  v_after_security_definer boolean;
  v_after_return_type oid;
  v_after_language oid;
  v_workspace_anchor text := E'  end if;\n\n  -- Preserve the authoritative Material Tracker assignment projection.';
  v_workspace_replacement text := E'  end if;\n\n  -- Resolve the stable workspace once and reuse it throughout this request.\n  v_workspace := public.current_workspace_id(v_actor);\n\n  -- Preserve the authoritative Material Tracker assignment projection.';
  v_final_anchor text := E'  if v_profile->>''status'' = ''active'' then\n    v_workspace := v_workspace;\n    if v_workspace is not null and not exists (\n      select 1\n      from public.workspace_members wm\n      where wm.workspace_id = v_workspace\n        and wm.user_id = v_actor\n        and wm.active\n    ) then\n      v_workspace := null;\n    end if;\n  end if;';
  v_final_replacement text := E'  if v_profile->>''status'' = ''active'' then\n    if v_workspace is not null and not exists (\n      select 1\n      from public.workspace_members wm\n      where wm.workspace_id = v_workspace\n        and wm.user_id = v_actor\n        and wm.active\n    ) then\n      v_workspace := null;\n    end if;\n  else\n    v_workspace := null;\n  end if;';
BEGIN
  v_function_oid := pg_catalog.to_regprocedure('public.wm_auth_access_context()');
  IF v_function_oid IS NULL THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: public.wm_auth_access_context() is missing';
  END IF;

  SELECT p.proowner, p.proacl, p.proconfig, p.provolatile::text,
         p.prosecdef, p.prorettype, p.prolang,
         pg_catalog.pg_get_functiondef(p.oid)
    INTO v_owner, v_acl, v_config, v_volatility,
         v_security_definer, v_return_type, v_language, v_definition
  FROM pg_catalog.pg_proc p
  WHERE p.oid = v_function_oid;

  IF v_volatility <> 's'
     OR v_security_definer IS DISTINCT FROM TRUE
     OR v_return_type IS DISTINCT FROM 'jsonb'::pg_catalog.regtype
     OR v_language IS DISTINCT FROM (
       SELECT l.oid FROM pg_catalog.pg_language l WHERE l.lanname = 'plpgsql'
     )
     OR v_config IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: auth-context function metadata differs from the qualified baseline';
  END IF;

  IF pg_catalog.regexp_count(
       v_definition,
       'public\.current_workspace_id\(v_actor\)'
     ) <> 5 THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: expected exactly five baseline workspace resolver references';
  END IF;

  IF pg_catalog.strpos(v_definition, v_workspace_anchor) = 0
     OR pg_catalog.length(v_definition)
        - pg_catalog.length(pg_catalog.replace(v_definition, v_workspace_anchor, ''))
        <> pg_catalog.length(v_workspace_anchor) THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: workspace assignment insertion anchor is missing or ambiguous';
  END IF;

  v_definition := pg_catalog.replace(
    v_definition,
    'public.current_workspace_id(v_actor)',
    'v_workspace'
  );
  v_definition := pg_catalog.replace(
    v_definition,
    v_workspace_anchor,
    v_workspace_replacement
  );

  IF pg_catalog.strpos(v_definition, v_final_anchor) = 0
     OR pg_catalog.length(v_definition)
        - pg_catalog.length(pg_catalog.replace(v_definition, v_final_anchor, ''))
        <> pg_catalog.length(v_final_anchor) THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: final workspace behavior anchor is missing or ambiguous';
  END IF;

  v_definition := pg_catalog.replace(
    v_definition,
    v_final_anchor,
    v_final_replacement
  );

  IF pg_catalog.regexp_count(
       v_definition,
       'public\.current_workspace_id\(v_actor\)'
     ) <> 1
     OR pg_catalog.strpos(
       v_definition,
       'v_workspace := public.current_workspace_id(v_actor);'
     ) = 0
     OR pg_catalog.strpos(v_definition, 'v_workspace := v_workspace;') <> 0
     OR pg_catalog.strpos(v_definition, 'v_workspace := public.current_workspace_id(v_actor);')
        > pg_catalog.strpos(v_definition, 'with assignments as') THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: optimized workspace resolver placement failed validation';
  END IF;

  EXECUTE v_definition;

  SELECT p.proowner, p.proacl, p.proconfig, p.provolatile::text,
         p.prosecdef, p.prorettype, p.prolang,
         pg_catalog.pg_get_functiondef(p.oid)
    INTO v_after_owner, v_after_acl, v_after_config, v_after_volatility,
         v_after_security_definer, v_after_return_type, v_after_language,
         v_after_definition
  FROM pg_catalog.pg_proc p
  WHERE p.oid = v_function_oid;

  IF v_after_owner IS DISTINCT FROM v_owner
     OR v_after_acl IS DISTINCT FROM v_acl
     OR v_after_config IS DISTINCT FROM v_config
     OR v_after_volatility IS DISTINCT FROM v_volatility
     OR v_after_security_definer IS DISTINCT FROM v_security_definer
     OR v_after_return_type IS DISTINCT FROM v_return_type
     OR v_after_language IS DISTINCT FROM v_language THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: function owner, grants, security mode, volatility, or configuration changed';
  END IF;

  IF pg_catalog.regexp_count(
       v_after_definition,
       'public\.current_workspace_id\(v_actor\)'
     ) <> 1
     OR pg_catalog.strpos(v_after_definition, 'v_workspace := v_workspace;') <> 0
     OR pg_catalog.strpos(v_after_definition, E'  else\n    v_workspace := null;') = 0 THEN
    RAISE EXCEPTION 'CP-DB-CPU-20A: post-deployment function definition failed verification';
  END IF;
END;
$cp_db_cpu_20a$;
