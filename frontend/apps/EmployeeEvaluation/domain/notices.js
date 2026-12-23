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

// Compare only the authorized snapshot, not optional cached personnel directories.
// Stable object key ordering avoids false changes from JSON serialization order.
function stable(value){
 if(Array.isArray(value))return value.map(stable);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]));
 return value;
}
const equal=(left,right)=>JSON.stringify(stable(left))===JSON.stringify(stable(right));
function changedRows(before,after){
 const old=new Map((before||[]).map(row=>[row.id,row])),next=new Map((after||[]).map(row=>[row.id,row]));
 let count=0;
 for(const id of new Set([...old.keys(),...next.keys()]))if(!equal(old.get(id),next.get(id)))count++;
 return count;
}
export function evaluationSnapshotChanges(before,after){
 if(!before||!after||before.scope!==after.scope||before.actor?.id!==after.actor?.id)return {scopeChanged:true,changed:true,message:''};
 const employees=changedRows(before.employees,after.employees),evaluations=changedRows(before.evaluations,after.evaluations),
 activity=changedRows(before.activity,after.activity),period=!equal(before.settings,after.settings),actor=!equal(before.actor,after.actor);
 const parts=[];
 if(employees)parts.push(employees+' employee record'+(employees===1?'':'s')+' changed in this view (including organizational context)');
 if(evaluations)parts.push(evaluations+' evaluation record'+(evaluations===1?'':'s')+' changed in this view');
 if(period)parts.push('evaluation period settings changed');
 if(activity)parts.push('administrative activity changed');
 if(actor&&!employees)parts.push('your evaluation profile changed');
 return {scopeChanged:false,changed:parts.length>0,message:parts.length?'Refreshed from server: '+parts.join('; ')+'.':''};
}
