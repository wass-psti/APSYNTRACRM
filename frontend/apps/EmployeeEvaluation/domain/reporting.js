import {employeeHistory,departmentLabel} from './directory.js';
import {organizationLabel} from './organization.js';
import {describeStoredEvaluation,historicalAverage} from './historical-scoring.js';
import {currentPeriodCompleted,visibleTeam} from './reference-views.js';
import {classifyScore} from './scoring.js';
import {filterHistory} from './history.js';

export function reportDate(value){
 const date=new Date(value);
 return value&&Number.isFinite(date.getTime())?date.toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}):'Not recorded';
}
function identity(row){
 return {id:row.id,name:row.name,code:row.employee_code||'Not recorded',department:departmentLabel(row.department),
 position:row.job_title||'Not recorded',organization:organizationLabel(row)||'Current organizational context unavailable'};
}
function records(snapshot,id,framework,filters={}){
 return filterHistory(employeeHistory(snapshot,id),filters).filter(row=>{
  const score=describeStoredEvaluation(row);
  return ['Submitted','Reviewed','Finalized'].includes(row.status)&&score.score!==null&&typeof score.criteriaVersion==='string'&&(!framework||score.framework===framework);
 });
}
export function hasIndividualReport(snapshot,id,framework=null,filters={}){
 return snapshot.employees.some(row=>row.id===id)&&records(snapshot,id,framework,filters).length>0;
}
export function individualReport(snapshot,id,framework=null,filters={}){
 const employee=snapshot.employees.find(row=>row.id===id);
 if(!employee)throw Error('Employee is outside the loaded directory.');
 const rows=records(snapshot,id,framework,filters);
 if(!rows.length)throw Error('No completed stored evaluations to export.');
 const groups=new Map();
 for(const row of rows){
  const score=describeStoredEvaluation(row),key=JSON.stringify([score.framework,score.criteriaVersion]);
  if(!groups.has(key))groups.set(key,{framework:score.framework,version:score.criteriaVersion,records:[]});
  groups.get(key).records.push(row);
 }
 return {kind:'individual',title:framework==='leadership-v3'?'Leadership evaluation report':framework==='quick-v3'?'Quick evaluation report':'Employee evaluation report',employee:identity(employee),excluded:employeeHistory(snapshot,id).length-rows.length,filtered:Boolean(filters.type||filters.department||filters.evaluator||filters.from||filters.to),
 groups:[...groups.values()].map(group=>({...group,average:historicalAverage(group.records,group.framework,group.version),records:group.records.map(row=>{
  const score=describeStoredEvaluation(row);
  return {id:row.id,period:row.period,status:row.status,date:reportDate(row.created_at),submitted:reportDate(row.submitted_at),reviewed:reportDate(row.reviewed_at),finalized:reportDate(row.finalized_at),score:score.score,classification:score.framework==='legacy-weighted-v2'?'Legacy weighted':classifyScore(score.score),
   employee:row.employee_snapshot?.name||'Historical employee name unavailable',employeeCode:row.employee_snapshot?.employeeCode||'Historical identifier unavailable',position:row.employee_snapshot?.jobTitle||'Historical position unavailable',supervisor:row.supervisor_snapshot?.name||'Historical supervisor unavailable',department:row.department_snapshot?.name||'Historical department unavailable',
   evaluator:row.evaluator_snapshot?.name||row.evaluator_id||'Historical evaluator unavailable',
   criteria:Array.isArray(row.criteria_snapshot)?row.criteria_snapshot.map(c=>({title:c.title||c.id,rating:row.ratings?.[c.id]??'Not recorded'})):[],
   remarks:['comments','strengths','improvements','recommendation','review_comment'].filter(key=>typeof row[key]==='string'&&row[key].trim()).map(key=>[key,row[key]])};
 })}))};
}
export function rosterReport(snapshot,ids,framework='staff-v3',{title='Evaluation roster report',supervisorId=null}={}){
 if(!['management','team'].includes(snapshot.scope)||!['staff-v3','leadership-v3','quick-v3'].includes(framework))throw Error('Roster report unavailable in this view.');
 const allowed=supervisorId?visibleTeam(snapshot,supervisorId):snapshot.employees.filter(row=>snapshot.scope==='management'||(row.id!==snapshot.actor.id&&row.supervisor_id===snapshot.actor.id));
 const map=new Map(allowed.map(row=>[row.id,row]));
 if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!map.has(id)))throw Error('Select a valid roster from the current view.');
 const rows=ids.map(id=>{
  const employee=map.get(id),result=currentPeriodCompleted(snapshot,id,framework);
  return {...identity(employee),active:employee.active,score:result?.score.score??null,version:result?.score.criteriaVersion??null,date:result?reportDate(result.row.created_at):'Not evaluated',status:result?.row.status||'Pending'};
 });
 const active=rows.filter(row=>row.active),evaluated=active.filter(row=>row.score!==null),versions=new Set(evaluated.map(row=>row.version));
 const supervisor=supervisorId?snapshot.employees.find(row=>row.id===supervisorId):snapshot.scope==='team'?snapshot.actor:null;
 return {kind:'roster',title,framework,period:snapshot.settings?.active_period||'Not configured',supervisor:supervisor?identity(supervisor):null,rows,
 active:active.length,evaluated:evaluated.length,pending:active.length-evaluated.length,average:versions.size===1?Math.round(evaluated.reduce((sum,row)=>sum+row.score,0)/evaluated.length*100)/100:null,mixedVersions:versions.size>1};
}
