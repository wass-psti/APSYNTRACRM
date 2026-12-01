-- Isolated post-migration contract verification; no writes.
BEGIN;
DO $test$
DECLARE target regprocedure; definition text;
BEGIN
 FOREACH target IN ARRAY ARRAY['public.timetracker_ot_snapshot(uuid)'::regprocedure,
 'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure] LOOP
  definition:=pg_get_functiondef(target);
  IF position('filedByName' IN definition)=0 OR position('reviewerName' IN definition)=0
    OR position('pr.id=r.decided_by' IN definition)=0 THEN
   RAISE EXCEPTION 'Missing OT actor attribution: %',target;
  END IF;
  IF has_function_privilege('anon',target,'EXECUTE') OR NOT has_function_privilege('authenticated',target,'EXECUTE') THEN
   RAISE EXCEPTION 'OT snapshot grants changed: %',target;
  END IF;
 END LOOP;
END;
$test$;
ROLLBACK;
