import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectRegressionWorkflows } from '../../scripts/cp-crm-release-regression-plan.mjs';
const plan = (...paths) => selectRegressionWorkflows({ behind_by: 0, files: paths.map(filename => ({ filename })) });
const ids = value => value.selected.map(s => s.id);
test('isolated INTRACOM changes select persistence and preserve shared validation', () => {
  const value = plan('frontend/apps/Intracom/native-repository.js');
  assert.deepEqual(ids(value), ['intracom']);
  assert.equal(value.fullSharedValidation, true);
  assert.equal(value.scope, 'targeted');
});
test('independent apps select combined supplemental workflows', () => {
  assert.deepEqual(ids(plan('frontend/apps/TimeTracker/clock.js','frontend/apps/MaterialSourcing/requests.js')), ['time-tracker','material-sourcing-roles','material-sourcing-lifecycle']);
});
test('shared runtime and unknown paths trigger broad review', () => {
  for (const path of ['frontend/app.js','frontend/data.js','frontend/session.js','unknown/file.js','supabase/migrations/20261203000000_example.sql']) {
    const value = plan(path);
    assert.equal(value.scope, 'broad-review', path);
    assert.equal(value.selected.length, 9);
    assert.equal(value.fullSharedValidation, true);
  }
});
test('validator correction retains shared validation without unrelated supplemental dispatches', () => {
  assert.deepEqual(ids(plan('scripts/verify-migration-source-manifest.mjs','frontend/tests/migration-source-compatibility.test.mjs')), []);
});
test('database manifest selects replay and full shared validation', () => {
  const value = plan('supabase/migration-source-manifest.json');
  assert.deepEqual(ids(value), ['database-replay']);
  assert.equal(value.fullSharedValidation, true);
});
test('renamed paths select both original and new dependencies', () => {
  const value = selectRegressionWorkflows({ behind_by: 0, files: [{ filename:'frontend/apps/Intracom/new.js', previous_filename:'frontend/apps/ToolTraceability/old.js' }] });
  assert.deepEqual(ids(value), ['intracom','tool-traceability']);
});
test('truncated, missing or unreconciled comparisons never narrow coverage', () => {
  for (const value of [{}, {behind_by:1,files:[]},{behind_by:0,files:Array.from({length:300},()=>({filename:'frontend/apps/Intracom/a.js'}))}]) {
    const result = selectRegressionWorkflows(value);
    assert.equal(result.completeComparison,false);
    assert.equal(result.scope,'broad-review');
    assert.equal(result.selected.length,9);
  }
});


test('each mapped workflow observes its representative source paths and candidate trigger', () => {
  const coverage = [
    { id: 'intracom', source: 'frontend/apps/Intracom/native-repository.js', workflow: 'cp-ic-crm-03a-persistence.yml', path: "'frontend/apps/Intracom/**'", event: 'workflow_dispatch' },
    { id: 'time-tracker', source: 'frontend/apps/TimeTracker/time-tracker-application.js', workflow: 'cp-tt-fm1-app-02.yml', path: '"frontend/apps/TimeTracker/**"', event: 'pull_request' },
    { id: 'material-sourcing-roles', source: 'frontend/apps/MaterialSourcing/native-entry.js', workflow: 'cp-ms-crm-11a2.yml', path: "'frontend/apps/MaterialSourcing/**'", event: 'pull_request' },
    { id: 'material-sourcing-lifecycle', source: 'frontend/apps/MaterialSourcing/native-entry.js', workflow: 'cp-ms-crm-11a3.yml', path: "'frontend/apps/MaterialSourcing/**'", event: 'pull_request' },
    { id: 'tool-traceability', source: 'frontend/apps/ToolTraceability/repository.js', workflow: 'cp-tt-crm-03a.yml', path: "'frontend/apps/ToolTraceability/**'", event: 'pull_request' },
    { id: 'talkbox', source: 'frontend/talkbox-native.js', workflow: 'cp-tb-independent-native-02c.yml', path: '"frontend/talkbox-native.js"', event: 'pull_request' },
    { id: 'dda', source: 'frontend/apps/DailyDepartmentActivity/activity-controller.js', workflow: 'cp-dda-fe-03a-persistence.yml', path: "'frontend/apps/DailyDepartmentActivity/**'", event: 'pull_request' },
    { id: 'employee-evaluation', source: 'frontend/apps/EmployeeEvaluation/domain/scoring.js', workflow: 'cp-ee-crm-01.yml', path: "'frontend/apps/EmployeeEvaluation/**'", event: 'pull_request' },
    { id: 'database-replay', source: 'supabase/migration-source-manifest.json', workflow: 'cp-tt-crm-02a8-m45-replay.yml', path: "'supabase/migration-source-manifest.json'", event: 'workflow_dispatch' }
  ];

  for (const item of coverage) {
    const result = plan(item.source);
    assert.ok(ids(result).includes(item.id), item.id + ' must be selected');
    assert.equal(result.fullSharedValidation, true, item.id + ' must retain shared validation');
    const workflow = readFileSync(new URL('../../.github/workflows/' + item.workflow, import.meta.url), 'utf8');
    assert.ok(workflow.includes(item.path), item.workflow + ' must watch ' + item.source);
    assert.match(workflow, new RegExp('^\\s+' + item.event + ':\\s*$', 'm'), item.workflow + ' must support ' + item.event);
  }
});
