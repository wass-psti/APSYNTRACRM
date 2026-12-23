import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {criticalPathCandidate,startupBatchSql} from './crm-startup-critical-path-pilot.mjs';

const read=path=>readFileSync(new URL('../..'+path,import.meta.url),'utf8');
const data=criticalPathCandidate('/frontend/data.js',read('/frontend/data.js'));
const source=data.slice(data.indexOf(' async startupWorkspaceBatch('),data.indexOf(' async context({expectedWorkspaceId'));
class ApiError extends Error{constructor(message,status,code){super(message);this.status=status;this.code=code;}}
const validUuid=value=>/^[0-9a-f-]{36}$/.test(value);
const readBatch=new Function('ApiError','validUuid','return ({'+source+'}).startupWorkspaceBatch')(ApiError,validUuid);
const actor='11111111-1111-4111-8111-111111111111',workspace='22222222-2222-4222-8222-222222222222';
const response=()=>({contract:'crm-startup-batch-v1',context:{user_id:actor,workspace_id:workspace,profile:{status:'active'}},boards:[],bootstrapVerified:false,adminVerified:false});
function fixture(){
 const auth={userId:actor,accessToken:'test-token',isSignedIn:true};
 const model={auth,contextReadGeneration:2,boardReadGeneration:3,rpc:async(name,args)=>{
  assert.equal(name,'crm_startup_batch_pilot_v1');assert.deepEqual(args,{p_include_boards:false});return response();
 }};
 return model;
}
test('cold batch retains all four signed contract results; no caller-supplied actor or workspace',async()=>{
 const model=fixture();assert.deepEqual(await readBatch.call(model,false),response());
 const app=criticalPathCandidate('/frontend/app.js',read('/frontend/app.js'));
 assert.match(app,/!priorWorkspace&&!request.target&&startupBusy/);
 assert.match(app,/batch\?batch\.adminVerified:roleConfig\.adminVerified/);
 assert.match(app,/auth\.accessToken===batchToken&&location\.hash===batchHash/);
 assert.match(data,/'crm_startup_batch_pilot_v1'/);
 assert.match(startupBatchSql,/stable security invoker set search_path = ''/);
 for(const contract of ['wm_auth_access_context','wm_list_boards','apsyntra_role_is_bootstrap','apsyntra_role_is_admin'])
  assert.match(startupBatchSql,new RegExp('public[.]'+contract+'\\('));
});
test('returned scope, status, role and deferred catalog are strict; fail closed',async()=>{
 for(const corrupt of [
  value=>value.context.user_id=workspace,
  value=>value.context.profile.status='inactive',
  value=>value.context.workspace_id=null,
  value=>value.adminVerified='true',
  value=>value.boards=[{}],
  value=>value.contract='other'
 ]){
  const model=fixture();model.rpc=async()=>{const value=response();corrupt(value);return value;};
  await assert.rejects(readBatch.call(model,false),error=>[403,409].includes(error.status));
 }
});
test('same account token, context invalidation, board invalidation and sign-out reject racing response',async()=>{
 for(const invalidate of [
  model=>model.auth.accessToken='new-token',model=>model.contextReadGeneration++,
  model=>model.boardReadGeneration++,model=>model.auth.isSignedIn=false
 ]){
  const model=fixture();model.rpc=async()=>{invalidate(model);return response();};
  await assert.rejects(readBatch.call(model,false),error=>error.status===409);
 }
});
test('material overlap retains independent signed receipt and post-snapshot permissions',()=>{
 const app=criticalPathCandidate('/frontend/app.js',read('/frontend/app.js'));
 const entry=criticalPathCandidate('/frontend/apps/MaterialSourcing/native-entry.js',read('/frontend/apps/MaterialSourcing/native-entry.js'));
 assert.match(entry,/const firstPage=readPage\(\)/);
 assert.match(entry,/receipt\.boardView!==true/);
 assert.match(app,/confirmBoardPresentation:async\(\)=>/);
 assert.match(app,/db\.allowed\(MATERIAL_SOURCING_BOARD_ID,'manage'\)/);
 assert.match(entry,/check\(\);\s*if\(receipt/);
});
