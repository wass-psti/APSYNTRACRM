/** One scoped signed read per opened file, one idempotent RPC per mutation. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
const invalid=()=>new ApiError('Invalid signed file comment receipt.',409);
const validDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const point=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1;
export function normalizeFileComments(raw,boardId,itemId,fileId){
 if(![boardId,itemId,fileId].every(validUuid)||raw?.boardId!==boardId||raw.itemId!==itemId||raw.fileId!==fileId||!validUuid(raw.actorId)||typeof raw.canComment!=='boolean'||!Array.isArray(raw.comments))throw invalid();
 const ids=new Set(),pins=new Set();
 const comments=raw.comments.map(row=>{
  if(!validUuid(row?.id)||ids.has(row.id)||!validUuid(row.authorId)||row.parentId!==null&&!validUuid(row.parentId)||typeof row.authorName!=='string'||typeof row.body!=='string'||!row.body.trim()||Array.from(row.body).length>5000||!validDate(row.createdAt)||!Number.isSafeInteger(row.revision)||row.revision<1||typeof row.resolved!=='boolean'||!Number.isSafeInteger(row.likes)||row.likes<0||typeof row.liked!=='boolean')throw invalid();
  const anchored=row.x!==null||row.y!==null||row.pin!==null;
  if(anchored&&(!point(row.x)||!point(row.y)||!Number.isSafeInteger(row.pin)||row.pin<1||pins.has(row.pin)||row.parentId!==null))throw invalid();
  if(row.parentId!==null&&row.resolved)throw invalid();
  if(anchored)pins.add(row.pin);ids.add(row.id);
  return {id:row.id,parentId:row.parentId,authorId:row.authorId,authorName:row.authorName,body:row.body,x:row.x,y:row.y,pin:row.pin,resolved:row.resolved,revision:row.revision,createdAt:row.createdAt,likes:row.likes,liked:row.liked};
 });
 const roots=new Set(comments.filter(row=>row.parentId===null).map(row=>row.id));
 if(comments.some(row=>row.parentId!==null&&!roots.has(row.parentId)))throw invalid();
 return {boardId,itemId,fileId,actorId:raw.actorId,canComment:raw.canComment,comments};
}
function scope(boardId,itemId,fileId){if(![boardId,itemId,fileId].every(validUuid))throw invalid();return {p_board_id:boardId,p_item_id:itemId,p_file_id:fileId};}
export async function loadFileComments(api,boardId,itemId,fileId){
 const raw=await api.rpc('wm_board_file_comments_read_v1',scope(boardId,itemId,fileId),{freshRead:true});
 return normalizeFileComments(raw,boardId,itemId,fileId);
}
export async function mutateFileComment(api,boardId,itemId,fileId,requestId,action,data){
 if(!validUuid(requestId)||!['post','reply','edit','delete','like','resolve'].includes(action)||!data||typeof data!=='object'||Array.isArray(data))throw invalid();
 const raw=await api.rpc('wm_board_file_comment_mutate_v1',{...scope(boardId,itemId,fileId),p_request_id:requestId,p_action:action,p_data:data},{retryUnauthorized:false});
 return normalizeFileComments(raw,boardId,itemId,fileId);
}
