/** CP-WS-DIRECTORY-SOURCE-07 — every app reads employees and departments from Teams. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setWorkspaceDirectory,workspaceDepartments,workspaceEmployeeLabel} from '../organization/workspace-directory.js?v=cp-ws-dir-07'; // same instance as the app
import {frtDepartmentChoices,renderFRTDepartmentOptions} from '../frt-request-wizard.js';
import {FRT_DEPARTMENT_OPTIONS} from '../frt-dropdown-config.js';
import {employeeWriteMessage} from '../apps/EmployeeEvaluation/domain/employee-profile.js';
import {isStaffEvaluationExcluded} from '../apps/EmployeeEvaluation/domain/versioned-criteria-candidate.js';

const WS='00000000-0000-4000-8000-000000000001',U='a0000000-0000-4000-8000-000000000001';
const catalog=[{name:'Engineering (iFAB)',kind:'department'},{name:'Engineering (RND)',kind:'department'},
 {name:'Finance & Accounting',kind:'department'},{name:'On-The-Job Training (Intern)',kind:'internship'}];

test('the shared directory carries the Teams department list (no internship)',()=>{
 setWorkspaceDirectory(null);
 assert.deepEqual(workspaceDepartments(),[]);
 setWorkspaceDirectory({workspaceId:WS,people:[{id:U,department:'Engineering (RND)',jobTitle:'R&D Engineer'}],catalog});
 assert.deepEqual(workspaceDepartments(),['Engineering (iFAB)','Engineering (RND)','Finance & Accounting']);
 assert.equal(workspaceEmployeeLabel(U),'R&D Engineer · Engineering (RND)');
 setWorkspaceDirectory(null);
});

test('Fund Tracker asks for a Teams department; the old list is only a fallback',()=>{
 setWorkspaceDirectory(null);
 assert.deepEqual(frtDepartmentChoices(),[...FRT_DEPARTMENT_OPTIONS]);
 setWorkspaceDirectory({workspaceId:WS,people:[],catalog});
 assert.deepEqual(frtDepartmentChoices(),['Engineering (iFAB)','Engineering (RND)','Finance & Accounting']);
 assert.match(renderFRTDepartmentOptions('Engineering (RND)'),/<option value="Engineering \(RND\)" selected>/);
 assert.doesNotMatch(renderFRTDepartmentOptions(),/HR\/Admin|On-The-Job/);
 setWorkspaceDirectory(null);
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/if\(section==='new'\|\|repeating\)\{try\{await loadWorkspacePeople\(\);\}catch/);
});

test('TimeTracker Team has no department list or editor of its own',()=>{
 const team=readFileSync('frontend/time-tracker-team.js','utf8');
 assert.doesNotMatch(team,/TT_TEAM_DEPARTMENTS|'Finance and Accounting'/);
 assert.match(team,/<a class="tt-team-department-edit" href="#\/workspace\/teams"/);
 const app=readFileSync('frontend/app.js','utf8');
 assert.doesNotMatch(app,/case 'tt-team-department-edit'|TT_DEPARTMENTS/);
 assert.doesNotMatch(readFileSync('frontend/time-tracker-native.js','utf8'),/async assignTeamDepartment\(/);
});

test('Employee Evaluation explains Teams-managed fields and keeps its General Administration rule',()=>{
 assert.match(employeeWriteMessage(new Error('EMPLOYEE_EVAL_TEAMS_MANAGED')),/Manage workspace → Teams/);
 assert.equal(isStaffEvaluationExcluded({department:'General Administrator (CEO)'}),true);
 assert.equal(isStaffEvaluationExcluded({department:'Engineering'}),false);
 const personnel=readFileSync('frontend/apps/EmployeeEvaluation/pages/personnel-editor.js','utf8');
 assert.match(personnel,/assign\.disabled=!row\|\|!department\.value\|\|meta\?\.linked===true;/);
});

test('migration: projection of Teams into Evaluation, WorkTracer and Fund Tracker',()=>{
 const sql=readFileSync('supabase/migrations/20261230140000_cp_ws_directory_source_07.sql','utf8');
 assert.match(sql,/^BEGIN;/m);assert.match(sql,/^COMMIT;/m);
 assert.match(sql,/\('Engineering \(iFAB\)', 'ENG'\), \('Engineering \(RND\)', 'ENG'\)/,'both Engineering teams keep the ENG evaluation criteria');
 assert.match(sql,/GROUP BY l\.dda_department_id HAVING count\(\*\) = 1/,'shared groups keep their name');
 assert.match(sql,/RAISE EXCEPTION 'EMPLOYEE_EVAL_TEAMS_MANAGED'/);
 assert.match(sql,/OLD\.auth_user_id IS NOT NULL AND NEW\.auth_user_id IS NOT DISTINCT FROM OLD\.auth_user_id/,'unlinked records and linking stay editable');
 assert.match(sql,/INSERT INTO private\.apsyntra_directory_sync_issues/);
 for(const table of ['private.tt_employee_departments','private.apsyntra_employee_job_titles','public.profiles','private.tt_department_catalog'])
  assert.match(sql,new RegExp('CREATE TRIGGER apsyntra_directory_sync AFTER [A-Z ,_a-z]+ ON '+table.replace('.','\\.')));
 assert.doesNotMatch(sql,/DROP TABLE|DISABLE TRIGGER|DELETE FROM|UPDATE dda\.activity|UPDATE public\.frt_requests|employee_evaluation_evaluations/i,'filed records are untouched');
 assert.match(sql,/REVOKE ALL ON FUNCTION private\.apsyntra_directory_dda_department/);
});
