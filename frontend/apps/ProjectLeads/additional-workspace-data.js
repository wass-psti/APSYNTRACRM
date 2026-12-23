// The additional navigation pages reuse existing signed reads.
// No new tables, RPCs, roles or business state transitions.
export const additionalViews=Object.freeze(["knowledge","projects","dashboards","settings"]);
export const projectStages=Object.freeze(["handed_over","po_received"]);

export async function readProjectPage(repository,{stage="handed_over",query="",cursor=null}={}){
 if(!projectStages.includes(stage))throw Error("Invalid project view.");
 const page=await repository.registry({limit:10,stage,query,cursor});
 // A reopened project remains a project while its lead is at PO received.
 // Never infer a project identity merely from the lead's stage.
 const candidates=page.items.filter(lead=>lead.stage?.key===stage);
 const details=await Promise.all(candidates.map(lead=>repository.handover(lead.id)));
 if(details.some((detail,i)=>!detail||detail.lead?.id!==candidates[i].id))throw Error("Project details unavailable.");
 return {items:details.flatMap((detail,i)=>detail.project?[{lead:candidates[i],project:detail.project,manager:detail.handover?.managerName??null,completedAt:detail.handover?.completedAt??null}]:[]),nextCursor:page.nextCursor};
}

export function dashboardSummary(items){
 const stages=new Map();
 for(const row of items){
  const key=row.stage?.key??"unknown",label=row.stage?.label??"Unknown";
  const item=stages.get(key)??{key,label,count:0};item.count++;stages.set(key,item);
 }
 return {total:items.length,engineering:items.filter(row=>["engineering","costing"].includes(row.stage?.key)).length,quoted:items.filter(row=>row.stage?.key==="quoted").length,handedOver:items.filter(row=>row.stage?.key==="handed_over").length,unassigned:items.filter(row=>!row.assignees?.length).length,stages:[...stages.values()]};
}

export function configurationGroups(config){
 return [
  ["Lead stages",config.stages],
  ["Lead types",config.types],
  ["Lead sources",config.sources],
  ["Lost reasons",config.lostReasons],
  ["Currencies",config.currencies]
 ];
}
