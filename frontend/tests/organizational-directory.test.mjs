import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseOrganizationalDepartments,buildOrganizationalReference,decorateOrganizationalPeople,currentOrganizationalDepartment} from '../organization/department-directory.js';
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

test('self-context recognition is additive, scoped and distinguishes unassigned from unavailable',()=>{
 const context={user_id:scope.actorId,workspace_id:scope.workspaceId,profile:{status:'active'}};
 assert.equal(currentOrganizationalDepartment(context),null);
 const organization={contract:'apsyntra-self-organization-v1',actorId:scope.actorId,workspaceId:scope.workspaceId,departmentId:id(20),departmentName:'Engineering'};
 assert.deepEqual(currentOrganizationalDepartment({...context,organization}),{id:id(20),name:'Engineering'});
 assert.deepEqual(currentOrganizationalDepartment({...context,organization:{...organization,departmentId:null,departmentName:null}}),{id:null,name:null});
 for(const invalid of [{...organization,actorId:id(9)},{...organization,workspaceId:id(9)},{...organization,departmentId:null}])
  assert.equal(currentOrganizationalDepartment({...context,organization:invalid}),null);
});
test('Employee Evaluation personnel uses exact registered account links and preserves recorded department',async()=>{
 const {createEmployeeEvaluationRepository}=await import('../apps/EmployeeEvaluation/services/repository.js');
 const actor={id:'ee-admin',workspace_id:scope.workspaceId,name:'Fixture admin',role:'admin',active:true,revision:1,department:'Legacy A'};
 const staff={id:'ee-staff',workspace_id:scope.workspaceId,name:'Fixture staff',role:'employee',active:true,revision:1,department:'Local finance unit'};
 let reference=buildOrganizationalReference(teams,raw,scope),reads=0;
 const original={contract:'cp-ee-personnel-v1',workspaceId:scope.workspaceId,employees:[{id:actor.id,linked:true,revision:1,departmentId:'local'},{id:staff.id,linked:true,revision:1,departmentId:'local'}],departments:[{id:'local',name:'Local finance unit'}],personnel:[{personId:id(4),name:'Fixture staff',email:'b@example.invalid',department:'Local finance unit',departmentId:'local',linkedEmployeeId:staff.id}]};
 const auth={isSignedIn:true,userId:scope.actorId};
 const api={rpc:async name=>{
  if(name==='employee_evaluation_my_snapshot')return {schemaVersion:2,employee:actor,evaluations:[]};
  if(name==='employee_evaluation_management_snapshot')return {schemaVersion:2,actor,employees:[actor,staff],evaluations:[],settings:{}};
  if(name==='employee_evaluation_personnel_snapshot_v1')return structuredClone(original);
  throw Error('Unexpected RPC');
 }};
 const repository=createEmployeeEvaluationRepository({auth,api,workspaceId:scope.workspaceId,loadOrganization:async()=>{reads++;return reference;}});
 const loaded=await repository.load();assert.equal(loaded.employees[1].organizationalDepartment,'Finance');const decorated=await repository.loadPersonnel();
 assert.equal(decorated.personnel[0].department,'Local finance unit');assert.equal(decorated.personnel[0].organizationalDepartment,'Finance');
 assert.equal(decorated.employees[1].organizationalDepartment,'Finance');assert.equal(decorated.employees[0].organizationalDepartment,undefined);
 assert.equal(original.personnel[0].organizationalDepartment,undefined);
 reference=null;const unavailable=await repository.loadPersonnel();
 assert.equal(unavailable.organizationalReferenceReady,false);assert.equal(unavailable.personnel[0].organizationalDepartment,undefined);assert.equal(reads,3);
});
test('DDA management recognition never changes reporting groups, historical records or ordinary roster',async()=>{
 const {createActivityRepository}=await import('../apps/DailyDepartmentActivity/activity-repository.js');
 const {renderActivityScreen}=await import('../apps/DailyDepartmentActivity/activity-screen.js');
 const directory={departments:[{id:'local',name:'Reporting unit'}],people:[{id:id(4),name:'Fixture staff',departmentId:'local'}],unassigned:[{id:id(5),name:'Unassigned person'}]};
 const record={id:'task1',personId:id(4),departmentId:'local',date:'2026-12-01',status:'Completed',title:'History',details:'',categoryId:null};
 let snapshot={workspaceId:scope.workspaceId,revision:1,directory,categories:[],records:[record]},reads=0;
 const storage={length:0,key:()=>null,getItem:()=>null};
 const repo=createActivityRepository({auth:{isSignedIn:true,userId:scope.actorId},api:{rpc:async()=>structuredClone(snapshot)},workspaceId:scope.workspaceId,storage,loadOrganization:async()=>{reads++;return buildOrganizationalReference(teams,raw,scope);}});
 const loaded=await repo.load(scope.workspaceId);
 assert.equal(loaded.directory.people[0].departmentId,'local');
 assert.equal(loaded.directory.people[0].organizationalDepartment,'Finance');
 assert.equal(loaded.directory.unassigned[0].organizationalDepartment,null);
 assert.deepEqual(loaded.records,[record]);assert.equal(loaded.directory.people.length,1);
 const html=renderActivityScreen({snapshot:loaded,records:loaded.records,filters:{date:'2026-12-01',departmentId:'',personId:'',status:'',categoryId:'',query:''},fields:{},view:'organization'});
 assert.match(html,/Teams department: Finance/);assert.match(html,/Teams department: Unassigned/);
 const {unassigned,...ordinary}=directory;snapshot={...snapshot,directory:ordinary};
 const restricted=await repo.load(scope.workspaceId);
 assert.equal(reads,1);assert.equal(restricted.directory.people[0].organizationalDepartment,undefined);
});

test('global account menu shows only confirmed self metadata and escapes department labels',async()=>{
 const {accountMenuMarkup}=await import('../shell-navigation.js');
 const base={name:'Fixture',email:'test@example.invalid',workspace:'Work Management',theme:'light'};
 const absent=accountMenuMarkup(base);
 assert.match(absent,/data-account-department-row hidden/);
 assert.doesNotMatch(absent,/data-account-department-row class=/);
 const shown=accountMenuMarkup({...base,department:'Engineering & Logistics'});
 assert.match(shown,/data-account-department-row class="aps-account-workspace"/);
 assert.match(shown,/Engineering &amp; Logistics/);
});
