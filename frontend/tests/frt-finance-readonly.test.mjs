import {rejectRequestControls} from './support-frt-request-controls.mjs';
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
  async rpc(name,args){rejectRequestControls(name);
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
   if(name==='frt_board_list_page_safe')return {rows,totalCount:rows.length,hasMore:false,nextCursor:null};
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
   ['frt_bootstrap','frt_board_dashboard_safe','frt_liquidation_aging_company','frt_board_list_page_safe']);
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
 f.api.rpc=async(name,args)=>{rejectRequestControls(name);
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
 assert.deepEqual(f.calls.filter(x=>typeof x==='object'&&x.name==='frt_board_list_page_safe')[0].args,
  {p_workspace_id:ws,p_company:'WASS',p_search:'',p_after_created_at:null,p_after_id:null,p_limit:100});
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
 const crossed=await loadFRTFinanceReadOnly(fixture({rows:[{
  id:record,voucher_no:'X',title:'Private',status:'DONE',
  date_needed:null,company_code:'WASS'}]}));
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
 assert.ok(app.includes("fundTracker.snapshot({companyCode,includeIntercompany:state.frtFinanceView==='opex',searchQuery,\n   includeAllCompanies:state.frtFinanceView==='tracker',includeOpex:state.frtFinanceView==='opex'"));
 const adapter=readFileSync(new URL('../fund-tracker-native.js',import.meta.url),'utf8');
 assert.ok(adapter.includes('return loadFRTFinanceReadOnly({'));
 assert.match(app,/state\.frtFinance=null;state\.frtFinanceBusy=false/);
 assert.match(app,/case 'frt-finance-company'/);
 assert.doesNotMatch(app,/service_role|secretKey|supabaseAdminClient/i);
});


test('SEC14 safe dashboard/list never downgrade to financial-data-bearing legacy RPCs',async()=>{
 const f=fixture();
 const original=f.api.rpc.bind(f.api),requested=[];
 f.api.rpc=async(name,args)=>{rejectRequestControls(name);
  requested.push(name);
  if(name==='frt_board_dashboard_safe')return {
   total_requests:1,pending:1,in_progress:0,completed:0,pending_liquidation_count:0
  };
  if(name==='frt_board_list_page_safe')return {rows:[{
   id:record,company_code:'PSTI',voucher_no:'SAFE-1',
   title:'Approved visibility',status:'PENDING_APPROVAL',date_needed:'2026-11-02',filing_status:'NOT_FILED'
  }],totalCount:1,hasMore:false,nextCursor:null};
  if(name==='frt_bootstrap'||name==='frt_liquidation_aging_company')return original(name,args);
  throw Error('Forbidden legacy financial RPC: '+name);
 };
 const response=await loadFRTFinanceReadOnly(f);
 assert.equal(response.status,'PASS');
 assert.equal(response.requests.length,1);
 assert.deepEqual(requested,['frt_bootstrap','frt_board_dashboard_safe','frt_liquidation_aging_company','frt_board_list_page_safe']);
 assert.equal(response.writesAttempted,0);
});

test('SEC14 unavailable safe endpoint fails closed without a legacy fallback',async()=>{
 const f=fixture();const calls=[];
 const original=f.api.rpc.bind(f.api);
 f.api.rpc=async(name,args)=>{rejectRequestControls(name);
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
 assert.ok(app.includes("fundTracker.snapshot({companyCode,includeIntercompany:state.frtFinanceView==='opex',searchQuery,\n   includeAllCompanies:state.frtFinanceView==='tracker',includeOpex:state.frtFinanceView==='opex'"));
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
 f.api.rpc=async(name,args)=>{rejectRequestControls(name);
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


// CP-FT-COMPANY-VISIBILITY-01A: use synthetic requests only.
const registerCompanies=[
 {code:'WASS',name:'Watchdog Automation Sales & Services'},
 {code:'PSTI',name:'Process Solutions Technology Inc.'},
 {code:'WAO',name:'Watchdog Automation OPC'}
];
function registerRow(company,index,extra={}){
 return {id:'33333333-3333-4333-8333-'+String(index).padStart(12,'0'),
  workspace_id:ws,company_code:company,voucher_no:'DV-'+company+'-'+index,
  title:'Request '+company+' '+index,status:'PENDING_APPROVAL',
  date_needed:'2026-12-03',filing_status:'NOT_FILED',created_at:'2026-12-17T00:00:00.000Z',...extra};
}
function registerFixture(pages,options={}){
 const f=fixture({companies:registerCompanies,...options}),original=f.api.rpc.bind(f.api);
 f.api.rpc=async(name,args)=>{rejectRequestControls(name);
  if(name==='frt_board_list_page_safe'){
   f.calls.push({name,args});
   const source=pages[args.p_company];
   if(source instanceof Error)throw source;
   const all=source||[];
   const start=args.p_after_id?all.findIndex(row=>row.id===args.p_after_id)+1:0;
   const rows=all.slice(start,start+args.p_limit);
   const hasMore=start+rows.length<all.length;
   return {rows,totalCount:all.length,hasMore,
    nextCursor:hasMore?{createdAt:'2026-12-17T00:00:00.000Z',id:rows.at(-1).id}:null};
  }
  return original(name,args);
 };
 return f;
}
test('unified register is identical under every company selection with selected financial projection preserved',async()=>{
 const pages={WASS:[registerRow('WASS',1),registerRow('WASS',2)],
  PSTI:[registerRow('PSTI',3)],WAO:[registerRow('WAO',4)]};
 let previous;
 for(const {code} of registerCompanies){
  const f=registerFixture(pages);
  const result=await loadFRTFinanceReadOnly({...f,companyCode:code,includeAllCompanies:true,searchQuery:' Request '});
  assert.equal(result.status,'PASS');
  assert.equal(result.register.status,'PASS');
  assert.equal(result.register.requests.length,4);
  assert.deepEqual(result.register.requests.map(r=>r.companyCode),['WASS','WASS','PSTI','WAO']);
  assert.equal(result.register.requests[2].companyName,registerCompanies[1].name);
  assert.equal(result.requests.length,pages[code].length);
  assert.equal(result.analytics.companyCode,code);
  assert.equal(result.requests[0].companyCode,undefined);
  const lists=f.calls.filter(x=>x.name==='frt_board_list_page_safe').map(x=>x.args);
  assert.deepEqual(lists.map(x=>x.p_company).sort(),['PSTI','WAO','WASS']);
  assert.ok(lists.every(x=>x.p_search==='Request'&&x.p_workspace_id===ws));
  assert.equal(f.calls.filter(x=>x.name==='frt_board_dashboard_safe').length,1);
  if(previous)assert.deepEqual(result.register,previous);
  previous=result.register;
 }
});
test('three-company register retrieves every page beyond 100 with independent company counts',async()=>{
 const pages={
  WASS:Array.from({length:125},(_,i)=>registerRow('WASS',1000+i)),
  PSTI:Array.from({length:130},(_,i)=>registerRow('PSTI',2000+i)),
  WAO:Array.from({length:115},(_,i)=>registerRow('WAO',3000+i))
 };
 const f=registerFixture(pages);
 const r=await loadFRTFinanceReadOnly({...f,companyCode:'PSTI',includeAllCompanies:true});
 assert.equal(r.status,'PASS');
 assert.equal(r.paginationStatus,'COMPLETE');
 assert.equal(r.requests.length,130);
 assert.equal(r.register.status,'PASS');
 assert.equal(r.register.requests.length,370);
 assert.equal(r.register.totalCount,370);
 assert.deepEqual(r.register.companyCounts,{
  WASS:{totalCount:125,complete:true},
  PSTI:{totalCount:130,complete:true},
  WAO:{totalCount:115,complete:true}
 });
 assert.deepEqual(r.register.limitedCompanies,[]);
 assert.equal(r.analytics.companyCode,'PSTI');
 assert.equal(r.writesAttempted,0);
});
test('unified register remains complete for empty companies and excludes non-projected values',async()=>{
 const f=registerFixture({WASS:[registerRow('WASS',1,{total_amount:9999,requestor_email:'secret@example.org'})]});
 const r=await loadFRTFinanceReadOnly({...f,companyCode:'WAO',includeAllCompanies:true});
 assert.equal(r.register.status,'PASS');
 assert.equal(r.requests.length,0);
 assert.equal(r.register.requests.length,1);
 assert.doesNotMatch(JSON.stringify(r.register),/total_amount|requestor_email|secret@example/);
 assert.equal(r.writesAttempted,0);
});
test('failed or malformed foreign company pages never appear as a complete register',async()=>{
 for(const bad of [Error('unavailable'),[registerRow('WAO',2)],[registerRow('PSTI',2,{workspace_id:user})],
  [registerRow('PSTI',1)],null]){
  const pages={WASS:[registerRow('WASS',1)],PSTI:bad===null?{}:bad,WAO:[]};
  const r=await loadFRTFinanceReadOnly({...registerFixture(pages),companyCode:'WASS',includeAllCompanies:true});
  assert.equal(r.status,'PASS');
  assert.equal(r.register.status,'UNAVAILABLE');
  assert.deepEqual(r.register.requests,[]);
  assert.equal(r.requests.length,1);
 }
});
test('unified register reports exactly 100 records as complete rather than truncated',async()=>{
 const pages={WASS:Array.from({length:100},(_,i)=>registerRow('WASS',i+1)),PSTI:[],WAO:[]};
 const r=await loadFRTFinanceReadOnly({...registerFixture(pages),companyCode:'PSTI',includeAllCompanies:true});
 assert.equal(r.register.status,'PASS');
 assert.equal(r.register.requests.length,100);
 assert.equal(r.register.totalCount,100);
 assert.deepEqual(r.register.limitedCompanies,[]);
});
test('signed context changes discard the entire unified register',async()=>{
 const f=registerFixture({WASS:[registerRow('WASS',1)]},{stale:true});
 const r=await loadFRTFinanceReadOnly({...f,companyCode:'WASS',includeAllCompanies:true});
 assert.equal(r.status,'BLOCKED');
 assert.equal(r.reason,'SIGNED_CONTEXT_CHANGED');
 assert.equal(r.register,undefined);
});

test('signed registry approval stages are normalized without exposing raw financial fields',async()=>{
 const row={id:record,voucher_no:'FRT-01',title:'Operational request',
  status:'IN_PROGRESS',date_needed:'2026-11-02',filing_status:'NOT_FILED',company_code:'PSTI',
  approval_stage:'pending_gm_approval',total_amount:999999,requestor_email:'private@example.org'};
 const report=await loadFRTFinanceReadOnly(fixture({rows:[row]}));
 assert.equal(report.status,'PASS');
 assert.equal(report.requests[0].approvalStage,'pending_gm_approval');
 assert.doesNotMatch(JSON.stringify(report.requests),/total_amount|requestor_email|999999|private@example/);
 const unknown=await loadFRTFinanceReadOnly(fixture({rows:[{...row,approval_stage:'UNEXPECTED'}]}));
 assert.equal(unknown.status,'PASS');
 assert.equal(unknown.requests[0].approvalStage,'unknown');
 const legacy=await loadFRTFinanceReadOnly(fixture({rows:[{...row,approval_stage:undefined}]}));
 assert.equal(legacy.status,'PASS');
 assert.equal(Object.hasOwn(legacy.requests[0],'approvalStage'),false);
});
