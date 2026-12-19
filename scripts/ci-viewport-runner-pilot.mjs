import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { hostname } from 'node:os';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { RELEASE_BROWSER_CHECKS, runBrowserLanes } from './run-release-browser-checks.mjs';

const MEDIA = 'cp-chatroom-01e-media-browser.mjs';
const FUND = 'cp-crm-fe-mod-03a-worker-browser.mjs';
const TAIL = [
  'cp-crm-fe-mod-01c-worker-browser.mjs',
  'cp-crm-fe-mod-01d-worker-browser.mjs',
  'cp02-workspace-application-routing-browser.mjs',
  'cp-crm-dropdown-02a-browser.mjs',
];
const FULL = [...RELEASE_BROWSER_CHECKS, ...TAIL];
const ORIGIN = 'http://127.0.0.1:8791';
const CHAT_CASES = ['1440/light', '390/dark'];
const FUND_CASES = [1440, 1024, 834, 390].flatMap(width => ['light', 'dark'].map(theme => width + '/' + theme));

export const PLAN = {
  'shard-a': [MEDIA, FUND, RELEASE_BROWSER_CHECKS[0], RELEASE_BROWSER_CHECKS[5],
    RELEASE_BROWSER_CHECKS[1], RELEASE_BROWSER_CHECKS[9], TAIL[0], TAIL[3]],
  'shard-b': [MEDIA, FUND, RELEASE_BROWSER_CHECKS[8], RELEASE_BROWSER_CHECKS[4],
    RELEASE_BROWSER_CHECKS[3], RELEASE_BROWSER_CHECKS[6], RELEASE_BROWSER_CHECKS[2], TAIL[1], TAIL[2]],
};
export const PHASES = [
  ['p1-current'], ['p1-shard-a', 'p1-shard-b'],
  ['p2-shard-a', 'p2-shard-b'], ['p2-current'],
  ['p3-current'], ['p3-shard-a', 'p3-shard-b'],
];

function matching(mode, name) {
  if (name === MEDIA) return mode === 'current' ? CHAT_CASES : [CHAT_CASES[mode === 'shard-a' ? 0 : 1]];
  if (name === FUND) return mode === 'current' ? FUND_CASES : FUND_CASES.filter(x =>
    (mode === 'shard-a' ? [1440, 390] : [1024, 834]).includes(Number(x.split('/')[0])));
  return [name];
}
const caseKey = (name, variant) => name + ':' + variant;
const receiptCases = (mode, list) => list.flatMap(name => matching(mode, name).map(x => caseKey(name, x)));
const fullCases = receiptCases('current', FULL);

export function assertPlan() {
  assert.equal(new Set(FULL).size, 15);
  assert.equal(fullCases.length, 23);
  const merged = [...receiptCases('shard-a', PLAN['shard-a']), ...receiptCases('shard-b', PLAN['shard-b'])];
  assert.deepEqual(merged.toSorted(), fullCases.toSorted());
}

function replaceOnce(source, anchor, replacement) {
  assert.equal(source.split(anchor).length, 2, 'Viewport harness drift near ' + anchor.trim());
  return source.replace(anchor, () => replacement);
}

export function instrumentViewportFilter(name, source, mode) {
  const widths = [...new Set(matching(mode, name).map(x => Number(x.split('/')[0])))];
  if (name === MEDIA) {
    const anchor = '    const page = await browser.newPage({';
    const selected = replaceOnce(source, anchor, '    if (!' + JSON.stringify(widths) + '.includes(width)) continue;\n' + anchor);
    // This assertion counts completed iterations; check the full original count when joining runner receipts.
    return replaceOnce(selected, 'assert.equal(passed, 2);', 'assert.equal(passed, ' + widths.length + ');');
  }
  assert.equal(name, FUND);
  const anchor = '    for (const theme of ["light", "dark"]) {';
  return replaceOnce(source, anchor, '    if (!' + JSON.stringify(widths) + '.includes(width)) continue;\n' + anchor);
}

function parseCoverage(name, stdout) {
  if (name === MEDIA) return stdout.filter(x => x.startsWith('CP_CHATROOM_01E_MEDIA_BROWSER_PASS '))
    .map(x => x.split(/\s+/).slice(1, 3).join('/'));
  if (name === FUND) {
    const result = stdout.filter(x => x.startsWith('CP_CRM_FE_MOD_03A_WORKER_BROWSER_PASS '));
    assert.equal(result.length, 1, 'Expected one Fund Tracker coverage report');
    const payload = JSON.parse(result[0].slice(result[0].indexOf('{')));
    assert.equal(payload.presentations, payload.results.length * 2);
    assert.equal(payload.roleFixtures, 12);
    assert.equal(payload.filterFixtures, 10);
    return payload.results.map(x => x.width + '/' + x.theme);
  }
  return [name];
}

function runChild(path, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path, ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
    const lines = [];
    createInterface({ input: child.stdout }).on('line', line => {
      lines.push(line);
      console.log('[' + path + '] ' + line);
    });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0 && !signal) resolve(lines);
      else reject(Error(path + ' exited with ' + (signal ?? code)));
    });
  });
}

export async function runLane(mode, outputPath) {
  assertPlan();
  assert.ok(process.env.CHROME_BIN, 'Use installed Chromium');
  assert.ok(['current', ...Object.keys(PLAN)].includes(mode));
  const started = performance.now();
  const cases = [], durations = {};
  async function execute(name) {
    const at = performance.now();
    const original = 'scripts/' + name;
    const shard = mode !== 'current' && [MEDIA, FUND].includes(name);
    const path = shard ? 'scripts/.viewport-pilot-' + process.pid + '-' + name : original;
    if (shard) await writeFile(path, instrumentViewportFilter(name, await readFile(original, 'utf8'), mode), { flag: 'wx' });
    try {
      const lines = await runChild(path, TAIL.slice(2).includes(name) ? [] : [ORIGIN]);
      const observed = parseCoverage(name, lines);
      assert.deepEqual(observed.toSorted(), matching(mode, name).toSorted());
      cases.push(...observed.map(x => caseKey(name, x)));
      durations[name] = Math.round(performance.now() - at);
      return true;
    } finally {
      if (shard) await unlink(path);
    }
  }
  if (mode === 'current') {
    const results = await runBrowserLanes(RELEASE_BROWSER_CHECKS, execute);
    assert.ok(results.every(x => x.status === 'passed'), JSON.stringify(results));
    for (const name of TAIL) await execute(name);
  } else {
    for (const name of PLAN[mode]) await execute(name);
  }
  const expected = receiptCases(mode, mode === 'current' ? FULL : PLAN[mode]);
  assert.deepEqual(cases.toSorted(), expected.toSorted());
  const receipt = { host: hostname(), mode, revision: process.env.PILOT_REVISION, cases, durations,
    browserMs: Math.round(performance.now() - started), packageSha: process.env.PILOT_PACKAGE_SHA };
  console.log('VIEWPORT_LANE_RECEIPT ' + JSON.stringify(receipt));
  await writeFile(outputPath, JSON.stringify(receipt, null, 2) + '\n');
}

function jobNamed(jobs, name) {
  const found = jobs.filter(job => job.name === name);
  assert.equal(found.length, 1, 'Expected one job named ' + name);
  assert.equal(found[0].conclusion, 'success', name + ' must succeed');
  return found[0];
}

export function analyze(jobs, receipts, buildSha) {
  const pairs = [{}, {}, {}];
  let ready = Date.parse(jobNamed(jobs, 'pilot-build').completed_at);
  for (const names of PHASES) {
    const pairID = Number(names[0][1]) - 1;
    const mode = names.length === 1 ? 'current' : 'candidate';
    const entries = names.map(name => {
      const job = jobNamed(jobs, name), receipt = receipts[name];
      const start = Date.parse(job.started_at), finish = Date.parse(job.completed_at);
      assert.ok(Number.isFinite(ready) && start >= ready && finish >= start, 'Invalid or overlapping phase: ' + name);
      assert.ok(receipt.host && receipt.packageSha === buildSha && receipt.revision === process.env.PILOT_REVISION);
      assert.equal(receipt.mode, name.slice(3));
      return { name, secondsToStart: (start - ready) / 1000, secondsOnRunner: (finish - start) / 1000,
        finish, host: receipt.host, cases: receipt.cases, browserMs: receipt.browserMs };
    });
    assert.equal(new Set(entries.map(e => e.host)).size, names.length, 'Expected separate runner hosts');
    assert.deepEqual(entries.flatMap(e => e.cases).toSorted(), fullCases.toSorted());
    const finish = Math.max(...entries.map(e => e.finish));
    pairs[pairID][mode] = { seconds: (finish - ready) / 1000, jobs: entries };
    ready = finish;
  }
  const savings = pairs.map(pair => pair.current.seconds - pair.candidate.seconds);
  const medianSavings = savings.toSorted((a, b) => a - b)[1];
  return { pairs, casesPerSchedule: fullCases.length, casesExecuted: fullCases.length * 6,
    savings, medianSavings, timingTargetMet: medianSavings >= 20 };
}

async function report(jobsPath, packageFile) {
  assertPlan();
  const { jobs } = JSON.parse(await readFile(jobsPath, 'utf8'));
  const receipts = {};
  for (const phase of PHASES) for (const name of phase) {
    receipts[name] = JSON.parse(await readFile('receipts/viewport-receipt-' + name + '/' + name + '.json', 'utf8'));
  }
  const sha = (await readFile(packageFile, 'utf8')).trim().split(/\s+/)[0];
  const result = analyze(jobs, receipts, sha);
  await writeFile('viewport-runner-pilot.json', JSON.stringify(result, null, 2) + '\n');
  console.log('VIEWPORT_PILOT_DECISION ' + JSON.stringify(result));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = result.pairs.map((p, i) => '| ' + (i + 1) + ' | ' + p.current.seconds +
      ' | ' + p.candidate.seconds + ' | ' + result.savings[i] + ' |');
    await writeFile(process.env.GITHUB_STEP_SUMMARY, [
      '## Queue-inclusive comparison: existing runner vs two isolated runners',
      '| Pair | Current (s) | Candidate (s) | Saved (s) |',
      '| --- | ---: | ---: | ---: |', ...rows,
      'Median saving: ' + result.medianSavings + 's. Target met: ' + result.timingTargetMet + '.',
      'Time is measured from dependency completion until the last lane completes, including scheduling, dependency/package setup, local Worker startup and test jobs. The exact shared build is done once and is common to both.',
      'Checked all ' + result.casesExecuted + ' logical coverage cases across the six schedules; no production deploy or workflow edits.', '',
    ].join('\n'), { flag: 'a' });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, first, second] = process.argv;
  if (command === 'lane') await runLane(first, second);
  else if (command === 'report') await report(first, second);
  else throw Error('Use lane or report');
}
