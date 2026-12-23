/** CP-FRT-SEC13 — read-only contract projection from existing frt_request_action.
 * IMPORTANT: A 'candidate' is an informational role+state match only.
 * It is NEVER proof of effective authorization, and this module never invokes
 * frt_request_action or creates a mutation button.
 */
const financeApprover=new Set(['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER']);
const financeClose=new Set(['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER']);
const generalManager=new Set(['GENERAL_MANAGER']);
const terminal=new Set(['CLOSED','REJECTED']);
const isTime=x=>typeof x==='string'&&x.length>0;
const entries=Object.freeze([
 {code:'approve',label:'Finance approval',roles:financeApprover,
  eligible:r=>r.status==='PENDING_APPROVAL'},
 {code:'approve/revoke',label:'Revoke finance approval',roles:financeApprover,
  eligible:r=>r.financeApproved&&!terminal.has(r.status)&&r.liquidationStatus==='NOT_SUBMITTED'},
 {code:'reject',label:'Reject request',roles:financeApprover,
  eligible:r=>r.status==='PENDING_APPROVAL'},
 {code:'transfer',label:'General Manager verification',roles:generalManager,
  eligible:r=>r.gmApprovalRequired!==false&&r.financeApproved&&!r.transferConfirmed&&!terminal.has(r.status)},
 {code:'transfer/revoke',label:'Revoke GM verification',roles:generalManager,
  eligible:r=>r.transferConfirmed&&!terminal.has(r.status)},
 {code:'close',label:'Close request',roles:financeClose,
  eligible:r=>r.financeApproved&&!terminal.has(r.status)&&r.liquidationStatus==='APPROVED'&&r.liquidationSettled},
 {code:'archive',label:'Archive request',roles:generalManager,
  eligible:r=>r.archived===false},
 {code:'liquidation/approve',label:'Approve liquidation',roles:financeApprover,
  eligible:r=>r.financeApproved&&!terminal.has(r.status)&&r.liquidationStatus==='SUBMITTED'}
]);
const statusSet=new Set(['PENDING_APPROVAL','IN_PROGRESS','DONE','BLOCKED','CLOSED','REJECTED']);
const liquidationSet=new Set(['NOT_SUBMITTED','SUBMITTED','UNDER_REVIEW','APPROVED','RETURNED']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const date=/^\d{4}-\d{2}-\d{2}$/;
const short=(s,max)=>typeof s==='string'&&s.length<=max;
const amountPattern=/^\d{1,12}(?:\.\d{1,2})?$/;
const signedAmountPattern=/^-?\d{1,12}(?:\.\d{1,2})?$/;
const cents=value=>{const [whole,fraction='']=value.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));};
const signedCents=value=>{const negative=value.startsWith('-');return (negative?-1n:1n)*cents(negative?value.slice(1):value);};
const timeOrNull=x=>x===null||(typeof x==='string'&&x.length<80&&!Number.isNaN(Date.parse(x)));
const fail=reason=>({status:'BLOCKED',reason,detail:null,writesAttempted:0});

export function projectFRTRequestDetail(raw,{requestId,companyCode,workspaceId,role}={}){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||
    !uuid.test(requestId||'')||raw.id!==requestId||
    !uuid.test(workspaceId||'')||raw.workspace_id!==workspaceId||
    typeof companyCode!=='string'||raw.company_code!==companyCode||
    !short(raw.voucher_no,100)||!short(raw.title,250)||
    !date.test(raw.date_needed||'')||
    !statusSet.has(raw.status)||!liquidationSet.has(raw.liquidation_status)||
    !timeOrNull(raw.finance_approved_at)||!timeOrNull(raw.transfer_confirmed_at)||
    (raw.gm_approval_required!==undefined&&typeof raw.gm_approval_required!=='boolean')||
    !timeOrNull(raw.closed_at)||!timeOrNull(raw.archived_at)||typeof raw.liquidation_settled!=='boolean')
  return fail('FRT_REQUEST_DETAIL_CONTRACT_INVALID');
 // No raw request amount, banking, recipient, requestor, attachment, item,
 // audit, or liquidation payload is exposed. Finance roles receive only the
 // validated cumulative balance summary below.
 const financeRole=financeClose.has(role);
 let liquidationBalance=null;
 if(financeRole){
  const b=raw.liquidation_balance;
  if(!b||typeof b.requested_amount!=='string'||!amountPattern.test(b.requested_amount)||
   typeof b.cumulative_spent_amount!=='string'||!amountPattern.test(b.cumulative_spent_amount)||
   typeof b.remaining_amount!=='string'||!signedAmountPattern.test(b.remaining_amount)||
   !Number.isInteger(b.submission_count)||b.submission_count<0||typeof b.settled!=='boolean')
   return fail('FRT_LIQUIDATION_BALANCE_CONTRACT_INVALID');
  const requested=cents(b.requested_amount),cumulative=cents(b.cumulative_spent_amount),remaining=signedCents(b.remaining_amount);
  if(requested-cumulative!==remaining||b.settled!==(cumulative>=requested)||b.settled!==raw.liquidation_settled)
   return fail('FRT_LIQUIDATION_BALANCE_CONTRACT_INVALID');
  liquidationBalance={requestedAmount:b.requested_amount,cumulativeSpentAmount:b.cumulative_spent_amount,
   remainingAmount:b.remaining_amount,submissionCount:b.submission_count,settled:b.settled};
 }else if(raw.liquidation_balance!==null&&raw.liquidation_balance!==undefined){
  return fail('FRT_LIQUIDATION_BALANCE_VISIBILITY_INVALID');
 }
 const financeApprovedAt=raw.finance_approved_at;
 const transferConfirmedAt=raw.transfer_confirmed_at;
 const financeAt=financeApprovedAt===null?null:Date.parse(financeApprovedAt);
 const transferAt=transferConfirmedAt===null?null:Date.parse(transferConfirmedAt);
 if(transferAt!==null&&(financeAt===null||transferAt<financeAt))
  return fail('FRT_APPROVAL_TIMESTAMP_ORDER_INVALID');
 const state={
  status:raw.status,
  liquidationStatus:raw.liquidation_status,
  liquidationSettled:raw.liquidation_settled,
  gmApprovalRequired:raw.gm_approval_required!==false,
  financeApproved:isTime(raw.finance_approved_at),
  transferConfirmed:isTime(raw.transfer_confirmed_at),
  archived:isTime(raw.archived_at)
 };
 const serverWorkflow=raw.workflow;
 if(!Array.isArray(serverWorkflow)||serverWorkflow.length!==entries.length)
  return fail('FRT_SERVER_WORKFLOW_CONTRACT_INVALID');
 const workflow=[];
 for(let i=0;i<entries.length;i++){
  const entry=entries[i],item=serverWorkflow[i];
  if(!item||item.code!==entry.code||typeof item.eligible!=='boolean'||
     item.authority!=='SERVER_ROLE_AND_LIFECYCLE_PREVIEW_ONLY')
   return fail('FRT_SERVER_WORKFLOW_CONTRACT_INVALID');
  // Fail closed if the server unexpectedly claims more eligibility than
  // this independently restricted informational role/lifecycle envelope.
  if(item.eligible&&!(entry.roles.has(role)&&entry.eligible(state)))
   return fail('FRT_SERVER_WORKFLOW_DIVERGENCE');
  workflow.push({code:entry.code,label:entry.label,
   candidate:item.eligible,authority:'NOT_VERIFIED_FOR_EXECUTION'});
 }
 return {status:'PASS',reason:null,writesAttempted:0,
  detail:{voucher:raw.voucher_no,title:raw.title,dateNeeded:raw.date_needed,
   status:state.status,liquidationStatus:state.liquidationStatus,
   liquidationSettled:state.liquidationSettled,liquidationBalance,
   ...(raw.gm_approval_required===undefined?{}:{gmApprovalRequired:state.gmApprovalRequired}),
   financeApproved:state.financeApproved,financeApprovedAt,
   transferConfirmed:state.transferConfirmed,transferConfirmedAt,
   closed:isTime(raw.closed_at),workflow}};
}

// Opt-in metadata for the selected, already-authorized detail only. The
// voucher projection joins preparedBy to the persisted requestor_id.
export function projectFRTDetailMetadata(raw,{requestId,workspaceId,companyCode}={}){
 const voucher=raw?.voucher;
 if(!voucher||voucher.requestId!==requestId||voucher.workspaceId!==workspaceId||
    voucher.company?.code!==companyCode||voucher.voucherNumber!==raw.voucher_no||
    voucher.title!==raw.title||voucher.dateNeeded!==raw.date_needed)return null;
 const text=(value,max)=>typeof value==='string'&&value.length<=max?value.trim():'';
 const categories=Array.isArray(voucher.items)&&voucher.items.length<=100?
  [...new Set(voucher.items.map(item=>text(item?.category,180)).filter(Boolean))]:[];
 return {requestor:text(voucher.preparedBy,180)||'Unresolved requestor',fundSource:text(voucher.fundSource,180),categories,
  ...(raw.on_behalf_of===undefined?{}:{onBehalfOf:text(raw.on_behalf_of,120)})};
}

export async function loadFRTRequestDetailReadOnly({
 auth,api,requestId,companyCode,allowedRequestIds,workspaceId,expectedRole,includePresentationMetadata=false
}={}){
 if(!auth||!api||!uuid.test(requestId||'')||!uuid.test(workspaceId||'')||
    !Array.isArray(allowedRequestIds)||!allowedRequestIds.includes(requestId)||
    typeof companyCode!=='string'||!/^[A-Za-z0-9_-]{1,32}$/.test(companyCode))
  return fail('FRT_REQUEST_NOT_IN_SIGNED_LIST');
 try{
  const user=await auth.getVerifiedUser();
  const ctx=await api.context();
  if(!uuid.test(user?.id||'')||auth.userId!==user.id||
     ctx?.user_id!==user.id||ctx?.workspace_id!==workspaceId||
     ctx?.profile?.status!=='active')
   return fail('SIGNED_CONTEXT_INVALID');

  // Revalidate the FRT domain membership before every individual detail.
  const boot=await api.rpc('frt_bootstrap',{p_workspace_id:workspaceId});
  const m=boot?.membership;
  if(m?.user_id!==user.id||m?.workspace_id!==workspaceId||
     m?.status!=='active'||m?.enabled!==true||
     !['GENERAL_MANAGER','FINANCE_MANAGER','FINANCE_APPROVER','REQUESTOR'].includes(expectedRole)||
     m?.role!==expectedRole||
     !Array.isArray(boot?.companies)||
     !boot.companies.some(c=>c?.code===companyCode))
   return fail('FRT_DETAIL_MEMBERSHIP_DENIED');

  // Only a restricted backend projection, never legacy broad detail or frt_request_action.
  const raw=await api.rpc('frt_restricted_request_detail',{
   p_workspace_id:workspaceId,p_request_id:requestId
  });
  const projected=projectFRTRequestDetail(raw,{
   requestId,companyCode,workspaceId,role:m.role
  });
  if(projected.status!=='PASS')return projected;
  const again=await auth.getVerifiedUser();
  const after=await api.context();
  if(again?.id!==user.id||auth.userId!==user.id||
     after?.user_id!==user.id||after?.workspace_id!==workspaceId||
     after?.profile?.status!=='active')
   return fail('SIGNED_CONTEXT_CHANGED');
  if(includePresentationMetadata)projected.presentation=projectFRTDetailMetadata(raw,{requestId,workspaceId,companyCode});
  return projected;
 }catch(err){
  return fail(err?.status===401?'SIGNED_SESSION_EXPIRED':
   err?.status===403?'FRT_DETAIL_ACCESS_DENIED':
   err?.code==='PGRST202'?'FRT_DETAIL_RPC_UNAVAILABLE':
   'FRT_DETAIL_READ_INCOMPLETE');
 }
}
