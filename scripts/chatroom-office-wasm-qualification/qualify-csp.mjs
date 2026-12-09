import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

// Use the real, unmodified CRM meta policy. All resources are disposable.
assert.ok(process.argv[2] && process.argv[3], 'Provide staged assets and evidence directory');
const root = resolve(process.argv[2]);
const evidenceDir = resolve(process.argv[3]);
await mkdir(evidenceDir, { recursive: true });
const html = await readFile('index.html', 'utf8');
const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/?\s*>/i)?.[1];
assert.ok(policy, 'CRM policy not found');
const engine = await readFile(join(root, 'APSYNTRACRM/wasm-qualification/engine.html'));
const moduleBytes = [0, 97, 115, 109, 1, 0, 0, 0];

const probe = `
(async () => {
  const result = { violations: [], mainWasm: null, mainEval: null, worker: null };
  document.addEventListener('securitypolicyviolation', (event) => {
    result.violations.push({ directive: event.effectiveDirective, blocked: event.blockedURI });
  });
  try {
    await WebAssembly.compile(new Uint8Array(${JSON.stringify(moduleBytes)}));
    result.mainWasm = 'allowed';
  } catch (error) { result.mainWasm = error.name; }
  try {
    (0, eval)('1 + 1');
    result.mainEval = 'allowed';
  } catch (error) { result.mainEval = error.name; }
  const frame = document.createElement('iframe');
  frame.src = '/probe/engine.html';
  document.body.appendChild(frame);
  const worker = new Worker('/probe/worker.js');
  try {
    result.worker = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Worker timeout')), 10000);
      worker.onmessage = (event) => { clearTimeout(timer); resolve(event.data); };
      worker.onerror = (event) => { clearTimeout(timer); reject(new Error(event.message)); };
    });
  } finally { worker.terminate(); }
  // CSP violation events are asynchronous; wait for the frame violation.
  const deadline = performance.now() + 5000;
  while (!result.violations.some((event) => event.directive === 'frame-src') &&
         performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  frame.remove();
  window.__cspProbe = result;
})().catch((error) => { window.__cspProbe = { error: error.message }; });
`;
const worker = `
(async () => {
  const result = { wasm: false, jspi: typeof WebAssembly.Suspending === 'function' };
  try {
    const compiled = await WebAssembly.compile(new Uint8Array(${JSON.stringify(moduleBytes)}));
    result.wasm = compiled instanceof WebAssembly.Module;
  } catch (error) { result.error = error.name; }
  postMessage(result);
})();
`;
const requests = [];
const routes = new Map([
  ['/probe/', ['text/html', '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="' + policy + '"></head><body><script src="/probe/probe.js"></script></body></html>']],
  ['/probe/probe.js', ['text/javascript', probe]],
  ['/probe/worker.js', ['text/javascript', worker]],
  ['/probe/engine.html', ['text/html', engine]],
]);
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  requests.push(pathname);
  const route = routes.get(pathname);
  if (!route) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': route[0], 'Cache-Control': 'no-store' });
  res.end(route[1]);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port + '/probe/');
  await page.waitForFunction(() => !!window.__cspProbe, { timeout: 20000 });
  const result = await page.evaluate(() => window.__cspProbe);
  const evidence = { policySha256: createHash('sha256').update(policy).digest('hex'), ...result, requests };
  await writeFile(join(evidenceDir, 'csp-compatibility.json'), JSON.stringify(evidence, null, 2));
  console.log('CSP_COMPATIBILITY', JSON.stringify(evidence));
  assert.ok(!result.error, result.error);
  assert.equal(result.mainWasm, 'CompileError', 'CRM page must block WASM compilation');
  assert.equal(result.mainEval, 'EvalError', 'CRM page must block dynamic evaluation');
  assert.ok(result.violations.some((event) => event.directive === 'frame-src'));
  assert.ok(result.violations.some((event) => event.directive === 'script-src'));
  assert.ok(!requests.includes('/probe/engine.html'), 'Engine frame must not load');
  assert.ok(requests.includes('/probe/worker.js'), 'Existing same-origin worker route must work');
  assert.equal(result.worker.wasm, true, 'A network-loaded dedicated worker can compile a minimal module');
  console.log('PASS exact CRM policy: iframe engine blocked; dedicated worker primitive available');
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
