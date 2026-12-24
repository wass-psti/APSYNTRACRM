/** Existing signed item-workspace projection. Load only on the Files/Activity tab.
 * The server checks Board view access and returns rows for exactly one item.
 * Ignore legacy update bodies and emails; paginated Updates has its own reader.
 */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
const FILE_LIMIT=20*1024*1024;

export function validWorkspaceFilePath(path,boardId,itemId){
 if(typeof path!=='string'||!validUuid(boardId)||!validUuid(itemId))return false;
 const parts=path.split('/');
 return parts.length>=3&&parts[0]===boardId&&parts[1]===itemId&&parts.slice(2).every(part=>
  part&&part!=='.'&&part!=='..'&&!/[\\\u0000-\u001f\u007f]/.test(part));
}
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export function normalizeItemWorkspace(raw,boardId,itemId){
 if(!validUuid(boardId)||!validUuid(itemId)||!Array.isArray(raw?.files)||!Array.isArray(raw?.activity))
  throw new ApiError('Invalid signed item workspace.',409);
 const ids=new Set();
 const files=raw.files.map(row=>{
  if(!validUuid(row?.id)||ids.has(row.id)||!validWorkspaceFilePath(row.storage_path,boardId,itemId)
   ||typeof row.file_name!=='string'||!row.file_name.trim()||/[\u0000-\u001f\u007f]/.test(row.file_name)
   ||!Number.isSafeInteger(row.size_bytes)||row.size_bytes<0||row.size_bytes>FILE_LIMIT
   ||!date(row.created_at))throw new ApiError('Invalid signed item file.',409);
  ids.add(row.id);
  return {id:row.id,storagePath:row.storage_path,fileName:row.file_name,sizeBytes:row.size_bytes,
   mimeType:String(row.mime_type||'application/octet-stream'),createdAt:row.created_at,
   authorName:String(row.author_name||'Board member')};
 });
 const events=new Set();
 const activity=raw.activity.map(row=>{
  const id=String(row?.id??'');
  if(!/^[1-9]\d{0,18}$/.test(id)||typeof row.id==='number'&&!Number.isSafeInteger(row.id)
    ||events.has(id)||!date(row.created_at))throw new ApiError('Invalid signed item activity.',409);
  events.add(id);
  return {id,eventType:String(row.event_type||'Item activity'),message:String(row.message||''),
   actorName:String(row.actor_name||'Board member'),createdAt:row.created_at};
 });
 return {files,activity};
}
export async function loadItemWorkspace(api,boardId,itemId){
 if(!validUuid(boardId)||!validUuid(itemId))throw new ApiError('Invalid item scope.',400);
 return normalizeItemWorkspace(await api.rpc('wm_get_board_item_workspace',{p_item_id:itemId},{freshRead:true}),boardId,itemId);
}
