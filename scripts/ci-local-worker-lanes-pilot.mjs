import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { RELEASE_BROWSER_CHECKS, runBrowserLanes } from './run-release-browser-checks.mjs';

export const SERIAL_TAIL = [
  'cp-crm-fe-mod-01c-worker-browser.mjs',
  'cp-crm-fe-mod-01d-worker-browser.mjs',
  'cp02-workspace-application-routing-browser.mjs',
  'cp-crm-dropdown-02a-browser.mjs',
];
export const LOCAL_CHECKS = [...RELEASE_BROWSER_CHECKS, ...SERIAL_TAIL];
const viteChecks = new Set(SERIAL_TAIL.slice(2));

// Fixed longest-first order from the completed TimeTracker and FuelTrans runs.
// Do not tune this between paired measurements.
const longer = [
  'cp-chatroom-01e-media-browser.mjs',
  'verify-cloudflare-responsive-browser.mjs',
  'cp-crm-fe-mod-03a-worker-browser.mjs',
  'cp-oi-react-01a-worker-browser.mjs',
  'cp-crm-fe-mod-01e2-worker-browser.mjs',
  'cp-chatroom-01b-responsive-browser.mjs',
];
export const CANDIDATE_ORDER = [...longer, ...LOCAL_CHECKS.filter(name => !longer.includes(name))];
export const PAIR_ORDERS = [
  ['current', 'candidate'],
  ['candidate', 'current'],
  ['current', 'candidate'],
];

export function loopbackOrigin(input) {
  const url = new URL(input);
  if (url.origin !== input || url.protocol !== 'http:' || url.hostname !== '127.0.0.1') {
    throw Error('Pass only a disposable local Worker origin at http://127.0.0.1.');
  }
  return url.origin;
}

export function browserArgs(name, origin) {
  assert.ok(LOCAL_CHECKS.includes(name), 'Unknown local browser check');
  return ['scripts/' + name, ...(viteChecks.has(name) ? [] : [loopbackOrigin(origin)])];
}

export function checkWorkflowBaseline(workflow) {
  const local = workflow.split('- name: Verify static HTTP behavior in local Workers runtime')[1]
    ?.split('- name: Check shipped JavaScript syntax')[0] || '';
  const commands = [...local.matchAll(/CHROME_BIN="\$BROWSER" node scripts\/(\S+)([^\r\n]*)/g)]
    .map(([, name, args]) => [name, args.trim()]);
  assert.deepEqual(commands, [
    ['run-release-browser-checks.mjs', '"$base"'],
    ...SERIAL_TAIL.map(name => [name, viteChecks.has(name) ? '' : '"$base"']),
  ], 'Production baseline changed; update the pilot comparison deliberately');
  assert.equal(RELEASE_BROWSER_CHECKS.length, 11);
  assert.equal(new Set(LOCAL_CHECKS).size, 15);
  assert.deepEqual(CANDIDATE_ORDER.toSorted(), LOCAL_CHECKS.toSorted());
}

export async function runBaseline(execute) {
  const results = await runBrowserLanes(RELEASE_BROWSER_CHECKS, execute);
  let passed = results.every(result => result.status === 'passed');
  for (const name of SERIAL_TAIL) {
    let status = 'not run';
    if (passed) {
      try { passed = (await execute(name)) === true; }
      catch { passed = false; }
      status = passed ? 'passed' : 'failed';
    }
    results.push({ name, status });
  }
  return results;
}

export function summarizePairs(pairs) {
  assert.equal(pairs.length, 3);
  const savings = pairs.map(({ current, candidate }) => current.elapsedMs - candidate.elapsedMs);
  const medianSavingsMs = savings.toSorted((a, b) => a - b)[1];
  return {
    savings,
    medianSavingsMs,
    allPairsImproved: savings.every(ms => ms > 0),
    promotionEligible: medianSavingsMs >= 20000 && savings.every(ms => ms > 0),
  };
}

function runChild(name, origin) {
  const args = browserArgs(name, origin);
  return new Promise(resolve => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    for (const [stream, output] of [[child.stdout, console.log], [child.stderr, console.error]]) {
      createInterface({ input: stream }).on('line', line => output('[' + name + '] ' + line));
    }
    child.once('error', error => {
      console.error(name + ': ' + error.message);
      resolve(false);
    });
    child.once('close', (code, signal) => resolve(code === 0 && signal === null));
  });
}

async function measure(mode, origin) {
  const durations = {};
  let active = 0;
  let peak = 0;
  async function execute(name) {
    const started = performance.now();
    active++;
    peak = Math.max(peak, active);
    console.log('START ' + mode + ' ' + name);
    try { return await runChild(name, origin); }
    finally {
      active--;
      durations[name] = Math.round(performance.now() - started);
    }
  }
  const start = performance.now();
  const results = await (mode === 'current'
    ? runBaseline(execute)
    : runBrowserLanes(CANDIDATE_ORDER, execute));
  const sample = { mode, elapsedMs: Math.round(performance.now() - start), peak, results, durations };
  console.log('LOCAL_WORKER_SAMPLE ' + JSON.stringify(sample));
  assert.equal(peak, 2, 'Use at most two lanes and exercise both');
  assert.deepEqual(results.map(result => result.name).toSorted(), LOCAL_CHECKS.toSorted());
  assert.ok(results.every(result => result.status === 'passed'), 'All 15 checks must pass on both schedules');
  return sample;
}

async function main(origin) {
  checkWorkflowBaseline(readFileSync('.github/workflows/apsyntra-frontend.yml', 'utf8'));
  if (!process.env.CHROME_BIN) throw Error('CHROME_BIN is required');
  const pairs = [];
  for (const [index, order] of PAIR_ORDERS.entries()) {
    const pair = { index: index + 1, order };
    for (const mode of order) pair[mode] = await measure(mode, loopbackOrigin(origin));
    pairs.push(pair);
  }
  const decision = summarizePairs(pairs);
  const evidence = { revision: process.env.PILOT_REVISION, checks: LOCAL_CHECKS, pairs, ...decision };
  writeFileSync('local-worker-lanes-pilot.json', JSON.stringify(evidence, null, 2) + '\n');
  console.log('LOCAL_WORKER_DECISION ' + JSON.stringify(decision));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const seconds = ms => (ms / 1000).toFixed(1);
    const rows = pairs.map((pair, i) => '| ' + pair.index + ' | ' + pair.order.join(' first, then ') +
      ' | ' + seconds(pair.current.elapsedMs) + ' | ' + seconds(pair.candidate.elapsedMs) +
      ' | ' + seconds(decision.savings[i]) + ' |');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '## Disposable local Worker browser benchmark',
      'All 90 browser-check executions passed. Times exclude build, Worker startup and the unchanged static HTTP smoke check.',
      '| Pair | Order | Current (s) | Candidate (s) | Saved (s) |',
      '| --- | --- | ---: | ---: | ---: |', ...rows,
      'Median saved: ' + seconds(decision.medianSavingsMs) + ' seconds.',
      'Timing target met: ' + (decision.promotionEligible ? 'yes' : 'no') + '.',
      'This pilot never deploys or changes the hosted checks, release queue or rollback.', '',
    ].join('\n'));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2]);
}
