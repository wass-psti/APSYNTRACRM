/**
 * Live Playwright Chromium verification against the packaged Cloudflare build.
 * Verifies:
 *  1. Entry page loads with zero 404s, zero SVG/console/page errors, and zero CSP violations.
 *  2. Startup guard settles cleanly to UNAUTHENTICATED on a clean profile.
 *  3. Shared React 19 vendor runtime + all key React micro-hosts import cleanly
 *     in real Chromium and execute against the exact same shared runtime module.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const buildDir = resolve(root, '.cloudflare-build');
assert.ok(existsSync(join(buildDir, 'APSYNTRACRM/index.html')), 'Run package-cloudflare-assets.mjs first.');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

let reactRuntimeFetchCount = 0;
let totalLocalRequests = 0;

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/' || pathname === '/APSYNTRACRM' || pathname === '/APSYNTRACRM/') {
    pathname = '/APSYNTRACRM/index.html';
  }
  totalLocalRequests++;
  if (pathname.endsWith('/frontend/vendor/react-runtime.js')) {
    reactRuntimeFetchCount++;
  }
  const filePath = resolve(buildDir, '.' + pathname);
  if (!filePath.startsWith(buildDir) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    res.statusCode = 404;
    res.end('Not found: ' + pathname);
    return;
  }
  res.setHeader('Content-Type', MIME[extname(filePath).toLowerCase()] || 'application/octet-stream');
  res.end(readFileSync(filePath));
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/APSYNTRACRM/`;

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  const failedLocalRequests = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith(`http://127.0.0.1:${port}`) && res.status() >= 400) {
      failedLocalRequests.push(`${res.status()} ${url}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => {
    const s = window.__APSYNTRA_STARTUP?.state;
    return s && s !== 'INITIALIZING';
  }, { timeout: 15000 });

  const startupState = await page.evaluate(() => ({
    state: window.__APSYNTRA_STARTUP?.state,
    title: document.title,
    svgRadius: document.querySelector('.aps-init-ring circle')?.getAttribute('r') ?? null,
    hasLoginForm: !!document.querySelector('form, input[type="email"], input[type="password"]'),
  }));

  const hostsToImport = [
    ['vendor-react', './frontend/vendor/react-runtime.js', 'createRoot'],
    ['intracom', './frontend/apps/Intracom/ui/generated/intracom-react-host.js', 'mountIntracomReactHost'],
    ['fueltrack', './frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.js', 'mountFuelTrackReactHost'],
    ['tradelink', './frontend/apps/TradeLink/ui/generated/tradelink-react-host.js', 'mountTradeLinkReactHost'],
    ['global-search', './frontend/apps/CrmShell/ui/generated/global-search-react-host.js', 'mountGlobalSearchReactHost'],
    ['frt-dashboard', './frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js', 'mountFundTrackerReactOverview'],
    ['frt-wizard', './frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-wizard.js', 'mountFundTrackerReactRequestWizard'],
    ['board-inline', './frontend/board/inline/ui/generated/board-inline-react-host.js', 'mountBoardInlineReact'],
    ['board-rich', './frontend/board/collaboration/ui/generated/board-update-rich-host.js', 'mountBoardUpdateRichEditor'],
    ['timetracker', './frontend/apps/TimeTracker/ui/generated/timetracker-react-host.js', 'mountTimeTrackerReactHost'],
    ['chatroom', './frontend/apps/Chatroom/ui/generated/chatroom-react-host.js', 'mountChatroomReactHost'],
    ['order-intake', './frontend/apps/OrderIntake/ui/generated/order-intake-react-host.js', 'mountOrderIntakeHost'],
    ['material-sourcing', './frontend/apps/MaterialSourcing/ui/generated/material-registry-react-host.js', 'mountMaterialRegistryHost'],
    ['project-leads', './frontend/apps/ProjectLeads/generated/project-leads-react-host.js', 'createProjectLeadsHost'],
  ];

  const hostResults = await page.evaluate(async (targets) => {
    const out = [];
    for (const [name, relPath, expectedExport] of targets) {
      const mod = await import(new URL(relPath, window.location.href).href);
      out.push({
        name,
        hasExport: typeof mod[expectedExport] === 'function',
        exportKeys: Object.keys(mod).slice(0, 6),
      });
    }
    return out;
  }, hostsToImport);

  const hookMountResult = await page.evaluate(async () => {
    const rt = await import(new URL('./frontend/vendor/react-runtime.js', window.location.href).href);
    const { createElement, createRoot, useState, useEffect } = rt;
    const host = document.createElement('div');
    host.id = 'audit-react-probe';
    document.body.appendChild(host);
    function Probe() {
      const [status, setStatus] = useState('initial');
      useEffect(() => {
        setStatus('hooks-verified');
      }, []);
      return createElement('span', { 'data-probe-status': status }, status);
    }
    const root = createRoot(host);
    root.render(createElement(Probe));
    await new Promise((r) => setTimeout(r, 50));
    const rendered = host.querySelector('[data-probe-status]')?.getAttribute('data-probe-status') ?? null;
    root.unmount();
    host.remove();
    return rendered;
  });

  assert.equal(startupState.state, 'UNAUTHENTICATED', 'Unexpected startup state: ' + startupState.state);
  assert.equal(failedLocalRequests.length, 0, 'Failed local requests: ' + failedLocalRequests.join(', '));
  assert.equal(pageErrors.length, 0, 'Page errors: ' + pageErrors.join('; '));
  assert.equal(consoleErrors.length, 0, 'Console errors: ' + consoleErrors.join('; '));
  for (const r of hostResults) {
    assert.equal(r.hasExport, true, `Micro-host ${r.name} missing expected export`);
  }
  assert.equal(hookMountResult, 'hooks-verified', 'React hooks probe failed: ' + hookMountResult);
  assert.equal(
    reactRuntimeFetchCount,
    1,
    'Shared react-runtime.js should be fetched exactly once across all 13 React micro-hosts',
  );

  console.log(
    JSON.stringify(
      {
        status: 'PASS',
        startupState,
        hostsVerified: hostResults.length,
        hookMountResult,
        reactRuntimeFetches: reactRuntimeFetchCount,
        totalLocalRequests,
        pageErrors: pageErrors.length,
        consoleErrors: consoleErrors.length,
        failedLocalRequests: failedLocalRequests.length,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
  server.close();
}
