BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- CP-CRM-DB-CPU-03A
-- The automatic clock-out reconciler evaluates this eligibility helper for
-- open attendance records. The same STABLE role lookup was repeated twice
-- with identical arguments. Remove only the duplicate predicate; all joins,
-- exclusions, function metadata, and eligibility semantics remain unchanged.

DO $patch$
DECLARE
  d text;
  old_block constant text := $old$
   AND private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL
   AND private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL
$old$;
  new_block constant text := $new$
   AND private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL -- CP-CRM-DB-CPU-03A: single role lookup
$new$;
BEGIN
  d := pg_catalog.pg_get_functiondef(
    'private.tt_auto_clockout_employee_eligible(uuid,uuid,uuid)'::regprocedure
  );

  IF pg_catalog.strpos(d, 'CP-CRM-DB-CPU-03A: single role lookup') > 0 THEN
    RAISE NOTICE 'CP-CRM-DB-CPU-03A is already installed; no change required';
    RETURN;
  END IF;

  IF pg_catalog.md5(d) <> '5a707a52a8ae4987a833f8ba8defc007' THEN
    RAISE EXCEPTION
      'TimeTracker auto-clockout eligibility baseline mismatch; inspect the live function before applying M3 (md5=%)',
      pg_catalog.md5(d)
      USING ERRCODE = '55000';
  END IF;

  IF pg_catalog.cardinality(pg_catalog.string_to_array(d, old_block)) <> 2 THEN
    RAISE EXCEPTION
      'Auto-clockout duplicate role predicate did not match exactly once; no changes applied'
      USING ERRCODE = '55000';
  END IF;

  d := pg_catalog.replace(d, old_block, new_block);

  IF pg_catalog.strpos(d, 'CP-CRM-DB-CPU-03A: single role lookup') = 0
     OR pg_catalog.cardinality(pg_catalog.string_to_array(
       d, 'private.tt_role_in_workspace(p.id,p_workspace) IS NOT NULL'
     )) <> 2 THEN
    RAISE EXCEPTION
      'M3 rewrite validation failed; expected exactly one role eligibility predicate'
      USING ERRCODE = '55000';
  END IF;

  EXECUTE d;
END;
$patch$;

COMMIT;
