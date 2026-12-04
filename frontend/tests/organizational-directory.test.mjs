import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseOrganizationalDepartments,buildOrganizationalReference,decorateOrganizationalPeople} from '../organization/department-directory.js';
import {withDepartmentReferences,validateOrganizationalTeamsSnapshot} from '../teams/teams-client.js';
import {projectTimeTrackerEmployeeDepartments} from '../apps/TimeTracker/time-tracker-application.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={workspaceId:id(1),actorId:id(2),boardId:id(3)};
const people=[{userId:id(2),name:'Actor',email:'a@example.invalid'},{userId:id(4),name:'Other employee',email:'b@example.invalid'},{userId:id(5),name:'Unassigned',email:'c@example.invalid'}];
const raw={contract:'tt-department-directory-1',...scope,assignments:[{userId:id(2),department:'Engineering'},{userId:id(4),department:'Finance'}]};
const teams=validateOrganizationalTeamsSnapshot({contract:'apsyntra-organizational-teams-v1',workspaceId:scope.workspaceId,actorId:scope.actorId,revision:0,teams:[],members:[],directory:people},scope);
test('one signed assignment source, full Teams roster and module subset remain distinct',()=>{
 const directory={scope:'SIGNED_TIMETRACKER_EMPLOYEES',userId:scope.actorId,workspaceId:scope.workspaceId,boardId:scope.boardId,members:[{id:id(2),name:'Actor',role:'System Admin'}]};
 const projected=projectTimeTrackerEmployeeDepartments(directory,raw);
 assert.equal(projected.members.length,1);assert.equal(projected.members[0].department,'Engineering');
 const enriched=withDepartmentReferences(teams,{boardId:scope.boardId,data:raw});
 assert.deepEqual(enriched.directory.map(p=>p.department),['Engineering','Finance',null]);
 assert.equal(enriched.directory[1].canAssignDepartment,false);
 const ref=buildOrganizationalReference(teams,raw,scope);
 assert.deepEqual([...ref.people.values()],['Engineering','Finance',null]);
});
test('strict signed scope and duplicate detection even for users outside a module roster',()=>{
 for(const input of [{...raw,actorId:id(8)},{...raw,boardId:id(8)},{...raw,workspaceId:id(8)},
  {...raw,assignments:[...raw.assignments,raw.assignments[1]]},
  {...raw,assignments:[{userId:id(4),department:'  Finance'}]}])
  assert.throws(()=>parseOrganizationalDepartments(input,scope),/Signed organizational/);
 assert.throws(()=>buildOrganizationalReference(teams,{...raw,assignments:[...raw.assignments,{userId:id(9),department:'Engineering'}]},scope),/roster changed/);
});
test('application projections preserve reporting IDs, transaction fields and roster membership',()=>{
 const ref=buildOrganizationalReference(teams,raw,scope);
 const rows=[{personId:id(4),department:'Cost center A',departmentId:'finance-unit'},{personId:id(5),department:'Local reporting'},{personId:id(9),department:'Former employee'}];
 const projected=decorateOrganizationalPeople(rows,ref,{...scope,idKey:'personId'});
 assert.deepEqual(projected,[{...rows[0],organizationalDepartment:'Finance'},{...rows[1],organizationalDepartment:null},rows[2]]);
 assert.equal(Object.hasOwn(rows[0],'organizationalDepartment'),false);
 assert.equal(decorateOrganizationalPeople(rows,ref,{...scope,workspaceId:id(9),idKey:'personId'}),rows);
 assert.equal(decorateOrganizationalPeople(rows,null,{...scope,idKey:'personId'}),rows);
});
test('Teams uses complete reference and app consumers share existing signed reads without new permissions',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.ok(app.includes('data:management.departmentReference'));
 assert.doesNotMatch(app,/assignments:management\.employees\.members\.filter/);
 assert.match(app,/db\.rpc\('apsyntra_org_teams_snapshot'/);
 assert.match(app,/db\.rpc\('timetracker_employee_department_directory_snapshot'/);
 assert.equal((app.match(/loadOrganization:loadOrganizationalReference/g)||[]).length,2);
 const ee=readFileSync('frontend/apps/EmployeeEvaluation/services/repository.js','utf8');
 const dda=readFileSync('frontend/apps/DailyDepartmentActivity/activity-repository.js','utf8');
 assert.ok(ee.includes("idKey:'personId'"));assert.ok(dda.includes("idKey:'id'"));
});
