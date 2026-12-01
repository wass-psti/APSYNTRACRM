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
