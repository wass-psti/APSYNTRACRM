import {describeStoredEvaluation} from './historical-scoring.js';

const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'});
export function historyDay(value){
 const date=new Date(value);
 if(!value||!Number.isFinite(date.getTime()))return '';
 const fields=Object.fromEntries(dayFormat.formatToParts(date).map(part=>[part.type,part.value]));
 return fields.year+'-'+fields.month+'-'+fields.day;
}
const department=row=>row.department_snapshot?.name||'Historical department unavailable';
const evaluator=row=>row.evaluator_snapshot?.id||row.evaluator_id||'unknown';
const evaluatorName=row=>row.evaluator_snapshot?.name||'Historical evaluator unavailable';
export function historyOptions(rows){
 const types=new Map(),departments=new Map(),evaluators=new Map();
 for(const row of rows){
  const type=describeStoredEvaluation(row).framework;
  types.set(type,type);departments.set(department(row),department(row));
  evaluators.set(evaluator(row),evaluatorName(row));
 }
 const items=map=>[...map].map(([value,label])=>({value,label})).sort((a,b)=>a.label.localeCompare(b.label)||a.value.localeCompare(b.value));
 return {types:items(types),departments:items(departments),evaluators:items(evaluators)};
}
export function filterHistory(rows,{type='',department:dept='',evaluator:actor='',from='',to='',sort='newest'}={}){
 return rows.filter(row=>(!type||describeStoredEvaluation(row).framework===type)&&(!dept||department(row)===dept)&&(!actor||evaluator(row)===actor)&&
  (!from||historyDay(row.created_at)>=from)&&(!to||historyDay(row.created_at)<=to))
  .slice().sort((a,b)=>(sort==='oldest'?1:-1)*(Date.parse(a.created_at)-Date.parse(b.created_at))||String(a.id).localeCompare(String(b.id)));
}
