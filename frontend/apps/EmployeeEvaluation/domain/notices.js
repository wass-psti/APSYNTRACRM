// Current-session messages are separate from persisted administrative audit activity.
export function readEvaluationActivity(rows,workspaceId){
 if(!Array.isArray(rows))return [];
 const ids=new Set(),result=[];
 for(const row of rows){
  if(!row||row.workspace_id!==workspaceId||typeof row.id!=='string'||!row.id||ids.has(row.id)||!Number.isFinite(Date.parse(row.created_at)))continue;
  if(typeof row.action!=='string'||typeof row.entity_type!=='string'||typeof row.summary!=='string')continue;
  ids.add(row.id);
  result.push({id:row.id,action:row.action,entity:row.entity_type,reference:String(row.entity_id??''),summary:row.summary,createdAt:row.created_at});
 }
 return result.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id)).slice(0,50);
}
export function addEvaluationNotice(history,{message,confirmed,reference='',actor='',at=new Date().toISOString()}){
 if(typeof message!=='string'||!message.trim()||!Number.isFinite(Date.parse(at)))return history;
 return [{message,confirmed:confirmed===true,reference:String(reference||''),actor:String(actor||''),at},...history].slice(0,20);
}
export function shouldRefreshEvaluation({visible,idleMs,view,editing,detailsOpen,saving,exporting,loading,focusedField}){
 return visible&&idleMs>=30000&&view==='directory'&&!editing&&!detailsOpen&&!saving&&!exporting&&!loading&&!focusedField;
}
