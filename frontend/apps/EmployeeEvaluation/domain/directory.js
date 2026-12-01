// Legacy snapshot projections are not V3.0 scores.
export const DEPARTMENTS = Object.freeze([
  ['engineering','Engineering'], ['finance','Finance'], ['admin','Admin/HR'],
  ['logistics','Logistics'], ['sales','Sales & Marketing']
].map(([id,label])=>Object.freeze({id,label})));
export function departmentLabel(id) {
  return DEPARTMENTS.find(department=>department.id===id)?.label || id || 'Unassigned';
}
export function activeEmployees(snapshot) {
  return snapshot.employees.filter(employee=>employee.active===true &&
    (snapshot.scope!=='team'||employee.id!==snapshot.actor.id));
}
export function filterEmployees(snapshot, search='', department='') {
  const query=search.trim().toLowerCase();
  return activeEmployees(snapshot).filter(employee=>
    (!department||employee.department===department)&&
    [employee.name,employee.employee_code,employee.job_title,departmentLabel(employee.department)]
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
  return {
    employees:employees.length, legacyEvaluated:evaluated.size,
    engineering:employees.filter(row=>row.department==='engineering').length,
    departments:DEPARTMENTS.map(department=>({...department,count:employees.filter(row=>row.department===department.id).length}))
  };
}
export function initials(name) {
  return name.trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()).join('');
}
