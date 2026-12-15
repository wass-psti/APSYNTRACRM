-- Signed active OJT policy projection: existing read gates are unchanged.
-- Closed historical rows deliberately receive no dynamic policy snapshot.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE FUNCTION private.tt_ojt_active_policy(a private.tt_ojt_attendance)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $f$
BEGIN
 IF a.clock_out_at IS NOT NULL THEN RETURN NULL; END IF;
 RETURN private.tt_ojt_policy_preview(a);
EXCEPTION WHEN SQLSTATE '55000' OR SQLSTATE 'PT409' THEN
 -- An ambiguous entitlement must not break the entire authorized Log read.
 RETURN NULL;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_active_policy(private.tt_ojt_attendance) FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE target regprocedure; d text;
 old constant text:='''scheduledCutoff'',CASE WHEN a.clock_out_at IS NULL THEN private.tt_ojt_cutoff((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id)) END,';
 replacement constant text:='''scheduledCutoff'',(private.tt_ojt_active_policy((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id))->>''scheduledCutoff'')::timestamptz,''shiftPolicy'',private.tt_ojt_active_policy((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id)),';
BEGIN
 FOREACH target IN ARRAY ARRAY[
 'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure,
 'public.timetracker_ojt_admin_attendance(uuid)'::regprocedure,
 'public.timetracker_ojt_snapshot(uuid,uuid)'::regprocedure
 ] LOOP
  d:=pg_catalog.pg_get_functiondef(target);
  IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2
  THEN RAISE EXCEPTION 'Signed OJT read contract drift: %',target USING ERRCODE='55000'; END IF;
  EXECUTE pg_catalog.replace(d,old,replacement);
 END LOOP;
END;
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
