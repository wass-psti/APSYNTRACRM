-- Disposable rollback only. Restores original effective PUBLIC-grant baseline;
-- does not edit pg_proc to recreate NULL ACL. No production activation authorized.
BEGIN;
DO $guard$
DECLARE f oid:='public.work_board_validate_column_type(uuid,uuid,jsonb)'::regprocedure;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid=f
 AND r.rolname='postgres' AND p.prosecdef AND p.provolatile='s' AND md5(pg_get_functiondef(f))='2549a671a6e2780f633064ad058b4b75')
 THEN RAISE EXCEPTION 'Board validator definition/owner drift'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 WHERE p.oid=f AND (a.grantee NOT IN (p.proowner,to_regrole('service_role')::oid) OR a.grantor<>p.proowner OR a.is_grantable))
 OR NOT has_function_privilege('service_role',f,'EXECUTE')
 OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE')
 THEN RAISE EXCEPTION 'Not exact service-compatible candidate ACL'; END IF;
END $guard$;
GRANT EXECUTE ON FUNCTION public.work_board_validate_column_type(uuid,uuid,jsonb) TO PUBLIC;
REVOKE EXECUTE ON FUNCTION public.work_board_validate_column_type(uuid,uuid,jsonb) FROM service_role;
DO $verify$
DECLARE f oid:='public.work_board_validate_column_type(uuid,uuid,jsonb)'::regprocedure;
BEGIN
 IF NOT has_function_privilege('anon',f,'EXECUTE') OR NOT has_function_privilege('authenticated',f,'EXECUTE')
 OR NOT has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('postgres',f,'EXECUTE')
 OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(p.proacl) a WHERE p.oid=f AND a.grantee=to_regrole('service_role')::oid)
 THEN RAISE EXCEPTION 'Original effective validator grants not restored'; END IF;
END $verify$;
COMMIT;
