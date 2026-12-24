/** Signed item-workspace projection. Files/Activity load only on the chosen
 * item. V2 carries verified attachment hashes and audit identities, not bodies. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
const FILE_LIMIT=20*1024*1024;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const positiveId=value=>typeof value==='string'&&/^[1-9]\d{0,18}$/.test(value);
const validMime=value=>typeof value==='string'&&value.length<=160&&/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(value);
const invalid=()=>new ApiError('Invalid signed item workspace.',409);
export function validWorkspaceFilePath(path,boardId,itemId){
 if(typeof path!=='string'||!validUuid(boardId)||!validUuid(itemId))return false;
 const parts=path.split('/');
 return parts.length>=3&&parts[0]===boardId&&parts[1]===itemId&&parts.slice(2).every(part=>
  part&&part!=='.'&&part!=='..'&&!/[\\\u0000-\u001f\u007f]/.test(part));
}
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const name=value=>typeof value==='string'&&value.trim()&&Array.from(value).length<=240&&!/[\u0000-\u001f\u007f]/.test(value);
export function normalizeItemWorkspace(raw,boardId,itemId){
 if(!validUuid(boardId)||!validUuid(itemId)||!Array.isArray(raw?.files)||!Array.isArray(raw?.activity))throw invalid();
 const modern=raw.boardId!==undefined||raw.itemId!==undefined||raw.canAttach!==undefined;
 if(modern&&(raw.boardId!==boardId||raw.itemId!==itemId||typeof raw.canAttach!=='boolean'))throw invalid();
 const ids=new Set(),paths=new Set();
 const files=raw.files.map(row=>{
  if(!validUuid(row?.id)||ids.has(row.id)||paths.has(row.storage_path)||!validWorkspaceFilePath(row.storage_path,boardId,itemId)
   ||!name(row.file_name)||!Number.isSafeInteger(row.size_bytes)||row.size_bytes<0||row.size_bytes>FILE_LIMIT||!date(row.created_at)
   ||row.sha256!=null&&!digest(row.sha256)||row.update_id!=null&&!positiveId(row.update_id)||row.reply_id!=null&&!validUuid(row.reply_id))throw invalid();
  ids.add(row.id);paths.add(row.storage_path);
  return {id:row.id,storagePath:row.storage_path,fileName:row.file_name,sizeBytes:row.size_bytes,
   mimeType:validMime(row.mime_type)?row.mime_type:'application/octet-stream',createdAt:row.created_at,authorName:String(row.author_name||'Board member'),
   ...(row.sha256?{sha256:row.sha256}:{}),...(row.update_id?{updateId:row.update_id}:{}),...(row.reply_id?{replyId:row.reply_id}:{})};
 });
 const events=new Set();
 const activity=raw.activity.map(row=>{
  const id=String(row?.id??'');
  if(!positiveId(id)||typeof row.id==='number'&&!Number.isSafeInteger(row.id)||events.has(id)||!date(row.created_at))throw invalid();
  events.add(id);
  return {id,eventType:String(row.event_type||'Item activity'),message:String(row.message||''),actorName:String(row.actor_name||'Board member'),createdAt:row.created_at,
   ...(validUuid(row.actor_id)?{actorId:row.actor_id}:{}),...(name(row.column_name)?{columnName:row.column_name}:{}),...(name(row.group_name)?{groupName:row.group_name}:{})};
 });
 return {files,activity,...(modern?{canAttach:raw.canAttach}:{})};
}
export async function loadItemWorkspace(api,boardId,itemId){
 if(!validUuid(boardId)||!validUuid(itemId))throw new ApiError('Invalid item scope.',400);
 let raw;
 try{raw=await api.rpc('wm_board_item_workspace_v2',{p_board_id:boardId,p_item_id:itemId},{freshRead:true});}
 catch(error){
  // Only a genuinely missing version can use the old contracted read. Never
  // bypass a signed denial by trying a broader legacy endpoint.
  if(error?.code!=='PGRST202')throw error;
  raw=await api.rpc('wm_get_board_item_workspace',{p_item_id:itemId},{freshRead:true});
 }
 return normalizeItemWorkspace(raw,boardId,itemId);
}
export async function registerItemWorkspaceFiles(api,boardId,itemId,requestId,files){
 if(![boardId,itemId,requestId].every(validUuid)||!Array.isArray(files)||files.length<1||files.length>20)throw invalid();
 const prefix=boardId+'/'+itemId+'/update-'+requestId+'-';
 const expected=new Map();
 for(const file of files){
  if(!validWorkspaceFilePath(file.storagePath,boardId,itemId)||!file.storagePath.startsWith(prefix)||!validUuid(file.storagePath.slice(prefix.length))
   ||!name(file.fileName)||!validMime(file.mimeType)||!Number.isSafeInteger(file.sizeBytes)||file.sizeBytes<0||file.sizeBytes>FILE_LIMIT
   ||!digest(file.sha256)||expected.has(file.storagePath))throw invalid();
  expected.set(file.storagePath,file);
 }
 const raw=await api.rpc('wm_board_item_upload_files_v1',{p_board_id:boardId,p_item_id:itemId,p_request_id:requestId,p_files:files},{retryUnauthorized:false});
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||!Array.isArray(raw.files)||raw.files.length!==files.length)throw invalid();
 const seen=new Set(),paths=new Set();
 for(const file of raw.files){
  const original=expected.get(file?.storagePath);
  if(!validUuid(file?.id)||seen.has(file.id)||paths.has(file.storagePath)||!original||
   ['fileName','mimeType','sizeBytes','sha256'].some(key=>file[key]!==original[key]))throw invalid();
  seen.add(file.id);paths.add(file.storagePath);
 }
 return raw.files;
}
