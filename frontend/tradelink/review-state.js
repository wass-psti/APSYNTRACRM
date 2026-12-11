// Review state is a projection of the signed saved revision, never of form edits.
import {isQuotationApprovalPolicy,isQuotationApprovalStage,quotationApprovalAssignment,validQuotationApprovalProjection} from './quotation-approval-projection.js';
import {requiredTradeLinkReviewStages} from './approval-policy.js?v=cp-tl-account-approval-01-20261202-01';

const email=value=>String(value??'').trim().toLowerCase();
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const sameTime=(a,b)=>validTime(a)&&validTime(b)&&a===b;
export function validLatestValidation(value,originalAt){
 return value==null||Boolean(validTime(originalAt)&&value&&
  typeof value.requestId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.requestId)&&
  validTime(value.recordedAt)&&Date.parse(value.recordedAt)>=Date.parse(originalAt));
}
const fields={
 quotation:['verifiedByEmail','approvedByEmail'],
 po:['verifiedBy','approvedBy'],esi:['verifiedBy','approvedBy'],
 packing:['verifiedBy','approvedBy'],delivery:['checkedBy','deliveredBy'],
 payment:['receivedBy','verifiedBy']
};

export function savedReviewAssignee(record,stage){
 const key=fields[record?.document_type]?.[stage==='primary'?0:stage==='secondary'?1:-1];
 return key?email(record.content?.[key]):'';
}

export function reviewStageAvailable(row,stage){
 if(!row||!(['primary','secondary'].includes(stage)||isQuotationApprovalStage(stage))||!row.approvalPolicy||
    !Number.isSafeInteger(row.revision)||row.revision<1||
    !['for-approval','approved'].includes(row.workflowState)||row.archived||row.deleted||
    row.assignedStage!==stage) return false;
 try{
  if(isQuotationApprovalPolicy(row.approvalPolicy)&&!validQuotationApprovalProjection(row.quotationApproval,row.approvalPolicy,row.revision))return false;
  const original=reviewStageOriginalAt(row,stage);
  if(!requiredTradeLinkReviewStages(row.approvalPolicy).includes(stage))return false;
  if(row.repeatValidation===true)return row.workflowState==='for-approval'?
   original===null||validTime(original):validTime(original);
  return row.workflowState==='for-approval'&&original===null;
 }catch{return false;}
}

export function reviewStageOriginalAt(row,stage){
 if(isQuotationApprovalStage(stage))return quotationApprovalAssignment(row?.quotationApproval,stage)?.recordedAt;
 return stage==='primary'?row?.primaryAt:row?.secondaryAt;
}
export function reviewStageLatestAt(row,stage){
 if(isQuotationApprovalStage(stage))return quotationApprovalAssignment(row?.quotationApproval,stage)?.latestValidation?.recordedAt??reviewStageOriginalAt(row,stage);
 return stage==='primary'?row?.latestPrimary?.recordedAt??row?.primaryAt:row?.latestSecondary?.recordedAt??row?.secondaryAt;
}

// The current live record controls workflow state. A revision snapshot is immutable
// and can retain its initial workflow state after a later review/status update.
export function savedReviewMetadata(record,bundle){
 const meta=bundle?.revisions?.find(row=>row.current===true&&row.revision===record?.revision);
 const snapshot=bundle?.selected;
 if(!record||bundle?.historyAvailable!==true||bundle.documentId!==record.id||
    bundle.boardItemId!==record.board_item_id||bundle.currentRevision!==record.revision||
    !snapshot||snapshot.id!==record.id||snapshot.board_id!==record.board_id||
    snapshot.workspace_id!==record.workspace_id||snapshot.board_item_id!==record.board_item_id||
    snapshot.document_number!==record.document_number||snapshot.document_type!==record.document_type||
    snapshot.revision!==record.revision||!meta||!meta.approvalPolicy||
    (meta.primaryAt!==null&&!validTime(meta.primaryAt))||
    (meta.secondaryAt!==null&&!validTime(meta.secondaryAt))||
    !validLatestValidation(meta.latestPrimary,meta.primaryAt)||
    !validLatestValidation(meta.latestSecondary,meta.secondaryAt)||
    (meta.repeatValidation!==undefined&&typeof meta.repeatValidation!=='boolean')||
    (record.workflow_state==='for-approval'&&meta.approved===true))return null;
 try{requiredTradeLinkReviewStages(meta.approvalPolicy);}catch{return null;}
 if(isQuotationApprovalPolicy(meta.approvalPolicy)&&!validQuotationApprovalProjection(meta.quotationApproval,meta.approvalPolicy,record.revision))return null;
 return {documentId:record.id,revision:record.revision,state:record.workflow_state,
  ...(isQuotationApprovalPolicy(meta.approvalPolicy)?{quotationApproval:meta.quotationApproval}:{}),
  approvalPolicy:meta.approvalPolicy,
  ...(meta.repeatValidation===true?{repeatValidation:true}:{}),
  primary:meta.primaryAt===null?null:{recordedAt:meta.primaryAt,...(meta.latestPrimary?{latestValidation:meta.latestPrimary}:{})},
  secondary:meta.secondaryAt===null?null:{recordedAt:meta.secondaryAt,...(meta.latestSecondary?{latestValidation:meta.latestSecondary}:{})}};
}

export function savedReviewRow(record,metadata,actorEmail,actorId=''){
 if(!record)return null;
 const actor=email(actorEmail),primaryEmail=savedReviewAssignee(record,'primary'),
  secondaryEmail=savedReviewAssignee(record,'secondary');
 const bound=metadata?.documentId===record.id&&metadata?.revision===record.revision&&
  metadata?.state===record.workflow_state;
 const planned=bound&&isQuotationApprovalPolicy(metadata.approvalPolicy)&&validQuotationApprovalProjection(metadata.quotationApproval,metadata.approvalPolicy,record.revision)?metadata.quotationApproval:null;
 const assigned=planned?.assignments.find(a=>actorId&&a.actorId===actorId);
 return {documentId:record.id,boardItemId:record.board_item_id,documentNumber:record.document_number,
  revision:record.revision,workflowState:record.workflow_state,archived:record.archived_at!==null,
  deleted:record.deleted_at!=null,approvalPolicy:bound?metadata.approvalPolicy:null,
  primaryEmail,secondaryEmail,...(planned?{quotationApproval:planned}:{}),
  assignedStage:planned?assigned?.stage??null:actor&&actor===primaryEmail?'primary':
   actor&&actor===secondaryEmail?'secondary':null,
  ...(bound&&metadata.repeatValidation===true?{repeatValidation:true,
   latestPrimary:metadata.primary?.latestValidation??null,latestSecondary:metadata.secondary?.latestValidation??null}:{}),
  primaryAt:bound?metadata.primary?.recordedAt??null:undefined,
  secondaryAt:bound?metadata.secondary?.recordedAt??null:undefined};
}

// Read-only reconciliation. No retry or substitution of a mutation on a newer revision.
export async function readCurrentReview(workspace,documentId){
 const record=await workspace.read(documentId);
 if(!record||record.id!==documentId)return {record:null,reviewStages:null};
 const bundle=await workspace.revisionBundle(documentId);
 return {record,reviewStages:savedReviewMetadata(record,bundle)};
}

export function verifiedReviewOutcome({before,after,stages,stage,actorId,receipt,requestId=null}){
 const {record,reviewStages}=after??{};
 if(isQuotationApprovalStage(stage)){
  const p=reviewStages?.quotationApproval,q=stages?.quotationApproval;
  if(!record||record.id!==before?.documentId||record.board_item_id!==before.boardItemId||record.revision!==before.revision||
   stages?.documentId!==record.id||stages.revision!==record.revision||stages.state!==record.workflow_state||
   !validQuotationApprovalProjection(p,before.approvalPolicy,record.revision)||!validQuotationApprovalProjection(q,before.approvalPolicy,record.revision))return false;
  const a=quotationApprovalAssignment(p,stage),b=quotationApprovalAssignment(q,stage);
  if(!a||!b||a.actorId!==actorId||b.actorId!==actorId||!sameTime(a.recordedAt,b.recordedAt))return false;
  if(receipt&&(receipt.documentId!==record.id||receipt.boardItemId!==record.board_item_id||receipt.revision!==record.revision||receipt.stage!==stage||receipt.approvalPolicy!==before.approvalPolicy||!sameTime(receipt.recordedAt,b.recordedAt)||(receipt.state==='approved'&&record.workflow_state==='for-approval')))return false;
  if(requestId!==null&&(a.latestValidation?.requestId!==requestId||b.latestValidation?.requestId!==requestId||!sameTime(a.latestValidation.recordedAt,b.latestValidation.recordedAt)||receipt&&(receipt.latestValidation?.requestId!==requestId||!sameTime(receipt.latestValidation?.recordedAt,a.latestValidation.recordedAt))))return false;
  return true;
 }
 const event=stages?.[stage],expectedTime=reviewStages?.[stage]?.recordedAt;
 if(!record||!reviewStages||record.id!==before?.documentId||
    record.board_item_id!==before.boardItemId||record.revision!==before.revision||
    reviewStages.approvalPolicy!==before.approvalPolicy||
    stages?.documentId!==record.id||stages.revision!==record.revision||
    stages.state!==record.workflow_state||stages.approvalPolicy!==reviewStages.approvalPolicy||
    !event||event.actorId!==actorId||email(event.assignedEmail)!==savedReviewAssignee(record,stage)||
    !sameTime(event.recordedAt,expectedTime))return false;
 if(receipt&&(receipt.documentId!==record.id||receipt.boardItemId!==record.board_item_id||
    receipt.revision!==record.revision||receipt.stage!==stage||
    receipt.approvalPolicy!==stages.approvalPolicy||!sameTime(receipt.recordedAt,event.recordedAt)||
    (receipt.state==='approved'&&record.workflow_state==='for-approval')))return false;
 if(requestId!==null){
  const projected=reviewStages[stage]?.latestValidation,signed=event.latestValidation;
  if(reviewStages.repeatValidation!==true||projected?.requestId!==requestId||
   signed?.requestId!==requestId||!sameTime(projected.recordedAt,signed.recordedAt)||
   (receipt&&(receipt.latestValidation?.requestId!==requestId||
    !sameTime(receipt.latestValidation?.recordedAt,projected.recordedAt))))return false;
 }
 return true;
}
