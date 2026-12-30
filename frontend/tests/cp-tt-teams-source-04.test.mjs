/** CP-TT-TEAMS-SOURCE-04 — TimeTracker reads departments from Teams and keeps only
 * the per-employee late rule (Regular / Extended / Flexible). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TT_LATE_RULES} from '../apps/TimeTracker/time-tracker-late-policy.js';

test('Standard is shown as Regular; the three rules remain',()=>{
 assert.deepEqual(Object.keys(TT_LATE_RULES),['standard','extended','flexible']);
 assert.equal(TT_LATE_RULES.standard.label,'Regular');
});

test('late rule editor has no "Follow department" and always sends a rule',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.doesNotMatch(app,/Follow department/);
 assert.match(app,/\['standard','Regular — late after 8:00 AM'\]/);
 assert.match(app,/timeTracker\.setLateRule\(boardId,member\.id,value\)/);
 const native=readFileSync('frontend/time-tracker-native.js','utf8');
 assert.match(native,/!\['standard','extended','flexible'\]\.includes\(rule\)\)\s*\n\s*deny\('TimeTracker late rule administration required'\)/);
});

test('Employees no longer edits departments or OJT; it points to Teams',()=>{
 const ui=readFileSync('frontend/apps/TimeTracker/time-tracker-application.js','utf8');
 assert.doesNotMatch(ui,/tt-employees-department-edit|panel\('departments'|panel\('ojt'|renderTimeTrackerOjtAdmin/);
 assert.match(ui,/<a href="#\/workspace\/teams">Manage workspace → Teams<\/a>/);
 assert.match(ui,/const selected='directory';/);
});

test('migration: explicit rules for everyone, no department fallback, department writers revoked',()=>{
 const sql=readFileSync('supabase/migrations/20261230120000_cp_tt_teams_source_04.sql','utf8');
 assert.match(sql,/^BEGIN;/m);assert.match(sql,/^COMMIT;/m);
 assert.match(sql,/private\.tt_department_late_rule\(\(SELECT d\.department FROM private\.tt_employee_departments d/);
 assert.match(sql,/INSERT INTO private\.tt_late_policy_audit/);
 assert.match(sql,/\(SELECT p\.rule FROM private\.tt_late_policies p WHERE p\.workspace_id = p_workspace AND p\.user_id = p_user\),\s*'standard'\);/);
 assert.match(sql,/p_rule IS NULL OR p_rule NOT IN \('standard','extended','flexible'\)/);
 assert.match(sql,/REVOKE EXECUTE ON FUNCTION public\.timetracker_department_catalog_mutate\(uuid,text,uuid,text,bigint,integer\) FROM PUBLIC, anon, authenticated;/);
 assert.match(sql,/REVOKE EXECUTE ON FUNCTION public\.timetracker_employee_department_set\(uuid,uuid,text\) FROM PUBLIC, anon, authenticated;/);
 assert.doesNotMatch(sql,/UPDATE private\.tt_attendance|DELETE FROM private\.tt_attendance|DROP TABLE/i,'filed records are untouched');
});
