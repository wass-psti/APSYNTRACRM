/** CP-FRT-LIQUIDATION-FOLLOWUP-01A — Finance follow-up of pending liquidations.
 * Reads frt_liquidation_followup_company and writes reminders through
 * frt_send_liquidation_reminders. Deadlines stay server-owned: 72 hours after
 * the bank execution Finance recorded. Nothing here recalculates them.
 */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const companyPattern=/^[A-Za-z0-9_-]{1,32}$/;
const amount=/^\d{1,12}\.\d{2}$/;
const liquidationStates=new Set(['NOT_SUBMITTED','SUBMITTED','UNDER_REVIEW','APPROVED','RETURNED']);
const deadlineStates=new Set(['OVERDUE','DUE_SOON','ON_TRACK']);
export const FRT_FOLLOWUP_ROLES=Object.freeze(['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER']);
const isTime=value=>typeof value==='string'&&value.length<80&&Number.isFinite(Date.parse(value));
const short=(value,max)=>typeof value==='string'&&value.length<=max;
const fail=(message,status=400,code='FRT_LIQUIDATION_FOLLOWUP_INVALID')=>{
 const error=new Error(message);error.status=status;error.code=code;return error;
};

/** Returns null when the server reply does not match the contract. */
export function projectFRTLiquidationFollowup(raw,companyCode){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.companyCode!==companyCode||
    raw.source!=='STAFF_RECORDED_BANK_EVIDENCE'||raw.deadlineHours!==72||
    !isTime(raw.generatedAt)||!Array.isArray(raw.rows)||raw.rows.length>200)return null;
 const rows=[];const seen=new Set();
 for(const row of raw.rows){
  if(!row||typeof row!=='object'||!uuid.test(row.requestId||'')||seen.has(row.requestId)||
     !(short(row.voucher,100)||row.voucher===null)||!short(row.title,250)||
     !(row.requestorName===undefined||row.requestorName===null||short(row.requestorName,180))||
     !(row.onBehalfOf===undefined||row.onBehalfOf===null||short(row.onBehalfOf,120))||
     !liquidationStates.has(row.liquidationStatus)||!isTime(row.executedAt)||!isTime(row.deadlineAt)||
     Date.parse(row.deadlineAt)-Date.parse(row.executedAt)!==72*60*60*1000||
     !deadlineStates.has(row.deadlineState)||!Number.isSafeInteger(row.daysOverdue)||row.daysOverdue<0||
     (row.deadlineState!=='OVERDUE'&&row.daysOverdue!==0)||
     ![row.releasedAmount,row.spentAmount,row.balanceToReturn,row.reimbursementDue].every(v=>typeof v==='string'&&amount.test(v))||
     !Number.isSafeInteger(row.submissionCount)||row.submissionCount<0||
     !(row.lastReminderAt===null||isTime(row.lastReminderAt)))return null;
  seen.add(row.requestId);
  rows.push({requestId:row.requestId,voucher:row.voucher||'—',title:row.title,
   liquidationStatus:row.liquidationStatus,executedAt:row.executedAt,deadlineAt:row.deadlineAt,
   deadlineState:row.deadlineState,daysOverdue:row.daysOverdue,releasedAmount:row.releasedAmount,
   spentAmount:row.spentAmount,balanceToReturn:row.balanceToReturn,reimbursementDue:row.reimbursementDue,
   submissionCount:row.submissionCount,lastReminderAt:row.lastReminderAt,
   ...(row.requestorName===undefined?{}:{requestor:row.requestorName?.trim()||'Unresolved requestor'}),
   ...(row.onBehalfOf===undefined?{}:{onBehalfOf:row.onBehalfOf?.trim()||''})});
 }
 return {companyCode,generatedAt:raw.generatedAt,rows};
}

export async function loadFRTLiquidationFollowup({api,workspaceId,companyCode,role}={}){
 if(!FRT_FOLLOWUP_ROLES.includes(role))return {status:'NOT_REQUESTED',followup:null};
 if(!uuid.test(workspaceId||'')||!companyPattern.test(companyCode||''))
  throw fail('Invalid FRT liquidation follow-up scope.');
 let raw;
 try{raw=await api.rpc('frt_liquidation_followup_company',{p_workspace_id:workspaceId,p_company:companyCode});}
 catch{return {status:'UNAVAILABLE',followup:null};}
 const followup=projectFRTLiquidationFollowup(raw,companyCode);
 return followup?{status:'PASS',followup}:{status:'INVALID_CONTRACT',followup:null};
}

export async function sendFRTLiquidationReminders({auth,api,workspaceId,companyCode,role,requestIds,allowedRequestIds}={}){
 if(!auth?.isSignedIn||typeof api?.rpc!=='function')throw fail('A signed FRT session is required.',401);
 if(!FRT_FOLLOWUP_ROLES.includes(role))throw fail('Only Finance can send liquidation reminders.',403);
 if(!uuid.test(workspaceId||'')||!companyPattern.test(companyCode||''))throw fail('Invalid FRT reminder scope.');
 const ids=[...new Set(Array.isArray(requestIds)?requestIds:[])];
 const allowed=new Set(Array.isArray(allowedRequestIds)?allowedRequestIds:[]);
 if(ids.length<1||ids.length>100||ids.some(id=>!uuid.test(id)||!allowed.has(id)))
  throw fail('Select between 1 and 100 pending liquidations.');
 const reply=await api.rpc('frt_send_liquidation_reminders',
  {p_workspace_id:workspaceId,p_company:companyCode,p_request_ids:ids});
 if(!reply||reply.ok!==true||!Array.isArray(reply.sentRequestIds)||!Array.isArray(reply.skipped)||
    reply.sentRequestIds.some(id=>!ids.includes(id))||
    reply.skipped.some(s=>!ids.includes(s?.requestId)||!['NOT_PENDING_LIQUIDATION','REMINDED_WITHIN_12_HOURS'].includes(s?.reason)))
  throw fail('FRT reminder reply is invalid.',502,'FRT_REMINDER_CONTRACT_INVALID');
 return {sent:reply.sentRequestIds.length,
  recentlyReminded:reply.skipped.filter(s=>s.reason==='REMINDED_WITHIN_12_HOURS').length,
  notPending:reply.skipped.filter(s=>s.reason==='NOT_PENDING_LIQUIDATION').length};
}

export function frtReminderSummary({sent,recentlyReminded,notPending}){
 const parts=[sent+' reminder'+(sent===1?'':'s')+' sent'];
 if(recentlyReminded)parts.push(recentlyReminded+' skipped (reminded in the last 12 hours)');
 if(notPending)parts.push(notPending+' skipped (no longer pending)');
 return parts.join(' · ')+'.';
}
