// CP-INTRACOM-06A.3 — genuine private Supabase Realtime WebSocket acceptance.
// Uses two disposable GoTrue users and the production PlatformSync implementation.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PlatformSync } from "../frontend/platform-sync.js";
import { createIntracomRepository } from "../frontend/apps/Intracom/native-repository.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from "../frontend/workspace-identity.js";

const apiUrl = (process.env.API_URL || "").replace(/\/$/, "");
const apiKey = process.env.PUBLISHABLE_KEY || process.env.ANON_KEY || "";
const dbContainer = process.env.CP_INTRACOM_DB_CONTAINER || "";
const delay = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
const quote = (value) => "'" + String(value).replace(/'/g, "''") + "'";

assert.ok(apiUrl, "API_URL is required");
assert.ok(apiKey, "PUBLISHABLE_KEY is required");
assert.ok(dbContainer, "CP_INTRACOM_DB_CONTAINER is required");
assert.equal(typeof globalThis.WebSocket, "function", "Node 22 WebSocket is required");

function sql(query) {
  return execFileSync(
    "docker",
    [
      "exec",
      dbContainer,
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "supabase_admin",
      "-d",
      "postgres",
      "-c",
      query,
    ],
    { encoding: "utf8", timeout: 15000 },
  ).trim();
}

async function apiRequest(path, { method = "GET", body, token } = {}) {
  const response = await fetch(apiUrl + path, {
    method,
    headers: {
      apikey: apiKey,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = raw;
  }
  return { status: response.status, data };
}

async function createSignedUser(label, department, company) {
  const email = "intracom-06a3-" + randomUUID() + "@example.test";
  const password = "Realtime-" + randomBytes(24).toString("base64url") + "Aa1!";
  const signup = await apiRequest("/auth/v1/signup", {
    method: "POST",
    body: { email, password },
  });
  assert.ok(
    signup.status === 200 || signup.status === 201,
    label + " disposable signup failed with HTTP " + signup.status,
  );

  let session = signup.data;
  if (!session.access_token) {
    const login = await apiRequest("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email, password },
    });
    assert.equal(login.status, 200, label + " password sign-in failed");
    session = login.data;
  }

  const id = session.user?.id;
  assert.match(id || "", /^[a-f0-9-]{36}$/i);
  assert.ok(session.access_token);
  const verified = await apiRequest("/auth/v1/user", {
    token: session.access_token,
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.id, id);

  return {
    id,
    label,
    department,
    company,
    token: session.access_token,
  };
}

function seedDirectory(actors) {
  sql(
    "insert into public.workspaces(id) values (" +
      quote(workspaceId) +
      ") on conflict do nothing;" +
      "insert into dda.department(workspace_id,id,name) values " +
      "(" +
      quote(workspaceId) +
      ",'SALES','Sales and Marketing'),(" +
      quote(workspaceId) +
      ",'ENG','Engineering') on conflict (workspace_id,id) do nothing;",
  );

  for (const actor of actors) {
    sql(
      "insert into public.profiles(id,display_name,status) values (" +
        quote(actor.id) +
        "," +
        quote("Fixture " + actor.label) +
        ",'active') on conflict (id) do update set display_name=excluded.display_name,status='active';" +
        "insert into public.workspace_members(workspace_id,user_id,active) values (" +
        quote(workspaceId) +
        "," +
        quote(actor.id) +
        ",true) on conflict (workspace_id,user_id) do update set active=true;" +
        "insert into dda.person(workspace_id,id,name,department_id,company) values (" +
        quote(workspaceId) +
        "," +
        quote(actor.id) +
        "," +
        quote("Fixture " + actor.label) +
        "," +
        quote(actor.department) +
        "," +
        quote(actor.company) +
        ") on conflict (workspace_id,id) do update set name=excluded.name,department_id=excluded.department_id,company=excluded.company;" +
        "insert into intracom.department_grant(workspace_id,user_id,department_id,can_post,can_moderate) values (" +
        quote(workspaceId) +
        "," +
        quote(actor.id) +
        "," +
        quote(actor.department) +
        ",true,false) on conflict (workspace_id,user_id,department_id) do update set can_post=true,can_moderate=false;",
    );
  }
}

function repository(actor) {
  const auth = { isSignedIn: true, userId: actor.id };
  return createIntracomRepository({
    auth,
    workspaceId,
    api: {
      async rpc(name, args) {
        const result = await apiRequest("/rest/v1/rpc/" + name, {
          method: "POST",
          body: args,
          token: actor.token,
        });
        if (result.status !== 200) {
          const error = new Error(
            "INTRACOM RPC " + name + " failed with HTTP " + result.status,
          );
          error.code = result.data?.code;
          error.status = result.status;
          throw error;
        }
        return result.data;
      },
    },
  });
}

class LocalWebSocket extends globalThis.WebSocket {
  constructor(url) {
    super(url.replace(/^wss:/, "ws:"));
  }
}

function createRealtimeSession(actor) {
  const events = [];
  let reconnectCount = 0;
  const auth = {
    isSignedIn: true,
    userId: actor.id,
    async getVerifiedUser() {
      const result = await apiRequest("/auth/v1/user", { token: actor.token });
      if (result.status !== 200 || result.data.id !== actor.id) {
        throw new Error("Disposable GoTrue identity changed");
      }
      return result.data;
    },
    async token() {
      return actor.token;
    },
  };
  const api = {
    async context() {
      const verified = await auth.getVerifiedUser();
      const result = await apiRequest("/rest/v1/rpc/current_workspace_id", {
        method: "POST",
        body: { u: verified.id },
        token: actor.token,
      });
      if (result.status !== 200) {
        throw new Error("Signed workspace context lookup failed");
      }
      return { user_id: verified.id, workspace_id: result.data };
    },
  };
  const sync = new PlatformSync({
    auth,
    api,
    url: apiUrl.replace(/^http:/, "https:"),
    publishableKey: apiKey,
    WebSocketImpl: LocalWebSocket,
    locks: null,
    storage: null,
    visible: () => true,
    online: () => true,
    onInvalidate: async () => true,
  });
  sync.start({ userId: actor.id, workspaceId, boardIds: [] });
  const unsubscribe = sync.subscribePrivateTopic(
    "chatroom:user:" + actor.id,
    (event) => events.push(event),
    {
      userId: actor.id,
      workspaceId,
      onReconnect: () => {
        reconnectCount += 1;
      },
    },
  );
  return {
    sync,
    events,
    get reconnectCount() {
      return reconnectCount;
    },
    dispose() {
      unsubscribe();
      sync.stop();
    },
  };
}

function waitFor(label, predicate, timeoutMs = 20000, diagnostics = () => ({})) {
  return new Promise((resolveWait, rejectWait) => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (predicate()) {
        clearInterval(timer);
        resolveWait(Date.now() - startedAt);
      } else if (Date.now() - startedAt >= timeoutMs) {
        clearInterval(timer);
        rejectWait(
          new Error(
            "Timed out waiting for " +
              label +
              "; diagnostics=" +
              JSON.stringify(diagnostics()),
          ),
        );
      }
    }, 50);
  });
}

function waitForSocketOpen(socket) {
  if (socket.readyState === 1) return Promise.resolve();
  return new Promise((resolveOpen, rejectOpen) => {
    const timer = setTimeout(() => {
      cleanup();
      rejectOpen(new Error("Realtime WebSocket open timed out"));
    }, 10000);
    const cleanup = () => {
      clearTimeout(timer);
      socket.removeEventListener("open", onOpen);
      socket.removeEventListener("error", onError);
      socket.removeEventListener("close", onClose);
    };
    const onOpen = () => {
      cleanup();
      resolveOpen();
    };
    const onError = () => {
      cleanup();
      rejectOpen(new Error("Realtime WebSocket failed to open"));
    };
    const onClose = () => {
      cleanup();
      rejectOpen(new Error("Realtime WebSocket closed before opening"));
    };
    socket.addEventListener("open", onOpen);
    socket.addEventListener("error", onError);
    socket.addEventListener("close", onClose);
  });
}

function waitForSocketFrame(socket, label, predicate, timeoutMs = 10000) {
  return new Promise((resolveFrame, rejectFrame) => {
    const timer = setTimeout(() => {
      cleanup();
      rejectFrame(new Error("Timed out waiting for " + label));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      socket.removeEventListener("error", onError);
      socket.removeEventListener("close", onClose);
    };
    const onMessage = (event) => {
      try {
        const raw =
          typeof event.data === "string"
            ? event.data
            : Buffer.from(event.data).toString("utf8");
        const frame = JSON.parse(raw);
        if (Array.isArray(frame) && predicate(frame)) {
          cleanup();
          resolveFrame(frame);
        }
      } catch {
        // Ignore unrelated heartbeat and join frames.
      }
    };
    const onError = () => {
      cleanup();
      rejectFrame(new Error("Realtime WebSocket error while waiting for " + label));
    };
    const onClose = () => {
      cleanup();
      rejectFrame(new Error("Realtime WebSocket closed while waiting for " + label));
    };
    socket.addEventListener("message", onMessage);
    socket.addEventListener("error", onError);
    socket.addEventListener("close", onClose);
  });
}

async function rejectForeignTopicJoin(actor, otherUserId) {
  const base = new URL(apiUrl);
  const socketUrl =
    "wss://" +
    base.host +
    "/realtime/v1/websocket?apikey=" +
    encodeURIComponent(apiKey) +
    "&vsn=2.0.0";
  const socket = new LocalWebSocket(socketUrl);
  try {
    await waitForSocketOpen(socket);
    const joinRef = "foreign-join";
    const requestRef = "foreign-request";
    const reply = waitForSocketFrame(
      socket,
      "foreign private-topic rejection",
      (frame) => frame[3] === "phx_reply" && String(frame[1]) === requestRef,
    );
    socket.send(
      JSON.stringify([
        joinRef,
        requestRef,
        "realtime:chatroom:user:" + otherUserId,
        "phx_join",
        {
          config: {
            broadcast: { ack: false, self: false },
            presence: { enabled: false },
            postgres_changes: [],
            private: true,
          },
          access_token: actor.token,
        },
      ]),
    );
    const frame = await reply;
    return frame[4]?.status;
  } finally {
    if (socket.readyState < 2) socket.close(1000, "foreign-topic test complete");
  }
}

async function waitForMention(repositoryValue, threadId, replyId) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 20000) {
    const inbox = await repositoryValue.loadNotifications({ kind: "mention" });
    const item = inbox.notifications.find(
      (notification) =>
        notification.threadId === threadId && notification.replyId === replyId,
    );
    if (item) return item;
    await delay(100);
  }
  throw new Error("Signed recipient did not receive the persisted mention notification");
}

let salesRealtime;
let engRealtime;
let report;

try {
  const sales = await createSignedUser("Sales", "SALES", "WASS");
  const eng = await createSignedUser("Engineering", "ENG", "PSTI");
  assert.notEqual(sales.id, eng.id);
  assert.notEqual(sales.token, eng.token);

  seedDirectory([sales, eng]);

  const salesRepository = repository(sales);
  const engRepository = repository(eng);
  assert.equal((await salesRepository.loadDirectory()).actor.id, sales.id);
  assert.equal((await engRepository.loadDirectory()).actor.id, eng.id);

  salesRealtime = createRealtimeSession(sales);
  engRealtime = createRealtimeSession(eng);

  const initialJoinMs = await waitFor(
    "both signed private user topics",
    () =>
      salesRealtime.sync.chatroomJoin?.joined === true &&
      engRealtime.sync.chatroomJoin?.joined === true,
    20000,
    () => ({
      salesSocket: salesRealtime.sync.socket?.readyState ?? null,
      engSocket: engRealtime.sync.socket?.readyState ?? null,
      salesJoin: salesRealtime.sync.chatroomJoin,
      engJoin: engRealtime.sync.chatroomJoin,
    }),
  );

  const foreignJoinStatus = await rejectForeignTopicJoin(sales, eng.id);
  assert.equal(
    foreignJoinStatus,
    "error",
    "A signed account must not join another account's private topic",
  );

  const thread = await salesRepository.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Topic",
      title: "06A.3 live private Realtime acceptance",
      body: "Disposable WebSocket notification fixture.",
    },
  });
  const reply = await salesRepository.submit({
    requestId: randomUUID(),
    threadId: thread.threadId,
    expectedVersion: 1,
    action: "reply",
    record: {
      body: "A genuine signed reply mentioning the recipient.",
      mentions: [eng.id],
    },
  });

  const mention = await waitForMention(
    engRepository,
    thread.threadId,
    reply.replyId,
  );
  assert.equal(mention.kind, "mention");
  assert.equal(mention.isUnread, true);

  const activityEvent = (event) =>
    event.kind === "intracom" &&
    event.thread_id === thread.threadId &&
    event.event_version === 2 &&
    event.change_type === "activity";

  await waitFor(
    "recipient live private activity invalidation",
    () => engRealtime.events.some(activityEvent),
    20000,
    () => ({ events: engRealtime.events }),
  );
  const receivedActivity = engRealtime.events.find(activityEvent);
  assert.deepEqual(
    Object.keys(receivedActivity).sort(),
    ["change_type", "event_version", "kind", "thread_id"],
    "Realtime payload must remain an invalidation hint without discussion content",
  );
  assert.ok(
    salesRealtime.events.some(activityEvent),
    "The author must receive its own private activity invalidation",
  );

  const previousSocket = engRealtime.sync.socket;
  assert.ok(previousSocket);
  previousSocket.close(1000, "controlled INTRACOM reconnect acceptance");
  await waitFor(
    "recipient private-topic reconnect",
    () =>
      engRealtime.sync.socket !== null &&
      engRealtime.sync.socket !== previousSocket &&
      engRealtime.sync.chatroomJoin?.joined === true &&
      engRealtime.reconnectCount > 0,
    25000,
    () => ({
      socket: engRealtime.sync.socket?.readyState ?? null,
      reconnectCount: engRealtime.reconnectCount,
      join: engRealtime.sync.chatroomJoin,
    }),
  );

  await engRepository.submit({
    requestId: randomUUID(),
    threadId: thread.threadId,
    expectedVersion: 2,
    action: "mark-read",
    record: { notificationId: mention.id },
  });

  const personalStateEvent = (event) =>
    event.kind === "intracom" &&
    event.thread_id === thread.threadId &&
    event.event_version === 2 &&
    event.change_type === "personal-state";
  await waitFor(
    "recipient live personal-state invalidation after reconnect",
    () => engRealtime.events.some(personalStateEvent),
    20000,
    () => ({ events: engRealtime.events }),
  );
  assert.equal(
    salesRealtime.events.some(personalStateEvent),
    false,
    "A recipient read-state change must remain on that user's private topic",
  );

  const readInbox = await engRepository.loadNotifications({ kind: "mention" });
  const readMention = readInbox.notifications.find((item) => item.id === mention.id);
  assert.ok(readMention);
  assert.equal(readMention.isUnread, false);
  assert.equal(readInbox.unreadCount, 0);

  const databaseEvidence = JSON.parse(
    sql(
      "select json_build_object(" +
        "'notification_rows',(select count(*) from intracom.notification_inbox where workspace_id=" +
        quote(workspaceId) +
        " and recipient_id=" +
        quote(eng.id) +
        " and thread_id=" +
        quote(thread.threadId) +
        ")," +
        "'processed_outbox_rows',(select count(*) from intracom.notification_outbox where event_version=2 and workspace_id=" +
        quote(workspaceId) +
        " and thread_id=" +
        quote(thread.threadId) +
        " and processed_at is not null)," +
        "'pending_outbox_rows',(select count(*) from intracom.notification_outbox where processed_at is null)," +
        "'realtime_activity_rows',(select count(*) from realtime.messages where topic=" +
        quote("chatroom:user:" + eng.id) +
        " and event='intracom-change' and payload->>'thread_id'=" +
        quote(thread.threadId) +
        " and payload->>'change_type'='activity')," +
        "'realtime_personal_state_rows',(select count(*) from realtime.messages where topic=" +
        quote("chatroom:user:" + eng.id) +
        " and event='intracom-change' and payload->>'thread_id'=" +
        quote(thread.threadId) +
        " and payload->>'change_type'='personal-state'))::text",
    ),
  );
  assert.equal(Number(databaseEvidence.notification_rows), 1);
  assert.equal(Number(databaseEvidence.processed_outbox_rows), 1);
  assert.equal(Number(databaseEvidence.pending_outbox_rows), 0);
  assert.ok(Number(databaseEvidence.realtime_activity_rows) >= 1);
  assert.ok(Number(databaseEvidence.realtime_personal_state_rows) >= 1);

  report = {
    checkpoint: "CP-INTRACOM-06A.3",
    transport: "Supabase Realtime v2 private WebSocket",
    environment: "Disposable Supabase CLI stack",
    signedAccounts: 2,
    ownPrivateTopicsJoined: true,
    foreignPrivateTopicJoinRejected: true,
    signedMentionNotificationPersisted: true,
    recipientReceivedLiveActivityInvalidation: true,
    reconnectRejoinedPrivateTopic: true,
    recipientReceivedPersonalStateAfterReconnect: true,
    notificationReadStatePersisted: true,
    realtimePayloadContainsNoDiscussionBody: true,
    initialJoinMs,
    reconnectCount: engRealtime.reconnectCount,
    databaseEvidence,
    assertions: {
      genuineGoTrueSessions: true,
      signedDirectoryAndWorkspaceContext: true,
      actualWebSocketTransport: true,
      privateTopicAuthorization: true,
      notificationOutboxProcessed: true,
      zeroPendingOutboxRows: true,
      productionWrites: 0,
      modelTrainingOrOptimization: false,
    },
  };
} finally {
  salesRealtime?.dispose();
  engRealtime?.dispose();
}

if (!report) throw new Error("Live INTRACOM Realtime acceptance did not produce a report");
mkdirSync(resolve("artifacts"), { recursive: true });
writeFileSync(
  resolve("artifacts/intracom-06a3-live-realtime.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log("CP_INTRACOM_06A3_ACCEPTANCE_REPORT " + JSON.stringify(report));
console.log(
  "CP_INTRACOM_06A3_REALTIME_WEBSOCKET_PASS " +
    JSON.stringify({
      signedAccounts: report.signedAccounts,
      ownPrivateTopicsJoined: report.ownPrivateTopicsJoined,
      foreignPrivateTopicJoinRejected: report.foreignPrivateTopicJoinRejected,
      recipientReceivedLiveActivityInvalidation:
        report.recipientReceivedLiveActivityInvalidation,
      reconnectCount: report.reconnectCount,
      recipientReceivedPersonalStateAfterReconnect:
        report.recipientReceivedPersonalStateAfterReconnect,
      notificationReadStatePersisted: report.notificationReadStatePersisted,
    }),
);
