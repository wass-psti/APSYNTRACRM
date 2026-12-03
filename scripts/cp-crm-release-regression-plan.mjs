// Supplemental workflow selection only: never remove shared validation.
const suites = [
  { id: 'intracom', workflow: 'cp-ic-crm-03a-persistence.yml', dispatch: true, paths: [/^frontend\/(?:apps\/Intracom\/|intracom-|tests\/intracom-)/i, /^scripts\/(?:sql\/)?intracom-/i, /^supabase\/migration-candidates\/intracom-/i, /^docs\/intracom-/i] },
  { id: 'time-tracker', workflow: 'cp-tt-fm1-app-02.yml', dispatch: true, paths: [/^frontend\/(?:apps\/TimeTracker\/|time-tracker-|tests\/time-tracker-)/i, /^scripts\/(?:time-tracker-|cp-tt-clock-)/i, /^docs\/CP-TT-(?:FM1|CLOCK)/i] },
  { id: 'material-sourcing-roles', workflow: 'cp-ms-crm-11a2.yml', dispatch: false, paths: [/^frontend\/(?:apps\/MaterialSourcing\/|material-sourcing-|tests\/material-sourcing-)/i, /^scripts\/cp-ms-crm-03-browser\.mjs$/] },
  { id: 'material-sourcing-lifecycle', workflow: 'cp-ms-crm-11a3.yml', dispatch: false, paths: [/^frontend\/(?:apps\/MaterialSourcing\/|material-sourcing-|tests\/material-sourcing-)/i, /^sql\/tests\/cp-ms-crm-11a3-/i] },
  { id: 'tool-traceability', workflow: 'cp-tt-crm-03a.yml', dispatch: false, paths: [/^frontend\/(?:apps\/ToolTraceability\/|tool-traceability-|tests\/tool-traceability-)/i, /^supabase\/migration-candidates\/cp-tt-crm-03a-/i, /^sql\/tests\/cp-tt-crm-03a-/i] },
  { id: 'talkbox', workflow: 'cp-tb-independent-native-02c.yml', dispatch: false, paths: [/^frontend\/(?:talkbox-|tests\/talkbox-)/i, /^scripts\/tests\/talkbox-/i, /^supabase\/migration-candidates\/cp_tb_independent_native_/i] },
  { id: 'dda', workflow: 'cp-dda-fe-03a-persistence.yml', dispatch: false, paths: [/^frontend\/(?:apps\/DailyDepartmentActivity\/|dda-|tests\/dda-)/i, /^supabase\/migration-candidates\/dda-/i, /^scripts\/(?:sql\/)?dda-/i] },
  { id: 'employee-evaluation', workflow: 'cp-ee-crm-01.yml', dispatch: false, paths: [/^frontend\/(?:apps\/EmployeeEvaluation\/|employee-evaluation-|tests\/employee-evaluation-)/i, /^scripts\/cp-ee-crm-/i, /^sql\/(?:tests\/)?cp-ee-crm-/i] },
  { id: 'database-replay', workflow: 'cp-tt-crm-02a8-m45-replay.yml', dispatch: true, paths: [/^supabase\/(?:migrations\/|applied-only\/|baselines\/|tests\/m45-replay\/|migration-source-manifest\.json$)/, /^scripts\/run-stage-g-m45-migration-replay\.mjs$/] }
];
const sharedOnly = [
  /^scripts\/(?:cp-crm-release-[^/]+|verify-migration-source-manifest)\.(?:mjs|sh)$/,
  /^frontend\/tests\/(?:cp-crm-release-[^/]+|migration-source-compatibility)\.test\.mjs$/,
  /^docs\/CP-CRM-RELEASE-COORDINATION[^/]*\.md$/,
  /^\.github\/workflows\/apsyntra-frontend\.yml$/
];

export function selectRegressionWorkflows(comparison) {
  const files = comparison?.files;
  // GitHub compare returns at most 300 changed files. At the cap assume incomplete evidence.
  const complete = Array.isArray(files) && files.length < 300 && comparison.behind_by === 0;
  const matches = new Map();
  const unmapped = new Set();
  for (const file of Array.isArray(files) ? files : []) {
    const names = [file.filename, file.previous_filename].filter(Boolean);
    if (!names.length) unmapped.add('(unknown path)');
    for (const name of names) {
      const hits = suites.filter(s => name === '.github/workflows/' + s.workflow || s.paths.some(p => p.test(name)));
      // Production SQL may alter shared behavior even if mapped to replay.
      if (/^supabase\/migrations\//.test(name)) unmapped.add(name);
      if (hits.length) for (const suite of hits) {
        if (!matches.has(suite.id)) matches.set(suite.id, new Set());
        matches.get(suite.id).add(name);
      }
      else if (!sharedOnly.some(p => p.test(name))) unmapped.add(name);
    }
  }
  const broad = !complete || unmapped.size > 0;
  return {
    shared: 'apsyntra-frontend.yml',
    fullSharedValidation: true,
    scope: broad ? 'broad-review' : 'targeted',
    completeComparison: complete,
    unmappedPaths: [...unmapped].sort(),
    selected: suites.filter(s => broad || matches.has(s.id)).map(s => ({
      id: s.id, workflow: s.workflow, manualDispatchAvailable: s.dispatch,
      paths: [...(matches.get(s.id) || [])].sort()
    })),
    limitation: 'Supplemental workflow selection for mapped workstreams only. Existing GitHub path triggers and required checks remain authoritative; broad review is not permission to skip any unmapped workflow.'
  };
}
