import {isWorkspaceId} from "../../workspace-identity.js";

const version=value=>Number.isSafeInteger(value)&&value>0;
const dateOrNull=value=>value===null||(typeof value==="string"&&Number.isFinite(Date.parse(value)));
export function validateHandover(result,leadId,expected=null){
 const {lead,editable,locked,handover,checklist,managers,quotes,orders,project,blockers,currencies,attachments,canReopen}=result??{};
 if(lead?.id!==leadId||!version(lead.version)||(expected!==null&&lead.version!==expected)||
  typeof lead.stage?.key!=="string"||!Array.isArray(lead.assignees)||
  typeof editable!=="boolean"||typeof locked!=="boolean"||
  (editable&&(!result.actor?.commercial||locked||lead.stage.key!=="po_received"))||
  !Array.isArray(checklist)||checklist.some(item=>!isWorkspaceId(item.id)||typeof item.key!=="string"||typeof item.label!=="string"||
   typeof item.required!=="boolean"||typeof item.complete!=="boolean"||!(item.autoCheckRule===null||typeof item.autoCheckRule==="string")||!dateOrNull(item.completedAt))||
  !Array.isArray(managers)||managers.some(item=>!isWorkspaceId(item.id)||typeof item.name!=="string")||
  !Array.isArray(quotes)||quotes.some(item=>!isWorkspaceId(item.id)||typeof item.reference!=="string"||typeof item.currencyCode!=="string"||typeof item.grandTotal!=="string")||
  !Array.isArray(orders)||orders.some(item=>!isWorkspaceId(item.id)||typeof item.poNo!=="string"||!version(item.version)||typeof item.amount!=="string"||typeof item.currencyCode!=="string"||!dateOrNull(item.poDate)||!(item.quoteId===null||isWorkspaceId(item.quoteId))||!(item.attachmentId===null||isWorkspaceId(item.attachmentId))||!(item.varianceVsQuote===null||typeof item.varianceVsQuote==="string")||typeof item.reconciled!=="boolean"||typeof item.documentAssociated!=="boolean"||!dateOrNull(item.verifiedAt))||
  !(handover===null||(isWorkspaceId(handover?.id)&&version(handover.version)&&(handover.managerId===null||isWorkspaceId(handover.managerId))&&dateOrNull(handover.completedAt)))||
  !(project===null||(isWorkspaceId(project?.id)&&typeof project.code==="string"))||
  typeof canReopen!=="boolean"||(canReopen&&(!locked||!project||result.actor?.role!=="admin"))||
  !Array.isArray(currencies)||currencies.some(row=>typeof row.code!=="string"||typeof row.name!=="string")||
  !Array.isArray(attachments)||attachments.some(row=>!isWorkspaceId(row.id)||typeof row.filename!=="string"||!version(row.fileVersion))||
  !Array.isArray(blockers)||blockers.some(item=>typeof item!=="string"))throw Error("Invalid handover response.");
 return result;
}
export const handoverOperations=Object.freeze(["manager","checklist","order","reopen"]);
