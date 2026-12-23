import test from 'node:test';
import assert from 'node:assert/strict';
import {executeFRTDomainAction,frtActionSpec} from '../frt-board-domain-actions.js';
import {projectFRTRequestDetail} from '../frt-finance-workflow.js';
const user='11111111-1111-4111-8111-111111111111';
const ws='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333';
const codes=['approve','approve/revoke','reject','transfer','transfer/revoke','close','archive','liquidation/approve'];
const raw={id,workspace_id:ws,company_code:'PSTI',voucher_no:'FRT-1',title:'Test FRT',
 date_needed:'2026-11-12',status:'PENDING_APPROVAL',liquidation_status:'NOT_SUBMITTED',
 finance_approved_at:null,transfer_confirmed_at:null,closed_at:null, archived_at:null,liquidation_settled:false,
 liquidation_balance:{requested_amount:'100.00',cumulative_spent_amount:'0.00',
  remaining_amount:'100.00',submission_count:0,settled:false},
 workflow:codes.map(code=>({code,eligible:['approve','reject'].includes(code),
 authority:'SERVER_ROLE_AND_LIFECYCLE_PREVIEW_ONLY'}))};
const existingDetail=projectFRTRequestDetail(raw,{requestId:id,companyCode:'PSTI',workspaceId:ws,role:'FINANCE_APPROVER'});
function fixture({role='FINANCE_APPROVER',changed=false,denied=false,receipt={ok:true},expired=false,detailRaw=raw}={}){
 const calls=[];let reads=0;
 const auth={userId:user,async getVerifiedUser(){return {id:user};}};
 const api={async context(){return {user_id:user,workspace_id:ws,profile:{status:'active'}};},
  async rpc(name,args){calls.push({name,args});
   if(name==='frt_bootstrap')return {membership:{user_id:user,workspace_id:ws,
    status:'active',enabled:true,role},companies:[{code:'PSTI'}]};
   if(name==='frt_restricted_request_detail'){
    reads++;return changed?{...detailRaw,status:'REJECTED'}:detailRaw;
   }
   if(name==='frt_request_action'){
    if(denied)throw Object.assign(new Error('denied'),{status:403});
    if(expired)throw Error('network lost');
    return receipt;
   }
   throw Error('Unexpected '+name);
  }};
 return {auth,api,calls,get reads(){return reads;}};
}
const run=(f,patch={})=>executeFRTDomainAction({...f,requestId:id,workspaceId:ws,
 companyCode:'PSTI',role:'FINANCE_APPROVER',allowedRequestIds:[id],
 existingDetail,action:'approve',...patch});
test('only explicit domain RPC action after signed fresh detail and verified candidate',async()=>{
 const f=fixture();const result=await run(f);
 assert.deepEqual(result,{status:'SENT_AND_ACKNOWLEDGED',action:'approve'});
 assert.deepEqual(f.calls.map(c=>c.name),['frt_bootstrap','frt_restricted_request_detail','frt_request_action']);
 assert.deepEqual(f.calls.at(-1).args,{p_workspace_id:ws,p_request_id:id,
  p_action:'approve',p_payload:{}});
});
test('no decorative status writes or unfamiliar actions; archive remains an explicit workflow action',async()=>{
 for(const code of ['Done','Working on it','status:update','unknown']){
  const f=fixture();await assert.rejects(()=>run(f,{action:code}));
  assert.equal(f.calls.some(x=>x.name==='frt_request_action'),false);
 }
 assert.deepEqual(frtActionSpec('archive'),{label:'Archive request',payload:'none'});
});
test('unlisted request, missing candidate and changed lifecycle are rejected before mutation',async()=>{
 for(const patch of [{allowedRequestIds:[]},
  {existingDetail:{...existingDetail,detail:{...existingDetail.detail,workflow:[]}}}]){
  const f=fixture();await assert.rejects(()=>run(f,patch));
  assert.equal(f.calls.length,0);
 }
 const f=fixture({changed:true});await assert.rejects(()=>run(f));
 assert.equal(f.calls.some(x=>x.name==='frt_request_action'),false);
});
test('signed membership and role mismatch deny action',async()=>{
 const f=fixture({role:'REQUESTOR'});await assert.rejects(()=>run(f));
 assert.equal(f.calls.some(x=>x.name==='frt_request_action'),false);
});
test('sensitive rejection requires a bounded reason and never sends unrelated payload',async()=>{
 for(const reason of ['', 'no', 'x'.repeat(501)]){
  const f=fixture();await assert.rejects(()=>run(f,{action:'reject',reason}));
  assert.equal(f.calls.some(x=>x.name==='frt_request_action'),false);
 }
 const f=fixture();await run(f,{action:'reject',reason:'Ineligible request'});
 assert.deepEqual(f.calls.at(-1).args.p_payload,{reason:'Ineligible request'});
});
test('denied, failed and ambiguous financial actions are never silently retried',async()=>{
 for(const config of [{denied:true},{expired:true},{receipt:{}}]){
  const f=fixture(config);await assert.rejects(()=>run(f));
  assert.equal(f.calls.filter(x=>x.name==='frt_request_action').length,1);
 }
});

 test('approval remarks are optional, bounded and trimmed without unrelated payload fields',async()=>{
 for(const [remarks,payload] of [['  Reviewed  ',{remarks:'Reviewed'}],['   ',{}],['x'.repeat(500),{remarks:'x'.repeat(500)}]]){
  const f=fixture();await run(f,{remarks});assert.deepEqual(f.calls.at(-1).args.p_payload,payload);
 }
 for(const remarks of [null,123,{},'x'.repeat(501)]){
  const f=fixture();await assert.rejects(()=>run(f,{remarks}),{status:400});assert.equal(f.calls.length,0);
 }
 const f=fixture();await run(f,{action:'reject',reason:'Not eligible',remarks:'Ignored'});assert.deepEqual(f.calls.at(-1).args.p_payload,{reason:'Not eligible'});
});

test('GM approval sends bounded remarks and reference using the existing signed action',async()=>{
 const detailRaw={...raw,status:'IN_PROGRESS',finance_approved_at:'2026-12-01T00:00:00Z',
  workflow:codes.map(code=>({code,eligible:code==='transfer',authority:'SERVER_ROLE_AND_LIFECYCLE_PREVIEW_ONLY'}))};
 const role='GENERAL_MANAGER';
 const existingDetail=projectFRTRequestDetail(detailRaw,{requestId:id,companyCode:'PSTI',workspaceId:ws,role});
 assert.equal(existingDetail.status,'PASS');
 for(const [remarks,reference,payload] of [['  Approved  ','  GM-1  ',{remarks:'Approved',reference:'GM-1'}],[' ','',{}]]){
  const f=fixture({role,detailRaw});await run(f,{role,existingDetail,action:'transfer',remarks,reference});
  assert.deepEqual(f.calls.at(-1).args.p_payload,payload);
 }
 for(const patch of [{remarks:'x'.repeat(501)},{remarks:42},{reference:'x'.repeat(121)}]){
  const f=fixture({role,detailRaw});await assert.rejects(()=>run(f,{role,existingDetail,action:'transfer',...patch}),{status:400});
  assert.equal(f.calls.length,0);
 }
});

test('bulk signed approval preserves outcomes and never replays uncertain mutations',async()=>{
 const {runFRTBulkApproval}=await import('../frt-bulk-approval.js');
 const runBulk=(f,patch={})=>runFRTBulkApproval({...f,workspaceId:ws,companyCode:'PSTI',role:'FINANCE_APPROVER',allowedRequestIds:[id],requestIds:[id],action:'approve',...patch});
 for(const [config,status,count] of [[{},'ACKNOWLEDGED',1],[{expired:true},'UNCERTAIN',1],[{denied:true},'FAILED',1],[{receipt:{}},'UNCERTAIN',1]]){
  const f=fixture(config);assert.deepEqual(await runBulk(f),[{requestId:id,status}]);assert.equal(f.calls.filter(c=>c.name==='frt_request_action').length,count);
 }
 const duplicate=fixture();await assert.rejects(()=>runBulk(duplicate,{requestIds:[id,id]}));assert.equal(duplicate.calls.length,0);
 const stopped=fixture();assert.deepEqual(await runBulk(stopped,{isCurrent:()=>false}),[{requestId:id,status:'NOT_ATTEMPTED'}]);assert.equal(stopped.calls.length,0);
 const invalid=fixture();await assert.rejects(()=>runBulk(invalid,{reference:'x'.repeat(121)}));assert.equal(invalid.calls.length,0);
 const scope=fixture();assert.deepEqual(await runBulk(scope,{companyCode:'WASS',requestCompanies:new Map([[id,'PSTI']])}),[{requestId:id,status:'ACKNOWLEDGED'}]);
 const missing=fixture();await assert.rejects(()=>runBulk(missing,{requestCompanies:new Map()}));assert.equal(missing.calls.length,0);
 const gmRaw={...raw,status:'IN_PROGRESS',finance_approved_at:'2026-12-01T00:00:00Z',workflow:codes.map(code=>({code,eligible:code==='transfer',authority:'SERVER_ROLE_AND_LIFECYCLE_PREVIEW_ONLY'}))};
 const gm=fixture({role:'GENERAL_MANAGER',detailRaw:gmRaw});assert.deepEqual(await runBulk(gm,{role:'GENERAL_MANAGER',action:'transfer',reference:'GM-QA',remarks:'Reviewed'}),[{requestId:id,status:'ACKNOWLEDGED'}]);assert.deepEqual(gm.calls.at(-1).args.p_payload,{reference:'GM-QA',remarks:'Reviewed'});
 const ineligible=fixture();assert.deepEqual(await runBulk(ineligible,{action:'transfer'}),[{requestId:id,status:'INELIGIBLE'}]);assert.equal(ineligible.calls.filter(c=>c.name==='frt_request_action').length,0);
});

test('mixed company bulk approval retains partial outcomes and never retries',async()=>{
 const {runFRTBulkApproval,refreshFRTBulkResults}=await import('../frt-bulk-approval.js');
 const ids=[id,'44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555'];
 const companies=new Map(ids.map((key,index)=>[key,['WAO','WASS','PSTI'][index]]));
 const f=fixture();const original=f.api.rpc;
 const attempts=[],reads=[];
 f.api.rpc=async(name,args)=>{
  if(name==='frt_bootstrap'){const boot=await original(name,args);return {...boot,companies:[...companies.values()].map(code=>({code}))};}
  if(name==='frt_restricted_request_detail'){const key=args.p_request_id;reads.push(key);return {...raw,id:key,company_code:companies.get(key)};}
  if(name==='frt_request_action'){attempts.push(args.p_request_id);if(args.p_request_id===ids[1])throw Error('Synthetic network interruption');return {ok:true};}
  return original(name,args);
 };
 const options={auth:f.auth,api:f.api,workspaceId:ws,companyCode:'PSTI',role:'FINANCE_APPROVER',allowedRequestIds:ids,requestIds:ids,requestCompanies:companies,action:'approve'};
 const outcomes=await runFRTBulkApproval(options);
 assert.deepEqual(outcomes,ids.map((requestId,index)=>({requestId,status:['ACKNOWLEDGED','UNCERTAIN','NOT_ATTEMPTED'][index]})));
 assert.deepEqual(attempts,ids.slice(0,2));assert.deepEqual(reads,[ids[0],ids[0],ids[1],ids[1]]);
 const before=JSON.stringify(outcomes);
 assert.equal(await refreshFRTBulkResults(async()=>{throw Error('Refresh failed');},()=>true),false);
 assert.equal(await refreshFRTBulkResults(async()=>{},()=>false),false);
 assert.equal(await refreshFRTBulkResults(async()=>{},()=>true),true);
 assert.equal(JSON.stringify(outcomes),before);assert.equal(attempts.length,2);
 attempts.length=0;reads.length=0;
 const stopped=await runFRTBulkApproval({...options,isCurrent:()=>attempts.length===0});
 assert.deepEqual(stopped,ids.map((requestId,index)=>({requestId,status:index===0?'ACKNOWLEDGED':'NOT_ATTEMPTED'})));
 assert.deepEqual(attempts,[ids[0]]);
});
