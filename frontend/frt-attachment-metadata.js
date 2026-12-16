/** Bounded request attachment projections via the existing signed FRT RPC. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const company=/^[A-Za-z0-9_-]{1,32}$/;
const maxBytes=15*1024*1024;
function scope({workspaceId,companyCode,requestId}){
 if(!uuid.test(workspaceId||'')||!company.test(companyCode||'')||
    (requestId!==undefined&&!uuid.test(requestId||'')))throw Error('Invalid attachment scope.');
}
function validPath(path,workspaceId,requestId){
 if(typeof path!=='string')return false;
 const parts=path.split('/');
 return parts.length===3&&parts[0]===workspaceId&&parts[1]===requestId&&
  /^[0-9a-f-]{36}(?:\.[A-Za-z0-9]{1,12})?$/i.test(parts[2]);
}
export function projectFRTAttachmentRows(rows,{workspaceId,requestId}){
 if(!Array.isArray(rows)||rows.length>200)throw Error('Invalid attachment page.');
 const seen=new Set();
 return rows.map(row=>{
  if(!uuid.test(row?.id||'')||seen.has(row.id)||row.workspace_id!==workspaceId||
   row.fund_request_id!==requestId||typeof row.file_name!=='string'||!row.file_name.trim()||
   row.file_name.length>250||typeof row.mime_type!=='string'||row.mime_type.length>180||
   !Number.isSafeInteger(row.file_size)||row.file_size<0||row.file_size>maxBytes||
   typeof row.category!=='string'||!Number.isFinite(Date.parse(row.created_at))||
   !(row.object_path===null||validPath(row.object_path,workspaceId,requestId)))
   throw Error('Attachment metadata could not be verified.');
  seen.add(row.id);
  return {id:row.id,name:row.file_name,type:row.mime_type,size:row.file_size,
   category:row.category,createdAt:row.created_at,path:row.object_path};
 });
}
export async function loadFRTAttachmentCounts({api,workspaceId,companyCode,requestIds}){
 scope({workspaceId,companyCode});
 if(!Array.isArray(requestIds)||requestIds.some(id=>!uuid.test(id)))throw Error('Invalid request list.');
 const rows=await api.rpc('frt_reference_read',{p_workspace_id:workspaceId,p_kind:'attachment_counts',
  p_company:companyCode,p_limit:100});
 if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid attachment counts.');
 const counts=Object.create(null),seen=new Set(),allowed=new Set(requestIds);
 for(const row of rows){
  if(!uuid.test(row?.request_id||'')||seen.has(row.request_id)||
   !Number.isSafeInteger(row.count)||row.count<0)throw Error('Invalid attachment count.');
  seen.add(row.request_id);
  if(allowed.has(row.request_id))counts[row.request_id]=row.count;
 }
 return counts;
}
export async function loadFRTAttachmentPage({api,workspaceId,companyCode,requestId,offset=0,limit=50}){
 scope({workspaceId,companyCode,requestId});
 if(!Number.isSafeInteger(offset)||offset<0||offset>100000||
  !Number.isSafeInteger(limit)||limit<1||limit>199)throw Error('Invalid attachment page.');
 const rows=await api.rpc('frt_reference_read',{p_workspace_id:workspaceId,p_kind:'attachments',
  p_company:companyCode,p_request_id:requestId,p_limit:limit+1,p_offset:offset});
 const items=projectFRTAttachmentRows(rows,{workspaceId,requestId});
 if(items.length>limit+1)throw Error('Attachment page exceeded its limit.');
 return {items:items.slice(0,limit),hasMore:items.length>limit,offset,limit};
}
