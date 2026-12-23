import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync('frontend/app.js','utf8');
const styles=readFileSync('frontend/apps/TimeTracker/time-tracker-refined.css','utf8');

test('Employees entry keeps signed role guard and uses a targeted directory refresh on warm entry',()=>{
 const entry=app.slice(app.indexOf("async function selectTimeTrackerView("),app.indexOf("async function onRoute()"));
 assert.ok(entry.indexOf("if(next==='employees'&&!canViewTimeTrackerEmployees(state.ttAttendance.access))return;")<entry.indexOf('state.ttView=next;'));
 assert.match(entry,/state\.ttEmployeesTab==='directory'&&state\.ttAttendance\?\.access\?\.employees&&/);
 assert.match(entry,/timeTrackerEmployeeDirectoryRefreshReady\(\)&&!ttEmployeeDirectoryInFlight/);
 assert.match(entry,/void refreshTimeTrackerEmployeeDirectory\(\{onEntry:true\}\)/);
 assert.match(entry,/else await loadTimeTracker\(\)/);
 const refresh=app.slice(app.indexOf('async function refreshTimeTrackerEmployeeDirectory('),app.indexOf('function maintainTimeTrackerClock('));
 assert.match(refresh,/await timeTracker\.employeeDirectory\(boardId\)/);
 assert.match(refresh,/if\(!stillCurrent\(\)\)return;/);
 assert.match(refresh,/fresh\.moduleRole!==before\.access\.moduleRole/);
 assert.match(refresh,/if\(onEntry&&stillCurrent\(\)\)await loadTimeTracker\(route\)/);
});

test('Employees layout is scoped to its page and supports a single-column mobile toolbar',()=>{
 const rules=styles.slice(styles.indexOf('/* Employees fills the signed TimeTracker content area'));
 assert.match(rules,/\.tt-application\[data-tt-view="employees"\]/);
 assert.match(rules,/width:100%;max-width:none;min-width:0/);
 assert.match(rules,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(rules,/max-height:none;min-width:0/);
 assert.match(rules,/@media\(max-width:620px\)/);
 assert.match(rules,/grid-template-columns:minmax\(0,1fr\);/);
});
