import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { packageManifest, inventoryAssets, verifyHosted, verifyInventoryFallback } from '../../scripts/inventory-release-evidence.mjs';
const fallbackHtml = '<!DOCTYPE html><html><head><title>404: This page could not be found.</title><title>WASS/PSTI Inventory — Preview</title><link rel="stylesheet" href="/APSYNTRACRM/inventory-preview/_next/static/chunks/demo.css"></head><body><script src="/APSYNTRACRM/inventory-preview/_next/static/chunks/demo.js"></script></body></html>';


test('release evidence covers the whole package and detects hosted inventory corruption', async () => {
  const root = mkdtempSync(join(tmpdir(), 'inventory-evidence-'));
  const paths = ['_redirects','APSYNTRACRM/index.html','APSYNTRACRM/frontend/inventory-host.js','APSYNTRACRM/frontend/inventory-generated/inventory-host.js','APSYNTRACRM/frontend/inventory-generated/inventory-host.css','APSYNTRACRM/inventory-preview/index.html','APSYNTRACRM/inventory-preview/404.html','APSYNTRACRM/inventory-preview/404/index.html','APSYNTRACRM/inventory-preview/_next/static/chunks/demo.js','APSYNTRACRM/inventory-preview/_next/static/chunks/demo.css','APSYNTRACRM/frontend/other.js'];
  try {
    for (const path of paths) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), path.endsWith('/404.html') || path.endsWith('/404/index.html') ? fallbackHtml : path);
    }
    const manifest = packageManifest(root, 'fixture');
    assert.equal(manifest.files.length, paths.length);
    assert.equal(inventoryAssets(manifest).length, 8);
    assert.equal(inventoryAssets(manifest).some(file => file.path.endsWith('/404.html')), false);
    const request = async url => {
      if (url.pathname.endsWith('/__cf_release_missing_route__')) {
        return new Response(fallbackHtml, {status:404,headers:{'content-type':'text/html'}});
      }
      if (url.pathname.endsWith('/404/index.html')) return new Response(fallbackHtml, {status:200});
      return new Response(decodeURIComponent(url.pathname.slice(1)), {status:200});
    };
    assert.equal(await verifyHosted(manifest, 'https://example.invalid', request), 9);
    assert.equal(await verifyInventoryFallback(manifest, 'https://example.invalid', request), 1);
    await assert.rejects(verifyHosted(manifest, 'https://example.invalid', async url => {
      const path = decodeURIComponent(url.pathname.slice(1));
      if (path.endsWith('/__cf_release_missing_route__')) return new Response(fallbackHtml.replace('demo.css','missing.css'), {status:404,headers:{'content-type':'text/html'}});
      if (path.endsWith('/404/index.html')) return new Response(fallbackHtml, {status:200});
      return new Response(path.endsWith('demo.js') ? path.replace('demo.js','fake.js') : path);
    }), /Missing hosted inventory fallback dependency/);
    await assert.rejects(verifyInventoryFallback(manifest, 'https://example.invalid', async () => new Response(fallbackHtml, {status:200,headers:{'content-type':'text/html'}})), /fallback status/);
    await assert.rejects(verifyInventoryFallback(manifest, 'https://example.invalid', async () => new Response('<title>Wrong page</title>', {status:404,headers:{'content-type':'text/html'}})), /fallback page title/);
    await assert.rejects(verifyInventoryFallback(manifest, 'https://example.invalid', async () => new Response(fallbackHtml.replace('demo.css','missing.css'), {status:404,headers:{'content-type':'text/html'}})), /Missing hosted inventory fallback dependency/);
    await assert.rejects(verifyHosted(manifest, 'https://example.invalid', async () => new Response('',{status:404})), /Hosted response/);
    writeFileSync(join(root, paths[0]), 'changed');
    assert.notDeepEqual(packageManifest(root, 'fixture'), manifest);
  } finally { rmSync(root, {recursive:true,force:true}); }
});

test('hosted inventory verification retries transient responses per asset', async () => {
  const root = mkdtempSync(join(tmpdir(), 'inventory-retry-'));
  const paths = ['APSYNTRACRM/index.html','APSYNTRACRM/frontend/inventory-host.js','APSYNTRACRM/frontend/inventory-generated/inventory-host.js','APSYNTRACRM/frontend/inventory-generated/inventory-host.css','APSYNTRACRM/inventory-preview/index.html','APSYNTRACRM/inventory-preview/404.html','APSYNTRACRM/inventory-preview/404/index.html','APSYNTRACRM/inventory-preview/_next/static/chunks/demo.js','APSYNTRACRM/inventory-preview/_next/static/chunks/demo.css'];
  let attempts = 0;
  try {
    for (const path of paths) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), path.endsWith('/404.html') || path.endsWith('/404/index.html') ? fallbackHtml : path);
    }
    const manifest = packageManifest(root, 'fixture');
    const request = async url => {
      attempts += 1;
      if (attempts === 1) return new Response('', {status:503});
      if (url.pathname.endsWith('/__cf_release_missing_route__')) {
        return new Response(fallbackHtml, {status:404,headers:{'content-type':'text/html'}});
      }
      if (url.pathname.endsWith('/404/index.html')) return new Response(fallbackHtml, {status:200});
      return new Response(decodeURIComponent(url.pathname.slice(1)), {status:200});
    };
    assert.equal(await verifyHosted(manifest, 'https://example.invalid', request), 9);
    assert.equal(attempts, 10);
  } finally {
    rmSync(root, {recursive:true,force:true});
  }
});
