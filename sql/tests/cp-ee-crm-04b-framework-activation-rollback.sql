DO $verify$
BEGIN
 IF EXISTS(SELECT 1 FROM ee_activation_baseline b LEFT JOIN pg_proc p ON p.oid=b.oid WHERE p.oid IS NULL OR p.proacl IS DISTINCT FROM b.acl OR pg_get_functiondef(p.oid) IS DISTINCT FROM b.definition)
 OR to_regprocedure('public.employee_evaluation_catalog_versioned(text,text,text)') IS NOT NULL
 OR to_regprocedure('public.employee_evaluation_score_versioned(jsonb,jsonb,boolean)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.employee_evaluation_evaluations'::regclass AND pg_get_constraintdef(oid)='UNIQUE (workspace_id, employee_id, period)')
 OR public.employee_evaluation_management_snapshot() IS DISTINCT FROM (SELECT payload FROM ee_activation_snapshot)
 THEN RAISE EXCEPTION 'Atomic activation rollback failed'; END IF;
 RAISE NOTICE 'CP_EE_CRM_04B3_ATOMIC_ROLLBACK_PASS';
END;
$verify$;
