import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  browserArgs, CANDIDATE_ORDER, checkWorkflowBaseline, LOCAL_CHECKS,
  loopbackOrigin, PAIR_ORDERS, runBaseline, SERIAL_TAIL, summarizePairs,
} from './ci-local-worker-lanes-pilot.mjs';

test('match the existing workflow and run the exact 15 case identities', () => {
  const workflow = readFileSync(new URL('../.github/workflows/apsyntra-frontend.yml', import.meta.url), 'utf8');
  checkWorkflowBaseline(workflow);
  assert.equal(LOCAL_CHECKS.length, 15);
  assert.equal(new Set(CANDIDATE_ORDER).size, 15);
  assert.throws(() => checkWorkflowBaseline(workflow.replace('node scripts/cp-crm-dropdown-02a-browser.mjs', 'node scripts/other.mjs')));
});

test('pass Worker origin only to Worker checks, and only accept loopback', () => {
  const origin = 'http://127.0.0.1:8791';
  assert.deepEqual(browserArgs(LOCAL_CHECKS[0], origin), ['scripts/' + LOCAL_CHECKS[0], origin]);
  assert.deepEqual(browserArgs(SERIAL_TAIL[3], origin), ['scripts/' + SERIAL_TAIL[3]]);
  for (const invalid of ['https://example.invalid', origin + '/APSYNTRACRM/', 'http://0.0.0.0:8791']) {
    assert.throws(() => loopbackOrigin(invalid));
  }
});

test('baseline reproduces 11 cases in two lanes then four serially', async () => {
  let active = 0;
  let peak = 0;
  const started = [];
  const results = await runBaseline(async name => {
    started.push(name);
    if (SERIAL_TAIL.includes(name)) assert.equal(active, 0);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return true;
  });
  assert.deepEqual(started, LOCAL_CHECKS);
  assert.equal(peak, 2);
  assert.equal(results.filter(result => result.status === 'passed').length, 15);
});

test('baseline never dispatches the tail after a failed lane', async () => {
  const started = [];
  const results = await runBaseline(async name => {
    started.push(name);
    return name !== LOCAL_CHECKS[0];
  });
  assert.equal(results[0].status, 'failed');
  assert.ok(!started.some(name => SERIAL_TAIL.includes(name)));
  assert.equal(results.length, 15);
});

test('timing requires three paired results, median savings of 20s, and no slower pair', () => {
  const pair = (current, candidate) => ({ current: { elapsedMs: current }, candidate: { elapsedMs: candidate } });
  assert.equal(PAIR_ORDERS[1][0], 'candidate');
  assert.equal(summarizePairs([pair(100000, 79000), pair(100000, 78000), pair(100000, 80500)]).promotionEligible, true);
  assert.equal(summarizePairs([pair(100000, 79000), pair(100000, 100001), pair(100000, 79000)]).promotionEligible, false);
  assert.equal(summarizePairs([pair(100000, 81000), pair(100000, 82000), pair(100000, 83000)]).promotionEligible, false);
  assert.throws(() => summarizePairs([pair(100000, 79000)]));
});
