-- CP-CRM-REPO-AUDIT-01B: team 16-column catalog, service-compatibility variant.
-- Candidate only; not applied. Preserve prior service_role effective EXECUTE.
BEGIN;
DO $guard$
DECLARE f oid:='public.work_board_validate_column_type(uuid,uuid,jsonb)'::regprocedure;
DECLARE owner_id oid; world boolean; service_explicit boolean;
BEGIN
 SELECT p.proowner INTO owner_id FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner
 WHERE p.oid=f AND r.rolname='postgres' AND p.prosecdef AND p.provolatile='s'
 AND md5(pg_get_functiondef(f))='2549a671a6e2780f633064ad058b4b75';
 IF owner_id IS NULL THEN RAISE EXCEPTION 'Board validator definition/owner drift'; END IF;
 IF pg_has_role('anon','service_role','MEMBER') OR pg_has_role('authenticated','service_role','MEMBER')
 OR pg_has_role('anon','service_role','USAGE') OR pg_has_role('authenticated','service_role','USAGE')
 OR pg_has_role('service_role','postgres','USAGE') THEN RAISE EXCEPTION 'Unexpected role inheritance; review before applying'; END IF;
 IF NOT has_function_privilege('service_role',f,'EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected service_role baseline; refuse to add privilege'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 WHERE p.oid=f AND (a.grantee NOT IN (0,p.proowner,to_regrole('service_role')::oid) OR a.grantor<>p.proowner OR a.is_grantable))
 THEN RAISE EXCEPTION 'Unexpected validator ACL; review before applying'; END IF;
 SELECT bool_or(a.grantee=0),bool_or(a.grantee=to_regrole('service_role')::oid)
 INTO world,service_explicit FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid=f;
 IF world IS NOT DISTINCT FROM service_explicit THEN RAISE EXCEPTION 'Unrecognized ACL baseline or candidate state'; END IF;
END $guard$;
GRANT EXECUTE ON FUNCTION public.work_board_validate_column_type(uuid,uuid,jsonb) TO service_role;
REVOKE EXECUTE ON FUNCTION public.work_board_validate_column_type(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
DO $verify$
DECLARE f oid:='public.work_board_validate_column_type(uuid,uuid,jsonb)'::regprocedure;
BEGIN
 IF has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE')
 OR NOT has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('postgres',f,'EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected effective validator grants'; END IF;
END $verify$;
COMMIT;
