/** CP-FRT-REQUEST-CONTROLS-02A — signed register page, delete, archive, import and OPEX reads.
 * Every rule is enforced by the database; this module only validates and presents it.
 * Until the matching migration is applied, reads fall back to the previous contracts.
 */
import {ApiError} from './session.js';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const money=/^\d{1,12}\.\d{2}$/;
const validMoney=value=>typeof value==='string'&&/^\d{1,30}(?:\.\d{1,2})?$/.test(value);
const blocks=new Set(['DENIED','APPROVED','FUNDS_RELEASED']);
export const FRT_FINANCE_ROLES=Object.freeze(['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER']);
export const FRT_REGISTER_STEP=100;
export const FRT_REGISTER_MAX=2000;
export const isFRTRpcMissing=error=>error?.code==='PGRST202'||Number(error?.status)===404&&/function|schema cache/i.test(error?.message||'');
const NOT_READY='This needs the Fund Tracker database update, which has not been applied yet.';
const unavailable=new WeakMap();
/** Remember a missing RPC for a minute so an un-migrated database costs one extra read, not one per load. */
async function optional(api,name,args){
 const seen=unavailable.get(api)||new Map();
 if(Date.now()-(seen.get(name)||0)<60000)return null;
 try{return await api.rpc(name,args);}
 catch(error){
  if(!isFRTRpcMissing(error))throw error;
  seen.set(name,Date.now());unavailable.set(api,seen);
  return null;
 }
}
export async function readFRTRegisterRows({api,workspaceId,companyCode,search='',loadCompany,limit=FRT_REGISTER_STEP,filters=null}){
 const size=Math.min(FRT_REGISTER_MAX,Math.max(1,Number(limit)||FRT_REGISTER_STEP));
 const args={p_workspace_id:workspaceId,p_company:companyCode,p_search:search,p_limit:size};
 let page=null,facets=false;
 if(filters){
  page=await optional(api,'frt_register_page_v2',{...args,
   p_requestor_id:filters.requestorId||null,p_perspective:filters.perspective||'global',
   p_perspective_company:filters.perspective==='global'?null:filters.perspectiveCompany,
   p_status:filters.statusFilter||'all',p_filing:filters.filingStatus||'all',
   p_date_from:filters.dateFrom||null,p_date_to:filters.dateTo||null});
  if(page===null&&(filters.requestorId||filters.perspective!=='global'))
   throw Error('Signed register filters unavailable');
  facets=page!==null;
 }
 if(!facets)page=await optional(api,'frt_register_page',args);
 if(page===null){
  if(loadCompany){
   const cursor=await loadCompany({api,workspaceId,companyCode,search});
   return {rows:cursor.rows,matching:cursor.totalCount,totals:null,limit:Math.max(100,cursor.rows.length)};
  }
  const rows=await api.rpc('frt_board_list_safe',{p_workspace_id:workspaceId,p_company:companyCode,p_search:search});
  return {rows,matching:null,totals:null,limit:100};
 }
 const totals=page?.totals;
 if(page?.company_code!==companyCode||!Array.isArray(page.rows)||page.rows.length>size||
    !Number.isSafeInteger(page.matching)||page.matching<page.rows.length||
    ['requested','completed','in_progress','blocked','pending_liquidation'].some(key=>!validMoney(totals?.[key]))||
    ['blocked_count','archived_count'].some(key=>!Number.isSafeInteger(totals?.[key])||totals[key]<0)||
    page.rows.some(row=>!validControls(row)))
  throw Error('FRT register page contract invalid');
 if(facets){
  if(!Array.isArray(page.requestors)||new Set(page.requestors.map(x=>x?.id)).size!==page.requestors.length||
     page.requestors.some(x=>!uuid.test(x?.id||'')||!nullableText(x.name,180)||!Number.isSafeInteger(x.count)||x.count<1)||
     page.requestors.reduce((sum,x)=>sum+(filters.requestorId&&x.id!==filters.requestorId?0:x.count),0)!==page.matching||
     page.rows.some(row=>!uuid.test(row.requestor_id||'')||!page.requestors.some(x=>x.id===row.requestor_id)||(filters.requestorId&&row.requestor_id!==filters.requestorId)))
   throw Error('FRT register requestor facet contract invalid');
 }
 return {rows:page.rows,matching:page.matching,limit:size,...(facets?{requestors:page.requestors}:{}),totals:{requested:totals.requested,completed:totals.completed,
  inProgress:totals.in_progress,blocked:totals.blocked,pendingLiquidation:totals.pending_liquidation,
  blockedCount:totals.blocked_count,archivedCount:totals.archived_count}};
}
const nullableText=(value,max)=>value===null||typeof value==='string'&&value.length<=max;
const requestorUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validControls=row=>money.test(row?.amount||'')&&(row.requestor_id===undefined||row.requestor_id===null||requestorUuid.test(row.requestor_id))&&nullableText(row.requestor_name,180)&&nullableText(row.on_behalf_of,120)&&
 Number.isSafeInteger(row.attachment_count)&&row.attachment_count>=0&&
 (row.deadline_at===null||Number.isFinite(Date.parse(row.deadline_at)))&&
 (row.liquidation_outstanding===undefined||typeof row.liquidation_outstanding==='boolean')&&
 (row.delete_block===null||blocks.has(row.delete_block));
/** Extra register fields; an older safe-list row contributes none. */
export const projectFRTControls=row=>row?.amount===undefined?{}:{
 amount:row.amount,requestor:row.requestor_name?.trim()||'Unresolved requestor',
 requestorId:typeof row.requestor_id==='string'&&requestorUuid.test(row.requestor_id)?row.requestor_id.toLowerCase():null,onBehalfOf:row.on_behalf_of||'',isOwn:row.is_own===true,
 attachmentCount:row.attachment_count,deadlineAt:row.deadline_at,
 ...(typeof row.liquidation_outstanding==='boolean'?{liquidationOutstanding:row.liquidation_outstanding}:{}),
 deleteBlock:row.delete_block,canArchive:row.can_archive===true};

async function write(api,name,args,verb){
 try{return await api.rpc(name,args);}
 catch(error){
  if(isFRTRpcMissing(error))throw new ApiError(NOT_READY,409);
  if([400,401,403,404,409,422].includes(Number(error?.status)))throw error;
  const uncertain=new ApiError('The connection dropped before the '+verb+' was confirmed. Refresh the list before trying again.',409);
  uncertain.schemaOutcomeUncertain=true;throw uncertain;
 }
}
export async function deleteFRTRequest({api,transport,workspaceId,requestId,reason}={}){
 const text=String(reason||'').trim();
 if(!uuid.test(workspaceId||'')||!uuid.test(requestId||''))throw new ApiError('Select a request to delete.',400);
 if(text.length<3||text.length>500)throw new ApiError('Enter a reason of 3 to 500 characters.',400);
 const receipt=await write(api,'frt_delete_request',{p_workspace_id:workspaceId,p_request_id:requestId,p_reason:text},'deletion');
 if(receipt?.ok!==true||receipt.requestId!==requestId||!Array.isArray(receipt.objectPaths))
  throw new ApiError('The deletion could not be confirmed. Refresh the list before trying again.',409);
 // The record is already gone; a file that cannot be removed stays private and is reported.
 const removed=await Promise.allSettled(receipt.objectPaths.map(path=>transport.storageRequest(
  '/storage/v1/object/frt-attachments/'+String(path).split('/').map(encodeURIComponent).join('/'),{method:'DELETE',contentType:null})));
 return {requestId,voucher:receipt.voucher,filesLeft:removed.filter(item=>item.status==='rejected').length};
}
export async function archiveFRTRequest({api,workspaceId,requestId}={}){
 if(!uuid.test(workspaceId||'')||!uuid.test(requestId||''))throw new ApiError('Select a request to archive.',400);
 const receipt=await write(api,'frt_archive_request',{p_workspace_id:workspaceId,p_request_id:requestId},'archive');
 if(receipt?.ok!==true||receipt.requestId!==requestId||!receipt.archivedAt)
  throw new ApiError('The archive could not be confirmed. Refresh the list before trying again.',409);
 return {requestId};
}
export async function importFRTRequests({api,workspaceId,importKey,rows,allowDuplicates=false}={}){
 if(!uuid.test(workspaceId||'')||!uuid.test(importKey||'')||!Array.isArray(rows)||!rows.length||rows.length>200)
  throw new ApiError('Import between 1 and 200 requests.',400);
 const receipt=await write(api,'frt_bulk_import_requests',{p_workspace_id:workspaceId,p_import_key:importKey,p_rows:rows,p_allow_duplicates:allowDuplicates===true},'import');
 if(receipt?.ok===true&&receipt.imported===rows.length)return {ok:true,imported:receipt.imported};
 if(receipt?.ok!==false||!Array.isArray(receipt.errors)||!Array.isArray(receipt.duplicates))
  throw new ApiError('The import could not be confirmed. Refresh the list before trying again.',409);
 return {ok:false,errors:receipt.errors.map(item=>({row:Number(item.row),message:String(item.message||'')})),duplicates:receipt.duplicates.map(Number)};
}
export async function readFRTOpex({api,workspaceId,companyCode,role,range=null}){
 const custom=FRT_FINANCE_ROLES.includes(role)&&range?.from&&range?.to?range:null;
 const raw=await optional(api,'frt_opex_analytics',{p_workspace_id:workspaceId,p_company:companyCode,p_from:custom?.from||null,p_to:custom?.to||null});
 if(raw===null)return null;
 const departments=raw?.departments;
 if(raw?.company_code!==companyCode||!validMoney(raw.requested_total)||!validMoney(raw.spent_total)||!Number.isSafeInteger(raw.request_count)||
    !Array.isArray(raw.top_categories)||raw.top_categories.length>5||raw.top_categories.some(x=>typeof x?.category!=='string'||!validMoney(x.requested_amount))||
    !Array.isArray(raw.monthly_trend)||raw.monthly_trend.length<1||raw.monthly_trend.length>38||
    raw.monthly_trend.some(x=>!/^\d{4}-(0[1-9]|1[0-2])$/.test(x?.month||'')||!validMoney(x.requested_amount)||!validMoney(x.spent_amount))||
    !(departments===null||Array.isArray(departments)&&departments.every(x=>typeof x?.department==='string'&&Number.isSafeInteger(x.request_count)&&validMoney(x.requested_amount)&&validMoney(x.spent_amount))))
  throw Error('FRT OPEX contract invalid');
 return {from:custom?.from||'',to:custom?.to||'',requestCount:raw.request_count,
  departments:departments?.map(x=>({department:x.department,count:x.request_count,requestedAmount:x.requested_amount,spentAmount:x.spent_amount}))||null,
  analytics:{companyCode,requestedTotal:raw.requested_total,spentTotal:raw.spent_total,
   topCategories:raw.top_categories.map(x=>({category:x.category,requestedAmount:x.requested_amount})),
   monthlyTrend:raw.monthly_trend.map(x=>({month:x.month,requestedAmount:x.requested_amount,spentAmount:x.spent_amount}))}};
}
export async function readFRTArchiveRows({api,workspaceId,companyCode}){
 const rows=await optional(api,'frt_archive_page',{p_workspace_id:workspaceId,p_company:companyCode,p_limit:FRT_REGISTER_MAX});
 return rows===null?{rows:await api.rpc('frt_archive_list',{p_workspace_id:workspaceId,p_company:companyCode,p_search:'',p_limit:500}),limit:500}:{rows,limit:FRT_REGISTER_MAX};
}
