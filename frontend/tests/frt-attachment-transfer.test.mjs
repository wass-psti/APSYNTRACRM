import test from 'node:test';
import assert from 'node:assert/strict';
import {FRTAttachmentTransfer} from '../frt-attachment-transfer.js';
const workspaceId='22222222-2222-4222-8222-222222222222',requestId='11111111-1111-4111-8111-111111111111';
const userId='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444';
const nonce='55555555-5555-4555-8555-555555555555',scope={workspaceId,requestId,companyCode:'WASS',role:'GENERAL_MANAGER'};
const path=workspaceId+'/'+requestId+'/'+nonce+'.txt';
const bytes=new Uint8Array([65,66,67]);
function fixture({mismatch=false,storageUploadFailsAfterWrite=false,storageUploadConflict=false,storageObjectExistsInitially=false,registerFails=false,registerStatus=null,registerCommitsThenFails=false,readUnavailable=false}={}){
 const calls=[],rows=[];let registerCalls=0,readCount=0;
 const api={rpc:async(name,args)=>{
  calls.push([name,args]);
  if(name==='frt_reference_read'){if(readUnavailable)throw Error('RPC unavailable');readCount++;if(registerCommitsThenFails&&readCount===2)return [];return rows;}
  if(name==='frt_register_attachment'){
   const savedRow={id,workspace_id:workspaceId,fund_request_id:args.p_request_id,file_name:args.p_file_name,mime_type:args.p_mime_type,
    file_size:args.p_file_size,category:args.p_category,created_at:'2026-12-11T00:00:00Z',object_path:args.p_object_path};
   if(registerFails){
    registerCalls++;
    if(registerCommitsThenFails&&registerCalls===1){
     rows.push(savedRow);throw Error('Network interrupted after commit');
    }
    if(registerCommitsThenFails&&registerCalls>1){
     const error=Error('Object path already registered');error.status=409;throw error;
    }
    const error=Error('Network interrupted');if(registerStatus)error.status=registerStatus;throw error;
   }
   rows.push(savedRow);
   return {id,file_name:args.p_file_name};
  }
  throw Error(name);
 }};
 let objectExists=storageObjectExistsInitially||storageUploadConflict;
 const transport={scope:async()=>userId,storageRequest:async(url,options)=>{
  calls.push([options.method||'POST',url]);
  if(options.method==='DELETE'){objectExists=false;return {};}
  if(options.method==='GET'){
   if(!objectExists){const error=Error('Storage object not found');error.status=404;throw error;}
   return (mismatch?new Uint8Array([65,66,68]):bytes).buffer;
  }
  if(objectExists){const error=Error('Storage object already exists');error.status=409;throw error;}
  objectExists=true;
  if(storageUploadFailsAfterWrite)throw Error('Storage response lost after write');
  return {};
 }};
 const client=new FRTAttachmentTransfer({api,transport,randomId:()=>nonce});
 return {client,api,transport,calls,rows,file:new File([bytes],'receipt.txt',{type:'text/plain'})};
}
test('upload verifies original bytes before a single metadata write and rereads the receipt',async()=>{
 const f=fixture(),saved=await f.client.upload(scope,f.file);
 assert.equal(saved.path,path);assert.equal(saved.type,'text/plain');assert.equal(f.calls.filter(c=>c[0]==='POST').length,1);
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
test('same-byte Storage conflict recovers the existing object without replacing it',async()=>{
 const f=fixture({storageUploadConflict:true});
 const saved=await f.client.upload(scope,f.file);
 assert.equal(saved.path,path);
 assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,1);
 assert.equal(f.calls.some(c=>c[0]==='DELETE'),false);
});
test('upload maps each WAO, WASS and PSTI request to its own registered attachment',async()=>{
 const requestIds={
  WAO:'66666666-6666-4666-8666-666666666666',
  WASS:requestId,
  PSTI:'77777777-7777-4777-8777-777777777777'
 };
 for(const [companyCode,companyRequestId] of Object.entries(requestIds)){
  const f=fixture(),companyScope={...scope,companyCode,requestId:companyRequestId};
  const saved=await f.client.upload(companyScope,f.file);
  const registration=f.calls.find(call=>call[0]==='frt_register_attachment')?.[1];
  assert.equal(registration?.p_request_id,companyRequestId);
  assert.ok(saved.path.includes('/'+companyRequestId+'/'));
 }
});
test('lost Storage upload response is recovered by verifying the exact original bytes',async()=>{
 const f=fixture({storageUploadFailsAfterWrite:true});
 const saved=await f.client.upload(scope,f.file);
 assert.equal(saved.path,path);
 assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,1);
 assert.equal(f.calls.some(c=>c[0]==='DELETE'),false);
});
test('Storage path conflict with different bytes never deletes an existing object',async()=>{
 const f=fixture({storageUploadConflict:true,mismatch:true});
 await assert.rejects(f.client.upload(scope,f.file),error=>
  error.schemaOutcomeUncertain===true&&error.cleanupCompleted===false);
 assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,0);
 assert.equal(f.calls.some(c=>c[0]==='DELETE'),false);
});
test('verified byte mismatch cleans up the unregistered object; ambiguous registration retries once without deleting',async()=>{
 const mismatch=fixture({mismatch:true});
 await assert.rejects(mismatch.client.upload(scope,mismatch.file),error=>
  error.schemaOutcomeUncertain===false&&error.cleanupCompleted===true&&error.objectPath===path);
 assert.equal(mismatch.calls.filter(c=>c[0]==='frt_register_attachment').length,0);
 assert.equal(mismatch.calls.filter(c=>c[0]==='DELETE').length,1);
 const ambiguous=fixture({registerFails:true});
 await assert.rejects(ambiguous.client.upload(scope,ambiguous.file),error=>
  error.schemaOutcomeUncertain===true&&error.objectPath===path);
 assert.equal(ambiguous.calls.filter(c=>c[0]==='frt_register_attachment').length,2);
 assert.equal(ambiguous.calls.some(c=>c[0]==='DELETE'),false);
});
test('ambiguous registration response reconciles an already committed attachment without a duplicate',async()=>{
 const f=fixture({registerFails:true,registerCommitsThenFails:true});
 const saved=await f.client.upload(scope,f.file);
 assert.equal(saved.path,path);
 assert.equal(f.rows.length,1);
 assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,2);
 assert.equal(f.calls.some(c=>c[0]==='DELETE'),false);
});
test('ambiguous registration HTTP statuses reconcile without deleting the uploaded object',async()=>{
 for(const status of [408,425,429]){
  const f=fixture({registerFails:true,registerStatus:status});
  await assert.rejects(f.client.upload(scope,f.file),error=>
   error.schemaOutcomeUncertain===true&&error.cleanupCompleted===false);
  assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,2);
  assert.equal(f.calls.some(c=>c[0]==='DELETE'),false);
 }
});
test('definitive registration rejection removes the unreferenced Storage object',async()=>{
 const f=fixture({registerFails:true,registerStatus:400});
 await assert.rejects(f.client.upload(scope,f.file),error=>
  error.schemaOutcomeUncertain===false&&error.cleanupCompleted===true);
 assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,1);
 assert.equal(f.calls.filter(c=>c[0]==='DELETE').length,1);
});
test('definitive registration rejection never deletes an object recovered after a conflict or lost upload response',async()=>{
 for(const options of [{storageUploadConflict:true},{storageUploadFailsAfterWrite:true}]){
  const f=fixture({...options,registerFails:true,registerStatus:400});
  await assert.rejects(f.client.upload(scope,f.file),error=>
   error.schemaOutcomeUncertain===false&&error.cleanupCompleted===true&&
   error.cleanupSkippedPreservedExistingObject===true);
  assert.equal(f.calls.filter(c=>c[0]==='frt_register_attachment').length,1);
  assert.equal(f.calls.some(c=>c[0]==='DELETE'),false);
  const retained=await f.client.readStorageObject(scope,userId,path,bytes.byteLength);
  assert.deepEqual(new Uint8Array(retained),bytes);
 }
});
test('bulk retrieval refuses unavailable registered binary',async()=>{
 const f=fixture();await f.client.upload(scope,f.file);f.rows[0].object_path=null;
 await assert.rejects(f.client.downloadAll(scope),/unavailable/);
});
