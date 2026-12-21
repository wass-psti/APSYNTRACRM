import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("CRM host initializes the unified inbox for the active signed workspace", () => {
  const app = read("../app.js");
  assert.match(app, /startNotificationHost/);
  assert.match(app, /getTimeTrackerModel:refreshTimeTrackerNotifications/);
  assert.match(app, /refreshNotificationScope\(\)/);
  assert.match(app, /function render\(\)\{\s*refreshNotificationScope\(\);/);
  assert.match(app, /apsyntra:notifications:reset/);
  assert.match(app, /apsyntra:notifications:refresh/);
  assert.ok(app.includes("intracom-host.js?v=cp-intracom-06a2-20261210-notifications-cp-crm-notifications-01a-host-20261210-cp-crm-app-sidebar-01i-cp-platform-initial-render-01b-cp-crm-fluid-layout-01d-cp-ic-feed-latest-01"));
  assert.ok(app.includes("chatroom-host.js?v=cp-chatroom-01h-no-live-calls-20261209-cp-chatroom-02a2-mentions-20261210-cp-chatroom-02a3-inbox-cp-chatroom-02a4-editing-cp-crm-notifications-01a-host-20261210"));
});

test("Chatroom preserves and opens the exact conversation deep link", () => {
  const app = read("../app.js");
  const chatroomHost = read("../chatroom-host.js");
  const chatroom = read("../apps/Chatroom/ui/ChatroomApp.ts");
  assert.match(app, /routePath!==CHATROOM_ROUTE/);
  assert.ok(chatroomHost.includes("BUNDLE_VERSION") && chatroomHost.includes("cp-crm-notifications-01a-host-20261210"));
  assert.match(chatroom, /get\("conversationId"\)/);
  assert.match(chatroom, /changeThread\(requestedConversationId\)/);
  assert.match(chatroom, /setMobilePanel\("conversation"\)/);
});

test("IntraCom preserves the exact notification identity and existing read acknowledgement", () => {
  const app = read("../app.js");
  const intracomHost = read("../intracom-host.js");
  const intracom = read("../apps/Intracom/ui/NativePortal.js");
  assert.match(app, /routePath!==INTRACOM_ROUTE/);
  assert.match(intracomHost, /REACT_BUNDLE_VERSION\s*=\s*"cp-intracom-06a2-20261210-notifications-cp-crm-notifications-01a-host-20261210-cp-crm-app-sidebar-01i-cp-platform-initial-render-01b-cp-ic-feed-latest-01"/);
  assert.match(intracom, /get\("notificationId"\)/);
  assert.match(intracom, /openNotification\(initialNotification\)/);
  assert.match(intracom, /notification\.isUnread/);
  assert.match(intracom, /mutate\(\s*"mark-read"/);
});

test("FM1 notification routes open ticket detail without the global-search overlay", () => {
  const app = read("../app.js");
  const fm1 = read("../fm1/components.js");
  const sources = read("../notification-sources.js");
  assert.match(sources, /#\/fm1\/ticket\/.*source=notification/);
  assert.doesNotMatch(sources, /messaging-service\.ts/);
  assert.match(app, /notificationTicketRoute/);
  assert.match(fm1, /#\/fm1\/ticket\//);
  assert.match(fm1, /loadTicket\(initialTicketId\)/);
});

test("TimeTracker prefetch handles source failures without an unhandled rejection", () => {
  const app = read("../app.js");
  assert.ok(app.includes("void refreshTimeTrackerNotifications().catch(() => {});"));
});

test("application entrypoint refreshes the signed notification host asset", () => {
  const index = read("../../index.html");
  assert.match(index, /app\.js\?v=[^"]*cp-crm-notifications-01a-host-20261210/);
});

test("same-app notification opens update the mounted Chatroom and IntraCom React views", () => {
  const app = read("../app.js");
  const chatroom = read("../apps/Chatroom/ui/ChatroomApp.ts");
  const intracom = read("../apps/Intracom/ui/NativePortal.js");
  assert.match(app, /apsyntra:chatroom:open/);
  assert.match(app, /apsyntra:intracom:open/);
  assert.match(chatroom, /addEventListener\("apsyntra:chatroom:open"/);
  assert.match(chatroom, /setRequestedConversationId\(conversationId\)/);
  assert.match(chatroom, /changeThread\(requestedConversationId\)/);
  assert.match(intracom, /addEventListener\("apsyntra:intracom:open"/);
  assert.match(intracom, /setPendingNotification\(notification\)/);
  assert.match(intracom, /openNotification\(pendingNotification\)/);
});
