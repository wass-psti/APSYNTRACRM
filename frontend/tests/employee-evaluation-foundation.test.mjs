import test from 'node:test';
import assert from 'node:assert/strict';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspace_id} from '../workspace-identity.js';
import {createEmployeeEvaluationRepository} from '../apps/EmployeeEvaluation/services/repository.js';
import {directoryMetrics,filterEmployees,employeeHistory,departmentFilterValue,departmentFilterId} from '../apps/EmployeeEvaluation/domain/directory.js';
import {createEmployeeEvaluationHostSync} from '../employee-evaluation-host.js';
import {workspaceApplicationsForNavigation,workspaceApplicationRouteAccess} from '../workspace-application-routing.js';
import {WORK_MANAGEMENT_BOARD_IDS} from '../workspace-application-ownership.js';
import {sidebarActiveRoute} from '../sidebar-active-route.js';
import {nativeRoleModuleForApplication} from '../native-access-policy.js';
import {readFileSync} from 'node:fs';
const employee={id:'e1',workspace_id,name:'Fixture Admin',role:'admin',active:true,department:'engineering'};
const second={id:'e2',workspace_id,name:'Fixture Staff',role:'employee',active:true,department:'finance'};
const record={id:'r1',workspace_id,employee_id:'e2',created_at:'2026-01-01T00:00:00Z',status:'Submitted',overall_score:4.5};
function fixture(overrides={}){
  const auth={isSignedIn:true,userId:'fixture-user'};
  const calls=[];
  const api={async rpc(name,args){calls.push([name,args]);return name.endsWith('my_snapshot')?
    {schemaVersion:2,employee,evaluations:[]}:
    {schemaVersion:2,actor:employee,employees:[employee,second],evaluations:[record],settings:{}};}};
  return {auth,api,calls,workspaceId:workspace_id,...overrides};
}
test('signed reads use only deployed zero-argument snapshots; empty settings remain unknown',async()=>{
 const context=fixture();const snapshot=await createEmployeeEvaluationRepository(context).load();
 assert.equal(snapshot.scope,'management');assert.equal(snapshot.settings,null);
 assert.deepEqual(context.calls,[['employee_evaluation_my_snapshot',{}],['employee_evaluation_management_snapshot',{}]]);
 assert.equal(directoryMetrics(snapshot).legacyEvaluated,1);
 assert.equal(filterEmployees(snapshot,'fixture','finance')[0].id,'e2');
 assert.equal(employeeHistory(snapshot,'e2')[0].overall_score,4.5);
});
test('personal role never requests management data',async()=>{
 const context=fixture();let count=0;
 context.api.rpc=async()=>{count++;return {schemaVersion:2,employee:second,evaluations:[record]};};
 const snapshot=await createEmployeeEvaluationRepository(context).load();
 assert.equal(snapshot.scope,'personal');assert.equal(count,1);assert.deepEqual(snapshot.employees,[second]);
});
test('foreign workspace or failed management does not fall back to fixtures',async()=>{
 assert.throws(()=>createEmployeeEvaluationRepository(fixture({workspaceId:'foreign'})));
 const context=fixture();context.api.rpc=async()=>({schemaVersion:2,employee:{...employee,workspace_id:'foreign'},evaluations:[]});
 await assert.rejects(createEmployeeEvaluationRepository(context).load(),/Invalid employee/);
 context.api.rpc=async name=>{if(name.endsWith('management_snapshot'))throw Error('Denied');return {schemaVersion:2,employee,evaluations:[]};};
 await assert.rejects(createEmployeeEvaluationRepository(context).load(),/Denied/);
});
test('session change discards in-flight response',async()=>{
 const context=fixture();context.api.rpc=async()=>{context.auth.userId='changed';return {schemaVersion:2,employee,evaluations:[]};};
 await assert.rejects(createEmployeeEvaluationRepository(context).load(),/Session changed/);
});
test('zero history and inactive employees are not invented or counted',()=>{
 const snapshot={employees:[employee,{...second,active:false}],evaluations:[]};
 assert.equal(directoryMetrics(snapshot).employees,1);assert.equal(directoryMetrics(snapshot).legacyEvaluated,0);
 assert.equal(filterEmployees(snapshot,'','finance').length,0);
});
test('candidate host cancels stale imports and disposes mounted application',async()=>{
 let resolve,mounts=0,disposals=0;
 const pending=new Promise(done=>{resolve=done;});
 const sync=createEmployeeEvaluationHostSync({load:()=>pending});
 const context={...fixture(),userId:'fixture-user',container:{isConnected:true,textContent:''}};
 const first=sync(context);await sync();
 resolve({mountEmployeeEvaluationApplication(){mounts++;return {ready:Promise.resolve(true),dispose(){disposals++;}};}});
 assert.equal(await first,false);assert.equal(mounts,0);
 assert.equal(await sync(context),true);await sync();assert.equal(disposals,1);
});
test('candidate native route preserves the canonical board dependency, ownership and role module',()=>{
 const boardId=WORK_MANAGEMENT_BOARD_IDS.evaluation;
 const nav=workspaceApplicationsForNavigation(workspace_id,[{id:boardId}]);
 assert.equal(nav.filter(row=>row.id==='evaluation').length,1);
 assert.equal(nav.find(row=>row.id==='evaluation').href,'#/employee-evaluation');
 assert.equal(workspaceApplicationsForNavigation(workspace_id,[]).some(row=>row.id==='evaluation'),false);
 const foreign='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 assert.equal(workspaceApplicationsForNavigation(foreign,[{id:boardId}]).length,0);
 for(const route of ['#/employee-evaluation','#/boards/'+boardId,'#/boards/'+boardId+'/native/evaluation/record']){
   const access=workspaceApplicationRouteAccess(route,workspace_id);
   assert.equal(access.allowed,true);
   assert.equal(access.application.boardId,boardId);
   assert.equal(nativeRoleModuleForApplication(access.application),'employee-eval');
   assert.equal(workspaceApplicationRouteAccess(route,foreign).allowed,false);
   assert.equal(sidebarActiveRoute(route,{employeeEvaluationBoardId:boardId}),'employee-evaluation');
 }
 const app=readFileSync('frontend/app.js','utf8');
 assert.ok(app.indexOf('const applicationRoute=workspaceApplicationRouteAccess')<app.indexOf('if(parts[0]===EMPLOYEE_EVALUATION_SECTION)'));
 assert.match(app,/nativeRoleModuleForMountedRoute\(state,route\.application,location\.hash\)/);
 const roleTabs=readFileSync('frontend/application-role-tabs.js','utf8');
 assert.match(roleTabs,/moduleId==='employee-eval'&&state\?\.view===EMPLOYEE_EVALUATION_SECTION/);
 assert.match(app,/parts\[1\]===WORK_MANAGEMENT_BOARD_IDS\.evaluation&&!parts\[2\]/);
 assert.match(app,/preserveContent:unchangedBackground\|\|stableRegistry\|\|preserveDda\|\|preserveToolTraceability\|\|preserveEmployeeEvaluation/);
});
test('all actual department values reconcile with employee count, including nonstandard and unassigned',()=>{
 const rows=[{...employee,department:'Engineering'},{...second,department:'QA ONLY'},
  {...second,id:'e3',department:null},{...second,id:'e4',department:' finance '}];
 const snapshot={employees:rows,evaluations:[]};
 const metrics=directoryMetrics(snapshot);
 assert.equal(metrics.employees,4);
 assert.equal(metrics.departments.reduce((sum,d)=>sum+d.count,0),4);
 assert.equal(metrics.engineering,1);
 assert.equal(metrics.departments.find(d=>d.id==='QA ONLY').count,1);
 assert.deepEqual(filterEmployees(snapshot,'',departmentFilterId(departmentFilterValue('QA ONLY'))).map(e=>e.id),['e2']);
 assert.deepEqual(filterEmployees(snapshot,'',departmentFilterId(departmentFilterValue(null))).map(e=>e.id),['e3']);
 assert.deepEqual(filterEmployees(snapshot,'','finance').map(e=>e.id),['e4']);
});

test('supervisor team excludes self while personal history remains available',async()=>{
 const supervisor={...employee,role:'supervisor'};
 const subordinate={...second,supervisor_id:supervisor.id};
 const own={...record,id:'own',employee_id:supervisor.id};
 const context=fixture();
 context.api.rpc=async name=>name.endsWith('my_snapshot')?
   {schemaVersion:2,employee:supervisor,evaluations:[own]}:
   {schemaVersion:2,actor:supervisor,employees:[supervisor,subordinate],evaluations:[record],settings:{}};
 const snapshot=await createEmployeeEvaluationRepository(context).load();
 assert.equal(snapshot.scope,'team');
 assert.equal(directoryMetrics(snapshot).employees,1);
 assert.deepEqual(filterEmployees(snapshot).map(row=>row.id),[subordinate.id]);
 assert.equal(employeeHistory(snapshot,supervisor.id)[0].id,'own');
 assert.equal(directoryMetrics({...snapshot,employees:[supervisor]}).employees,0);
});

test('directory writes use existing RPCs, revision and narrow fields',async()=>{
 const context=fixture(),actor={...employee,revision:1},staff={...second,revision:3},calls=[];
 context.api.rpc=async(name,args,options)=>{
  calls.push({name,args,options});
  if(name.endsWith('my_snapshot'))return {schemaVersion:2,employee:actor,evaluations:[]};
  if(name.endsWith('management_snapshot'))return {schemaVersion:2,actor,employees:[actor,staff],evaluations:[],settings:{}};
  return name.endsWith('create_employee')?{...staff,id:'new',revision:1}:{...staff,revision:4};
 };
 const repo=createEmployeeEvaluationRepository(context);
 const values={name:' Fixture Staff ',employeeCode:'CODE',email:'staff@example.invalid',jobTitle:'Engineer',department:'Engineering',supervisorId:actor.id,active:true,role:'admin',auth_user_id:'foreign'};
 await assert.rejects(repo.save(null,values),/Refresh/);
 await repo.load();await repo.save(null,values);
 assert.deepEqual(calls.at(-1).args,{p_input:{name:'Fixture Staff',employeeCode:'CODE',email:'staff@example.invalid',jobTitle:'Engineer',department:'Engineering',supervisorId:actor.id,active:true,role:'employee'}});
 assert.equal(calls.at(-1).options.retryUnauthorized,false);
 await assert.rejects(repo.save(null,values),/Refresh/);
 await repo.load();await repo.save(staff,values);
 assert.deepEqual(calls.at(-1).args,{p_id:staff.id,p_patch:{revision:3,jobTitle:'Engineer',department:'Engineering',supervisorId:actor.id}});
});
test('inactive directory filtering is management only and metrics remain active-only',()=>{
 const snapshot={scope:'management',actor:employee,employees:[employee,{...second,active:false}],evaluations:[]};
 assert.equal(filterEmployees(snapshot,'','','inactive').length,1);
 assert.equal(filterEmployees(snapshot,'','','all').length,2);
 assert.equal(directoryMetrics(snapshot).employees,1);
 assert.equal(filterEmployees({...snapshot,scope:'personal'},'','','all').length,1);
});

test('ordinary employee and supervisor cannot invoke directory write methods',async()=>{
 for(const role of ['employee','supervisor']){
  const actor={...employee,role,revision:1};const context=fixture();let writes=0;
  context.api.rpc=async name=>{
   if(name.endsWith('my_snapshot'))return {schemaVersion:2,employee:actor,evaluations:[]};
   if(name.endsWith('management_snapshot'))return {schemaVersion:2,actor,employees:[actor],evaluations:[],settings:{}};
   writes++;throw Error('Unexpected write');
  };
  const repo=createEmployeeEvaluationRepository(context);await repo.load();
  await assert.rejects(repo.save(null,{name:'Synthetic',active:true}),/Refresh/);assert.equal(writes,0);
 }
});
test('duplicate supervisor descendants and stale or failed writes are not retried',async()=>{
 const {supervisorOptions}=await import('../apps/EmployeeEvaluation/domain/employee-profile.js');
 const descendants=[{...employee,revision:1},{...second,role:'supervisor',supervisor_id:employee.id},{...second,id:'e3',role:'supervisor',supervisor_id:'e2'},{...employee,id:'e4'}];
 assert.deepEqual(supervisorOptions(descendants,employee.id).map(row=>row.id),['e4']);
 const context=fixture();const actor={...employee,revision:1};let writes=0;
 context.api.rpc=async name=>{
  if(name.endsWith('my_snapshot'))return {schemaVersion:2,employee:actor,evaluations:[]};
  if(name.endsWith('management_snapshot'))return {schemaVersion:2,actor,employees:[actor],evaluations:[],settings:{}};
  writes++;throw Object.assign(Error('Unconfirmed write'),{mayHaveCommitted:true});
 };
 const repo=createEmployeeEvaluationRepository(context);await repo.load();
 const values={name:'Changed',active:true,department:'engineering'};
 await assert.rejects(repo.save({...actor,revision:0},values),/REVISION_CONFLICT/);
 assert.equal(writes,0);await assert.rejects(repo.save(actor,values),/Unconfirmed/);
 await assert.rejects(repo.save(actor,values),/Refresh/);assert.equal(writes,1);
});

test('canonical personnel operations require explicit selection, current revisions and fresh readback',async()=>{
 const context=fixture(),actor={...employee,revision:1},staff={...second,revision:3},calls=[];
 const directory={contract:'cp-ee-personnel-v1',workspaceId:workspace_id,
 employees:[{id:actor.id,linked:true,revision:1,departmentId:null},{id:staff.id,linked:false,revision:3,departmentId:null}],
 departments:[{id:'ENG',name:'Engineering',parentId:null,short:'ENG'}],
 personnel:[{personId:'p1',name:'Fixture Staff',email:'staff@example.invalid',departmentId:'ENG',matchingUnlinkedEmployeeId:staff.id},
 {personId:'p2',name:'Already enrolled',email:'admin@example.invalid',departmentId:'ENG',linkedEmployeeId:actor.id}]};
 context.api.rpc=async(name,args,options)=>{
  calls.push({name,args,options});
  if(name.endsWith('my_snapshot'))return {schemaVersion:2,employee:actor,evaluations:[]};
  if(name.endsWith('management_snapshot'))return {schemaVersion:2,actor,employees:[actor,staff],evaluations:[],settings:{}};
  if(name==='employee_evaluation_personnel_snapshot_v1')return structuredClone(directory);
  if(name==='employee_evaluation_link_personnel_v1')return {...staff,revision:4,linked:true};
  if(name==='employee_evaluation_assign_department_v1')return {...staff,revision:4,dda_department_id:'ENG',department:'Engineering'};
  if(name==='employee_evaluation_linked_lifecycle_v1')return {...actor,revision:2,active:false};
  throw Error('Unexpected RPC');
 };
 const repo=createEmployeeEvaluationRepository(context);
 await repo.load();assert.throws(()=>repo.linkPersonnel('p1'),/available verified/);
 await repo.loadPersonnel();assert.throws(()=>repo.linkPersonnel('p2'),/available verified/);
 assert.equal(calls.filter(x=>x.options?.requestKind==='mutation').length,0);
 await repo.linkPersonnel('p1');
 assert.deepEqual(calls.at(-1).args,{p_workspace_id:workspace_id,p_person_id:'p1',p_employee_id:staff.id,p_expected_revision:3});
 assert.equal(calls.at(-1).options.retryUnauthorized,false);
 assert.throws(()=>repo.assignDepartment(staff.id,'ENG'),/Select an employee/);
 await repo.load();await repo.loadPersonnel();await repo.assignDepartment(staff.id,'ENG');
 assert.deepEqual(calls.at(-1).args,{p_workspace_id:workspace_id,p_employee_id:staff.id,p_expected_revision:3,p_department_id:'ENG'});
 await repo.load();await repo.loadPersonnel();await repo.changeLinkedLifecycle(actor.id,false);
 assert.deepEqual(calls.at(-1).args,{p_workspace_id:workspace_id,p_employee_id:actor.id,p_expected_revision:1,p_active:false});
 await repo.load();directory.employees[1].revision=4;
 await assert.rejects(repo.loadPersonnel(),/records changed/);
});
test('legacy directory remains usable when the optional personnel RPC is not deployed',async()=>{
 const context=fixture();const rpc=context.api.rpc;
 context.api.rpc=async(name,args)=>{if(name==='employee_evaluation_personnel_snapshot_v1')throw Error('RPC unavailable');return rpc(name,args);};
 const repo=createEmployeeEvaluationRepository(context);
 assert.equal((await repo.load()).scope,'management');
 await assert.rejects(repo.loadPersonnel(),/RPC unavailable/);
 assert.equal((await repo.load()).employees.length,2);
});


test('reference supervisor views use only authorized active employees and actual direct reports',async()=>{
 const {visibleSupervisors,visibleTeam,latestCompleted}=await import('../apps/EmployeeEvaluation/domain/reference-views.js');
 const supervisor={...employee,id:'s1',role:'supervisor'};
 const staff={...second,supervisor_id:supervisor.id};
 const snapshot={scope:'management',actor:employee,employees:[employee,supervisor,staff,{...supervisor,id:'inactive',active:false}]};
 assert.deepEqual(visibleSupervisors(snapshot).map(row=>row.id),['s1']);
 assert.deepEqual(visibleTeam(snapshot,'s1').map(row=>row.id),[staff.id]);
 assert.deepEqual(visibleTeam(snapshot,'inactive'),[]);
 assert.deepEqual(visibleSupervisors({...snapshot,scope:'personal'}),[]);
 assert.deepEqual(visibleTeam({...snapshot,scope:'team',actor:supervisor},'s1').map(row=>row.id),[staff.id]);
 const v3={...record,framework_key:'leadership-v3',criteria_version:'v3-source-catalog-2',scoring_model:'unweighted-v3'};
 assert.equal(latestCompleted([record],'leadership-v3'),null);
 assert.equal(latestCompleted([record,v3],'leadership-v3').score.score,4.5);
 assert.equal(latestCompleted([{...v3,status:'Draft'}],'leadership-v3'),null);
});


test('team status is current-period, framework-specific, recognized and completion-only',async()=>{
 const {currentPeriodCompleted,matchesEvaluationStatus}=await import('../apps/EmployeeEvaluation/domain/reference-views.js');
 const current={...record,employee_id:second.id,period:'current',framework_key:'staff-v3',criteria_version:'v3-source-catalog-2',scoring_model:'unweighted-v3'};
 const snapshot={settings:{active_period:'current'},evaluations:[current]};
 assert.equal(currentPeriodCompleted(snapshot,second.id,'staff-v3').score.score,4.5);
 assert.equal(matchesEvaluationStatus(snapshot,second.id,'staff-v3','all'),true);
 assert.equal(matchesEvaluationStatus(snapshot,second.id,'staff-v3','evaluated'),true);
 assert.equal(matchesEvaluationStatus(snapshot,second.id,'staff-v3','pending'),false);
 for(const changed of [{status:'Draft'},{status:'Returned'},{period:'prior'},{framework_key:'leadership-v3'},{scoring_model:'unknown'},{overall_score:null},{employee_id:'other'}]){
  const candidate={...snapshot,evaluations:[{...current,...changed}]};
  assert.equal(matchesEvaluationStatus(candidate,second.id,'staff-v3','pending'),true);
  assert.equal(matchesEvaluationStatus(candidate,second.id,'staff-v3','evaluated'),false);
 }
 assert.equal(currentPeriodCompleted({...snapshot,settings:null},second.id,'staff-v3'),null);
});

test('background probe leaves current snapshot in place until adoption and cannot adopt a stale response',async()=>{
 const context=fixture(),repo=createEmployeeEvaluationRepository(context);
 const source=await repo.load();
 const first=await repo.probeSnapshot(source);
 assert.equal(repo.isSnapshotCurrent(source),true);
 assert.notEqual(first.snapshot,source);
 const second=await repo.probeSnapshot(source);
 assert.throws(()=>first.adopt(),/Directory changed/);
 const adopted=second.adopt();
 assert.equal(repo.isSnapshotCurrent(adopted),true);
 assert.equal(repo.isSnapshotCurrent(source),false);
 assert.throws(()=>second.adopt(),/Directory changed/);
 const third=await repo.probeSnapshot(adopted);
 await repo.load();
 assert.throws(()=>third.adopt(),/Directory changed/);
});
test('a denied background probe never replaces the loaded snapshot or silently switches roles',async()=>{
 const context=fixture(),repo=createEmployeeEvaluationRepository(context),source=await repo.load();
 context.api.rpc=async()=>{throw Error('Denied');};
 await assert.rejects(repo.probeSnapshot(source),/Denied/);
 assert.equal(repo.isSnapshotCurrent(source),true);
 repo.invalidateSnapshot(source);
 assert.equal(repo.isSnapshotCurrent(source),false);
});

import {evaluationAvatarReferences} from '../employee-evaluation-application.js';
test('evaluation avatars bind only the actor or verified management personnel links',()=>{
 const actorId='11111111-1111-4111-8111-111111111111',staffId='22222222-2222-4222-8222-222222222222',otherId='33333333-3333-4333-8333-333333333333';
 const model={paths:new Map([[actorId,'actor-photo'],[staffId,'staff-photo'],[otherId,'other-photo']])};
 const source={scope:'management',actor:employee,employees:[employee,{...second,employee_code:otherId}]};
 const directory={personnel:[{linkedEmployeeId:'e2',personId:staffId},{linkedEmployeeId:'outside',personId:otherId},{linkedEmployeeId:'e1',personId:otherId}]};
 assert.deepEqual([...evaluationAvatarReferences(source,model,directory,actorId)],[['e1',{path:'actor-photo',userId:actorId}],['e2',{path:'staff-photo',userId:staffId}]]);
 assert.deepEqual([...evaluationAvatarReferences({...source,scope:'team'},model,directory,actorId)],[['e1',{path:'actor-photo',userId:actorId}]]);
 assert.equal(evaluationAvatarReferences(source,model,null,actorId).has('e2'),false);
 assert.equal(evaluationAvatarReferences(source,null,directory,actorId).size,0);
});


test('Employee Evaluation host selects only inside the mounted signed scope',async()=>{
 let selections=0,latest,open;
 const sync=createEmployeeEvaluationHostSync({load:async()=>({mountEmployeeEvaluationApplication(_holder,context){
  open=context; return {ready:Promise.resolve(true),selectView(view,options){
   assert.equal(options.fromRoute,true);selections++;return view==='analytics';
  },dispose(){}};
 }})});
 const context={...fixture(),userId:'fixture-user',container:{isConnected:true,textContent:''},
  onNavigation:(value,mode,scope)=>{latest={value,mode,scope};}};
 const target={userId:context.userId,workspaceId:context.workspaceId,view:'analytics'};
 assert.equal(sync.select(target),null);
 assert.equal(await sync(context),true);
 assert.equal(sync.select({...target,workspaceId:'foreign'}),null);
 assert.equal(sync.select(target),true);
 assert.equal(sync.select({...target,view:'gm'}),false);
 const value={management:true,selected:'analytics'};
 open.onNavigation(value,'push');
 assert.deepEqual(latest,{value,mode:'push',scope:{userId:context.userId,workspaceId:context.workspaceId}});
 context.auth.userId='changed';
 assert.equal(sync.select(target),null);
 open.onNavigation({management:false},'none');
 assert.equal(latest.value,value);
 assert.equal(selections,2);
});
