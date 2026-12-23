-- Add display-name attribution to already-authorized OT rows only.
-- Preserve the exact existing read scopes, role capabilities, and write RPCs.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $patch$
DECLARE target regprocedure; definition text;
 anchor text:=$old$'decidedAt',r.decided_at,$old$;
 fields text:=$new$'filedByName',(SELECT pr.display_name FROM public.profiles pr
    WHERE pr.id=coalesce(r.submitted_by,CASE WHEN r.submission_source='employee' THEN r.owner_id END)),
  'reviewerName',CASE WHEN r.status IN ('Approved','Rejected') THEN
    (SELECT pr.display_name FROM public.profiles pr WHERE pr.id=r.decided_by) ELSE NULL END,
  $new$;
BEGIN
 FOREACH target IN ARRAY ARRAY[
  'public.timetracker_ot_snapshot(uuid)'::regprocedure,
  'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure
 ] LOOP
  definition:=pg_catalog.pg_get_functiondef(target);
  IF pg_catalog.cardinality(pg_catalog.string_to_array(definition,anchor))<>2
    OR position('filedByName' IN definition)>0 OR position('reviewerName' IN definition)>0 THEN
   RAISE EXCEPTION 'OT attribution snapshot baseline drift: %',target;
  END IF;
  EXECUTE pg_catalog.replace(definition,anchor,fields||anchor);
 END LOOP;
END;
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
