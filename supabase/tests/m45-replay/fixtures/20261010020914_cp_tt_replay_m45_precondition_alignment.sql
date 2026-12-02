-- CP-TT-CRM-02A.8 disposable historical-baseline reconciliation.
-- The recovered M45 source defines module_roles_touch_updated_at, while the
-- production CP41-HF1 precondition explicitly requires no non-internal
-- triggers on module_role_assignments. Production later installs the distinct
-- crm_native_module_assignment_sync trigger in migration 20261119025306.
-- Remove only the historical baseline trigger in this disposable replay.
DO $precondition$
DECLARE
  v_trigger_count integer;
BEGIN
  SELECT count(*) INTO v_trigger_count
  FROM pg_trigger
  WHERE tgrelid = 'public.module_role_assignments'::regclass
    AND tgname = 'module_roles_touch_updated_at'
    AND NOT tgisinternal;

  IF v_trigger_count <> 1 THEN
    RAISE EXCEPTION
      'Expected exactly one recovered M45 module_roles_touch_updated_at trigger before CP41-HF1; found %',
      v_trigger_count;
  END IF;

  DROP TRIGGER module_roles_touch_updated_at
    ON public.module_role_assignments;

  IF EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.module_role_assignments'::regclass
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION
      'Unexpected module_role_assignments trigger remains before CP41-HF1';
  END IF;
END;
$precondition$;
