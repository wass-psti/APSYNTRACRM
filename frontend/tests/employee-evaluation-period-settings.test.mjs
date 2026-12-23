import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPeriodPatch,readPeriodSettings} from '../apps/EmployeeEvaluation/domain/period-settings.js';
import {createEmployeeEvaluationRepository} from '../apps/EmployeeEvaluation/services/repository.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';

const actor={id:'admin',workspace_id:workspaceId,name:'Fixture Admin',role:'admin',active:true};
const baseSettings={
  workspace_id:workspaceId,active_period:'FY2026',evaluation_window:'Closed',
  window_open_date:null,window_close_date:null,grace_period_days:3,revision:4
};
const values={activePeriod:'FY2027',evaluationWindow:'Open',windowOpenDate:'2027-01-01T00:00:00Z',
  windowCloseDate:'2027-01-31T23:00:00Z',gracePeriodDays:'2'};
function fixture(settings=baseSettings){
  const calls=[];
  let stored=settings?{...settings}:null;
  const api={async rpc(name,args,options){
    calls.push({name,args,options});
    if(name==='employee_evaluation_my_snapshot') return {schemaVersion:2,employee:actor,evaluations:[]};
    if(name==='employee_evaluation_management_snapshot') return {
      schemaVersion:2,actor,employees:[actor],evaluations:[],settings:stored?{...stored}:{}
    };
    if(name==='employee_evaluation_update_settings') {
      assert.ok(stored,'An existing period must be initialized.');
      if(args.p_patch.revision!==stored.revision) throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
      const patch=args.p_patch;
      const columns = {
        activePeriod:'active_period',evaluationWindow:'evaluation_window',
        windowOpenDate:'window_open_date',windowCloseDate:'window_close_date',
        gracePeriodDays:'grace_period_days'
      };
      for (const [key,column] of Object.entries(columns)) {
        if (Object.hasOwn(patch,key)) stored[column] = patch[key];
      }
      stored.revision++;
      return {...stored};
    }
    throw Error('Unexpected RPC: '+name);
  }};
  const auth={isSignedIn:true,userId:'fixture-user'};
  return {calls,api,auth,create:()=>createEmployeeEvaluationRepository({auth,api,workspaceId})};
}
test('period validation matches deployed write contract and leaves unchanged periods alone',()=>{
  assert.equal(buildPeriodPatch(baseSettings,{
    activePeriod:'FY2026',evaluationWindow:'Closed',windowOpenDate:null,windowCloseDate:null,gracePeriodDays:'3'
  }),null);
  const patch=buildPeriodPatch(baseSettings,values);
  assert.equal(patch.revision,4);
  assert.equal(patch.activePeriod,'FY2027');
  assert.equal(patch.windowOpenDate,'2027-01-01T00:00:00.000Z');
  for(const name of ['', 'X'.repeat(101)]) {
    assert.throws(()=>buildPeriodPatch(baseSettings,{...values,activePeriod:name}),/Period name/);
  }
  for(const days of ['-1','2.5','3651','']) {
    assert.throws(()=>buildPeriodPatch(baseSettings,{...values,gracePeriodDays:days}),/Grace period/);
  }
  assert.throws(()=>buildPeriodPatch(baseSettings,{...values,evaluationWindow:'Pending'}),/supported period/);
  assert.throws(()=>buildPeriodPatch(baseSettings,{...values,windowOpenDate:'2027-03-01',windowCloseDate:'2027-01-01'}),/Closing date/);
  assert.throws(()=>buildPeriodPatch(baseSettings,{...values,windowOpenDate:'not-a-date'}),/valid opening date/);
  assert.throws(()=>readPeriodSettings(null),/not initialized/);
  assert.equal(readPeriodSettings({...baseSettings,window_open_date:'2027-01-01T00:00:00+00:00'}).windowOpenDate,
    '2027-01-01T00:00:00.000Z');
  const previous={...baseSettings,window_open_date:'2027-01-01T00:00:12.123Z'};
  assert.deepEqual(buildPeriodPatch(previous,{
    activePeriod:'Changed',evaluationWindow:'Closed',windowOpenDate:'2027-01-01T00:00:12.123Z',
    windowCloseDate:null,gracePeriodDays:'3'
  }),{revision:4,activePeriod:'Changed'});
});
test('settings update uses existing RPC, optimistic revision and refreshed persistence',async()=>{
  const ctx=fixture(),repository=ctx.create();
  await assert.rejects(repository.savePeriodSettings(values),/not initialized/);
  await repository.load();
  const saved=await repository.savePeriodSettings(values);
  assert.equal(saved.revision,5);
  const write=ctx.calls.find(call=>call.name==='employee_evaluation_update_settings');
  assert.deepEqual(write.args,{p_patch:buildPeriodPatch(baseSettings,values)});
  assert.equal(write.options.requestKind,'mutation');
  assert.equal(write.options.retryUnauthorized,false);
  await assert.rejects(repository.savePeriodSettings(values),/Refresh/);
  const reloaded=await repository.load();
  assert.equal(reloaded.settings.revision,5);
  assert.equal(reloaded.settings.active_period,'FY2027');
  assert.equal(reloaded.settings.evaluation_window,'Open');
});
test('no-op save verifies the currently persisted revision without a mutation',async()=>{
  const ctx=fixture(),repo=ctx.create();
  await repo.load();
  const unchanged={activePeriod:'FY2026',evaluationWindow:'Closed',
    windowOpenDate:null,windowCloseDate:null,gracePeriodDays:'3'};
  const saved=await repo.savePeriodSettings(unchanged);
  assert.equal(saved.revision,4);
  assert.equal(ctx.calls.filter(call=>call.name==='employee_evaluation_update_settings').length,0);
  assert.equal(ctx.calls.filter(call=>call.name==='employee_evaluation_management_snapshot').length,2);
  const stale=fixture(),first=stale.create(),second=stale.create();
  await first.load();
  await second.load();
  await first.savePeriodSettings({...unchanged,activePeriod:'FY2027'});
  await assert.rejects(second.savePeriodSettings(unchanged),/REVISION_CONFLICT/);
});
test('uninitialized settings cannot be implicitly inserted by the client',async()=>{
  const ctx=fixture(null),repository=ctx.create();
  await repository.load();
  await assert.rejects(repository.savePeriodSettings(values),/not initialized/);
  assert.equal(ctx.calls.filter(call=>call.name==='employee_evaluation_update_settings').length,0);
});
test('two independent stale editors cannot overwrite concurrent settings',async()=>{
  const ctx=fixture(),first=ctx.create(),second=ctx.create();
  await first.load();await second.load();
  await first.savePeriodSettings(values);
  await assert.rejects(second.savePeriodSettings({...values,activePeriod:'FY2028'}),/REVISION_CONFLICT/);
  assert.equal(ctx.calls.filter(call=>call.name==='employee_evaluation_update_settings').length,2);
  const fresh=await second.load();
  assert.equal(fresh.settings.active_period,'FY2027');
});
