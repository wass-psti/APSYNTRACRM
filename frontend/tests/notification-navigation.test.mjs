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
});

test("Chatroom preserves and opens the exact conversation deep link", () => {
  const app = read("../app.js");
  const chatroom = read("../apps/Chatroom/ui/ChatroomApp.ts");
  assert.match(app, /routePath!==CHATROOM_ROUTE/);
  assert.match(chatroom, /get\("conversationId"\)/);
  assert.match(chatroom, /changeThread\(initialConversationId\)/);
  assert.match(chatroom, /setMobilePanel\("conversation"\)/);
});

test("IntraCom preserves the exact notification identity and existing read acknowledgement", () => {
  const app = read("../app.js");
  const intracom = read("../apps/Intracom/ui/NativePortal.js");
  assert.match(app, /routePath!==INTRACOM_ROUTE/);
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

test("application entrypoint refreshes the signed notification host asset", () => {
  const index = read("../../index.html");
  assert.match(index, /app\.js\?v=[^"]*cp-crm-notifications-01a-host-20261210/);
});
