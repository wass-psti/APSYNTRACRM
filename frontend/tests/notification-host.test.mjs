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
