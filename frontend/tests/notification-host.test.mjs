import test from "node:test";
import assert from "node:assert/strict";
import { createBackgroundNotificationRefresh, startNotificationHost } from "../notification-host.js";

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

function deterministicClock() {
  let time = 0, counter = 0;
  const timers = new Map();
  return {
    now: () => time,
    setTimer(callback, delay) {
      const id = ++counter;
      timers.set(id, { at: time + delay, callback });
      return id;
    },
    clearTimer: id => timers.delete(id),
    advance(ms) {
      const until = time + ms;
      for (;;) {
        const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > until) break;
        timers.delete(next[0]);
        time = next[1].at;
        next[1].callback();
      }
      time = until;
    },
  };
}

test("background bell waits for a quiet current route, coalesces and cannot starve", () => {
  const clock = deterministicClock();
  let busy = true, key = "overview";
  const executions = [];
  const scheduler = createBackgroundNotificationRefresh({
    foreground: () => ({ busy, key }),
    refresh: () => executions.push(clock.now()),
    ...clock,
  });
  scheduler.queue();
  scheduler.queue();
  clock.advance(300);
  assert.deepEqual(executions, []);
  busy = false;
  clock.advance(100);
  key = "materials";
  busy = true;
  clock.advance(200);
  assert.deepEqual(executions, []);
  busy = false;
  clock.advance(200);
  assert.equal(executions.length, 1);
  scheduler.queue();
  busy = true;
  clock.advance(1500);
  assert.equal(executions.length, 2);
  assert.equal(scheduler.pending(), false);
});

test("explicit bell refresh bypasses pending background load; reset cancels it", async () => {
  const target = makeTarget(), clock = deterministicClock();
  const auth = {isSignedIn: true, userId: USER};
  const context = {user_id: USER,workspace_id: WORKSPACE};
  let reads = 0;
  const host = startNotificationHost({
    auth, api: {}, eventTarget: target, getContext: () => context,
    getForegroundState: () => ({busy: true,key: "materials"}),
    backgroundClock: clock,
    createSources: ({workspaceId}) => ({
      async loadAll() { reads++; return makeSnapshot(workspaceId); },
      async markRead() {},
    }),
  });
  target.dispatchEvent(new Event("apsyntra:notifications:refresh-background"));
  clock.advance(800);
  assert.equal(reads, 0);
  const update = new Promise(resolve => target.addEventListener("apsyntra:notifications:update",resolve,{once:true}));
  target.dispatchEvent(new Event("apsyntra:notifications:refresh"));
  await update;
  assert.equal(reads,1);
  clock.advance(2000);
  assert.equal(reads,1);
  target.dispatchEvent(new Event("apsyntra:notifications:refresh-background"));
  target.dispatchEvent(new Event("apsyntra:notifications:reset"));
  auth.isSignedIn=false;
  clock.advance(2000);
  assert.equal(reads,1);
  assert.equal(host.getSnapshot(),null);
  host.dispose();
});
