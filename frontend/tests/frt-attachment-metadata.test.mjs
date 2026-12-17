import test from 'node:test';
import assert from 'node:assert/strict';
import {loadFRTAttachmentCounts,loadFRTAttachmentCountsByCompany,loadFRTAttachmentPage,projectFRTAttachmentRows,resolveFRTAttachmentRequest,hydrateFRTAttachmentCounts} from '../frt-attachment-metadata.js';
import {frtReferenceActions} from '../apps/FundTracker/registry-model.js';
const workspaceId='22222222-2222-4222-8222-222222222222',requestId='11111111-1111-4111-8111-111111111111';
const other='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444';
const path=workspaceId+'/'+requestId+'/'+other+'.pdf';
const row={id,workspace_id:workspaceId,fund_request_id:requestId,file_name:'receipt.pdf',mime_type:'application/pdf',
 file_size:12,category:'supporting_document',created_at:'2026-12-11T00:00:00Z',object_path:path};
const scope={workspaceId,requestId,companyCode:'WASS'};
test('metadata request sends only bounded signed RPC filters and preserves verified object path',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push({name,args});return [row];}};
 const page=await loadFRTAttachmentPage({api,...scope});
 assert.deepEqual(calls,[{name:'frt_reference_read',args:{p_workspace_id:workspaceId,p_kind:'attachments',
  p_company:'WASS',p_request_id:requestId,p_limit:51,p_offset:0}}]);
 assert.equal(page.items[0].path,path);assert.equal(page.items[0].size,12);assert.equal(page.hasMore,false);
});
test('unavailable object remains metadata; foreign scope, mismatched paths and invalid sizes rejected',()=>{
 assert.equal(projectFRTAttachmentRows([{...row,object_path:null}],scope)[0].path,null);
 for(const bad of [{...row,workspace_id:other},{...row,fund_request_id:other},
  {...row,object_path:other+'/'+requestId+'/'+id},{...row,file_size:-1},{...row,file_size:16*1024*1024}]){
  assert.throws(()=>projectFRTAttachmentRows([bad],scope),/metadata/);
 }
 assert.throws(()=>projectFRTAttachmentRows([row,row],scope),/metadata/);
});
test('count projection distinguishes zero, unknown, and foreign request rows',async()=>{
 const counts=await loadFRTAttachmentCounts({api:{rpc:async()=>[{request_id:requestId,count:0},{request_id:other,count:3}]},
  workspaceId,companyCode:'WASS',requestIds:[requestId,id]});
 assert.equal(counts[requestId],0);assert.equal(counts[id],undefined);assert.equal(counts[other],undefined);
});
test('attachment count metadata paginates beyond 100 request rows',async()=>{
 const all=Array.from({length:235},(_,i)=>({request_id:'55555555-5555-4555-8555-'+String(i+1).padStart(12,'0'),count:i%3}));
 const calls=[],api={rpc:async(name,args)=>{calls.push(args.p_offset);return all.slice(args.p_offset,args.p_offset+args.p_limit);}};
 const counts=await loadFRTAttachmentCounts({api,workspaceId,companyCode:'WASS',requestIds:all.map(row=>row.request_id)});
 assert.equal(Object.keys(counts).length,235);
 assert.deepEqual(calls,[0,100,200]);
});
test('paperclip shown only for verified positive counts; metadata action uses existing dialog delegation',()=>{
 const request={requestId,title:'Example'};
 for(const count of [undefined,0,2]){
  const actions=frtReferenceActions({...request,attachmentCount:count},'GENERAL_MANAGER');
  assert.equal(actions.quick.some(a=>a.icon==='paperclip'),count===2);
  assert.equal(actions.menu[1].disabled,count===undefined);
  assert.equal(actions.menu[2].disabled,count!==2);
  assert.equal(actions.quick[1].disabled,count===undefined);
  if(count===undefined)assert.equal(actions.quick[1].title,'Attachment metadata unavailable — refresh to retry');
  if(count!==undefined)assert.equal(actions.menu[1].section,'attachments');
 }
});

const companyRows=[
 {code:'WASS',name:'Watchdog Automation Sales & Services'},
 {code:'WAO',name:'Watchdog Automation OPC'},
 {code:'PSTI',name:'PLC Systems Technik, Inc.'}
];
test('unified attachment counts are loaded for each originating company',async()=>{
 const calls=[];
 const ids={
  WASS:'11111111-1111-4111-8111-111111111111',
  WAO:'33333333-3333-4333-8333-333333333333',
  PSTI:'44444444-4444-4444-8444-444444444444'
 };
 const api={rpc:async(name,args)=>{
  calls.push({name,args});
  return [{request_id:ids[args.p_company],count:args.p_company==='PSTI'?0:1}];
 }};
 const result=await loadFRTAttachmentCountsByCompany({
  api,workspaceId,companies:companyRows,
  requests:Object.entries(ids).map(([companyCode,requestId])=>({companyCode,requestId})),
  fallbackCompanyCode:'WASS'
 });
 assert.deepEqual(calls.map(call=>call.args.p_company).sort(),['PSTI','WAO','WASS']);
 assert.equal(result.counts[ids.WASS],1);
 assert.equal(result.counts[ids.WAO],1);
 assert.equal(result.counts[ids.PSTI],0);
 assert.deepEqual(result.unavailableCompanies,[]);
});
test('signed snapshot hydration is reapplied after background refresh for WAO, WASS and PSTI',async()=>{
 const ids={WASS:requestId,WAO:other,PSTI:id},calls=[];
 const snapshot=()=>({status:'PASS',companyCode:'WASS',companies:companyRows,
  requests:[{requestId,title:'WASS request'}],
  register:{status:'PASS',requests:Object.entries(ids).map(([companyCode,requestId])=>({companyCode,requestId}))}});
 const api={rpc:async(name,args)=>{
  calls.push(args.p_company);
  return [{request_id:ids[args.p_company],count:args.p_company==='PSTI'?0:args.p_company==='WAO'?1:2}];
 }};
 const initial=await hydrateFRTAttachmentCounts({api,workspaceId,result:snapshot()});
 const refreshed=await hydrateFRTAttachmentCounts({api,workspaceId,result:snapshot()});
 for(const result of [initial,refreshed]){
  assert.equal(result.attachmentCounts[ids.WASS],2);
  assert.equal(result.attachmentCounts[ids.WAO],1);
  assert.equal(result.attachmentCounts[ids.PSTI],0);
 }
 assert.deepEqual(calls.sort(),['PSTI','PSTI','WAO','WAO','WASS','WASS']);
});
test('snapshot hydration falls back to the selected company when the unified register is unavailable',async()=>{
 const calls=[];
 const result=await hydrateFRTAttachmentCounts({api:{rpc:async(name,args)=>{
  calls.push(args.p_company);return [{request_id:requestId,count:2}];
 }},workspaceId,result:{status:'PASS',companyCode:'WASS',companies:companyRows,
  requests:[{requestId,title:'WASS request'}],register:{status:'UNAVAILABLE',requests:[]}}});
 assert.deepEqual(calls,['WASS']);
 assert.equal(result.attachmentCounts[requestId],2);
});

test('one company metadata outage does not disable other companies',async()=>{
 const ids={WASS:requestId,WAO:other,PSTI:id};
 const result=await loadFRTAttachmentCountsByCompany({
  api:{rpc:async(name,args)=>{
   if(args.p_company==='WAO')throw Error('WAO metadata temporarily unavailable');
   return [{request_id:ids[args.p_company],count:args.p_company==='PSTI'?0:2}];
  }},
  workspaceId,companies:companyRows,
  requests:Object.entries(ids).map(([companyCode,requestId])=>({companyCode,requestId}))
 });
 assert.equal(result.counts[requestId],2);
 assert.equal(result.counts[id],0);
 assert.equal(result.counts[other],undefined);
 assert.deepEqual(result.unavailableCompanies,['WAO']);
});
test('attachment actions resolve the request company from the unified register',()=>{
 const report={companyCode:'WASS',companies:companyRows,
  requests:[{requestId,title:'WASS request'}],
  register:{status:'PASS',requests:[
   {requestId:other,companyCode:'WAO',title:'WAO request'},
   {requestId:id,companyCode:'PSTI',title:'PSTI request'}
  ]}};
 assert.deepEqual(resolveFRTAttachmentRequest(report,other),
  {requestId:other,companyCode:'WAO',title:'WAO request'});
 assert.deepEqual(resolveFRTAttachmentRequest(report,id),
  {requestId:id,companyCode:'PSTI',title:'PSTI request'});
 assert.equal(resolveFRTAttachmentRequest(report,requestId).companyCode,'WASS');
 assert.equal(resolveFRTAttachmentRequest(report,'55555555-5555-4555-8555-555555555555'),null);
 assert.equal(resolveFRTAttachmentRequest({...report,companies:[companyRows[0]]},other),null);
});

test('Finance / Executive roles retain upload actions for WAO and PSTI rows',()=>{
 const request={requestId,title:'Company request',attachmentCount:0};
 for(const role of ['FINANCE_MANAGER','FINANCE_APPROVER']){
  const actions=frtReferenceActions(request,role);
  assert.equal(actions.quick[1].disabled,false);
  assert.equal(actions.quick[1].section,'attachment-upload');
  assert.equal(actions.menu[1].disabled,false);
 }
});

test('missing attachment metadata disables attachment operations without hiding other request actions',()=>{
 const row={requestId,title:'WAO request'};
 for(const role of ['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER','REQUESTOR']){
  const actions=frtReferenceActions(row,role);
  assert.equal(actions.quick.find(item=>item.label==='Upload attachments').disabled,true);
  assert.equal(actions.menu.find(item=>item.label==='View Attachments').disabled,true);
  assert.equal(actions.menu.find(item=>item.label==='Editable Disbursement Voucher').disabled,false);
  assert.equal(actions.menu.find(item=>item.label==='Archive Request').disabled,role!=='GENERAL_MANAGER');
 }
});
