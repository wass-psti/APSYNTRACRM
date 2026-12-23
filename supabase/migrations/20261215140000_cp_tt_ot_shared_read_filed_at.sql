-- CP-TT-OT-FILED-AT-01: the OT filing timestamp is universal information.
--
-- `timetracker_shared_read_snapshot` is the workspace-wide read path a regular
-- employee uses to see co-workers' overtime. It projected the OT date, duration,
-- status and decision time but NOT `submitted_at`, so the Overtime list showed
-- "Filed <time>" on your own requests and nothing on anyone else's.
--
-- This adds the filing timestamp and the filer's name to that projection. Both
-- are already public on the privileged path (`timetracker_ot_snapshot`); the
-- redaction here was an omission, not a policy. Reviewer identity, the
-- administrative `submittedBy` id and every review capability stay exactly as
-- they were: this path still reports canReviewOt / canReviewDuration /
-- canWithdraw as false.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_shared_read_snapshot(uuid,uuid)') IS NULL THEN
  RAISE EXCEPTION 'Shared read snapshot missing' USING ERRCODE='55000';
 END IF;
END;
$preflight$;

DO $patch$
DECLARE d text; old text; add text;
BEGIN
 d:=pg_catalog.replace(
  pg_catalog.pg_get_functiondef(
   'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),
  E'\r\n',E'\n');

 old:='''decidedAt'',r.decided_at,''canReviewOt'',false,''canReviewDuration'',false,''canWithdraw'',false';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'Shared read OT projection anchor drift' USING ERRCODE='55000';
 END IF;

 -- When the request was filed. Universal, like the OT date itself.
 add:='''decidedAt'',r.decided_at,''submittedAt'',r.submitted_at,'
   ||'''isManual'',(r.submission_source=''manual_admin''),';

 -- Some deployments already project the filer's name; only add it if absent.
 IF d NOT LIKE '%filedByName%' THEN
  add:=add||'''filedByName'',(SELECT pr.display_name FROM public.profiles pr '
   ||'WHERE pr.id=coalesce(r.submitted_by,'
   ||'CASE WHEN r.submission_source=''employee'' THEN r.owner_id END)),';
 END IF;

 EXECUTE pg_catalog.replace(d,old,
  add||'''canReviewOt'',false,''canReviewDuration'',false,''canWithdraw'',false');
END;
$patch$;

COMMENT ON FUNCTION public.timetracker_shared_read_snapshot(uuid,uuid) IS
 'Workspace-wide TimeTracker read. Overtime rows now carry the filing timestamp and the filer''s name, as the privileged snapshot already did. No review, withdraw or decision capability is granted on this path.';

DO $postflight$
DECLARE d text;
BEGIN
 d:=pg_catalog.pg_get_functiondef(
  'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure);
 IF d NOT LIKE '%''submittedAt'',r.submitted_at%'
  OR d NOT LIKE '%filedByName%' THEN
  RAISE EXCEPTION 'Shared read OT filing timestamp not applied' USING ERRCODE='55000';
 END IF;
 -- The read path must stay read-only.
 IF d NOT LIKE '%''canReviewOt'',false%'
  OR d NOT LIKE '%''canWithdraw'',false%' THEN
  RAISE EXCEPTION 'Shared read capability flags changed unexpectedly' USING ERRCODE='55000';
 END IF;
END;
$postflight$;

NOTIFY pgrst,'reload schema';
COMMIT;
