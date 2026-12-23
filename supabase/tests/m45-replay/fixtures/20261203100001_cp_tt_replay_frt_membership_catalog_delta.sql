-- CP-TT-CRM-02A.8: reconstruct the verified production FRT membership helper after all registered migrations.
-- The production catalog uses this resolver-backed definition, which is not
-- represented by the registered migration history. This fixture changes only
-- the disposable replay function body and search_path; it does not alter grants,
-- role assignments, policies, application data, or production objects.

DO $preflight$
BEGIN
  IF to_regprocedure('private.frt_has_membership(uuid)') IS NULL
     OR to_regprocedure('private.frt_current_role(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Expected existing FRT membership helpers before catalog-delta replay';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION private.frt_has_membership(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
 SELECT (SELECT auth.uid()) IS NOT NULL AND private.frt_current_role(p_workspace_id) IS NOT NULL;
$function$;

NOTIFY pgrst,'reload schema';
