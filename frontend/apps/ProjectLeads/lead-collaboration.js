import {isWorkspaceId} from "../../workspace-identity.js";
import {checklistStatuses} from "./lead-progress.js";

export const collaborationSections=["activity","tasks","notifications"];
export const collaborationOps=["post","edit","reaction","pin","convert","task_create","task_update","notification_read"];
const revision=n=>Number.isInteger(n)&&n>0;
const optionalId=id=>id===null||isWorkspaceId(id);
export function validateCollaboration(result,id,section){
 if(result?.lead?.id!==id||!revision(result.lead.version)||result.section!==section||!Array.isArray(result.items)||!Array.isArray(result.people)||
  result.people.some(p=>!isWorkspaceId(p?.id)||typeof p.name!=="string")||new Set(result.items.map(r=>r?.id)).size!==result.items.length)throw Error("Invalid collaboration response.");
 for(const r of result.items){
  if(r?.leadId!==id)throw Error("Invalid collaboration scope.");
  if(section==="activity"){
   if(typeof r.body!=="string"||typeof r.createdAt!=="string"||typeof r.authorName!=="string"||!["UPDATE","REPLY","SYSTEM"].includes(r.kind))throw Error("Invalid activity record.");
   if(r.kind==="SYSTEM"){if(typeof r.id!=="string")throw Error("Invalid system event.");continue;}
   if(!isWorkspaceId(r.id)||!isWorkspaceId(r.authorId)||!revision(r.version)||!optionalId(r.parentPostId)||typeof r.pinned!=="boolean"||typeof r.converted!=="boolean"||
    !Array.isArray(r.mentions)||r.mentions.some(m=>!isWorkspaceId(m?.id)||typeof m.name!=="string")||!Array.isArray(r.reactions)||r.reactions.some(x=>!isWorkspaceId(x?.userId)||typeof x.emoji!=="string"))throw Error("Invalid discussion record.");
  }else if(section==="tasks"){
   if(!isWorkspaceId(r.id)||!revision(r.version)||typeof r.title!=="string"||!checklistStatuses.includes(r.status)||
    !["assignedToId","parentTaskId","dependsOnTaskId","sourcePostId"].every(key=>optionalId(r[key])))throw Error("Invalid task record.");
  }else if(!isWorkspaceId(r.id)||typeof r.type!=="string"||typeof r.createdAt!=="string"||!(r.readAt===null||typeof r.readAt==="string"))throw Error("Invalid notification record.");
 }
 return result;
}
export function validateCollaborationReceipt(result,id,operation,recordId){
 if(result?.lead?.id!==id||!revision(result.lead.version)||result.operation!==operation||!isWorkspaceId(result.recordId)||
  (recordId!==null&&operation!=="convert"&&result.recordId!==recordId))throw Error("Invalid collaboration receipt.");
 return result;
}
export function summarizeThread(rows,id){
 const posts=rows.filter(row=>row.kind!=="SYSTEM");
 if(!posts.some(row=>row.id===id))throw Error("Discussion unavailable.");
 const ids=new Set([id]);
 let changed=true;
 while(changed){
  changed=false;
  for(const row of posts)if(ids.has(row.parentPostId)&&!ids.has(row.id)){ids.add(row.id);changed=true;}
 }
 const entries=posts.filter(row=>ids.has(row.id)).map(row=>row.body.slice(0,400));
 return {label:"Assistive extractive summary — review original discussion",status:entries.slice(-3),blockers:entries.filter(body=>/\b(blocked|blocker|pending|waiting|awaiting|delay|problema|hulat|kulang|wala pa)\b/i.test(body)).slice(-5)};
}
export function threadDepth(rows,id){
 const map=new Map(rows.map(row=>[row.id,row])),seen=new Set([id]);let depth=0,parent=map.get(id)?.parentPostId;
 while(parent&&!seen.has(parent)&&depth<4){seen.add(parent);depth++;parent=map.get(parent)?.parentPostId;}
 return depth;
}
export function taskFields(form){
 return {title:form.title.trim(),description:form.description||null,status:form.status,
  assignedToId:form.assignedToId||null,startDate:form.startDate||null,dueDate:form.dueDate||null,parentTaskId:form.parentTaskId||null,dependsOnTaskId:form.dependsOnTaskId||null};
}
