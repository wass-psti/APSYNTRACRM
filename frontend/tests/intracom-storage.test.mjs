import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoStorage} from '../apps/Intracom/storage.js';
import {createFixtures} from '../apps/Intracom/fixtures.js';
import {changeThread} from '../apps/Intracom/domain.js';
function memory(){const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};}
const state=()=>({threads:createFixtures(),notifications:[],nextId:7,drafts:{},preferences:{}});
test('synthetic state round trips and account namespaces stay separate',()=>{
  const storage=memory(), a=createDemoStorage(storage,'a'), b=createDemoStorage(storage,'b'), value=state();
  value.drafts['demo-1']={title:'Synthetic draft'};
  value.notifications.push({id:1,read:false});
  assert.equal(a.save(value),true);
  assert.deepEqual(a.load(),{...value,version:1});
  assert.equal(b.load(),null);
  assert.equal(createDemoStorage(storage,'').save(value),false);
});
test('unavailable or invalid storage falls back without throwing',()=>{
  const broken=createDemoStorage({getItem(){throw Error('blocked');},setItem(){throw Error('quota');}},'a');
  assert.equal(broken.load(),null);assert.equal(broken.save(state()),false);
  const storage=memory();storage.setItem('intracom-demo:v1:a','{"version":2}');
  assert.equal(createDemoStorage(storage,'a').load(),null);
});
test('priority changes preserve thread identity and reject invalid values',()=>{
  const t=createFixtures()[0], actor='demo-1';
  const updated=changeThread(t,{action:'update',priority:'High'},{actor});
  assert.equal(updated.priority,'High');assert.equal(updated.id,t.id);
  assert.equal(updated.history.length,t.history.length+1);
  assert.throws(()=>changeThread(t,{action:'update',priority:'Invalid'},{actor}),/priority/);
});

function memoryWithState(value) {
  const data = new Map();
  if (value !== undefined) {
    data.set("intracom-demo:v1:demo-user", JSON.stringify(value));
  }
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, nextValue) {
      data.set(key, nextValue);
    },
  };
}

test("valid persisted discussions and user drafts remain available", () => {
  const threads = createFixtures(new Date("2026-12-03T08:00:00.000Z"));
  const value = {
    version: 1,
    threads,
    notifications: [
      {
        id: 1,
        recipient: "demo-1",
        thread: "0001",
        target: "0001:1",
        text: "Published · Site survey information missing",
        read: false,
      },
    ],
    nextId: 7,
    drafts: { "demo-2": { title: "Saved draft" } },
    preferences: { "demo-2": { mute: true } },
  };
  const storage = createDemoStorage(memoryWithState(value), "demo-user");

  const loaded = storage.load();

  assert.equal(loaded.threads.length, threads.length);
  assert.equal(loaded.threads[0].title, threads[0].title);
  assert.deepEqual(loaded.threads[0].history, threads[0].history);
  assert.equal(loaded.notifications[0].text, value.notifications[0].text);
  assert.equal(loaded.drafts["demo-2"].title, "Saved draft");
  assert.equal(loaded.preferences["demo-2"].mute, true);
});

test("a wholly malformed persisted thread list falls back to application fixtures", () => {
  const storage = createDemoStorage(
    memoryWithState({
      version: 1,
      threads: [null],
      notifications: [],
      nextId: 7,
      drafts: {},
      preferences: {},
    }),
    "demo-user",
  );

  assert.equal(storage.load(), null);
});

test("legacy records receive safe defaults without losing discussion content", () => {
  const legacyThread = {
    id: "0099",
    reference: "IC-0099",
    department: "IT",
    type: "Issue",
    title: "Legacy saved discussion",
    body: "Existing discussion content must remain available.",
    author: "demo-1",
    status: "Open",
    createdAt: "2026-12-03T08:00:00.000Z",
    lastActivity: "2026-12-03T08:30:00.000Z",
  };
  const storage = createDemoStorage(
    memoryWithState({
      version: 1,
      threads: [legacyThread],
      notifications: [null],
      nextId: 7,
      drafts: [],
      preferences: null,
    }),
    "demo-user",
  );

  const loaded = storage.load();

  assert.equal(loaded.threads.length, 1);
  assert.equal(loaded.threads[0].title, legacyThread.title);
  assert.equal(loaded.threads[0].body, legacyThread.body);
  assert.equal(loaded.threads[0].priority, "Normal");
  assert.deepEqual(loaded.threads[0].replies, []);
  assert.deepEqual(loaded.threads[0].history, []);
  assert.deepEqual(loaded.threads[0].readBy, []);
  assert.deepEqual(loaded.threads[0].followers, ["demo-1"]);
  assert.equal(loaded.nextId, 100);
  assert.deepEqual(loaded.notifications, []);
  assert.deepEqual(loaded.drafts, {});
  assert.deepEqual(loaded.preferences, {});
});

test("valid records survive alongside malformed records", () => {
  const validThread = createFixtures()[0];
  const storage = createDemoStorage(
    memoryWithState({
      version: 1,
      threads: [validThread, null, { id: "broken" }],
      notifications: [],
      nextId: 7,
      drafts: {},
      preferences: {},
    }),
    "demo-user",
  );

  const loaded = storage.load();

  assert.equal(loaded.threads.length, 1);
  assert.equal(loaded.threads[0].id, validThread.id);
  assert.equal(loaded.threads[0].title, validThread.title);
});
