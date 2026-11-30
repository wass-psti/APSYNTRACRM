import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = String(process.argv[2] || 'http://127.0.0.1:8791').replace(/\/+$/, '');
const executablePath = process.env.CHROME_BIN;
assert.ok(executablePath, 'CHROME_BIN must point to an installed Chromium browser');

const browser = await chromium.launch({
  headless: true,
  executablePath,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const viewports = [
    { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
    { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ];

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.deviceScaleFactor,
      isMobile: viewport.isMobile,
      hasTouch: viewport.hasTouch,
    });
    const page = await context.newPage();
    const response = await page.goto(base + '/APSYNTRACRM/', { waitUntil: 'domcontentloaded' });
    assert.equal(response?.status(), 200, viewport.name + ' CRM entry must return HTTP 200');
    await page.locator('input[type="email"]').waitFor({ state: 'visible', timeout: 15000 });

    const layout = await page.evaluate(() => ({
      title: document.title,
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body?.scrollWidth ?? document.documentElement.scrollWidth,
      viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
      signInVisible: Array.from(document.querySelectorAll('button'))
        .some(button => /sign in to workspace/i.test(button.textContent ?? '')),
    }));

    assert.equal(layout.title, 'APSYNTRA CRM — Workspace');
    assert.match(layout.viewportMeta, /width=device-width/i);
    assert.ok(layout.documentWidth <= layout.viewportWidth + 1,
      viewport.name + ' CRM document has horizontal overflow: ' + JSON.stringify(layout));
    assert.ok(layout.bodyWidth <= layout.viewportWidth + 1,
      viewport.name + ' CRM body has horizontal overflow: ' + JSON.stringify(layout));
    assert.ok(layout.signInVisible, viewport.name + ' sign-in action must remain visible');

    console.log('PASS ' + viewport.name + ' CRM entry ' +
      viewport.width + 'x' + viewport.height + ', document width ' + layout.documentWidth);
    await context.close();
  }

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const paseo = await mobile.newPage();
  const response = await paseo.goto(base + '/APSYNTRACRM/paseo/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Mobile Paseo entry must return HTTP 200');
  const paseoLayout = await paseo.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
  }));
  assert.match(paseoLayout.viewportMeta, /width=device-width/i);
  assert.ok(paseoLayout.documentWidth <= paseoLayout.viewportWidth + 1,
    'Mobile Paseo entry has horizontal overflow: ' + JSON.stringify(paseoLayout));
  console.log('PASS mobile Paseo entry 390x844, document width ' + paseoLayout.documentWidth);
  await mobile.close();
} finally {
  await browser.close();
}
