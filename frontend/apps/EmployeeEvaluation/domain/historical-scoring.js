// Interpret stored scores without recalculating them or mixing scoring generations.
// Existing schema-v2 rows have no framework marker and remain legacy weighted.
const V3_FRAMEWORKS = ['staff-v3','leadership-v3','quick-v3'];
const COMPLETED = ['Submitted','Reviewed','Finalized'];

export function describeStoredEvaluation(row) {
  const framework = row?.framework_key ?? 'legacy-weighted-v2';
  const legacy = framework === 'legacy-weighted-v2';
  const version = legacy ? (row?.criteria_version ?? 'legacy-v2') : row?.criteria_version;
  const supported = legacy || (V3_FRAMEWORKS.includes(framework) &&
    row?.scoring_model === 'unweighted-v3' &&
    typeof version === 'string' && version.startsWith('v3-'));
  const number = typeof row?.overall_score === 'number' ?
    row.overall_score : (typeof row?.overall_score === 'string' && row.overall_score.trim() ?
      Number(row.overall_score) : null);
  const score = supported && Number.isFinite(number) && number >= 0 && number <= 5 ? number : null;
  return {
    framework,
    criteriaVersion: version ?? null,
    label: legacy ? 'Legacy weighted' : supported ? 'V3.0 unweighted' : 'Unrecognized scoring model',
    score
  };
}

export function historicalAverage(evaluations, framework, criteriaVersion) {
  if (!Array.isArray(evaluations) || typeof framework !== 'string' ||
      typeof criteriaVersion !== 'string') throw Error('Select a versioned evaluation framework.');
  const selected = evaluations.filter(row => COMPLETED.includes(row?.status)).map(row => ({
    row, view: describeStoredEvaluation(row)
  })).filter(({view}) => view.framework === framework &&
    view.criteriaVersion === criteriaVersion && view.score !== null);
  if (!selected.length) return null;
  const total = selected.reduce((sum,{view})=>sum+view.score,0);
  return Math.round(total * 100 / selected.length) / 100;
}

 // Group only completed, recognized records by immutable department and scoring generation.
export function performanceGroups(rows) {
  const groups=new Map();
  for(const row of rows){
    const view=describeStoredEvaluation(row);
    if(!COMPLETED.includes(row.status)||view.score===null||!view.criteriaVersion)continue;
    const department=row.department_snapshot;
    const id=department?.id??null;
    const name=department?.name??'Historical department unavailable';
    const key=JSON.stringify([id,name,view.framework,view.criteriaVersion]);
    if(!groups.has(key))groups.set(key,{department:name,framework:view.framework,version:view.criteriaVersion,count:0,total:0});
    const group=groups.get(key);group.count++;group.total+=view.score;
  }
  return [...groups.values()].map(({total,...group})=>({...group,average:Math.round(total*100/group.count)/100}));
}
export function eligibleEvaluationTarget(snapshot,row){
  return Boolean(row?.active&&row.id!==snapshot.actor?.id&&(snapshot.scope==='management'||(snapshot.scope==='team'&&row.supervisor_id===snapshot.actor?.id)));
}
export function periodCompletion(snapshot){
  if(!snapshot.settings)return null;
  const ids=new Set(snapshot.employees.filter(row=>eligibleEvaluationTarget(snapshot,row)).map(row=>row.id));
  const rows=snapshot.evaluations.filter(row=>row.period===snapshot.settings.active_period&&ids.has(row.employee_id));
  return {active:ids.size,completed:new Set(rows.filter(row=>COMPLETED.includes(row.status)).map(row=>row.employee_id)).size};
}

export function individualTrends(rows){
  const groups=new Map();
  for(const row of rows){
    const view=describeStoredEvaluation(row);
    if(!COMPLETED.includes(row.status)||view.score===null||!view.criteriaVersion)continue;
    const key=JSON.stringify([view.framework,view.criteriaVersion]);
    if(!groups.has(key))groups.set(key,{framework:view.framework,version:view.criteriaVersion,points:[]});
    groups.get(key).points.push({period:row.period,score:view.score,date:row.created_at});
  }
  for(const group of groups.values())group.points.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  return [...groups.values()];
}
