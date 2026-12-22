import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const migration=readFileSync('supabase/migrations/20261116084228_cp_tt_attendance_admin_record_management_01.sql','utf8');
const app=readFileSync('frontend/app.js','utf8');
const native=readFileSync('frontend/time-tracker-native.js','utf8');
const log=readFileSync('frontend/time-tracker-log.js','utf8');

test('admin record RPCs require the existing signed TimeTracker scope and exact System Admin role',()=>{
 assert.match(migration,/public\.timetracker_ot_require_scope\(p_board_id\)/);
 assert.match(migration,/public\.module_role_for\('time-tracker',v_actor\)/);
 assert.equal((migration.match(/v_role IS DISTINCT FROM 'System Admin'/g)||[]).length,2);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.timetracker_attendance_admin_snapshot/);
 assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.timetracker_attendance_admin_mutate/);
 assert.match(migration,/REVOKE ALL ON FUNCTION public\.timetracker_attendance_admin_mutate[^;]+FROM PUBLIC, anon/);
});

test('admin mutation uses locked authoritative attendance state and optimistic revision conflict detection',()=>{
 assert.match(migration,/FOR UPDATE;/);
 assert.match(migration,/v_current_revision<>p_expected_revision/);
 assert.match(migration,/module_state_invariants_valid\('time-tracker','timetracker\.attendance\.v1'/);
 assert.match(migration,/timetracker\.attendance\.v1\.backup/);
 assert.match(migration,/revision=revision\+1/);
});

test('administrative before/after evidence is private, RLS-enabled and immutable',()=>{
 assert.match(migration,/CREATE TABLE private\.tt_attendance_admin_audit/);
 assert.match(migration,/ALTER TABLE private\.tt_attendance_admin_audit ENABLE ROW LEVEL SECURITY/);
 assert.match(migration,/REVOKE ALL ON TABLE private\.tt_attendance_admin_audit FROM PUBLIC, anon, authenticated/);
 assert.match(migration,/BEFORE UPDATE OR DELETE ON private\.tt_attendance_admin_audit/);
 assert.match(migration,/before_records,after_records,reason,committed_at/);
 assert.doesNotMatch(migration,/CREATE TABLE public\./);
});

test('edits reconcile attendance board projection, typed values and credited duration atomically',()=>{
 assert.match(migration,/private\.tt_attendance_admin_sync_projection/);
 assert.match(migration,/UPDATE private\.tt_attendance_board_projection SET/);
 assert.match(migration,/UPDATE public\.work_board_items SET status/);
 assert.match(migration,/INSERT INTO public\.work_board_item_values/);
 assert.match(migration,/creditedMsOverride/);
 assert.match(migration,/administrative-correction/);
});

test('individual and bulk deletion remove selected source records and linked projection items',()=>{
 assert.match(migration,/p_action IN \('delete','bulk-delete'\)/);
 assert.match(migration,/WHERE NOT \(r\.value->>'id'=ANY\(p_record_ids\)\)/);
 assert.match(migration,/DELETE FROM private\.tt_attendance_board_projection/);
 assert.match(migration,/DELETE FROM public\.work_board_items/);
 assert.match(migration,/INSERT INTO private\.tt_attendance_admin_audit/);
});

test('Log management UI is gated to System Admin and keeps mutations on signed RPCs',()=>{
 assert.match(app,/state\.ttAttendance\?\.access\?\.moduleRole==='System Admin'/);
 assert.match(app,/adminDirectory:state\.ttLogAdminEditor\?\.directory\|\|state\.ttAttendance\?\.access\?\.overviewDirectory/);
 const dedicatedRender=app.slice(app.indexOf('function renderTimeTrackerApplication()'),app.indexOf('function renderTimeTrackerRouteUnavailable()'));
 assert.match(dedicatedRender,/adminFullAccess:state\.ttAttendance\?\.access\?\.moduleRole==='System Admin'/);
 assert.match(dedicatedRender,/adminEditor:state\.ttLogAdminEditor/);
 assert.match(dedicatedRender,/adminSelectedIds:state\.ttLogSelectedIds/);
 assert.match(app,/timeTrackerAdminLogReady\(\)/);
 assert.match(app,/deleteTimeTrackerAdminRecords/);
 assert.match(app,/confirmTimeTrackerAdminDeletion/);
 assert.match(app,/tt-log-admin-delete-confirm/);
 assert.doesNotMatch(app,/window\.confirm\(message\)/);
 assert.match(native,/timetracker_attendance_admin_snapshot/);
 assert.match(native,/timetracker_attendance_admin_mutate/);
 assert.match(native,/retryUnauthorized:false/);
 assert.match(log,/System Admin record management/);
 assert.match(log,/data-action=\"tt-log-admin-edit\"/);
 assert.match(log,/renderTimeTrackerAdminDeleteDialog/);
});

test('forward migration grants only IT time editing, requires reason, and retains immutable audit',()=>{
 const forward=readFileSync(
  'supabase/migrations/20261120120000_cp_tt_employee_departments_and_time_corrections.sql','utf8'
 );
 assert.match(forward,/v_role NOT IN \('System Admin','IT Administrator'\)/);
 assert.match(forward,/v_role='IT Administrator'/);
 assert.match(forward,/IT Administrators correct recorded times, not location evidence/);
 assert.match(forward,/INTO v_records/);
 assert.match(forward,/FROM pg_catalog\.jsonb_array_elements\(v_records\)/);

 assert.match(forward,/p_action IS DISTINCT FROM 'edit'/);
 assert.match(forward,/k NOT IN \('clockInAt','clockOutAt'\)/);
 assert.match(forward,/reason of at least 10 characters/);
 assert.match(forward,/INSERT INTO private\.tt_attendance_admin_audit/);
 assert.match(forward,/v_current_revision<>p_expected_revision/);
 assert.match(forward,/public\.timetracker_employee_department_directory_snapshot/);
 assert.match(forward,/public\.timetracker_ot_require_scope\(p_board_id\)/);
});

test('attendance record edits validate department against the live workspace catalog',()=>{
 const catalogForward=readFileSync(
  'supabase/migrations/20261202010000_cp_tt_admin_department_catalog_validation.sql','utf8'
 );
 assert.match(catalogForward,/CREATE OR REPLACE FUNCTION private\.tt_attendance_admin_apply_patch/);
 assert.match(catalogForward,/PERFORM private\.tt_department_catalog_init\(p_workspace\)/);
 assert.match(catalogForward,/FROM private\.tt_department_catalog c/);
 assert.match(catalogForward,/WHERE c\.workspace_id=p_workspace AND c\.name=v_department/);
 assert.doesNotMatch(catalogForward,/v_department NOT IN\s*\(/);
 assert.match(catalogForward,/REVOKE ALL ON FUNCTION private\.tt_attendance_admin_apply_patch\(jsonb,jsonb,uuid,uuid\)/);
 assert.match(catalogForward,/Selected employee is not active in this TimeTracker workspace/);
 assert.match(catalogForward,/Attendance work location is invalid/);
});

test('new forward migration makes the correction note optional while preserving audit and scope',()=>{
 const forward=readFileSync(
  'supabase/migrations/20261120183000_cp_tt_optional_attendance_correction_note.sql','utf8'
 );
 assert.match(forward,/CREATE OR REPLACE FUNCTION public\.timetracker_attendance_admin_mutate/);
 assert.match(forward,/v_role='IT Administrator'/);
 assert.match(forward,/k NOT IN \('clockInAt','clockOutAt'\)/);
 assert.match(forward,/v_current_revision<>p_expected_revision/);
 assert.match(forward,/FOR UPDATE;/);
 assert.match(forward,/INSERT INTO private\.tt_attendance_admin_audit/);
 assert.match(forward,/before_records,after_records,reason,committed_at/);
 assert.match(forward,/Attendance correction reason exceeds 500 characters/);
 assert.doesNotMatch(forward,/Time correction requires a reason of at least 10 characters/);
});


test('revision conflicts invalidate the captured editor revision and suppress repeat RPC submissions',()=>{
 const start=app.indexOf('async function saveTimeTrackerAdminEditor(form)');
 const end=app.indexOf('function deleteTimeTrackerAdminRecords',start);
 assert.ok(start>=0&&end>start);
 const save=app.slice(start,end);
 assert.match(save,/if\(editor\.stale===true\)/);
 assert.match(save,/if\(state\.ttLogAdminEditor===editor\)state\.ttLogAdminEditor\.stale=true/);
 assert.ok(save.indexOf('if(editor.stale===true)')<save.indexOf('form.reportValidity()'));
 assert.ok(save.indexOf('if(editor.stale===true)')<save.indexOf('timeTracker.mutateAttendanceRecords'));
});


test('CP-DB-CPU-19A returns non-aborting 409 conflicts before row locking and retains the locked CAS',()=>{
 const migration=readFileSync('supabase/migrations/20261209085646_cp_db_cpu_19a_attendance_revision_conflict_prelock.sql','utf8');
 const start=migration.indexOf('v_new text := $new$'),end=migration.indexOf('$new$;',start);
 assert.ok(start>=0&&end>start);
 const replacement=migration.slice(start,end);
 assert.ok(replacement.indexOf('SELECT e.revision INTO v_current_revision')<replacement.indexOf('FOR UPDATE;'));
 assert.equal((replacement.match(/pg_catalog\.set_config\('response\.status','409',true\)/g)||[]).length,2);
 assert.equal((replacement.match(/TT_ATTENDANCE_REVISION_CONFLICT/g)||[]).length,2);
 assert.match(migration,/v_matches<>1/);
 assert.match(migration,/TT_ATTENDANCE_REVISION_CONFLICT expected %/);
 assert.match(migration,/authenticated=X\/postgres/);
 assert.match(migration,/has_function_privilege\('anon',v_function,'EXECUTE'\)/);
});

test('structured attendance conflict codes invalidate both editor and deletion flows',()=>{
 const saveStart=app.indexOf('async function saveTimeTrackerAdminEditor(form)');
 const deleteStart=app.indexOf('async function confirmTimeTrackerAdminDeletion');
 const gpsStart=app.indexOf('/** Privileged attendance Log GPS',deleteStart);
 assert.ok(saveStart>=0&&deleteStart>saveStart&&gpsStart>deleteStart);
 const save=app.slice(saveStart,app.indexOf('function deleteTimeTrackerAdminRecords',saveStart));
 const deletion=app.slice(deleteStart,gpsStart);
 assert.match(save,/err\?\.code==='TT_ATTENDANCE_REVISION_CONFLICT'/);
 assert.match(deletion,/err\?\.code==='TT_ATTENDANCE_REVISION_CONFLICT'/);
});

test('CP-PLATFORM-AUTO-REFRESH-01B.6 cache-busts the app and TimeTracker native module',()=>{
 const index=readFileSync('index.html','utf8');
 // Later releases append their own token, so the pin may carry a suffix.
 assert.match(app,/from '\.\/time-tracker-native\.js\?v=cp-platform-auto-refresh-01b6-20261216-cp-tt-ot-performance-01a-cp-tt-clockout-confirm-01-20261217[^']*'/);
 assert.match(index,/frontend\/app\.js\?v=[^"]*cp-platform-auto-refresh-01b6-20261216[^"]*cp-tt-ot-performance-01a/);
});
