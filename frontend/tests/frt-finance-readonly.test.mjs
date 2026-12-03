import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadFRTFinanceReadOnly} from '../frt-finance-readonly.js';
import {renderFRTFinanceReadOnly} from '../frt-finance-ui.js';
const user='11111111-1111-4111-8111-111111111111';
const ws='22222222-2222-4222-8222-222222222222';
const record='33333333-3333-4333-8333-333333333333';
function fixture({denied=false,wrongMember=false,stale=false,badCount=false,
 analyticsData={requested_total:'10000.00',spent_total:'2500.00',
  top_categories:[{category:'Supplies',requested_amount:'7000.00'}],
  monthly_trend:['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'].map(month=>({
   month,requested_amount:'1000.00',spent_amount:'250.00'
  }))},
 companies=[{code:'PSTI',name:'Process Solutions Technology Inc.'},{code:'WASS',name:'Watchdog'}],
 rows=[{id:record,voucher_no:'FRT-01',title:'Operational request',
 status:'PENDING_APPROVAL',date_needed:'2026-11-02',filing_status:'NOT_FILED',company_code:'PSTI',
 total_amount:10000,requestor:'private person',requestor_email:'secret@example.org'}]}={}){
 const calls=[];let verifications=0;
 const auth={userId:user,async getVerifiedUser(){verifications++;return {
  id:stale&&verifications>1?'44444444-4444-4444-8444-444444444444':user
 };}};
 const api={
  async context(){calls.push('context');return {
   user_id:user,workspace_id:ws,profile:{status:'active'}
  };},
  async rpc(name,args){
   calls.push({name,args});
   if(name==='frt_bootstrap'){
    if(denied)throw Object.assign(Error('internal secret'),{status:403});
    return {membership:{workspace_id:ws,user_id:wrongMember?record:user,
      role:'FINANCE_APPROVER',enabled:true,status:'active',
      email:'secret@example.org'},companies};
   }
   if(name==='frt_board_dashboard_safe'){
    return {total_requests:badCount?'1':1,pending:1,in_progress:0,
     completed:0,pending_liquidation_count:0,total_amount:100000,
     released:999999,...analyticsData,company_code:args.p_company};
   }
   if(name==='frt_board_list_safe')return rows.filter(row=>row.company_code===args.p_company);
   if(name==='frt_liquidation_aging_company')return {company_code:args.p_company,
    pending_total:0,awaiting_bank_execution:0,on_track:0,due_soon:0,overdue:0,completed:0,
    source:'STAFF_RECORDED_BANK_EVIDENCE',deadline_hours:72};
   throw Error('Unexpected RPC '+name);
  }
 };
 return {auth,api,calls};
}
test('authorized FRT board integration reads only signed domain RPCs and removes secret finance fields',async()=>{
 const f=fixture();
 const report=await loadFRTFinanceReadOnly(f);
 assert.equal(report.status,'PASS');
 assert.equal(report.role,'FINANCE_APPROVER');
 assert.equal(report.companyCode,'PSTI');
 assert.equal(report.summary.total_requests,1);
 assert.equal(report.requests.length,1);
 assert.deepEqual(f.calls.filter(x=>typeof x==='object').map(x=>x.name),
   ['frt_bootstrap','frt_board_dashboard_safe','frt_board_list_safe','frt_board_list_safe','frt_liquidation_aging_company']);
 assert.ok(!f.calls.some(x=>typeof x==='object'&&/create|update|delete|admin_set|request_action/i.test(x.name)));
 assert.equal(report.writesAttempted,0);
 const out=JSON.stringify(report);
 assert.doesNotMatch(out,/secret@example|requestor|total_amount|attachments/i);
 assert.equal(report.analytics.requestedTotal,'10000.00');
 assert.equal(report.analytics.spentTotal,'2500.00');
 assert.equal(report.analytics.topCategories[0].requestedAmount,'7000.00');
 assert.equal(report.analytics.monthlyTrend.length,6);
 assert.deepEqual(report.requests[0],{
  requestId:record,voucher:'FRT-01',title:'Operational request',status:'PENDING_APPROVAL',
  dateNeeded:'2026-11-02',filingStatus:'NOT_FILED'
 });
});
test('intercompany ledger snapshot is loaded only when the OPEX view requests it',async()=>{
 const f=fixture();
 const original=f.api.rpc.bind(f.api);
 f.api.rpc=async(name,args)=>{
  if(name==='frt_ic_snapshot'){f.calls.push({name,args});return {};}
  return original(name,args);
 };
 const normal=await loadFRTFinanceReadOnly(f);
 assert.equal(normal.status,'PASS');
 assert.equal(normal.icStatus,'NOT_REQUESTED');
 assert.ok(!f.calls.some(x=>typeof x==='object'&&x.name==='frt_ic_snapshot'));
 const opex=await loadFRTFinanceReadOnly({...f,includeIntercompany:true});
 assert.equal(opex.status,'PASS');
 assert.equal(opex.icStatus,'INVALID_CONTRACT');
 assert.ok(f.calls.some(x=>typeof x==='object'&&x.name==='frt_ic_snapshot'));
});

test('company selection must match a signed FRT bootstrap company before data calls',async()=>{
 const f=fixture();
 const response=await loadFRTFinanceReadOnly({...f,companyCode:'OTHER'});
 assert.equal(response.status,'BLOCKED');
 assert.equal(response.reason,'UNAUTHORIZED_COMPANY_SELECTION');
 assert.deepEqual(f.calls.filter(x=>typeof x==='object').map(x=>x.name),['frt_bootstrap']);
});
test('valid company switching sends exact workspace/company filters to existing RPCs',async()=>{
 const f=fixture({rows:[]});
 const r=await loadFRTFinanceReadOnly({...f,companyCode:'WASS'});
 assert.equal(r.status,'PASS');
 assert.equal(r.companyCode,'WASS');
 assert.deepEqual(f.calls.filter(x=>typeof x==='object'&&x.name==='frt_board_dashboard_safe')[0].args,
  {p_workspace_id:ws,p_company:'WASS'});
 assert.deepEqual(f.calls.filter(x=>typeof x==='object'&&x.name==='frt_board_list_safe').map(x=>x.args),[
  {p_workspace_id:ws,p_company:'PSTI',p_search:''},
  {p_workspace_id:ws,p_company:'WASS',p_search:''}
 ]);
});
test('signed denial and mismatched membership fail closed',async()=>{
 const denied=await loadFRTFinanceReadOnly(fixture({denied:true}));
 assert.equal(denied.status,'BLOCKED');
 assert.equal(denied.reason,'FRT_ACCESS_DENIED');
 const f=fixture({wrongMember:true});
 const invalid=await loadFRTFinanceReadOnly(f);
 assert.equal(invalid.status,'BLOCKED');
 assert.equal(invalid.reason,'FRT_ROLE_OR_COMPANY_CONTRACT_INVALID');
 assert.ok(!f.calls.some(x=>typeof x==='object'&&x.name==='frt_board_dashboard_safe'));
});
test('stale identity, invalid counts, mismatched company and unexpected rows cannot PASS',async()=>{
 const stale=await loadFRTFinanceReadOnly(fixture({stale:true}));
 assert.equal(stale.reason,'SIGNED_CONTEXT_CHANGED');
 const bad=await loadFRTFinanceReadOnly(fixture({badCount:true}));
 assert.equal(bad.reason,'FRT_FINANCE_READ_CONTRACT_INVALID');
 const crossedFixture=fixture({rows:[]});
 const crossedRpc=crossedFixture.api.rpc.bind(crossedFixture.api);
 crossedFixture.api.rpc=async(name,args)=>name==='frt_board_list_safe'?
  [{id:record,voucher_no:'X',title:'Private',status:'DONE',date_needed:null,
    filing_status:'FILED',company_code:'OTHER'}]:crossedRpc(name,args);
 const crossed=await loadFRTFinanceReadOnly(crossedFixture);
 assert.equal(crossed.reason,'FRT_REQUEST_ROW_CONTRACT_INVALID');
});
test('empty company list is a safe empty state, never a fabricated finance amount',async()=>{
 const f=fixture({companies:[]});
 const r=await loadFRTFinanceReadOnly(f);
 assert.equal(r.status,'PASS');
 assert.equal(r.summary,null);
 assert.deepEqual(r.companies,[]);
 assert.ok(!f.calls.some(x=>typeof x==='object'&&x.name==='frt_board_dashboard_safe'));
});
test('FRT board UI escapes names, company codes, vouchers and status',()=>{
 const html=renderFRTFinanceReadOnly({result:{
  status:'PASS',role:'FINANCE_APPROVER',
  companies:[{code:'PSTI',name:'<img onerror=alert(1)>'}],companyCode:'PSTI',
  summary:{total_requests:1,pending:0,in_progress:0,completed:0,
   pending_liquidation_count:0},
  requests:[{voucher:'<svg onload=alert(1)>',title:'A & B',
   status:'<script>alert(1)</script>',dateNeeded:'2026-11-02'}]
 }});
 assert.match(html,/&lt;img onerror/);
 assert.match(html,/&lt;svg onload/);
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/A &amp; B/);
 assert.doesNotMatch(html,/<script>|<svg onload|<img onerror/);
 assert.doesNotMatch(html,/bank account|1000000|requestor_email/i);
});
test('blocked board UI never renders request content or permission-changing controls',()=>{
 const html=renderFRTFinanceReadOnly({result:{status:'BLOCKED',
  reason:'FRT_ACCESS_DENIED',requests:[{title:'DO_NOT_RENDER'}]}});
 assert.match(html,/FRT_ACCESS_DENIED/);
 assert.doesNotMatch(html,/DO_NOT_RENDER|data-action="frt-create|data-action="frt-update/);
});
test('SEC12 is attached only to the existing named FRT board and keeps no finance data after logout',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/moduleByBoardName\(b\.name\)\?\.key==='frt'/);
 assert.ok(app.includes("fundTracker.snapshot({companyCode,includeIntercompany:state.frtFinanceView==='opex',searchQuery}"));
 const adapter=readFileSync(new URL('../fund-tracker-native.js',import.meta.url),'utf8');
 assert.ok(adapter.includes('return loadFRTFinanceReadOnly({'));
 assert.match(app,/state\.frtFinance=null;state\.frtFinanceBusy=false/);
 assert.match(app,/case 'frt-finance-company'/);
 assert.doesNotMatch(app,/service_role|secretKey|supabaseAdminClient/i);
});


test('SEC14 safe dashboard/list never downgrade to financial-data-bearing legacy RPCs',async()=>{
 const f=fixture();
 const original=f.api.rpc.bind(f.api),requested=[];
 f.api.rpc=async(name,args)=>{
  requested.push(name);
  if(name==='frt_board_dashboard_safe')return {
   total_requests:1,pending:1,in_progress:0,completed:0,pending_liquidation_count:0
  };
  if(name==='frt_board_list_safe')return [{
   id:args.p_company==='PSTI'?record:'44444444-4444-4444-8444-444444444444',
   company_code:args.p_company,voucher_no:'SAFE-1',
   title:'Approved visibility',status:'PENDING_APPROVAL',date_needed:'2026-11-02',filing_status:'NOT_FILED'
  }];
  if(name==='frt_bootstrap'||name==='frt_liquidation_aging_company')return original(name,args);
  throw Error('Forbidden legacy financial RPC: '+name);
 };
 const response=await loadFRTFinanceReadOnly(f);
 assert.equal(response.status,'PASS');
 assert.equal(response.requests.length,1);
 assert.deepEqual(requested,['frt_bootstrap','frt_board_dashboard_safe','frt_board_list_safe','frt_board_list_safe','frt_liquidation_aging_company']);
 assert.equal(response.writesAttempted,0);
});

test('SEC14 unavailable safe endpoint fails closed without a legacy fallback',async()=>{
 const f=fixture();const calls=[];
 const original=f.api.rpc.bind(f.api);
 f.api.rpc=async(name,args)=>{
  calls.push(name);
  if(name==='frt_bootstrap')return original(name,args);
  throw Object.assign(Error('RPC missing'),{code:'PGRST202'});
 };
 const response=await loadFRTFinanceReadOnly(f);
 assert.equal(response.status,'BLOCKED');
 assert.equal(response.reason,'FRT_READONLY_RPC_MISSING');
 assert.ok(!calls.includes('frt_dashboard'));
 assert.ok(!calls.includes('frt_list_requests'));
});

test('SEC14 production board entry always requests server-restricted reads',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.ok(app.includes("fundTracker.snapshot({companyCode,includeIntercompany:state.frtFinanceView==='opex',searchQuery}"));
 const adapter=readFileSync(new URL('../fund-tracker-native.js',import.meta.url),'utf8');
 assert.ok(adapter.includes('return loadFRTFinanceReadOnly({'));
 assert.doesNotMatch(readFileSync(new URL('../frt-finance-readonly.js',import.meta.url),'utf8'),
  /frt_list_requests|frt_dashboard|secureContracts/);
});


test('financial aggregates use only the signed selected company and expose aggregate fields',async()=>{
 const f=fixture();
 const r=await loadFRTFinanceReadOnly(f);
 assert.equal(r.status,'PASS');
 assert.equal(r.analyticsStatus,'PASS');
 assert.deepEqual(r.analytics,{
  companyCode:'PSTI',requestedTotal:'10000.00',spentTotal:'2500.00',
  topCategories:[{category:'Supplies',requestedAmount:'7000.00'}],
  monthlyTrend:['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'].map(month=>({
   month,requestedAmount:'1000.00',spentAmount:'250.00'
  }))
 });
 const call=f.calls.find(x=>typeof x==='object'&&x.name==='frt_board_dashboard_safe');
 assert.deepEqual(call.args,{p_workspace_id:ws,p_company:'PSTI'});
 assert.equal(r.writesAttempted,0);
 assert.doesNotMatch(JSON.stringify(r.analytics),/requestId|voucher|recipient|bank|vendor|invoice|requestor/i);
});

test('older signed dashboard projections preserve tracker availability without aggregate fields',async()=>{
 const f=fixture(),original=f.api.rpc.bind(f.api);
 f.api.rpc=async(name,args)=>{
  if(name==='frt_board_dashboard_safe'){
   const dashboard=await original(name,args);
   return Object.fromEntries(Object.entries(dashboard).filter(([key])=>
    !['company_code','requested_total','spent_total','top_categories','monthly_trend'].includes(key)));
  }
  return original(name,args);
 };
 const r=await loadFRTFinanceReadOnly(f);
 assert.equal(r.status,'PASS');
 assert.equal(r.analytics,null);
 assert.equal(r.analyticsStatus,'UNAVAILABLE');
 assert.equal(r.requests.length,1);
 assert.equal(r.summary.total_requests,1);
});

test('invalid financial aggregates remain unavailable without blocking request reads',async()=>{
 const f=fixture({analyticsData:{
  requested_total:'100000.00',spent_total:'2500.00',
  top_categories:[{category:'<script>',requested_amount:'7000.00'}],
  monthly_trend:['2026-06','2026-07','2026-08','2026-10','2026-11','2026-12'].map(month=>({
   month,requested_amount:'1000.00',spent_amount:'250.00'
  }))
 }});
 const r=await loadFRTFinanceReadOnly(f);
 assert.equal(r.status,'PASS');
 assert.equal(r.analytics,null);
 assert.equal(r.analyticsStatus,'INVALID_CONTRACT');
});

test('financial analytics company mismatch and malformed money are rejected',async()=>{
 const f=fixture({analyticsData:{
  requested_total:'NaN',spent_total:'-1.00',top_categories:[],
  monthly_trend:['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'].map(month=>({
   month,requested_amount:'1.00',spent_amount:'0.00'
  }))
 }});
 const r=await loadFRTFinanceReadOnly(f);
 assert.equal(r.status,'PASS');
 assert.equal(r.analytics,null);
 assert.equal(r.analyticsStatus,'INVALID_CONTRACT');
});

test('unified register aggregates safe rows from every signed company and retains origin labels',async()=>{
 const psti={id:record,voucher_no:'PSTI-01',title:'PSTI request',status:'PENDING_APPROVAL',
  date_needed:'2026-11-02',filing_status:'NOT_FILED',company_code:'PSTI'};
 const wassId='44444444-4444-4444-8444-444444444444';
 const wass={...psti,id:wassId,voucher_no:'WASS-01',title:'WASS request',company_code:'WASS'};
 const f=fixture({rows:[psti,wass]});
 const report=await loadFRTFinanceReadOnly(f);
 assert.equal(report.status,'PASS');
 assert.equal(report.requests.length,1);
 assert.equal(report.requests[0].title,'PSTI request');
 assert.deepEqual(report.allCompanyRequests.map(row=>[row.companyCode,row.companyName,row.title]),[
  ['PSTI','Process Solutions Technology Inc.','PSTI request'],
  ['WASS','Watchdog','WASS request']
 ]);
 assert.equal(report.allCompanyRequestCount,2);
 assert.equal(report.allCompanyTruncated,false);
 assert.deepEqual(f.calls.filter(call=>typeof call==='object'&&call.name==='frt_board_list_safe')
  .map(call=>call.args.p_company),['PSTI','WASS']);
});
test('unified register rejects partial company reads and duplicate cross-company request IDs',async()=>{
 const partial=fixture();
 const original=partial.api.rpc.bind(partial.api);
 partial.api.rpc=async(name,args)=>{
  if(name==='frt_board_list_safe'&&args.p_company==='WASS')
   throw Object.assign(Error('read unavailable'),{status:503});
  return original(name,args);
 };
 const failed=await loadFRTFinanceReadOnly(partial);
 assert.equal(failed.status,'BLOCKED');
 assert.equal(failed.allCompanyRequests.length,0);
 const duplicate=fixture({rows:[
  {id:record,voucher_no:'A',title:'PSTI',status:'DONE',date_needed:null,filing_status:'FILED',company_code:'PSTI'},
  {id:record,voucher_no:'B',title:'WASS',status:'DONE',date_needed:null,filing_status:'FILED',company_code:'WASS'}
 ]});
 const rejected=await loadFRTFinanceReadOnly(duplicate);
 assert.equal(rejected.status,'BLOCKED');
 assert.equal(rejected.reason,'FRT_REQUEST_ROW_CONTRACT_INVALID');
});
test('unified register discloses the existing 100-row per-company limit',async()=>{
 const rows=Array.from({length:100},(_,index)=>({
  id:'55555555-5555-4555-8555-'+String(index+1).padStart(12,'0'),
  voucher_no:'W-'+index,title:'WASS '+index,status:'DONE',date_needed:null,
  filing_status:'FILED',company_code:'WASS'
 }));
 const f=fixture({companies:[{code:'WASS',name:'Watchdog'}],rows});
 const report=await loadFRTFinanceReadOnly(f);
 assert.equal(report.status,'PASS');
 assert.equal(report.allCompanyRequests.length,100);
 assert.equal(report.allCompanyTruncated,true);
 assert.equal(report.allCompanyVisibleLimit,100);
});
