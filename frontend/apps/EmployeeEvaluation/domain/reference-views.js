import {describeStoredEvaluation,eligibleEvaluationTarget} from './historical-scoring.js';
import {CATALOG_VERSION} from './criteria.js';

// Read-only projections of the existing authorized snapshot.
export function visibleSupervisors(snapshot) {
  if(snapshot.scope==='management') return snapshot.employees.filter(row=>row.active&&row.role==='supervisor');
  return snapshot.scope==='team'&&snapshot.actor?.active ? [snapshot.actor] : [];
}
export function visibleTeam(snapshot, supervisorId) {
  if(!visibleSupervisors(snapshot).some(row=>row.id===supervisorId)) return [];
  return snapshot.employees.filter(row=>row.active&&row.supervisor_id===supervisorId&&row.id!==supervisorId);
}
export function latestCompleted(rows, framework=null) {
  return rows.filter(row=>['Submitted','Reviewed','Finalized'].includes(row.status))
    .map(row=>({row,score:describeStoredEvaluation(row)}))
    .filter(({score})=>score.score!==null&&(!framework||score.framework===framework))
    .sort((a,b)=>Date.parse(b.row.created_at)-Date.parse(a.row.created_at)||String(a.row.id).localeCompare(String(b.row.id)))[0]??null;
}

// Completion is scoped to the configured period and assessment framework.
export function currentPeriodCompleted(snapshot,employeeId,framework) {
  const period=snapshot.settings?.active_period;
  if(!period)return null;
  return latestCompleted(snapshot.evaluations.filter(row=>row.employee_id===employeeId&&row.period===period),framework);
}
export function matchesEvaluationStatus(snapshot,employeeId,framework,status='all') {
  if(status==='all')return true;
  const completed=Boolean(currentPeriodCompleted(snapshot,employeeId,framework));
  return status==='evaluated'?completed:status==='pending'?!completed:false;
}

// Creation retains the deployed one-record-per-period constraint. Read-side
// draft selection is framework-aware even when independent histories coexist.
export function evaluationPeriodActions(snapshot,employee,framework=null){
 const rows=snapshot.evaluations.filter(row=>row.employee_id===employee.id&&row.period===snapshot.settings?.active_period);
 const window=snapshot.settings?.evaluation_window;
 const eligible=eligibleEvaluationTarget(snapshot,employee);
 const resumable=eligible&&['Open','Grace Period'].includes(window)?rows.filter(row=>
  (!framework||row.framework_key===framework)&&row.evaluator_id===snapshot.actor.id&&row.criteria_version===CATALOG_VERSION&&
  ['staff-v3','leadership-v3'].includes(row.framework_key)&&row.scoring_model==='unweighted-v3'&&Array.isArray(row.criteria_snapshot)&&
  ['Draft','Returned'].includes(row.status)).sort((a,b)=>String(a.framework_key).localeCompare(String(b.framework_key))||a.id.localeCompare(b.id)):[];
 return {canCreate:eligible&&window==='Open'&&!rows.length,resumable};
}
