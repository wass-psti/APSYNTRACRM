import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateFRTReceipts,loadFRTLiquidation,submitFRTLiquidation,projectFRTDraftReconciliation} from '../frt-liquidation.js';
import {renderFRTLiquidationForm} from '../frt-liquidation-ui.js';
const actor='11111111-1111-4111-8111-111111111111';
const ws='22222222-2222-4222-8222-222222222222';
const requestId='33333333-3333-4333-8333-333333333333';
const submissionKey='44444444-4444-4444-8444-444444444444';
const items=[
 {description:'Travel expenses',receiptDate:'2026-11-12',amount:'18.25',orInvoiceNo:'OR-1'},
 {description:'Materials',receiptDate:'2026-11-13',amount:'31.75',orInvoiceNo:'INV-2'}
];
const snapshot={workspaceId:ws,requestId,eligible:true,settled:false,revision:null,
 requestedAmount:'100.00',spentAmount:'0.00',remainingAmount:'100.00',reconciliationState:'NOT_SUBMITTED',
 submissionCount:0,latestSubmissionId:null,submissions:[],items:[],detailVersion:1,attachments:[]};
function fixture({foreign=false,denied=false,stale=false,readOnly=false}={}){
 const calls=[];let stored={...snapshot},receiptKey='',savedReply=null;
 const auth={userId:actor,async getVerifiedUser(){return {id:actor};}};
 const api={async context(){return {user_id:actor,workspace_id:ws,profile:{status:'active'}};},
 async rpc(name,args){calls.push(name);
  if(name==='frt_bootstrap')return {membership:{user_id:actor,workspace_id:ws,status:'active',enabled:true,role:'REQUESTOR'}};
  if(name==='frt_liquidation_snapshot')return foreign?{...stored,workspaceId:actor}:stored;
  if(name==='frt_submit_liquidation_v2'){
   if(denied)throw Object.assign(new Error('Forbidden'),{status:403});
   if(stale)throw Object.assign(new Error('Stale'),{code:'40001'});
   if(readOnly)throw Error('Uncertain');
   if(receiptKey===args.p_payload.submissionKey)return {...savedReply,replayed:true};
   receiptKey=args.p_payload.submissionKey;
   const revision='2026-11-13 12:00:00+00';
   const submissionId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
   const entry={id:submissionId,revision,submittedAt:'2026-11-13T12:00:00Z',
    totalSpent:'50.00',cumulativeSpentAmount:'50.00',remainingAmount:'50.00',reviewedAt:null,
    items:args.p_payload.items,attachments:[]};
   stored={...stored,revision,items:args.p_payload.items,spentAmount:'50.00',remainingAmount:'50.00',
    settled:false,eligible:true,reconciliationState:'UNLIQUIDATED',liquidationStatus:'SUBMITTED',
    submissionCount:1,latestSubmissionId:submissionId,submissions:[entry]};
   savedReply={ok:true,submissionId,revision,submissionTotal:'50.00',spentAmount:'50.00',
    remainingAmount:'50.00',replayed:false,submissionCount:1};
   return savedReply;
  }
  throw Error('Unexpected RPC '+name);
 }};
 return {auth,api,calls,setStored(value){stored=value;},get mutations(){return calls.filter(x=>x==='frt_submit_liquidation_v2').length;}};
}
test('multiple receipts reconcile decimal cents without floating point loss',()=>{
 assert.deepEqual(validateFRTReceipts(items),{
  items:[{description:'Travel expenses',vendor:'',orInvoiceNo:'OR-1',receiptDate:'2026-11-12',amount:'18.25'},
   {description:'Materials',vendor:'',orInvoiceNo:'INV-2',receiptDate:'2026-11-13',amount:'31.75'}],
  total:'50.00'});
});
test('invalid dates, amounts, references, and zero receipts are rejected',()=>{
 for(const invalid of [[],[{...items[0],amount:'0'}],
  [{...items[0],amount:'-1'}],[{...items[0],amount:'1.234'}],
  [{...items[0],receiptDate:'2026-02-30'}],
  [{...items[0],description:' '}], [{...items[0],orInvoiceNo:'x'.repeat(151)}]])
  assert.throws(()=>validateFRTReceipts(invalid));
});
test('signed read, two-item persistence, verified readback and exact retry',async()=>{
 const f=fixture();
 const data=await loadFRTLiquidation({...f,workspaceId:ws,requestId,allowedRequestIds:[requestId]});
 const params={...f,workspaceId:ws,requestId,allowedRequestIds:[requestId],
  snapshot:data,items,submissionKey};
 const result=await submitFRTLiquidation(params);
 assert.equal(result.items.length,2);
 assert.equal(result.remainingAmount,'50.00');
 const replay=await submitFRTLiquidation(params);
 assert.equal(replay.revision,result.revision);
 assert.equal(f.mutations,2);
});
test('foreign workspace response, unlisted request, signed denial, and stale revision never succeed',async()=>{
 const f=fixture({foreign:true});
 await assert.rejects(()=>loadFRTLiquidation({...f,workspaceId:ws,requestId,allowedRequestIds:[requestId]}),/contract/i);
 const p={...fixture({denied:true}),workspaceId:ws,requestId,allowedRequestIds:[requestId],
  snapshot,items,submissionKey};
 await assert.rejects(()=>submitFRTLiquidation(p));
 const s={...fixture({stale:true}),workspaceId:ws,requestId,allowedRequestIds:[requestId],
  snapshot,items,submissionKey};
 await assert.rejects(()=>submitFRTLiquidation(s),/changed/i);
 const missing=fixture();
 await assert.rejects(()=>loadFRTLiquidation({...missing,workspaceId:ws,requestId,allowedRequestIds:[]}));
 assert.equal(missing.calls.length,0);
});
test('HTML escapes receipt purpose and does not invent banking release',()=>{
 const html=renderFRTLiquidationForm({...snapshot,submissions:[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',revision:'2026-11-13T12:00:00Z',submittedAt:'2026-11-13T12:00:00Z',totalSpent:'1.00',cumulativeSpentAmount:'1.00',remainingAmount:'99.00',reviewedAt:null,items:[{...items[0],amount:'1.00',description:'<img src=x>'}],attachments:[]}]});
 assert.doesNotMatch(html,/<img src=x>/);
 assert.match(html,/Submission history/);
 assert.match(html,/&lt;img src=x&gt;/);
 assert.doesNotMatch(html,/Bank transferred|Released amount/i);
});
test('migration enforces transaction, row lock, exact replay, revision and signed policy without legacy revocation',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261113085038_frt_wf02_signed_multi_receipt_liquidation.sql',import.meta.url),'utf8');
 for(const required of ['BEGIN;','COMMIT;','FOR UPDATE','submission_key=v_key',
  "errcode='40001'",'private.frt_current_role','LIQUIDATION_SUBMITTED',
  'frt_liquidation_snapshot','frt_submit_liquidation_v2'])
  assert.ok(sql.includes(required),required);
 assert.doesNotMatch(sql,/REVOKE EXECUTE ON FUNCTION public\.frt_submit_liquidation\(/);
});

test('draft reconciliation preserves signed amount and exact cent arithmetic',()=>{
 for(const [requested,label,balance] of [
  ['100.00','To Return','50.00'],['50.00','Balanced','0.00'],['49.99','Excess','0.01']
 ]){
  assert.deepEqual(projectFRTDraftReconciliation(requested,items),
   {totalSpent:'50.00',balanceLabel:label,balanceAmount:balance});
 }
 assert.throws(()=>projectFRTDraftReconciliation('invalid',items));
 assert.throws(()=>projectFRTDraftReconciliation('50.00',[{...items[0],amount:'1.234'}]));
 assert.deepEqual(projectFRTDraftReconciliation('0.30',[
  {...items[0],amount:'0.10'},{...items[1],amount:'0.20'}
 ]),{totalSpent:'0.30',balanceLabel:'Balanced',balanceAmount:'0.00'});
 assert.deepEqual(projectFRTDraftReconciliation('100.00',[{...items[0],amount:'20.00'}],'30.00'),
  {totalSpent:'20.00',balanceLabel:'To Return',balanceAmount:'50.00'});
});
test('draft balance markup is distinct from saved balance and escapes source data',()=>{
 const html=renderFRTLiquidationForm({...snapshot,requestedAmount:'100.00'});
 assert.match(html,/data-frt-liquidation-requested="100.00"/);
 assert.match(html,/data-frt-liquidation-draft-balance/);
 assert.match(html,/Original request/);
 assert.match(html,/Cumulative submitted/);
 assert.match(html,/data-frt-liquidation-previous-spent="0.00"/);
});

test('saved liquidation summary distinguishes To Return, Excess and Balanced states',()=>{
 const base={...snapshot,submissionCount:1,submissions:[]};
 assert.match(renderFRTLiquidationForm({...base,spentAmount:'30.00',remainingAmount:'70.00',settled:false}),/To Return/);
 assert.match(renderFRTLiquidationForm({...base,spentAmount:'105.00',remainingAmount:'-5.00',settled:true,reconciliationState:'OVERAGE_RECORDED'}),/Excess/);
 assert.match(renderFRTLiquidationForm({...base,spentAmount:'100.00',remainingAmount:'0.00',settled:true,reconciliationState:'BALANCED'}),/Balanced/);
});

test('signed readback rejects receipt totals that do not equal each historical submission',async()=>{
 const f=fixture();
 const submissionId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const revision='2026-11-13T12:00:00Z';
 f.setStored({...snapshot,eligible:true,settled:false,revision,spentAmount:'50.00',remainingAmount:'50.00',
  reconciliationState:'UNLIQUIDATED',submissionCount:1,latestSubmissionId:submissionId,
  items,submissions:[{id:submissionId,revision,submittedAt:revision,totalSpent:'49.99',
   cumulativeSpentAmount:'49.99',remainingAmount:'50.01',reviewedAt:null,items,attachments:[]}]});
 await assert.rejects(()=>loadFRTLiquidation({...f,workspaceId:ws,requestId,allowedRequestIds:[requestId]}),
  /receipt totals differ/);
});
