-- CP-TT-CRM-02A.8 disposable-only production default-ACL alignment.
-- Apply before the reconstructed M45 baseline so every baseline-created object
-- inherits the same postgres/public defaults captured from production.
-- Production defaults: owner-only sequences/functions; table defaults retain
-- only Dxtm for anon/authenticated/service_role (no CRUD privileges).
-- This changes only the disposable replay database.
BEGIN;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;
DO $default_acl_check$
DECLARE
  v_sequences text;
  v_tables text;
  v_functions text;
BEGIN
  SELECT d.defaclacl::text INTO v_sequences
  FROM pg_default_acl d
  WHERE d.defaclrole='postgres'::regrole
    AND d.defaclnamespace='public'::regnamespace
    AND d.defaclobjtype='S';
  SELECT d.defaclacl::text INTO v_tables
  FROM pg_default_acl d
  WHERE d.defaclrole='postgres'::regrole
    AND d.defaclnamespace='public'::regnamespace
    AND d.defaclobjtype='r';
  SELECT d.defaclacl::text INTO v_functions
  FROM pg_default_acl d
  WHERE d.defaclrole='postgres'::regrole
    AND d.defaclnamespace='public'::regnamespace
    AND d.defaclobjtype='f';
  IF v_sequences IS DISTINCT FROM '{postgres=rwU/postgres}'
     OR v_tables IS DISTINCT FROM '{postgres=arwdDxtm/postgres,anon=Dxtm/postgres,authenticated=Dxtm/postgres,service_role=Dxtm/postgres}'
     OR v_functions IS DISTINCT FROM '{postgres=X/postgres}' THEN
    RAISE EXCEPTION 'Disposable postgres/public default ACLs differ from production: sequences %, tables %, functions %',
      coalesce(v_sequences,'<null>'),coalesce(v_tables,'<null>'),coalesce(v_functions,'<null>');
  END IF;
END;
$default_acl_check$;
COMMIT;
