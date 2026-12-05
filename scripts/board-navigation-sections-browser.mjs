/** Isolated Chromium acceptance for CP-CRM-BOARD-NAV-01A. */
import {createServer} from 'node:http';
import {readFileSync, existsSync} from 'node:fs';
import {resolve, extname} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const root = resolve(import.meta.dirname, '..');
const allowed = new Set([
  '/frontend/tests/fixtures/board-navigation-sections.html',
  '/frontend/board-navigation-sections.js',
  '/frontend/lucide-icons.js',
  '/frontend/board-navigation-sections.css'
]);
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
  if (!allowed.has(pathname)) {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  const file = resolve(root, '.' + pathname);
  if (!existsSync(file)) {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  response.setHeader('Content-Type', extname(file) === '.js' ? 'text/javascript; charset=utf-8' :
    extname(file) === '.css' ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8');
  response.end(readFileSync(file));
});

async function run() {
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const base = 'http://127.0.0.1:' + server.address().port;
  const launchOptions = {headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']};
  if (process.env.CHROME_BIN) launchOptions.executablePath = process.env.CHROME_BIN;
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 850}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/frontend/tests/fixtures/board-navigation-sections.html');
    await page.evaluate(() => window.boardNavReady);
    assert.equal(await page.locator('.board-nav-item-row').count(), 3);
    assert.equal(await page.locator('[data-board-nav-ungrouped] .board-nav-item-row').count(), 3);
    const originalRoutes = await page.locator('a.sidebar-recent-link').evaluateAll(links => links.map(link => link.getAttribute('href')).sort());

    await page.locator('[data-board-nav-action="create"]').click();
    await page.locator('[data-board-nav-create-form] input').fill('Operations');
    await page.locator('[data-board-nav-create-form] button[type="submit"]').click();
    const section = page.locator('.board-nav-group[data-section-id]').filter({hasText: 'Operations'});
    const sectionId = await section.getAttribute('data-section-id');
    assert.ok(sectionId);

    await page.locator('[data-board-id="44444444-4444-4444-8444-444444444444"] .board-nav-move-menu summary').click();
    await page.locator('[data-board-nav-move-target="' + sectionId + '"]').click();
    assert.equal(await section.locator('.board-nav-item-row').count(), 1);

    // Desktop pointer drag moves a board link into an existing section.
    const alphaHandle = page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] .board-nav-board-handle');
    const betaRow = page.locator('[data-board-id="44444444-4444-4444-8444-444444444444"]');
    const alphaBox = await alphaHandle.boundingBox();
    const betaBox = await betaRow.boundingBox();
    await page.mouse.move(alphaBox.x + alphaBox.width / 2, alphaBox.y + alphaBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(betaBox.x + betaBox.width / 2, betaBox.y + betaBox.height / 2, {steps: 6});
    await page.mouse.up();
    assert.equal(await section.locator('.board-nav-item-row').count(), 2);
    await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] .board-nav-move-menu summary').click();
    await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] [data-board-nav-move-target=""]').click();
    assert.equal(await section.locator('.board-nav-item-row').count(), 1);

    await section.locator('.board-nav-section-menu summary').click();
    await section.locator('[data-board-nav-action="rename"]').click();
    await section.locator('[data-board-nav-rename-form] input').fill('Operations Team');
    await section.locator('[data-board-nav-rename-form] button[type="submit"]').click();
    assert.equal(await section.locator('.board-nav-section-name').textContent(), 'Operations Team');

    await section.locator('.board-nav-section-menu summary').click();
    await section.locator('[data-board-nav-color]').evaluate(input => {
      input.value = '#e05252';
      input.dispatchEvent(new Event('change', {bubbles: true}));
    });
    assert.equal((await page.locator('style[data-board-navigation-colors]').textContent()).includes('#E05252'), true);
    await page.evaluate(() => document.documentElement.setAttribute('data-aps-monday-theme', 'dark'));
    const darkMenuBackground = await section.locator('.board-nav-section-menu-items')
      .evaluate(node => getComputedStyle(node).backgroundColor);
    assert.equal(darkMenuBackground, 'rgb(30, 41, 59)', 'section actions must remain legible in dark theme');
    await page.evaluate(() => document.documentElement.setAttribute('data-aps-monday-theme', 'light'));

    await section.locator('[data-board-nav-action="collapse"]').click();
    assert.equal(await section.locator('[data-board-nav-items]').isHidden(), true);
    await section.locator('[data-board-nav-action="collapse"]').click();
    assert.equal(await section.locator('[data-board-nav-items]').isVisible(), true);

    await page.locator('[data-board-nav-action="create"]').click();
    await page.locator('[data-board-nav-create-form] input').fill('Temporary');
    await page.locator('[data-board-nav-create-form] button[type="submit"]').click();
    const temporary = page.locator('.board-nav-group[data-section-id]').filter({hasText: 'Temporary'});
    const temporaryId = await temporary.getAttribute('data-section-id');
    const sectionHandle = section.locator('[data-board-nav-section-handle]');
    const temporaryHandle = temporary.locator('[data-board-nav-section-handle]');
    const sectionBox = await sectionHandle.boundingBox();
    const temporaryBox = await temporaryHandle.boundingBox();
    await page.mouse.move(sectionBox.x + sectionBox.width / 2, sectionBox.y + sectionBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(temporaryBox.x + temporaryBox.width / 2,
      temporaryBox.y + temporaryBox.height - 2, {steps: 6});
    await page.mouse.up();
    assert.equal(await page.locator('.board-nav-group[data-section-id]').first().getAttribute('data-section-id'), temporaryId);
    await section.locator('[data-board-nav-section-handle]').press('Alt+ArrowUp');
    assert.equal(await page.locator('.board-nav-group[data-section-id]').first().getAttribute('data-section-id'), sectionId);

    await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link').focus();
    await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link').press('Alt+ArrowUp');
    const orderedIds = await page.locator('[data-board-nav-ungrouped] .board-nav-item-row').evaluateAll(rows => rows.map(row => row.dataset.boardId));
    assert.deepEqual(orderedIds, [
      '33333333-3333-4333-8333-333333333333',
      '55555555-5555-4555-8555-555555555555'
    ]);

    await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link').press('Alt+Shift+ArrowRight');
    assert.equal(await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"]').evaluate(row => row.closest('.board-nav-group').dataset.sectionId), sectionId);

    await page.locator('[data-board-id="55555555-5555-4555-8555-555555555555"] .board-nav-move-menu summary').click();
    await page.locator('[data-board-nav-move-target="' + temporaryId + '"]').click();
    await temporary.locator('.board-nav-section-menu summary').click();
    await temporary.locator('[data-board-nav-action="delete"]').click();
    assert.equal(await page.locator('.board-nav-group[data-section-id]').count(), 1);
    assert.equal(await page.locator('[data-board-nav-ungrouped] .board-nav-item-row').count(), 1);
    assert.equal(await page.locator('.board-nav-item-row').count(), 3, 'deleting a section must preserve all board links');

    await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link').press('Alt+Shift+ArrowLeft');
    await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link').press('Alt+ArrowUp');
    await page.setViewportSize({width: 390, height: 844});
    await page.locator('.shell').evaluate(node => node.classList.add('sidebar-mobile-open'));
    await page.evaluate(() => {
      const handle = document.querySelector('[data-board-id="55555555-5555-4555-8555-555555555555"] .board-nav-board-handle');
      const target = document.querySelector('[data-board-id="33333333-3333-4333-8333-333333333333"]');
      const from = handle.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      const pointer = (type, x, y) => new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch',
        button: 0, clientX: x, clientY: y
      });
      handle.dispatchEvent(pointer('pointerdown', from.x + from.width / 2, from.y + from.height / 2));
      handle.dispatchEvent(pointer('pointermove', to.x + 2, to.y + 2));
      handle.dispatchEvent(pointer('pointerup', to.x + 2, to.y + 2));
    });
    const afterTouch = await page.locator('[data-board-nav-ungrouped] .board-nav-item-row').evaluateAll(rows => rows.map(row => row.dataset.boardId));
    assert.deepEqual(afterTouch, [
      '55555555-5555-4555-8555-555555555555',
      '33333333-3333-4333-8333-333333333333'
    ]);

    await page.evaluate(() => window.boardNav.flush());
    await page.reload();
    await page.evaluate(() => window.boardNavReady);
    assert.equal(await page.locator('.board-nav-group[data-section-id]').count(), 1);
    assert.equal(await page.locator('.board-nav-section-name').textContent(), 'Operations Team');
    assert.equal(await page.locator('[data-board-id="33333333-3333-4333-8333-333333333333"]').count(), 1);
    assert.equal(await page.locator('[data-board-id="44444444-4444-4444-8444-444444444444"]').count(), 1);
    const restoredRoutes = await page.locator('a.sidebar-recent-link').evaluateAll(links => links.map(link => link.getAttribute('href')).sort());
    assert.deepEqual(restoredRoutes, originalRoutes, 'all existing board routes must remain unchanged');
    assert.deepEqual(errors, []);

    // Reuse the same origin and browser context to verify workspace/user key isolation.
    await page.goto(base + '/frontend/tests/fixtures/board-navigation-sections.html?scope=99999999-9999-4999-8999-999999999999:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    await page.evaluate(() => window.boardNavReady);
    assert.equal(await page.locator('.board-nav-group[data-section-id]').count(), 0,
      'another user/workspace scope must not inherit the first layout');
    assert.equal(await page.locator('.board-nav-item-row').count(), 3);
    console.log('BOARD_NAV_BROWSER_PASS: create, rename, delete, color, collapse, move, reorder, touch, persistence and scope isolation');
  } finally {
    await browser.close();
    await new Promise(resolveClose => server.close(resolveClose));
  }
}

run().catch(error => {
  console.error('BOARD_NAV_BROWSER_FAILED:', error);
  process.exitCode = 1;
});
