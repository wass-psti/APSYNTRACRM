import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

export const RELEASE_BROWSER_CHECKS = Object.freeze([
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
const releaseMarkers = {
  'verify-cloudflare-responsive-browser.mjs': 'CP_CRM_FE_RESP_01A1_LIVE_WORKER_MATRIX',
  'cp-oi-react-01a-worker-browser.mjs': 'CP_OI_REACT_01A_LIVE_WORKER',
};

export async function runBrowserLanes(checks, execute) {
  let next = 0;
  let failed = false;
  const results = [];
  async function runLane() {
    while (!failed && next < checks.length) {
      const index = next++;
      const name = checks[index];
      try {
        const passed = await execute(name);
        results[index] = { name, status: passed === true ? 'passed' : 'failed' };
      } catch (error) {
        results[index] = { name, status: 'failed', error: error.message };
      }
      if (results[index].status === 'failed') failed = true;
    }
  }
  // Drain the other lane before returning a failure to the rollback step.
  await Promise.all([runLane(), runLane()]);
  return checks.map((name, index) => results[index] ?? { name, status: 'not run' });
}

function executeBrowserCheck(name, origin) {
  const marker = releaseMarkers[name];
  if (marker) console.log(marker + '_START');
  console.log('START ' + name);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/' + name, origin], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const [stream, output] of [[child.stdout, console.log], [child.stderr, console.error]]) {
      createInterface({ input: stream }).on('line', (line) => output('[' + name + '] ' + line));
    }
    child.once('error', (error) => {
      console.error('Failed to start ' + name + ': ' + error.message);
      resolve(false);
    });
    child.once('close', (code, signal) => {
      const passed = code === 0 && !signal;
      if (!passed) console.error(name + ' exited with ' + (signal ?? code));
      if (passed && marker) console.log(marker + '_PASS');
      resolve(passed);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origin = process.argv[2];
  const url = new URL(origin);
  if (!['http:', 'https:'].includes(url.protocol) || origin !== url.origin) {
    throw new Error('Pass only the Worker origin.');
  }
  if (!process.env.CHROME_BIN) throw new Error('CHROME_BIN is required.');
  const started = performance.now();
  const results = await runBrowserLanes(RELEASE_BROWSER_CHECKS, (name) => executeBrowserCheck(name, origin));
  console.log(JSON.stringify({ browserLanes: 2, elapsedMs: Math.round(performance.now() - started), results }));
  if (results.some(({ status }) => status !== 'passed')) process.exitCode = 1;
}
