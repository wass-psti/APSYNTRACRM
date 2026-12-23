import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPrivateOfficeBinding, routeOfficePreview } from '../../server/chatroom-office-private-binding.mjs';

const input = new Uint8Array([1,2,3,4]);
const pdf = '%PDF-1.7\nfixture';
const objectPath = [1,2,3,4].map(n => '00000000-0000-0000-0000-00000000000' + n).join('/');
const route = 'https://crm.example/APSYNTRACRM/api/chatroom/office-preview';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function fixture({ health = 204, warm = false, healthFetch, startupMs = 50 } = {}) {
  const calls = { start: 0, idle: 0, health: 0, convert: 0 };
  const container = {
    images: { base: 'pinned-image' }, running: warm,
    start(options) {
      calls.start++;
      assert.deepEqual(options, { image: 'pinned-image', instance: 'standard-3', enableInternet: false });
      this.running = true;
    },
    async setInactivityTimeout(ms) { calls.idle++; assert.equal(ms, 60000); },
    getTcpPort(port) {
      assert.equal(port, 8080);
      return { fetch: async request => {
        if (typeof request === 'string') {
          calls.health++;
          assert.equal(request, 'http://container/health');
          return healthFetch ? healthFetch() : new Response(null, {status: health});
        }
        calls.convert++;
        assert.equal(new URL(request.url).origin, 'http://container');
        assert.deepEqual([...request.headers], [['content-type','application/octet-stream']]);
        assert.deepEqual(new Uint8Array(await request.arrayBuffer()), input);
        return new Response(pdf,{headers:{'Content-Type':'application/pdf'}});
      }};
    },
  };
  return { container, calls, binding: createPrivateOfficeBinding(container,{instance:'standard-3',wait,startupMs}) };
}
function internal(format='doc', signal) {
  return new Request('http://chatroom-office.internal/convert/'+format,{method:'POST',body:input,signal,headers:{'Content-Type':'application/octet-stream','Authorization':'Bearer synthetic-do-not-forward'}});
}
for (const format of ['doc','xls','ppt','rtf']) {
  test('private conversion route '+format,async()=>{
    const {binding,calls}=fixture();
    assert.equal(await (await binding.fetch(internal(format))).text(),pdf);
    assert.deepEqual(calls,{start:1,idle:1,health:1,convert:1});
  });
}
test('warm instance resets idle timeout without restarting',async()=>{
  const {binding,calls}=fixture({warm:true});
  assert.equal((await binding.fetch(internal())).status,200);
  assert.deepEqual(calls,{start:0,idle:1,health:1,convert:1});
});
test('concurrent startup coalesces',async()=>{
  const {binding,calls}=fixture();
  assert.deepEqual((await Promise.all([binding.fetch(internal()),binding.fetch(internal('xls'))])).map(r=>r.status),[200,200]);
  assert.equal(calls.start,1); assert.equal(calls.health,1);
});
test('unready instance never receives original',async()=>{
  const {binding,calls}=fixture({health:503});
  assert.equal((await binding.fetch(internal())).status,503); assert.equal(calls.convert,0);
});
test('deadline returns even if health probe ignores cancellation',async()=>{
  const keepAlive=setTimeout(()=>{},500);
  try {
    const {binding,calls}=fixture({healthFetch:()=>new Promise(()=>{})});
    assert.equal((await binding.fetch(internal())).status,503);assert.equal(calls.convert,0);
  } finally { clearTimeout(keepAlive); }
});
test('caller cancellation during startup never forwards original; another caller can continue',async()=>{
  let ready;
  const {binding,calls}=fixture({healthFetch:()=>new Promise(resolve=>{ready=resolve}),startupMs:1000});
  const c=new AbortController();
  const first=binding.fetch(internal('doc',c.signal));
  const second=binding.fetch(internal('xls'));
  await wait(5); c.abort();
  assert.equal((await first).status,504);
  ready(new Response(null,{status:204}));
  assert.equal((await second).status,200);
  assert.equal(calls.start,1);assert.equal(calls.convert,1);
});
test('aborted request never starts instance',async()=>{
  const {binding,calls}=fixture(); const c=new AbortController();c.abort();
  assert.equal((await binding.fetch(internal('doc',c.signal))).status,504);assert.equal(calls.start,0);
});
test('unsupported path never starts instance',async()=>{
  const {binding,calls}=fixture();assert.equal((await binding.fetch(internal('pdf'))).status,404);assert.equal(calls.start,0);
});
function outer(token=true){return new Request(route,{method:'POST',headers:token?{Authorization:'Bearer fixture-caller'}:{},body:JSON.stringify({objectPath,format:'doc',sizeBytes:input.length})})}
test('static routes retain asset response',async()=>{
  const r=await routeOfficePreview(new Request('https://crm.example/APSYNTRACRM/'),{ASSETS:{fetch:async()=>new Response('asset')}});assert.equal(await r.text(),'asset');
});
test('unconfigured converter fails gracefully',async()=>{
  assert.equal((await routeOfficePreview(outer(),{})).status,503);
});
test('denied Storage read never obtains container stub',async()=>{
  const env={SUPABASE_URL:'https://storage.example',SUPABASE_PUBLISHABLE_KEY:'public',CHATROOM_OFFICE:{getByName(){assert.fail('must not start private conversion')}}};
  assert.equal((await routeOfficePreview(outer(),env,async()=>new Response(null,{status:403}))).status,403);
});
test('signed Storage to private native binding end-to-end contract',async()=>{
  const {binding,calls}=fixture();
  const env={SUPABASE_URL:'https://storage.example',SUPABASE_PUBLISHABLE_KEY:'public',CHATROOM_OFFICE:{getByName(name){assert.equal(name,'office-preview');return binding;}}};
  const r=await routeOfficePreview(outer(),env,async(url,init)=>{
    assert.equal(url.origin,'https://storage.example'); assert.equal(init.headers.Authorization,'Bearer fixture-caller');return new Response(input);
  });
  assert.equal(r.status,200);assert.equal(await r.text(),pdf);assert.equal(calls.convert,1);
});
