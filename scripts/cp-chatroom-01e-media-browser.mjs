/** Synthetic packaged/hosted media UI acceptance. No production storage or RPC writes. */
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(
  [
    "http://127.0.0.1:8791",
    "https://apsyntracrm.watchdog-521.workers.dev",
  ].includes(base),
);
const url = base + "/APSYNTRACRM/__cp_chatroom_media_fixture.html";
const fixtureHtml =
  '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css"><style>#fixture{width:calc(100% - 340px);margin:auto}@media(max-width:768px){#fixture{width:calc(100% - 24px)}}</style></head><body><main id="fixture"></main></body></html>';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
let passed = 0;
try {
  for (const [width, theme] of [
    [1440, "light"],
    [390, "dark"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      permissions: ["microphone"],
    });
    // Apply the actual served application CSP to the media fixture. This catches
    // production-only restrictions that a permissive synthetic page misses.
    const entry = await page.request.get(base + "/APSYNTRACRM/");
    assert.ok(entry.ok(), "Application entry must be available");
    const csp = (await entry.text()).match(
      /<meta http-equiv="Content-Security-Policy" content="[^"]+"\s*\/?\s*>/i,
    );
    assert.ok(csp, "Served application CSP must be present");
    const html = fixtureHtml.replace("<head>", "<head>" + csp[0]);
    await page.addInitScript(() => {
      window.cpMediaCspViolations = [];
      document.addEventListener("securitypolicyviolation", (event) => {
        if (event.effectiveDirective === "media-src") {
          window.cpMediaCspViolations.push(event.blockedURI);
        }
      });
    });
    const errors = [],
      stored = new Map(),
      requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(url, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: html }),
    );
    await page.route("**/rest/v1/**", (route) => {
      errors.push("Unexpected live RPC");
      return route.abort();
    });
    await page.route("**/storage/v1/object/**", async (route) => {
      const request = route.request(),
        parsed = new URL(request.url());
      const prefix = "/chatroom-media/";
      const index = parsed.pathname.indexOf(prefix);
      if (index < 0) {
        errors.push("Unexpected live storage request");
        return route.abort();
      }
      const key = parsed.pathname.slice(index + prefix.length);
      const method = request.method();
      const headers = {
        "access-control-allow-origin": base,
        "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
        "access-control-allow-headers":
          "apikey,authorization,content-type,x-upsert",
      };
      if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
      assert.equal(
        request.headers().authorization,
        "Bearer synthetic-media-fixture",
      );
      requests.push({ key, method });
      if (method === "POST") {
        if (stored.has(key))
          return route.fulfill({ status: 409, headers, body: "Exists" });
        stored.set(key, {
          bytes: request.postDataBuffer(),
          type: request.headers()["content-type"],
        });
        return route.fulfill({ status: 200, headers, body: "{}" });
      }
      if (method === "GET" && stored.has(key)) {
        const object = stored.get(key);
        return route.fulfill({
          status: 200,
          headers,
          body: object.bytes,
          contentType: object.type,
        });
      }
      if (method === "DELETE") {
        stored.delete(key);
        return route.fulfill({ status: 200, headers, body: "{}" });
      }
      return route.fulfill({ status: 404, headers, body: "Missing fixture" });
    });

    async function mount(initial = null) {
      await page.goto(url);
      await page.evaluate(
        async ({ theme, initial }) => {
          document.documentElement.setAttribute("data-aps-monday-theme", theme);
          const { createChatroomHostSync } =
            await import("/APSYNTRACRM/frontend/chatroom-host.js");
          const workspaceId = "00000000-0000-4000-8000-000000000001";
          const userId = "20000000-0000-4000-8000-000000000001";
          const peerId = "20000000-0000-4000-8000-000000000002";
          const conversationId = "30000000-0000-4000-8000-000000000001";
          const timestamp = "2026-12-07T00:00:00Z";
          let callback,
            mediaSupported = !!initial,
            mediaCalls = 0;
          const messages = initial || [
            {
              id: "40000000-0000-4000-8000-000000000001",
              sequence: 1,
              senderId: peerId,
              senderName: "Fixture peer",
              body: "Existing text",
              createdAt: timestamp,
              recipientCount: 1,
              deliveredCount: 1,
              readCount: 1,
              revision: 0,
            },
          ];
          const participants = [
            { id: userId, name: "Fixture actor" },
            { id: peerId, name: "Fixture peer" },
          ].map((p) => ({
            ...p,
            lastReadSequence: messages.length,
            lastDeliveredSequence: messages.length,
          }));
          const streams = [];
          const getMedia = navigator.mediaDevices.getUserMedia.bind(
            navigator.mediaDevices,
          );
          navigator.mediaDevices.getUserMedia = async (constraints) => {
            const stream = await getMedia(constraints);
            streams.push(stream);
            return stream;
          };
          const api = {
            async rpc(name, args) {
              switch (name) {
                case "chatroom_directory_v1":
                  return {
                    workspaceId,
                    contacts: participants.map((p) => ({
                      id: p.id,
                      name: p.name,
                      hasPersonnel: false,
                    })),
                  };
                case "chatroom_list_conversations_v1":
                  return {
                    workspaceId,
                    conversations: [
                      {
                        id: conversationId,
                        kind: "direct",
                        title: null,
                        displayName: "Fixture peer",
                        createdAt: timestamp,
                        lastMessageAt: timestamp,
                        lastMessage: messages.at(-1),
                        unreadCount: 0,
                        managementVersion: 1,
                        mediaSupported,
                        canManageMembers: false,
                        lastSequence: messages.length,
                        participants,
                      },
                    ],
                  };
                case "chatroom_list_messages_v1":
                  return {
                    workspaceId,
                    conversationId,
                    hasMore: false,
                    messages: messages.map((m) => ({ ...m })),
                  };
                case "chatroom_mark_read_v1":
                case "chatroom_mark_delivered_v1":
                  return {
                    conversationId,
                    lastReadSequence: messages.length,
                    lastDeliveredSequence: messages.length,
                  };
                case "chatroom_send_media_v1": {
                  if (
                    !mediaSupported ||
                    args.p_workspace_id !== workspaceId ||
                    args.p_conversation_id !== conversationId
                  )
                    throw Error("Unexpected media scope");
                  mediaCalls++;
                  const media = {
                    kind: args.p_kind,
                    name: args.p_file_name,
                    contentType: args.p_content_type,
                    sizeBytes: args.p_size_bytes,
                    objectPath: [
                      workspaceId,
                      conversationId,
                      userId,
                      args.p_client_message_id,
                    ].join("/"),
                  };
                  const item = {
                    id: args.p_client_message_id,
                    sequence: messages.length + 1,
                    senderId: userId,
                    senderName: "Fixture actor",
                    body:
                      args.p_body ||
                      (media.kind === "voice"
                        ? "Voice message"
                        : "Attachment: " + media.name),
                    createdAt: timestamp,
                    recipientCount: 1,
                    deliveredCount: 0,
                    readCount: 0,
                    revision: 0,
                    media,
                  };
                  messages.push(item);
                  callback?.({
                    conversation_id: conversationId,
                    kind: "message",
                    sequence: item.sequence,
                  });
                  return { replayed: false, message: item };
                }
                default:
                  throw Error("Unexpected fixture RPC: " + name);
              }
            },
          };
          window.cpMediaFixture = {
            enable() {
              mediaSupported = true;
              callback?.({
                conversation_id: conversationId,
                kind: "receipt",
                sequence: messages.length,
              });
            },
            state() {
              return messages;
            },
            calls() {
              return mediaCalls;
            },
            stopped() {
              return (
                streams.length > 0 &&
                streams.every((s) =>
                  s.getTracks().every((t) => t.readyState === "ended"),
                )
              );
            },
          };
          const auth = {
            isSignedIn: true,
            userId,
            async token() {
              return "synthetic-media-fixture";
            },
          };
          const realtime = {
            subscribePrivateTopic(_topic, handler) {
              callback = handler;
              return () => {
                callback = null;
              };
            },
          };
          const sync = createChatroomHostSync();
          if (
            !(await sync({
              container: document.querySelector("#fixture"),
              auth,
              api,
              userId,
              workspaceId,
              realtime,
            }))
          )
            throw Error("Mount failed");
        },
        { theme, initial },
      );
      const root = page.locator("[data-chatroom-root]");
      await root.locator(".chatroom-conversation-row").waitFor();
      await root.locator(".chatroom-conversation-row").click();
      await root.getByRole("textbox", { name: "Message text" }).waitFor();
      return root;
    }
    let root = await mount();
    assert.equal(
      await root
        .getByRole("button", { name: "Attach file", exact: true })
        .count(),
      0,
    );
    await page.evaluate(() => window.cpMediaFixture.enable());
    await root
      .getByRole("button", { name: "Attach file", exact: true })
      .waitFor();
    const filePicker = root.locator(
      'input[aria-label="Choose attachment file"]',
    );
    const imagePicker = root.locator('input[aria-label="Choose image file"]');
    const draft = root.locator(".chatroom-media-draft");
    const send = root.getByRole("button", {
      name: "Send message",
      exact: true,
    });
    const file = {
      name: "fixture.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("fixture bytes"),
    };
    await filePicker.setInputFiles(file);
    await draft.waitFor();
    assert.equal(stored.size, 0);
    await draft
      .getByRole("button", { name: "Remove attachment draft" })
      .click();
    await draft.waitFor({ state: "hidden" });
    assert.equal(requests.length, 0);
    await filePicker.setInputFiles(file);
    await root
      .getByRole("textbox", { name: "Message text" })
      .fill("File caption");
    await send.click();
    await root
      .locator(".chatroom-message-row")
      .filter({ hasText: "File caption" })
      .waitFor();
    await draft.waitFor({ state: "hidden" });
    const fileRow = root
      .locator(".chatroom-message-row")
      .filter({ hasText: "File caption" });
    await fileRow
      .getByRole("button", { name: "Load attachment", exact: true })
      .click();
    await fileRow
      .getByRole("link", { name: "Download", exact: true })
      .waitFor();
    assert.equal(stored.size, 1);
    await imagePicker.setInputFiles({
      name: "pixel.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV7sAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await draft.getByRole("img", { name: "Selected image preview" }).waitFor();
    await send.click();
    const imageRow = root
      .locator(".chatroom-message-row")
      .filter({ hasText: "pixel.png" });
    await imageRow.waitFor();
    await imageRow.scrollIntoViewIfNeeded();
    await imageRow
      .getByRole("img", { name: "pixel.png", exact: true })
      .waitFor();
    assert.equal(stored.size, 2);
    const record = root.getByRole("button", {
      name: "Record voice message",
      exact: true,
    });
    await record.click();
    await root.getByRole("button", { name: "Stop", exact: true }).waitFor();
    await root
      .getByRole("button", { name: "Cancel recording", exact: true })
      .waitFor();
    await root
      .getByRole("button", { name: "Cancel recording", exact: true })
      .click();
    await record.waitFor();
    await page.waitForFunction(() => window.cpMediaFixture.stopped());
    assert.equal(await draft.count(), 0);
    await record.click();
    const stop = root.getByRole("button", { name: "Stop", exact: true });
    await stop.waitFor();
    await page.waitForTimeout(1250);
    await stop.click();
    const preview = draft.locator("audio");
    await preview.waitFor();
    await page.waitForFunction(() => window.cpMediaFixture.stopped());
    await preview.evaluate((audio) => audio.play());
    await page.waitForFunction(() => {
      const audio = document.querySelector(".chatroom-media-draft audio");
      return audio && audio.currentTime > 0 && !audio.error;
    });
    await preview.evaluate((audio) => audio.pause());
    assert.deepEqual(
      await page.evaluate(() => window.cpMediaCspViolations),
      [],
    );
    await send.click();
    const voice = root
      .locator(".chatroom-message-row")
      .filter({ hasText: "Voice message" });
    await voice
      .getByRole("button", { name: "Load voice message", exact: true })
      .click();
    const player = voice.locator("audio");
    await player.waitFor();
    await player.evaluate((audio) => audio.play());
    await page.waitForFunction(() =>
      Array.from(
        document.querySelectorAll(".chatroom-media-content audio"),
      ).some((a) => a.currentTime > 0),
    );
    assert.deepEqual(
      await page.evaluate(() => window.cpMediaCspViolations),
      [],
    );
    assert.equal(stored.size, 3);
    assert.equal(await page.evaluate(() => window.cpMediaFixture.calls()), 3);
    assert.equal(requests.filter((r) => r.method === "POST").length, 3);
    const saved = await page.evaluate(() => window.cpMediaFixture.state());
    root = await mount(saved);
    await root.locator(".chatroom-media-content").first().waitFor();
    assert.equal(await root.locator(".chatroom-media-content").count(), 3);
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
    assert.deepEqual(errors, []);
    console.log("CP_CHATROOM_01E_MEDIA_BROWSER_PASS", width, theme);
    passed++;
    await page.close();
  }
  assert.equal(passed, 2);
} finally {
  await browser.close();
}
