DO $accept$
BEGIN
 IF EXISTS(SELECT * FROM pg_temp.ee04b_original EXCEPT SELECT * FROM pg_temp.employee_evaluation_evaluations)
 OR EXISTS(SELECT * FROM pg_temp.employee_evaluation_evaluations EXCEPT SELECT * FROM pg_temp.ee04b_original)
 THEN RAISE EXCEPTION 'Rollback changed original records'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='pg_temp.employee_evaluation_evaluations'::regclass AND conname='employee_evaluation_evaluatio_workspace_id_employee_id_peri_key')
 OR EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='pg_temp.employee_evaluation_evaluations'::regclass AND conname='employee_evaluation_framework_period_key')
 THEN RAISE EXCEPTION 'Rollback key mismatch'; END IF;
 RAISE NOTICE 'CP_EE_CRM_04B_FRAMEWORK_ROLLBACK_PASS';
END;
$accept$;
