import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleOfficePreview, OFFICE_PREVIEW_ROUTE } from '../../server/chatroom-office-preview-transport.mjs';

const origin = 'https://crm.example.test';
const storage = 'https://storage.example.test';
const path = [1, 2, 3, 4].map(n => '00000000-0000-0000-0000-00000000000' + n).join('/');
const original = new Uint8Array([1, 2, 3, 4]);
const pdf = '%PDF-1.7\nsynthetic fixture';
const meta = { objectPath: path, format: 'doc', sizeBytes: original.length };
function request(metadata = meta, options = {}) {
  return new Request(origin + OFFICE_PREVIEW_ROUTE, {
    method: 'POST', headers: { Authorization: 'Bearer synthetic-caller-token' },
    body: JSON.stringify(metadata), ...options,
  });
}
function fixture(overrides = {}) {
  const calls = { storage: 0, converter: 0 };
  const options = {
    supabaseUrl: storage, publishableKey: 'synthetic-publishable-key',
    storageFetch: async (url, init) => {
      calls.storage++;
      assert.equal(String(url), storage + '/storage/v1/object/authenticated/chatroom-media/' + path);
      assert.equal(init.method, 'GET');
      assert.equal(init.redirect, 'error');
      assert.deepEqual(init.headers, { apikey: 'synthetic-publishable-key', Authorization: 'Bearer synthetic-caller-token' });
      return new Response(original);
    },
    converter: { fetch: async req => {
      calls.converter++;
      assert.equal(new URL(req.url).origin, 'http://chatroom-office.internal');
      assert.equal(req.method, 'POST');
      assert.deepEqual([...req.headers], [['content-type', 'application/octet-stream']]);
      assert.deepEqual(new Uint8Array(await req.arrayBuffer()), original);
      return new Response(pdf, { headers: { 'Content-Type': 'application/pdf' } });
    } },
    ...overrides,
  };
  return { options, calls };
}

for (const format of ['doc', 'xls', 'ppt', 'rtf']) {
  test('signed original to private PDF preview: ' + format, async () => {
    const { options, calls } = fixture();
    const convert = options.converter.fetch;
    options.converter.fetch = req => {
      assert.equal(new URL(req.url).pathname, '/convert/' + format);
      return convert(req);
    };
    const result = await handleOfficePreview(request({ ...meta, format }), options);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('Content-Type'), 'application/pdf');
    assert.equal(result.headers.get('Cache-Control'), 'no-store');
    assert.equal(await result.text(), pdf);
    assert.deepEqual(calls, { storage: 1, converter: 1 });
    assert.deepEqual([...original], [1, 2, 3, 4]);
  });
}

test('unrelated static asset route remains untouched', async () => {
  assert.equal(await handleOfficePreview(new Request(origin + '/APSYNTRACRM/')), null);
});
test('reject non-POST and missing caller authorization before upstream access', async () => {
  const { options, calls } = fixture();
  assert.equal((await handleOfficePreview(new Request(origin + OFFICE_PREVIEW_ROUTE), options)).status, 405);
  assert.equal((await handleOfficePreview(request(meta, { headers: {} }), options)).status, 401);
  assert.deepEqual(calls, { storage: 0, converter: 0 });
});
test('unbound service remains unavailable without Storage or conversion work', async () => {
  const { options, calls } = fixture({ converter: undefined });
  assert.equal((await handleOfficePreview(request(), options)).status, 503);
  assert.deepEqual(calls, { storage: 0, converter: 0 });
});
for (const invalid of [null, { ...meta, objectPath: '../secret' }, { ...meta, objectPath: 'https://example.test/file' }, { ...meta, format: 'docx' }, { ...meta, sizeBytes: 0 }, { ...meta, sizeBytes: 20 * 1024 * 1024 + 1 }, { ...meta, sizeBytes: 2.5 }]) {
  test('reject invalid metadata ' + JSON.stringify(invalid), async () => {
    const { options, calls } = fixture();
    assert.equal((await handleOfficePreview(request(invalid), options)).status, 400);
    assert.deepEqual(calls, { storage: 0, converter: 0 });
  });
}
test('bound request body before parsing', async () => {
  const { options, calls } = fixture();
  assert.equal((await handleOfficePreview(request({ ...meta, junk: 'x'.repeat(1100) }), options)).status, 400);
  assert.deepEqual(calls, { storage: 0, converter: 0 });
});
for (const [upstream, expected] of [[401, 401], [403, 403], [404, 403], [206, 503], [500, 503]]) {
  test('honor signed Storage read failure ' + upstream, async () => {
    const { options, calls } = fixture({ storageFetch: async () => new Response(null, { status: upstream }) });
    assert.equal((await handleOfficePreview(request(), options)).status, expected);
    assert.equal(calls.converter, 0);
  });
}
for (const size of [3, 5]) {
  test('reject original byte length mismatch ' + size, async () => {
    const { options, calls } = fixture({ storageFetch: async () => new Response(new Uint8Array(size)) });
    assert.equal((await handleOfficePreview(request(), options)).status, 409);
    assert.equal(calls.converter, 0);
  });
}
for (const [upstream, expected] of [[400, 422], [415, 422], [422, 422], [504, 504], [206, 503], [500, 503]]) {
  test('converter failure preserves download fallback ' + upstream, async () => {
    const { options } = fixture({ converter: { fetch: async () => new Response(null, { status: upstream }) } });
    const result = await handleOfficePreview(request(), options);
    assert.equal(result.status, expected);
    assert.match((await result.json()).error, /Download the original/);
  });
}
for (const [body, mime] of [['not PDF', 'application/pdf'], [pdf, 'text/html'], [null, 'application/pdf'], [new Uint8Array(20 * 1024 * 1024 + 1), 'application/pdf']]) {
  test('reject unusable converter response ' + (typeof body === 'string' ? body.slice(0, 12) : String(body?.byteLength)) + ' ' + mime, async () => {
    const { options } = fixture({ converter: { fetch: async () => new Response(body, { headers: { 'Content-Type': mime } }) } });
    assert.equal((await handleOfficePreview(request(), options)).status, 502);
  });
}
test('caller cancellation before conversion prevents private binding invocation', async () => {
  const controller = new AbortController();
  const { options, calls } = fixture({ storageFetch: async () => {
    controller.abort();
    return new Response(original);
  } });
  assert.equal((await handleOfficePreview(request(meta, { signal: controller.signal }), options)).status, 504);
  assert.equal(calls.converter, 0);
});
test('deadline propagates to an abort-aware converter request', async () => {
  let observed = false;
  const { options } = fixture({ timeoutMs: 20, converter: { fetch: req => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(new Response(pdf)), 1000);
    req.signal.addEventListener('abort', () => { observed = true; clearTimeout(timer); reject(req.signal.reason); }, { once: true });
  }) } });
  assert.equal((await handleOfficePreview(request(), options)).status, 504);
  assert.equal(observed, true);
});

test('deadline returns even when the converter ignores cancellation', async () => {
  const keepAlive = setTimeout(() => {}, 1000);
  try {
    const { options } = fixture({ timeoutMs: 20, converter: { fetch: () => new Promise(() => {}) } });
    assert.equal((await handleOfficePreview(request(), options)).status, 504);
  } finally { clearTimeout(keepAlive); }
});
test('deadline cancels an incomplete Storage response stream', async () => {
  let cancelled = false;
  const keepAlive = setTimeout(() => {}, 1000);
  try {
    const { options, calls } = fixture({ timeoutMs: 20, storageFetch: async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array([1])); },
      cancel() { cancelled = true; },
    })) });
    assert.equal((await handleOfficePreview(request(), options)).status, 504);
    assert.equal(cancelled, true);
    assert.equal(calls.converter, 0);
  } finally { clearTimeout(keepAlive); }
});
