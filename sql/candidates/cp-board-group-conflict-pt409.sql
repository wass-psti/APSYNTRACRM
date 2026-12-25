-- CP-DB-CPU-22B.1: the existing Board group archive/trash/restore CAS returns HTTP 409,
-- not an application-raised serialization failure that PostgREST 14 can retry forever.
-- Preserve all permissions, locks, revision checks, item counts, audit writes, and recovery data.
-- Requires the installed cp_board_status_required_recovery_06 migration, including its lock and status-seed behavior.
DO $guard$
DECLARE routine regprocedure:='public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint)'::regprocedure;
 definition text:=pg_catalog.pg_get_functiondef(routine); installed text;
BEGIN
 IF pg_catalog.md5(definition)<>'146a12015970cd1538f8ca792abee0e0' THEN
  RAISE EXCEPTION 'Group lifecycle function drifted; reconcile before activation.';
 END IF;
 IF pg_catalog.array_length(pg_catalog.regexp_split_to_array(definition,'''40001'''),1)<>4 THEN
  RAISE EXCEPTION 'Unexpected group lifecycle business conflict count.';
 END IF;
 EXECUTE pg_catalog.replace(definition,'''40001''','''PT409''');
 installed:=pg_catalog.pg_get_functiondef(routine);
 IF pg_catalog.md5(installed)<>'ea64b1be0b8226d589e7094e2127c7cd' THEN
  RAISE EXCEPTION 'Group lifecycle conflict patch does not match exact intended definition.';
 END IF;
END
$guard$;
