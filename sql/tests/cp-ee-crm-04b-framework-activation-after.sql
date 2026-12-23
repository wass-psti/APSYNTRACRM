DO $verify$
DECLARE payload jsonb; baseline jsonb;
BEGIN
 SELECT b.payload INTO baseline FROM ee_activation_snapshot b;
 payload:=public.employee_evaluation_management_snapshot();
 IF payload#>>'{settings,assessment_catalog_version}' IS DISTINCT FROM 'v3-approved-catalog-3'
 OR (payload #- '{settings,assessment_catalog_version}') IS DISTINCT FROM baseline THEN
  RAISE EXCEPTION 'Activation changed existing signed snapshot';
 END IF;
 IF EXISTS(SELECT 1 FROM ee_activation_baseline b JOIN pg_proc p ON p.oid=b.oid WHERE p.proacl IS DISTINCT FROM b.acl
 OR (b.proname NOT IN ('employee_evaluation_save_v3','employee_evaluation_management_snapshot') AND pg_get_functiondef(p.oid) IS DISTINCT FROM b.definition)) THEN
  RAISE EXCEPTION 'Existing routine or authority changed';
 END IF;
 IF EXISTS(SELECT * FROM ee_activation_settings EXCEPT SELECT * FROM public.employee_evaluation_settings)
 OR EXISTS(SELECT * FROM public.employee_evaluation_settings EXCEPT SELECT * FROM ee_activation_settings) THEN
  RAISE EXCEPTION 'Activation changed configured period';
 END IF;
END;
$verify$;
