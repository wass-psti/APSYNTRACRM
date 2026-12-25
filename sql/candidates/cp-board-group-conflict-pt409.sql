-- CP-DB-CPU-22B.1: the existing Board group archive/trash/restore CAS returns HTTP 409,
-- not an application-raised serialization failure that PostgREST 14 can retry forever.
-- Preserve all permissions, locks, revision checks, item counts, audit writes, and recovery data.
DO $guard$
DECLARE routine regprocedure:='public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint)'::regprocedure;
 definition text:=pg_catalog.pg_get_functiondef(routine); installed text;
BEGIN
 IF pg_catalog.md5(definition)<>'dede0ba21067b81908f67ff4f9236df0' AND pg_catalog.md5(pg_catalog.replace(definition,E'\r\n',E'\n'))<>'1134d1f61d0f76732714f12b1dc530d0' THEN
  RAISE EXCEPTION 'Group lifecycle function drifted; reconcile before activation.';
 END IF;
 IF pg_catalog.array_length(pg_catalog.regexp_split_to_array(definition,'''40001'''),1)<>4 THEN
  RAISE EXCEPTION 'Unexpected group lifecycle business conflict count.';
 END IF;
 EXECUTE pg_catalog.replace(definition,'''40001''','''PT409''');
 installed:=pg_catalog.pg_get_functiondef(routine);
 IF pg_catalog.md5(installed)<>'4c20ae240ff3cc53105c423ae4100a70' AND pg_catalog.md5(pg_catalog.replace(installed,E'\r\n',E'\n'))<>'b03f25c216a733d0c5b9dede252deba2' THEN
  RAISE EXCEPTION 'Group lifecycle conflict patch does not match exact intended definition.';
 END IF;
END
$guard$;
