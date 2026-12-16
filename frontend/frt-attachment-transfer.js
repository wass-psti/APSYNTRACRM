/** Existing signed FRT scope and private Storage transport; no new backend writes. */
import {loadFRTAttachmentPage} from './frt-attachment-metadata.js';
const MAX_BYTES=15*1024*1024;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pathFor=(path,read=false)=>'/storage/v1/object/'+(read?'authenticated/':'')+'frt-attachments/'+path.split('/').map(encodeURIComponent).join('/');
const sameBytes=(a,b)=>{
 const left=new Uint8Array(a),right=new Uint8Array(b);
 return left.length===right.length&&left.every((value,index)=>value===right[index]);
};
export class FRTAttachmentTransfer{
 constructor({api,transport,randomId=()=>globalThis.crypto.randomUUID()}){
  this.api=api;this.transport=transport;this.randomId=randomId;
 }
 async scope(scope,expected=null){
  const actor=await this.transport.scope(scope.workspaceId,scope.companyCode,scope.role);
  if(!uuid.test(actor||'')||(expected&&actor!==expected))throw Error('Signed attachment scope changed.');
  return actor;
 }
 async list(scope,actor){
  await this.scope(scope,actor);
  const items=[],seen=new Set();
  for(let offset=0;offset<=100000;offset+=199){
   const page=await loadFRTAttachmentPage({api:this.api,...scope,offset,limit:199});
   for(const row of page.items){
    if(seen.has(row.id))throw Error('Attachment list changed while paging. Refresh before continuing.');
    seen.add(row.id);items.push(row);
   }
   if(!page.hasMore){await this.scope(scope,actor);return items;}
  }
  throw Error('Attachment list exceeds supported pagination.');
 }
 async readStorageObject(scope,actor,path,size){
  await this.scope(scope,actor);
  const bytes=await this.transport.storageRequest(pathFor(path,true),{method:'GET',contentType:null,responseType:'bytes'});
  await this.scope(scope,actor);
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==size)throw Error('Downloaded bytes do not match registered size.');
  return bytes;
 }
 async readFile(scope,actor,row){
  if(!row?.path)throw Error('Registered file is unavailable.');
  const bytes=await this.readStorageObject(scope,actor,row.path,row.size);
  return {name:row.name,type:row.type,bytes};
 }
 async removeUploadedObject(scope,actor,path){
  await this.scope(scope,actor);
  try{
   await this.transport.storageRequest(pathFor(path),{method:'DELETE',contentType:null});
  }catch(error){
   if(Number(error?.status)!==404)throw error;
  }
  await this.scope(scope,actor);
  try{
   await this.transport.storageRequest(pathFor(path,true),{
    method:'GET',contentType:null,responseType:'bytes'
   });
   throw Error('Uploaded object remained after cleanup.');
  }catch(error){
   if(Number(error?.status)!==404)throw error;
  }
  await this.scope(scope,actor);
 }
 async download(scope,id){
  const actor=await this.scope(scope);
  const row=(await this.list(scope,actor)).find(item=>item.id===id);
  return this.readFile(scope,actor,row);
 }
 async downloadAll(scope){
  const actor=await this.scope(scope),rows=await this.list(scope,actor);
  if(!rows.length)throw Error('No registered attachments.');
  if(rows.some(row=>!row.path))throw Error('One or more registered files are unavailable.');
  if(rows.reduce((sum,row)=>sum+row.size,0)>100*1024*1024)
   throw Error('This collection exceeds the in-browser archive limit. Download files individually.');
  const files=[];
  for(const row of rows)files.push(await this.readFile(scope,actor,row));
  return files;
 }
 async upload(scope,file){
  if(!file||typeof file.name!=='string'||!file.name.trim()||file.name.length>250||
   /[\/\\]/.test(file.name)||Array.from(file.name).some(c=>c.charCodeAt(0)<32)||
   !Number.isSafeInteger(file.size)||file.size<1||file.size>MAX_BYTES||
   typeof file.arrayBuffer!=='function')throw Error('Choose a valid file up to 15 MiB.');
  const actor=await this.scope(scope);
  // A missing production read contract must block before any file is written.
  const existingItems=await this.list(scope,actor);
  if(scope.role==='REQUESTOR'){
   const own=await this.api.rpc('frt_request_assignment',{p_workspace_id:scope.workspaceId,p_request_id:scope.requestId});
   if(own?.requestId!==scope.requestId)throw Error('Request ownership could not be verified.');
  }
  const original=await file.arrayBuffer();
  if(original.byteLength!==file.size)throw Error('Original file size changed.');
  const nonce=this.randomId();
  if(!uuid.test(nonce))throw Error('Attachment identifier unavailable.');
  const ext=/\.([A-Za-z0-9]{1,12})$/.exec(file.name)?.[1];
  const path=scope.workspaceId+'/'+scope.requestId+'/'+nonce+(ext?'.'+ext:'');
  const type=/^[\w.+-]+\/[\w.+-]+$/.test(file.type||'')?file.type:'application/octet-stream';
  const existing=existingItems.find(row=>row.path===path);
  if(existing){
   if(existing.name===file.name&&existing.type===type&&existing.size===file.size)return existing;
   throw Error('Attachment identifier already exists. Refresh before retrying.');
  }
  await this.scope(scope,actor);
  let storageWriteConfirmed=false,storageOutcomeUncertain=false;
  let storageObjectCreatedByAttempt=false;
  let registrationAttempted=false,registrationRejected=false,registered=false;
  try{
   try{
    await this.transport.storageRequest(pathFor(path),{body:file,contentType:type});
    storageWriteConfirmed=true;
    storageObjectCreatedByAttempt=true;
   }catch(uploadError){
    // Recover a lost upload response only when the same object path contains
    // the exact original bytes. Never delete an object whose ownership is unclear.
    try{
     const existingBytes=await this.readStorageObject(scope,actor,path,file.size);
     if(!sameBytes(original,existingBytes))throw Error('Existing Storage object differs from original bytes.');
     storageWriteConfirmed=true;
    }catch(recoveryError){
     storageOutcomeUncertain=Number(recoveryError?.status)!==404;
     if(uploadError&&typeof uploadError==='object')uploadError.recoveryError=recoveryError;
     throw uploadError;
    }
   }
   const verified=await this.readStorageObject(scope,actor,path,file.size);
   if(!sameBytes(original,verified))throw Error('Stored file differs from original bytes.');
   await this.scope(scope,actor);
   registrationAttempted=true;
   let receipt;
   try{
    receipt=await this.api.rpc('frt_register_attachment',{p_workspace_id:scope.workspaceId,p_request_id:scope.requestId,
     p_object_path:path,p_file_name:file.name,p_mime_type:type,p_file_size:file.size,p_category:'supporting_document'});
   }catch(error){
    const status=Number(error?.status);
    if(status===409){
     try{
      const existing=(await this.list(scope,actor)).find(row=>row.path===path);
      if(existing){
       if(existing.name===file.name&&existing.type===type&&existing.size===file.size){
        registered=true;
        return existing;
       }
       registered=true;
      }else registrationRejected=true;
     }catch{/* Do not delete while a conflicting registration remains uncertain. */}
    }else registrationRejected=status>=400&&status<500&&![408,425,429].includes(status);
    if(registrationRejected){
     if(storageObjectCreatedByAttempt){
      await this.removeUploadedObject(scope,actor,path);
      storageWriteConfirmed=false;
      storageObjectCreatedByAttempt=false;
     }
    }else{
     // Reuse the unique object path for one idempotent retry. The existing
     // database UNIQUE(object_path) index serializes concurrent registration.
     try{
      const committed=(await this.list(scope,actor)).find(row=>row.path===path);
      if(committed&&committed.name===file.name&&committed.type===type&&committed.size===file.size){
       registered=true;
       return committed;
      }
     }catch{/* The registration outcome remains unresolved. */}
     try{
      const retry=await this.api.rpc('frt_register_attachment',{p_workspace_id:scope.workspaceId,p_request_id:scope.requestId,
       p_object_path:path,p_file_name:file.name,p_mime_type:type,p_file_size:file.size,p_category:'supporting_document'});
      registered=true;
      if(uuid.test(retry?.id||'')&&retry.file_name===file.name){
       const saved=(await this.list(scope,actor)).find(row=>row.id===retry.id&&row.path===path);
       if(saved&&saved.name===file.name&&saved.type===type&&saved.size===file.size)return saved;
      }
     }catch(retryError){
      // A concurrent first commit can make the idempotent retry hit UNIQUE.
      try{
       const committed=(await this.list(scope,actor)).find(row=>row.path===path);
       if(committed&&committed.name===file.name&&committed.type===type&&committed.size===file.size){
        registered=true;
        return committed;
       }
      }catch{/* Preserve the object when neither signed read can establish the outcome. */}
      if(error&&typeof error==='object')error.retryError=retryError;
     }
    }
    throw error;
   }
   registered=true;
   if(!uuid.test(receipt?.id||'')||receipt.file_name!==file.name)throw Error('Attachment registration was not confirmed.');
   const saved=(await this.list(scope,actor)).find(row=>row.id===receipt.id);
   if(!saved||saved.path!==path||saved.name!==file.name||saved.size!==file.size)
    throw Error('Attachment registration was not verified.');
   return saved;
  }catch(cause){
   if(storageObjectCreatedByAttempt&&(!registrationAttempted||registrationRejected)){
    try{
     await this.removeUploadedObject(scope,actor,path);
     storageWriteConfirmed=false;
     storageObjectCreatedByAttempt=false;
    }catch(cleanupError){
     if(cause&&typeof cause==='object')cause.cleanupError=cleanupError;
    }
   }
   const failure=new Error('Attachment upload may be incomplete. Refresh the list and reconcile before retrying.');
   failure.schemaOutcomeUncertain=registered||(registrationAttempted&&!registrationRejected)||
    (storageObjectCreatedByAttempt&&!registered)||storageOutcomeUncertain;
   failure.cleanupCompleted=!storageObjectCreatedByAttempt&&!storageOutcomeUncertain;
   failure.cleanupSkippedPreservedExistingObject=registrationRejected&&storageWriteConfirmed&&!storageObjectCreatedByAttempt;
   failure.objectPath=path;failure.cause=cause;throw failure;
  }
 }
}
