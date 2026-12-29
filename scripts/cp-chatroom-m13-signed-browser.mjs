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

try {
  const a = await signup(),
    b = await signup(),
    c = await signup();
  const pa = await browser(a, b.userId),
    pb = await browser(b, a.userId);
  const rpc = (page, name, args) =>
    page.evaluate(({ name, args }) => window.qa.api.rpc(name, args), {
      name,
      args,
    });
  const group = await rpc(pa, "chatroom_create_group_v1", {
    p_workspace_id: workspaceId,
    p_title: "M13 site album group",
    p_participant_ids: [b.userId, c.userId],
  });
  const scope = { p_workspace_id: workspaceId, p_conversation_id: group.id };
  for (const page of [pa, pb]) {
    await page
      .getByRole("button", { name: "Chats", exact: true })
      .first()
      .click();
    await page
      .locator(".chatroom-conversation-row")
      .filter({ hasText: "M13 site album group" })
      .click();
    await page
      .getByRole("button", { name: "Create photo or video album", exact: true })
      .waitFor();
  }
  const dialog = (page) =>
    page.getByRole("dialog", { name: "Shared albums", exact: true });
  const albumWrites = (page) =>
    page.evaluate(
      () =>
        window.qa.rpcNames.filter((n) => n === "chatroom_change_album_v1")
          .length,
    );
  const openAlbums = async (page) => {
    await page
      .getByRole("button", { name: "Conversation details", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Media & files", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Shared albums", exact: true })
      .click();
    await dialog(page).waitFor();
  };
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a14kAAAAASUVORK5CYII=",
    "base64",
  );
  const video = Buffer.from(
    "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwH/////////EU2bdKtNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHLTbuMU6uEElTDZ1OsggEY7AEAAAAAAABoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmpSrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDMWVK5ryK4BAAAAAAAAP9eBAXPFiKF6mcsdRliqnIEAIrWcg3VuZIiBAIaFVl9WUDmDgQEj44OEAmJaAOCQsIEQuoEQmoECVbCEVbmBARJUw2fbc3OfY8CAZ8iZRaOHRU5DT0RFUkSHjExhdmY2MS43LjEwM3NztmPAi2PFiKF6mcsdRliqZ8ilRaOHRU5DT0RFUkSHmExhdmM2MS4xOS4xMDEgbGlidnB4LXZwOR9DtnVAg+eBAKOqgQAAgIJJg0IAAPAA9gA4JBwYSgAAMGAAABC///yRa/////r5T//9nQAAo5OBACgAhgBAkpwAUAAAAyAAAEJAo5OBAFAAhgBAkpwATuAAAyAAAEJAo5OBAHgAhgBAkpwAUAAAAyAAAEJAo5OBAKAAhgBAkpwATUAAAyAAAEJA",
    "base64",
  );
  const draft = pa.getByRole("textbox", { name: "Message text" });
  await draft.fill("ordinary draft preserved during albums");
  let count = await albumWrites(pa);
  await pa
    .getByRole("button", { name: "Create photo or video album", exact: true })
    .click();
  await dialog(pa)
    .getByRole("textbox", { name: "Album name" })
    .fill("Site photographs");
  await dialog(pa)
    .locator("input[type=file]")
    .setInputFiles([
      { name: "site-original.png", mimeType: "image/png", buffer: image },
      { name: "site-video.webm", mimeType: "video/webm", buffer: video },
    ]);
  await dialog(pa)
    .getByRole("button", { name: "Create album", exact: true })
    .click();
  await dialog(pa)
    .getByRole("heading", { name: "Site photographs", exact: true })
    .waitFor();
  assert.equal(await albumWrites(pa), count + 1);
  await pb
    .locator(".chatroom-message-row")
    .filter({ hasText: "site-original.png" })
    .waitFor();
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  const originalHistory = await rpc(pa, "chatroom_list_messages_v1", scope);
  assert.equal(originalHistory.messages.length, 2);
  const albumList = await rpc(pa, "chatroom_list_albums_v1", scope);
  assert.equal(albumList.albums.length, 1);
  const albumId = albumList.albums[0].id;
  const meta = await rpc(pa, "chatroom_get_album_v1", {
    ...scope,
    p_album_id: albumId,
  });
  assert.equal(meta.items.length, 2);
  assert.equal(new Set(meta.items.map((x) => x.id)).size, 2);
  // Replaying the original create UUID is a no-op, without a new album or message.
  const retry = await rpc(pa, "chatroom_change_album_v1", {
    ...scope,
    p_album_id: albumId,
    p_action: "create",
    p_name: "Site photographs",
    p_message_ids: meta.items.map((x) => x.id),
  });
  assert.equal(retry.changed, false);
  await openAlbums(pb);
  await dialog(pb)
    .getByRole("button", { name: /Site photographs/ })
    .click();
  await dialog(pb)
    .getByRole("heading", { name: "Site photographs", exact: true })
    .waitFor();
  for (const [name, bytes] of [
    ["site-original.png", image],
    ["site-video.webm", video],
  ]) {
    await dialog(pb)
      .locator(".chatroom-album-entry")
      .filter({ hasText: name })
      .locator(".chatroom-shared-media-item")
      .click();
    const link = dialog(pb).getByRole("link", {
      name: "Download original",
      exact: true,
    });
    await link.waitFor();
    const download = pb.waitForEvent("download");
    await link.click();
    assert.deepEqual(readFileSync(await (await download).path()), bytes);
    await dialog(pb)
      .getByRole("button", { name: "Close preview", exact: true })
      .click();
  }
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  const peerStart = await pa.evaluate(() => window.qa.rpcNames.length);
  count = await albumWrites(pb);
  await dialog(pb)
    .getByRole("button", { name: "Rename album", exact: true })
    .click();
  await dialog(pb)
    .getByRole("textbox", { name: "Album name" })
    .fill("Inspection album");
  await dialog(pb)
    .getByRole("button", { name: "Save name", exact: true })
    .click();
  await dialog(pa)
    .getByRole("heading", { name: "Inspection album", exact: true })
    .waitFor();
  assert.equal(await albumWrites(pb), count + 1);
  await dialog(pb)
    .getByRole("button", {
      name: "Remove site-original.png from album",
      exact: true,
    })
    .click();
  await dialog(pa)
    .locator(".chatroom-album-entry")
    .filter({ hasText: "site-original.png" })
    .waitFor({ state: "hidden" });
  assert.equal(await albumWrites(pb), count + 2);
  await dialog(pb)
    .getByRole("button", { name: "Add media", exact: true })
    .click();
  await dialog(pb).getByRole("checkbox", { name: "site-original.png" }).check();
  await dialog(pb)
    .getByRole("button", { name: "Add to album", exact: true })
    .click();
  await dialog(pa)
    .locator(".chatroom-album-entry")
    .filter({ hasText: "site-original.png" })
    .waitFor();
  assert.equal(await albumWrites(pb), count + 3);
  await Promise.all([
    waitForReplyFixtureQuiet(pa),
    waitForReplyFixtureQuiet(pb),
  ]);
  const peerNames = await pa.evaluate(
    (start) => window.qa.rpcNames.slice(start),
    peerStart,
  );
  assert.equal(
    peerNames.filter(
      (n) =>
        n === "chatroom_list_messages_v1" || n.startsWith("chatroom_mark_"),
    ).length,
    0,
    "album metadata never reads message/receipt history",
  );
  assert.deepEqual(
    await rpc(pa, "chatroom_list_messages_v1", scope),
    originalHistory,
  );
  for (const [page, width, theme] of [
    [pa, 1440, "light"],
    [pa, 1440, "dark"],
    [pb, 390, "light"],
    [pb, 390, "dark"],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(
      (theme) =>
        document.documentElement.setAttribute("data-aps-monday-theme", theme),
      theme,
    );
    assert.equal(await dialog(page).count(), 1);
    assert.ok(
      await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth <= 1),
    );
    console.log(
      "CP_CHATROOM_M13_LAYOUT_PASS",
      JSON.stringify({ width, theme }),
    );
  }
  await dialog(pa)
    .getByRole("button", { name: "Close albums", exact: true })
    .click();
  assert.equal(
    await draft.inputValue(),
    "ordinary draft preserved during albums",
  );
  await pa.getByRole("button", { name: "Send message", exact: true }).click();
  await pb.getByRole("button", { name: "Close albums", exact: true }).click();
  // Close details on the peer to expose the original conversation.
  const closeDetails = pb.getByRole("button", {
    name: "Close details",
    exact: true,
  });
  if (await closeDetails.isVisible()) await closeDetails.click();
  await pb
    .locator(".chatroom-message-row")
    .filter({ hasText: "ordinary draft preserved during albums" })
    .waitFor();
  const existingPhoto = meta.items.find(
    (item) => item.media.name === "site-original.png",
  );
  // Existing-photo entry point creates references without generating another chat message.
  const beforeExisting = await rpc(pa, "chatroom_list_messages_v1", scope);
  await pa
    .locator("#chatroom-message-" + existingPhoto.id)
    .getByRole("button", { name: "Create album from attachment", exact: true })
    .click();
  assert.equal(
    await dialog(pa)
      .getByRole("checkbox", { name: "site-original.png" })
      .isChecked(),
    true,
  );
  await dialog(pa)
    .getByRole("textbox", { name: "Album name" })
    .fill("Existing photo album");
  await dialog(pa)
    .getByRole("button", { name: "Create album", exact: true })
    .click();
  await dialog(pa)
    .getByRole("heading", { name: "Existing photo album", exact: true })
    .waitFor();
  await dialog(pa)
    .getByRole("button", { name: "Close albums", exact: true })
    .click();
  const afterExisting = await rpc(pa, "chatroom_list_messages_v1", scope);
  assert.deepEqual(
    afterExisting.messages.map((x) => x.id),
    beforeExisting.messages.map((x) => x.id),
  );
  const existingAlbums = await rpc(pa, "chatroom_list_albums_v1", scope);
  const existingId = existingAlbums.albums.find(
    (x) => x.name === "Existing photo album",
  ).id;
  await openAlbums(pa);
  let releaseDelayed,
    enteredDelayed,
    blocked = false;
  const delayed = new Promise((resolve) => {
    releaseDelayed = resolve;
  });
  const entered = new Promise((resolve) => {
    enteredDelayed = resolve;
  });
  const pattern = "**/rest/v1/rpc/chatroom_get_album_v1";
  const holdOld = async (route) => {
    if (!blocked && route.request().postDataJSON()?.p_album_id === albumId) {
      blocked = true;
      enteredDelayed();
      await delayed;
    }
    await route.continue();
  };
  await pa.route(pattern, holdOld);
  try {
    await dialog(pa)
      .getByRole("button", { name: /Inspection album/ })
      .click();
    await Promise.race([
      entered,
      new Promise((_, reject) =>
        setTimeout(
          () => reject(Error("Delayed album request not observed")),
          10000,
        ),
      ),
    ]);
    await dialog(pa)
      .getByRole("button", { name: "All albums", exact: true })
      .click();
    await dialog(pa)
      .getByRole("button", { name: /Existing photo album/ })
      .click();
    await dialog(pa)
      .getByRole("heading", { name: "Existing photo album", exact: true })
      .waitFor();
    releaseDelayed();
    await waitForReplyFixtureQuiet(pa);
    assert.equal(
      await dialog(pa)
        .getByRole("heading", { name: "Inspection album", exact: true })
        .count(),
      0,
    );
    await dialog(pa)
      .getByRole("button", { name: "Rename album", exact: true })
      .click();
    await dialog(pa)
      .getByRole("textbox", { name: "Album name" })
      .fill("Existing photo revised");
    await dialog(pa)
      .getByRole("button", { name: "Save name", exact: true })
      .click();
    await dialog(pa)
      .getByRole("heading", { name: "Existing photo revised", exact: true })
      .waitFor();
    assert.equal(
      (
        await rpc(pa, "chatroom_get_album_v1", {
          ...scope,
          p_album_id: albumId,
        })
      ).album.name,
      "Inspection album",
    );
    assert.equal(
      (
        await rpc(pa, "chatroom_get_album_v1", {
          ...scope,
          p_album_id: existingId,
        })
      ).album.name,
      "Existing photo revised",
    );
    console.log("CP_CHATROOM_M13_RAPID_ALBUM_SWITCH_PASS");
  } finally {
    releaseDelayed();
    await pa.unroute(pattern, holdOld);
  }
  await dialog(pa)
    .getByRole("button", { name: "Close albums", exact: true })
    .click();
  // Combined gate: edit group identity while the same group's media albums exist.
  const identityPanel = pa.getByRole("region", { name: "Group identity" });
  await identityPanel
    .getByRole("textbox", { name: "Group name" })
    .fill("Renamed site album group");
  await identityPanel
    .getByRole("button", { name: "Save name", exact: true })
    .click();
  await pb
    .locator(".chatroom-thread-person h2")
    .getByText("Renamed site album group", { exact: true })
    .waitFor();
  const renamedGroup = (
    await rpc(pa, "chatroom_list_conversations_v1", {
      p_workspace_id: workspaceId,
    })
  ).conversations.find((x) => x.id === group.id);
  assert.equal(renamedGroup.pollSupported, true);
  assert.equal(renamedGroup.groupIdentityVersion, 1);
  const afterRename = await rpc(pa, "chatroom_get_album_v1", {
    ...scope,
    p_album_id: albumId,
  });
  assert.equal(afterRename.album.name, "Inspection album");
  assert.deepEqual(
    afterRename.items.map((x) => x.media.objectPath).sort(),
    meta.items.map((x) => x.media.objectPath).sort(),
  );
  console.log("CP_CHATROOM_M12_M13_SAME_GROUP_PERSISTENCE_PASS");
  // Revoked membership and rejoin must not restore pre-join album/file access.
  const signed = async (account, name, args) =>
    fetch(apiUrl.origin + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: apiKey,
        Authorization: "Bearer " + account.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
  const photo = meta.items.find(
    (item) => item.media.name === "site-original.png",
  );
  const fileUrl =
    apiUrl.origin +
    "/storage/v1/object/authenticated/chatroom-media/" +
    photo.media.objectPath;
  assert.ok(
    (
      await fetch(fileUrl, {
        headers: { apikey: apiKey, Authorization: "Bearer " + c.token },
      })
    ).ok,
  );
  await rpc(pa, "chatroom_change_group_member_v1", {
    ...scope,
    p_user_id: c.userId,
    p_add: false,
  });
  const removed = await signed(c, "chatroom_get_album_v1", {
    ...scope,
    p_album_id: albumId,
  });
  assert.equal((await removed.json()).code, "42501");
  await rpc(pa, "chatroom_change_group_member_v1", {
    ...scope,
    p_user_id: c.userId,
    p_add: true,
  });
  const rejoined = await signed(c, "chatroom_get_album_v1", {
    ...scope,
    p_album_id: albumId,
  });
  assert.equal((await rejoined.json()).code, "42501");
  assert.ok(
    !(
      await fetch(fileUrl, {
        headers: { apikey: apiKey, Authorization: "Bearer " + c.token },
      })
    ).ok,
  );
  console.log(
    "CP_CHATROOM_M13_ALBUMS_SIGNED_PASS",
    JSON.stringify({
      createRetryNoop: true,
      photoBytes: image.length,
      videoBytes: video.length,
      sharedRename: true,
      removeKeepsOriginal: true,
      peerAdd: true,
      peerHistoryReads: 0,
      ordinaryDraftPreserved: true,
      rejoinedDenied: true,
      layouts: 4,
    }),
  );
} finally {
  await Promise.allSettled(browsers.map((b) => b.close()));
  await new Promise((resolve) => server.close(resolve));
}
