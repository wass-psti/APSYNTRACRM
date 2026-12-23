import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assess, inspect } from '../../scripts/cp-crm-release-coordinator.mjs';

const main = 'a'.repeat(40);
const head = 'b'.repeat(40);
const pass = { head_sha: head, status: 'completed', conclusion: 'success' };
const baseline = { mainSha: main, headSha: head, finalMainSha: main, finalHeadSha: head, open: true, finalOpen: true, baseRef: 'main', finalBaseRef: 'main', comparison: { behind_by: 0 }, checks: [pass] };

test('successful observations never authorize a merge', () => {
  const result = assess(baseline);
  assert.equal(result.observation, 'OBSERVED_CHECKS_PASS');
  assert.equal(result.mergeAuthorized, false);
});
test('diverged candidate needs attention', () => {
  assert.ok(assess({ ...baseline, comparison: { behind_by: 28 } }).reasons.includes('candidate-behind-main'));
});
test('main or head changes invalidate evidence', () => {
  for (const change of [{ finalMainSha: head }, { finalHeadSha: main }, { finalOpen: false }, { finalBaseRef: 'other' }]) {
    assert.ok(assess({ ...baseline, ...change }).reasons.includes('snapshot-changed'));
  }
});
test('failed pending and unknown checks are reported', () => {
  const result = assess({ ...baseline, checks: [pass, { ...pass, conclusion: 'failure' }, { ...pass, status: 'in_progress' }, { ...pass, conclusion: null }] });
  assert.deepEqual(result.counts, { total: 4, success: 1, skipped: 0, failed: 1, pending: 1, unknown: 1 });
  assert.equal(result.observation, 'ATTENTION');
});
test('missing or skipped-only checks cannot pass', () => {
  for (const checks of [[], [{ ...pass, conclusion: 'skipped' }]]) assert.ok(assess({ ...baseline, checks }).reasons.includes('no-successful-checks'));
});
test('wrong revision checks cannot pass', () => {
  const result = assess({ ...baseline, checks: [{ ...pass, head_sha: main }] });
  assert.equal(result.counts.unknown, 1);
  assert.equal(result.observation, 'ATTENTION');
});
test('closed or non-main PR cannot be an integration candidate', () => {
  for (const change of [{ open: false }, { baseRef: 'other' }]) assert.ok(assess({ ...baseline, ...change }).reasons.includes('not-open-main-candidate'));
});
test('comparison must be available and valid', () => {
  assert.ok(assess({ ...baseline, comparison: {} }).reasons.includes('comparison-unavailable'));
});
test('inspect pins comparison and paginates exact-head check runs', () => {
  const calls = [];
  const report = inspect('owner/repo', 42, (endpoint, paginate) => {
    calls.push([endpoint, paginate]);
    if (endpoint.includes('/pulls/')) return { state: 'open', base: { ref: 'main' }, head: { sha: head } };
    if (endpoint.includes('/git/ref/')) return { object: { sha: main } };
    if (endpoint.includes('/compare/')) return { behind_by: 0, ahead_by: 1, status: 'ahead' };
    return [{ check_runs: [pass] }, { check_runs: [{ ...pass, conclusion: 'failure', name: 'regression' }] }];
  });
  assert.ok(calls.some(([path]) => path.endsWith(main + '...' + head)));
  assert.ok(calls.some(([path, paginate]) => path.includes(head + '/check-runs') && paginate));
  assert.equal(report.counts.total, 2);
  assert.equal(report.attentionChecks[0].name, 'regression');
  assert.equal(report.mergeAuthorized, false);
});
test('invalid repository or PR is rejected before calling API', () => {
  for (const [repo, number] of [['bad', 1], ['owner/repo', 0]]) assert.throws(() => inspect(repo, number, () => assert.fail('unexpected API call')));
});
test('CLI entrypoint executes rather than silently succeeding', () => {
  const path = fileURLToPath(new URL('../../scripts/cp-crm-release-coordinator.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [path, 'bad', '0'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Expected owner\/repository/);
});
