/** CP-FRT-WF-02: signed receipt readback and revision-bound submission. */
import {ApiError} from './session.js';
import {stageLiquidationFiles,validateLiquidationAttachmentSnapshot,readLiquidationFile} from './frt-liquidation-attachments.js';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const amount=/^\d{1,12}(?:\.\d{1,2})?$/;
const date=/^\d{4}-\d{2}-\d{2}$/;
const cents=v=>{const [whole,fraction='']=v.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));};
const money=c=>(c/100n).toString()+'.'+(c%100n).toString().padStart(2,'0');
const err=(message,status=400)=>new ApiError(message,status);
const validDate=v=>date.test(v)&&!Number.isNaN(Date.parse(v))&&
 new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function validateFRTReceipts(items,{extended=false}={}){
 if(!Array.isArray(items)||items.length<1||items.length>100)
  throw err('Add between 1 and 100 receipts.');
 let total=0n;
 const parsed=items.map((r,i)=>{
  const description=String(r.description??'').trim();
  const vendor=String(r.vendor??'').trim();
  const orInvoiceNo=String(r.orInvoiceNo??'').trim();
  const receiptDate=String(r.receiptDate??'');
  const value=String(r.amount??'').trim();
  if(!description||description.length>500||vendor.length>250||
   orInvoiceNo.length>150||!validDate(receiptDate)||!amount.test(value)||
   cents(value)<=0n)
   throw err('Receipt '+(i+1)+' requires a valid date, purpose, and positive amount (2 decimals maximum).');
  total+=cents(value);
  if(total>99999999999999n)throw err('Receipt total exceeds supported financial precision.');
  const base={description,vendor,orInvoiceNo,receiptDate,amount:money(cents(value))};
  if(!extended)return base;
  const allocation=String(r.requestedAmount??'').trim();
  const vendorAddress=String(r.vendorAddress??'').trim(),vendorTin=String(r.vendorTin??'').trim();
  if((allocation&&!amount.test(allocation))||vendorAddress.length>500||vendorTin.length>100)
   throw err('Receipt '+(i+1)+' contains invalid requested amount or vendor details.');
  return {...base,requestedAmount:allocation?money(cents(allocation)):null,vendorAddress,vendorTin};
 });
 return {items:parsed,total:money(total)};
}
/** Draft-only reconciliation against the signed request total, never a new financial write. */
export function projectFRTDraftReconciliation(requestedAmount,items){
 const requested=String(requestedAmount??'').trim();
 if(!amount.test(requested))throw err('Requested amount is unavailable.');
 const {total}=validateFRTReceipts(items);
 const difference=cents(requested)-cents(total);
 return {
  totalSpent:total,
  balanceLabel:difference>0n?'To Return':difference<0n?'Excess':'Balanced',
  balanceAmount:money(difference<0n?-difference:difference)
 };
}
/** Allocations are descriptive; only the signed request amount drives settlement. */
export function projectFRTExpenseAllocation(requestedAmount,items){
 const signedAmount=String(requestedAmount??'').trim();
 if(!amount.test(signedAmount))throw err('Requested amount is unavailable.');
 const {items:parsed}=validateFRTReceipts(items,{extended:true});
 const allocated=parsed.reduce((sum,row)=>sum+(row.requestedAmount===null?0n:cents(row.requestedAmount)),0n);
 const difference=cents(signedAmount)-allocated;
 return {allocatedAmount:money(allocated),allocationDifference:money(difference<0n?-difference:difference),
  allocationLabel:difference===0n?'Fully allocated':difference>0n?'Unallocated':'Above request',
  rows:parsed.map(row=>{
   if(row.requestedAmount===null)return null;
   const d=cents(row.requestedAmount)-cents(row.amount);
   return {label:d===0n?'Balanced':d>0n?'To Return':'Excess',amount:money(d<0n?-d:d)};
  })};
}
async function signed({auth,api,workspaceId}){
 const user=await auth?.getVerifiedUser();
 const context=await api?.context();
 if(!uuid.test(user?.id||'')||auth.userId!==user.id||
  context?.user_id!==user.id||context?.workspace_id!==workspaceId||
  context?.profile?.status!=='active')
  throw err('Signed financial session is unavailable.',403);
 const boot=await api.rpc('frt_bootstrap',{p_workspace_id:workspaceId});
 if(boot?.membership?.user_id!==user.id||boot.membership.workspace_id!==workspaceId||
  boot.membership.status!=='active'||boot.membership.enabled!==true)
  throw err('Fund Tracker membership is not active.',403);
 return user.id;
}
export async function loadFRTLiquidation({auth,api,workspaceId,requestId,allowedRequestIds}){
 if(!uuid.test(workspaceId||'')||!uuid.test(requestId||'')||
  !allowedRequestIds?.includes(requestId))throw err('Request is not in the signed list.',403);
 await signed({auth,api,workspaceId});
 const data=await api.rpc('frt_liquidation_snapshot',{
  p_workspace_id:workspaceId,p_request_id:requestId});
 if(data?.workspaceId!==workspaceId||data?.requestId!==requestId||
  !Array.isArray(data.items)||typeof data.requestedAmount!=='string'||
  typeof data.spentAmount!=='string'||typeof data.remainingAmount!=='string'||
  !['NOT_SUBMITTED','BALANCED','UNLIQUIDATED','OVERAGE_RECORDED'].includes(data.reconciliationState)||
  (data.revision!==null&&typeof data.revision!=='string'))
  throw err('Liquidation readback contract is invalid.',409);
 if(data.detailVersion!==undefined&&data.detailVersion!==1)throw err('Liquidation details contract is unsupported.',409);
 if(data.detailVersion===1){
  validateLiquidationAttachmentSnapshot(data.attachments,workspaceId,requestId);
  // Historical receipts may predate mandatory receipt dates; preserve their existing read access.
 }
 return data;
}
export async function downloadFRTLiquidationAttachment({auth,api,transport,workspaceId,requestId,allowedRequestIds,attachmentId}){
 const snapshot=await loadFRTLiquidation({auth,api,workspaceId,requestId,allowedRequestIds});
 const row=snapshot.attachments?.find(item=>item.id===attachmentId);
 if(!row)throw err('Supporting document is not linked to this liquidation.',404);
 const actor=await signed({auth,api,workspaceId});
 const result=await readLiquidationFile({transport,row});
 if(await signed({auth,api,workspaceId})!==actor)throw err('Signed workspace changed during download.',409);
 return result;
}
export async function submitFRTLiquidation({
 auth,api,transport,workspaceId,requestId,allowedRequestIds,snapshot,items,notes='',submissionKey,files=[]
}){
 if(!uuid.test(workspaceId||'')||!uuid.test(requestId||'')||
  !allowedRequestIds?.includes(requestId)||!uuid.test(submissionKey||'')||
  snapshot?.requestId!==requestId||snapshot?.workspaceId!==workspaceId||
  !snapshot.eligible||typeof notes!=='string'||notes.length>2000)
  throw err('Liquidation is not eligible or submission is invalid.',403);
 const extended=snapshot.detailVersion===1;
 if(!extended&&files.length)throw err('Receipt storage contract is not yet available. Refresh Fund Tracker.',409);
 const validated=validateFRTReceipts(items,{extended});
 const actor=await signed({auth,api,workspaceId});
 const attachments=extended?await stageLiquidationFiles({transport,workspaceId,requestId,submissionKey,files,
  savedCount:snapshot.attachments.length}):[];
 if(extended&&await signed({auth,api,workspaceId})!==actor)throw err('Signed workspace changed during receipt upload.',409);
 // The database locks the request and compares revisions atomically.
 // Repeating an acknowledged submission key must bypass a stale client revision.
 let reply;
 try{
  reply=await api.rpc('frt_submit_liquidation_v2',{
   p_workspace_id:workspaceId,p_request_id:requestId,
   p_payload:{...validated,notes,expectedRevision:snapshot.revision,submissionKey,
    ...(extended?{detailVersion:1,attachments}:{})}
  });
 }catch(error){
  if(error?.code==='40001'||error?.status===409)throw err('Liquidation changed. Reload before submitting.',409);
  throw error;
 }
 if(reply?.ok!==true||typeof reply.revision!=='string')
  throw err('Liquidation outcome is uncertain. Refresh before retrying.',409);
 const readback=await loadFRTLiquidation({auth,api,workspaceId,requestId,allowedRequestIds});
 const canonical=rows=>rows.map(row=>JSON.stringify({
  description:row.description,receiptDate:row.receiptDate,
  amount:row.amount,vendor:row.vendor||'',orInvoiceNo:row.orInvoiceNo||'',
  ...(extended?{requestedAmount:row.requestedAmount??null,vendorAddress:row.vendorAddress||'',vendorTin:row.vendorTin||''}:{})
 })).sort();
 if(extended){
  const expected=[...snapshot.attachments,...attachments];
  const actual=readback.attachments;
  if(readback.detailVersion!==1||actual.length!==expected.length||!expected.every(file=>
   actual.some(saved=>saved.path===file.path&&saved.name===file.name&&saved.type===file.type&&saved.size===file.size&&
    (!file.id||saved.id===file.id)&&(!attachments.some(newFile=>newFile.path===file.path)||saved.available))))
   throw err('Submission acknowledged but supporting documents differ. Refresh before retrying.',409);
 }
 if(readback.revision!==reply.revision||readback.spentAmount!==reply.spentAmount||
  JSON.stringify(canonical(readback.items))!==JSON.stringify(canonical(validated.items)))
  throw err('Save acknowledged but readback differs. Refresh before retrying.',409);
 return readback;
}
