import test from 'node:test';
import assert from 'node:assert/strict';
import {readFRTRegisterRows} from '../frt-request-controls.js';
import {projectFundTrackerRegistry} from '../apps/FundTracker/registry-model.js';
import {fundTrackerApplicationHref,parseFundTrackerApplicationRoute} from '../apps/FundTracker/fund-tracker-application.js';

const ws='11111111-1111-4111-8111-111111111111',a='22222222-2222-4222-8222-222222222222',b='33333333-3333-4333-8333-333333333333';
const totals={requested:'25.00',completed:'0.00',in_progress:'25.00',blocked:'0.00',pending_liquidation:'0.00',blocked_count:0,archived_count:0};
const scope={workspaceId:ws,companyCode:'WASS',search:'fixture',limit:1,filters:{requestorId:a,perspective:'lending',perspectiveCompany:'PSTI',statusFilter:'all',filingStatus:'FILED',dateFrom:'2026-12-01'}};
const row={requestor_id:a,requestor_name:'Same name',amount:'10.00',on_behalf_of:null,attachment_count:0,deadline_at:null,delete_block:null};
const payload={company_code:'WASS',matching:5,rows:[row],totals,requestors:[{id:a,name:'Same name',count:5},{id:b,name:'Same name',count:3}]};

test('register facets are signed server predicates, bounded rows and exact requestor count',async()=>{
 const calls=[];
 const result=await readFRTRegisterRows({...scope,api:{rpc:async(name,args)=>{calls.push({name,args});return payload;}}});
 assert.deepEqual(calls,[{name:'frt_register_page_v2',args:{p_workspace_id:ws,p_company:'WASS',p_search:'fixture',p_limit:1,p_requestor_id:a,p_perspective:'lending',p_perspective_company:'PSTI',p_status:'all',p_filing:'FILED',p_date_from:'2026-12-01',p_date_to:null}}]);
 assert.equal(result.matching,5);assert.equal(result.rows.length,1);
 assert.equal(result.requestors.length,2);assert.equal(result.totals.requested,'25.00');
});

test('new scoped filters fail closed on missing RPC or mismatched signed count',async()=>{
 await assert.rejects(()=>readFRTRegisterRows({...scope,api:{rpc:async()=>{throw Object.assign(Error('missing'),{code:'PGRST202'});}}}),/filters unavailable/);
 await assert.rejects(()=>readFRTRegisterRows({...scope,api:{rpc:async()=>({...payload,matching:2})}}),/facet contract invalid/);
 const denial=Object.assign(Error('forbidden'),{status:403});
 await assert.rejects(()=>readFRTRegisterRows({...scope,api:{rpc:async()=>{throw denial;}}}),error=>error===denial);
});

test('record link preserves URL facets for return and clear removes facets',()=>{
 const companyCode='PSTI';const hash=fundTrackerApplicationHref({companyCode,recordCompanyCode:'WASS',recordId:b,requestorId:a,perspective:'borrowing'});
 const route=parseFundTrackerApplicationRoute(hash);
 assert.equal(route.record.companyCode,'WASS');assert.equal(route.returnCompanyCode,'PSTI');
 assert.equal(route.requestorId,a);assert.equal(route.perspective,'borrowing');
 assert.ok(!fundTrackerApplicationHref({companyCode,requestorId:'',perspective:'global'}).includes('requestor='));
});

test('matching KPI and options use authoritative complete scope, never loaded subset',()=>{
 const result={companyCode:'WASS',companies:[{code:'WASS'},{code:'PSTI'}],summary:{total_requests:100},requests:[],register:{
 status:'PARTIAL',exactFacets:true,matching:8,requests:[{requestId:a,requestorId:a,companyCode:'WASS',dateNeeded:'2026-12-29',status:'DONE',filingStatus:'FILED'}],
 companyCounts:{WASS:{totalCount:5,requestors:[{id:a,name:'Same name',count:5},{id:b,name:'Same name',count:3}]},PSTI:{totalCount:3,requestors:[{id:a,name:'Same name',count:3}]}},canLoadMore:true}};
 const model=projectFundTrackerRegistry({result,requestorId:a,perspective:'lending'});
 assert.equal(model.exactMatchCount,8);assert.equal(model.filteredRows.length,1);
 assert.equal(model.requestorOptions.length,2);assert.equal(model.requestorOptions.find(x=>x.id===a).count,8);
 assert.equal(projectFundTrackerRegistry({result,registerCompany:'PSTI',requestorId:a,perspective:'lending'}).exactMatchCount,3);
 const failed=projectFundTrackerRegistry({result:{...result,register:{...result.register,exactFacets:false}},requestorId:a,perspective:'lending'});
 assert.equal(failed.filteredRows.length,0);assert.equal(failed.facetUnavailable,true);
});
