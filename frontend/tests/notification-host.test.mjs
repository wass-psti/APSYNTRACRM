import test from "node:test";
import assert from "node:assert/strict";
import { startNotificationHost } from "../notification-host.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const OTHER_WORKSPACE = "33333333-3333-4333-8333-333333333333";
const NOTIFICATION_ID = "44444444-4444-4444-8444-444444444444";
const AT = "2026-12-10T10:00:00.000Z";

function makeSnapshot(workspaceId, unread = true) {
  return {
    workspaceId,
    userId: USER,
    sources: [{
      source: "order-intake",
      status: "success",
      unreadCount: unread ? 1 : 0,
      pendingCount: 0,
      items: [{
        id: "order-intake:" + NOTIFICATION_ID,
        source: "order-intake",
        sourceId: NOTIFICATION_ID,
        kind: "order_update",
        title: "Purchase order approved",
        message: "PO-2026-001",
        createdAt: AT,
        href: "#/order-intake/all-orders/record/" + NOTIFICATION_ID,
        isUnread: unread,
        requiresAction: false,
        metadata: {},
      }],
    }],
  };
}

function makeTarget() {
  return new EventTarget();
}

test("loads and publishes the current signed user's unified snapshot", async () => {
  const target = makeTarget();
  const auth = { isSignedIn: true, userId: USER };
  const context = { user_id: USER, workspace_id: WORKSPACE };
  const updates = [];
  const calls = [];
  let markReadCalls = 0;
  target.addEventListener("apsyntra:notifications:update", (event) => updates.push(event.detail));

  const host = startNotificationHost({
    auth,
    api: {},
    getContext: () => context,
    getTimeTrackerModel: async () => ({ total: 2, items: [] }),
    eventTarget: target,
    createSources: ({ workspaceId }) => ({
      async loadAll({ timeTrackerModel }) {
        calls.push({ workspaceId, timeTrackerModel });
        return makeSnapshot(workspaceId);
      },
      async markRead() {
        markReadCalls += 1;
      },
    }),
  });

  const result = await host.refresh();

  assert.equal(result.userId, USER);
  assert.equal(result.workspaceId, WORKSPACE);
  assert.equal(result.unreadCount, 1);
  assert.equal(result.items.length, 1);
  assert.equal(updates.length, 1);
  assert.equal(calls[0].timeTrackerModel.total, 2);
  assert.equal(markReadCalls, 0);
  host.dispose();
});

test("preserves a TimeTracker read failure for source-level reporting", async () => {
  const target = makeTarget();
  const auth = { isSignedIn: true, userId: USER };
  const context = { user_id: USER, workspace_id: WORKSPACE };
  let received = null;

  const host = startNotificationHost({
    auth,
    api: {},
    getContext: () => context,
    getTimeTrackerModel: async () => {
      throw new Error("TimeTracker read failed");
    },
    eventTarget: target,
    createSources: () => ({
      async loadAll(options) {
        received = options;
        return makeSnapshot(WORKSPACE);
      },
      async markRead() {},
    }),
  });

  await host.refresh();
  assert.equal(received.timeTrackerModel, null);
  assert.match(received.timeTrackerError.message, /TimeTracker read failed/);
  host.dispose();
});

test("marks unread items through their source adapter and refreshes persisted state", async () => {
  const target = makeTarget();
  const auth = { isSignedIn: true, userId: USER };
  const context = { user_id: USER, workspace_id: WORKSPACE };
  const calls = [];
  let unread = true;

  const host = startNotificationHost({
    auth,
    api: {},
    getContext: () => context,
    eventTarget: target,
    createSources: () => ({
      async loadAll() {
        return makeSnapshot(WORKSPACE, unread);
      },
      async markRead(item) {
        calls.push(item.id);
        unread = false;
      },
    }),
  });

  await host.refresh();
  const item = host.getSnapshot().items[0];
  assert.equal(await host.markRead(item), true);
  assert.deepEqual(calls, ["order-intake:" + NOTIFICATION_ID]);
  assert.equal(host.getSnapshot().unreadCount, 0);
  assert.equal(host.getSnapshot().items[0].isUnread, false);
  host.dispose();
});

test("opens notifications through the existing application navigation callback", async () => {
  const target = makeTarget();
  const auth = { isSignedIn: true, userId: USER };
  const context = { user_id: USER, workspace_id: WORKSPACE };
  const opened = [];
  const host = startNotificationHost({
    auth,
    api: {},
    getContext: () => context,
    eventTarget: target,
    onOpen: (item) => opened.push(item.id),
    createSources: () => ({
      async loadAll() { return makeSnapshot(WORKSPACE); },
      async markRead() {},
    }),
  });

  await host.refresh();
  target.dispatchEvent(new CustomEvent("apsyntra:notifications:open", {
    detail: host.getSnapshot().items[0],
  }));

  assert.deepEqual(opened, ["order-intake:" + NOTIFICATION_ID]);
  host.dispose();
});

test("coalesces concurrent refreshes within the same signed workspace", async () => {
  const target = makeTarget();
  const auth = { isSignedIn: true, userId: USER };
  const context = { user_id: USER, workspace_id: WORKSPACE };
  let calls = 0;
  let release;
  const host = startNotificationHost({
    auth,
    api: {},
    getContext: () => context,
    eventTarget: target,
    createSources: () => ({
      async loadAll() {
        calls += 1;
        return new Promise((resolve) => {
          release = () => resolve(makeSnapshot(WORKSPACE));
        });
      },
      async markRead() {},
    }),
  });

  const first = host.refresh();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const second = host.refresh();
  release();
  await Promise.all([first, second]);
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(calls, 1);
  host.dispose();
});

test("drops stale responses when the workspace changes during a read", async () => {
  const target = makeTarget();
  const auth = { isSignedIn: true, userId: USER };
  const context = { user_id: USER, workspace_id: WORKSPACE };
  const updates = [];
  let releaseFirst;
  let created = 0;
  target.addEventListener("apsyntra:notifications:update", (event) => updates.push(event.detail));

  const host = startNotificationHost({
    auth,
    api: {},
    getContext: () => context,
    eventTarget: target,
    createSources: ({ workspaceId }) => {
      created += 1;
      return {
        async loadAll() {
          if (workspaceId === WORKSPACE) {
            return new Promise((resolve) => {
              releaseFirst = () => resolve(makeSnapshot(WORKSPACE));
            });
          }
          return makeSnapshot(workspaceId);
        },
        async markRead() {},
      };
    },
  });

  const first = host.refresh();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(typeof releaseFirst, "function");
  context.workspace_id = OTHER_WORKSPACE;
  void host.refresh();
  releaseFirst();
  await first;
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(created, 2);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].workspaceId, OTHER_WORKSPACE);
  host.dispose();
});

test("clears inbox state on session reset and rejects unsigned refreshes", async () => {
  const target = makeTarget();
  const auth = { isSignedIn: true, userId: USER };
  const context = { user_id: USER, workspace_id: WORKSPACE };
  let resets = 0;
  target.addEventListener("apsyntra:notifications:reset", () => resets++);

  const host = startNotificationHost({
    auth,
    api: {},
    getContext: () => context,
    eventTarget: target,
    createSources: () => ({
      async loadAll() { return makeSnapshot(WORKSPACE); },
      async markRead() {},
    }),
  });

  await host.refresh();
  target.dispatchEvent(new Event("apsyntra:notifications:reset"));
  assert.equal(host.getSnapshot(), null);
  auth.isSignedIn = false;
  assert.equal(await host.refresh(), null);
  assert.ok(resets >= 1);
  host.dispose();
});

test("FuelTrans polling merges into the signed bell and discards stale workspace responses",async()=>{
 const target=makeTarget();
 let poll,resolve;
 target.setInterval=callback=>{poll=callback;return 1;};
 target.clearInterval=id=>assert.equal(id,1);
 const context={user_id:USER,workspace_id:WORKSPACE};
 const host=startNotificationHost({
  auth:{isSignedIn:true,userId:USER},api:{},getContext:()=>context,eventTarget:target,
  createSources:()=>({
   loadAll:async()=>makeSnapshot(WORKSPACE),
   loadFuelTrans:()=>new Promise(done=>{resolve=done;})
  })
 });
 await host.refresh();
 const first=poll();
 resolve({items:[{...makeSnapshot(WORKSPACE).sources[0].items[0],source:"fueltrans",
  id:"fueltrans:"+NOTIFICATION_ID}],unreadCount:1,pendingCount:0});
 await first;
 assert.equal(host.getSnapshot().unreadCount,2);
 assert.deepEqual(host.getSnapshot().items.map(i=>i.source).sort(),["fueltrans","order-intake"]);
 const stale=poll();
 context.workspace_id=OTHER_WORKSPACE;
 resolve(null);
 await stale;
 assert.equal(host.getSnapshot().unreadCount,2);
 host.dispose();
});

test("background overload waits with bounded exponential delay, then restores normal polling", async () => {
  const target = makeTarget();
  target.document = Object.assign(new EventTarget(), {visibilityState: "visible"});
  let poll, clock = 0, calls = 0, shouldFail = true;
  target.setInterval = callback => (poll = callback, 1);
  const host = startNotificationHost({
    auth: {isSignedIn: true, userId: USER}, api: {},
    getContext: () => ({user_id: USER, workspace_id: WORKSPACE}),
    eventTarget: target, now: () => clock, random: () => 0.5,
    createSources: () => ({
      loadAll: async () => makeSnapshot(WORKSPACE),
      loadFuelTrans: async () => {
        calls++;
        if (shouldFail) throw Object.assign(new Error("busy"), {status: 503});
        return {items: [], unreadCount: 0, pendingCount: 0};
      }
    })
  });
  await host.refresh();
  const original = host.getSnapshot();
  for (const [time, expectedCalls] of [[30000,1],[60000,1],[90000,1],[120000,2],
    [150000,2],[240000,2],[270000,3],[510000,3],[540000,4],[810000,4],[840000,5]]) {
    clock = time;
    await poll();
    assert.equal(calls, expectedCalls, "time " + time);
  }
  assert.equal(host.getSnapshot(), original);
  clock = 1140000; shouldFail = false;
  await poll();
  assert.equal(calls, 6);
  clock += 30000;
  await poll();
  assert.equal(calls, 7);
  host.dispose();
});

test("temporary full-refresh failure stops passive bursts, retries while visible, and leaves manual refresh available", async () => {
  const target = makeTarget();
  target.document = Object.assign(new EventTarget(), {visibilityState: "visible"});
  let poll, clock = 0, full = 0, fail = true;
  target.setInterval = callback => (poll = callback, 1);
  const host = startNotificationHost({
    auth: {isSignedIn:true,userId:USER}, api:{},
    getContext:()=>({user_id:USER,workspace_id:WORKSPACE}), eventTarget:target,
    now:()=>clock, random:()=>0,
    createSources:()=>({
      loadAll:async()=>{
        full++;
        if (fail) return {...makeSnapshot(WORKSPACE),sources:[
          {source:"order-intake",status:"error",items:[],unreadCount:0,pendingCount:0,transient:true,error:"temporarily busy"}
        ]};
        return makeSnapshot(WORKSPACE);
      },
      loadFuelTrans:async()=>{throw new Error("full retry must run first");}
    })
  });
  await host.refresh();
  for(let i=0;i<20;i++) target.dispatchEvent(new Event("focus"));
  target.dispatchEvent(new Event("apsyntra:notifications:background-refresh"));
  await poll();
  assert.equal(full,1);
  clock=30000;
  await host.refresh(); // deliberate request bypasses cooldown
  assert.equal(full,2);
  clock=150000;
  target.document.visibilityState="hidden";
  await poll();
  assert.equal(full,2);
  target.document.visibilityState="visible";
  fail=false;
  await poll();
  assert.equal(full,3);
  assert.equal(host.getSnapshot().unreadCount,1);
  target.dispatchEvent(new Event("focus"));
  target.document.dispatchEvent(new Event("visibilitychange"));
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(full,3);
  clock+=6000;
  target.dispatchEvent(new Event("focus"));
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(full,4);
  host.dispose();
});

test("passive focus cannot overlap an active poll and scope change does not inherit cooldown", async () => {
  const target = makeTarget();
  let poll, clock = 0, calls = 0, release;
  target.setInterval = callback => (poll = callback, 1);
  const context = {user_id:USER,workspace_id:WORKSPACE};
  const host = startNotificationHost({
    auth:{isSignedIn:true,userId:USER},api:{},getContext:()=>context,eventTarget:target,
    now:()=>clock,random:()=>0,
    createSources:({workspaceId})=>({
      loadAll:async()=>{calls++;return makeSnapshot(workspaceId);},
      loadFuelTrans:()=>new Promise((_,reject)=>{release=reject;})
    })
  });
  await host.refresh();
  clock=30000;
  const pending=poll();
  target.dispatchEvent(new Event("focus"));
  assert.equal(calls,1);
  release(Object.assign(new Error("timeout"),{code:"57014"}));
  await pending;
  target.dispatchEvent(new Event("focus"));
  assert.equal(calls,1);
  context.workspace_id=OTHER_WORKSPACE;
  target.dispatchEvent(new Event("focus"));
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(calls,2);
  assert.equal(host.getSnapshot().workspaceId,OTHER_WORKSPACE);
  host.dispose();
});

test("healthy notifications keep Board minute cadence and hide inactive tabs; user action remains immediate", async () => {
  const target=makeTarget();
  target.document=Object.assign(new EventTarget(),{visibilityState:"visible"});
  let poll, clock=0, fuel=0, boards=0;
  target.setInterval=callback=>(poll=callback,1);
  const empty={items:[],unreadCount:0,pendingCount:0};
  const host=startNotificationHost({
    auth:{isSignedIn:true,userId:USER},api:{},getContext:()=>({user_id:USER,workspace_id:WORKSPACE}),
    eventTarget:target,now:()=>clock,random:()=>0,
    createSources:()=>({
      loadAll:async()=>({...makeSnapshot(WORKSPACE),sources:[...makeSnapshot(WORKSPACE).sources,{source:"boards",status:"success",...empty}]}),
      loadFuelTrans:async()=>{fuel++;return empty;},
      loadBoardMentions:async()=>{boards++;return empty;}
    })
  });
  await host.refresh();
  clock=30000; await poll(); assert.deepEqual([fuel,boards],[1,0]);
  clock=60000; await poll(); assert.deepEqual([fuel,boards],[2,1]);
  clock=90000; target.document.visibilityState="hidden"; await poll();
  assert.deepEqual([fuel,boards],[2,1]);
  target.document.visibilityState="visible";
  target.dispatchEvent(new Event("apsyntra:fueltrans:created"));
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual([fuel,boards],[3,1]);
  host.dispose();
});

test("finite Chatroom mute schedules one scoped expiry refresh, cleared on reset", async () => {
  const target = makeTarget();
  let now = 100000, runs = 0, task, cleared = 0;
  target.setTimeout = (callback, delay) => { task={callback,delay}; return 1; };
  target.clearTimeout = () => { cleared++; task=null; };
  const host=startNotificationHost({
    auth:{isSignedIn:true,userId:USER}, api:{}, eventTarget:target, now:()=>now,
    getContext:()=>({user_id:USER,workspace_id:WORKSPACE}),
    createSources:()=>({async loadAll(){
      runs++;
      return {...makeSnapshot(WORKSPACE),sources:[{source:"chatroom",status:"success",items:[],unreadCount:0,pendingCount:0,...(runs===1?{nextMuteExpiryAt:110000}:{})}]};
    }})
  });
  await host.refresh();
  assert.equal(task.delay,10050);
  const callback=task.callback;
  now=110050; callback();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(runs,2);
  host.dispose();
  assert.equal(host.getSnapshot(),null);
});


// Fake clock: expiry callbacks are independent of the pre-existing 30s poll.
function makeMuteExpiryFixture({expiry = 45000} = {}) {
  const target = makeTarget();
  target.document = Object.assign(new EventTarget(), {visibilityState: "visible"});
  const context = {user_id: USER, workspace_id: WORKSPACE};
  const auth = {isSignedIn: true, userId: USER};
  let clock = 0, timerId = 0, poll, full = 0, fuel = 0, marked = 0;
  let pollRead = async () => ({items: [], unreadCount: 0, pendingCount: 0});
  let fullRead = async workspaceId => {
    const muted = clock < expiry;
    return {
      ...makeSnapshot(workspaceId),
      sources: [{
        source: "chatroom", status: "success",
        items: muted ? [] : [{
          ...makeSnapshot(workspaceId).sources[0].items[0],
          id: "chatroom:message-1", source: "chatroom"
        }],
        unreadCount: muted ? 0 : 1, pendingCount: 0,
        ...(muted ? {nextMuteExpiryAt: expiry} : {})
      }]
    };
  };
  const timers = new Map();
  target.setInterval = callback => (poll = callback, 1);
  target.clearInterval = () => {};
  target.setTimeout = (callback, delay) => {
    timers.set(++timerId, {callback, at: clock + delay});
    return timerId;
  };
  target.clearTimeout = id => timers.delete(id);
  const host = startNotificationHost({
    auth, api: {}, getContext: () => context, eventTarget: target,
    now: () => clock, random: () => 0,
    createSources: ({workspaceId}) => ({
      async loadAll() { full++; return fullRead(workspaceId); },
      async loadFuelTrans() { fuel++; return pollRead(); },
      async markRead() { marked++; }
    })
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  return {
    host, target, context, auth, timers, settle,
    setPoll: read => { pollRead = read; },
    setFull: read => { fullRead = read; },
    stats: () => ({full, fuel, marked, unread: host.getSnapshot()?.unreadCount}),
    poll: () => poll(),
    async advance(time) {
      clock = time;
      for (const [id, task] of [...timers]) {
        if (task.at <= clock) {
          timers.delete(id);
          task.callback();
        }
      }
      await settle();
    }
  };
}

test("Chatroom mute expiry survives a running FuelTrans poll without another poll or focus", async () => {
  const f = makeMuteExpiryFixture();
  await f.host.refresh();
  let release;
  f.setPoll(() => new Promise(resolve => { release = resolve; }));
  await f.advance(30000);
  const pending = f.poll();
  await f.advance(45050);
  assert.deepEqual(f.stats(), {full:1, fuel:1, marked:0, unread:0});
  release({items: [], unreadCount: 0, pendingCount: 0});
  await pending;
  await f.settle();
  assert.deepEqual(f.stats(), {full:2, fuel:1, marked:0, unread:1});
  assert.equal(f.timers.size, 0);
  f.host.dispose();
});

test("Chatroom mute expiry waits through a cooldown armed after the deadline timer", async () => {
  const f = makeMuteExpiryFixture();
  await f.host.refresh();
  f.setPoll(async () => { throw Object.assign(new Error("busy"), {status:503}); });
  await f.advance(30000);
  await f.poll();
  await f.advance(45050);
  assert.deepEqual(f.stats(), {full:1, fuel:1, marked:0, unread:0});
  assert.equal(f.timers.size, 1);
  assert.equal([...f.timers.values()][0].at, 90000);
  await f.advance(89999);
  assert.equal(f.stats().full, 1);
  await f.advance(90000);
  assert.deepEqual(f.stats(), {full:2, fuel:1, marked:0, unread:1});
  assert.equal(f.timers.size, 0);
  f.host.dispose();
});

test("Chatroom mute expiry resumes only when a hidden tab becomes visible", async () => {
  const f = makeMuteExpiryFixture();
  await f.host.refresh();
  f.target.document.visibilityState = "hidden";
  await f.advance(45050);
  assert.equal(f.stats().full, 1);
  assert.equal(f.timers.size, 0);
  f.target.document.visibilityState = "visible";
  f.target.document.dispatchEvent(new Event("visibilitychange"));
  f.target.dispatchEvent(new Event("focus"));
  await f.settle();
  assert.deepEqual(f.stats(), {full:2, fuel:0, marked:0, unread:1});
  assert.equal(f.timers.size, 0);
  f.host.dispose();
});

test("Chatroom mute expiry abandons an old workspace even if its poll completes", async () => {
  const f = makeMuteExpiryFixture();
  await f.host.refresh();
  let release;
  f.setPoll(() => new Promise(resolve => { release = resolve; }));
  await f.advance(30000);
  const pending = f.poll();
  await f.advance(45050);
  f.context.workspace_id = OTHER_WORKSPACE;
  f.host.reset();
  await f.host.refresh();
  release({items: [], unreadCount: 0, pendingCount: 0});
  await pending;
  await f.settle();
  assert.equal(f.host.getSnapshot().workspaceId, OTHER_WORKSPACE);
  assert.deepEqual(f.stats(), {full:2, fuel:1, marked:0, unread:1});
  assert.equal(f.timers.size, 0);
  f.host.dispose();
});

test("Chatroom expiry is retained after a transient full refresh failure and retried once", async () => {
  const f = makeMuteExpiryFixture();
  await f.host.refresh();
  f.setFull(async workspaceId => ({
    ...makeSnapshot(workspaceId),
    sources: [{source:"chatroom", status:"error", transient:true, items:[], unreadCount:0, pendingCount:0}]
  }));
  await f.advance(45050);
  assert.equal(f.stats().full, 2);
  assert.equal(f.timers.size, 1);
  assert.equal([...f.timers.values()][0].at, 105050);
  f.setFull(async workspaceId => ({
    ...makeSnapshot(workspaceId),
    sources: [{source:"chatroom", status:"success", unreadCount:1, pendingCount:0,
      items:[{...makeSnapshot(workspaceId).sources[0].items[0], source:"chatroom", id:"chatroom:message-1"}]}]
  }));
  await f.advance(105050);
  assert.deepEqual(f.stats(), {full:3, fuel:0, marked:0, unread:1});
  assert.equal(f.timers.size, 0);
  f.host.dispose();
});


test("Chatroom expiry is rechecked when a full refresh observed the mute before its deadline", async () => {
  const f = makeMuteExpiryFixture();
  await f.host.refresh();
  let release;
  f.setFull(workspaceId => new Promise(resolve => { release = () => resolve({
    ...makeSnapshot(workspaceId),
    sources:[{source:"chatroom",status:"success",nextMuteExpiryAt:45000,items:[],unreadCount:0,pendingCount:0}]
  }); }));
  await f.advance(44000);
  const pending = f.host.refresh();
  await f.settle();
  await f.advance(45050);
  assert.equal(f.stats().full, 2);
  release();
  await pending;
  assert.equal([...f.timers.values()][0].at, 50050);
  f.setFull(async workspaceId => ({
    ...makeSnapshot(workspaceId),
    sources:[{source:"chatroom",status:"success",unreadCount:1,pendingCount:0,
      items:[{...makeSnapshot(workspaceId).sources[0].items[0],source:"chatroom",id:"chatroom:message-1"}]}]
  }));
  await f.advance(50050);
  assert.deepEqual(f.stats(), {full:3, fuel:0, marked:0, unread:1});
  assert.equal(f.timers.size, 0);
  f.host.dispose();
});

test("Chatroom expiry reset cancels a previously queued callback without disturbing a new scope", async () => {
  const f = makeMuteExpiryFixture();
  await f.host.refresh();
  const oldCallback = [...f.timers.values()][0].callback;
  f.context.workspace_id = OTHER_WORKSPACE;
  f.host.reset();
  await f.host.refresh();
  assert.equal(f.timers.size, 1);
  oldCallback();
  assert.equal(f.stats().full, 2);
  assert.equal(f.timers.size, 1);
  await f.advance(45050);
  assert.equal(f.stats().full, 3);
  assert.equal(f.host.getSnapshot().workspaceId, OTHER_WORKSPACE);
  assert.equal(f.timers.size, 0);
  f.host.dispose();
});

test("explicit preference receipt queues one fresh snapshot behind the prior in-flight read", async () => {
 const target=makeTarget(),auth={isSignedIn:true,userId:USER},context={user_id:USER,workspace_id:WORKSPACE};
 let resolveInitial,entered,loads=0;const started=new Promise(r=>{entered=r;});
 const held=new Promise(r=>{resolveInitial=r;});
 const snapshots=[];target.addEventListener("apsyntra:notifications:update",e=>snapshots.push(e.detail));
 const host=startNotificationHost({auth,api:{},getContext:()=>context,getTimeTrackerModel:async()=>null,eventTarget:target,
  createSources:()=>({async loadAll(){loads++;if(loads===1){entered();await held;return makeSnapshot(WORKSPACE,true);}return makeSnapshot(WORKSPACE,false);},async markRead(){}})});
 const first=host.refresh();await started;
 const repeated=[host.refresh(),host.refresh({queueCurrent:true}),host.refresh({queueCurrent:true})];
 assert.equal(loads,1);resolveInitial();await Promise.all([first,...repeated]);
 await new Promise(r=>setImmediate(r));
 assert.equal(loads,2);assert.equal(snapshots.at(-1).unreadCount,0);host.dispose();
});
