import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] || '');
const results = resolve(process.argv[3] || '');
assert.ok(process.argv[2] && process.argv[3]);
await mkdir(results, { recursive: true });
const fixtures = resolve('scripts/fixtures/chatroom-office');
const prefix = '/APSYNTRACRM/wasm-qualification/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const file = resolve(root, '.' + pathname);
    if (!file.startsWith(root + '/') || !(await stat(file)).isFile()) throw new Error('Not found');
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(response);
  } catch { response.writeHead(404); response.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const cases = [
  ['word.doc', ['CP-OFFICE-WORD', 'CP-WORD-PAGE-TWO']],
  ['sheet.xls', ['CP-OFFICE-XLS', 'CP-XLS-SHEET-TWO', '12345', '67890']],
  ['slides.ppt', ['CP-OFFICE-PPT', 'CP-PPT-SLIDE-TWO']],
  ['rich.rtf', ['CP-OFFICE-RTF', 'CP-RTF-PAGE-TWO']],
];
const evidence = [];
try {
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const outside = [];
  let localBlobRequests = 0;
  // Blob URLs backed by the local origin are in-memory worker resources, not
  // external network requests. Compare parsed origins, not string prefixes.
  function classifyRequest(value) {
    const url = new URL(value);
    if (url.origin !== origin) return 'outside';
    if (url.protocol === 'blob:') return 'local-blob';
    return url.protocol === 'http:' || url.protocol === 'https:' ? 'local-http' : 'outside';
  }
  assert.equal(classifyRequest(origin + '/file'), 'local-http');
  assert.equal(classifyRequest('blob:' + origin + '/worker'), 'local-blob');
  assert.equal(classifyRequest('blob:https://example.invalid/worker'), 'outside');
  assert.equal(classifyRequest('https://example.invalid/file'), 'outside');
  const otherPort = new URL(origin);
  otherPort.port = otherPort.port === '65535' ? '65534' : '65535';
  assert.equal(classifyRequest(otherPort.href), 'outside');
  assert.equal(classifyRequest('blob:null/worker'), 'outside');
  context.on('request', (request) => {
    const classification = classifyRequest(request.url());
    if (classification === 'local-blob') localBlobRequests++;
    if (classification === 'outside') {
      const url = new URL(request.url());
      outside.push({ protocol: url.protocol, origin: url.origin });
    }
  });
  page.on('pageerror', (error) => console.log('PAGE ERROR', error.message));
  context.on('response', (response) => {
    if (response.status() >= 400) console.log('HTTP ERROR', response.status(), new URL(response.url()).pathname);
  });
  await page.goto(origin + prefix + 'index.html');
  const capabilities = await page.evaluate(() => ({
    jspi: typeof WebAssembly.Suspending === 'function',
    isolation: self.crossOriginIsolated,
    serviceWorker: 'serviceWorker' in navigator
  }));
  console.log('CAPABILITIES', capabilities);
  assert.ok(capabilities.jspi && !capabilities.isolation && capabilities.serviceWorker);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./scoped-assets.js', { scope: './' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
  });
  await page.reload();
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
  for (const [name, markers] of cases) {
    const started = Date.now();
    const original = await readFile(join(fixtures, name));
    const digest = sha(original);
    const result = await page.evaluate(async ({ name, input }) => {
      const { convert } = await import('./libreoffice.js');
      const bytes = Uint8Array.from(atob(input), (c) => c.charCodeAt(0));
      const originalHash = await crypto.subtle.digest('SHA-256', bytes);
      const files = await convert([{ name, bytes }], 'pdf', { version: 'build-6', timeoutMs: 120000 });
      const after = await crypto.subtle.digest('SHA-256', bytes);
      const hex = (x) => Array.from(new Uint8Array(x), (n) => n.toString(16).padStart(2, '0')).join('');
      return { before: hex(originalHash), after: hex(after),
        outputs: files.map((f) => ({ name: f.name, bytes: Array.from(new Uint8Array(f.bytes)) })) };
    }, { name, input: original.toString('base64') });
    assert.equal(result.before, digest);
    assert.equal(result.after, digest);
    assert.equal(sha(await readFile(join(fixtures, name))), digest);
    assert.equal(result.outputs.length, 1);
    const pdf = Buffer.from(result.outputs[0].bytes);
    assert.ok(pdf.length <= 20 * 1024 * 1024 && pdf.subarray(0, 5).toString() === '%PDF-');
    const output = join(results, name + '.pdf');
    await writeFile(output, pdf);
    const info = execFileSync('pdfinfo', [output], { encoding: 'utf8' });
    const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);
    assert.equal(pages, 2, name + ' page count');
    const text = execFileSync('pdftotext', [output, '-'], { encoding: 'utf8' });
    for (const marker of markers) assert.ok(text.includes(marker), name + ' missing ' + marker);
    const row = { name, pages, markers: markers.length, inputSha256: digest, pdfSha256: sha(pdf),
      pdfBytes: pdf.length, elapsedMs: Date.now() - started };
    evidence.push(row);
    console.log('CONVERSION_PASS', JSON.stringify(row));
  }
  const network = { localBlobRequests, outside };
  await writeFile(join(results, 'network.json'), JSON.stringify(network, null, 2));
  console.log('NETWORK_EVIDENCE', JSON.stringify(network));
  assert.deepEqual(outside, [], 'Unexpected off-origin network request');
  console.log('PASS all four browser conversions; unchanged inputs; no observed off-origin page requests');
} finally {
  await writeFile(join(results, 'evidence.json'), JSON.stringify(evidence, null, 2));
  await browser?.close();
  server.close();
}
