import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routeVpcOfficePreview } from '../../server/chatroom-office-vpc-worker.mjs';

const original = new Uint8Array([1, 2, 3, 4]);
const pdf = '%PDF-1.7\nfixture';
const objectPath = [1, 2, 3, 4].map(n => '00000000-0000-0000-0000-00000000000' + n).join('/');
const route = 'https://crm.example/APSYNTRACRM/api/chatroom/office-preview';
function outer(format = 'doc', signal, token = true) {
  return new Request(route, {
    method: 'POST', signal,
    headers: token ? { Authorization: 'Bearer fixture-user' } : {},
    body: JSON.stringify({ objectPath, format, sizeBytes: original.length }),
  });
}
function fixture({ storageStatus = 200, convert } = {}) {
  const calls = { storage: 0, converter: 0, assets: 0 };
  const env = {
    SUPABASE_URL: 'https://storage.example',
    SUPABASE_PUBLISHABLE_KEY: 'fixture-public-key',
    ASSETS: { fetch(request) { calls.assets++; return new Response(request.url); } },
    CHATROOM_OFFICE_VPC: {
      async fetch(request) {
        calls.converter++;
        assert.equal(new URL(request.url).origin, 'http://chatroom-office.internal');
        assert.equal(new URL(request.url).search, '');
        assert.equal(request.method, 'POST');
        assert.deepEqual([...request.headers], [['content-type', 'application/octet-stream']]);
        assert.equal(request.redirect, 'error');
        assert.deepEqual(new Uint8Array(await request.arrayBuffer()), original);
        return convert ? convert(request) : new Response(pdf, { headers: { 'Content-Type': 'application/pdf' } });
      },
    },
  };
  const storage = async (url, init) => {
    calls.storage++;
    assert.equal(url.href, 'https://storage.example/storage/v1/object/authenticated/chatroom-media/' + objectPath);
    assert.deepEqual(init.headers, { apikey: 'fixture-public-key', Authorization: 'Bearer fixture-user' });
    return new Response(storageStatus === 200 ? original : null, { status: storageStatus });
  };
  return { env, calls, storage };
}
for (const format of ['doc', 'xls', 'ppt', 'rtf']) {
  test('signed read forwards only original bytes and format: ' + format, async () => {
    const f = fixture({ convert(request) {
      assert.equal(new URL(request.url).pathname, '/convert/' + format);
      return new Response(pdf, { headers: { 'Content-Type': 'application/pdf' } });
    } });
    const result = await routeVpcOfficePreview(outer(format), f.env, f.storage);
    assert.equal(result.status, 200);
    assert.equal(await result.text(), pdf);
    assert.deepEqual(f.calls, { storage: 1, converter: 1, assets: 0 });
  });
}
test('ordinary assets retain routing', async () => {
  const f = fixture();
  const request = new Request('https://crm.example/APSYNTRACRM/');
  assert.equal(await (await routeVpcOfficePreview(request, f.env, f.storage)).text(), request.url);
  assert.deepEqual(f.calls, { storage: 0, converter: 0, assets: 1 });
});
test('missing binding fails without storage or converter access', async () => {
  const f = fixture();
  delete f.env.CHATROOM_OFFICE_VPC;
  assert.equal((await routeVpcOfficePreview(outer(), f.env, f.storage)).status, 503);
  assert.deepEqual(f.calls, { storage: 0, converter: 0, assets: 0 });
});
test('missing authorization never reads storage', async () => {
  const f = fixture();
  assert.equal((await routeVpcOfficePreview(outer('doc', undefined, false), f.env, f.storage)).status, 401);
  assert.equal(f.calls.storage, 0);
  assert.equal(f.calls.converter, 0);
});
for (const status of [401, 403, 404]) {
  test('denied storage never reaches private service: ' + status, async () => {
    const f = fixture({ storageStatus: status });
    assert.equal((await routeVpcOfficePreview(outer(), f.env, f.storage)).status, status === 401 ? 401 : 403);
    assert.equal(f.calls.converter, 0);
  });
}
test('unsupported format cannot reach the binding', async () => {
  const f = fixture();
  assert.equal((await routeVpcOfficePreview(outer('pdf'), f.env, f.storage)).status, 400);
  assert.equal(f.calls.converter, 0);
});
test('unavailable private service preserves fallback and does not retry', async () => {
  const f = fixture({ convert() { throw new Error('offline'); } });
  assert.equal((await routeVpcOfficePreview(outer(), f.env, f.storage)).status, 503);
  assert.equal(f.calls.converter, 1);
});
test('native busy result preserves fallback', async () => {
  const f = fixture({ convert() { return new Response(null, { status: 503 }); } });
  assert.equal((await routeVpcOfficePreview(outer(), f.env, f.storage)).status, 503);
  assert.equal(f.calls.converter, 1);
});
test('cancellation is passed to the private service request', async () => {
  const controller = new AbortController();
  let observed = false;
  const f = fixture({ convert(request) {
    return new Promise(resolve => {
      request.signal.addEventListener('abort', () => {
        observed = true;
        resolve(new Response(null, { status: 504 }));
      }, { once: true });
      controller.abort();
    });
  } });
  assert.equal((await routeVpcOfficePreview(outer('doc', controller.signal), f.env, f.storage)).status, 504);
  assert.equal(observed, true);
  assert.equal(f.calls.converter, 1);
});
