-- CP-TT-CRM-02A.8 disposable FRT grant-state reconciliation.
-- The live production catalog has zero direct anon/authenticated privileges
-- on public.frt_* tables. A fresh local Supabase instance applies broader
-- default ACLs when those historical tables are created. Reproduce the
-- verified production table ACL state before the CP-FRT-SEC10 CI07 preflight.
DO $fixture$
DECLARE
  v_table record;
  v_frt_tables integer;
  v_granted_tables integer;
BEGIN
  SELECT count(*) INTO v_frt_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname LIKE 'frt_%'
    AND c.relkind IN ('r', 'p')
    AND c.relrowsecurity;

  IF v_frt_tables <> 10 THEN
    RAISE EXCEPTION
      'Expected 10 RLS-protected FRT tables before CI07 ACL reconciliation; found %',
      v_frt_tables;
  END IF;

  FOR v_table IN
    SELECT c.oid::regclass AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname LIKE 'frt_%'
      AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE %s FROM anon, authenticated',
      v_table.table_name
    );
  END LOOP;

  SELECT count(*) INTO v_granted_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname LIKE 'frt_%'
    AND c.relkind IN ('r', 'p')
    AND (
      has_table_privilege('authenticated', c.oid, 'SELECT')
      OR has_table_privilege('authenticated', c.oid, 'INSERT')
      OR has_table_privilege('authenticated', c.oid, 'UPDATE')
      OR has_table_privilege('authenticated', c.oid, 'DELETE')
      OR has_table_privilege('anon', c.oid, 'SELECT')
      OR has_table_privilege('anon', c.oid, 'INSERT')
      OR has_table_privilege('anon', c.oid, 'UPDATE')
      OR has_table_privilege('anon', c.oid, 'DELETE')
    );

  IF v_granted_tables <> 0 THEN
    RAISE EXCEPTION
      'FRT disposable ACL reconciliation left % tables with direct API-role grants',
      v_granted_tables;
  END IF;
END;
$fixture$;
