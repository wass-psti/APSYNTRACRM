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
// CP-FRT-REQUEST-CONTROLS-02A: the WAO pass runs against a database without the update.
const controls = { WAO: new Map(), WASS: new Map(), PSTI: new Map() };
for (const { code } of companies) for (const [n, title] of [[0, code + ' Disposable Request'], [7, 'Wrong request'], [8, 'Liquidated request']])
  controls[code].set(n ? requests[code].id.slice(0, -2) + requests[code].id.at(-1) + n : requests[code].id, { title, voucher: 'DV-' + code + '-000' + (n || 1), archived: false, released: n === 8 });
for (let n = 0; n < 130; n++) controls.PSTI.set('44444444-4444-4444-8444-' + String(n).padStart(12, '0'), { title: 'Older request ' + n, voucher: 'DV-PSTI-1' + String(n).padStart(3, '0'), archived: false, released: false });
const registerRow = (code, id, row) => ({ ...requests[code], id, title: row.title, voucher_no: row.voucher, approval_stage: 'pending_finance_approval',
  amount: '100.00', requestor_name: 'Test Requestor', on_behalf_of: null, is_own: false, attachment_count: 0, deadline_at: null,
  delete_block: row.released ? 'FUNDS_RELEASED' : null, can_edit_own: false, can_archive: true });
const writes = [];
const requestControls = {
  frt_register_page: args => { const rows = [...controls[args.p_company]].filter(([, row]) => !row.archived);
    return { company_code: args.p_company, matching: rows.length, rows: rows.slice(0, args.p_limit).map(([id, row]) => registerRow(args.p_company, id, row)),
      totals: { requested: '300.00', completed: '0', in_progress: '0', blocked: '0', pending_liquidation: '0', blocked_count: 0,
        archived_count: controls[args.p_company].size - rows.length } }; },
  frt_archive_page: args => [...controls[args.p_company]].filter(([, row]) => row.archived).map(([id, row]) => ({ request_id: id, voucher_no: row.voucher,
    title: row.title, status: 'DONE', liquidation_status: 'APPROVED', date_needed: '2026-12-16', created_at: '2026-12-01T00:00:00Z', archived_at: '2026-12-17T00:00:00Z',
    amount: '100.00', archived_by: 'Test Finance', delete_block: row.released ? 'FUNDS_RELEASED' : null })),
  frt_delete_request: args => { const store = Object.values(controls).find(rows => rows.has(args.p_request_id)), voucher = store.get(args.p_request_id).voucher;
    store.delete(args.p_request_id); return { ok: true, requestId: args.p_request_id, voucher, objectPaths: [] }; },
  frt_archive_request: args => { Object.values(controls).find(rows => rows.has(args.p_request_id)).get(args.p_request_id).archived = true;
    return { ok: true, requestId: args.p_request_id, archivedAt: '2026-12-17T00:00:00Z' }; },
  frt_bulk_import_requests: args => { args.p_rows.forEach((row, index) => controls[row.company].set(requests[row.company].id.slice(0, -2) + '9' + index,
    { title: 'Imported request', voucher: 'DV-' + row.company + '-009' + index })); return { ok: true, imported: args.p_rows.length, created: [] }; },
  frt_opex_analytics: args => ({ company_code: args.p_company, from: args.p_from, to: args.p_to, request_count: 1, requested_total: '300.00', spent_total: '100.00',
    top_categories: [], monthly_trend: [{ month: '2026-12', requested_amount: '300.00', spent_amount: '100.00' }],
    departments: [{ department: 'Engineering', request_count: 3, requested_amount: '300.00', spent_amount: '100.00' }] }),
};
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
    const presentationRequests = [];
    let blockPresentation = false;
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin) {
        if (url.pathname === '/frontend/fund-tracker-presentation.js') {
          presentationRequests.push(calls.includes('native_fund_tracker_context'));
          if (blockPresentation) return route.abort();
        }
        return route.continue();
      }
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
        frt_board_list_page_safe: { rows: requests[args.p_company] ? [{ ...requests[args.p_company], created_at: '2026-12-16T12:00:00.000Z' }] : [], totalCount: requests[args.p_company] ? 1 : 0, hasMore: false, nextCursor: null },
        frt_board_list_safe: requests[args.p_company] ? [requests[args.p_company]] : [],
        frt_restricted_request_detail: Object.values(requests).find(row => row.id === args.p_request_id) || (controls.PSTI.has(args.p_request_id)
          ? { ...requests.PSTI, id: args.p_request_id, title: controls.PSTI.get(args.p_request_id).title, voucher_no: controls.PSTI.get(args.p_request_id).voucher } : undefined),
      };
      if (requestControls[rpc]) {
        if (code === 'WAO') return route.fulfill({ status: 404, headers, contentType: 'application/json',
          body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.' + rpc + ' in the schema cache' }) });
        if (/delete|archive_request|import/.test(rpc)) writes.push([rpc, args]);
        return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(requestControls[rpc](args)) });
      }
      const value = url.pathname === '/auth/v1/user' ? { id: userId, email } : values[rpc] ?? false;
      return route.fulfill({ status: isEntryBoardRead(rpc,args) ? 503 : 200,
        headers, contentType: 'application/json', body: JSON.stringify(value) });
    });

    if (code === 'WAO') {
      await page.goto(origin + '/#/overview', { waitUntil: 'networkidle' });
      await page.locator('.topbar').waitFor({ timeout: 15000 });
      assert.deepEqual(presentationRequests, [], 'Overview must not fetch Fund Tracker presentation');
      blockPresentation = true;
      await page.goto(origin + '/#/fund-tracker?company=WAO');
      await page.getByText('The Fund Tracker interface is unavailable. Reload this page to retry.', { exact: true }).waitFor();
      assert.deepEqual(presentationRequests, [true], 'same-session route import follows signed context');
      blockPresentation = false;
      await page.reload();
      await page.locator('[data-action="frt-finance-detail"][data-request-id="' + requests.WAO.id + '"]').first().waitFor();
      assert.ok(presentationRequests.length >= 2 && presentationRequests.every(Boolean), 'page reload recovers a failed module fetch');
      assert.deepEqual(errors, []);
    }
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
      presentationRequests.length = 0;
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
      assert.ok(presentationRequests.length > 0 && presentationRequests.every(Boolean),
        code + ' ' + entry + ': presentation loads only after the existing native context read');
      if (entry !== 'app') {
        assert.ok(calls.includes('frt_restricted_request_detail'), code + ' ' + entry);
        assert.ok(page.url().endsWith(record), 'saved route must canonicalize');
      }
      assert.deepEqual(legacyEntryCalls, [], code + ' ' + entry);
      assert.deepEqual(errors, []);
      console.log(code, entry, 'PASS, no legacy Fund Tracker or board-catalog RPCs');
    }
    if (code === 'WASS') {
      const openTracker = async () => { await page.goto(origin + '/#/fund-tracker?company=WASS&in=WASS'); await page.reload({ waitUntil: 'domcontentloaded' });
        await page.locator('[data-frt-solid-registry]').waitFor({ timeout: 15000 });
        await page.waitForLoadState('networkidle'); };
      const menu = async (title, label) => { const row = page.locator('tr[data-frt-solid-request]', { hasText: title });
        await row.locator('.frt-ref-more summary').click(); return row.locator('.frt-ref-more-menu button', { hasText: label }); };
      const dialog = page.locator('.modal-backdrop .modal');
      await openTracker();
      await page.getByRole('button', { name: 'New Fund Request', exact: true }).click();
      const wizard = page.getByRole('dialog', { name: 'New Fund Request', exact: true });
      await wizard.locator('[data-frt-step="1"]:not([hidden])').waitFor({ timeout: 15000 });
      await wizard.getByRole('button', { name: 'Continue' }).click();
      await wizard.locator('[data-frt-step="2"]:not([hidden])').waitFor();
      await wizard.getByRole('button', { name: 'Cancel', exact: true }).click();
      await wizard.waitFor({ state: 'detached' });
      assert.equal(writes.length, 0, 'closing the request wizard must not write');
      assert.equal(await (await menu('Liquidated request', 'Delete Request')).isDisabled(), true, 'released requests cannot be deleted');
      await page.keyboard.press('Escape');
      await openTracker();
      await (await menu('Wrong request', 'Delete Request')).click();
      await dialog.getByRole('button', { name: 'Delete permanently' }).click();
      assert.equal(writes.length, 0, 'a reason is required before anything is sent');
      await dialog.getByLabel('Reason').fill('Wrong amount');
      await dialog.getByRole('button', { name: 'Delete permanently' }).click();
      await page.locator('tr[data-frt-solid-request]', { hasText: 'Wrong request' }).waitFor({ state: 'detached', timeout: 15000 });
      assert.deepEqual(writes.map(([rpc, args]) => [rpc, args.p_reason]), [['frt_delete_request', 'Wrong amount']]);
      await (await menu('Liquidated request', 'Archive Request')).click();
      await dialog.getByRole('button', { name: 'Archive Request' }).click();
      await page.locator('tr[data-frt-solid-request]', { hasText: 'Liquidated request' }).waitFor({ state: 'detached', timeout: 15000 });
      await dialog.waitFor({ state: 'detached' });
      await page.getByRole('button', { name: 'Archive Storage' }).click();
      await dialog.getByText('Test Finance').waitFor();
      // The shared search enhancer must not add a second icon to Archive Storage.
      assert.equal(await dialog.locator('.frt-archive-search svg').count(), 1);
      assert.equal(await dialog.getByRole('button', { name: /^Permanently remove/ }).isDisabled(), true);
      assert.equal(await dialog.getByRole('button', { name: /^Restore/ }).isEnabled(), true);
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await page.getByRole('button', { name: 'Bulk Import' }).click();
      const upload = row => page.setInputFiles('[data-frt-import-file]', { name: 'requests.csv', mimeType: 'text/csv', buffer: Buffer.from(
        'Company,Fund Source,Category,Amount,Date Needed,Department,Description,Recipient Bank,Account Name,Account Number,Order Intake No\n' + row) });
      await upload('WASS,Cash in Bank - BPI,Snacks,50,12/20/2026,Engineering,Synthetic,BPI,Test Payee,0012345,');
      await dialog.getByText('1 of 1 rows need fixing.').waitFor();
      assert.equal(await dialog.getByRole('button', { name: 'Import 0 Requests' }).isDisabled(), true);
      await upload('WASS,Cash in Bank - BPI,Freight In,50,12/20/2026,Engineering,Synthetic,BPI,Test Payee,0012345,');
      await dialog.getByRole('button', { name: 'Import 1 Request' }).click();
      await page.locator('tr[data-frt-solid-request]', { hasText: 'Imported request' }).waitFor({ timeout: 15000 });
      const sent = writes.at(-1)[1];
      assert.equal(sent.p_rows[0].recipientAccount, '0012345');
      assert.equal(sent.p_rows[0].fundSource, 'CASH IN BANK – WASS – BPI');
      await dialog.waitFor({ state: 'detached' });
      await page.goto(origin + '/#/fund-tracker?view=opex&company=WASS');
      await page.getByRole('rowheader', { name: 'Engineering' }).waitFor({ timeout: 15000 });
      await page.getByLabel('Filed from').fill('2026-12-01');
      await page.getByLabel('Filed to').fill('2026-12-31');
      const ranged = page.waitForRequest(request => request.url().endsWith('/frt_opex_analytics') && request.postDataJSON()?.p_from === '2026-12-01');
      await page.getByRole('button', { name: 'Apply', exact: true }).click();
      await ranged;
      await page.getByLabel('Filed from').waitFor();
      // PSTI holds more than one page; its rows must stay usable from the all-companies list.
      await page.goto(origin + '/#/fund-tracker?company=WASS');
      const more = page.getByRole('button', { name: 'Load More' });
      await more.waitFor({ timeout: 15000 });
      await more.click();
      await more.waitFor({ state: 'detached', timeout: 15000 });
      await page.goto(origin + '/#/fund-tracker?company=WASS&in=PSTI&page=5');
      await page.locator('tr[data-frt-solid-request]', { hasText: 'Older request 125' }).getByRole('button', { name: 'Older request 125', exact: true }).click();
      await page.locator('[data-frt-detail-root]').getByText('Older request 125', { exact: true }).first().waitFor({ timeout: 15000 });
      assert.deepEqual(errors, []);
      console.log('WASS delete, archive, recover list, bulk import, OPEX range and long company list PASS');
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
