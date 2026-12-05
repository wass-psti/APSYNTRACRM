SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000001';
DO $rollback$
BEGIN
 IF public.employee_evaluation_management_snapshot() IS DISTINCT FROM (SELECT payload FROM ee_prior WHERE actor='admin' AND kind='management')
 THEN RAISE EXCEPTION 'original management contract not restored'; END IF;
END $rollback$;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
DO $rollback$
BEGIN
 IF public.employee_evaluation_my_snapshot() IS DISTINCT FROM (SELECT payload FROM ee_prior WHERE actor='employee' AND kind='personal')
 THEN RAISE EXCEPTION 'original personal contract not restored'; END IF;
END $rollback$;
RESET ROLE;
SELECT 'CP_EE_CRM_04_ORGANIZATION_ROLLBACK_PASS';
