import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RELEASE_BROWSER_CHECKS, runBrowserLanes } from './run-release-browser-checks.mjs';

test('unchanged browser matrix uses at most two lanes', async () => {
  assert.deepEqual(RELEASE_BROWSER_CHECKS, [
  "verify-cloudflare-responsive-browser.mjs",
  "cp-oi-react-01a-worker-browser.mjs",
  "cp-intracom-ui-03a-worker-browser.mjs",
  "cp-intracom-ui-04a-worker-browser.mjs",
  "cp-crm-fe-mod-01e1-worker-browser.mjs",
  "cp-chatroom-01b-responsive-browser.mjs",
  "cp-chatroom-01c-management-browser.mjs",
  "cp-chatroom-01e-media-browser.mjs",
  "cp-crm-fe-mod-01e2-worker-browser.mjs",
  "cp-crm-fe-mod-02a-worker-browser.mjs",
  "cp-crm-fe-mod-03a-worker-browser.mjs"
]);
  let active = 0;
  let peak = 0;
  const started = [];
  const results = await runBrowserLanes(RELEASE_BROWSER_CHECKS, async (name) => {
    started.push(name);
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setImmediate(resolve));
    active--;
    return true;
  });
  assert.deepEqual(started, RELEASE_BROWSER_CHECKS);
  assert.equal(peak, 2);
  assert.ok(results.every(({ status }) => status === 'passed'));
});

test('failure stops scheduling and drains the other lane before returning', async () => {
  let finishSibling;
  let failFirst;
  const sibling = new Promise((resolve) => { finishSibling = resolve; });
  const first = new Promise((resolve) => { failFirst = resolve; });
  const started = [];
  let done = false;
  const completed = runBrowserLanes(['first', 'sibling', 'unstarted'], async (name) => {
    started.push(name);
    return name === 'first' ? first : sibling;
  }).then((results) => {
    done = true;
    return results;
  });
  failFirst(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(done, false);
  assert.deepEqual(started, ['first', 'sibling']);
  finishSibling(true);
  assert.deepEqual((await completed).map(({ status }) => status), ['failed', 'passed', 'not run']);
});

test('a thrown child error is a failed check', async () => {
  const result = await runBrowserLanes(['browser'], async () => { throw Error('fixture'); });
  assert.deepEqual(result, [{ name: 'browser', status: 'failed', error: 'fixture' }]);
});
