import test from 'node:test';
import assert from 'node:assert/strict';
import {loadFRTAttachmentCounts,loadFRTAttachmentPage,projectFRTAttachmentRows} from '../frt-attachment-metadata.js';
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
test('paperclip shown only for verified positive counts; metadata action uses existing dialog delegation',()=>{
 const request={requestId,title:'Example'};
 for(const count of [undefined,0,2]){
  const actions=frtReferenceActions({...request,attachmentCount:count},'GENERAL_MANAGER');
  assert.equal(actions.quick.some(a=>a.icon==='paperclip'),count===2);
  assert.equal(actions.menu[1].disabled,count===undefined);
  assert.equal(actions.menu[2].disabled,count!==2);
  assert.equal(actions.quick[1].disabled,count===undefined);
  if(count!==undefined)assert.equal(actions.menu[1].section,'attachments');
 }
});
