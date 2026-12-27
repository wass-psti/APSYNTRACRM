-- CP-TT-AUTO-CLOCKOUT-ACCOUNT-ALLOWLIST-01
-- Limit automatic scheduler sessions to the three explicitly designated accounts.
-- OT filing, approval, entitlement and cutoff functions remain unchanged.
BEGIN;

DO $gate$
BEGIN
  IF to_regclass('private.tt_auto_clockout_sessions') IS NULL
     OR to_regclass('auth.users') IS NULL
     OR to_regclass('private.tt_auto_clockout_config') IS NULL
     OR to_regprocedure('private.tt_process_auto_clockouts()') IS NULL
     OR to_regprocedure('private.tt_reconcile_auto_clockout_sessions()') IS NULL THEN
    RAISE EXCEPTION 'Automatic clock-out prerequisites are missing';
  END IF;
END;
$gate$;

CREATE OR REPLACE FUNCTION private.tt_auto_clockout_account_allowed(p_employee uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path=''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id=p_employee
      AND lower(u.email) IN (
        'lmsenagan@watchdogautomation.com.ph',
        'asenagan@watchdogautomation.com.ph',
        'mvasquez@watchdogautomation.com.ph'
      )
  );
$function$;

REVOKE ALL ON FUNCTION private.tt_auto_clockout_account_allowed(uuid)
  FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.tt_auto_clockout_account_allowlist_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=''
AS $function$
BEGIN
  IF NOT private.tt_auto_clockout_account_allowed(NEW.employee_id) THEN
    NEW.status:='CANCELLED';
    NEW.pending_at:=NULL;
    NEW.scheduled_clock_out_at:=NULL;
    NEW.last_error:='Account is not enabled for automatic clock-out';
    NEW.updated_at:=clock_timestamp();
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.tt_auto_clockout_account_allowlist_guard()
  FROM PUBLIC,anon,authenticated,service_role;

DROP TRIGGER IF EXISTS tt_auto_clockout_account_allowlist_guard
  ON private.tt_auto_clockout_sessions;
CREATE TRIGGER tt_auto_clockout_account_allowlist_guard
  BEFORE INSERT OR UPDATE ON private.tt_auto_clockout_sessions
  FOR EACH ROW
  EXECUTE FUNCTION private.tt_auto_clockout_account_allowlist_guard();

-- Cancel only scheduler metadata for every other account. Canonical attendance,
-- manual clock-out, approved OT and historical attendance remain untouched.
UPDATE private.tt_auto_clockout_sessions
SET status='CANCELLED',
    pending_at=NULL,
    scheduled_clock_out_at=NULL,
    last_error='Account is not enabled for automatic clock-out',
    updated_at=clock_timestamp()
WHERE status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
  AND NOT private.tt_auto_clockout_account_allowed(employee_id);

-- Defensive consistency check: no non-allowlisted active scheduler session remains.
DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM private.tt_auto_clockout_sessions s
    WHERE s.status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
      AND NOT private.tt_auto_clockout_account_allowed(s.employee_id)
  ) THEN
    RAISE EXCEPTION 'Non-allowlisted automatic clock-out sessions remain active';
  END IF;
END;
$verify$;

NOTIFY pgrst,'reload schema';
COMMIT;
