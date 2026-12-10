// Real disposable GoTrue sessions and PostgREST RPCs; no production services.
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createServer as createViteServer } from "vite";
import { chromium } from "playwright";
import { createIntracomRepository } from "../frontend/apps/Intracom/native-repository.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as w } from "../frontend/workspace-identity.js";
const [authPort, restPort, dbName] = process.argv.slice(2);
assert.match(authPort, /^\d{2,5}$/);
assert.match(restPort, /^\d{2,5}$/);
assert.match(dbName, /^[A-Za-z0-9_.-]+$/);
const authBase =
    process.env.INTRACOM_AUTH_BASE || "http://127.0.0.1:" + authPort,
  restBase =
    process.env.INTRACOM_REST_BASE || "http://127.0.0.1:" + restPort;
const apiKey = process.env.INTRACOM_API_KEY || "";
const realtimeLive = process.env.INTRACOM_REALTIME_LIVE === "1";
const realtimeUrl = process.env.INTRACOM_REALTIME_URL || "";
if (realtimeLive) {
  assert.ok(apiKey, "Live Realtime acceptance requires a disposable publishable key.");
  assert.ok(realtimeUrl, "Live Realtime acceptance requires the local Supabase URL.");
}
const password = randomBytes(24).toString("base64url") + "Aa1!";
async function call(base, path, { method = "GET", body, token } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      Accept: "application/json",
      ...(apiKey ? { apikey: apiKey } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(12000),
  });
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = raw;
  }
  return { status: res.status, data };
}
async function ready(base, path) {
  for (let i = 0; i < 42; i++) {
    try {
      if ((await call(base, path)).status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 350));
  }
  throw Error("Disposable service unavailable");
}
function sql(query) {
  return execFileSync(
    "docker",
    [
      "exec",
      dbName,
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      process.env.INTRACOM_DB_USER || "postgres",
      "-d",
      "postgres",
      "-c",
      query,
    ],
    { encoding: "utf8", timeout: 12000 },
  ).trim();
}
async function login(label, department, company) {
  const email = "fixture-" + randomBytes(7).toString("hex") + "@example.test";
  assert.equal(
    (
      await call(authBase, "/signup", {
        method: "POST",
        body: { email, password },
      })
    ).status,
    200,
  );
  const response = await call(authBase, "/token?grant_type=password", {
    method: "POST",
    body: { email, password },
  });
  assert.equal(response.status, 200);
  const { user, access_token: token, refresh_token } = response.data;
  assert.match(user.id, /^[a-f0-9-]{36}$/);
  assert.ok(token && refresh_token);
  const fresh = await call(authBase, "/token?grant_type=refresh_token", {
    method: "POST",
    body: { refresh_token },
  });
  assert.equal(fresh.status, 200);
  assert.equal(fresh.data.user.id, user.id);
  const actor = {
    label,
    department,
    company,
    id: user.id,
    token: fresh.data.access_token,
  };
  assert.equal(
    (await call(authBase, "/user", { token: actor.token })).data.id,
    actor.id,
  );
  return actor;
}
function signedContext(actor) {
  const auth = {
    isSignedIn: true,
    userId: actor.id,
    async token() {
      return actor.token;
    },
    async getVerifiedUser() {
      const result = await call(authBase, "/user", { token: actor.token });
      if (result.status !== 200 || result.data?.id !== actor.id) {
        throw new Error("The signed Realtime identity could not be verified.");
      }
      return result.data;
    },
  };
  const api = {
    async rpc(name, args) {
      const result = await call(restBase, "/rpc/" + name, {
        method: "POST",
        body: args,
        token: actor.token,
      });
      if (result.status !== 200) {
        const err = new Error(result.data?.message || "RPC failed");
        err.code = result.data?.code;
        err.status = result.status;
        throw err;
      }
      return result.data;
    },
    async context() {
      const result = await call(restBase, "/rpc/current_workspace_id", {
        method: "POST",
        body: { u: actor.id },
        token: actor.token,
      });
      if (result.status !== 200 || result.data !== w) {
        throw new Error("The signed Realtime workspace context could not be verified.");
      }
      return { user_id: actor.id, workspace_id: result.data };
    },
  };
  return { auth, api };
}
function repository(actor) {
  const { auth, api } = signedContext(actor);
  return createIntracomRepository({ auth, workspaceId: w, api });
}
// The default disposable GoTrue runner records and dispatches realtime.send rows.
// INTRACOM_REALTIME_LIVE=1 instead uses the isolated Supabase Realtime service and
// waits for the actual private WebSocket event before accepting the browser update.
function realtimeMessages(threadId, eventVersion, changeType) {
  assert.match(threadId, /^[a-f0-9-]{36}$/i);
  assert.ok(Number.isSafeInteger(eventVersion) && eventVersion > 0);
  assert.ok(["activity", "personal-state"].includes(changeType));
  const query =
    "select coalesce(json_agg(json_build_object('topic',topic,'event',event,'payload',payload,'private',private) order by id),'[]'::json)::text from realtime.messages where event='intracom-change' and payload->>'thread_id'='" +
    threadId +
    "' and payload->>'event_version'='" +
    eventVersion +
    "' and payload->>'change_type'='" +
    changeType +
    "'";
  return JSON.parse(sql(query) || "[]");
}

async function deliverRealtimeHint(page, actor, row) {
  assert.equal(row.topic, "chatroom:user:" + actor.id);
  assert.equal(row.event, "intracom-change");
  assert.equal(row.private, true);
  if (realtimeLive) {
    await page.waitForFunction(
      ({ threadId, eventVersion, changeType }) =>
        window.__intracomRealtimeEvents?.some(
          (event) =>
            event.thread_id === threadId &&
            event.event_version === eventVersion &&
            event.change_type === changeType,
        ),
      {
        threadId: row.payload.thread_id,
        eventVersion: row.payload.event_version,
        changeType: row.payload.change_type,
      },
      { timeout: 20000 },
    );
    return;
  }
  await page.evaluate(
    ({ userId, payload }) => {
      const subscription = window.__intracomRealtimeHandlers?.get(userId);
      if (!subscription)
        throw new Error(
          "The native INTRACOM session is not subscribed to its private user topic.",
        );
      subscription.onEvent({ kind: "intracom", ...payload });
    },
    { userId: actor.id, payload: row.payload },
  );
}

await ready(authBase, "/health");
await ready(restBase, "/");
const sales = await login("Sales", "SALES", "WASS"),
  eng = await login("Engineering", "ENG", "PSTI"),
  finance = await login("Finance", "FINANCE", "WAO"),
  readOnly = await login("Read Only", "OJT_PENDING", "WASS");
assert.notEqual(sales.id, eng.id);
assert.notEqual(sales.id, finance.id);
assert.notEqual(eng.id, finance.id);
assert.notEqual(sales.id, readOnly.id);
assert.notEqual(sales.token, eng.token);
assert.notEqual(sales.token, finance.token);
assert.notEqual(eng.token, finance.token);
assert.notEqual(sales.token, readOnly.token);
sql(
  "insert into public.workspaces values ('" +
    w +
    "'); insert into dda.department(workspace_id,id,name) values ('" +
    w +
    "','SALES','Sales and Marketing'),('" +
    w +
    "','ENG','Engineering'),('" +
    w +
    "','FINANCE','Finance'),('" +
    w +
    "','IT','Information Technology'),('" +
    w +
    "','LOGISTICS','Logistics'),('" +
    w +
    "','OPERATIONS','Operations'),('" +
    w +
    "','PROCUREMENT','Procurement'),('" +
    w +
    "','HR','HR and Administration'),('" +
    w +
    "','OJT_PENDING','OJT placement pending')",
);
for (const a of [sales, eng, finance]) {
  sql(
    "insert into public.profiles values ('" +
      a.id +
      "','Fixture " +
      a.label +
      "','active'); insert into public.workspace_members values ('" +
      w +
      "','" +
      a.id +
      "',true); insert into dda.person values ('" +
      w +
      "','" +
      a.id +
      "','Fixture " +
      a.label +
      "','" +
      a.department +
      "','" +
      a.company +
      "'); insert into intracom.department_grant values ('" +
      w +
      "','" +
      a.id +
      "','" +
      a.department +
      "',true," +
      (a === eng) +
      ")",
  );
}
sql(
  "insert into intracom.group_grant values ('" +
    w +
    "','" +
    eng.id +
    "',true,true)",
);
const departmentIds = [
  "ENG",
  "FINANCE",
  "IT",
  "LOGISTICS",
  "OPERATIONS",
  "PROCUREMENT",
  "SALES",
];
const companyIds = ["WASS", "PSTI", "WAO"];
const directoryEmployeeRows = [];
for (let index = 1; index <= 40; index += 1) {
  const id =
    index === 40
      ? readOnly.id
      : "00000000-0000-4000-8000-" + String(1000 + index).padStart(12, "0");
  const displayName =
    index === 40
      ? "Fixture Read Only"
      : "Fixture Directory Employee " + String(index).padStart(2, "0");
  const departmentId =
    index === 39
      ? "HR"
      : index === 40
        ? "OJT_PENDING"
        : departmentIds[(index - 1) % departmentIds.length];
  const company = companyIds[(index - 1) % companyIds.length];
  directoryEmployeeRows.push({ id, displayName, departmentId, company });
}
const profileValues = directoryEmployeeRows
  .map((x) => "('" + x.id + "','" + x.displayName + "','active')")
  .join(",");
const membershipValues = directoryEmployeeRows
  .map((x) => "('" + w + "','" + x.id + "',true)")
  .join(",");
const personValues = directoryEmployeeRows
  .map(
    (x) =>
      "('" +
      w +
      "','" +
      x.id +
      "','" +
      x.displayName +
      "','" +
      x.departmentId +
      "','" +
      x.company +
      "')",
  )
  .join(",");
sql(
  "insert into public.profiles(id,display_name,status) values " +
    profileValues +
    "; insert into public.workspace_members(workspace_id,user_id,active) values " +
    membershipValues +
    "; insert into dda.person(workspace_id,id,name,department_id,company) values " +
    personValues,
);
const s = repository(sales),
  e = repository(eng),
  financeRepository = repository(finance),
  readOnlyRepository = repository(readOnly);
const directory = await s.loadDirectory();
assert.equal(directory.actor.id, sales.id);
const readOnlyDirectory = await readOnlyRepository.loadDirectory();
assert.equal(readOnlyDirectory.actor.departmentId, "OJT_PENDING");
assert.equal(
  readOnlyDirectory.departments.some((x) => x.canPost),
  false,
);
assert.equal(readOnlyDirectory.canReport, false);
const noPostingCreate = {
  requestId: randomUUID(),
  action: "create",
  record: {
    departmentId: "SALES",
    type: "Topic",
    title: "Read-only create must fail",
    body: "No department posting membership.",
  },
};
await assert.rejects(
  readOnlyRepository.submit(noPostingCreate),
  (error) => error.code === "42501",
);
console.log("INTRACOM_01A1_NO_POSTING_BACKEND_DENIAL_PASS");
const expectedDepartments = [
  "ENG",
  "FINANCE",
  "IT",
  "LOGISTICS",
  "OPERATIONS",
  "PROCUREMENT",
  "SALES",
];
assert.deepEqual(
  directory.departments.map((x) => x.id).sort(),
  expectedDepartments,
);
assert.equal(
  directory.people.length,
  43,
  "The disposable directory must contain 43 active employee identities.",
);
assert.equal(
  new Set(directory.people.map((x) => x.id)).size,
  43,
  "Directory employee IDs must remain unique.",
);
assert.equal(
  directory.people.filter((x) => x.departmentId !== null).length,
  41,
  "All non-HR/non-OJT fixture employees must project to one of the seven departments.",
);
assert.equal(
  directory.people.filter((x) => x.departmentId === null).length,
  2,
  "HR and OJT-pending employee department fields must remain unavailable in this fixture.",
);
assert.deepEqual([...new Set(directory.people.map((x) => x.company))].sort(), [
  "PSTI",
  "WAO",
  "WASS",
]);
const hrEmployee = directory.people.find(
  (x) => x.name === "Fixture Directory Employee 39",
);
const ojtEmployee = directory.people.find(
  (x) => x.name === "Fixture Read Only",
);
assert.ok(
  hrEmployee && ojtEmployee,
  "The HR and OJT directory fixtures must exist.",
);
assert.equal(hrEmployee.departmentId, null);
assert.equal(hrEmployee.hrReadable, false);
assert.equal(ojtEmployee.departmentId, null);
assert.equal(ojtEmployee.hrReadable, false);
assert.equal(directory.departments.find((x) => x.id === "SALES").canPost, true);
assert.equal(directory.departments.find((x) => x.id === "ENG").canPost, false);
assert.equal(
  directory.departments.find((x) => x.id === "FINANCE").canPost,
  false,
);
assert.equal(directory.canReport, false);
assert.equal(
  directory.departments.some((x) => x.canModerate),
  false,
);
const engineeringDirectory = await e.loadDirectory(),
  financeDirectory = await financeRepository.loadDirectory();
assert.equal(engineeringDirectory.people.length, 43);
assert.equal(financeDirectory.people.length, 43);
assert.equal(
  engineeringDirectory.departments.find((x) => x.id === "ENG").canPost,
  true,
);
assert.equal(
  financeDirectory.departments.find((x) => x.id === "FINANCE").canPost,
  true,
);
assert.equal((await s.listThreads()).items.length, 0);
await assert.rejects(
  s.loadParticipation({ start: "2026-01-01", end: "2027-01-01" }),
  (err) => err.code === "42501",
);
const command = {
  requestId: randomUUID(),
  action: "create",
  record: {
    departmentId: "SALES",
    type: "Issue",
    title: "Two-session issue",
    body: "**Persistent** fixture",
  },
};
const created = await s.submit(command);
assert.equal(created.version, 1);
assert.equal((await s.submit(command)).replayed, true);
await assert.rejects(
  s.submit({
    ...command,
    record: { ...command.record, title: "Conflicting request envelope" },
  }),
  (error) => error.code === "PT409",
);
assert.equal(
  (await s.listThreads({ query: "Two-session issue" })).items.length,
  1,
);
assert.equal(
  (await s.listThreads({ query: "Conflicting request envelope" })).items.length,
  0,
);
const id = created.threadId;
const initialPersonalState = await e.loadThread(id);
assert.equal(initialPersonalState.personalState.isFollowing, false);
assert.equal(initialPersonalState.personalState.isUnread, false);
assert.equal(
  (await s.loadThread(id)).personalState.isFollowing,
  true,
  "The author must automatically follow a new discussion.",
);
const follow = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 1,
  action: "follow",
  record: {},
};
assert.equal((await e.submit(follow)).version, 1);
assert.equal((await e.submit(follow)).replayed, true);
assert.equal((await e.loadThread(id)).personalState.isFollowing, true);
assert.equal(
  (await s.loadThread(id)).personalState.isFollowing,
  true,
  "The author follow must remain independent from another employee follow.",
);
const markUnread = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 1,
  action: "mark-unread",
  record: {},
};
assert.equal((await e.submit(markUnread)).version, 1);
assert.equal((await e.loadThread(id)).personalState.unreadCount, 1);
const markRead = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 1,
  action: "mark-read",
  record: {},
};
assert.equal((await e.submit(markRead)).version, 1);
assert.equal((await e.loadThread(id)).personalState.isUnread, false);
const unfollow = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 1,
  action: "unfollow",
  record: {},
};
assert.equal((await e.submit(unfollow)).version, 1);
assert.equal((await e.submit(follow)).replayed, true);
assert.equal((await e.loadThread(id)).personalState.isFollowing, false);
assert.equal(
  (await s.loadThread(id)).personalState.isFollowing,
  true,
  "Unfollowing as another employee must not remove the author follow.",
);
const ordinaryDetail = await s.loadThread(id);
assert.equal(ordinaryDetail.canReassign, false);
for (const action of ["close", "transfer", "pin", "hide-reply"])
  assert.equal(
    ordinaryDetail.actions.includes(action),
    false,
    "Ordinary posting account must not receive " + action + " action.",
  );
const wrongDepartmentCreate = {
  requestId: randomUUID(),
  action: "create",
  record: {
    departmentId: "ENG",
    type: "Issue",
    title: "Wrong department create",
    body: "This must be rejected.",
  },
};
await assert.rejects(
  s.submit(wrongDepartmentCreate),
  (error) => error.code === "42501",
);
assert.equal((await e.loadThread(id)).thread.title, "Two-session issue");
const edit = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 1,
  action: "edit",
  record: { body: "**Edited** persistent fixture" },
};
assert.equal((await s.submit(edit)).version, 2);
assert.equal((await s.submit(edit)).replayed, true);
let detail = await e.loadThread(id);
assert.equal(detail.thread.body, "**Edited** persistent fixture");
assert.equal(detail.revisionCount, 1);
const reply = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 2,
  action: "reply",
  record: { body: "Cross-company engineering response" },
};
assert.equal((await e.submit(reply)).version, 3);
assert.equal((await s.loadThread(id)).replies.length, 1);
// M4/M7: compare the signed list/detail projection and the event-author read watermark.
const engineeringDetail = await e.loadThread(id);
const salesDetail = await s.loadThread(id);
assert.equal(
  engineeringDetail.personalState.lastReadVersion,
  3,
  "The event author must be marked read through the committed event version.",
);
assert.equal(engineeringDetail.personalState.isUnread, false);
assert.equal(
  salesDetail.personalState.lastReadVersion,
  2,
  "The sales author remains read through their own edit while the engineering reply remains unread.",
);
assert.equal(salesDetail.personalState.isUnread, true);
assert.equal(salesDetail.personalState.unreadCount, 1);
const engineeringFeedItem = (
  await e.listThreads({ query: "Cross-company engineering response" })
).items[0];
assert.equal(engineeringFeedItem.id, id);
assert.equal(engineeringFeedItem.isUnread, false);
assert.equal(
  engineeringFeedItem.lastReadVersion,
  engineeringDetail.personalState.lastReadVersion,
);
const salesFeedItem = (
  await s.listThreads({ query: "Cross-company engineering response" })
).items[0];
assert.equal(salesFeedItem.isUnread, true);
assert.equal(salesFeedItem.unreadCount, 1);
assert.equal(
  salesFeedItem.lastReadVersion,
  salesDetail.personalState.lastReadVersion,
);
assert.equal(salesFeedItem.unreadCount, salesDetail.personalState.unreadCount);
await assert.rejects(
  s.submit({
    requestId: randomUUID(),
    threadId: id,
    expectedVersion: 2,
    action: "mark-read",
    record: {},
  }),
  (error) => error.code === "PT409",
);
const staleReadDetail = await s.loadThread(id);
assert.equal(staleReadDetail.thread.version, 3);
assert.equal(staleReadDetail.personalState.isUnread, true);
assert.equal(staleReadDetail.personalState.unreadCount, 1);
const acknowledgedRead = await s.submit({
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 3,
  action: "mark-read",
  record: {},
});
assert.equal(acknowledgedRead.version, 3);
assert.equal((await s.loadThread(id)).personalState.isUnread, false);
await assert.rejects(
  e.submit({
    requestId: randomUUID(),
    threadId: id,
    expectedVersion: 2,
    action: "follow",
    record: {},
  }),
  (error) => error.code === "PT409",
);
const staleEdit = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 2,
  action: "edit",
  record: { body: "Stale revision must not overwrite committed reply" },
};
await assert.rejects(s.submit(staleEdit), (error) => error.code === "PT409");
detail = await s.loadThread(id);
assert.equal(detail.thread.version, 3);
assert.equal(detail.thread.body, "**Edited** persistent fixture");
assert.equal(detail.revisionCount, 1);
const replyId = (await e.loadThread(id)).replies[0].id;
const ordinaryHide = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 3,
  action: "hide-reply",
  record: { replyId, reason: "Ordinary posting must not moderate" },
};
await assert.rejects(s.submit(ordinaryHide), (error) => error.code === "42501");
const hide = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 3,
  action: "hide-reply",
  record: { replyId, reason: "Disposable moderation acceptance" },
};
assert.equal((await e.submit(hide)).version, 4);
detail = await s.loadThread(id);
assert.equal(detail.replies[0].hidden, true);
const visibleReply = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 4,
  action: "reply",
  record: { body: "Visible follow-up after moderation" },
};
assert.equal((await e.submit(visibleReply)).version, 5);
detail = await e.loadThread(id);
assert.equal(detail.replies[1].hidden, false);
const transfer = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 5,
  action: "transfer",
  record: { departmentId: "ENG", ownerId: eng.id },
};
assert.equal((await e.submit(transfer)).version, 6);
detail = await e.loadThread(id);
assert.equal(detail.thread.department_id, "ENG");
assert.equal(detail.thread.owner_id, eng.id);
const competingWrites = await Promise.allSettled([
  s.submit({
    requestId: randomUUID(),
    threadId: id,
    expectedVersion: 6,
    action: "edit",
    record: { body: "Concurrent author edit" },
  }),
  e.submit({
    requestId: randomUUID(),
    threadId: id,
    expectedVersion: 6,
    action: "update",
    record: { priority: "High", ownerId: eng.id },
  }),
]);
assert.equal(
  competingWrites.filter((result) => result.status === "fulfilled").length,
  1,
);
assert.equal(
  competingWrites.filter((result) => result.status === "rejected").length,
  1,
);
assert.equal(
  competingWrites.find((result) => result.status === "rejected").reason.code,
  "PT409",
);
detail = await e.loadThread(id);
assert.equal(detail.thread.version, 7);
const competingEvents = detail.events.filter((event) => event.version === 7);
assert.equal(competingEvents.length, 1);
assert.ok(["edit", "update"].includes(competingEvents[0].kind));
const update = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 7,
  action: "update",
  record: {
    status: "In Progress",
    priority: "High",
    ownerId: eng.id,
    targetDate: "2026-12-15",
    nextAction: "Complete cross-company review",
  },
};
assert.equal((await e.submit(update)).version, 8);
detail = await e.loadThread(id);
assert.equal(detail.thread.status, "In Progress");
assert.equal(detail.thread.priority, "High");
assert.equal(detail.thread.next_action, "Complete cross-company review");
const pin = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 8,
  action: "pin",
  record: {},
};
assert.equal((await e.submit(pin)).version, 9);
assert.equal((await e.loadThread(id)).thread.pinned, true);
const requestClose = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 9,
  action: "request-close",
  record: { outcome: "Resolved", summary: "Author requests moderator closure" },
};
assert.equal((await s.submit(requestClose)).version, 10);
assert.equal((await e.loadThread(id)).thread.status, "In Progress");
const close = () =>
  e.submit({
    requestId: randomUUID(),
    threadId: id,
    expectedVersion: 10,
    action: "close",
    record: { outcome: "Resolved", summary: "One authoritative closure" },
  });
const outcomes = await Promise.allSettled([close(), close()]);
assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 1);
assert.equal(
  outcomes.find((x) => x.status === "rejected").reason.code,
  "PT409",
);
detail = await s.loadThread(id);
assert.equal(detail.resolutions.length, 1);
assert.equal(detail.thread.status, "Closed");
const requestReopen = {
  requestId: randomUUID(),
  threadId: id,
  expectedVersion: 11,
  action: "request-reopen",
  record: { reason: "Author requests a follow-up" },
};
assert.equal((await s.submit(requestReopen)).version, 12);
assert.equal((await e.loadThread(id)).thread.status, "Closed");
assert.equal(
  (
    await e.submit({
      requestId: randomUUID(),
      threadId: id,
      expectedVersion: 12,
      action: "reopen",
      record: { reason: "Follow-up" },
    })
  ).version,
  13,
);
detail = await e.loadThread(id);
assert.equal(detail.thread.status, "Open");
assert.equal(detail.thread.pinned, true);
assert.equal(detail.resolutions.length, 1);
const expectedActions = [
  "create",
  "edit",
  "reply",
  "hide-reply",
  "reply",
  "transfer",
  competingEvents[0].kind,
  "update",
  "pin",
  "request-close",
  "close",
  "request-reopen",
  "reopen",
];
assert.deepEqual(
  detail.events.map((event) => event.kind),
  expectedActions,
);
assert.equal((await e.loadToolbox()).counts.Open, 1);
const report = await e.loadParticipation({
  start: "2020-01-01",
  end: "2100-01-01",
});
assert.equal(report.contributors, 2);
console.log("INTRACOM_06A1_FOLLOW_READ_PERSONAL_STATE_PASS");
console.log("INTRACOM_01A1_ORDINARY_POSTING_NO_MODERATION_PASS");
console.log("INTRACOM_M6_ALL_11_LIFECYCLE_ACTIONS_PASS");
console.log("INTRACOM_M10_IDEMPOTENCY_AND_CROSS_SESSION_CONCURRENCY_PASS");
// Exercise the actual operational renderer with real signed RPC responses, in
// separate browser contexts. Tokens remain server-side in this test-only proxy.
const actors = { sales, eng, readonly: readOnly };
const notificationListRequests = [];
let interruptedRequest = null,
  replayedRequest = false,
  browserThreadId = null;
let refreshRequestId = null,
  refreshThreadId = null,
  recoveredRefreshRequest = false;
let reloadRequestId = null,
  reloadThreadId = null,
  recoveredRequest = false;
let receiptEndpointUnavailable = false,
  receiptLookupFailureCode = null;
let preCommitRequestId = null;
let deniedRetryRequestId = null,
  denyRetry = false;
// Use Vite's module pipeline so browser imports of React and ReactDOM resolve
// exactly as they do in the application instead of serving raw ES modules.
const viteServer = await createViteServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
const originServer = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.pathname === "/") {
      const label = url.searchParams.get("actor"),
        actor = actors[label];
      if (!actor) {
        res.writeHead(400);
        res.end();
        return;
      }
      const actorPayload = JSON.stringify({
        id: actor.id,
        label,
        token: realtimeLive ? actor.token : null,
      });
      const realtimeImport = realtimeLive
        ? 'import {PlatformSync} from "/frontend/platform-sync.js";'
        : "";
      const realtimeOrigin = JSON.stringify(
        realtimeUrl.replace(/^http:/, "https:"),
      );
      const realtimeKey = JSON.stringify(apiKey);
      const realtimeSource = realtimeLive
        ? `auth.token=async()=>actor.token;
auth.getVerifiedUser=async()=>({id:auth.userId});
class LocalSocket extends WebSocket {
  constructor(url) { super(url.replace(/^wss:/, "ws:")); }
}
const platformSync=new PlatformSync({
  auth,api,url:${realtimeOrigin},publishableKey:${realtimeKey},
  WebSocketImpl:LocalSocket,locks:null,storage:null,
  visible:()=>true,online:()=>true,onInvalidate:async()=>true
});
window.__intracomLiveSync=platformSync;
platformSync.start({userId:auth.userId,workspaceId,boardIds:[]});
const realtime={
  subscribePrivateTopic(topic,onEvent,scope){
    const entry={topic,onEvent,onReconnect:scope.onReconnect};
    window.__intracomRealtimeHandlers.set(scope.userId,entry);
    const unsubscribe=platformSync.subscribePrivateTopic(
      topic,
      event=>{window.__intracomRealtimeEvents.push(event);onEvent(event);},
      {...scope,onReconnect:()=>{
        window.__intracomRealtimeReconnects+=1;
        scope.onReconnect?.();
      }}
    );
    return ()=>{
      if(window.__intracomRealtimeHandlers.get(scope.userId)===entry)
        window.__intracomRealtimeHandlers.delete(scope.userId);
      unsubscribe();
    };
  }
};`
        : `const realtime={
  subscribePrivateTopic(topic,onEvent,scope){
    const entry={topic,onEvent,onReconnect:scope.onReconnect};
    window.__intracomRealtimeHandlers.set(scope.userId,entry);
    return ()=>{
      if(window.__intracomRealtimeHandlers.get(scope.userId)===entry)
        window.__intracomRealtimeHandlers.delete(scope.userId);
    };
  }
};`;
      const html = `<!doctype html><html lang="en" data-aps-monday-theme="light"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><main id="host"></main><script type="module">
import {createIntracomHostSync} from "/frontend/intracom-host.js";
${realtimeImport}
const actor=${actorPayload};
const workspaceId=${JSON.stringify(w)};
const auth={isSignedIn:true,userId:actor.id};
const api={
  async rpc(name,args){
    const response=await fetch("/fixture-rpc/"+actor.label+"/"+name,{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(args)
    });
    const data=await response.json();
    if(!response.ok){
      const error=new Error(data.message);error.code=data.code;error.status=response.status;throw error;
    }
    return data;
  },
  async context(){return {user_id:auth.userId,workspace_id:workspaceId};}
};
window.__intracomRealtimeHandlers=new Map();
window.__intracomRealtimeEvents=[];
window.__intracomRealtimeReconnects=0;
${realtimeSource}
const hostSync=createIntracomHostSync({native:true});
await hostSync({container:document.querySelector("#host"),auth,api,userId:auth.userId,workspaceId,realtime});
</script></body></html>`;

      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(html);
      return;
    }
    const match = url.pathname.match(
      /^\/fixture-rpc\/(sales|eng|readonly)\/(intracom_(?:directory|list|detail|submit|toolbox|participation|receipt)_v1)$/,
    );
    if (match && req.method === "POST") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const args = JSON.parse(body);
      const isNotificationList =
        match[2] === "intracom_list_v1" &&
        args.p_filter?.notificationInbox === true;
      if (isNotificationList) {
        notificationListRequests.push({
          actor: match[1],
          phase: "start",
          kind: args.p_filter.notificationKind || "all",
          at: Date.now(),
        });
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_receipt_v1" &&
        receiptEndpointUnavailable
      ) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            code: "PGRST202",
            message:
              "Could not find the function public.intracom_receipt_v1 in the schema cache",
          }),
        );
        return;
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_receipt_v1" &&
        receiptLookupFailureCode
      ) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            code: receiptLookupFailureCode,
            message: "Signed CRM session temporarily unavailable",
          }),
        );
        return;
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_submit_v1" &&
        args.p_action === "create" &&
        args.p_record?.title === "Native browser uncommitted draft" &&
        !preCommitRequestId
      ) {
        preCommitRequestId = args.p_request_id;
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            code: "NETWORK_UNAVAILABLE",
            message: "Fixture response interrupted before commit",
          }),
        );
        return;
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_submit_v1" &&
        denyRetry &&
        args.p_request_id === deniedRetryRequestId
      ) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            code: "28000",
            message: "Fixture retry session unavailable",
          }),
        );
        return;
      }
      const result = await call(restBase, "/rpc/" + match[2], {
        method: "POST",
        body: args,
        token: actors[match[1]].token,
      });
      if (isNotificationList) {
        notificationListRequests.push({
          actor: match[1],
          phase: "finish",
          kind: args.p_filter.notificationKind || "all",
          status: result.status,
          unreadCount: result.data?.unreadCount ?? null,
          hasNotifications: Array.isArray(result.data?.notifications),
          at: Date.now(),
        });
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_submit_v1" &&
        args.p_action === "create" &&
        args.p_record?.title === "Native browser denied retry" &&
        result.status === 200 &&
        !deniedRetryRequestId
      ) {
        deniedRetryRequestId = args.p_request_id;
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            code: "NETWORK_UNAVAILABLE",
            message: "Fixture response interrupted after commit",
          }),
        );
        return;
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_receipt_v1" &&
        args.p_request_id === refreshRequestId &&
        result.status === 200 &&
        result.data.found === true
      )
        recoveredRefreshRequest = true;
      if (
        match[1] === "sales" &&
        match[2] === "intracom_receipt_v1" &&
        args.p_request_id === reloadRequestId &&
        result.status === 200 &&
        result.data.found === true
      )
        recoveredRequest = true;
      if (
        match[1] === "sales" &&
        match[2] === "intracom_submit_v1" &&
        args.p_action === "create" &&
        args.p_record?.title === "Native browser issue" &&
        result.status === 200
      ) {
        if (!interruptedRequest) {
          interruptedRequest = args.p_request_id;
          browserThreadId = result.data.threadId;
          res.writeHead(503, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              code: "NETWORK_UNAVAILABLE",
              message: "Fixture response interrupted after commit",
            }),
          );
          return;
        }
        replayedRequest =
          args.p_request_id === interruptedRequest &&
          result.data.replayed === true;
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_submit_v1" &&
        args.p_action === "create" &&
        args.p_record?.title === "Native browser refresh recovery" &&
        result.status === 200 &&
        !refreshRequestId
      ) {
        refreshRequestId = args.p_request_id;
        refreshThreadId = result.data.threadId;
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            code: "NETWORK_UNAVAILABLE",
            message: "Fixture response interrupted after commit",
          }),
        );
        return;
      }
      if (
        match[1] === "sales" &&
        match[2] === "intracom_submit_v1" &&
        args.p_action === "create" &&
        args.p_record?.title === "Native browser reload recovery" &&
        result.status === 200 &&
        !reloadRequestId
      ) {
        reloadRequestId = args.p_request_id;
        reloadThreadId = result.data.threadId;
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            code: "NETWORK_UNAVAILABLE",
            message: "Fixture response interrupted after commit",
          }),
        );
        return;
      }
      res.writeHead(result.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result.data));
      return;
    }
    viteServer.middlewares(req, res, () => {
      if (!res.headersSent) {
        res.writeHead(404);
        res.end();
      }
    });
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end("Fixture request failed");
  }
});
let browser;
try {
  await new Promise((r) => originServer.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + originServer.address().port;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    q = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    tabletPortrait = await browser.newPage({
      viewport: { width: 834, height: 1112 },
    }),
    tabletLandscape = await browser.newPage({
      viewport: { width: 1024, height: 768 },
    }),
    readOnlyPage = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
  const errors = [],
    failedResponses = [],
    failedRequests = [];
  let expectedInterruptedResponses = 0;
  for (const page of [p, q, tabletPortrait, tabletLandscape, readOnlyPage]) {
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (
        msg.type() === "error" &&
        !msg.text().startsWith("Failed to load resource:")
      )
        errors.push(msg.text());
    });
    page.on("response", (response) => {
      if (response.status() < 400) return;
      const url = new URL(response.url());
      if (
        response.status() === 503 &&
        url.pathname === "/fixture-rpc/sales/intracom_submit_v1"
      ) {
        expectedInterruptedResponses += 1;
        return;
      }
      if (
        response.status() === 404 &&
        receiptEndpointUnavailable &&
        url.pathname === "/fixture-rpc/sales/intracom_receipt_v1"
      )
        return;
      if (
        response.status() === 401 &&
        receiptLookupFailureCode &&
        url.pathname === "/fixture-rpc/sales/intracom_receipt_v1"
      )
        return;
      if (
        response.status() === 401 &&
        denyRetry &&
        url.pathname === "/fixture-rpc/sales/intracom_submit_v1"
      )
        return;
      failedResponses.push(response.status() + " " + url.pathname);
    });
    page.on("requestfailed", (request) =>
      failedRequests.push(
        new URL(request.url()).pathname +
          ": " +
          (request.failure()?.errorText || "request failed"),
      ),
    );
  }
  await p.goto(origin + "/?actor=sales");
  await p
    .locator(".ic-portal__sidebar-footer")
    .getByText("Fixture Sales", { exact: true })
    .waitFor();
  assert.equal(
    await p.getByText(/Demo participant|synthetic data only/).count(),
    0,
  );
  await p.getByRole("button", { name: "New Thread", exact: true }).click();
  await p.getByLabel("Title", { exact: true }).fill("Native browser issue");
  await p
    .getByLabel("Description", { exact: true })
    .fill("**Native** persistent browser discussion");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByRole("alert")
    .getByText("Fixture response interrupted after commit")
    .waitFor();
  assert.equal(
    await p.getByLabel("Title", { exact: true }).inputValue(),
    "Native browser issue",
  );
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p.getByRole("heading", { name: "Native browser issue" }).waitFor();
  assert.ok(
    replayedRequest,
    "An ambiguous commit must reuse its exact request ID",
  );
  assert.equal(
    (await s.listThreads({ query: "Native browser issue" })).items.length,
    1,
  );
  console.log("INTRACOM_NATIVE_AMBIGUOUS_COMMIT_RECOVERY_PASS");
  assert.equal(await p.locator(".ic-formatted strong").textContent(), "Native");

  await q.goto(origin + "/?actor=eng");
  await q
    .locator(".ic-portal__sidebar-footer")
    .getByText("Fixture Engineering", { exact: true })
    .waitFor();
  if (realtimeLive) {
    await Promise.all([p, q].map((page) =>
      page.waitForFunction(
        () => window.__intracomLiveSync?.chatroomJoin?.joined === true,
        null,
        { timeout: 20000 },
      ),
    ));
    console.log("INTRACOM_M7_TWO_SIGNED_PRIVATE_WEBSOCKET_JOIN_PASS");
  }
  await q.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  const duplicateIds = await q.locator("#host [id]").evaluateAll((elements) => {
    const seen = new Set(),
      duplicates = new Set();
    for (const element of elements) {
      if (seen.has(element.id)) duplicates.add(element.id);
      seen.add(element.id);
    }
    return [...duplicates];
  });
  assert.deepEqual(
    duplicateIds,
    [],
    "Native thread detail must not render duplicate form IDs",
  );
  await q.getByRole("button", { name: "Follow", exact: true }).click();
  await q.getByRole("button", { name: "Following", exact: true }).waitFor();
  await q.getByRole("button", { name: "Following", exact: true }).click();
  await q.getByRole("button", { name: "Follow", exact: true }).waitFor();
  await q.getByRole("button", { name: "Mark unread", exact: true }).click();
  await q.getByRole("button", { name: "Mark read", exact: true }).waitFor();
  await q.getByRole("button", { name: "Mark read", exact: true }).click();
  await q.getByRole("button", { name: "Mark unread", exact: true }).waitFor();
  await q.getByRole("button", { name: "Mark unread", exact: true }).click();
  await q.getByRole("button", { name: "Mark read", exact: true }).waitFor();
  await q
    .locator(".ic-portal__nav-item")
    .filter({ hasText: "Discussion Feed" })
    .click();
  const unreadCard = q
    .locator(".ic-thread-card")
    .filter({ hasText: "Native browser issue" });
  await unreadCard.getByText("Unread · 1", { exact: true }).waitFor();
  await q.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await q.getByRole("button", { name: "Mark unread", exact: true }).waitFor();
  assert.equal(
    (await e.loadThread(browserThreadId)).personalState.isUnread,
    false,
  );
  console.log("INTRACOM_06A1_BROWSER_PERSONAL_STATE_CONTROLS_PASS");
  await p
    .locator(".ic-portal__nav-item")
    .filter({ hasText: "Discussion Feed" })
    .click();
  await p
    .getByRole("heading", { name: "Discussion Feed", exact: true })
    .waitFor();
  await p.waitForFunction(
    (userId) => window.__intracomRealtimeHandlers?.has(userId),
    sales.id,
  );
  await q.waitForFunction(
    (userId) => window.__intracomRealtimeHandlers?.has(userId),
    eng.id,
  );
  await q.getByLabel("Reply", { exact: true }).fill("Independent mobile reply");
  await q.getByRole("button", { name: "Post reply" }).click();
  await q
    .getByText("Independent mobile reply", { exact: true })
    .first()
    .waitFor();
  const repliedThread = await e.loadThread(browserThreadId);
  const activityPayload = {
    thread_id: browserThreadId,
    event_version: repliedThread.thread.version,
    change_type: "activity",
  };
  if (realtimeLive) {
    await deliverRealtimeHint(p, sales, {
      topic: "chatroom:user:" + sales.id,
      event: "intracom-change",
      private: true,
      payload: activityPayload,
    });
    await deliverRealtimeHint(q, eng, {
      topic: "chatroom:user:" + eng.id,
      event: "intracom-change",
      private: true,
      payload: activityPayload,
    });
  } else {
    const activityRows = realtimeMessages(
      browserThreadId,
      repliedThread.thread.version,
      "activity",
    );
    assert.ok(
      activityRows.some((row) => row.topic === "chatroom:user:" + sales.id),
      "The author and receiving employee must receive private invalidations.",
    );
    assert.ok(
      activityRows.some((row) => row.topic === "chatroom:user:" + eng.id),
      "The second signed session must receive its own private invalidation.",
    );
    assert.ok(
      activityRows.every(
        (row) =>
          row.private === true &&
          row.event === "intracom-change" &&
          Object.keys(row.payload).sort().join(",") ===
            "change_type,event_version,thread_id",
      ),
    );
    await deliverRealtimeHint(
      p,
      sales,
      activityRows.find((row) => row.topic === "chatroom:user:" + sales.id),
    );
    await deliverRealtimeHint(
      q,
      eng,
      activityRows.find((row) => row.topic === "chatroom:user:" + eng.id),
    );
  }
  const salesUnreadCard = p
    .locator(".ic-thread-card")
    .filter({ hasText: "Native browser issue" });
  await salesUnreadCard.getByText("Unread · 1", { exact: true }).waitFor();
  assert.equal(
    (await s.loadThread(browserThreadId)).personalState.isUnread,
    true,
    "A distinct signed recipient must see the new unread reply without reloading.",
  );
  assert.equal(
    (await e.loadThread(browserThreadId)).personalState.isUnread,
    false,
    "The author remains read through the event they created.",
  );
  console.log("INTRACOM_06A1_REALTIME_TWO_SESSION_CONTRACT_PASS");
  await p.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await p.getByRole("heading", { name: "Native browser issue" }).waitFor();
  await p.getByRole("button", { name: "Mark unread", exact: true }).waitFor();
  assert.equal(
    (await s.loadThread(browserThreadId)).personalState.isUnread,
    false,
    "Opening the new reply must advance the sales read cursor.",
  );
  await p
    .locator("[data-native-target]")
    .getByText("Independent mobile reply", { exact: true })
    .waitFor();
  assert.equal(
    await p.getByRole("button", { name: "Close thread", exact: true }).count(),
    0,
  );
  await p
    .getByLabel("Description", { exact: true })
    .fill("Edited native browser discussion");
  await p.getByRole("button", { name: "Save revision" }).click();
  await p.getByText("Description edited", { exact: true }).waitFor();
  await p
    .locator(".ic-formatted")
    .filter({ hasText: "Edited native browser discussion" })
    .first()
    .waitFor();
  await q.reload();
  await q.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await q.getByRole("heading", { name: "Native browser issue" }).waitFor();
  assert.ok(
    browserThreadId,
    "The browser-created thread ID must be captured from the committed RPC response",
  );
  const browserReplyId = (await e.loadThread(browserThreadId)).replies.find(
    (reply) => !reply.hidden,
  ).id;
  await q.getByLabel("Reply to moderate").selectOption(browserReplyId);
  await q
    .getByLabel("Moderation reason")
    .fill("Disposable browser moderation acceptance");
  await q.getByRole("button", { name: "Hide reply" }).click();
  await q.getByText("Reply hidden by moderator.", { exact: true }).waitFor();
  await q
    .getByLabel("Reply", { exact: true })
    .fill("Visible follow-up after moderation");
  await q.getByRole("button", { name: "Post reply" }).click();
  await q
    .getByLabel("Thread activity timeline")
    .getByText("Visible follow-up after moderation", { exact: true })
    .waitFor();
  await q.getByLabel("Destination workspace").selectOption("ENG");
  await q.getByLabel("Destination owner").selectOption(eng.id);
  await q.getByRole("button", { name: "Transfer thread" }).click();
  await q.getByText(/Engineering · Topic · Normal · Open/).waitFor();
  await q.getByLabel("Status", { exact: true }).selectOption("In Progress");
  await q.getByLabel("Priority", { exact: true }).selectOption("High");
  await q.getByLabel("Target date", { exact: true }).fill("2026-12-15");
  await q
    .getByLabel("Next action", { exact: true })
    .fill("Complete browser acceptance");
  await q.getByRole("button", { name: "Save progress" }).click();
  await q.getByText(/Engineering · Topic · High · In Progress/).waitFor();
  await q.getByRole("button", { name: "Pin thread", exact: true }).click();
  await q.getByRole("button", { name: "Unpin thread", exact: true }).waitFor();
  await p.reload();
  await p.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await p
    .getByLabel("Proposed outcome", { exact: true })
    .selectOption("Resolved");
  await p
    .getByLabel("Proposed resolution", { exact: true })
    .fill("Author requests moderator closure");
  await p.getByRole("button", { name: "Request closure" }).click();
  const closureSave = await Promise.race([
    p
      .getByRole("status")
      .getByText("Saved to CRM.", { exact: true })
      .waitFor()
      .then(() => "saved"),
    p
      .locator(".ic-form-error")
      .waitFor()
      .then(() => "error"),
  ]);
  if (closureSave === "error")
    throw new Error(
      "Request closure UI rejected: " +
        (await p.locator(".ic-form-error").first().textContent()),
    );
  const closureRequestDetail = await s.loadThread(browserThreadId);
  assert.ok(
    closureRequestDetail.events.some((event) => event.kind === "request-close"),
    "The author closure request must be committed",
  );
  await p
    .getByLabel("Thread activity timeline")
    .getByText("Closure requested", { exact: true })
    .waitFor();
  await q.reload();
  await q.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await q
    .getByLabel("Closing outcome", { exact: true })
    .selectOption("Resolved");
  await q
    .getByLabel("Resolution summary", { exact: true })
    .fill("Native browser resolution");
  await q.getByRole("button", { name: "Close thread", exact: true }).click();
  await q.getByText("This thread is closed and read-only.").waitFor();
  await p.reload();
  await p.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await p
    .getByLabel("Reason for requesting reopening", { exact: true })
    .fill("Author requests follow-up");
  await p.getByRole("button", { name: "Request reopening" }).click();
  await p
    .getByRole("status")
    .getByText("Saved to CRM.", { exact: true })
    .waitFor();
  const reopeningRequestDetail = await s.loadThread(browserThreadId);
  assert.ok(
    reopeningRequestDetail.events.some(
      (event) => event.kind === "request-reopen",
    ),
    "The author reopening request must be committed",
  );
  await p
    .getByLabel("Thread activity timeline")
    .getByText("Reopening requested", { exact: true })
    .waitFor();
  await q.reload();
  await q.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await q
    .getByLabel("Reopening reason", { exact: true })
    .fill("Native follow-up");
  await q.getByRole("button", { name: "Reopen thread" }).click();
  await q.getByRole("button", { name: "Post reply" }).waitFor();
  const persistedByAuthor = await s.loadThread(browserThreadId);
  const persistedByRecipient = await e.loadThread(browserThreadId);
  for (const snapshot of [persistedByAuthor, persistedByRecipient]) {
    assert.equal(snapshot.thread.status, "Open");
    assert.equal(snapshot.thread.department_id, "ENG");
    assert.equal(snapshot.thread.owner_id, eng.id);
    assert.equal(snapshot.thread.priority, "High");
    assert.equal(snapshot.thread.pinned, true);
    assert.equal(snapshot.thread.body, "Edited native browser discussion");
    assert.equal(snapshot.revisionCount, 1);
    assert.equal(snapshot.replies.filter((reply) => reply.hidden).length, 1);
    assert.ok(
      snapshot.replies.some(
        (reply) =>
          !reply.hidden && reply.body === "Visible follow-up after moderation",
      ),
    );
    assert.equal(snapshot.resolutions.length, 1);
    assert.ok(snapshot.events.some((event) => event.kind === "request-close"));
    assert.ok(snapshot.events.some((event) => event.kind === "request-reopen"));
    assert.ok(snapshot.events.some((event) => event.kind === "reopen"));
  }
  assert.deepEqual(
    {
      thread: persistedByAuthor.thread,
      replies: persistedByAuthor.replies,
      events: persistedByAuthor.events,
      resolutions: persistedByAuthor.resolutions,
      revisionCount: persistedByAuthor.revisionCount,
    },
    {
      thread: persistedByRecipient.thread,
      replies: persistedByRecipient.replies,
      events: persistedByRecipient.events,
      resolutions: persistedByRecipient.resolutions,
      revisionCount: persistedByRecipient.revisionCount,
    },
    "Author and receiving department must read the same committed snapshot.",
  );
  await p.reload();
  await p.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await p.getByRole("heading", { name: "Native browser issue" }).waitFor();
  await p
    .locator(".ic-thread-current-description")
    .getByText("Edited native browser discussion", { exact: true })
    .waitFor();
  await p
    .getByLabel("Thread activity timeline")
    .getByText("Reply hidden by moderator.", { exact: true })
    .waitFor();
  await p
    .getByLabel("Thread activity timeline")
    .getByText("Visible follow-up after moderation", { exact: true })
    .waitFor();
  await p
    .getByLabel("Thread activity timeline")
    .getByText("Closure requested", { exact: true })
    .waitFor();
  await p
    .getByLabel("Thread activity timeline")
    .getByText("Reopening requested", { exact: true })
    .waitFor();
  await p
    .getByLabel("Thread activity timeline")
    .getByText("Thread reopened", { exact: true })
    .waitFor();
  await p
    .getByText("Native browser resolution", { exact: true })
    .first()
    .waitFor();
  await q.reload();
  await q.getByRole("button", { name: /IC-.*Native browser issue/ }).click();
  await q.getByRole("heading", { name: "Native browser issue" }).waitFor();
  await q
    .locator(".ic-thread-current-description")
    .getByText("Edited native browser discussion", { exact: true })
    .waitFor();
  await q
    .getByLabel("Thread activity timeline")
    .getByText("Reply hidden by moderator.", { exact: true })
    .waitFor();
  await q
    .getByLabel("Thread activity timeline")
    .getByText("Visible follow-up after moderation", { exact: true })
    .waitFor();
  await q
    .getByLabel("Thread activity timeline")
    .getByText("Closure requested", { exact: true })
    .waitFor();
  await q
    .getByLabel("Thread activity timeline")
    .getByText("Reopening requested", { exact: true })
    .waitFor();
  await q
    .getByLabel("Thread activity timeline")
    .getByText("Thread reopened", { exact: true })
    .waitFor();
  await q
    .getByText("Native browser resolution", { exact: true })
    .first()
    .waitFor();

  const expectedOpenCount = 2;
  assert.equal(
    (await e.loadToolbox()).counts.Open,
    expectedOpenCount,
    "The Engineering group should see the two open Engineering threads before the isolated reload-recovery fixture runs.",
  );
  await q.getByRole("button", { name: "Daily Toolbox" }).click();
  await q
    .getByRole("button", { name: "Open · " + expectedOpenCount })
    .waitFor();
  await q.getByRole("button", { name: "Management Reports" }).click();
  await q.getByRole("heading", { name: "Weekly activity" }).waitFor();
  await q.getByText(/2 distinct contributors/).waitFor();

  // M7: create disposable department fixtures after the M6 toolbox/report checks.
  const salesWorkspaceThread = await s.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Topic",
      title: "Sales workspace thread",
      body: "Sales department fixture",
    },
  });
  const engineeringWorkspaceThread = await e.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "ENG",
      type: "Topic",
      title: "Engineering workspace thread",
      body: "Engineering department fixture",
      ownerId: eng.id,
    },
  });
  const financeWorkspaceThread = await financeRepository.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "FINANCE",
      type: "Topic",
      title: "Finance workspace thread",
      body: "Finance department fixture",
      ownerId: finance.id,
    },
  });
  await e.submit({
    requestId: randomUUID(),
    threadId: salesWorkspaceThread.threadId,
    expectedVersion: 1,
    action: "pin",
    record: {},
  });
  await e.submit({
    requestId: randomUUID(),
    threadId: financeWorkspaceThread.threadId,
    expectedVersion: 1,
    action: "close",
    record: {
      outcome: "Resolved",
      summary: "Closed Finance workspace fixture",
    },
  });
  const salesDepartmentRows = await s.listThreads({ departmentId: "SALES" });
  const engineeringDepartmentRows = await s.listThreads({
    departmentId: "ENG",
  });
  const financeDepartmentRows = await s.listThreads({
    departmentId: "FINANCE",
  });
  assert.equal(salesDepartmentRows.items.length, 1);
  assert.equal(salesDepartmentRows.items[0].id, salesWorkspaceThread.threadId);
  assert.equal(salesDepartmentRows.items[0].pinned, true);
  assert.equal(engineeringDepartmentRows.items.length, 3);
  assert.ok(
    engineeringDepartmentRows.items.some(
      (x) => x.id === engineeringWorkspaceThread.threadId,
    ),
  );
  assert.ok(
    engineeringDepartmentRows.items.every((x) => x.departmentId === "ENG"),
  );
  assert.equal(financeDepartmentRows.items.length, 1);
  assert.equal(
    financeDepartmentRows.items[0].id,
    financeWorkspaceThread.threadId,
  );
  assert.equal(financeDepartmentRows.items[0].status, "Closed");
  assert.equal((await s.listThreads({ departmentId: "HR" })).items.length, 0);
  assert.equal(
    (await s.listThreads({ departmentId: "OJT_PENDING" })).items.length,
    0,
  );
  console.log("INTRACOM_M7_DEPARTMENT_DIRECTORY_AND_FILTER_PASS");

  await p
    .getByRole("button", { name: "Department Workspaces", exact: true })
    .click();
  await p.getByRole("heading", { name: "Department Workspaces" }).waitFor();
  assert.equal(
    await p.locator(".ic-department-tile").count(),
    7,
    "The signed directory must render seven available department workspaces.",
  );
  assert.equal(
    await p
      .locator(".ic-department-tile")
      .filter({ hasText: "HR and Administration" })
      .count(),
    0,
  );
  assert.equal(
    await p
      .locator(".ic-department-tile")
      .filter({ hasText: "OJT placement pending" })
      .count(),
    0,
  );
  assert.equal(
    await p
      .locator(".ic-portal__sidebar-footer")
      .getByText("Native CRM data", { exact: true })
      .count(),
    1,
  );
  const salesTile = p
    .locator(".ic-department-tile")
    .filter({ hasText: "Sales and Marketing" });
  await salesTile.click();
  await p.getByRole("heading", { name: "Sales and Marketing" }).waitFor();
  const salesPinnedCard = p
    .locator(".ic-ui-card")
    .filter({ hasText: "Pinned threads" });
  await salesPinnedCard
    .getByText("Sales workspace thread", { exact: true })
    .waitFor();
  assert.equal(await salesPinnedCard.locator(".ic-thread").count(), 1);
  assert.equal(
    await salesPinnedCard
      .getByText("Sales workspace thread", { exact: true })
      .count(),
    1,
  );
  assert.equal(
    await p.getByText("Engineering workspace thread", { exact: true }).count(),
    0,
  );
  assert.equal(
    await p.getByText("Finance workspace thread", { exact: true }).count(),
    0,
  );
  assert.equal(
    await p
      .getByRole("button", {
        name: "New thread in this department",
        exact: true,
      })
      .count(),
    1,
  );
  await p
    .getByRole("button", { name: "New thread in this department", exact: true })
    .click();
  await p.getByLabel("Owning workspace", { exact: true }).waitFor();
  assert.equal(
    await p.getByLabel("Owning workspace", { exact: true }).inputValue(),
    "SALES",
    "Department-specific creation must retain the selected workspace.",
  );
  await p
    .getByLabel("Title", { exact: true })
    .fill("Sales workspace posted from department");
  await p
    .getByLabel("Description", { exact: true })
    .fill("Created from the selected department workspace");
  await p.getByRole("button", { name: "Publish thread", exact: true }).click();
  await p
    .getByRole("heading", { name: "Sales workspace posted from department" })
    .waitFor();
  const persistedSalesPost = await e.listThreads({
    departmentId: "SALES",
    query: "Sales workspace posted from department",
  });
  assert.equal(persistedSalesPost.items.length, 1);
  assert.equal(persistedSalesPost.items[0].departmentId, "SALES");
  await p
    .getByRole("button", { name: "Department Workspaces", exact: true })
    .click();
  await p.getByRole("heading", { name: "Department Workspaces" }).waitFor();
  await p
    .locator(".ic-department-tile")
    .filter({ hasText: "Sales and Marketing" })
    .click();
  await p.getByRole("heading", { name: "Sales and Marketing" }).waitFor();
  const salesActiveCard = p
    .locator(".ic-ui-card")
    .filter({ hasText: "Active threads" });
  await salesActiveCard
    .getByText("Sales workspace posted from department", { exact: true })
    .waitFor();
  assert.equal(
    await salesActiveCard
      .getByText("Sales workspace posted from department", { exact: true })
      .count(),
    1,
  );
  await p
    .locator(".ic-department-tile")
    .filter({ hasText: "Engineering" })
    .click();
  await p.getByRole("heading", { name: "Engineering" }).waitFor();
  const engineeringActiveCard = p
    .locator(".ic-ui-card")
    .filter({ hasText: "Active threads" });
  await engineeringActiveCard
    .getByText("Engineering workspace thread", { exact: true })
    .waitFor();
  assert.equal(
    await engineeringActiveCard
      .getByText("Engineering workspace thread", { exact: true })
      .count(),
    1,
  );
  assert.equal(
    await p.getByText("Sales workspace thread", { exact: true }).count(),
    0,
  );
  assert.equal(
    await p.getByText("Finance workspace thread", { exact: true }).count(),
    0,
  );
  assert.equal(
    await p
      .getByRole("button", {
        name: "New thread in this department",
        exact: true,
      })
      .count(),
    0,
    "A read-only department must not show its create action.",
  );
  await p.locator(".ic-department-tile").filter({ hasText: "Finance" }).click();
  await p.getByRole("heading", { name: "Finance" }).waitFor();
  const financeClosedCard = p
    .locator(".ic-ui-card")
    .filter({ hasText: "Closed threads" });
  await financeClosedCard
    .getByText("Finance workspace thread", { exact: true })
    .waitFor();
  assert.equal(
    await financeClosedCard
      .getByText("Finance workspace thread", { exact: true })
      .count(),
    1,
  );
  assert.equal(
    await p.getByText("Sales workspace thread", { exact: true }).count(),
    0,
  );
  assert.equal(
    await p.getByText("Engineering workspace thread", { exact: true }).count(),
    0,
  );
  assert.equal(
    await p
      .getByRole("button", {
        name: "New thread in this department",
        exact: true,
      })
      .count(),
    0,
  );
  console.log("INTRACOM_M7_DEPARTMENT_WORKSPACES_BROWSER_PASS");

  // M8: verify live workload counts, owner scopes and published activity reports.
  const formatManilaDate = (value) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(value);
    const fields = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );
    return fields.year + "-" + fields.month + "-" + fields.day;
  };
  const reportEnd = formatManilaDate(new Date());
  const reportStart = formatManilaDate(new Date(Date.now() - 30 * 86400000));
  const overdueDate = formatManilaDate(new Date(Date.now() - 86400000));
  const futureDate = formatManilaDate(new Date(Date.now() + 86400000));
  const toolboxFixture = await s.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Issue",
      title: "Sales overdue toolbox fixture",
      body: "High priority overdue workload fixture",
      priority: "High",
      targetDate: overdueDate,
    },
  });
  assert.equal(toolboxFixture.version, 1);
  const inProgressFixture = await s.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Issue",
      title: "Sales in-progress toolbox fixture",
      body: "Assigned in-progress workload fixture",
      ownerId: sales.id,
      targetDate: futureDate,
    },
  });
  assert.equal(
    (
      await s.submit({
        requestId: randomUUID(),
        threadId: inProgressFixture.threadId,
        expectedVersion: 1,
        action: "update",
        record: {
          status: "In Progress",
          priority: "Normal",
          ownerId: sales.id,
          targetDate: futureDate,
          nextAction: "Complete in-progress acceptance",
        },
      })
    ).version,
    2,
  );
  const waitingFixture = await s.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Request",
      title: "Sales waiting toolbox fixture",
      body: "Waiting for customer input fixture",
      ownerId: sales.id,
      targetDate: futureDate,
    },
  });
  assert.equal(
    (
      await s.submit({
        requestId: randomUUID(),
        threadId: waitingFixture.threadId,
        expectedVersion: 1,
        action: "update",
        record: {
          status: "Waiting for Input",
          priority: "Normal",
          ownerId: sales.id,
          targetDate: futureDate,
          waitingOn: "Customer",
          waitingFor: "Technical confirmation",
        },
      })
    ).version,
    2,
  );
  const closedFixture = await s.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Topic",
      title: "Sales closed toolbox fixture",
      body: "Closed workload fixture",
      ownerId: sales.id,
      targetDate: futureDate,
    },
  });
  assert.equal(
    (
      await e.submit({
        requestId: randomUUID(),
        threadId: closedFixture.threadId,
        expectedVersion: 1,
        action: "close",
        record: {
          outcome: "Withdrawn",
          summary: "Closed toolbox acceptance fixture",
        },
      })
    ).version,
    2,
  );

  const allToolbox = await e.loadToolbox();
  assert.equal(allToolbox.counts.Open, 6);
  assert.equal(allToolbox.counts["In Progress"], 1);
  assert.equal(allToolbox.counts["Waiting for Input"], 1);
  assert.equal(allToolbox.counts.Closed, 2);
  assert.equal(allToolbox.highPriority, 3);
  assert.equal(allToolbox.dueOrOverdue, 1);
  assert.equal(allToolbox.unassigned, 3);
  const salesToolbox = await s.loadToolbox({ departmentId: "SALES" });
  assert.equal(salesToolbox.counts.Open, 3);
  assert.equal(salesToolbox.counts["In Progress"], 1);
  assert.equal(salesToolbox.counts["Waiting for Input"], 1);
  assert.equal(salesToolbox.counts.Closed, 1);
  assert.equal(salesToolbox.highPriority, 1);
  assert.equal(salesToolbox.dueOrOverdue, 1);
  assert.equal(salesToolbox.unassigned, 3);
  const salesOwnedToolbox = await s.loadToolbox({
    departmentId: "SALES",
    ownerId: sales.id,
  });
  assert.equal(salesOwnedToolbox.counts.Open, 0);
  assert.equal(salesOwnedToolbox.counts["In Progress"], 1);
  assert.equal(salesOwnedToolbox.counts["Waiting for Input"], 1);
  assert.equal(salesOwnedToolbox.counts.Closed, 1);
  assert.equal(salesOwnedToolbox.highPriority, 0);
  assert.equal(salesOwnedToolbox.dueOrOverdue, 0);
  assert.equal(salesOwnedToolbox.unassigned, 0);
  const engineeringToolbox = await e.loadToolbox({
    departmentId: "ENG",
    ownerId: eng.id,
  });
  assert.equal(engineeringToolbox.counts.Open, 3);
  assert.equal(engineeringToolbox.highPriority, 2);
  assert.equal(engineeringToolbox.dueOrOverdue, 0);
  assert.equal(engineeringToolbox.unassigned, 0);
  const financeToolbox = await financeRepository.loadToolbox({
    departmentId: "FINANCE",
    ownerId: finance.id,
  });
  assert.equal(financeToolbox.counts.Closed, 1);
  assert.equal(financeToolbox.counts.Open, 0);
  assert.equal(financeToolbox.highPriority, 0);
  assert.equal(financeToolbox.dueOrOverdue, 0);
  assert.equal(financeToolbox.unassigned, 0);

  const allParticipation = await e.loadParticipation({
    start: reportStart,
    end: reportEnd,
  });
  assert.equal(allParticipation.contributors, 3);
  const salesWassReport = await e.loadParticipation({
    start: reportStart,
    end: reportEnd,
    departmentId: "SALES",
    company: "WASS",
  });
  assert.equal(salesWassReport.contributors, 1);
  assert.equal(salesWassReport.people[0].name, "Fixture Sales");
  assert.equal(salesWassReport.people[0].threads, 8);
  assert.equal(salesWassReport.people[0].replies, 0);
  const salesPstiReport = await e.loadParticipation({
    start: reportStart,
    end: reportEnd,
    departmentId: "SALES",
    company: "PSTI",
  });
  assert.equal(salesPstiReport.contributors, 1);
  assert.equal(salesPstiReport.people[0].name, "Fixture Engineering");
  assert.equal(
    salesPstiReport.people[0].replies,
    2,
    "Visible replies retain their publication department and hidden replies stay excluded.",
  );
  const engineeringReport = await e.loadParticipation({
    start: reportStart,
    end: reportEnd,
    departmentId: "ENG",
    company: "PSTI",
  });
  assert.equal(engineeringReport.contributors, 1);
  assert.equal(engineeringReport.people[0].threads, 1);
  const financeReport = await e.loadParticipation({
    start: reportStart,
    end: reportEnd,
    departmentId: "FINANCE",
    company: "WAO",
  });
  assert.equal(financeReport.contributors, 1);
  assert.equal(financeReport.people[0].name, "Fixture Finance");
  assert.equal(financeReport.people[0].threads, 1);
  const weeklyThreads = allParticipation.weekly.reduce(
    (total, row) => total + row.threads,
    0,
  );
  const weeklyReplies = allParticipation.weekly.reduce(
    (total, row) => total + row.replies,
    0,
  );
  const departmentThreads = allParticipation.departments.reduce(
    (total, row) => total + row.threads,
    0,
  );
  const departmentReplies = allParticipation.departments.reduce(
    (total, row) => total + row.replies,
    0,
  );
  assert.equal(
    weeklyThreads,
    allParticipation.people.reduce((total, row) => total + row.threads, 0),
  );
  assert.equal(
    weeklyReplies,
    allParticipation.people.reduce((total, row) => total + row.replies, 0),
  );
  assert.equal(departmentThreads, weeklyThreads);
  assert.equal(departmentReplies, weeklyReplies);
  const futureReport = await e.loadParticipation({
    start: futureDate,
    end: "2100-01-01",
  });
  assert.equal(
    futureReport.contributors,
    0,
    "Future date filters must exclude already-published activity.",
  );
  await assert.rejects(
    e.loadParticipation({ start: reportEnd, end: reportStart }),
    /valid reporting date range/i,
  );
  await assert.rejects(
    e.loadParticipation({ start: reportStart, end: reportEnd, office: "Cebu" }),
    (error) => error.code === "22023",
  );
  console.log("INTRACOM_M8_LIVE_TOOLBOX_AND_REPORT_FILTERS_PASS");

  await q.getByRole("button", { name: "Daily Toolbox", exact: true }).click();
  await q.getByRole("heading", { name: "Daily Toolbox" }).waitFor();
  await q.getByText(/Scheduled snapshots are not available/).waitFor();
  await q.getByLabel("Workspace", { exact: true }).selectOption("SALES");
  await q.getByLabel("Owner", { exact: true }).selectOption("");
  await q.getByRole("button", { name: "Apply scope", exact: true }).click();
  await q.getByRole("button", { name: "Open · 3", exact: true }).waitFor();
  await q.getByRole("button", { name: "Closed · 1", exact: true }).waitFor();
  const highPriorityCard = q
    .locator(".ic-ui-card")
    .filter({ hasText: "High priority" });
  const dueCard = q.locator(".ic-ui-card").filter({ hasText: "Due / overdue" });
  const unassignedCard = q
    .locator(".ic-ui-card")
    .filter({ hasText: "Unassigned" });
  assert.equal(
    await highPriorityCard.locator(".ic-metric-card__value").textContent(),
    "1",
  );
  assert.equal(
    await dueCard.locator(".ic-metric-card__value").textContent(),
    "1",
  );
  assert.equal(
    await unassignedCard.locator(".ic-metric-card__value").textContent(),
    "3",
  );
  await q.getByRole("button", { name: "Open · 3", exact: true }).click();
  await q.getByText("Sales workspace thread", { exact: true }).waitFor();
  await q
    .getByText("Sales workspace posted from department", { exact: true })
    .waitFor();
  await q.getByText("Sales overdue toolbox fixture", { exact: true }).waitFor();
  await q.getByRole("button", { name: "In Progress · 1", exact: true }).click();
  await q
    .getByText("Sales in-progress toolbox fixture", { exact: true })
    .waitFor();
  await q
    .getByRole("button", { name: "Waiting for Input · 1", exact: true })
    .click();
  await q.getByText("Sales waiting toolbox fixture", { exact: true }).waitFor();
  await q.getByRole("button", { name: "Closed · 1", exact: true }).click();
  await q.getByText("Sales closed toolbox fixture", { exact: true }).waitFor();
  await q.getByLabel("Owner", { exact: true }).selectOption(sales.id);
  await q.getByRole("button", { name: "Apply scope", exact: true }).click();
  await q.getByRole("button", { name: "Open · 0", exact: true }).waitFor();
  await q
    .getByRole("button", { name: "In Progress · 1", exact: true })
    .waitFor();
  await q
    .getByRole("button", { name: "Waiting for Input · 1", exact: true })
    .waitFor();
  await q.getByRole("button", { name: "Closed · 1", exact: true }).waitFor();
  assert.equal(
    await highPriorityCard.locator(".ic-metric-card__value").textContent(),
    "0",
  );
  assert.equal(
    await dueCard.locator(".ic-metric-card__value").textContent(),
    "0",
  );
  assert.equal(
    await unassignedCard.locator(".ic-metric-card__value").textContent(),
    "0",
  );
  await q
    .getByRole("button", { name: "Waiting for Input · 1", exact: true })
    .click();
  await q.getByText("Sales waiting toolbox fixture", { exact: true }).waitFor();
  await q.getByLabel("Workspace", { exact: true }).selectOption("SALES");
  await q.getByLabel("Owner", { exact: true }).selectOption("");
  await q.getByRole("button", { name: "Apply scope", exact: true }).click();
  await q.getByRole("button", { name: "Closed · 1", exact: true }).waitFor();
  const refreshProbe = await s.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Topic",
      title: "Sales toolbox refresh probe",
      body: "Committed after the initial toolbox load",
    },
  });
  assert.equal(refreshProbe.version, 1);
  await q.getByRole("button", { name: "Refresh", exact: true }).click();
  await q.getByRole("button", { name: "Open · 4", exact: true }).waitFor();
  await q.getByRole("button", { name: "Open · 4", exact: true }).click();
  await q.getByText("Sales toolbox refresh probe", { exact: true }).waitFor();

  await q.getByLabel("Workspace", { exact: true }).selectOption("FINANCE");
  await q.getByLabel("Owner", { exact: true }).selectOption(finance.id);
  await q.getByRole("button", { name: "Apply scope", exact: true }).click();
  await q.getByRole("button", { name: "Closed · 1", exact: true }).waitFor();
  await q.getByRole("button", { name: "Closed · 1", exact: true }).click();
  await q.getByText("Finance workspace thread", { exact: true }).waitFor();

  await q.getByLabel("Workspace", { exact: true }).selectOption("ENG");
  await q.getByLabel("Owner", { exact: true }).selectOption(eng.id);
  await q.getByRole("button", { name: "Apply scope", exact: true }).click();
  await q.getByRole("button", { name: "Open · 3", exact: true }).waitFor();
  await q.getByRole("button", { name: "Open · 3", exact: true }).click();
  await q.getByText("Engineering workspace thread", { exact: true }).waitFor();
  console.log("INTRACOM_M8_TOOLBOX_BROWSER_PASS");

  await q
    .getByRole("button", { name: "Management Reports", exact: true })
    .click();
  await q.getByRole("heading", { name: "Weekly activity" }).waitFor();
  await q
    .getByText(
      /office attribution and Monthly Top 3 finalization are not available/,
    )
    .waitFor();
  assert.equal(
    await q.getByLabel("Office").count(),
    0,
    "The UI must not imply an unavailable office-attribution source.",
  );
  await q.getByLabel("Start", { exact: true }).fill(reportStart);
  await q.getByLabel("End", { exact: true }).fill(reportEnd);
  await q.getByLabel("Workspace", { exact: true }).selectOption("SALES");
  await q.getByLabel("Company", { exact: true }).selectOption("WASS");
  await q.getByRole("button", { name: "Apply filters", exact: true }).click();
  await q.getByText(/1 distinct contributors/).waitFor();
  const salesActiveReport = q
    .locator(".ic-ui-card")
    .filter({ hasText: "Most Active Users" });
  await salesActiveReport.getByText("Fixture Sales", { exact: true }).waitFor();
  const salesActiveRow = salesActiveReport
    .locator("tbody tr")
    .filter({ hasText: "Fixture Sales" });
  assert.deepEqual(await salesActiveRow.locator("td").allTextContents(), [
    "Fixture Sales",
    "9",
    "0",
    "9",
  ]);
  const salesWeekly = q
    .locator(".ic-ui-card")
    .filter({ hasText: "Weekly activity" });
  const salesWeeklyCells = await salesWeekly
    .locator("tbody tr")
    .first()
    .locator("td")
    .allTextContents();
  assert.equal(salesWeeklyCells[1], "9");
  assert.equal(salesWeeklyCells[2], "0");
  const salesDepartmentReport = q
    .locator(".ic-ui-card")
    .filter({ hasText: "Participation by Department" });
  await salesDepartmentReport
    .getByText("Sales and Marketing", { exact: true })
    .waitFor();
  const salesDepartmentRow = salesDepartmentReport
    .locator("tbody tr")
    .filter({ hasText: "Sales and Marketing" });
  assert.deepEqual(await salesDepartmentRow.locator("td").allTextContents(), [
    "Sales and Marketing",
    "9",
    "0",
    "1",
  ]);
  assert.equal(
    await salesDepartmentReport.getByText("Finance", { exact: true }).count(),
    0,
  );

  await q.getByLabel("Company", { exact: true }).selectOption("PSTI");
  await q.getByRole("button", { name: "Apply filters", exact: true }).click();
  await q.getByText(/1 distinct contributors/).waitFor();
  const salesReplyReport = q
    .locator(".ic-ui-card")
    .filter({ hasText: "Most Replies" });
  await salesReplyReport
    .getByText("Fixture Engineering", { exact: true })
    .waitFor();
  const engineeringReplyRow = salesReplyReport
    .locator("tbody tr")
    .filter({ hasText: "Fixture Engineering" });
  assert.deepEqual(await engineeringReplyRow.locator("td").allTextContents(), [
    "Fixture Engineering",
    "0",
    "2",
    "2",
  ]);
  const crossDepartmentRow = q
    .locator(".ic-ui-card")
    .filter({ hasText: "Participation by Department" })
    .locator("tbody tr")
    .filter({ hasText: "Sales and Marketing" });
  assert.deepEqual(await crossDepartmentRow.locator("td").allTextContents(), [
    "Sales and Marketing",
    "0",
    "2",
    "1",
  ]);

  await q.getByLabel("Workspace", { exact: true }).selectOption("FINANCE");
  await q.getByLabel("Company", { exact: true }).selectOption("WAO");
  await q.getByRole("button", { name: "Apply filters", exact: true }).click();
  await q.getByText(/1 distinct contributors/).waitFor();
  const financeActiveReport = q
    .locator(".ic-ui-card")
    .filter({ hasText: "Most Active Users" });
  await financeActiveReport
    .getByText("Fixture Finance", { exact: true })
    .waitFor();
  const financeActiveRow = financeActiveReport
    .locator("tbody tr")
    .filter({ hasText: "Fixture Finance" });
  assert.deepEqual(await financeActiveRow.locator("td").allTextContents(), [
    "Fixture Finance",
    "1",
    "0",
    "1",
  ]);
  await q.getByLabel("Start", { exact: true }).fill(futureDate);
  await q.getByLabel("End", { exact: true }).fill("2100-01-01");
  await q.getByRole("button", { name: "Apply filters", exact: true }).click();
  await q.getByText(/0 distinct contributors/).waitFor();
  console.log("INTRACOM_M8_REPORTS_BROWSER_PASS");

  await readOnlyPage.goto(origin + "/?actor=readonly");
  await readOnlyPage
    .locator(".ic-portal__sidebar-footer")
    .getByText("Fixture Read Only", { exact: true })
    .waitFor();
  await readOnlyPage
    .getByRole("heading", { name: "Discussion Feed", exact: true })
    .waitFor();
  assert.equal(
    await readOnlyPage
      .getByRole("button", { name: "New Thread", exact: true })
      .count(),
    0,
    "A member without a posting workspace must not see the New Thread navigation item.",
  );
  assert.equal(
    await readOnlyPage
      .getByRole("button", { name: "New thread", exact: true })
      .count(),
    0,
    "A member without a posting workspace must not see feed-header or topbar create actions.",
  );
  await readOnlyPage
    .getByRole("button", { name: /IC-.*Native browser issue/ })
    .click();
  await readOnlyPage
    .getByRole("heading", { name: "Native browser issue", exact: true })
    .waitFor();
  await readOnlyPage
    .getByLabel("Reply", { exact: true })
    .fill("Read-only member can reply to a group-visible discussion");
  await readOnlyPage
    .getByRole("button", { name: "Post reply", exact: true })
    .click();
  await readOnlyPage
    .getByText("Read-only member can reply to a group-visible discussion", {
      exact: true,
    })
    .first()
    .waitFor();
  console.log("INTRACOM_01A1_NO_POSTING_UI_AND_GROUP_REPLY_PASS");
  await readOnlyPage.close();

  const unreadBefore = (await e.loadNotifications({ kind: "all", limit: 1 })).unreadCount;
  const exactThread = await s.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Topic",
      title: "06A.2 exact reply notification",
      body: "Disposable exact-reply notification fixture",
    },
  });
  const exactReply = await s.submit({
    requestId: randomUUID(),
    threadId: exactThread.threadId,
    expectedVersion: 1,
    action: "reply",
    record: { body: "06A.2 exact reply notification target", mentions: [eng.id] },
  });
  const exactMention = (await e.loadNotifications({ kind: "mention" })).notifications.find(
    (item) => item.threadId === exactThread.threadId && item.replyId === exactReply.replyId,
  );
  assert.ok(exactMention, "The mentioned signed recipient must receive the exact reply notification.");
  const exactThreadState = await e.loadThread(exactThread.threadId);
  const exactMentionPayload = {
    thread_id: exactThread.threadId,
    event_version: exactThreadState.thread.version,
    change_type: "activity",
  };
  if (realtimeLive) {
    await deliverRealtimeHint(q, eng, {
      topic: "chatroom:user:" + eng.id,
      event: "intracom-change",
      private: true,
      payload: exactMentionPayload,
    });
  } else {
    const exactActivityRows = realtimeMessages(
      exactThread.threadId,
      exactThreadState.thread.version,
      "activity",
    );
    const exactMentionRealtime = exactActivityRows.find(
      (row) => row.topic === "chatroom:user:" + eng.id,
    );
    assert.ok(
      exactMentionRealtime?.private === true &&
        exactMentionRealtime.event === "intracom-change" &&
        exactMentionRealtime.payload.change_type === "activity",
      "The mentioned signed recipient must receive its private activity invalidation.",
    );
    await deliverRealtimeHint(q, eng, exactMentionRealtime);
  }
  const serverUnreadAfter = (
    await e.loadNotifications({ kind: "all", limit: 1 })
  ).unreadCount;
  assert.equal(
    serverUnreadAfter,
    unreadBefore + 1,
    "The exact mention must add one persisted unread inbox notification.",
  );
  try {
    await q.waitForFunction((expected) => {
      const badge = document.querySelector(".ic-portal__nav-count");
      return Number(badge?.textContent || 0) === expected;
    }, unreadBefore + 1);
  } catch (error) {
    const pageState = await q.evaluate(({ userId, threadId }) => ({
      badge: document.querySelector(".ic-portal__nav-count")?.textContent || null,
      notice: document.querySelector(".ic-portal__notice")?.textContent || null,
      handlerPresent: window.__intracomRealtimeHandlers?.has(userId) === true,
      eventsForThread: (window.__intracomRealtimeEvents || []).filter(
        (event) => event.thread_id === threadId,
      ),
      reconnects: window.__intracomRealtimeReconnects || 0,
    }), { userId: eng.id, threadId: exactThread.threadId });
    console.log(
      "INTRACOM_06A2_LIVE_NOTIFICATION_BADGE_DIAGNOSTIC",
      JSON.stringify({
        unreadBefore,
        serverUnreadAfter,
        exactMentionUnread: exactMention.isUnread,
        pageState,
        notificationListRequests: notificationListRequests.filter(
          (entry) => entry.actor === "eng",
        ),
      }),
    );
    throw error;
  }
  await q.locator(".ic-portal__nav-item").filter({ hasText: "Notification Inbox" }).click();
  await q.getByRole("heading", { name: "Notification Inbox" }).waitFor();
  await q.getByRole("button", { name: "Unread", exact: true }).click();
  const exactNotificationCard = q.locator('[data-notification-id="' + exactMention.id + '"]');
  assert.equal(
    (await e.loadThread(exactThread.threadId)).personalState.isUnread,
    true,
    "The recipient's thread read watermark should still be unread before opening the notification.",
  );
  await exactNotificationCard.getByRole("button", { name: "Open discussion" }).click();
  await q.getByRole("heading", { name: "06A.2 exact reply notification" }).waitFor();
  const exactReplyTarget = q.locator('[data-native-target="' + exactReply.replyId + '"]');
  await exactReplyTarget.waitFor();
  assert.equal(
    await exactReplyTarget.evaluate((element) => document.activeElement === element),
    true,
    "Opening a reply mention must focus the exact reply in the discussion timeline.",
  );
  assert.equal(
    (await e.loadNotifications({ kind: "mention" })).notifications.find((item) => item.id === exactMention.id).isUnread,
    false,
    "Opening the notification must persist its read state.",
  );
  assert.equal(
    (await e.loadThread(exactThread.threadId)).personalState.isUnread,
    false,
    "Opening the notification must also preserve the existing discussion read-watermark behavior.",
  );
  await q.waitForFunction((expected) => {
    const badge = document.querySelector(".ic-portal__nav-count");
    return Number(badge?.textContent || 0) === expected;
  }, unreadBefore);
  await q.locator(".ic-portal__nav-item").filter({ hasText: "Notification Inbox" }).click();
  await q.getByRole("button", { name: "All", exact: true }).click();
  await q.locator('[data-notification-id="' + exactMention.id + '"]')
    .getByRole("button", { name: "Mark unread" }).click();
  await q.waitForFunction((expected) => {
    const badge = document.querySelector(".ic-portal__nav-count");
    return Number(badge?.textContent || 0) === expected;
  }, unreadBefore + 1);
  assert.equal(
    (await e.loadNotifications({ kind: "mention" })).notifications.find((item) => item.id === exactMention.id).isUnread,
    true,
    "Mark unread must persist across the second signed session.",
  );
  await q.getByRole("button", { name: "Unread", exact: true }).click();
  await q.locator('[data-notification-id="' + exactMention.id + '"]').waitFor();
  await q.getByRole("button", { name: "All", exact: true }).click();
  await q.locator('[data-notification-id="' + exactMention.id + '"]').waitFor();

  const reconnectThread = await e.loadThread(exactThread.threadId);
  await e.submit({
    requestId: randomUUID(),
    threadId: exactThread.threadId,
    expectedVersion: reconnectThread.thread.version,
    action: "mark-read",
    record: { notificationId: exactMention.id },
  });
  if (realtimeLive) {
    await q.evaluate(async () => {
      const sync = window.__intracomLiveSync;
      sync.closeSocket();
      await sync.connect();
    });
    await q.waitForFunction(
      () =>
        window.__intracomLiveSync?.chatroomJoin?.joined === true &&
        window.__intracomRealtimeReconnects >= 1,
      null,
      { timeout: 20000 },
    );
    console.log("INTRACOM_M7_LIVE_WEBSOCKET_RECONNECT_PASS");
  } else {
    await q.evaluate((userId) => {
      const subscription = window.__intracomRealtimeHandlers?.get(userId);
      if (typeof subscription?.onReconnect !== "function") {
        throw new Error("The native INTRACOM subscription did not register reconnect recovery.");
      }
      subscription.onReconnect();
    }, eng.id);
  }
  await q.waitForFunction((expected) => {
    const badge = document.querySelector(".ic-portal__nav-count");
    return Number(badge?.textContent || 0) === expected;
  }, unreadBefore);
  assert.equal(
    await q.locator('[data-notification-id="' + exactMention.id + '"]').getAttribute("data-unread"),
    "false",
    "A successful private-topic rejoin must reconcile the inbox item read state.",
  );
  assert.equal(
    (await e.loadNotifications({ kind: "mention" })).notifications.find(
      (item) => item.id === exactMention.id,
    ).isUnread,
    false,
    "The signed notification state must remain read after reconnect reconciliation.",
  );
  console.log("INTRACOM_M7_REALTIME_RECONNECT_RECONCILIATION_PASS");
  console.log("INTRACOM_M9_RELOAD_AND_TWO_SESSION_PERSISTENCE_PASS");
  console.log("INTRACOM_M6_BROWSER_LIFECYCLE_PASS");

  const viewportMatrix = [
    { name: "desktop", page: p, width: 1440, height: 900 },
    { name: "tablet-portrait", page: tabletPortrait, width: 834, height: 1112 },
    {
      name: "tablet-landscape",
      page: tabletLandscape,
      width: 1024,
      height: 768,
    },
    { name: "mobile", page: q, width: 390, height: 844 },
  ];
  const responsiveSurfaces = [
    { name: "discussion-feed", heading: "Discussion Feed" },
    { name: "new-thread", heading: "New Thread", nav: "New Thread" },
    {
      name: "thread-detail",
      heading: "Native browser issue",
      openThread: true,
    },
    {
      name: "department-workspaces",
      heading: "Department Workspaces",
      nav: "Department Workspaces",
    },
    { name: "daily-toolbox", heading: "Daily Toolbox", nav: "Daily Toolbox" },
    {
      name: "management-reports",
      heading: "Management Reports",
      nav: "Management Reports",
    },
    {
      name: "notification-inbox",
      heading: "Notification Inbox",
      nav: "Notification Inbox",
    },
  ];
  for (const item of viewportMatrix) {
    const page = item.page;
    await page.setViewportSize({ width: item.width, height: item.height });
    await page.goto(origin + "/?actor=eng");
    await page.getByRole("heading", { name: "Discussion Feed" }).waitFor();
    assert.equal(
      await page.getByText(/Demo participant|synthetic data only/).count(),
      0,
      item.name + " synthetic fallback",
    );
    const portal = page.locator('.intracom[data-ic-renderer="react-native"]');
    await portal.waitFor();
    assert.equal(
      await portal.locator(".ic-portal__nav-item").count(),
      6,
      item.name + " native navigation",
    );
    for (const surface of responsiveSurfaces) {
      if (surface.openThread) {
        await portal
          .locator(".ic-portal__nav-item")
          .filter({ hasText: "Discussion Feed" })
          .click();
        await page
          .getByRole("heading", { name: "Discussion Feed", exact: true })
          .waitFor();
        await page
          .getByRole("button", { name: /IC-.*Native browser issue/ })
          .click();
      } else if (surface.nav) {
        await portal
          .locator(".ic-portal__nav-item")
          .filter({ hasText: surface.nav })
          .click();
      }
      await page
        .getByRole("heading", { name: surface.heading, exact: true })
        .waitFor();
      if (surface.name === "department-workspaces") {
        assert.equal(
          await page.locator(".ic-department-tile").count(),
          7,
          item.name + " department workspace cards",
        );
      }
      if (surface.name === "daily-toolbox") {
        await page.getByRole("button", { name: /Open/ }).first().waitFor();
      }
      if (surface.name === "management-reports") {
        await page
          .getByRole("heading", { name: "Weekly activity", exact: true })
          .waitFor();
      }
      if (surface.name === "notification-inbox") {
        await page.locator(".ic-notification").first().waitFor();
      }
      const themeColors = [];
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          (value) => (document.documentElement.dataset.apsMondayTheme = value),
          theme,
        );
        const metrics = await page.evaluate(() => ({
          viewport: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          portalRight:
            document.querySelector(".intracom")?.getBoundingClientRect()
              .right ?? 0,
          headingColor: getComputedStyle(
            document.querySelector(".ic-portal__content h1"),
          ).color,
        }));
        assert.ok(
          metrics.documentWidth <= metrics.viewport + 1,
          item.name +
            " " +
            surface.name +
            " " +
            theme +
            " document horizontal overflow: " +
            JSON.stringify(metrics),
        );
        assert.ok(
          metrics.bodyWidth <= metrics.viewport + 1,
          item.name +
            " " +
            surface.name +
            " " +
            theme +
            " body horizontal overflow: " +
            JSON.stringify(metrics),
        );
        assert.ok(
          metrics.portalRight <= metrics.viewport + 1,
          item.name +
            " " +
            surface.name +
            " " +
            theme +
            " portal horizontal overflow: " +
            JSON.stringify(metrics),
        );
        themeColors.push(metrics.headingColor);
      }
      assert.notEqual(
        themeColors[0],
        themeColors[1],
        item.name + " " + surface.name + " light/dark theme parity",
      );
      if (surface.openThread || surface.name === "management-reports") {
        await portal
          .locator(".ic-portal__nav-item")
          .filter({ hasText: "Discussion Feed" })
          .click();
        await page
          .getByRole("heading", { name: "Discussion Feed", exact: true })
          .waitFor();
      }
    }
    assert.equal(
      await portal.locator(".ic-portal__nav-item").count(),
      6,
      item.name + " navigation remains mounted",
    );
  }
  console.log(
    "INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS · 4 viewports · 7 surfaces · 2 themes",
  );
  // Run durable recovery checks last so their Sales fixtures cannot skew the established M7/M8 counts.
  await p.goto(origin + "/?actor=sales");
  await p
    .locator(".ic-portal__sidebar-footer")
    .getByText("Fixture Sales", { exact: true })
    .waitFor();
  const newThreadNavigation = p
    .locator(".ic-portal__nav-item")
    .filter({ hasText: "New Thread" });
  assert.equal(
    await newThreadNavigation.count(),
    1,
    "The navigation must expose one New Thread destination",
  );

  // Same-session Refresh must clear the recovered in-memory command as well as its storage key.
  await newThreadNavigation.click();
  await p
    .getByLabel("Title", { exact: true })
    .fill("Native browser refresh recovery");
  await p
    .getByLabel("Description", { exact: true })
    .fill("**Refresh** recovered committed command");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByRole("alert")
    .getByText("Fixture response interrupted after commit")
    .waitFor();
  await p.getByRole("button", { name: "Refresh", exact: true }).click();
  await p
    .getByRole("heading", { name: "Native browser refresh recovery" })
    .waitFor();
  assert.ok(
    recoveredRefreshRequest,
    "Refresh must confirm the original committed request by signed receipt",
  );
  assert.equal(
    (await s.listThreads({ query: "Native browser refresh recovery" })).items
      .length,
    1,
  );
  assert.equal(
    await p.evaluate(
      ({ workspaceId, userId, requestId }) =>
        localStorage.getItem(
          "intracom.pending-command:" +
            workspaceId +
            ":" +
            userId +
            ":" +
            requestId,
        ),
      { workspaceId: w, userId: sales.id, requestId: refreshRequestId },
    ),
    null,
    "A confirmed receipt must clear its opaque browser recovery reference.",
  );
  const refreshRecoveredDetail = await s.loadThread(refreshThreadId);
  assert.equal(
    refreshRecoveredDetail.thread.title,
    "Native browser refresh recovery",
  );
  await p
    .locator(".ic-portal__nav-item")
    .filter({ hasText: "New Thread" })
    .click();
  await p.getByLabel("Title", { exact: true }).waitFor();
  console.log("INTRACOM_NATIVE_SAME_SESSION_REFRESH_RECOVERY_PASS");

  // Full reload must recover the same committed command without creating a duplicate.
  await p
    .getByLabel("Title", { exact: true })
    .fill("Native browser reload recovery");
  await p
    .getByLabel("Description", { exact: true })
    .fill("**Reload** persistent browser recovery");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByRole("alert")
    .getByText("Fixture response interrupted after commit")
    .waitFor();
  await p.reload();
  await p
    .getByRole("heading", { name: "Native browser reload recovery" })
    .waitFor();
  assert.ok(
    recoveredRequest,
    "A committed command must recover by signed receipt after full page reload",
  );
  assert.equal(
    (await s.listThreads({ query: "Native browser reload recovery" })).items
      .length,
    1,
  );
  const recoveredDetail = await s.loadThread(reloadThreadId);
  assert.equal(recoveredDetail.thread.title, "Native browser reload recovery");
  assert.equal(
    recoveredDetail.thread.body,
    "**Reload** persistent browser recovery",
  );
  console.log("INTRACOM_NATIVE_DURABLE_RECEIPT_RECOVERY_PASS");
  assert.equal(await p.locator(".ic-formatted strong").textContent(), "Reload");
  receiptEndpointUnavailable = true;
  const pendingReceiptId = randomUUID();
  await p.evaluate(
    ({ workspaceId, userId, requestId }) =>
      localStorage.setItem(
        "intracom.pending-command:" +
          workspaceId +
          ":" +
          userId +
          ":" +
          requestId,
        "1",
      ),
    { workspaceId: w, userId: sales.id, requestId: pendingReceiptId },
  );
  await p.reload();
  await p
    .getByRole("heading", { name: "Discussion Feed", exact: true })
    .waitFor();
  assert.equal(
    await p.getByRole("button", { name: "New Thread", exact: true }).count(),
    1,
    "A not-yet-deployed receipt RPC must not block ordinary portal navigation.",
  );
  assert.equal(
    await p.evaluate(
      ({ workspaceId, userId, requestId }) =>
        localStorage.getItem(
          "intracom.pending-command:" +
            workspaceId +
            ":" +
            userId +
            ":" +
            requestId,
        ),
      { workspaceId: w, userId: sales.id, requestId: pendingReceiptId },
    ),
    "1",
    "The unresolved request reference must be retained for later recovery.",
  );
  await p.getByRole("button", { name: "New Thread", exact: true }).click();
  await p
    .getByLabel("Title", { exact: true })
    .fill("Blocked while receipt pending");
  await p
    .getByLabel("Description", { exact: true })
    .fill("This command must not be sent.");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .locator(".ic-form-error")
    .filter({ hasText: "A previous submission is awaiting confirmation" })
    .waitFor();
  assert.equal(
    (await s.listThreads({ query: "Blocked while receipt pending" })).items
      .length,
    0,
    "A new command must not be created while an earlier receipt is unresolved.",
  );
  console.log("INTRACOM_RECEIPT_UNAVAILABLE_MUTATION_GUARD_PASS");
  console.log("INTRACOM_RECEIPT_ENDPOINT_NOT_YET_DEPLOYED_FALLBACK_PASS");

  receiptEndpointUnavailable = false;
  receiptLookupFailureCode = "28000";
  await p.reload();
  await p
    .getByRole("heading", { name: "Discussion Feed", exact: true })
    .waitFor();
  assert.equal(
    await p.evaluate(
      ({ workspaceId, userId, requestId }) =>
        localStorage.getItem(
          "intracom.pending-command:" +
            workspaceId +
            ":" +
            userId +
            ":" +
            requestId,
        ),
      { workspaceId: w, userId: sales.id, requestId: pendingReceiptId },
    ),
    "1",
    "A session error must not clear an unresolved command receipt.",
  );
  await p.getByRole("button", { name: "New Thread", exact: true }).click();
  await p
    .getByLabel("Title", { exact: true })
    .fill("Blocked while receipt session invalid");
  await p
    .getByLabel("Description", { exact: true })
    .fill("This command must not be sent.");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .locator(".ic-form-error")
    .filter({ hasText: "A previous submission is awaiting confirmation" })
    .waitFor();
  assert.equal(
    (await s.listThreads({ query: "Blocked while receipt session invalid" }))
      .items.length,
    0,
    "A session error must preserve the mutation guard.",
  );
  receiptLookupFailureCode = null;
  await p.getByRole("button", { name: "Refresh", exact: true }).click();
  await p.waitForFunction(
    ({ workspaceId, userId, requestId }) =>
      localStorage.getItem(
        "intracom.pending-command:" +
          workspaceId +
          ":" +
          userId +
          ":" +
          requestId,
      ) === null,
    { workspaceId: w, userId: sales.id, requestId: pendingReceiptId },
  );
  await p
    .getByLabel("Title", { exact: true })
    .fill("Receipt recovery resumes commands");
  await p
    .getByLabel("Description", { exact: true })
    .fill("Normal submission resumes after definitive missing receipt.");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByRole("heading", {
      name: "Receipt recovery resumes commands",
      exact: true,
    })
    .waitFor();
  assert.equal(
    (await s.listThreads({ query: "Receipt recovery resumes commands" })).items
      .length,
    1,
  );
  console.log("INTRACOM_RECEIPT_SESSION_ERROR_PRESERVES_PENDING_PASS");
  console.log("INTRACOM_RECEIPT_MISSING_CONFIRMATION_RESUMES_MUTATIONS_PASS");
  // A definitive missing receipt in the mounted session must release both pending states.
  await p.getByRole("button", { name: "New Thread", exact: true }).click();
  await p
    .getByLabel("Title", { exact: true })
    .fill("Native browser uncommitted draft");
  await p
    .getByLabel("Description", { exact: true })
    .fill("Interrupted before any database write.");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByRole("alert")
    .getByText("Fixture response interrupted before commit")
    .waitFor();
  assert.ok(preCommitRequestId);
  assert.equal(
    (await s.listThreads({ query: "Native browser uncommitted draft" })).items
      .length,
    0,
  );
  await p.getByRole("button", { name: "Refresh", exact: true }).click();
  await p.waitForFunction(
    ({ workspaceId, userId, requestId }) =>
      localStorage.getItem(
        "intracom.pending-command:" +
          workspaceId +
          ":" +
          userId +
          ":" +
          requestId,
      ) === null,
    { workspaceId: w, userId: sales.id, requestId: preCommitRequestId },
  );
  await p
    .getByLabel("Title", { exact: true })
    .fill("Native browser corrected draft");
  await p
    .getByLabel("Description", { exact: true })
    .fill("Corrected after confirmed non-commit.");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByRole("heading", {
      name: "Native browser corrected draft",
      exact: true,
    })
    .waitFor();
  assert.equal(
    (await s.listThreads({ query: "Native browser corrected draft" })).items
      .length,
    1,
  );
  assert.equal(
    (await s.listThreads({ query: "Native browser uncommitted draft" })).items
      .length,
    0,
  );
  console.log("INTRACOM_RECEIPT_MISSING_SAME_SESSION_RELEASE_PASS");
  // A session-denied exact retry cannot prove that the original submit rolled back.
  await p.getByRole("button", { name: "New Thread", exact: true }).click();
  await p
    .getByLabel("Title", { exact: true })
    .fill("Native browser denied retry");
  await p
    .getByLabel("Description", { exact: true })
    .fill("The original submission committed before its response was lost.");
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByRole("alert")
    .getByText("Fixture response interrupted after commit")
    .waitFor();
  assert.ok(deniedRetryRequestId);
  denyRetry = true;
  await p.getByRole("button", { name: "Publish thread" }).click();
  await p
    .getByText("Fixture retry session unavailable", { exact: true })
    .waitFor();
  assert.equal(
    await p.evaluate(
      ({ workspaceId, userId, requestId }) =>
        localStorage.getItem(
          "intracom.pending-command:" +
            workspaceId +
            ":" +
            userId +
            ":" +
            requestId,
        ),
      { workspaceId: w, userId: sales.id, requestId: deniedRetryRequestId },
    ),
    "1",
    "A rejected exact retry must preserve the original unresolved receipt.",
  );
  denyRetry = false;
  await p.getByRole("button", { name: "Refresh", exact: true }).click();
  await p
    .getByRole("heading", { name: "Native browser denied retry", exact: true })
    .waitFor();
  assert.equal(
    (await s.listThreads({ query: "Native browser denied retry" })).items
      .length,
    1,
  );
  assert.equal(
    await p.evaluate(
      ({ workspaceId, userId, requestId }) =>
        localStorage.getItem(
          "intracom.pending-command:" +
            workspaceId +
            ":" +
            userId +
            ":" +
            requestId,
        ),
      { workspaceId: w, userId: sales.id, requestId: deniedRetryRequestId },
    ),
    null,
  );
  console.log("INTRACOM_REJECTED_RETRY_PRESERVES_PENDING_PASS");
  assert.equal(
    expectedInterruptedResponses,
    5,
    "Exactly five intentionally interrupted create responses must be observed",
  );
  assert.deepEqual(
    failedResponses,
    [],
    "Unexpected HTTP error responses: " + failedResponses.join(", "),
  );
  assert.deepEqual(
    failedRequests,
    [],
    "Unexpected failed network requests: " + failedRequests.join(", "),
  );
  assert.deepEqual(
    errors,
    [],
    "Unexpected browser errors: " + errors.join(", "),
  );
  console.log(
    "INTRACOM_REAL_GOTRUE_NATIVE_BROWSER_PASS · 4 viewports · light/dark · expected receipt retry",
  );
} finally {
  await browser?.close();
  await new Promise((r) => originServer.close(r));
  await viteServer.close();
}
