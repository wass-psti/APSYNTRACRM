import test from 'node:test';
import assert from 'node:assert/strict';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspace_id} from '../workspace-identity.js';
import {createEmployeeEvaluationRepository} from '../apps/EmployeeEvaluation/services/repository.js';
import {directoryMetrics,filterEmployees,employeeHistory} from '../apps/EmployeeEvaluation/domain/directory.js';
import {createEmployeeEvaluationHostSync} from '../employee-evaluation-host.js';
import {workspaceApplicationsForNavigation} from '../workspace-application-routing.js';
import {WORK_MANAGEMENT_BOARD_IDS} from '../workspace-application-ownership.js';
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
test('canonical existing board remains singular; candidate route not activated',()=>{
 const nav=workspaceApplicationsForNavigation(workspace_id,[{id:WORK_MANAGEMENT_BOARD_IDS.evaluation}]);
 assert.equal(nav.filter(row=>row.id==='evaluation').length,1);
 assert.equal(nav.find(row=>row.id==='evaluation').href,'#/boards/'+WORK_MANAGEMENT_BOARD_IDS.evaluation);
 assert.equal(workspaceApplicationsForNavigation('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',[]).length,0);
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
