import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

// Disposable binary feasibility only: no Office document is converted here.
assert.ok(process.argv[2] && process.argv[3], 'Provide staged assets and evidence directory');
const bin = join(resolve(process.argv[2]), 'APSYNTRACRM/wasm-qualification/bin');
const evidenceDir = resolve(process.argv[3]);
await mkdir(evidenceDir, { recursive: true });
const policy = (await readFile('index.html', 'utf8'))
  .match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/?\s*>/i)?.[1];
assert.ok(policy, 'CRM policy not found');
const manifest = JSON.parse(await readFile(join(bin, 'manifest.json'), 'utf8'));
const asset = manifest['soffice.wasm'];
assert.ok(asset.compressed && asset.parts.length > 0);
const routes = new Map();
const requests = [];
const document = '<!doctype html><meta http-equiv="Content-Security-Policy" content="' +
  policy + '"><script src="/probe/main.js" defer></script>';
const main = `
(async () => {
  const result = { isolated: self.crossOriginIsolated, sharedArrayBuffer: typeof SharedArrayBuffer };
  const worker = new Worker('/probe/worker.js');
  try {
    result.binary = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Binary probe timeout')), 120000);
      worker.onmessage = (event) => { clearTimeout(timer); resolve(event.data); };
      worker.onerror = (event) => { clearTimeout(timer); reject(new Error(event.message)); };
      worker.postMessage('compile');
    });
  } finally { worker.terminate(); }
  window.__binaryProbe = result;
})().catch(error => { window.__binaryProbe = { error: error.message }; });
`;
const worker = `
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
self.onmessage = async () => {
  const result = { isolated: self.crossOriginIsolated, sharedArrayBuffer: typeof SharedArrayBuffer,
    jspi: typeof WebAssembly.Suspending === 'function', dom: typeof document };
  try {
    const start = performance.now();
    const response = await fetch('/probe/manifest.json');
    if (!response.ok) throw new Error('Manifest fetch failed');
    const asset = await response.json();
    const parts = [];
    for (const part of asset.parts) {
      const response = await fetch('/probe/assets/' + part.name);
      if (!response.ok) throw new Error('Asset fetch failed');
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== part.bytes || hex(await crypto.subtle.digest('SHA-256', bytes)) !== part.sha256)
        throw new Error('Part integrity failed');
      parts.push(bytes);
    }
    const decoded = await new Response(new Blob(parts).stream()
      .pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const digest = hex(await crypto.subtle.digest('SHA-256', decoded));
    if (decoded.byteLength !== asset.bytes || digest !== asset.sha256) throw new Error('Binary integrity failed');
    const compileStart = performance.now();
    const module = await WebAssembly.compile(decoded);
    const imports = WebAssembly.Module.imports(module);
    result.binaryBytes = decoded.byteLength;
    result.sha256 = digest;
    result.compileMs = Math.round(performance.now() - compileStart);
    result.elapsedMs = Math.round(performance.now() - start);
    result.importCount = imports.length;
    result.coopImports = imports.filter(item => item.module === 'coop').map(item => item.name).sort();
    result.memoryImports = imports.filter(item => item.kind === 'memory');
    // A local shared memory object may exist even when cross-realm sharing is
    // prohibited. Probe structured cloning rather than treating its existence as proof.
    try {
      const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
      result.localSharedMemory = true;
      const channel = new MessageChannel();
      try { channel.port1.postMessage(memory.buffer); result.sharedMemoryClone = 'allowed'; }
      catch (error) { result.sharedMemoryClone = error.name; }
      finally { channel.port1.close(); channel.port2.close(); }
    } catch (error) { result.localSharedMemory = error.name; }
  } catch (error) { result.error = error.message; }
  postMessage(result);
};
`;
routes.set('/probe/', ['text/html', document]);
routes.set('/probe/main.js', ['text/javascript', main]);
routes.set('/probe/worker.js', ['text/javascript', worker]);
routes.set('/probe/manifest.json', ['application/json', JSON.stringify(asset)]);
for (const part of asset.parts) {
  assert.match(part.name, /^soffice\.wasm\.gz\.part-\d+$/);
  routes.set('/probe/assets/' + part.name, ['application/octet-stream', await readFile(join(bin, part.name))]);
}
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  requests.push(path);
  const route = routes.get(path);
  if (!route) { response.writeHead(404); response.end(); return; }
  response.writeHead(200, { 'Content-Type': route[0], 'Cache-Control': 'no-store' });
  response.end(route[1]);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext();
  const outside = [];
  context.on('request', request => {
    if (new URL(request.url()).origin !== origin) outside.push(new URL(request.url()).origin);
  });
  const page = await context.newPage();
  await page.goto(origin + '/probe/');
  await page.waitForFunction(() => !!window.__binaryProbe, undefined, { timeout: 130000 });
  const result = await page.evaluate(() => window.__binaryProbe);
  const evidence = { policySha256: createHash('sha256').update(policy).digest('hex'),
    ...result, outside, requests };
  await writeFile(join(evidenceDir, 'worker-binary.json'), JSON.stringify(evidence, null, 2));
  console.log('WORKER_BINARY', JSON.stringify(evidence));
  assert.ok(!result.error, result.error);
  assert.ok(!result.binary?.error, result.binary?.error);
  assert.equal(result.isolated, false);
  assert.equal(result.binary.isolated, false);
  assert.equal(result.binary.dom, 'undefined');
  assert.equal(result.binary.jspi, true);
  assert.equal(result.binary.binaryBytes, asset.bytes);
  assert.equal(result.binary.sha256, asset.sha256);
  assert.ok(result.binary.coopImports.length > 0, 'Expected upstream cooperative imports');
  assert.ok(result.binary.sharedMemoryClone !== 'allowed', 'Unexpected shared-memory transfer capability');
  assert.deepEqual(outside, [], 'Unexpected off-origin request');
  for (const part of asset.parts) assert.ok(requests.includes('/probe/assets/' + part.name));
  console.log('PASS actual pinned binary compilation; cooperative imports remain unresolved; no document conversion claimed');
} finally {
  await browser?.close();
  await new Promise(done => server.close(done));
}
