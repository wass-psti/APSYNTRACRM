import test from 'node:test';
import assert from 'node:assert/strict';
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
