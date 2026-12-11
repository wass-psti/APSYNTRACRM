import {isWorkspaceId} from "../../workspace-identity.js";

const version=value=>Number.isSafeInteger(value)&&value>0;
const dateOrNull=value=>value===null||(typeof value==="string"&&Number.isFinite(Date.parse(value)));
export function validateHandover(result,leadId,expected=null){
 const {lead,editable,locked,handover,checklist,managers,quotes,orders,project,blockers}=result??{};
 if(lead?.id!==leadId||!version(lead.version)||(expected!==null&&lead.version!==expected)||
  typeof lead.stage?.key!=="string"||!Array.isArray(lead.assignees)||
  typeof editable!=="boolean"||typeof locked!=="boolean"||
  (editable&&(!result.actor?.commercial||locked||lead.stage.key!=="po_received"))||
  !Array.isArray(checklist)||checklist.some(item=>!isWorkspaceId(item.id)||typeof item.key!=="string"||typeof item.label!=="string"||
   typeof item.required!=="boolean"||typeof item.complete!=="boolean"||!(item.autoCheckRule===null||typeof item.autoCheckRule==="string")||!dateOrNull(item.completedAt))||
  !Array.isArray(managers)||managers.some(item=>!isWorkspaceId(item.id)||typeof item.name!=="string")||
  !Array.isArray(quotes)||quotes.some(item=>!isWorkspaceId(item.id)||typeof item.reference!=="string")||
  !Array.isArray(orders)||orders.some(item=>!isWorkspaceId(item.id)||typeof item.poNo!=="string"||typeof item.reconciled!=="boolean"||typeof item.documentAssociated!=="boolean"||!dateOrNull(item.verifiedAt))||
  !(handover===null||(isWorkspaceId(handover?.id)&&version(handover.version)&&(handover.managerId===null||isWorkspaceId(handover.managerId))&&dateOrNull(handover.completedAt)))||
  !(project===null||(isWorkspaceId(project?.id)&&typeof project.code==="string"))||
  !Array.isArray(blockers)||blockers.some(item=>typeof item!=="string"))throw Error("Invalid handover response.");
 return result;
}
export const handoverOperations=Object.freeze(["manager","checklist"]);
