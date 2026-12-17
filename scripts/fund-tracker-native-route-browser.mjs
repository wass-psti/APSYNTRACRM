/** Full CRM shell with a disposable signed API fixture; no requests reach a live service. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const userId = '11111111-1111-4111-8111-111111111111';
const workspaceId = '00000000-0000-4000-8000-000000000001';
const email = 'fund-tester@example.invalid';
const role = 'FINANCE_APPROVER';
const companies = ['WAO', 'WASS', 'PSTI'].map(code => ({ code, name: code + ' Test Company' }));
const requests = Object.fromEntries(companies.map(({ code }, index) => [code, {
  id: '33333333-3333-4333-8333-00000000000' + index,
  title: code + ' Disposable Request',
  voucher_no: 'DV-' + code + '-0001',
  company_code: code, workspace_id: workspaceId,
  date_needed: '2026-12-16', status: 'PENDING_APPROVAL', filing_status: 'NOT_FILED',
  liquidation_status: 'NOT_SUBMITTED', finance_approved_at: null, transfer_confirmed_at: null,
  workflow: ['approve','approve/revoke','reject','transfer','transfer/revoke','close','archive','liquidation/approve'].map(code => ({
    code, eligible: code === 'approve', authority: 'SERVER_ROLE_AND_LIFECYCLE_PREVIEW_ONLY',
  })),
  closed_at: null, archived_at: null, liquidation_settled: false,
  liquidation_balance: { requested_amount: '100.00', cumulative_spent_amount: '0.00',
    remaining_amount: '100.00', submission_count: 0, settled: false },
}]));
const source = resolve('.');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
  const file = resolve(source, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(source + sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    if (!statSync(file).isFile()) throw Error('not a file');
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
});
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN });
try {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const boardRpc = /^(native_application_board_context|work_board_access|wm_(?:list_boards|get_board.*|board_access))$/;
  // Unified notifications independently read TimeTracker at startup. It is not
  // an app-entry fallback, and must continue while Fund Tracker's calls are blocked.
  const isEntryBoardRead = (rpc, args) => boardRpc.test(rpc || '') &&
    !(rpc === 'native_application_board_context' && args.p_module_id === 'time-tracker');
  for (const { code } of companies) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.addInitScript(({ userId, email }) => {
      localStorage.setItem('apsyntra.crm.auth.v1', JSON.stringify({
        access_token: 'disposable-signed-access', refresh_token: 'disposable-signed-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: userId, email },
      }));
    }, { userId, email });
    const calls = [];
    const legacyEntryCalls = [];
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (!url.hostname.endsWith('.supabase.co')) return route.abort();
      const headers = { 'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'apikey,authorization,content-type,x-client-info' };
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];
      const args = rpc ? request.postDataJSON() || {} : {};
      if (rpc) calls.push(rpc);
      if (isEntryBoardRead(rpc, args)) legacyEntryCalls.push(rpc);
      const values = {
        wm_auth_access_context: { user_id: userId, workspace_id: workspaceId,
          profile: { id: userId, status: 'active', platform_role: 'member', email } },
        native_fund_tracker_context: { contract: 'native-app-context-v1',
          moduleId: 'fund-released-tracker', userId, workspaceId, role },
        frt_bootstrap: { membership: { user_id: userId, workspace_id: workspaceId,
          enabled: true, status: 'active', role }, companies },
        frt_board_dashboard_safe: { total_requests: 1, pending: 1, in_progress: 0,
          completed: 0, pending_liquidation_count: 0 },
        frt_register_page: requests[args.p_company] ? {
          company_code: args.p_company, matching: 1,
          rows: [{ ...requests[args.p_company], amount: '100.00', requestor_name: 'Test User',
            on_behalf_of: null, attachment_count: 0, deadline_at: null, delete_block: null,
            is_own: false, can_archive: false }],
          totals: { requested: '100.00', completed: '0', in_progress: '0', blocked: '0',
            pending_liquidation: '0', blocked_count: 0, archived_count: 0 },
        } : null,
        frt_liquidation_aging_company: [],
        frt_board_list_safe: requests[args.p_company] ? [requests[args.p_company]] : [],
        frt_board_list_page_safe: { rows: requests[args.p_company] ? [{ ...requests[args.p_company], created_at: '2026-12-16T12:00:00.000Z' }] : [], totalCount: requests[args.p_company] ? 1 : 0, hasMore: false, nextCursor: null },
        frt_restricted_request_detail: Object.values(requests).find(row => row.id === args.p_request_id),
      };
      const value = url.pathname === '/auth/v1/user' ? { id: userId, email } : values[rpc] ?? false;
      return route.fulfill({ status: isEntryBoardRead(rpc,args) ? 503 : 200,
        headers, contentType: 'application/json', body: JSON.stringify(value) });
    });

    const record = '#/fund-tracker/record/' + code + '/' + requests[code].id;
    const entryPaths = [
      ['app', '#/fund-tracker?company=' + code],
      ['saved request', record],
      ['legacy bookmark redirect', '#/boards/f36da8fe-8d9d-4629-9938-12533cb3ca39/finance/record/' +
        code + '/' + requests[code].id],
    ];
    for (const [entry, hash] of entryPaths) {
      calls.length = 0;
      legacyEntryCalls.length = 0;
      // Reload so each entry exercises real cold startup, not just a hash change.
      await page.goto(origin + '/' + hash, { waitUntil: 'domcontentloaded' });
      await page.reload({ waitUntil: 'domcontentloaded' });
      try {
        if (entry === 'app') {
          const selected = page.locator('[data-frt-company-banner] [data-action="frt-finance-company"][aria-pressed="true"][data-code="' + code + '"]');
          await selected.waitFor({ state: 'attached', timeout: 15000 });
          assert.equal(await selected.getAttribute('title'), code + ' Test Company');
          await page.locator('[data-action="frt-finance-detail"][data-request-id="' + requests[code].id + '"]')
            .filter({ hasText: code + ' Disposable Request' }).first().waitFor({ timeout: 15000 });
        } else await page.locator('[data-frt-detail-root]').getByText(code + ' Disposable Request', { exact: true }).first().waitFor({ timeout: 15000 });
      } catch (error) {
        throw Error(JSON.stringify({ entry, code, calls, errors,
          body: (await page.locator('body').innerText()).slice(-2200) }), { cause: error });
      }
      assert.ok(calls.includes('native_fund_tracker_context'), code + ' ' + entry);
      if (entry !== 'app') {
        assert.ok(calls.includes('frt_restricted_request_detail'), code + ' ' + entry);
        assert.ok(page.url().endsWith(record), 'saved route must canonicalize');
      }
      assert.deepEqual(legacyEntryCalls, [], code + ' ' + entry);
      assert.deepEqual(errors, []);
      console.log(code, entry, 'PASS, no legacy Fund Tracker or board-catalog RPCs');
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
