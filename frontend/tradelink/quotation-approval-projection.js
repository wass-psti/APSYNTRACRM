// Signed quotation approval projection. No account IDs or emails are configured in this client.
const roles=Object.freeze({
 'quotation-local-high-v1':Object.freeze(['sales-head','rd-head','ifab-head','gm']),
 'quotation-local-heads-v1':Object.freeze(['sales-head','rd-head','ifab-head']),
 'quotation-local-gm-exempt-v1':Object.freeze([]),
 'quotation-foreign-gm-v1':Object.freeze(['gm'])
});
const labels=Object.freeze({'sales-head':'Sales Department Head','rd-head':'R&D Department Head','ifab-head':'iFab Department Head',gm:'General Manager'});
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const time=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export const isQuotationApprovalPolicy=policy=>typeof policy==='string'&&Object.hasOwn(roles,policy);
export const isQuotationApprovalStage=stage=>typeof stage==='string'&&Object.hasOwn(labels,stage);
export function quotationRequiredStages(policy){return isQuotationApprovalPolicy(policy)?[...roles[policy]]:null;}
export function quotationApprovalStageLabel(stage){return isQuotationApprovalStage(stage)?labels[stage]:'';}
export function quotationApprovalAssignment(plan,stage){return plan?.assignments?.find(item=>item.stage===stage)??null;}
export function validQuotationApprovalProjection(plan,policy,revision){
 if(!isQuotationApprovalPolicy(policy)||!plan||typeof plan!=='object'||Array.isArray(plan)||
  plan.policy!==policy||plan.revision!==revision||!Number.isSafeInteger(revision)||revision<1||
  typeof plan.complete!=='boolean'||!Array.isArray(plan.assignments))return false;
 const expected=roles[policy];
 if(plan.assignments.length!==expected.length)return false;
 if(policy==='quotation-foreign-gm-v1'){
  if(plan.phpTotalCentavos!==null)return false;
 }else{
  if(typeof plan.phpTotalCentavos!=='string'||!/^(0|[1-9][0-9]{0,30})$/.test(plan.phpTotalCentavos))return false;
  if((BigInt(plan.phpTotalCentavos)>=100000000n)!==(policy==='quotation-local-high-v1'))return false;
 }
 const actors=new Set();
 for(let i=0;i<expected.length;i++){
  const a=plan.assignments[i];
  if(!a||a.stage!==expected[i]||!uuid(a.actorId)||actors.has(a.actorId)||
   typeof a.assignedName!=='string'||!a.assignedName.trim()||
   typeof a.assignedEmail!=='string'||!a.assignedEmail.trim()||
   (a.recordedAt!==null&&!time(a.recordedAt)))return false;
  actors.add(a.actorId);
  if(a.latestValidation!==null){
   const v=a.latestValidation;
   if(!v||!uuid(v.requestId)||!time(v.recordedAt)||!time(a.recordedAt)||Date.parse(v.recordedAt)<Date.parse(a.recordedAt))return false;
  }
 }
 if(plan.complete!==plan.assignments.every(a=>a.recordedAt!==null))return false;
 if(plan.decision!==null){
  const d=plan.decision,assigned=quotationApprovalAssignment(plan,d?.stage);
  if(!d||plan.complete||!assigned||assigned.actorId!==d.actorId||
   !['reject','request-revision'].includes(d.action)||typeof d.reason!=='string'||
   d.reason.trim().length<3||d.reason.length>1500||!time(d.recordedAt))return false;
 }
 return true;
}
export function quotationDecisionAvailable(row,actorId=null){
 if(!row||row.workflowState!=='for-approval'||row.archived||row.deleted||
  !validQuotationApprovalProjection(row.quotationApproval,row.approvalPolicy,row.revision)||row.quotationApproval.complete||row.quotationApproval.decision)return false;
 const assignment=quotationApprovalAssignment(row.quotationApproval,row.assignedStage);
 return !!assignment&&(actorId===null||assignment.actorId===actorId);
}
export function withoutQuotationManualApprovers(draft){
 if(draft?.documentType!=='quotation')return draft;
 const {verifiedBy,verifiedByEmail,approvedBy,approvedByEmail,...content}=draft;
 return content;
}
export function validQuotationConfiguration(value,documentId=null){
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===3&&
  typeof value.enabled==='boolean'&&typeof value.creatorIsGm==='boolean'&&value.documentId===documentId&&
  (value.enabled||!value.creatorIsGm);
}
export function validTradeLinkQuotationProjection(policy,revision,plan,{allowMissing=false}={}){
 if(!isQuotationApprovalPolicy(policy))return plan==null;
 return plan==null?allowMissing:validQuotationApprovalProjection(plan,policy,revision);
}
