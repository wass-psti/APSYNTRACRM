import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateNotificationSources,
  filterNotificationItems,
  notificationBadgeCount,
  notificationSourceCounts,
} from "../notification-inbox.js";

const AT = "2026-12-10T10:00:00.000Z";
const OLDER = "2026-12-09T10:00:00.000Z";

function item(source, id, values = {}) {
  return {
    id: source + ":" + id,
    source,
    sourceId: id,
    kind: "update",
    title: source + " update",
    message: "A notification message",
    createdAt: AT,
    href: "#/" + source,
    isUnread: false,
    requiresAction: false,
    metadata: {},
    ...values,
  };
}

function snapshot() {
  return {
    workspaceId: "11111111-1111-4111-8111-111111111111",
    userId: "22222222-2222-4222-8222-222222222222",
    sources: [
      {
        source: "order-intake",
        status: "success",
        unreadCount: 2,
        pendingCount: 0,
        items: [
          item("order-intake", "order-1", { isUnread: true }),
          item("order-intake", "order-2", { createdAt: OLDER, isUnread: false }),
        ],
      },
      {
        source: "timetracker",
        status: "success",
        unreadCount: 0,
        pendingCount: 3,
        items: [
          item("timetracker", "ot-1", { requiresAction: true }),
        ],
      },
      {
        source: "intracom",
        status: "success",
        unreadCount: 0,
        pendingCount: 0,
        items: [],
      },
      {
        source: "chatroom",
        status: "success",
        unreadCount: 0,
        pendingCount: 0,
        items: [],
      },
      {
        source: "fm1",
        status: "success",
        unreadCount: 1,
        pendingCount: 0,
        items: [
          item("fm1", "ticket-1", { isUnread: true, title: "Assigned ticket" }),
        ],
      },
    ],
  };
}

test("aggregates source items in deterministic newest-first order", () => {
  const result = aggregateNotificationSources(snapshot());

  assert.deepEqual(result.items.map((row) => row.id), [
    "fm1:ticket-1",
    "order-intake:order-1",
    "timetracker:ot-1",
    "order-intake:order-2",
  ]);
  assert.equal(result.workspaceId, snapshot().workspaceId);
  assert.equal(result.userId, snapshot().userId);
});

test("keeps unread messages separate from action-required approvals", () => {
  const result = aggregateNotificationSources(snapshot());

  assert.equal(result.unreadCount, 3);
  assert.equal(result.pendingCount, 3);
  assert.equal(result.unreadItemCount, 2);
  assert.equal(result.actionItemCount, 1);
});

test("deduplicates repeated source identities without losing unread state", () => {
  const data = snapshot();
  const duplicate = item("order-intake", "order-1", {
    createdAt: "2026-12-10T11:00:00.000Z",
    isUnread: false,
    title: "Updated projection",
  });
  data.sources[0].items.push(duplicate);

  const result = aggregateNotificationSources(data);
  const matches = result.items.filter((row) => row.id === "order-intake:order-1");

  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, "Updated projection");
  assert.equal(matches[0].isUnread, true);
});

test("filters by unread, action-required, source and text query", () => {
  const result = aggregateNotificationSources(snapshot());

  assert.deepEqual(
    filterNotificationItems(result, { filter: "unread" }).map((row) => row.source),
    ["fm1", "order-intake"],
  );
  assert.deepEqual(
    filterNotificationItems(result, { filter: "action" }).map((row) => row.source),
    ["timetracker"],
  );
  assert.equal(
    filterNotificationItems(result, { source: "fm1", query: "assigned" }).length,
    1,
  );
  assert.equal(
    filterNotificationItems(result, { source: "chatroom" }).length,
    0,
  );
});

test("keeps a failed source visible as a source-level failure without blocking others", () => {
  const data = snapshot();
  const intracom = data.sources.find((source) => source.source === "intracom");
  Object.assign(intracom, {
    status: "error",
    unreadCount: 99,
    pendingCount: 99,
    items: [item("intracom", "must-not-appear", { isUnread: true })],
    error: "Temporary read failure",
  });

  const result = aggregateNotificationSources(data);

  assert.deepEqual(result.failedSources, ["intracom"]);
  assert.equal(result.sources.find((row) => row.source === "intracom").unreadCount, 0);
  assert.equal(result.sources.find((row) => row.source === "intracom").pendingCount, 0);
  assert.equal(result.items.some((row) => row.source === "intracom"), false);
  assert.ok(result.items.some((row) => row.source === "fm1"));
});

test("reports missing sources instead of treating them as empty", () => {
  const data = snapshot();
  data.sources = data.sources.filter((source) => source.source !== "chatroom");
  const result = aggregateNotificationSources(data);
  const chatroom = result.sources.find((source) => source.source === "chatroom");

  assert.equal(chatroom.status, "error");
  assert.match(chatroom.error, /missing/i);
  assert.deepEqual(result.failedSources, ["chatroom"]);
});

test("invalid source counts become source failures rather than false zero counts", () => {
  const data = snapshot();
  const fm1 = data.sources.find((source) => source.source === "fm1");
  fm1.unreadCount = -1;
  const result = aggregateNotificationSources(data);
  const source = result.sources.find((row) => row.source === "fm1");

  assert.equal(source.status, "error");
  assert.equal(source.unreadCount, 0);
  assert.equal(source.itemCount, 0);
  assert.ok(result.failedSources.includes("fm1"));
  assert.equal(result.items.some((item) => item.source === "fm1"), false);
});

test("preserves page-scoped count metadata through source aggregation", () => {
  const data = snapshot();
  const order = data.sources.find((source) => source.source === "order-intake");
  order.countsPartial = true;

  const result = aggregateNotificationSources(data);
  const orderResult = result.sources.find((source) => source.source === "order-intake");
  const exposed = notificationSourceCounts(result).find((source) => source.source === "order-intake");

  assert.equal(orderResult.countsPartial, true);
  assert.equal(exposed.countsPartial, true);
});

test("rejects source counts smaller than returned unread and action-required items", () => {
  const data = snapshot();
  const order = data.sources.find((source) => source.source === "order-intake");
  const timeTracker = data.sources.find((source) => source.source === "timetracker");
  order.unreadCount = 0;
  timeTracker.pendingCount = 0;

  const result = aggregateNotificationSources(data);
  const orderResult = result.sources.find((source) => source.source === "order-intake");
  const timeTrackerResult = result.sources.find((source) => source.source === "timetracker");

  assert.equal(orderResult.status, "error");
  assert.equal(timeTrackerResult.status, "error");
  assert.match(orderResult.error, /counts do not cover/i);
  assert.match(timeTrackerResult.error, /counts do not cover/i);
  assert.equal(result.items.some((item) => item.source === "order-intake"), false);
  assert.equal(result.items.some((item) => item.source === "timetracker"), false);
});

test("skipped sources remain distinguishable from successful empty sources", () => {
  const data = snapshot();
  const intracom = data.sources.find((source) => source.source === "intracom");
  Object.assign(intracom, {
    status: "skipped",
    reason: "Not available in this workspace.",
  });
  const result = aggregateNotificationSources(data);
  const source = result.sources.find((row) => row.source === "intracom");

  assert.equal(source.status, "skipped");
  assert.match(source.reason, /workspace/i);
  assert.deepEqual(result.failedSources, []);
  assert.deepEqual(result.skippedSources, ["intracom"]);
});

test("formats notification badges without inventing unread state", () => {
  assert.equal(notificationBadgeCount(0), "");
  assert.equal(notificationBadgeCount(8), "8");
  assert.equal(notificationBadgeCount(100), "99+");
  assert.equal(notificationBadgeCount(-1), "");
  assert.deepEqual(
    notificationSourceCounts(aggregateNotificationSources(snapshot())).map((row) => row.source),
    ["timetracker", "order-intake", "intracom", "chatroom", "fm1"],
  );
});

test("rejects invalid aggregate and filter contracts", () => {
  assert.throws(() => aggregateNotificationSources(null), /source results/);
  const result = aggregateNotificationSources(snapshot());
  assert.throws(() => filterNotificationItems(result, { filter: "pending" }), /all, unread or action/);
  assert.throws(() => filterNotificationItems(result, { source: "" }), /source filter/);
});
