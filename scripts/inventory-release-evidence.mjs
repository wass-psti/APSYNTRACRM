/** Record the exact public asset tree and compare its inventory, Chatroom and Fund Tracker assets with the hosted release. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const prefix = 'APSYNTRACRM/';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function packageManifest(directory, revision) {
  const files = [];
  function walk(dir, relative = '') {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = relative + entry.name;
      assert.ok(!entry.isSymbolicLink(), 'Unexpected symlink: ' + path);
      if (entry.isDirectory()) walk(join(dir, entry.name), path + '/');
      else {
        assert.ok(entry.isFile(), 'Unexpected package entry: ' + path);
        const bytes = readFileSync(join(dir, entry.name));
        files.push({ path, bytes: bytes.length, sha256: digest(bytes) });
      }
    }
  }
  walk(directory);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  for (const path of ['index.html', 'frontend/inventory-host.js', 'frontend/inventory-generated/inventory-host.js', 'frontend/inventory-generated/inventory-host.css', 'inventory-preview/index.html']) {
    assert.ok(files.some(file => file.path === prefix + path), 'Missing release asset: ' + path);
  }
  return { revision, files };
}

export function inventoryAssets(manifest) {
  return manifest.files.filter(({ path }) => path === prefix + 'index.html' ||
    path === prefix + 'frontend/inventory-host.js' ||
    path.startsWith(prefix + 'frontend/inventory-generated/') ||
    (path.startsWith(prefix + 'inventory-preview/') &&
      !path.endsWith('/404.html') &&
      /\.(?:html|js|css)$/i.test(path)));
}

export function chatroomAssets(manifest) {
  const directory = prefix + 'frontend/apps/Chatroom/ui/generated/';
  const paths = [
    prefix + 'frontend/chatroom-host.js',
    directory + 'chatroom-react-host.js',
    directory + 'chatroom-react-host.css',
    directory + 'chatroom-legacy-office-content.js',
    directory + 'chatroom-legacy-office-notices.txt',
  ];
  return paths.map(path => {
    const file = manifest.files.find(entry => entry.path === path);
    assert.ok(file, 'Missing Chatroom release asset: ' + path);
    return file;
  });
}

export function fundTrackerAssets(manifest) {
  const paths = [
    "frontend/fund-tracker-solid-host.js",
    "frontend/fund-tracker-ui.js",
    "frontend/frt-finance-ui.js",
    "frontend/fund-tracker-application.css",
    "frontend/apsyntra-styles.bundle.css",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css",
    "frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js"
].map(path => prefix + path);
  return paths.map(path => {
    const file = manifest.files.find(entry => entry.path === path);
    assert.ok(file, 'Missing Fund Tracker release asset: ' + path);
    return file;
  });
}

export async function verifyFundTrackerHosted(manifest, base, request = fetch) {
  return verifyAssets(fundTrackerAssets(manifest), base, request);
}

async function requestWithRetry(url, request, options) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const attemptUrl = new URL(url);
    attemptUrl.searchParams.set('__cf_verify', String(Date.now()) + '-' + attempt);
    try {
      const response = await request(attemptUrl, {
        ...options,
        signal: AbortSignal.timeout(15000),
      });
      if (response.status !== 429 && response.status < 500) return response;
      lastError = new Error('Transient hosted response ' + response.status + ': ' + attemptUrl.pathname);
    } catch (error) {
      lastError = error;
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 250));
  }
  throw lastError;
}

async function verifyAssets(files, base, request) {
  const origin = new URL(base).origin;
  for (const file of files) {
    const url = new URL('/' + file.path.split('/').map(encodeURIComponent).join('/'), origin);
    const response = await requestWithRetry(url, request, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'APSYNTRA-release-verification/1.0' },
    });
    assert.equal(new URL(response.url || url).origin, origin, 'Unexpected redirect: ' + file.path);
    assert.equal(response.status, 200, 'Hosted response: ' + file.path);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, file.bytes, 'Hosted size mismatch: ' + file.path);
    assert.equal(digest(bytes), file.sha256, 'Hosted SHA-256 mismatch: ' + file.path);
  }
  return files.length;
}

export async function verifyInventoryFallback(manifest, base, request = fetch) {
  const file = manifest.files.find(entry => entry.path === prefix + 'inventory-preview/404.html');
  const canonical = manifest.files.find(entry => entry.path === prefix + 'inventory-preview/404/index.html');
  assert.ok(file, 'Inventory 404 fallback missing from release manifest');
  assert.ok(canonical, 'Canonical inventory 404 document missing from release manifest');
  assert.equal(canonical.bytes, file.bytes, 'Canonical inventory 404 document size differs from fallback');
  assert.equal(canonical.sha256, file.sha256, 'Canonical inventory 404 document differs from fallback source');

  const origin = new URL(base).origin;
  const url = new URL('/' + prefix + 'inventory-preview/__cf_release_missing_route__', origin);
  const response = await requestWithRetry(url, request, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'APSYNTRA-release-verification/1.0' },
  });
  assert.equal(response.status, 404, 'Hosted inventory fallback status');
  assert.match(response.headers.get('content-type') || '', /text\/html/i, 'Hosted inventory fallback content type');

  // Cloudflare can serve a 404 fallback from a different asset version during version skew.
  // The canonical 404/index.html asset is checked byte-for-byte; validate the fallback's
  // page identity and ensure its referenced build assets belong to this release.
  const html = await response.text();
  assert.match(html, /<title>404: This page could not be found\.<\/title>/, 'Hosted inventory fallback page title');
  assert.match(html, /<title>WASS\/PSTI Inventory — Preview<\/title>/, 'Hosted inventory fallback application title');

  const references = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map(match => new URL(match[1], origin))
    .filter(reference => reference.pathname.startsWith('/' + prefix + 'inventory-preview/_next/static/'));
  assert.ok(references.some(reference => /\.css$/i.test(reference.pathname)), 'Hosted inventory fallback stylesheet reference missing');
  assert.ok(references.some(reference => /\.js$/i.test(reference.pathname)), 'Hosted inventory fallback script reference missing');
  const releasePaths = new Set(manifest.files.map(entry => entry.path));
  for (const reference of references) {
    const path = decodeURIComponent(reference.pathname.slice(1));
    assert.ok(releasePaths.has(path), 'Missing hosted inventory fallback dependency: ' + path);
  }
  return 1;
}

export async function verifyHosted(manifest, base, request = fetch) {
  const files = inventoryAssets(manifest);
  assert.ok(files.length >= 5, 'Inventory asset manifest incomplete');
  const count = await verifyAssets(files, base, request);
  await verifyInventoryFallback(manifest, base, request);
  return count + 1;
}

export async function verifyChatroomHosted(manifest, base, request = fetch) {
  return verifyAssets(chatroomAssets(manifest), base, request);
}

async function main() {
  const [mode, first, second] = process.argv.slice(2);
  const revision = process.env.GITHUB_SHA;
  assert.match(revision || '', /^[0-9a-f]{40}$/, 'Exact GitHub revision required');
  if (mode === 'record') {
    const manifest = packageManifest(first, revision);
    writeFileSync(second, JSON.stringify(manifest, null, 2) + '\n');
    console.log('Recorded ' + manifest.files.length + ' exact public asset fingerprints');
  } else if (mode === 'check') {
    const expected = JSON.parse(readFileSync(second, 'utf8'));
    assert.deepEqual(packageManifest(first, revision), expected, 'Release package changed after recording');
    console.log('Exact release package matches the retained manifest');
  } else if (mode === 'hosted') {
    const manifest = JSON.parse(readFileSync(first, 'utf8'));
    assert.equal(manifest.revision, revision);
    const count = await verifyHosted(manifest, second);
    console.log('Hosted inventory parity: ' + count + ' assets and scoped 404 routing semantics match ' + revision);
    const chatroomCount = await verifyChatroomHosted(manifest, second);
    console.log('Hosted Chatroom parity: ' + chatroomCount + ' assets match ' + revision);
    const fundTrackerCount = await verifyFundTrackerHosted(manifest, second);
    console.log('Hosted Fund Tracker parity: ' + fundTrackerCount + ' assets match ' + revision);
  } else throw Error('Use record, check or hosted');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
