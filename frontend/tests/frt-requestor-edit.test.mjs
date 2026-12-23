import {rejectRequestControls} from './support-frt-request-controls.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {frtReferenceActions,projectFundTrackerRegistry} from '../apps/FundTracker/registry-model.js';
import {loadFRTFinanceReadOnly} from '../frt-finance-readonly.js';

const ws='22222222-2222-4222-8222-222222222222';
const actor='11111111-1111-4111-8111-111111111111';
const second='11111111-1111-4111-8111-111111111112';
const own='33333333-3333-4333-8333-333333333333';
const other='33333333-3333-4333-8333-333333333334';
const foreign='33333333-3333-4333-8333-333333333335';
const mockRow=(id,company,flag)=>({
 id,workspace_id:ws,company_code:company,voucher_no:'QA-'+id.slice(-3),
 title:'Synthetic',date_needed:'2026-12-11',status:'PENDING_APPROVAL',filing_status:'NOT_FILED',
 ...(flag===undefined?{}:{can_edit_own:flag})
});
function fixture(options={}){
 const {role='REQUESTOR',changed=false,invalidCompany=false,actorId=actor}=options;
 // Distinguish an explicitly missing flag from the default positive fixture.
 const flag=Object.hasOwn(options,'flag')?options.flag:true;
 let count=0;
 const auth={userId:actorId,async getVerifiedUser(){return {id:++count>1&&changed?second:actorId}}};
 const api={async context(){return {user_id:actorId,workspace_id:ws,profile:{status:'active'}}},async rpc(name,args){rejectRequestControls(name);
  if(name==='frt_bootstrap')return {membership:{user_id:actorId,workspace_id:ws,enabled:true,status:'active',role},companies:[{code:'WASS',name:'WASS'},{code:'WAO',name:'WAO'}]};
  if(name==='frt_board_dashboard_safe')return {total_requests:2,pending:2,in_progress:0,completed:0,pending_liquidation_count:0};
  if(name==='frt_board_list_page_safe'){const rows=args.p_company==='WASS'?[mockRow(own,'WASS',flag),mockRow(other,'WASS',undefined)]:[mockRow(foreign,invalidCompany?'PSTI':'WAO',false)];return {rows,totalCount:rows.length,hasMore:false,nextCursor:null};}
  if(name==='frt_liquidation_aging_company')return null;
  throw Error('Unexpected RPC '+name);
 }};
 return {auth,api,companyCode:'WASS',includeAllCompanies:true};
}
const edit=(row,role,busy=false)=>frtReferenceActions(row,role,busy).menu.find(action=>action.label==='Edit Request');

test('selected company projection preserves own flag only',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture());
 assert.equal(r.status,'PASS');assert.equal(r.requests[0].canEditOwn,true);
 assert.equal(Object.hasOwn(r.requests[1],'canEditOwn'),false);
});
test('unified register retains own flag and other row visibility',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture());
 assert.equal(r.register.status,'PASS');assert.equal(r.register.requests.length,3);
 assert.equal(r.register.requests[0].canEditOwn,true);
 assert.equal(Object.hasOwn(r.register.requests[2],'canEditOwn'),false);
});
test('own edit is enabled through actual registry projection',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture());
 const p=projectFundTrackerRegistry({result:r});const a=edit(p.rows.find(x=>x.requestId===own),r.role);
 assert.equal(a.disabled,false);assert.equal(a.action,'frt-ui-dialog');assert.equal(a.section,'edit');
});
test('another request is disabled through actual registry',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture());const p=projectFundTrackerRegistry({result:r});
 assert.equal(edit(p.rows.find(x=>x.requestId===other),r.role).disabled,true);
});
test('attachment metadata augmentation preserves edit eligibility',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture());
 const p=projectFundTrackerRegistry({result:{...r,attachmentCounts:{[own]:1}}});const a=p.rows.find(x=>x.requestId===own);
 assert.equal(a.attachmentCount,1);assert.equal(edit(a,r.role).disabled,false);
});
for(const flag of [false,'true',1,null,undefined])test('non-boolean-positive flag is ignored '+String(flag),async()=>{
 const r=await loadFRTFinanceReadOnly(fixture({flag}));
 assert.equal(Object.hasOwn(r.requests[0],'canEditOwn'),false);assert.equal(edit(r.requests[0],r.role).disabled,true);
});
for(const role of ['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER'])test('existing finance role retained '+role,async()=>{
 const r=await loadFRTFinanceReadOnly(fixture({role}));
 assert.equal(Object.hasOwn(r.requests[0],'canEditOwn'),false);assert.equal(edit(r.requests[0],role).disabled,false);assert.equal(edit(r.requests[1],role).disabled,false);
});
test('busy action stays disabled and unrelated actions unchanged',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture());const a=frtReferenceActions(r.requests[0],r.role,true);
 assert.equal(a.menu[5].disabled,true);assert.equal(a.menu[6].disabled,true);assert.equal(a.menu[7].disabled,true);
});
test('identity change during signed read invalidates entire result',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture({changed:true}));
 assert.equal(r.status,'BLOCKED');assert.equal(r.reason,'SIGNED_CONTEXT_CHANGED');assert.equal(r.requests.length,0);
});
test('foreign company mismatched scope is rejected',async()=>{
 const r=await loadFRTFinanceReadOnly(fixture({invalidCompany:true}));
 assert.equal(r.status,'PASS');assert.equal(r.register.status,'UNAVAILABLE');assert.deepEqual(r.register.requests,[]);
});
test('new actor receives only fresh actor-specific flags',async()=>{
 const a=await loadFRTFinanceReadOnly(fixture());const b=await loadFRTFinanceReadOnly(fixture({actorId:second,flag:false}));
 assert.equal(edit(a.requests[0],a.role).disabled,false);assert.equal(edit(b.requests[0],b.role).disabled,true);
});
