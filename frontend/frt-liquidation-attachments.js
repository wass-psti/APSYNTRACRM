/** Stages private receipt bytes; the existing liquidation RPC registers them atomically. */
export const FRT_LIQUIDATION_FILE_LIMIT=20;
export const FRT_LIQUIDATION_FILE_BYTES=15*1024*1024;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const supported=/^(image\/[A-Za-z0-9.+-]+|application\/pdf)$/;
const encodePath=path=>path.split('/').map(encodeURIComponent).join('/');
const objectURL=(path,read=false)=>'/storage/v1/object/'+(read?'authenticated/':'')+'frt-attachments/'+encodePath(path);
const validName=name=>typeof name==='string'&&name.trim()&&name.length<=250&&!/[\/\\\x00-\x1f]/.test(name);
export function validateLiquidationFiles(files,savedCount=0){
 if(!Array.isArray(files)||!Number.isSafeInteger(savedCount)||savedCount<0||savedCount+files.length>FRT_LIQUIDATION_FILE_LIMIT)
  throw Error('Maximum 20 supporting documents, including previously saved receipts.');
 for(const file of files){
  if(!validName(file?.name)||!supported.test(file.type||'')||
   !Number.isSafeInteger(file.size)||file.size<1||file.size>FRT_LIQUIDATION_FILE_BYTES||
   typeof file.arrayBuffer!=='function')
   throw Error('Choose images or PDFs up to 15 MiB each.');
 }
 return files;
}
function sameBytes(a,b){
 if(!(a instanceof ArrayBuffer)||!(b instanceof ArrayBuffer)||a.byteLength!==b.byteLength)return false;
 const left=new Uint8Array(a),right=new Uint8Array(b);
 return left.every((value,index)=>value===right[index]);
}
async function stableFileId(submissionKey,file,bytes){
 // The same submission and bytes produce the same object name on an exact retry.
 const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 const metadata=new TextEncoder().encode(JSON.stringify([submissionKey,file.name,file.type,hex]));
 const hashed=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',metadata)).slice(0,16);
 hashed[6]=(hashed[6]&15)|64;hashed[8]=(hashed[8]&63)|128;
 const id=Array.from(hashed,n=>n.toString(16).padStart(2,'0')).join('');
 return id.slice(0,8)+'-'+id.slice(8,12)+'-'+id.slice(12,16)+'-'+id.slice(16,20)+'-'+id.slice(20);
}
export async function stageLiquidationFiles({transport,workspaceId,requestId,submissionKey,files,savedCount=0}){
 validateLiquidationFiles(files,savedCount);
 if(!files.length)return [];
 if(![workspaceId,requestId,submissionKey].every(id=>uuid.test(id||''))||
    typeof transport?.storageRequest!=='function')throw Error('Private receipt storage is unavailable.');
 const manifest=[],seen=new Set();
 for(const file of files){
  const original=await file.arrayBuffer();
  if(!(original instanceof ArrayBuffer)||original.byteLength!==file.size)throw Error('Receipt bytes changed.');
  const id=await stableFileId(submissionKey,file,original);
  const ext=/\.([A-Za-z0-9]{1,12})$/.exec(file.name)?.[1];
  const path=workspaceId+'/'+requestId+'/'+id+(ext?'.'+ext:'');
  if(seen.has(path))throw Error('Remove the duplicate supporting document.');
  seen.add(path);
  let uploadError=null;
  try{await transport.storageRequest(objectURL(path),{body:file,contentType:file.type});}
  catch(error){uploadError=error;}
  let verified;
  try{verified=await transport.storageRequest(objectURL(path,true),{method:'GET',contentType:null,responseType:'bytes'});}
  catch(error){throw new Error('Receipt upload could not be verified. Retry the same submission or reopen to reconcile.',{cause:uploadError||error});}
  if(!sameBytes(original,verified))throw Error('Stored receipt bytes differ from the selected document.');
  manifest.push({path,name:file.name,type:file.type,size:file.size});
 }
 return manifest;
}
export function validateLiquidationAttachmentSnapshot(rows,workspaceId,requestId){
 if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid liquidation attachment readback.');
 const ids=new Set(),paths=new Set();
 for(const row of rows){
  const parts=typeof row?.path==='string'?row.path.split('/'):[];
  if(!uuid.test(row?.id||'')||ids.has(row.id)||!validName(row.name)||!supported.test(row.type||'')||
   !Number.isSafeInteger(row.size)||row.size<1||row.size>FRT_LIQUIDATION_FILE_BYTES||typeof row.available!=='boolean'||
   parts.length!==3||parts[0]!==workspaceId||parts[1]!==requestId||
   !/^[0-9a-f-]{36}(?:\.[A-Za-z0-9]{1,12})?$/i.test(parts[2])||paths.has(row.path))
   throw Error('Liquidation attachment metadata could not be verified.');
  ids.add(row.id);paths.add(row.path);
 }
 return rows;
}
export async function readLiquidationFile({transport,row}){
 if(!row?.available)throw Error('The stored supporting document is unavailable.');
 const bytes=await transport.storageRequest(objectURL(row.path,true),{method:'GET',contentType:null,responseType:'bytes'});
 if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==row.size)throw Error('Receipt download size could not be verified.');
 return {name:row.name,type:row.type,bytes};
}
