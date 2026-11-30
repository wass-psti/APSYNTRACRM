import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const pagesBase = (process.env.PAGES_BASE || 'https://wass-psti.github.io').replace(/\/+$/, '');
const appPath = '/APSYNTRACRM';
const executablePath = process.env.CHROME_BIN;
assert.ok(executablePath, 'CHROME_BIN must point to an installed Chromium browser');

const expectedFiles = [
  { url: appPath + '/', file: 'index.html' },
  { url: appPath + '/frontend/app.js', file: 'frontend/app.js' },
  { url: appPath + '/service-worker.js', file: 'service-worker.js' },
];

async function responseBytes(url) {
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return { status: response.status, bytes: null };
    return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()) };
  } catch {
    return { status: 0, bytes: null };
  }
}

async function waitForPublishedRelease() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const results = await Promise.all(expectedFiles.map(async item => {
      const url = pagesBase + item.url + (item.url.includes('?') ? '&' : '?') +
        '__cf_retirement=' + Date.now() + '-' + attempt;
      const actual = await responseBytes(url);
      const expected = readFileSync(item.file);
      return {
        file: item.file,
        status: actual.status,
        matches: actual.status === 200 && Boolean(actual.bytes) && actual.bytes.equals(expected),
      };
    }));
    const missing = results.find(result => !result.matches);
    if (!missing) {
      console.log('PASS former Pages origin serves the exact checked-out index, app.js and legacy worker source');
      return;
    }
    console.log('WAIT Pages has not published exact ' + missing.file + ' yet (HTTP ' + missing.status + ')');
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
  throw new Error('Former Pages origin did not publish the exact main-branch retirement update within five minutes');
}

await waitForPublishedRelease();

const browser = await chromium.launch({
  headless: true,
  executablePath,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const origin = pagesBase;
  const appUrl = origin + appPath + '/';
  const response = await page.goto(appUrl, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Former Pages origin must still serve the retirement update during acceptance');
  await page.locator('#app .auth-layout').waitFor({ state: 'visible', timeout: 60000 });
  // Wait for the app's startup-completion cleanup, not a specific login form.
  await page.waitForFunction(
    async () => (await navigator.serviceWorker.getRegistrations()).length === 0,
    null,
    { timeout: 60000 },
  );

  const initialRegistrations = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  assert.equal(initialRegistrations, 0, 'New frontend must not register the legacy service worker');

  const registered = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/APSYNTRACRM/service-worker.js', {
      scope: '/APSYNTRACRM/',
    });
    await navigator.serviceWorker.ready;
    return {
      scope: registration.scope,
      scriptURL: registration.active?.scriptURL || '',
    };
  });
  assert.equal(registered.scope, origin + '/APSYNTRACRM/');
  assert.equal(registered.scriptURL, origin + '/APSYNTRACRM/service-worker.js');

  await page.evaluate(async () => {
    const owned = await caches.open('apsyntra-crm-public-static-retirement-test');
    await owned.put(
      new Request(location.origin + '/APSYNTRACRM/frontend/retirement-test.js'),
      new Response('owned-cache-entry'),
    );
    const unrelated = await caches.open('unrelated-app-cache');
    await unrelated.put(
      new Request(location.origin + '/unrelated-retirement-test.txt'),
      new Response('preserve-unrelated-cache'),
    );
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#app .auth-layout').waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForFunction(
    async () => (await navigator.serviceWorker.getRegistrations()).length === 0,
    null,
    { timeout: 60000 },
  );

  const cachesAfterRetirement = await page.evaluate(() => caches.keys());
  assert.ok(!cachesAfterRetirement.some(key => key.startsWith('apsyntra-crm-public-static-')),
    'APSYNTRA-owned static caches must be deleted');
  assert.ok(cachesAfterRetirement.includes('unrelated-app-cache'),
    'Unrelated application caches must remain untouched');

  await page.close();
  const verificationPage = await context.newPage();
  await verificationPage.goto(appUrl, { waitUntil: 'domcontentloaded' });
  const finalState = await verificationPage.evaluate(async () => ({
    registrations: (await navigator.serviceWorker.getRegistrations()).length,
    controlled: Boolean(navigator.serviceWorker.controller),
    cacheKeys: await caches.keys(),
  }));
  assert.equal(finalState.registrations, 0, 'No legacy Pages service-worker registration may remain');
  assert.equal(finalState.controlled, false, 'New Pages navigation must not be controlled by the retired worker');
  assert.ok(!finalState.cacheKeys.some(key => key.startsWith('apsyntra-crm-public-static-')));
  assert.ok(finalState.cacheKeys.includes('unrelated-app-cache'));
  await verificationPage.evaluate(() => caches.delete('unrelated-app-cache'));

  console.log('PASS legacy Pages service worker unregistered; APSYNTRA cache removed; unrelated cache preserved');
  await context.close();
} finally {
  await browser.close();
}
