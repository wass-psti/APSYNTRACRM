-- ESI customer TIN is optional. Keep the existing submit authority, review,
-- financial validation, persistence, audit, and all other required fields.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $optional_tin$
DECLARE
 target regprocedure := 'private.tl03_submit(uuid,uuid,bigint)'::regprocedure;
 definition text;
 before_posture jsonb;
 after_posture jsonb;
 anchor constant text := $old$ IF d.document_type='esi' AND
    (pg_catalog.btrim(coalesce(c->>'customerTin',''))='' OR
     pg_catalog.btrim(coalesce(c->>'verifiedBy',''))='' OR
     pg_catalog.btrim(coalesce(c->>'approvedBy',''))='') THEN
  RAISE EXCEPTION 'ESI source readiness incomplete'
   USING ERRCODE='22023'; END IF;$old$;
 replacement constant text := $new$ IF d.document_type='esi' AND
    (pg_catalog.btrim(coalesce(c->>'verifiedBy',''))='' OR
     pg_catalog.btrim(coalesce(c->>'approvedBy',''))='') THEN
  RAISE EXCEPTION 'ESI source readiness incomplete'
   USING ERRCODE='22023'; END IF;$new$;
BEGIN
 SELECT pg_get_functiondef(target), jsonb_build_array(proowner,proacl,proconfig,prosecdef,provolatile)
 INTO STRICT definition,before_posture FROM pg_proc WHERE oid=target;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink ESI submit readiness source drift';
 END IF;
 definition:=replace(definition,anchor,replacement);
 EXECUTE definition;
 SELECT jsonb_build_array(proowner,proacl,proconfig,prosecdef,provolatile)
 INTO STRICT after_posture FROM pg_proc WHERE oid=target;
 IF after_posture IS DISTINCT FROM before_posture OR pg_get_functiondef(target) IS DISTINCT FROM definition THEN
  RAISE EXCEPTION 'TradeLink ESI submit definition or authority drift';
 END IF;
END $optional_tin$;
COMMIT;
