import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatroomApp } from "../apps/Chatroom/ui/ChatroomApp.ts";
import {
  loadChatroomDirectory,
  parseChatroomDirectoryResponse,
} from "../apps/Chatroom/ui/directory-service.ts";
import {
  CHATROOM_HOST_MARKUP,
  CHATROOM_ROUTE,
  CHATROOM_SECTION,
} from "../chatroom-route.js";
import { createChatroomHostSync } from "../chatroom-host.js";
import {
  applicationForWorkspaceRoute,
  workspaceApplicationRouteAccess,
  workspaceApplicationsForNavigation,
} from "../workspace-application-routing.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../workspace-identity.js";

const otherWorkspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const workspaceId = WORK_MANAGEMENT_WORKSPACE_ID;

const contactOne = "20000000-0000-4000-8000-000000000001";
const contactTwo = "20000000-0000-4000-8000-000000000002";
const directorySnapshot = {
  workspaceId,
  contacts: [
    {
      id: contactOne,
      name: "Same name",
      departmentName: "IT",
      position: "Engineer",
      company: "WASS",
      employeeId: "E1",
      isHead: false,
      hasPersonnel: true,
    },
    {
      id: contactTwo,
      name: "Same name",
      departmentName: null,
      position: null,
      company: null,
      employeeId: null,
      isHead: false,
      hasPersonnel: false,
    },
  ],
};

test("Chatroom route is registered as an auxiliary native application", () => {
  const chatroom = applicationForWorkspaceRoute(CHATROOM_ROUTE);

  assert.equal(CHATROOM_SECTION, "chatroom");
  assert.equal(CHATROOM_ROUTE, "#/chatroom");
  assert.equal(CHATROOM_HOST_MARKUP, '<div id="chatroom-native-host"></div>');
  assert.equal(chatroom?.id, "chatroom");
  assert.equal(chatroom?.routeKind, "auxiliary");
  assert.equal(chatroom?.boardId, null);
  assert.equal(chatroom?.moduleKey, null);
});

test("Chatroom navigation follows the existing Work Management catalog", () => {
  const applications = workspaceApplicationsForNavigation(
    WORK_MANAGEMENT_WORKSPACE_ID,
    [],
  );
  const chatroom = applications.find(
    (application) => application.id === "chatroom",
  );

  assert.equal(chatroom?.href, CHATROOM_ROUTE);
  assert.equal(chatroom?.label, "Chatroom");
  assert.equal(
    workspaceApplicationRouteAccess(
      CHATROOM_ROUTE,
      WORK_MANAGEMENT_WORKSPACE_ID,
    ).allowed,
    true,
  );
  assert.equal(
    workspaceApplicationRouteAccess(CHATROOM_ROUTE, otherWorkspaceId).allowed,
    false,
  );
  assert.deepEqual(
    workspaceApplicationsForNavigation(otherWorkspaceId, []),
    [],
  );
});

test("Chatroom host reuses the supplied CRM session and API and disposes its React root", async () => {
  const calls = { stylesheet: 0, bundle: 0, mount: 0, dispose: 0 };
  const container = { isConnected: true, dataset: {}, textContent: "" };
  const auth = { isSignedIn: true, userId: "employee-one" };
  const api = { rpc: async () => ({}) };
  const sync = createChatroomHostSync({
    loadStylesheet: async () => {
      calls.stylesheet += 1;
    },
    loadHost: async () => {
      calls.bundle += 1;
      return {
        mountChatroomReactHost(receivedContainer, options) {
          calls.mount += 1;
          assert.equal(receivedContainer, container);
          assert.equal(options.auth, auth);
          assert.equal(options.api, api);
          assert.equal(options.userId, "employee-one");
          assert.equal(options.workspaceId, WORK_MANAGEMENT_WORKSPACE_ID);
          return {
            ready: Promise.resolve(true),
            dispose() {
              calls.dispose += 1;
            },
          };
        },
      };
    },
    renderFailure() {
      assert.fail("The successful host must not render a failure.");
    },
  });

  const request = {
    container,
    auth,
    api,
    userId: "employee-one",
    workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
  };
  assert.equal(await sync(request), true);
  await sync(request);
  assert.deepEqual(calls, {
    stylesheet: 1,
    bundle: 1,
    mount: 1,
    dispose: 0,
  });
  assert.equal(await sync({ container: null }), false);
  assert.equal(calls.dispose, 1);
});

test("Chatroom host does not mount without the signed CRM workspace context", async () => {
  let mountCount = 0;
  const sync = createChatroomHostSync({
    loadStylesheet: async () => {},
    loadHost: async () => ({
      mountChatroomReactHost() {
        mountCount += 1;
        return { ready: Promise.resolve(true), dispose() {} };
      },
    }),
  });
  const container = { isConnected: true, textContent: "" };
  const api = { rpc: async () => ({}) };

  assert.equal(
    await sync({
      container,
      auth: { isSignedIn: false, userId: "employee-one" },
      api,
      userId: "employee-one",
      workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
    }),
    false,
  );
  assert.equal(
    await sync({
      container,
      auth: { isSignedIn: true, userId: "employee-one" },
      api,
      userId: "employee-one",
      workspaceId: otherWorkspaceId,
    }),
    false,
  );
  assert.equal(mountCount, 0);
});

test("production Chatroom shell uses the real CRM directory and contains no preview records", () => {
  const markup = renderToStaticMarkup(createElement(ChatroomApp));
  const appSource = readFileSync(
    "frontend/apps/Chatroom/ui/ChatroomApp.ts",
    "utf8",
  );

  assert.match(markup, /data-chatroom-root="true"/);
  assert.match(markup, /data-chatroom-section="chats"/);
  assert.match(markup, /CRM workspace unavailable/);
  assert.match(markup, /Select a conversation/);
  assert.doesNotMatch(markup, /Maya Santos|Daniel Cruz|Design Team|Ana Reyes/);
  assert.doesNotMatch(
    appSource,
    /previewMode|PREVIEW_CONVERSATIONS|PREVIEW_MESSAGES/,
  );
  assert.match(appSource, /loadChatroomDirectory/);
  assert.match(markup, /Contacts/);
  assert.match(markup, /Stories/);
  assert.doesNotMatch(
    markup,
    /aria-label="Calls"|Start voice call|Voice call controls/,
  );
  assert.doesNotMatch(
    appSource,
    /CallController|RTCPeerConnection|callController|callView|voiceDisabled/,
  );
  assert.match(appSource, /MediaComposer/);
});

test("active directory uses exact account identities, including same-name contacts without DDA links", async () => {
  const calls = [];
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return directorySnapshot;
    },
  };
  const contacts = await loadChatroomDirectory(api, workspaceId);
  assert.deepEqual(calls, [
    { name: "chatroom_directory_v1", args: { p_workspace_id: workspaceId } },
  ]);
  assert.equal(contacts.length, 2);
  assert.equal(contacts[0].id, contactOne);
  assert.equal(contacts[1].id, contactTwo);
  assert.equal(contacts[0].hasPersonnel, true);
  assert.equal(contacts[1].hasPersonnel, false);
  assert.equal(contacts[1].departmentName, null);
  assert.equal(
    contacts.some((c) => "email" in c || "role" in c),
    false,
  );
});
test("directory rejects a foreign workspace or duplicate account identity", () => {
  assert.throws(
    () => parseChatroomDirectoryResponse(directorySnapshot, otherWorkspaceId),
    /different workspace/,
  );
  assert.throws(
    () =>
      parseChatroomDirectoryResponse(
        {
          ...directorySnapshot,
          contacts: [
            directorySnapshot.contacts[0],
            directorySnapshot.contacts[0],
          ],
        },
        workspaceId,
      ),
    /Duplicate Chatroom identity/,
  );
});
test("directory rejects invalid workspace before invoking RPC", async () => {
  await assert.rejects(
    loadChatroomDirectory(
      { rpc: async () => assert.fail("unexpected RPC") },
      "",
    ),
    /Invalid Chatroom/,
  );
});
test("Chatroom CSS supports desktop, tablet, mobile, dark and reduced-motion modes", () => {
  const css = readFileSync("frontend/apps/Chatroom/ui/styles.css", "utf8");

  assert.match(
    css,
    /grid-template-columns: minmax\(310px, 32%\) minmax\(0, 1fr\)/,
  );
  assert.match(css, /\.chatroom-nav \{[^}]+grid-template-columns: repeat\(3,/);
  assert.doesNotMatch(css, /\.chatroom-rail\b/);
  assert.match(css, /@media \(max-width: 1020px\)/);
  assert.match(css, /@media \(max-width: 680px\)/);
  assert.match(css, /data-aps-monday-theme="dark"/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /chatroom-mobile-nav/);
  assert.match(css, /chatroom-group-dialog/);
});
