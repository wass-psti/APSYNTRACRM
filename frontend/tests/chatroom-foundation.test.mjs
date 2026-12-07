import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatroomApp } from "../apps/Chatroom/ui/ChatroomApp.ts";
import {
  loadChatroomDirectory,
  parseChatroomDirectorySnapshot,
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

const directorySnapshot = {
  workspaceId,
  revision: 7,
  directory: {
    departments: [
      { id: "dept-it", name: "Information Technology", short: "IT" },
      { id: "dept-ops", name: "Operations", short: "OPS" },
    ],
    people: [
      {
        id: "person-2",
        name: "Maya Santos",
        departmentId: "dept-it",
        position: "IT Specialist",
        company: "WASS",
        isHead: false,
      },
      {
        id: "person-3",
        name: "Ana Reyes",
        departmentId: "dept-ops",
        position: "Operations Lead",
        company: "PSTI",
        isHead: true,
      },
    ],
    unassigned: [
      { id: "member-1", name: "Daniel Cruz" },
      { id: "person-2", name: "Duplicate entry" },
    ],
  },
  categories: [],
  records: [],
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
  assert.match(markup, /No conversations yet/);
  assert.match(markup, /Select a conversation/);
  assert.doesNotMatch(markup, /Maya Santos|Daniel Cruz|Design Team|Ana Reyes/);
  assert.doesNotMatch(
    appSource,
    /previewMode|PREVIEW_CONVERSATIONS|PREVIEW_MESSAGES/,
  );
  assert.match(appSource, /loadChatroomDirectory/);
  assert.match(markup, /Contacts/);
});

test("Chatroom merges existing personnel and workspace members into an alphabetical directory", async () => {
  const calls = [];
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return directorySnapshot;
    },
  };

  const contacts = await loadChatroomDirectory(api, workspaceId);

  assert.deepEqual(calls, [
    {
      name: "dda_snapshot_v1",
      args: { p_workspace_id: workspaceId },
    },
  ]);
  assert.deepEqual(
    contacts.map((contact) => ({
      id: contact.id,
      name: contact.name,
      departmentName: contact.departmentName,
      source: contact.source,
    })),
    [
      {
        id: "person-3",
        name: "Ana Reyes",
        departmentName: "Operations",
        source: "personnel",
      },
      {
        id: "member-1",
        name: "Daniel Cruz",
        departmentName: null,
        source: "workspace-member",
      },
      {
        id: "person-2",
        name: "Maya Santos",
        departmentName: "Information Technology",
        source: "personnel",
      },
    ],
  );
  assert.equal(
    contacts.some((contact) => "email" in contact),
    false,
  );
  assert.equal(
    contacts.some((contact) => "role" in contact),
    false,
  );
});

test("Chatroom rejects a DDA snapshot from another workspace", () => {
  assert.throws(
    () =>
      parseChatroomDirectorySnapshot(
        { ...directorySnapshot, workspaceId: otherWorkspaceId },
        workspaceId,
      ),
    /different workspace/,
  );
});

test("Chatroom rejects incomplete DDA directory contracts", () => {
  assert.throws(
    () =>
      parseChatroomDirectorySnapshot(
        { workspaceId, directory: { people: [], departments: [] } },
        workspaceId,
      ),
    /response is incomplete/,
  );
});

test("Chatroom ignores malformed personnel rows and deduplicates by existing record ID", () => {
  const malformedSnapshot = {
    ...directorySnapshot,
    directory: {
      ...directorySnapshot.directory,
      people: [
        ...directorySnapshot.directory.people,
        { id: "", name: "Missing identity" },
        { id: "person-4", name: "   " },
      ],
      unassigned: [
        ...directorySnapshot.directory.unassigned,
        { id: "member-2", name: "Grace Lim" },
        { id: "member-2", name: "Duplicate member" },
      ],
    },
  };

  const contacts = parseChatroomDirectorySnapshot(
    malformedSnapshot,
    workspaceId,
  );

  assert.equal(contacts.length, 4);
  assert.equal(
    contacts.filter((contact) => contact.id === "person-2").length,
    1,
  );
  assert.equal(
    contacts.filter((contact) => contact.id === "member-2").length,
    1,
  );
  assert.equal(
    contacts.find((contact) => contact.id === "person-2")?.name,
    "Maya Santos",
  );
});

test("Chatroom rejects a directory request without an active workspace identity", async () => {
  let called = false;
  const api = {
    async rpc() {
      called = true;
      return directorySnapshot;
    },
  };

  await assert.rejects(
    loadChatroomDirectory(api, "  "),
    /workspace is unavailable/,
  );
  assert.equal(called, false);
});

test("Chatroom CSS supports desktop, tablet, mobile, dark and reduced-motion modes", () => {
  const css = readFileSync("frontend/apps/Chatroom/ui/styles.css", "utf8");

  assert.match(css, /grid-template-columns: 58px/);
  assert.match(css, /@media \(max-width: 1020px\)/);
  assert.match(css, /@media \(max-width: 680px\)/);
  assert.match(css, /data-aps-monday-theme="dark"/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /chatroom-mobile-nav/);
  assert.match(css, /chatroom-directory-error/);
});
