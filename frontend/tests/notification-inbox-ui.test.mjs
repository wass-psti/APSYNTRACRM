import test from "node:test";
import assert from "node:assert/strict";
import { renderNotificationInbox } from "../notification-inbox-ui.js";

const AT = "2026-12-10T10:00:00.000Z";

function fixture() {
  return {
    unreadCount: 2,
    pendingCount: 1,
    failedSources: ["chatroom"],
    sources: [
      { source: "timetracker", status: "success", itemCount: 1, unreadCount: 0, pendingCount: 1 },
      { source: "order-intake", status: "success", itemCount: 1, unreadCount: 2, pendingCount: 0, countsPartial: true },
      { source: "intracom", status: "skipped", itemCount: 0, unreadCount: 0, pendingCount: 0, reason: "Not available in this workspace." },
      { source: "chatroom", status: "error", itemCount: 0, unreadCount: 0, pendingCount: 0, error: "Read unavailable" },
      { source: "fueltrans", status: "success", itemCount: 0, unreadCount: 0, pendingCount: 0 },
    ],
    items: [
      {
        id: "order-intake:1",
        source: "order-intake",
        sourceId: "1",
        kind: "order_update",
        title: "Purchase order approved",
        message: "PO-001 · Approved",
        createdAt: AT,
        href: "#/order-intake",
        isUnread: true,
        requiresAction: false,
        metadata: {},
      },
      {
        id: "timetracker:ot-1",
        source: "timetracker",
        sourceId: "ot-1",
        kind: "ot",
        title: "Overtime approval",
        message: "Jamie Employee · 60 minutes",
        createdAt: AT,
        href: "#/time-tracker/ot",
        isUnread: false,
        requiresAction: true,
        metadata: {},
      },
    ],
  };
}

test("renders source labels, timestamps, unread state and action-required state", () => {
  const html = renderNotificationInbox(fixture(), {
    now: new Date("2026-12-10T12:00:00.000Z"),
  });

  assert.match(html, /2 known unread/);
  assert.match(html, /1 known need action/);
  assert.match(html, /Purchase order approved/);
  assert.match(html, /Order Intake/);
  assert.match(html, /TimeTracker/);
  assert.ok(html.includes('<span class="aps-notify-flag">Needs action</span>'));
  assert.match(html, /data-notification-read="order-intake:1"/);
  assert.doesNotMatch(html, /data-notification-read="timetracker:ot-1"/);
  assert.match(html, /aria-label="Today"/);
});

test("exposes core and optional source statuses and reconciles source-owned counts", () => {
  const data = fixture();
  const html = renderNotificationInbox(data);

  assert.ok(html.includes('aria-label="Notification source status"'));
  assert.ok(html.includes('TimeTracker</strong> · Available · 1 returned · 0 unread · 1 need action'));
  assert.ok(html.includes('Order Intake</strong> · Available · 1 returned · 2 unread in returned page · 0 need action'));
  assert.ok(html.includes('IntraCom</strong> · Not available · Not available in this workspace. · counts unavailable'));
  assert.ok(html.includes('Chatroom</strong> · Unavailable · Read unavailable · counts unavailable'));
  assert.ok(html.includes('FuelTrans Support</strong> · Available · 0 returned · 0 unread · 0 need action'));
  assert.equal((html.match(/data-notification-source-status="success"/g) || []).length, 3);
  assert.ok(html.includes('data-notification-source-status="skipped"'));
  assert.ok(html.includes('data-notification-source-status="error"'));

  const unreadFromSources = data.sources.reduce((total, source) => total +
    (source.status === "success" ? source.unreadCount : 0), 0);
  const actionFromSources = data.sources.reduce((total, source) => total +
    (source.status === "success" ? source.pendingCount : 0), 0);
  assert.equal(unreadFromSources, data.unreadCount);
  assert.equal(actionFromSources, data.pendingCount);
});

test("labels totals as partial when a source has more unread records beyond the returned page", () => {
  const data = fixture();
  data.failedSources = [];
  const chatroom = data.sources.find((source) => source.source === "chatroom");
  chatroom.status = "success";
  chatroom.error = "";

  const html = renderNotificationInbox(data);
  assert.ok(html.includes("known unread"));
  assert.ok(html.includes("known need action"));
});

test("does not display fabricated zero counts for unavailable or skipped sources", () => {
  const html = renderNotificationInbox(fixture());

  assert.ok(!html.includes('Chatroom</strong> · Unavailable · 0 returned'));
  assert.ok(!html.includes('IntraCom</strong> · Not available · 0 unread'));
});

test("renders unread and action-required filters without merging their meanings", () => {
  const unread = renderNotificationInbox(fixture(), { filter: "unread" });
  const action = renderNotificationInbox(fixture(), { filter: "action" });

  assert.match(unread, /Purchase order approved/);
  assert.doesNotMatch(unread, /Overtime approval/);
  assert.match(action, /Overtime approval/);
  assert.doesNotMatch(action, /Purchase order approved/);
});

test("escapes notification text and does not turn source content into markup", () => {
  const data = fixture();
  data.items[0].title = '<img src=x onerror="alert(1)">';
  data.items[0].message = "<script>bad()</script>";

  const html = renderNotificationInbox(data);

  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>bad/);
});

test("reports partial source failures and retains healthy source notifications", () => {
  const data = fixture();
  data.failedSources = ["chatroom", "fueltrans"];
  const fueltrans = data.sources.find((source) => source.source === "fueltrans");
  fueltrans.status = "error";
  fueltrans.error = "FuelTrans read unavailable";

  const html = renderNotificationInbox(data);

  assert.match(html, /Some sources could not refresh: Chatroom, FuelTrans Support/);
  assert.match(html, /Purchase order approved/);
  assert.match(html, /Overtime approval/);
});

test("does not report an all-clear state when sources fail or counts exceed the current results", () => {
  const failed = {
    unreadCount: 0,
    pendingCount: 0,
    failedSources: ["chatroom"],
    sources: [
      { source: "chatroom", status: "error", itemCount: 0, unreadCount: 0, pendingCount: 0, error: "Read unavailable" },
    ],
    items: [],
  };
  const failedHtml = renderNotificationInbox(failed);
  assert.ok(failedHtml.includes("Some notification sources are unavailable; results may be incomplete."));
  assert.ok(!failedHtml.includes("You're all caught up."));

  const outsidePage = {
    unreadCount: 3,
    pendingCount: 0,
    failedSources: [],
    items: [],
  };
  const unreadHtml = renderNotificationInbox(outsidePage, { filter: "unread" });
  assert.ok(unreadHtml.includes("Unread notifications exist outside the current results."));
});

test("renders clear empty states for each filter and initial loading", () => {
  const empty = { unreadCount: 0, pendingCount: 0, failedSources: [], items: [] };

  assert.match(renderNotificationInbox(null), /Loading notifications/);
  assert.match(renderNotificationInbox(empty), /You're all caught up/);
  assert.match(renderNotificationInbox(empty, { filter: "unread" }), /No unread notifications/);
  assert.match(renderNotificationInbox(empty, { filter: "action" }), /No pending actions/);
});

test("existing CRM shell publishes notification refresh, open and mark-read events", async () => {
  const { readFileSync } = await import("node:fs");
  const shell = readFileSync(new URL("../monday-inspired-ui.js", import.meta.url), "utf8");
  const index = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

  assert.match(shell, /notification-inbox-ui\.js\?v=cp-notify-02-20261225/);
  assert.match(shell, /apsyntra:notifications:refresh/);
  assert.match(shell, /apsyntra:notifications:update/);
  assert.match(shell, /apsyntra:notifications:open/);
  assert.match(shell, /apsyntra:notifications:mark-read/);
  assert.match(shell, /apsyntra:notifications:error/);
  assert.match(shell, /data-aps-monday-filter="mentioned"/);
  assert.match(shell, /data-aps-monday-filter="assigned"/);
  assert.match(shell, /apsyntra:notifications:mark-all-read/);
  assert.match(shell, /tt-notify-badge/);
  assert.match(index, /monday-inspired-ui\.js\?v=[^"]*cp-crm-notifications-01a-20261210/);
  assert.match(index, /monday-inspired-ui\.js\?v=[^"]*cp-crm-notifications-01a6-20261211/);
});

test("keeps Fund Tracker alerts and board activity separate from recipient unread notifications", () => {
  const html = renderNotificationInbox(fixture());
  assert.match(html, /Fund Tracker alerts and general board activity remain in their existing application views/);
  assert.match(html, /do not contribute to this badge/);
});

test("notification bell badge counts unread messages and action-required approvals", async () => {
  const { readFileSync } = await import("node:fs");
  const shell = readFileSync(new URL("../monday-inspired-ui.js", import.meta.url), "utf8");

  assert.match(shell, /notificationBadgeCount\(unreadCount \+ pendingCount\)/);
  assert.match(shell, /badgeElement\.textContent = badgeCount/);
  assert.match(shell, /unreadCount \? .* unread/);
  assert.match(shell, /pendingCount \? .* need action/);
  assert.match(shell, /failedCount \? .* source.* unavailable/);
});
