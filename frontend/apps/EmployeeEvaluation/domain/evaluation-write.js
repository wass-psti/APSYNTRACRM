import {activeCatalogVersion,frameworksForVersion,getVersionedCriteria,supportsCatalogVersion} from './versioned-criteria-candidate.js';

// The server is authoritative for the score and historical snapshots.
// Construct only an allowed V3 write request from the loaded directory.
export function buildEvaluationV3Input({actor,employee,settings,existing=null,fields}) {
  if (!actor || !employee?.active || actor.id===employee.id ||
      !['admin','supervisor'].includes(actor.role) ||
      (actor.role==='supervisor' && employee.supervisor_id!==actor.id)) {
    throw Error('Select an eligible employee and evaluator.');
  }
  if (!settings || typeof settings.active_period!=='string' || !fields ||
      typeof fields!=='object' || Array.isArray(fields)) {
    throw Error('Load the current evaluation period and assessment.');
  }
  const status=fields.status;
  if (!['Draft','Submitted'].includes(status)) throw Error('Unsupported evaluation status.');
  const framework=fields.frameworkKey ?? existing?.framework_key;
  const version=existing?.criteria_version??activeCatalogVersion(settings);
  if (!frameworksForVersion(version).includes(framework)) {
    throw Error('The selected criteria framework is not yet available.');
  }
  const catalog=existing?.criteria_snapshot ??
    getVersionedCriteria(version,framework,employee.dda_department_id);
  if (!Array.isArray(catalog) || !catalog.length || 
      !catalog.every(item=>item && typeof item.id==='string' && item.id)) {
    throw Error('Verified evaluation criteria are not available.');
  }
  if (existing && (existing.employee_id!==employee.id ||
      existing.period!==settings.active_period ||
      existing.framework_key!==framework ||
      !supportsCatalogVersion(settings,existing.criteria_version) ||
      existing.scoring_model!=='unweighted-v3' ||
      !['Draft','Returned'].includes(existing.status) ||
      !Number.isSafeInteger(existing.revision) || existing.revision<1)) {
    throw Error('The selected evaluation cannot be edited using V3.0.');
  }
  const ratings=fields.ratings ?? {};
  if (!ratings || typeof ratings!=='object' || Array.isArray(ratings)) {
    throw Error('Ratings must be entered by criterion.');
  }
  const allowed=new Set(catalog.map(item=>item.id));
  if (allowed.size!==catalog.length ||
      Object.keys(ratings).some(key=>!allowed.has(key) ||
        !Number.isInteger(ratings[key]) || ratings[key]<1 || ratings[key]>5) ||
      (status==='Submitted' && Object.keys(ratings).length!==allowed.size)) {
    throw Error('Provide valid ratings for all required criteria.');
  }
  const input={
    employeeId:employee.id,
    evaluatorId:actor.id,
    period:settings.active_period,
    frameworkKey:framework,
    criteriaVersion:version,
    status,
    ratings:{...ratings}
  };
  for (const key of ['comments','strengths','improvements','recommendation']) {
    if (fields[key]!=null && typeof fields[key]!=='string') {
      throw Error('Evaluation remarks must be text.');
    }
    input[key]=fields[key]??'';
  }
  if (existing) {
    input.id=existing.id;
    input.revision=existing.revision;
  }
  return input;
}
