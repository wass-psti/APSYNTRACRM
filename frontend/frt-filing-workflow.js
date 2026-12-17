/** Signed FRT creation and atomic filing-state persistence. No privileged browser client. */
import {normalizePoExpenseReference} from './frt-po-expenses.js';
import {ApiError} from './session.js';
import {isFRTRpcMissing} from './frt-request-controls.js';
import {validFRTDate} from './frt-board-date-edit.js';
import {generateFRTRequestName} from './frt-request-name.js?v=cp-frt-request-optional-payee-20261209';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const companyPattern=/^[A-Za-z0-9_-]{1,32}$/;
const states=new Set(['NOT_FILED','FILED']);
function fail(message,status=400){throw new ApiError(message,status);}
function uncertain(message){
 const error=new ApiError(message,409);
 error.schemaOutcomeUncertain=true;
 return error;
}
async function context({auth,api,workspaceId,companyCode,role}){
 if(!auth||!api||!uuid.test(workspaceId||'')||!companyPattern.test(companyCode||''))
  fail('Valid signed FRT workspace and company are required.',403);
 const user=await auth.getVerifiedUser(),ctx=await api.context();
 if(!uuid.test(user?.id||'')||auth.userId!==user.id||ctx?.user_id!==user.id||
    ctx?.workspace_id!==workspaceId||ctx?.profile?.status!=='active')
  fail('FRT signed session changed. Refresh the board.',403);
 const bootstrap=await api.rpc('frt_bootstrap',{p_workspace_id:workspaceId});
 const member=bootstrap?.membership;
 if(member?.enabled!==true||member?.status!=='active'||member?.user_id!==user.id||
    member?.workspace_id!==workspaceId||member?.role!==role||
    !Array.isArray(bootstrap?.companies)||!bootstrap.companies.some(c=>c?.code===companyCode))
  fail('FRT workspace membership or company changed.',403);
 return user.id;
}
async function ensureSameActor({auth,api,workspaceId,actorId}){
 const actor=await auth.getVerifiedUser(),ctx=await api.context();
 if(actor?.id!==actorId||auth.userId!==actorId||ctx?.user_id!==actorId||
    ctx?.workspace_id!==workspaceId||ctx?.profile?.status!=='active')
  fail('FRT session changed before saving.',403);
}
function normalizeRequest(data,companyCode){
 const trim=(v,max=250)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
 const department=trim(data?.department),fundSource=trim(data?.fundSource),
  description=trim(data?.description,2500),
  requestDate=data?.requestDate,dateNeeded=data?.dateNeeded;
 const rawItems=Array.isArray(data?.items)?data.items:
  [{category:data?.category,amount:data?.amount}];
 if(department.length<2||fundSource.length<2||
   description.length<3||!validFRTDate(requestDate)||!validFRTDate(dateNeeded)||
   rawItems.length<1||rawItems.length>100)
  fail('Complete the fund request, date, and expense lines.');
 let total=0;
 const items=rawItems.map(item=>{
  const itemCategory=trim(item?.category,180);
  const amountString=String(item?.amount??'').trim();
  const amount=Number(amountString);
  if(!itemCategory||!/^\d{1,12}(?:\.\d{1,2})?$/.test(amountString)||
     !Number.isFinite(amount)||amount<=0||amount>999999999999.99)
   fail('Every expense item requires a category and positive amount.');
  total+=amount;
  return {category:itemCategory,amount};
 });
 if(!Number.isFinite(total)||total>999999999999.99)
  fail('The total expense amount exceeds the supported limit.');
 const behalf=String(data?.onBehalfOf??'').trim();
 if(behalf&&(behalf.length<2||behalf.length>120))fail('On Behalf Of must be 2 to 120 characters.');
 const title=generateFRTRequestName({companyCode,items});
 if(!title)fail('A request name could not be generated from the selected company, categories and amounts.');
 const recipientName=trim(data?.recipientName),recipientAccount=trim(data?.recipientAccount);
 if((recipientName.length>0&&recipientName.length<2)||recipientName.length>180||
    recipientAccount.length<3||recipientAccount.length>180)
  fail('Enter a valid destination account and, if supplied, a valid beneficiary name.');
 const optional={recipientBank:trim(data?.recipientBank),orderIntakeNo:trim(data?.orderIntakeNo),
  checkNo:trim(data?.checkNo)};
 for(const [key,value] of Object.entries(optional)){
  if(data?.[key]!==undefined&&String(data[key]??'').trim().length>180)
   fail('Optional request details exceed the supported length.');
 }
 return {title,department,fundSource,description,requestDate,dateNeeded,items,
  recipientName,recipientAccount,
  ...(trim(data?.onBehalfOf,120)?{onBehalfOf:trim(data.onBehalfOf,120)}:{}),
  ...(Object.hasOwn(data,'poExpenseNumber')?normalizePoExpenseReference(data):{}),
  ...Object.fromEntries(Object.entries(optional).filter(([,v])=>v!==''))};
}
export async function createSignedFRTRequest({auth,api,workspaceId,companyCode,role,
 data,allowPotentialDuplicate=false}={}){
 const payload=normalizeRequest(data,companyCode);
 const actor=await context({auth,api,workspaceId,companyCode,role});
 await ensureSameActor({auth,api,workspaceId,actorId:actor});
 // A single write only. On ambiguous network failure, never reissue a create.
 let row;
 try{
  row=await api.rpc(payload.onBehalfOf?'frt_file_request':'frt_create_request',{p_workspace_id:workspaceId,
   p_payload:{...payload,company:companyCode,allowPotentialDuplicate:allowPotentialDuplicate===true}});
 }catch(error){
  if(payload.onBehalfOf&&isFRTRpcMissing(error))
   fail('On Behalf Of needs the Fund Tracker database update. Clear that field to submit now.',409);
  if(error?.code==='23505'&&/Potential duplicate fund request/i.test(error?.message||'')){
   return {status:'DUPLICATE_WARNING'};
  }
  if([400,401,403,404,409,422].includes(Number(error?.status)))throw error;
  throw uncertain('Request creation may have succeeded. Refresh before submitting again.');
 }
 if(!uuid.test(row?.id||'')||row.workspace_id!==workspaceId||
    row.requestor_id!==actor||row.title!==payload.title||
    row.filing_status!=='NOT_FILED'||
    (Object.hasOwn(payload,'poExpenseNumber')&&(
     String(row.po_expense_number??'').trim().toLowerCase()!==payload.poExpenseNumber.toLowerCase()||
     (payload.poExpenseOrderId&&(row.po_expense_order_id!==payload.poExpenseOrderId||row.po_expense_record_kind!==payload.poExpenseRecordKind))))){
  throw uncertain('FRT creation outcome is uncertain. Refresh requests before trying again.');
 }
 let list;
 try{
  list=await api.rpc('frt_board_list_safe',{
   p_workspace_id:workspaceId,p_company:companyCode,p_search:''});
 }catch{
  throw uncertain('Request saved but readback is unavailable. Refresh before submitting again.');
 }
 if(!Array.isArray(list)||!list.some(r=>r.id===row.id&&r.filing_status==='NOT_FILED')){
  throw uncertain('Created request was not verified in the signed list. Refresh before retrying.');
 }
 return {status:'SAVED',requestId:row.id,filingStatus:'NOT_FILED'};
}
export async function updateSignedFRTFiling({auth,api,workspaceId,companyCode,role,
 requestId,expectedStatus,nextStatus,listedRequestIds,voucher=''}={}){
 // Searching by voucher finds the row even when it is older than the newest 100.
 const search=typeof voucher==='string'&&voucher.length<=100&&voucher!=='—'?voucher:'';
 if(!uuid.test(requestId||'')||!Array.isArray(listedRequestIds)||
    !listedRequestIds.includes(requestId)||!states.has(expectedStatus)||
    !states.has(nextStatus)||nextStatus===expectedStatus)
  fail('Select a current, listed FRT request and a different filing state.');
 const actor=await context({auth,api,workspaceId,companyCode,role});
 const before=await api.rpc('frt_board_list_safe',{
  p_workspace_id:workspaceId,p_company:companyCode,p_search:search});
 if(!Array.isArray(before)||!before.some(r=>r.id===requestId&&r.filing_status===expectedStatus))
  fail('Filing status changed elsewhere. Refresh before saving.',409);
 await ensureSameActor({auth,api,workspaceId,actorId:actor});
 const receipt=await api.rpc('frt_set_request_filing_status',{
  p_workspace_id:workspaceId,p_request_id:requestId,p_company:companyCode,
  p_expected_status:expectedStatus,p_next_status:nextStatus});
 if(receipt?.ok!==true||receipt.requestId!==requestId||receipt.filingStatus!==nextStatus){
  const err=new ApiError('Filing outcome uncertain. Refresh before retrying.',409);
  err.schemaOutcomeUncertain=true;throw err;
 }
 const after=await api.rpc('frt_board_list_safe',{
  p_workspace_id:workspaceId,p_company:companyCode,p_search:search});
 if(!Array.isArray(after)||!after.some(r=>r.id===requestId&&r.filing_status===nextStatus)){
  const err=new ApiError('Filing persistence could not be verified. Refresh requests.',409);
  err.schemaOutcomeUncertain=true;throw err;
 }
 return {status:'SAVED',filingStatus:nextStatus};
}
