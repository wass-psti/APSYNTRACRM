-- Review-only rollback. Caller must run in one transaction.
-- Never delete or merge history to force a rollback. If multiple frameworks
-- already coexist, the original unique constraint cannot be restored.
LOCK TABLE public.employee_evaluation_evaluations IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF NOT EXISTS (
  SELECT 1 FROM pg_constraint WHERE conrelid='public.employee_evaluation_evaluations'::regclass
   AND conname='employee_evaluation_framework_period_key' AND contype='u'
   AND pg_get_constraintdef(oid)='UNIQUE NULLS NOT DISTINCT (workspace_id, employee_id, period, framework_key)'
 ) THEN RAISE EXCEPTION 'Unexpected framework uniqueness baseline; re-review'; END IF;
 IF EXISTS (
  SELECT 1 FROM public.employee_evaluation_evaluations GROUP BY workspace_id,employee_id,period HAVING count(*)>1
 ) THEN RAISE EXCEPTION 'Rollback cannot preserve coexisting frameworks' USING ERRCODE='55000'; END IF;
END;
$guard$;
ALTER TABLE public.employee_evaluation_evaluations
 ADD CONSTRAINT employee_evaluation_evaluatio_workspace_id_employee_id_peri_key
 UNIQUE (workspace_id,employee_id,period);
ALTER TABLE public.employee_evaluation_evaluations DROP CONSTRAINT employee_evaluation_framework_period_key;
