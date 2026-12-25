-- CP-BOARD-COLUMN-CONFLICT-01: prevent PostgREST 14 retry storms on stale Board revisions.
-- Business conflicts are HTTP 409 (PT409), not PostgreSQL transaction serialization failures.
-- Keep all signed access checks, revision comparisons, messages, grants and data exactly as installed.
DO $guard$
DECLARE r record; definition text; corrected text; installed text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
  ('public.wm_board_column_description(uuid,uuid,timestamptz,text,text)'::regprocedure,'732dfbd607702523667cf4af2f6da74c','8a75f3c347ccc721a7f1cb8cb2b6462f','5a4e8dc7ecf131ac5b04524681cd2919','b8baf1b6bf8920c8ca7ca2924c674142'),
  ('public.wm_board_column_descriptions_read(uuid,timestamptz)'::regprocedure,'7c5c94369ab360cb3054f3d0efd43d0f','b7c9d78428701fa9865492d980a0b4b7','6fd676dffa62202d6c3c8d59fac7bcf7','537124a70c96f847bcb6cbe7d89e0483')
 ) AS signatures(routine,raw_hash,normalized_hash,corrected_raw_hash,corrected_normalized_hash)
 LOOP
  definition:=pg_catalog.pg_get_functiondef(r.routine);
  IF pg_catalog.md5(definition)<>r.raw_hash AND pg_catalog.md5(pg_catalog.replace(definition,E'\r\n',E'\n'))<>r.normalized_hash THEN
   RAISE EXCEPTION 'Column description function drifted: %',r.routine;
  END IF;
  IF pg_catalog.array_length(pg_catalog.regexp_split_to_array(definition,'''40001'''),1)<>2 THEN
   RAISE EXCEPTION 'Unexpected stale-revision conflict count in %',r.routine;
  END IF;
  corrected:=pg_catalog.replace(definition,'''40001''','''PT409''');
  EXECUTE corrected;
  installed:=pg_catalog.pg_get_functiondef(r.routine);
  IF pg_catalog.md5(installed)<>r.corrected_raw_hash AND pg_catalog.md5(pg_catalog.replace(installed,E'\r\n',E'\n'))<>r.corrected_normalized_hash THEN
   RAISE EXCEPTION 'Column description conflict patch did not match exact intended body: %',r.routine;
  END IF;
 END LOOP;
END
$guard$;
