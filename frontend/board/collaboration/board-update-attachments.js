/** Private Board-update file staging. Uses the existing signed work-board-files
 * bucket, immutable object names, and byte readback before metadata registration.
 * No public/signed sharing URL, service key, or operational record writes here.
 */
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '../../config.js';
import {validUuid} from '../../data.js';
import {validWorkspaceFilePath} from './board-item-workspace.js';
export const BOARD_UPDATE_FILE_LIMIT=20*1024*1024;
export const BOARD_UPDATE_FILE_COUNT=20;
const bucket='work-board-files';
const validMime=value=>typeof value==='string'&&value.length<=160&&/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(value);
const encode=path=>path.split('/').map(encodeURIComponent).join('/');
const hashBytes=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
export function selectBoardUpdateFiles(files){
 if(!Array.isArray(files)||files.length>BOARD_UPDATE_FILE_COUNT)throw Error('Choose up to 20 files for this update.');
 return files.map(file=>{
  if(!file||typeof file.name!=='string'||!file.name.trim()||Array.from(file.name.trim()).length>240
     ||/[\u0000-\u001f\u007f]/.test(file.name)||!Number.isSafeInteger(file.size)||file.size<0||file.size>BOARD_UPDATE_FILE_LIMIT
     ||typeof file.arrayBuffer!=='function')throw Error('Each file must have a valid name and be 20 MB or smaller.');
  const mimeType=String(file.type||'application/octet-stream').toLowerCase();
  if(!validMime(mimeType))throw Error('Invalid file type.');
  return {id:crypto.randomUUID(),file,fileName:file.name.trim(),sizeBytes:file.size,mimeType};
 });
}
export function boardUpdateFilePath(boardId,itemId,requestId,fileId,kind="update"){
 if(!['update','schedule'].includes(kind)||![boardId,itemId,requestId,fileId].every(validUuid))throw Error('Invalid Board attachment scope.');
 return boardId+'/'+itemId+'/'+kind+'-'+requestId+'-'+fileId;
}
export const validBoardUpdateAttachmentPath=(path,boardId,itemId)=>{
 if(typeof path!=='string'||!validUuid(boardId)||!validUuid(itemId))return false;
 const parts=path.split('/');
 if(parts.length!==3||parts[0]!==boardId||parts[1]!==itemId||!(/^(update|schedule)-/.test(parts[2])))return false;
 const tail=parts[2].replace(/^(update|schedule)-/,''),requestId=tail.slice(0,36),fileId=tail.slice(37);
 return tail[36]==='-'&&[requestId,fileId].every(validUuid)&&tail.length===73;
};
export function normalizeBoardUpdateAttachment(raw,boardId,itemId){
 if(!raw||!validUuid(raw.id)||!validBoardUpdateAttachmentPath(raw.storagePath,boardId,itemId)
  ||typeof raw.fileName!=='string'||!raw.fileName.trim()||Array.from(raw.fileName).length>240
  ||/[\u0000-\u001f\u007f]/.test(raw.fileName)||!validMime(raw.mimeType)
  ||!Number.isSafeInteger(raw.sizeBytes)||raw.sizeBytes<0||raw.sizeBytes>BOARD_UPDATE_FILE_LIMIT
  ||typeof raw.sha256!=='string'||!/^[a-f0-9]{64}$/.test(raw.sha256))throw Error('Invalid signed attachment receipt.');
 return {id:raw.id,storagePath:raw.storagePath,fileName:raw.fileName,mimeType:raw.mimeType,sizeBytes:raw.sizeBytes,sha256:raw.sha256};
}
function duplicate(error){
 return error?.status===409||(error?.status===400&&/already.?exists/i.test(error?.code+' '+error?.message));
}
function requireCurrent(auth,actor,current){
 if(!auth.isSignedIn||auth.userId!==actor||!current())throw Error('Signed Board attachment context changed.');
}
export class BoardUpdateAttachmentStorage {
 constructor(auth,boardId,itemId,{baseUrl=SUPABASE_URL,apiKey=SUPABASE_PUBLISHABLE_KEY,fetchImpl=globalThis.fetch.bind(globalThis),current=()=>true}={}){
  if(!validUuid(boardId)||!validUuid(itemId)||!validUuid(auth?.userId)||typeof auth.token!=='function'||typeof fetchImpl!=='function')throw Error('Signed Board attachment scope required.');
  this.auth=auth;this.actor=auth.userId;this.boardId=boardId;this.itemId=itemId;this.baseUrl=baseUrl.replace(/\/$/,'');this.apiKey=apiKey;this.fetchImpl=fetchImpl;this.current=current;
 }
 check(){requireCurrent(this.auth,this.actor,this.current);}
 async request(resource,options={}){
  this.check();
  const token=await this.auth.token();this.check();
  if(!token)throw Error('Signed attachment session required.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
  try{
   const {expectedBytes,...fetchOptions}=options;
   const result=await this.fetchImpl(this.baseUrl+'/storage/v1/'+resource,{...fetchOptions,credentials:'omit',
    mode:'cors',redirect:'error',cache:'no-store',signal:controller.signal,headers:{apikey:this.apiKey,Authorization:'Bearer '+token,...options.headers}});
   this.check();
   if(!result.ok){
    let detail={};try{detail=await result.json();}catch{}
    throw Object.assign(Error(detail.message||'Private file request failed ('+result.status+').'),{status:result.status,code:detail.code});
   }
   if(options.method==='GET'){
    const expected=expectedBytes,declared=result.headers?.get('content-length');
    if(declared!=null&&(!/^\d+$/.test(declared)||Number(declared)!==expected))throw Error('Private file size differs.');
    const reader=result.body?.getReader();if(!reader)throw Error('Private file stream unavailable.');
    const bytes=new Uint8Array(expected);let offset=0;
    try{for(;;){const part=await reader.read();this.check();if(part.done)break;
     if(!(part.value instanceof Uint8Array)||offset+part.value.length>expected)throw Error('Private file size differs.');
     bytes.set(part.value,offset);offset+=part.value.length;
    }}finally{try{await reader.cancel();}catch{}}
    if(offset!==expected)throw Error('Private file size differs.');
    return bytes;
   }
   return result;
  }finally{clearTimeout(timer);}
 }
 async readPath(path,sizeBytes){
  if(!validBoardUpdateAttachmentPath(path,this.boardId,this.itemId)||!Number.isSafeInteger(sizeBytes)||sizeBytes<0||sizeBytes>BOARD_UPDATE_FILE_LIMIT)throw Error('Invalid private attachment path.');
  return this.request('object/authenticated/'+bucket+'/'+encode(path),{method:'GET',expectedBytes:sizeBytes});
 }
 async stage(requestId,selected,onProgress=()=>{},kind='update'){
  if(!validUuid(requestId)||!Array.isArray(selected)||selected.length>BOARD_UPDATE_FILE_COUNT||new Set(selected.map(file=>file.id)).size!==selected.length)throw Error('Invalid update attachment batch.');
  const receipts=[];
  for(const file of selected){
   this.check();
   if(file?.file?.size!==file.sizeBytes||file.file.name.trim()!==file.fileName||file.sizeBytes>BOARD_UPDATE_FILE_LIMIT
      ||!validMime(file.mimeType)||file.mimeType!==String(file.file.type||'application/octet-stream').toLowerCase())throw Error('Selected file changed.');
   const storagePath=boardUpdateFilePath(this.boardId,this.itemId,requestId,file.id,kind);
   const expected=new Uint8Array(await file.file.arrayBuffer());this.check();
   if(expected.byteLength!==file.sizeBytes)throw Error('Selected file size differs.');
   try{
    await this.request('object/'+bucket+'/'+encode(storagePath),{method:'POST',headers:{'Content-Type':file.mimeType,'x-upsert':'false'},body:file.file});
   }catch(error){
    // Only a known immutable-name conflict or uncertain transport is reconciled.
    // Never replace an existing object and never retry an unauthorized write.
    if(!duplicate(error)&&error?.status!==undefined)throw error;
   }
   const stored=await this.readPath(storagePath,file.sizeBytes);
   if(expected.some((byte,index)=>byte!==stored[index]))throw Error('Uploaded file differs from the selected bytes.');
   const sha256=await hashBytes(stored);this.check();
   receipts.push({storagePath,fileName:file.fileName,mimeType:file.mimeType,sizeBytes:file.sizeBytes,sha256});
   onProgress(receipts.length,selected.length);
  }
  return receipts;
 }
 async removePending(paths,requestId,kind='update'){
  if(!['update','schedule'].includes(kind)||!validUuid(requestId)||!Array.isArray(paths)||paths.length>BOARD_UPDATE_FILE_COUNT||
    !paths.every(path=>validBoardUpdateAttachmentPath(path,this.boardId,this.itemId)&&path.split('/')[2].startsWith(kind+'-'+requestId+'-')))
   throw Error('Invalid pending attachment cleanup scope.');
  if(paths.length)await this.request('object/'+bucket,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:paths})});
 }
 async downloadWorkspaceFile(file){
  if(!validUuid(file?.id)||!validWorkspaceFilePath(file.storagePath,this.boardId,this.itemId)||
    !Number.isSafeInteger(file.sizeBytes)||file.sizeBytes<0||file.sizeBytes>BOARD_UPDATE_FILE_LIMIT||
    typeof file.fileName!=='string'||!file.fileName.trim()||/[\u0000-\u001f\u007f]/.test(file.fileName))throw Error('Invalid signed workspace file.');
  const bytes=await this.request('object/authenticated/'+bucket+'/'+encode(file.storagePath),{method:'GET',expectedBytes:file.sizeBytes});
  this.check();
  if(file.sha256!==undefined&&(!/^[a-f0-9]{64}$/.test(file.sha256)||await hashBytes(bytes)!==file.sha256))throw Error('Downloaded attachment fingerprint differs.');
  this.check();
  return {fileName:file.fileName,blob:new Blob([bytes],{type:'application/octet-stream'})};
 }
 async download(attachment){
  const verified=normalizeBoardUpdateAttachment(attachment,this.boardId,this.itemId);
  const bytes=await this.readPath(verified.storagePath,verified.sizeBytes);this.check();
  if(await hashBytes(bytes)!==verified.sha256)throw Error('Downloaded attachment fingerprint differs.');
  this.check();
  return {fileName:verified.fileName,blob:new Blob([bytes],{type:'application/octet-stream'})};
 }
}
