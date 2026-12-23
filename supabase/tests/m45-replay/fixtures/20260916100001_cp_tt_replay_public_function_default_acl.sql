-- CP-TT-CRM-02A.8 disposable-only PostgreSQL default-ACL alignment.
-- Production's postgres/public function default ACL is owner-only. The local
-- Supabase stack adds authenticated and service_role EXECUTE by default;
-- remove those local-only defaults so replay-created public functions match
-- the captured production source.
-- This affects future functions in the disposable database only; no existing
-- function, production grant, role, or application permission is changed.
BEGIN;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM authenticated, service_role;
DO $default_acl_check$
DECLARE v_acl text;
BEGIN
 SELECT d.defaclacl::text INTO v_acl
 FROM pg_default_acl d
 WHERE d.defaclrole='postgres'::regrole
   AND d.defaclnamespace='public'::regnamespace
   AND d.defaclobjtype='f';
 IF v_acl IS DISTINCT FROM '{postgres=X/postgres}' THEN
  RAISE EXCEPTION 'Disposable public function default ACL does not match production: %',coalesce(v_acl,'<null>');
 END IF;
END;
$default_acl_check$;
COMMIT;
