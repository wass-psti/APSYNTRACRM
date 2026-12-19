import test from 'node:test';
import assert from 'node:assert/strict';
import {loadFRTCompanyRequests,searchFRTRequestsReadOnly} from '../frt-finance-readonly.js';

const user='11111111-1111-4111-8111-111111111111';
const workspace='22222222-2222-4222-8222-222222222222';
const companies=[{code:'WAO',name:'WAO'},{code:'WASS',name:'WASS'},{code:'PSTI',name:'PSTI'}];
const idFor=n=>'33333333-3333-4333-8333-'+String(n).padStart(12,'0');
function row(company,n){
 return {id:idFor(n),workspace_id:workspace,company_code:company,
  voucher_no:'VIS02-'+company+'-'+n,title:'Pagination '+company+' '+n,
  status:'PENDING_APPROVAL',date_needed:'2026-12-17',filing_status:'NOT_FILED',created_at:'2026-12-17T00:00:00.000Z'};
}
function pagedApi(data){
 const calls=[];
 return {calls,api:{async rpc(name,args){
  calls.push({name,args});
  if(name!=='frt_board_list_page_safe')throw Error('Unexpected RPC '+name);
  const all=(data[args.p_company]||[]).filter(item=>!args.p_search||item.title.toLowerCase().includes(args.p_search.toLowerCase())||item.voucher_no.toLowerCase().includes(args.p_search.toLowerCase()));
  const start=args.p_after_id?all.findIndex(item=>item.id===args.p_after_id)+1:0;
  const rows=all.slice(start,start+args.p_limit);
  const hasMore=start+rows.length<all.length;
  return {rows,totalCount:all.length,hasMore,
   nextCursor:hasMore?{createdAt:'2026-12-17T00:00:00.000Z',id:rows.at(-1).id}:null};
 }}};
}
test('stable keyset reader retrieves all records beyond 100 with exact once-only coverage',async()=>{
 const all=Array.from({length:237},(_,i)=>row('WASS',i+1));
 const fixture=pagedApi({WASS:all});
 const result=await loadFRTCompanyRequests({api:fixture.api,workspaceId:workspace,companyCode:'WASS'});
 assert.equal(result.complete,true);
 assert.equal(result.totalCount,237);
 assert.equal(result.rows.length,237);
 assert.equal(result.pageCount,3);
 assert.equal(new Set(result.rows.map(item=>item.id)).size,237);
 assert.deepEqual(result.rows.map(item=>item.id),all.map(item=>item.id));
 assert.equal(fixture.calls.length,3);
 assert.deepEqual(fixture.calls.map(call=>call.args.p_after_id),[null,all[99].id,all[199].id]);
});
test('native search reads all company pages and discovers records beyond the former 100-row cap',async()=>{
 const data={
  WAO:[],WASS:[],
  PSTI:Array.from({length:105},(_,i)=>({...row('PSTI',400+i),title:'Pump station '+i}))
 };
 data.PSTI[104]={...data.PSTI[104],title:'Rare pump station replacement'};
 const fixture=pagedApi(data);
 const auth={userId:user,async getVerifiedUser(){return {id:user};}};
 const api={...fixture.api,async context(){return {user_id:user,workspace_id:workspace,profile:{status:'active'}};},async rpc(name,args){
  if(name==='frt_bootstrap')return {membership:{user_id:user,workspace_id:workspace,
   enabled:true,status:'active',role:'GENERAL_MANAGER'},companies};
  return fixture.api.rpc(name,args);
 }};
 const rows=await searchFRTRequestsReadOnly({auth,api,query:'pump station',limit:20});
 assert.equal(rows.length,20);
 assert.ok(rows.every(item=>item.companyCode==='PSTI'));
 assert.equal(fixture.calls.length,4);
 assert.ok(fixture.calls.some(call=>call.args.p_after_id===data.PSTI[99].id));
});
test('cursor reader rejects repeated IDs and non-advancing cursors',async()=>{
 let calls=0;
 const api={async rpc(){
  calls++;
  return {rows:[row('WASS',1)],totalCount:2,hasMore:true,
   nextCursor:{createdAt:'2026-12-17T00:00:00.000Z',id:idFor(1)}};
 }};
 await assert.rejects(loadFRTCompanyRequests({api,workspaceId:workspace,companyCode:'WASS',pageSize:1}),
  /repeated request|did not advance/);
 assert.equal(calls,2);
});
test('cursor reader refuses a mixed-count snapshot when records change mid-pagination',async()=>{
 let call=0;
 const api={async rpc(){
  call++;
  if(call===1)return {rows:[row('WASS',1)],totalCount:2,hasMore:true,
   nextCursor:{createdAt:'2026-12-17T00:00:00.000Z',id:idFor(1)}};
  return {rows:[row('WASS',2)],totalCount:3,hasMore:false,nextCursor:null};
 }};
 await assert.rejects(loadFRTCompanyRequests({api,workspaceId:workspace,companyCode:'WASS',pageSize:1}),
  /register changed while pages were loading/);
 assert.equal(call,2);
});
test('legacy safe-list fallback is explicitly marked incomplete',async()=>{
 const calls=[];
 const api={async rpc(name,args){
  calls.push(name);
  if(name==='frt_board_list_page_safe')throw Object.assign(Error('RPC missing'),{code:'PGRST202'});
  if(name==='frt_board_list_safe')return Array.from({length:100},(_,i)=>row('WASS',i+1));
  throw Error('Unexpected RPC '+name);
 }};
 const result=await loadFRTCompanyRequests({api,workspaceId:workspace,companyCode:'WASS'});
 assert.equal(result.complete,false);
 assert.equal(result.totalCount,null);
 assert.equal(result.rows.length,100);
 assert.deepEqual(calls,['frt_board_list_page_safe','frt_board_list_safe']);
});
