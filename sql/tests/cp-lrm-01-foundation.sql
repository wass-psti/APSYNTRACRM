-- Run only on an isolated migrated test database. No employee records are mutated.
BEGIN;
DO $test$
BEGIN
 IF private.tt_lrm_working_days('2026-12-04','2026-12-07')<>2
 OR private.tt_lrm_working_days('2026-12-05','2026-12-06')<>0
 OR private.tt_lrm_working_days('2024-02-29','2024-02-29')<>1 THEN
  RAISE EXCEPTION 'LRM working-day calculation incorrect';
 END IF;
 IF (SELECT count(*) FROM private.tt_lrm_types)<>8
 OR NOT EXISTS(SELECT 1 FROM private.tt_lrm_types WHERE id='official' AND deduction='none')
 OR NOT EXISTS(SELECT 1 FROM private.tt_lrm_types WHERE id='birthday' AND single_day)
 OR NOT EXISTS(SELECT 1 FROM private.tt_lrm_types WHERE id='vl_eo_002_sec24' AND deduction='unconfigured') THEN
  RAISE EXCEPTION 'LRM type baseline incorrect';
 END IF;
 IF has_table_privilege('authenticated','private.tt_lrm_requests','SELECT')
 OR has_table_privilege('authenticated','private.tt_lrm_balances','UPDATE')
 OR has_function_privilege('anon','public.timetracker_lrm_snapshot(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.timetracker_lrm_snapshot(uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'LRM direct data grants incorrect';
 END IF;
END $test$;
ROLLBACK;
