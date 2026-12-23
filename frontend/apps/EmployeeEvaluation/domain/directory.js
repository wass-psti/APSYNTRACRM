import {organizationLabel} from './organization.js';
// Legacy snapshot projections are not V3.0 scores.
export const DEPARTMENTS = Object.freeze([
  ['engineering','Engineering'], ['finance','Finance'], ['admin','Admin/HR'],
  ['logistics','Logistics'], ['sales','Sales & Marketing']
].map(([id,label])=>Object.freeze({id,label})));
export function departmentKey(value) {
  const name=typeof value==='string'?value.trim():'';
  if(!name)return null;
  const lower=name.toLowerCase();
  return DEPARTMENTS.find(department=>department.id===lower||department.label.toLowerCase()===lower)?.id??name;
}
export function departmentLabel(value) {
  const id=departmentKey(value);
  return DEPARTMENTS.find(department=>department.id===id)?.label||id||'Unassigned';
}
export function departmentFilterValue(id) {
  return id===null?'unassigned':'department:'+id;
}
export function departmentFilterId(value) {
  return value==='unassigned'?null:value.startsWith('department:')?value.slice('department:'.length):'';
}
export function activeEmployees(snapshot) {
  return snapshot.employees.filter(employee=>employee.active===true &&
    (snapshot.scope!=='team'||employee.id!==snapshot.actor.id));
}
export function filterEmployees(snapshot, search='', department='', status='active') {
  const query=search.trim().toLowerCase();
  const rows=snapshot.scope==='management'&&status!=='active'?snapshot.employees.filter(row=>status==='all'||!row.active):activeEmployees(snapshot);
  return rows.filter(employee=>
    (department===''||departmentKey(employee.department)===department)&&
    [employee.name,employee.employee_code,employee.job_title,departmentLabel(employee.department),organizationLabel(employee)]
      .some(value=>String(value??'').toLowerCase().includes(query))
  ).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
export function employeeHistory(snapshot, id) {
  return snapshot.evaluations.filter(row=>row.employee_id===id)
    .slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||a.id.localeCompare(b.id));
}
export function directoryMetrics(snapshot) {
  const employees=activeEmployees(snapshot);
  const ids=new Set(employees.map(row=>row.id));
  const evaluated=new Set(snapshot.evaluations.filter(row=>ids.has(row.employee_id)&&
    ['Submitted','Reviewed','Finalized'].includes(row.status)).map(row=>row.employee_id));
  const counts=new Map(DEPARTMENTS.map(department=>[department.id,0]));
  for(const employee of employees){
    const id=departmentKey(employee.department);
    counts.set(id,(counts.get(id)??0)+1);
  }
  const departments=[...DEPARTMENTS];
  const extra=[...counts.keys()].filter(id=>!DEPARTMENTS.some(department=>department.id===id))
    .sort((a,b)=>departmentLabel(a).localeCompare(departmentLabel(b)));
  for(const id of extra)departments.push({id,label:departmentLabel(id)});
  return {
    employees:employees.length,legacyEvaluated:evaluated.size,
    engineering:counts.get('engineering'),
    departments:departments.map(department=>({...department,count:counts.get(department.id)}))
  };
}
export function initials(name) {
  return name.trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()).join('');
}
