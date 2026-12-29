import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";

const apiUrl = new URL(process.env.API_URL || "");
assert.equal(apiUrl.protocol, "http:");
assert.ok(
  ["127.0.0.1", "localhost"].includes(apiUrl.hostname),
  "Disposable loopback stack required",
);
const apiKey = process.env.PUBLISHABLE_KEY || process.env.ANON_KEY;
assert.ok(apiKey);
const workspaceId = "00000000-0000-4000-8000-000000000001";
const files = new Map([
  ["/platform-sync.js", "frontend/platform-sync.js"],
  [
    "/auth/failure-classification.js",
    "frontend/auth/failure-classification.js",
  ],
  [
    "/chatroom-react-host.js",
    "frontend/apps/Chatroom/ui/generated/chatroom-react-host.js",
  ],
  [
    "/frontend/vendor/react-runtime.js",
    "frontend/vendor/react-runtime.js",
  ],
  [
    "/chatroom-react-host.css",
    "frontend/apps/Chatroom/ui/generated/chatroom-react-host.css",
  ],
]);
const html = readFileSync("index.html", "utf8");
const config = readFileSync("frontend/config.js", "utf8");
const productionUrl = config.match(/SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
const productionKey = config.match(
  /SUPABASE_PUBLISHABLE_KEY\s*=\s*['"]([^'"]+)['"]/,
)?.[1];
assert.ok(productionUrl && productionKey);
const originalBundle = readFileSync(
  files.get("/chatroom-react-host.js"),
  "utf8",
).replaceAll("../../../../vendor/react-runtime.js", "/frontend/vendor/react-runtime.js");
assert.ok(
  originalBundle.includes(productionUrl) &&
    originalBundle.includes(productionKey),
);
const disposableBundle = originalBundle
  .replaceAll(productionUrl, apiUrl.origin)
  .replaceAll(productionKey, apiKey);
assert.ok(
  !disposableBundle.includes(productionUrl) &&
    !disposableBundle.includes(productionKey),
);
const csp = html.match(
  /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i,
)?.[1];
assert.ok(csp);
// Only disposable origin is added; production CSP is unchanged.
const localCsp = csp.replace(
  /connect-src ([^;]+)/,
  (_, sources) =>
    "connect-src " +
    sources +
    " " +
    apiUrl.origin +
    " " +
    apiUrl.origin.replace(/^http:/, "ws:"),
);
const server = createServer((req, res) => {
  const reqPath = new URL(req.url, "http://127.0.0.1").pathname;
  const file = files.get(reqPath);
  if (file) {
    res.writeHead(200, {
      "Content-Type": file.endsWith(".css")
        ? "text/css"
        : "application/javascript",
    });
    res.end(
      req.url === "/chatroom-react-host.js"
        ? disposableBundle
        : readFileSync(file),
    );
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html",
    "Content-Security-Policy": localCsp,
  });
  res.end(
    '<!doctype html><html><head><link rel="stylesheet" href="/chatroom-react-host.css"></head><body><div id="host"></div></body></html>',
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browsers = [];
async function signup() {
  const email = randomUUID() + "@example.test",
    password = "Disposable-" + randomUUID() + "!aA9";
  const response = await fetch(apiUrl.origin + "/auth/v1/signup", {
    method: "POST",
    headers: { apikey: apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.ok(response.ok, "Disposable signup HTTP " + response.status);
  const session = await response.json();
  assert.ok(
    session.access_token && session.user?.id,
    "Genuine signed session required",
  );
  return {
    userId: session.user.id,
    token: session.access_token,
    email,
    password,
  };
}
async function anotherSession(account) {
  const response = await fetch(
    apiUrl.origin + "/auth/v1/token?grant_type=password",
    {
      method: "POST",
      headers: { apikey: apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: account.email,
        password: account.password,
      }),
    },
  );
  assert.ok(response.ok, "Disposable second sign-in failed");
  const session = await response.json();
  assert.equal(session.user?.id, account.userId);
  assert.ok(session.access_token && session.access_token !== account.token);
  return { userId: account.userId, token: session.access_token };
}
async function browser(session, otherUser) {
  const instance = await chromium.launch({
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--autoplay-policy=document-user-activation-required",
    ],
  });
  browsers.push(instance);
  const context = await instance.newContext({
    permissions: ["microphone"],
    hasTouch: true,
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return [origin, apiUrl.origin].includes(url.origin)
      ? route.continue()
      : route.abort();
  });
  await page.goto(origin);
  await page.evaluate(
    async ({ base, key, session, workspaceId, otherUser }) => {
      const { PlatformSync } = await import("/platform-sync.js");
      const { mountChatroomReactHost } =
        await import("/chatroom-react-host.js");
      const headers = {
        apikey: key,
        Authorization: "Bearer " + session.token,
        "Content-Type": "application/json",
      };
      async function signed(path, args) {
        const response = await fetch(base + path, {
          method: args === undefined ? "GET" : "POST",
          headers,
          ...(args === undefined ? {} : { body: JSON.stringify(args) }),
        });
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw Error(
            path + " HTTP " + response.status + " " + (error.code || ""),
          );
        }
        return response.json();
      }
      const auth = {
        userId: session.userId,
        isSignedIn: true,
        token: async () => session.token,
        getVerifiedUser: () => signed("/auth/v1/user"),
      };
      const rpcNames = [];
      let activeRpc = 0;
      const api = {
        rpc: async (name, args) => {
          rpcNames.push(name);
          activeRpc++;
          try {
            return await signed("/rest/v1/rpc/" + name, args);
          } finally {
            activeRpc--;
          }
        },
        context: async () => ({
          user_id: (await auth.getVerifiedUser()).id,
          workspace_id: workspaceId,
        }),
      };
      const who = await auth.getVerifiedUser();
      if (who.id !== session.userId) throw Error("Signed identity mismatch");
      await api.rpc("chatroom_open_direct_v1", {
        p_workspace_id: workspaceId,
        p_other_user_id: otherUser,
      });
      const peers = [],
        tracks = [],
        hints = [],
        sockets = [];
      const NativePeer = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends NativePeer {
        constructor(configuration) {
          super({ ...configuration, iceServers: [] });
          peers.push(this);
        }
      };
      const capture = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        const stream = await capture(constraints);
        tracks.push(...stream.getTracks());
        return stream;
      };
      class LocalSocket extends WebSocket {
        constructor(url) {
          super(url.replace(/^wss:/, "ws:"));
          sockets.push(this);
        }
      }
      const sync = new PlatformSync({
        auth,
        api,
        url: base.replace(/^http:/, "https:"),
        publishableKey: key,
        WebSocketImpl: LocalSocket,
        locks: null,
        storage: null,
        visible: () => true,
        online: () => true,
        onInvalidate: async () => true,
      });
      sync.start({ userId: session.userId, workspaceId, boardIds: [] });
      const realtime = {
        subscribePrivateTopic(topic, callback, scope) {
          return sync.subscribePrivateTopic(
            topic,
            (event) => {
              hints.push(event.kind);
              callback(event);
            },
            scope,
          );
        },
      };
      const mount = mountChatroomReactHost(document.querySelector("#host"), {
        auth,
        api,
        userId: session.userId,
        workspaceId,
        realtime,
      });
      window.qa = {
        sync,
        peers,
        tracks,
        hints,
        sockets,
        mount,
        api,
        rpcNames,
        get activeRpc() {
          return activeRpc;
        },
      };
    },
    {
      base: apiUrl.origin,
      key: apiKey,
      session: { userId: session.userId, token: session.token },
      workspaceId,
      otherUser,
    },
  );
  await page.waitForFunction(
    () => window.qa.sync.chatroomJoin?.joined === true,
    null,
    { timeout: 20000 },
  );
  return page;
}
async function openChat(page) {
  await page
    .getByRole("button", { name: "Chats", exact: true })
    .first()
    .click();
  await page.locator(".chatroom-conversation-row").first().click();
  await page
    .getByRole("button", { name: "Record voice message", exact: true })
    .waitFor();
}
async function noCalls(page) {
  assert.equal(
    await page.getByRole("button", { name: "Calls", exact: true }).count(),
    0,
  );
  assert.equal(
    await page
      .getByRole("button", { name: "Start voice call", exact: true })
      .count(),
    0,
  );
  assert.equal(await page.locator(".chatroom-call-panel").count(), 0);
  const evidence = await page.evaluate(() => ({
    peers: window.qa.peers.length,
    callingRPCs: window.qa.rpcNames.filter((n) =>
      n.startsWith("chatroom_call_"),
    ),
  }));
  assert.deepEqual(evidence, { peers: 0, callingRPCs: [] });
}
async function waitForReplyFixtureQuiet(page) {
  // The real backend sends existing delivered/read receipt invalidations after
  // the message first appears. Observe pending RPCs and Realtime hints until
  // settled, without disabling the real subscription or suppressing any read.
  await page.evaluate(() => {
    window.replyFixtureQuiet = { signature: "", since: performance.now() };
  });
  await page.waitForFunction(
    () => {
      const q = window.qa,
        state = window.replyFixtureQuiet;
      const signature = q.rpcNames.length + ":" + q.hints.length;
      if (q.activeRpc || signature !== state.signature) {
        state.signature = signature;
        state.since = performance.now();
      }
      return !q.activeRpc && performance.now() - state.since >= 500;
    },
    null,
    { timeout: 10000 },
  );
}
async function signed(user, name, args) {
  const response = await fetch(apiUrl.origin + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      apikey: apiKey,
      Authorization: "Bearer " + user.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  assert.ok(response.ok, name + " HTTP " + response.status);
  return response.json();
}
async function main() {
  const a = await signup(),
    b = await signup(),
    c = await signup(),
    outsider = await signup();
  const group = await signed(a, "chatroom_create_group_v1", {
    p_workspace_id: workspaceId,
    p_title: "Disposable group identity",
    p_participant_ids: [b.userId, c.userId],
  });
  const scope = { p_workspace_id: workspaceId, p_conversation_id: group.id };
  const pa = await browser(a, b.userId),
    pb = await browser(b, a.userId);
  const rows = (page) =>
    page
      .locator(".chatroom-conversation-row")
      .filter({ hasText: "Disposable group identity" });
  await Promise.all([rows(pa).click(), rows(pb).click()]);
  const ordinary = Buffer.from("Original group attachment exact bytes");
  await pa
    .getByRole("textbox", { name: "Message text" })
    .fill("Original group file");
  await pa.locator('input[aria-label="Choose attachment file"]').setInputFiles({
    name: "identity-original.txt",
    mimeType: "text/plain",
    buffer: ordinary,
  });
  await pa.getByRole("button", { name: "Send message", exact: true }).click();
  const source = pb
    .locator(".chatroom-message-row")
    .filter({ hasText: "Original group file" });
  await source.waitFor();
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  const before = await signed(a, "chatroom_list_messages_v1", scope);
  const getGroup = async (user) =>
    (
      await signed(user, "chatroom_list_conversations_v1", {
        p_workspace_id: workspaceId,
      })
    ).conversations.find((x) => x.id === group.id);
  const initial = await getGroup(a);
  assert.equal(initial.groupIdentityVersion, 0);
  assert.equal(
    initial.pollSupported,
    true,
    "M11 poll capability remains after group identity migration",
  );
  assert.equal(initial.groupAvatar, null);
  // Member b, not creator, changes name. No added admin/role requirement.
  await pb
    .getByRole("button", { name: "Conversation details", exact: true })
    .click();
  const panel = (page) => page.getByRole("region", { name: "Group identity" });
  await panel(pb)
    .getByRole("textbox", { name: "Group name" })
    .fill("Renamed group identity");
  const rpcCount = (page, name) =>
    page.evaluate(
      (name) => window.qa.rpcNames.filter((n) => n === name).length,
      name,
    );
  const beforeWrites = await rpcCount(pb, "chatroom_set_group_identity_v1");
  const started = await Promise.all(
    [pa, pb].map((page) => page.evaluate(() => window.qa.rpcNames.length)),
  );
  await panel(pb)
    .getByRole("button", { name: "Save name", exact: true })
    .click();
  await pa
    .locator(".chatroom-thread-person h2")
    .getByText("Renamed group identity", { exact: true })
    .waitFor();
  await pb
    .locator(".chatroom-thread-person h2")
    .getByText("Renamed group identity", { exact: true })
    .waitFor();
  assert.equal(
    await rpcCount(pb, "chatroom_set_group_identity_v1"),
    beforeWrites + 1,
  );
  assert.equal(
    await panel(pb)
      .getByRole("button", { name: "Save name", exact: true })
      .isDisabled(),
    true,
  );
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  for (const [i, page] of [pa, pb].entries()) {
    const calls = await page.evaluate(
      (n) => window.qa.rpcNames.slice(n),
      started[i],
    );
    assert.equal(
      calls.filter(
        (n) =>
          n === "chatroom_list_messages_v1" ||
          n === "chatroom_mark_read_v1" ||
          n === "chatroom_mark_delivered_v1",
      ).length,
      0,
      "identity hint must not refresh history or receipts",
    );
  }
  const red = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4L2cERAwQCgAn5gU95NX8TQAAAABJRU5ErkJggg==",
    "base64",
  );
  const blue = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGMQSfkARAwQCgAj/gWhMUTZWQAAAABJRU5ErkJggg==",
    "base64",
  );
  const reads = new Map();
  const uploads = new Map();
  const avatarResponses = new Map();
  function trackAvatarReads(page) {
    reads.set(page, 0);
    uploads.set(page, 0);
    avatarResponses.set(page, []);
    const isAvatarGet = (req) =>
      req.method() === "GET" &&
      req.url().includes("/storage/v1/object/authenticated/chatroom-media/") &&
      req.url().includes("/avatar/");
    page.on("request", (req) => {
      if (isAvatarGet(req)) reads.set(page, reads.get(page) + 1);
      if (
        req.method() === "POST" &&
        req.url().includes("/storage/v1/object/chatroom-media/") &&
        req.url().includes("/avatar/")
      )
        uploads.set(page, uploads.get(page) + 1);
    });
    page.on("response", (response) => {
      if (isAvatarGet(response.request()))
        avatarResponses.get(page).push(response);
    });
  }
  trackAvatarReads(pa);
  trackAvatarReads(pb);
  await panel(pb)
    .getByLabel("Group profile photo", { exact: true })
    .setInputFiles({ name: "red.png", mimeType: "image/png", buffer: red });
  await panel(pb)
    .getByRole("button", { name: "Save photo", exact: true })
    .click();
  async function avatarBytes(page, expected, previousSrc = "") {
    const img = page.locator(
      ".chatroom-thread-person .chatroom-group-avatar-image",
    );
    await img.waitFor();
    await page.waitForFunction((old) => {
      const img = document.querySelector(
        ".chatroom-thread-person .chatroom-group-avatar-image",
      );
      return img?.naturalWidth === 2 && img.getAttribute("src") !== old;
    }, previousSrc);
    const src = await img.getAttribute("src");
    assert.ok(src.startsWith("blob:"));
    // Existing CSP permits image blob URLs, but not fetch(blob:).
    // Inspect the exact authenticated response used to decode this image.
    const response = avatarResponses.get(page).at(-1);
    assert.ok(response?.ok());
    assert.deepEqual(
      await response.body(),
      expected,
      "authenticated image response bytes",
    );
    return src;
  }
  const [aRed, bRed] = await Promise.all([
    avatarBytes(pa, red),
    avatarBytes(pb, red),
  ]);
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  assert.equal(reads.get(pa), 1);
  assert.equal(reads.get(pb), 1);
  assert.equal(
    await rpcCount(pb, "chatroom_set_group_identity_v1"),
    beforeWrites + 2,
  );
  await panel(pb)
    .getByLabel("Group profile photo", { exact: true })
    .setInputFiles({
      name: "red-copy.png",
      mimeType: "image/png",
      buffer: red,
    });
  await panel(pb)
    .getByRole("button", { name: "Save photo", exact: true })
    .click();
  await panel(pb)
    .getByText("Photo is already current.", { exact: true })
    .waitFor();
  assert.equal(
    await rpcCount(pb, "chatroom_set_group_identity_v1"),
    beforeWrites + 2,
    "same photo generates zero additional mutation",
  );
  assert.equal(
    uploads.get(pb),
    1,
    "same photo generates zero additional uploads",
  );
  const redMeta = (await getGroup(a)).groupAvatar;
  assert.equal(redMeta.sizeBytes, red.length);
  assert.equal(redMeta.ownerId, b.userId);
  const storageRead = (user, path) =>
    fetch(
      apiUrl.origin +
        "/storage/v1/object/authenticated/chatroom-media/" +
        path.split("/").map(encodeURIComponent).join("/"),
      { headers: { apikey: apiKey, Authorization: "Bearer " + user.token } },
    );
  assert.deepEqual(
    Buffer.from(await (await storageRead(a, redMeta.objectPath)).arrayBuffer()),
    red,
  );
  assert.ok(
    !(await storageRead(outsider, redMeta.objectPath)).ok,
    "outsider avatar denied",
  );
  // The owner can replace using the same UI without touching message media.
  await pa
    .getByRole("button", { name: "Conversation details", exact: true })
    .click();
  await panel(pa)
    .getByLabel("Group profile photo", { exact: true })
    .setInputFiles({ name: "blue.png", mimeType: "image/png", buffer: blue });
  await panel(pa)
    .getByRole("button", { name: "Save photo", exact: true })
    .click();
  await Promise.all([avatarBytes(pa, blue, aRed), avatarBytes(pb, blue, bRed)]);
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  assert.equal(reads.get(pa), 2);
  assert.equal(reads.get(pb), 2);
  const blueMeta = (await getGroup(b)).groupAvatar;
  assert.ok(
    !(await storageRead(a, redMeta.objectPath)).ok,
    "superseded photo inaccessible to non-owner",
  );
  assert.deepEqual(
    Buffer.from(
      await (await storageRead(b, blueMeta.objectPath)).arrayBuffer(),
    ),
    blue,
  );
  const signedAgain = await browser(await anotherSession(b), a.userId);
  trackAvatarReads(signedAgain);
  await signedAgain
    .locator(".chatroom-conversation-row")
    .filter({ hasText: "Renamed group identity" })
    .click();
  await avatarBytes(signedAgain, blue);
  // Delay the next avatar GET while navigating to a different conversation.
  // A late authenticated response must not repopulate the direct header.
  const directRow = signedAgain
    .locator(".chatroom-conversation-row")
    .filter({ hasNotText: "Renamed group identity" })
    .first();
  const groupRow = signedAgain
    .locator(".chatroom-conversation-row")
    .filter({ hasText: "Renamed group identity" });
  await directRow.click();
  await signedAgain
    .locator(".chatroom-thread-person .chatroom-group-avatar-image")
    .waitFor({ state: "hidden" });
  let beginRead, releaseRead;
  const startedRead = new Promise((resolve) => (beginRead = resolve));
  const release = new Promise((resolve) => (releaseRead = resolve));
  const routePattern =
    /\/storage\/v1\/object\/authenticated\/chatroom-media\/.*\/avatar\//;
  await signedAgain.route(
    routePattern,
    async (route) => {
      beginRead();
      await release;
      await route.continue();
    },
    { times: 1 },
  );
  await groupRow.click();
  await Promise.race([
    startedRead,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("Avatar request did not begin")),
        10000,
      ),
    ),
  ]);
  await directRow.click();
  const late = signedAgain.waitForResponse((response) =>
    routePattern.test(response.url()),
  );
  releaseRead();
  await (await late).finished();
  await signedAgain.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  assert.equal(
    await signedAgain
      .locator(".chatroom-thread-person .chatroom-group-avatar-image")
      .count(),
    0,
    "late group response never appears in direct conversation",
  );
  await groupRow.click();
  await avatarBytes(signedAgain, blue);
  console.log("CP_CHATROOM_M12_RAPID_NAVIGATION_PASS");

  // Draft persistence across peer changes: an unsubmitted name survives a peer rename.
  await panel(pb)
    .getByRole("textbox", { name: "Group name" })
    .fill("Unsaved group name");
  const v = (await getGroup(a)).groupIdentityVersion;
  await signed(a, "chatroom_set_group_identity_v1", {
    ...scope,
    p_expected_version: v,
    p_action: "rename",
    p_title: "Peer renamed group",
  });
  await panel(pb)
    .getByRole("button", { name: "Review and use latest version", exact: true })
    .waitFor();
  assert.equal(
    await panel(pb).getByRole("textbox", { name: "Group name" }).inputValue(),
    "Unsaved group name",
  );
  assert.equal(
    await panel(pb)
      .getByRole("button", { name: "Save name", exact: true })
      .isDisabled(),
    true,
  );
  await panel(pb)
    .getByRole("button", { name: "Discard identity draft", exact: true })
    .click();
  // Responsive rendering across desktop/mobile and both selected themes.
  for (const [page, width, theme] of [
    [pa, 1440, "light"],
    [pa, 1440, "dark"],
    [pb, 390, "dark"],
    [pb, 390, "light"],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(
      (theme) =>
        document.documentElement.setAttribute("data-aps-monday-theme", theme),
      theme,
    );
    const root = page.locator("[data-chatroom-root]");
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
    assert.ok(
      await panel(page)
        .getByRole("button", { name: "Save name", exact: true })
        .isVisible(),
    );
    console.log(
      "CP_CHATROOM_M12_IDENTITY_LAYOUT_PASS",
      JSON.stringify({ width, theme }),
    );
  }
  await panel(pb)
    .getByRole("button", { name: "Remove photo", exact: true })
    .click();
  await pa
    .locator(".chatroom-thread-person .chatroom-group-avatar-image")
    .waitFor({ state: "hidden" });
  await pb
    .locator(".chatroom-thread-person .chatroom-group-avatar-image")
    .waitFor({ state: "hidden" });
  assert.equal((await getGroup(a)).groupAvatar, null);
  await pb.getByRole("button", { name: "Close details", exact: true }).click();
  await source
    .getByRole("button", { name: "Load attachment", exact: true })
    .click();
  const download = pb.waitForEvent("download");
  await source.getByRole("link", { name: "Download", exact: true }).click();
  assert.deepEqual(readFileSync(await (await download).path()), ordinary);
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  const after = await signed(a, "chatroom_list_messages_v1", scope);
  assert.deepEqual(
    after,
    before,
    "identity operations preserve ordinary messages and receipts",
  );
  const final = await getGroup(a);
  assert.equal(
    final.pollSupported,
    true,
    "M11 poll capability preserved after identity changes",
  );
  assert.deepEqual(final.participants, initial.participants);
  assert.equal(final.id, group.id);
  const denied = await fetch(
    apiUrl.origin + "/rest/v1/rpc/chatroom_set_group_identity_v1",
    {
      method: "POST",
      headers: {
        apikey: apiKey,
        Authorization: "Bearer " + outsider.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...scope,
        p_expected_version: 0,
        p_action: "rename",
        p_title: "Not allowed",
      }),
    },
  );
  assert.equal((await denied.json()).code, "42501");
  console.log(
    "CP_CHATROOM_M12_GROUP_IDENTITY_SIGNED_PASS",
    JSON.stringify({
      nameSync: true,
      avatarExactBytes: red.length + blue.length,
      ordinaryExactBytes: ordinary.length,
      layouts: 4,
      peerWrites: 2,
      perAvatarReads: 1,
      noHistoryOrReceiptReload: true,
      canonicalMembershipUnchanged: true,
    }),
  );
}
try {
  await main();
} finally {
  await Promise.allSettled(browsers.map((b) => b.close()));
  await new Promise((resolve) => server.close(resolve));
}
