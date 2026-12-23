import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEvaluationOrganization,organizationMatches,organizationOptions,organizationLabel} from '../apps/EmployeeEvaluation/domain/organization.js';
import {createEmployeeEvaluationRepository} from '../apps/EmployeeEvaluation/services/repository.js';
import {buildEvaluationV3Input} from '../apps/EmployeeEvaluation/domain/evaluation-write.js';
import {eligibleEvaluationTarget,performanceGroups} from '../apps/EmployeeEvaluation/domain/historical-scoring.js';
import {filterEmployees} from '../apps/EmployeeEvaluation/domain/directory.js';
import {buildOrganizationalReference} from '../organization/department-directory.js';
import {validateOrganizationalTeamsSnapshot} from '../teams/teams-client.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const workspaceId=id(1),actorId=id(2),boardId=id(3),scope={workspaceId,actorId,boardId};
const teamA={id:id(10),name:'Project A'},teamB={id:id(11),name:'Project B'};
const actor={id:'admin',workspace_id:workspaceId,name:'Admin',role:'admin',active:true,revision:1,department:'Legacy',dda_department_id:'ENG'};
const staff={id:'staff',workspace_id:workspaceId,name:'Staff',role:'employee',active:true,revision:1,department:'Finance',dda_department_id:'FIN',supervisor_id:actor.id};
const other={id:'other',workspace_id:workspaceId,name:'Other',role:'employee',active:true,revision:1,department:'Operations'};
const rows=[actor,staff,other];
const org={contract:'cp-ee-organization-v1',workspaceId,actorId,rows:[{employeeId:actor.id,departmentName:'Engineering',teams:[]},{employeeId:staff.id,departmentName:'Finance and Accounting',teams:[teamA,teamB]}]};
const people=[{userId:actorId,name:'Admin',email:'admin@example.invalid'},{userId:id(4),name:'Staff',email:'staff@example.invalid'},{userId:id(5),name:'Not enrolled',email:'person@example.invalid'}];
const teams=validateOrganizationalTeamsSnapshot({contract:'apsyntra-organizational-teams-v1',workspaceId,actorId,revision:1,teams:[{...teamA,memberCount:2},{...teamB,memberCount:1}],members:[{...people[1],teamId:teamA.id},{...people[2],teamId:teamA.id},{...people[1],teamId:teamB.id}],directory:people},scope);
const ref=buildOrganizationalReference(teams,{contract:'tt-department-directory-1',...scope,assignments:[{userId:id(4),department:'Finance and Accounting'}]},scope);
function setup({role='admin',organization,loadOrganization,personnel=true}={}){
 const current={...actor,role};const calls=[];
 const auth={isSignedIn:true,userId:actorId};
 const api={rpc:async name=>{
  calls.push(name);
  if(name.endsWith('my_snapshot'))return {schemaVersion:2,employee:current,evaluations:[],...(organization?{organization}: {})};
  if(name.endsWith('management_snapshot'))return {schemaVersion:2,actor:current,employees:role==='supervisor'?[current,staff]:[current,staff,other],evaluations:[],settings:{},...(organization?{organization}:{})};
  if(name.endsWith('personnel_snapshot_v1')&&personnel)return {contract:'cp-ee-personnel-v1',workspaceId,employees:rows.map(r=>({id:r.id,linked:r.id!==other.id,revision:r.revision,departmentId:r.dda_department_id??null})),departments:[{id:'ENG',name:'Engineering'},{id:'FIN',name:'Finance'}],personnel:[{personId:actorId,name:'Admin',email:'admin@example.invalid',departmentId:'ENG',linkedEmployeeId:actor.id},{personId:id(4),name:'Staff',email:'staff@example.invalid',departmentId:'FIN',linkedEmployeeId:staff.id},{personId:id(5),name:'Not enrolled',email:'person@example.invalid',departmentId:'ENG'}]};
  throw Error('Unexpected RPC');
 }};
 return {auth,calls,repo:createEmployeeEvaluationRepository({auth,api,workspaceId,loadOrganization})};
}
test('existing admin personnel and Teams contracts project current membership into enrolled roster only',async()=>{
 const c=setup({loadOrganization:async()=>ref});const result=await c.repo.load();
 assert.equal(result.employees.length,3);
 assert.deepEqual(result.employees[1].organizationalTeams,[teamA,teamB]);
 assert.equal(result.employees[1].department,'Finance');
 assert.equal(result.employees[1].organizationalDepartment,'Finance and Accounting');
 assert.deepEqual(result.employees[0].organizationalTeams,[]);
 assert.equal(result.employees[2].organizationalTeams,undefined);
 assert.equal(result.employees.some(row=>row.name==='Not enrolled'),false);
 const personnel=await c.repo.loadPersonnel();
 assert.deepEqual(personnel.personnel[2].organizationalTeams,[teamA]);
 assert.equal(personnel.personnel[2].linkedEmployeeId,undefined);
 assert.ok(c.calls.every(name=>name.endsWith('snapshot')||name.endsWith('snapshot_v1')));
});
test('optional metadata outage preserves roster and distinguishes unknown from verified no team',async()=>{
 const c=setup({loadOrganization:async()=>{throw Error('Denied');}});
 const result=await c.repo.load();assert.equal(result.employees.length,3);
 assert.equal(result.employees[1].organizationalTeams,undefined);
 assert.equal(organizationMatches(result.employees[1],'none'),false);
 assert.equal(organizationMatches(result.employees[1],'unknown'),true);
});
test('scoped contract is optional, rejects foreign rows and duplicate team IDs, and exposes no unrelated roster',()=>{
 const metadata=parseEvaluationOrganization(org,{...scope,employees:rows});
 assert.equal(metadata.size,2);assert.deepEqual(metadata.get(staff.id).organizationalTeams,[teamA,teamB]);
 for(const bad of [{...org,actorId:id(9)},{...org,workspaceId:id(9)},{...org,rows:[{...org.rows[0],employeeId:'foreign'}]},{...org,rows:[org.rows[0],org.rows[0]]},{...org,rows:[{...org.rows[1],teams:[teamA,teamA]}]}])
  assert.equal(parseEvaluationOrganization(bad,{...scope,employees:rows}),null);
});
test('supervisor and personal snapshots use only scoped server metadata, never admin directory reads',async()=>{
 let calls=0;const loader=async()=>{calls++;return ref;};
 const sup=setup({role:'supervisor',organization:org,loadOrganization:loader});
 const result=await sup.repo.load();assert.equal(result.scope,'team');assert.equal(result.employees.length,2);
 assert.deepEqual(result.employees[1].organizationalTeams,[teamA,teamB]);assert.equal(calls,0);
 const personal=setup({role:'employee',organization:{...org,rows:[org.rows[0]]},loadOrganization:loader});
 const own=await personal.repo.load();assert.equal(own.scope,'personal');assert.equal(own.employees.length,1);
 assert.deepEqual(own.actor.organizationalTeams,[]);assert.equal(calls,0);assert.equal(personal.calls.length,1);
});
test('filtering uses exact team IDs, supports multiple memberships and preserves eligibility and scoring input',async()=>{
 const c=setup({organization:org});const snapshot=await c.repo.load();
 const e=snapshot.employees[1];
 assert.ok(organizationMatches(e,'team:'+teamA.id,'department:Finance and Accounting'));
 assert.ok(organizationMatches(e,'team:'+teamB.id));assert.ok(!organizationMatches(e,'none'));
 const options=organizationOptions(snapshot.employees);assert.equal(options.teams.find(row=>row.value==='team:'+teamA.id).count,1);
 assert.equal(options.teams.find(row=>row.value==='none').count,1);assert.equal(options.teams.find(row=>row.value==='unknown').count,1);
 assert.equal(filterEmployees(snapshot,'Project B').length,1);
 assert.match(organizationLabel(e),/Current organizational department: Finance and Accounting/);
 const args={actor:snapshot.actor,settings:{active_period:'FY2026'},fields:{frameworkKey:'staff-v3',status:'Draft',ratings:{}}};
 assert.deepEqual(buildEvaluationV3Input({...args,employee:e}),buildEvaluationV3Input({...args,employee:staff}));
 assert.equal(eligibleEvaluationTarget({...snapshot,scope:'team'},other),false);
 const history=[{status:'Finalized',overall_score:4,department_snapshot:{name:'Historical Finance'}}];
 assert.equal(performanceGroups(history)[0].department,'Historical Finance');
});
test('a refresh observes reassignment and does not mutate original team or evaluation records',async()=>{
 let source=ref;const c=setup({loadOrganization:async()=>source});
 const first=await c.repo.load();assert.equal(first.employees[1].organizationalTeams.length,2);
 source={...ref,teamsByUser:new Map(ref.teamsByUser)};source.teamsByUser.set(id(4),[teamB]);
 const second=await c.repo.load();assert.deepEqual(second.employees[1].organizationalTeams,[teamB]);
 assert.equal(first.employees[1].organizationalTeams.length,2);assert.equal(second.employees[1].dda_department_id,'FIN');
});
