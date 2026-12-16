import test from 'node:test';
import assert from 'node:assert/strict';
import {FRTAttachmentTransfer} from '../frt-attachment-transfer.js';
const workspaceId='22222222-2222-4222-8222-222222222222',requestId='11111111-1111-4111-8111-111111111111';
const userId='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444';
const nonce='55555555-5555-4555-8555-555555555555',scope={workspaceId,requestId,companyCode:'WASS',role:'GENERAL_MANAGER'};
const path=workspaceId+'/'+requestId+'/'+nonce+'.txt';
const bytes=new Uint8Array([65,66,67]);
function fixture({mismatch=false,registerFails=false,readUnavailable=false}={}){
 const calls=[],rows=[];
 const api={rpc:async(name,args)=>{
  calls.push([name,args]);
  if(name==='frt_reference_read'){if(readUnavailable)throw Error('RPC unavailable');return rows;}
  if(name==='frt_register_attachment'){
   if(registerFails)throw Error('Network interrupted');
   rows.push({id,workspace_id:workspaceId,fund_request_id:requestId,file_name:args.p_file_name,mime_type:args.p_mime_type,
    file_size:args.p_file_size,category:args.p_category,created_at:'2026-12-11T00:00:00Z',object_path:args.p_object_path});
   return {id,file_name:args.p_file_name};
  }
  throw Error(name);
 }};
 const transport={scope:async()=>userId,storageRequest:async(url,options)=>{
  calls.push([options.method||'POST',url]);
  if(options.method==='GET')return (mismatch?new Uint8Array([65,66,68]):bytes).buffer;
  return {};
 }};
 const client=new FRTAttachmentTransfer({api,transport,randomId:()=>nonce});
 return {client,api,transport,calls,rows,file:new File([bytes],'receipt.txt',{type:'text/plain'})};
}
test('upload verifies original bytes before a single metadata write and rereads the receipt',async()=>{
 const f=fixture(),saved=await f.client.upload(scope,f.file);
 assert.equal(saved.path,path);assert.equal(f.calls.filter(c=>c[0]==='POST').length,1);
 assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,1);
 const reloaded=new FRTAttachmentTransfer({api:f.api,transport:f.transport});
 assert.deepEqual(new Uint8Array((await reloaded.download(scope,id)).bytes),bytes);
 assert.deepEqual(new Uint8Array((await reloaded.downloadAll(scope))[0].bytes),bytes);
});
test('unavailable read contract blocks all writes',async()=>{
 const f=fixture({readUnavailable:true});
 await assert.rejects(f.client.upload(scope,f.file),/RPC unavailable/);
 assert.equal(f.calls.some(c=>c[0]==='POST'||c[0]==='frt_register_attachment'),false);
});
test('same-length byte mismatch prevents registration; ambiguous result never repeats or deletes',async()=>{
 for(const options of [{mismatch:true},{registerFails:true}]){
  const f=fixture(options);
  await assert.rejects(f.client.upload(scope,f.file),error=>error.schemaOutcomeUncertain===true&&error.objectPath===path);
  assert.equal(f.calls.filter(c=>c[0]==='POST').length,1);
  assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,options.mismatch?0:1);
  assert.equal(f.calls.some(c=>c[0]==='DELETE'),false);
 }
});
test('bulk retrieval refuses unavailable registered binary',async()=>{
 const f=fixture();await f.client.upload(scope,f.file);f.rows[0].object_path=null;
 await assert.rejects(f.client.downloadAll(scope),/unavailable/);
});
