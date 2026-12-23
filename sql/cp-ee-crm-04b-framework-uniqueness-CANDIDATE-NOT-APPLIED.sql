-- Review candidate ONLY. Apply together with an approved framework-aware catalog
-- and client lifecycle contract; never activate just to expose Quick Evaluation.
-- Existing legacy rows retain NULL framework_key. NULLS NOT DISTINCT preserves
-- one legacy row per workspace/employee/period while separating explicit frameworks.
-- Caller must run this entire file in one transaction.
LOCK TABLE public.employee_evaluation_evaluations IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF NOT EXISTS (
  SELECT 1 FROM pg_constraint WHERE conrelid='public.employee_evaluation_evaluations'::regclass
   AND conname='employee_evaluation_evaluatio_workspace_id_employee_id_peri_key'
   AND contype='u'
   AND pg_get_constraintdef(oid)='UNIQUE (workspace_id, employee_id, period)'
 ) THEN RAISE EXCEPTION 'Unexpected evaluation uniqueness baseline; re-review'; END IF;
 IF EXISTS (
  SELECT 1 FROM public.employee_evaluation_evaluations
  WHERE framework_key IS NOT NULL AND framework_key NOT IN ('staff-v3','leadership-v3','quick-v3')
 ) THEN RAISE EXCEPTION 'Unexpected persisted framework; re-review'; END IF;
END;
$guard$;
ALTER TABLE public.employee_evaluation_evaluations
 ADD CONSTRAINT employee_evaluation_framework_period_key
 UNIQUE NULLS NOT DISTINCT (workspace_id,employee_id,period,framework_key);
ALTER TABLE public.employee_evaluation_evaluations
 DROP CONSTRAINT employee_evaluation_evaluatio_workspace_id_employee_id_peri_key;
