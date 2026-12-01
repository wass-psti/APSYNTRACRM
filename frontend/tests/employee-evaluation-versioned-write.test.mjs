import test from 'node:test';
import assert from 'node:assert/strict';
import {buildEvaluationV3Input} from '../apps/EmployeeEvaluation/domain/evaluation-write.js';
import {getLeadershipCriteria,getStaffCriteria,CATALOG_VERSION} from '../apps/EmployeeEvaluation/domain/criteria.js';
import {createEmployeeEvaluationRepository} from '../apps/EmployeeEvaluation/services/repository.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';

const actor={id:'evaluator',name:'Reviewer',role:'admin',active:true,workspace_id:workspaceId};
const employee={id:'employee',name:'Test employee',active:true,role:'employee',
  workspace_id:workspaceId,dda_department_id:'ENG',supervisor_id:actor.id};
const settings={workspace_id:workspaceId,active_period:'2026-review',evaluation_window:'Open',
  revision:1};
const ratings=Object.fromEntries(getStaffCriteria('ENG').map(row=>[row.id,4]));
const input={actor,employee,settings,fields:{frameworkKey:'staff-v3',status:'Submitted',
  ratings,comments:'C'.repeat(20),strengths:'S'.repeat(10),
  improvements:'I'.repeat(10),recommendation:'Retain'}};

test('new V3 writes use the original server catalog and never submit a client score',()=>{
  const payload=buildEvaluationV3Input(input);
  assert.equal(payload.frameworkKey,'staff-v3');
  assert.equal(payload.criteriaVersion,CATALOG_VERSION);
  assert.equal(payload.evaluatorId,actor.id);
  assert.equal(payload.period,settings.active_period);
  assert.deepEqual(payload.ratings,ratings);
  assert.equal(Object.hasOwn(payload,'overallScore'),false);
  assert.equal(Object.hasOwn(payload,'criteriaSnapshot'),false);
  assert.equal(Object.hasOwn(payload,'departmentSnapshot'),false);
});

test('drafts may be partial; submissions require valid complete ratings',()=>{
  const draft=buildEvaluationV3Input({...input,fields:{frameworkKey:'staff-v3',
    status:'Draft',ratings:{attendance:3}}});
  assert.deepEqual(draft.ratings,{attendance:3});
  for(const invalid of [{attendance:0},{attendance:6},{attendance:2.5},{unknown:4},{attendance:'3'}]){
    assert.throws(()=>buildEvaluationV3Input({...input,fields:{...input.fields,ratings:invalid}}),/valid ratings/);
  }
  assert.throws(()=>buildEvaluationV3Input({...input,fields:{...input.fields,
    ratings:{attendance:4}}}),/valid ratings/);
  assert.throws(()=>buildEvaluationV3Input({...input,fields:{...input.fields,
    frameworkKey:'quick-v3'}}),/not yet available/);
  assert.throws(()=>buildEvaluationV3Input({...input,employee:{...employee,
    dda_department_id:'IT'}}),/criteria/);
});

test('leadership allows exactly fifteen distinct original criteria',()=>{
  const leadershipRatings=Object.fromEntries(getLeadershipCriteria().map(row=>[row.id,5]));
  const result=buildEvaluationV3Input({...input,fields:{...input.fields,
    frameworkKey:'leadership-v3',ratings:leadershipRatings}});
  assert.equal(Object.keys(result.ratings).length,15);
});

test('returned V3 drafts retain original criteria after department changes',()=>{
  const existing={id:'evaluation-id',employee_id:employee.id,period:settings.active_period,
    status:'Returned',revision:3,framework_key:'staff-v3',
    criteria_version:CATALOG_VERSION,scoring_model:'unweighted-v3',
    criteria_snapshot:getStaffCriteria('ENG')};
  const changedEmployee={...employee,dda_department_id:'FIN'};
  const result=buildEvaluationV3Input({...input,employee:changedEmployee,
    existing,fields:{...input.fields,ratings}});
  assert.equal(result.id,existing.id);
  assert.equal(result.revision,3);
  assert.equal(result.frameworkKey,'staff-v3');
  assert.throws(()=>buildEvaluationV3Input({...input,existing:{...existing,
    framework_key:'legacy-weighted-v2'}}),/cannot be edited/);
  assert.throws(()=>buildEvaluationV3Input({...input,existing:{...existing,
    status:'Finalized'}}),/cannot be edited/);
});

test('repository sends V3 contract through authenticated mutation and verifies response',async()=>{
  const calls=[];
  let persisted=null;
  const api={async rpc(name,args,options){
    calls.push({name,args,options});
    if(name==='employee_evaluation_my_snapshot') return {
      schemaVersion:2,employee:actor,evaluations:[]};
    if(name==='employee_evaluation_management_snapshot') return {
      schemaVersion:2,actor,employees:[actor,employee],
      evaluations:persisted?[persisted]:[],settings};
    if(name==='employee_evaluation_save_v3'){
      persisted={id:'saved-evaluation',workspace_id:workspaceId,employee_id:employee.id,
        evaluator_id:actor.id,period:settings.active_period,
        status:'Submitted',revision:1,framework_key:'staff-v3',
        criteria_version:CATALOG_VERSION,scoring_model:'unweighted-v3',
        criteria_snapshot:getStaffCriteria('ENG'),
        employee_snapshot:{id:employee.id},evaluator_snapshot:{id:actor.id},
        overall_score:4,ratings,created_at:new Date().toISOString()};
      return persisted;
    }
    throw Error('Unexpected RPC '+name);
  }};
  const auth={isSignedIn:true,userId:'fake-auth'};
  const repository=createEmployeeEvaluationRepository({auth,api,workspaceId});
  await repository.load();
  const saved=await repository.saveEvaluationV3(employee.id,input.fields);
  assert.equal(saved.overall_score,4);
  const call=calls.find(row=>row.name==='employee_evaluation_save_v3');
  assert.ok(call);
  assert.equal(call.options.requestKind,'mutation');
  assert.equal(call.options.retryUnauthorized,false);
  assert.equal(Object.hasOwn(call.args.p_input,'overall_score'),false);
  await assert.rejects(repository.saveEvaluationV3(employee.id,input.fields),/Refresh/);
  const fresh=await repository.load();
  assert.equal(fresh.evaluations.length,1);
  assert.equal(fresh.evaluations[0].framework_key,'staff-v3');
});
