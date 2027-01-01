-- Verify the exact restored baseline public bodies, metadata, private helper
-- absent and signed responses unchanged. Disposable connection only.
DO $check$
BEGIN
 IF to_regprocedure('private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)') IS NOT NULL
 OR EXISTS(SELECT 1 FROM private.frt_02b1_baseline_contract b JOIN pg_proc p ON p.proname=b.proname AND p.pronamespace='public'::regnamespace
 WHERE ROW(b.body_hash,b.proowner,b.proacl,b.provolatile,b.prosecdef,b.proconfig,b.proargdefaults,b.proargnames,b.prorettype,b.prolang,b.prokind)
  IS DISTINCT FROM ROW(md5(p.prosrc),p.proowner,p.proacl,p.provolatile,p.prosecdef,p.proconfig,p.proargdefaults::text,p.proargnames,p.prorettype,p.prolang,p.prokind))
 THEN RAISE EXCEPTION 'Rollback did not restore exact public definitions and metadata'; END IF;
END $check$;
SET ROLE authenticated;
DO $check$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';a uuid;
BEGIN
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000051'::uuid,'00000000-0000-4000-8000-000000000052'::uuid] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  IF public.frt_register_page(w,'PSTI','',100)::text IS DISTINCT FROM public.frt_02b1_baseline_v1(w,'PSTI','',100)::text
   OR public.frt_register_page_v2(w,'PSTI','',100,NULL,'global',NULL,'all','all',NULL,NULL)::text IS DISTINCT FROM public.frt_02b1_baseline_v2(w,'PSTI','',100,NULL,'global',NULL,'all','all',NULL,NULL)::text
   THEN RAISE EXCEPTION 'Rollback changed signed response'; END IF;
 END LOOP;
END $check$;
RESET ROLE;
SELECT 'CP_FRT_02B1_ROLLBACK_PASS exact original bodies/ACL and signed responses';
