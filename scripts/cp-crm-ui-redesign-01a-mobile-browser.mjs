/** Test the rendered mobile directory without a session or any network access. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const html = `<!doctype html><html lang="en">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">
  <div id="app"><div class="shell">
    <aside class="aps-sidebar">
      <span class="workspace-name">Operations</span>
      <nav aria-label="Primary">
        <a class="nav-link" href="#/time-tracker">TimeTracker</a>
        <a class="nav-link" href="#/orders">Order Intake</a>
        <a class="nav-link" href="#/inventory">Inventory</a>
        <a class="nav-link" href="#/planning">Planning</a>
      </nav>
      <div class="sidebar-recent-list">
        <a class="sidebar-recent-link" href="#/boards/orders">Order processing</a>
      </div>
    </aside>
    <main class="main"></main>
  </div></div>
  <script type="module" src="/frontend/mobile-home.js"></script>
</html>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
try {
  for (const width of [320, 390, 768]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
      const assets = ['/frontend/mobile-home.js','/frontend/lucide-icons.js','/frontend/apsyntra-styles.bundle.css'];
      if (assets.includes(pathname)) return route.fulfill({ path: '.' + pathname });
      return route.abort();
    });
    await page.goto('https://workspace.test/#/overview');
    assert.equal(await page.locator('.apsm-home').count(), 0);
    await page.setViewportSize({ width, height: 800 });
    const search = page.locator('[data-apsm-search]');
    const status = page.locator('.apsm-result-status');
    const cards = page.locator('.apsm-carousel');
    const star = page.locator('.apsm-list-star[data-apsm-favorite="#/planning"]');
    for (const theme of ['light', 'dark']) {
      await page.evaluate(value => { document.documentElement.dataset.apsMondayTheme = value; }, theme);
      await page.locator('[data-apsm-scope="all"]').click();
      const columns = await cards.evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
      assert.equal(columns, width >= 600 ? 3 : 2);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await search.fill('order');
      assert.equal(await status.textContent(), '2 results');
      assert.equal(await cards.isVisible(), false);
      await page.evaluate(() => {
        const input = document.activeElement;
        input.setSelectionRange(1, 3);
        document.getElementById('app').dispatchEvent(new CustomEvent('apsm-clock-snapshot', {
          detail: { status: 'idle', writeReady: true },
        }));
      });
      await page.waitForSelector('.apsm-clock-card[data-status="idle"]');
      assert.deepEqual(await search.evaluate(input => [input === document.activeElement, input.selectionStart, input.selectionEnd]), [true, 1, 3]);
      await page.locator('[data-apsm-scope="boards"]').click();
      assert.equal(await status.textContent(), '1 result');
      assert.equal(await page.locator('.apsm-applications').isVisible(), false);
      await search.fill('unknown');
      assert.ok(await page.locator('[data-apsm-no-results]').isVisible());
      await search.press('Escape');
      assert.equal(await search.inputValue(), '');
      await search.fill('order');
      await page.locator('[data-apsm-clear]').click();
      assert.ok(await search.evaluate(input => document.activeElement === input));
      await page.locator('[data-apsm-scope="apps"]').click();
      assert.equal(await status.textContent(), '4 results');
      await star.focus();
      const pressed = await star.getAttribute('aria-pressed');
      await star.press('Space');
      assert.notEqual(await star.getAttribute('aria-pressed'), pressed);
      assert.ok(await star.evaluate(button => button === document.activeElement));
      console.log('PASS mobile directory', width, theme);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForSelector('.apsm-home', { state: 'detached' });
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
