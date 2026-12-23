-- CP-TT-LOG-EDIT-01 acceptance. Requires the harness and the migration.
\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE fx(k text PRIMARY KEY, v uuid);
INSERT INTO fx(k,v) VALUES
 ('ws',gen_random_uuid()),('board',gen_random_uuid()),
 ('admin',gen_random_uuid()),('emp',gen_random_uuid()),('other',gen_random_uuid());

INSERT INTO public.workspaces(id) SELECT v FROM fx WHERE k='ws';
INSERT INTO public.profiles(id,email,display_name,platform_role,status)
SELECT v,k||'@fx.test',
 CASE k WHEN 'admin' THEN 'Amalia P. Señagan'
        WHEN 'emp' THEN 'Julian Seth Pagsuguiron'
        ELSE 'Another Employee' END,'employee','active'
FROM fx WHERE k NOT IN ('ws','board');
INSERT INTO public.workspace_members(workspace_id,user_id,active)
SELECT (SELECT v FROM fx WHERE k='ws'),v,true FROM fx WHERE k NOT IN ('ws','board');
INSERT INTO private.harness_roles(user_id,role)
SELECT v,CASE k WHEN 'admin' THEN 'System Admin' ELSE 'Employee' END
FROM fx WHERE k NOT IN ('ws','board');
INSERT INTO public.work_boards(id,workspace_id,name,description,status)
SELECT (SELECT v FROM fx WHERE k='board'),(SELECT v FROM fx WHERE k='ws'),
 'TimeTracker Attendance','[APSYNTRA:MODULE:timetracker:v1] b','active';

-- One active record, clocked in at 5:00 PM Manila — the wrong time that was
-- reported on 2026-12-15.
INSERT INTO public.module_state_entries
 (workspace_id,module_id,state_key,scope,owner_key,value,revision)
SELECT (SELECT v FROM fx WHERE k='ws'),'time-tracker','timetracker.attendance.v1',
 'shared','*',
 jsonb_build_object('version','1','records',jsonb_build_array(
  jsonb_build_object(
   'id','11111111-1111-4111-8111-111111111111',
   'ownerId','cloud:'||(SELECT v FROM fx WHERE k='emp')::text,
   'ownerName','Julian Seth Pagsuguiron','status','Active',
   'clockIn',jsonb_build_object(
    'timestamp','2026-12-15T09:00:00.000Z',          -- 5:00 PM Manila
    'location','Local Field Works','department','Engineering',
    'geo',jsonb_build_object('latitude',10.304580,'longitude',124.008352,'accuracy',29)),
   'clockOut',NULL)))::text,1;

DO $t$
DECLARE
 ws uuid; board uuid; admin uuid; emp uuid; other uuid;
 rec constant text:='11111111-1111-4111-8111-111111111111';
 receipt jsonb; record jsonb; entry jsonb; snap jsonb; row_json jsonb;
 v_reason constant text:=
  'Employee forgot to clock in; witnessed on site at 7:17 AM by the department head.';
BEGIN
 SELECT v INTO ws FROM fx WHERE k='ws';
 SELECT v INTO board FROM fx WHERE k='board';
 SELECT v INTO admin FROM fx WHERE k='admin';
 SELECT v INTO emp FROM fx WHERE k='emp';
 SELECT v INTO other FROM fx WHERE k='other';
 PERFORM set_config('harness.ws',ws::text,true);
 PERFORM set_config('harness.uid',admin::text,true);

 -- The reported correction: 5:00 PM -> 7:17:00 AM Manila, with a reason.
 receipt:=public.timetracker_attendance_admin_mutate(board,'edit',ARRAY[rec],
  jsonb_build_object('clockInAt','2026-12-14T23:17:00.000Z'),v_reason,1);

 SELECT r.value INTO record
 FROM public.module_state_entries e,
  jsonb_array_elements(e.value::jsonb->'records') r
 WHERE e.workspace_id=ws AND e.state_key='timetracker.attendance.v1'
  AND r.value->>'id'=rec;

 IF jsonb_typeof(record->'timeHistory')<>'array'
  OR jsonb_array_length(record->'timeHistory')<>1 THEN
  RAISE EXCEPTION 'FAIL: the correction was not recorded: %',record->'timeHistory';
 END IF;
 entry:=record->'timeHistory'->0;

 IF entry->>'field'<>'clockIn' THEN
  RAISE EXCEPTION 'FAIL: wrong field recorded: %',entry; END IF;
 IF (entry->>'previous')::timestamptz<>'2026-12-15T09:00:00Z'::timestamptz THEN
  RAISE EXCEPTION 'FAIL: previous time wrong: %',entry->>'previous'; END IF;
 IF (entry->>'next')::timestamptz<>'2026-12-14T23:17:00Z'::timestamptz THEN
  RAISE EXCEPTION 'FAIL: new time wrong: %',entry->>'next'; END IF;
 IF entry->>'reason'<>v_reason THEN
  RAISE EXCEPTION 'FAIL: reason not kept: %',entry->>'reason'; END IF;
 IF entry->>'changedByName'<>'Amalia P. Señagan' THEN
  RAISE EXCEPTION 'FAIL: editor not recorded: %',entry->>'changedByName'; END IF;
 IF entry->>'changedByRole'<>'System Admin' THEN
  RAISE EXCEPTION 'FAIL: editor role not recorded: %',entry->>'changedByRole'; END IF;
 IF entry->>'changedAt' IS NULL THEN
  RAISE EXCEPTION 'FAIL: no change timestamp'; END IF;

 -- The stored clock-in really did move.
 IF (record#>>'{clockIn,timestamp}')::timestamptz<>'2026-12-14T23:17:00Z'::timestamptz THEN
  RAISE EXCEPTION 'FAIL: the clock-in was not corrected'; END IF;

 RAISE NOTICE 'Correction recorded: % (%) changed clock-in from 5:00 PM to 7:17 AM',
  entry->>'changedByName',entry->>'changedByRole';

 -- The pre-existing audit row is untouched and still carries the reason.
 IF NOT EXISTS(SELECT 1 FROM private.tt_attendance_admin_audit a
  WHERE a.workspace_id=ws AND a.action='edit' AND a.reason=v_reason
   AND a.actor_id=admin) THEN
  RAISE EXCEPTION 'FAIL: the admin audit row was lost'; END IF;

 -- A second correction appends rather than replacing.
 receipt:=public.timetracker_attendance_admin_mutate(board,'edit',ARRAY[rec],
  jsonb_build_object('clockInAt','2026-12-14T23:17:30.000Z'),
  'Witness confirmed the exact second.',
  (SELECT revision FROM public.module_state_entries
   WHERE workspace_id=ws AND state_key='timetracker.attendance.v1'));
 SELECT r.value INTO record
 FROM public.module_state_entries e,
  jsonb_array_elements(e.value::jsonb->'records') r
 WHERE e.workspace_id=ws AND e.state_key='timetracker.attendance.v1'
  AND r.value->>'id'=rec;
 IF jsonb_array_length(record->'timeHistory')<>2 THEN
  RAISE EXCEPTION 'FAIL: the second correction did not append: %',record->'timeHistory'; END IF;
 -- A 30-second change must be caught; it is exactly what minute-precision missed.
 IF (record->'timeHistory'->1->>'next')::timestamptz<>'2026-12-14T23:17:30Z'::timestamptz THEN
  RAISE EXCEPTION 'FAIL: seconds-only correction not recorded'; END IF;
 RAISE NOTICE 'Second correction appended, including a 30-second adjustment';

 -- An edit that changes no time records nothing.
 receipt:=public.timetracker_attendance_admin_mutate(board,'edit',ARRAY[rec],
  jsonb_build_object('location','Office-Base Duty'),'Wrong work location selected.',
  (SELECT revision FROM public.module_state_entries
   WHERE workspace_id=ws AND state_key='timetracker.attendance.v1'));
 SELECT r.value INTO record
 FROM public.module_state_entries e,
  jsonb_array_elements(e.value::jsonb->'records') r
 WHERE e.workspace_id=ws AND e.state_key='timetracker.attendance.v1'
  AND r.value->>'id'=rec;
 IF jsonb_array_length(record->'timeHistory')<>2 THEN
  RAISE EXCEPTION 'FAIL: a non-time edit added a correction entry'; END IF;
 RAISE NOTICE 'A location-only edit adds no time-correction entry';

 -- Completing the record records the clock-out as its own correction.
 receipt:=public.timetracker_attendance_admin_mutate(board,'edit',ARRAY[rec],
  jsonb_build_object('clockOutAt','2026-12-15T10:00:00.000Z','status','Completed',
   'clockOutGeo',jsonb_build_object('latitude',10.304580,'longitude',124.008352,'accuracy',25)),
  'Shift closed by HR after the field visit.',
  (SELECT revision FROM public.module_state_entries
   WHERE workspace_id=ws AND state_key='timetracker.attendance.v1'));
 SELECT r.value INTO record
 FROM public.module_state_entries e,
  jsonb_array_elements(e.value::jsonb->'records') r
 WHERE e.workspace_id=ws AND e.state_key='timetracker.attendance.v1'
  AND r.value->>'id'=rec;
 IF jsonb_array_length(record->'timeHistory')<>3
  OR record->'timeHistory'->2->>'field'<>'clockOut' THEN
  RAISE EXCEPTION 'FAIL: clock-out correction not recorded: %',record->'timeHistory'; END IF;
 RAISE NOTICE 'Clock-out corrections are recorded too';

 -- A co-worker sees the correction on the workspace-wide read.
 PERFORM set_config('harness.uid',other::text,true);
 snap:=public.timetracker_shared_read_snapshot(board,NULL);
 SELECT value INTO row_json FROM jsonb_array_elements(snap->'attendance'->'records') value
 WHERE value->>'id'=rec;
 IF row_json IS NULL THEN
  RAISE EXCEPTION 'FAIL: co-worker cannot see the record'; END IF;
 IF jsonb_typeof(row_json->'timeHistory')<>'array'
  OR jsonb_array_length(row_json->'timeHistory')<>3 THEN
  RAISE EXCEPTION 'FAIL: correction hidden from a co-worker: %',row_json->'timeHistory'; END IF;
 IF row_json->'timeHistory'->0->>'reason'<>v_reason
  OR row_json->'timeHistory'->0->>'changedByName'<>'Amalia P. Señagan' THEN
  RAISE EXCEPTION 'FAIL: co-worker sees no reason or editor: %',row_json->'timeHistory'->0; END IF;
 RAISE NOTICE 'Co-worker sees all 3 corrections with the reason and who made them';
END;
$t$;

ROLLBACK;
