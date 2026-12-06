import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { packageManifest, inventoryAssets, verifyHosted } from '../../scripts/inventory-release-evidence.mjs';

test('release evidence covers the whole package and detects hosted inventory corruption', async () => {
  const root = mkdtempSync(join(tmpdir(), 'inventory-evidence-'));
  const paths = ['_redirects','APSYNTRACRM/index.html','APSYNTRACRM/frontend/inventory-host.js','APSYNTRACRM/frontend/inventory-generated/inventory-host.js','APSYNTRACRM/frontend/inventory-generated/inventory-host.css','APSYNTRACRM/inventory-preview/index.html','APSYNTRACRM/inventory-preview/_next/chunks/demo.js','APSYNTRACRM/frontend/other.js'];
  try {
    for (const path of paths) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), path);
    }
    const manifest = packageManifest(root, 'fixture');
    assert.equal(manifest.files.length, paths.length);
    assert.equal(inventoryAssets(manifest).length, 6);
    const request = async url => new Response(decodeURIComponent(url.pathname.slice(1)), {status:200});
    assert.equal(await verifyHosted(manifest, 'https://example.invalid', request), 6);
    await assert.rejects(verifyHosted(manifest, 'https://example.invalid', async url => {
      const path = decodeURIComponent(url.pathname.slice(1));
      return new Response(path.endsWith('demo.js') ? path.replace('demo.js','fake.js') : path);
    }), /SHA-256 mismatch/);
    await assert.rejects(verifyHosted(manifest, 'https://example.invalid', async () => new Response('',{status:404})), /Hosted response/);
    writeFileSync(join(root, paths[0]), 'changed');
    assert.notDeepEqual(packageManifest(root, 'fixture'), manifest);
  } finally { rmSync(root, {recursive:true,force:true}); }
});
