/** Actual native Chatroom host, disposable contract transport. No remote writes. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright";

const paths = new Map([
  ["/frontend/chatroom-host.js", "frontend/chatroom-host.js"],
  ["/frontend/workspace-identity.js", "frontend/workspace-identity.js"],
  ...["js", "css"].map((ext) => [
    "/frontend/apps/Chatroom/ui/generated/chatroom-react-host." + ext,
    "frontend/apps/Chatroom/ui/generated/chatroom-react-host." + ext,
  ]),
]);
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/") {
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(
      '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><main id="host"></main></body></html>',
    );
  }
  const file = paths.get(path);
  if (!file) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, {
    "Content-Type": file.endsWith(".css")
      ? "text/css"
      : "application/javascript",
  });
  res.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const cases = [
  [1440, "light", true],
  [1440, "dark", true],
  [390, "light", true],
  [390, "dark", true],
  [390, "light", false],
];
try {
  for (const [width, theme, activated] of cases) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: width < 600,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
    await page.goto(origin);
    await page.evaluate(
      async ({ theme, activated }) => {
        document.documentElement.setAttribute("data-aps-monday-theme", theme);
        const { createChatroomHostSync } =
          await import("/frontend/chatroom-host.js");
        const workspaceId = "00000000-0000-4000-8000-000000000001";
        const conversationId = "30000000-0000-4000-8000-000000000001";
        const userId = "20000000-0000-4000-8000-000000000001";
        const peerId = "20000000-0000-4000-8000-000000000002";
        const timestamp = "2026-12-26T00:00:00Z";
        const make = (sequence, body, sender = peerId) => ({
          id: "40000000-0000-4000-8000-" + String(sequence).padStart(12, "0"),
          sequence,
          senderId: sender,
          senderName: sender === peerId ? "Fixture peer" : "Fixture actor",
          body,
          createdAt: timestamp,
          recipientCount: 1,
          deliveredCount: 1,
          readCount: 1,
          revision: 0,
          ...(activated ? { reply: null } : {}),
        });
        const messages = Array.from({ length: 80 }, (_, i) =>
          make(i + 1, "Fixture message " + (i + 1)),
        );
        const quote = (source) =>
          source.deletedAt
            ? {
                status: "deleted",
                messageId: source.id,
                sequence: source.sequence,
              }
            : {
                status: "available",
                messageId: source.id,
                sequence: source.sequence,
                senderName: source.senderName,
                body: source.body,
                truncated: false,
              };
        if (activated) messages[79].reply = quote(messages[0]);
        const participants = [
          { id: userId, name: "Fixture actor" },
          { id: peerId, name: "Fixture peer" },
        ].map((p) => ({
          ...p,
          lastReadSequence: 80,
          lastDeliveredSequence: 80,
        }));
        const calls = [],
          saved = new Map();
        let callback;
        const api = {
          async rpc(name, args) {
            calls.push({ name, args });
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
                      participants,
                      lastMessage: messages.at(-1),
                      lastMessageAt: timestamp,
                      createdAt: timestamp,
                      unreadCount: 0,
                      managementVersion: 1,
                      canManageMembers: false,
                      mediaSupported: false,
                      lastSequence: messages.length,
                    },
                  ],
                };
              case "chatroom_list_messages_v1": {
                const eligible = messages.filter(
                  (m) =>
                    args.p_before_sequence == null ||
                    m.sequence < args.p_before_sequence,
                );
                return {
                  workspaceId,
                  conversationId,
                  hasMore: eligible.length > args.p_limit,
                  messages: eligible.slice(-args.p_limit),
                };
              }
              case "chatroom_list_mentions_v1":
                return {
                  workspaceId,
                  conversationId,
                  hasMore: false,
                  mentions: [],
                };
              case "chatroom_mark_delivered_v1":
              case "chatroom_mark_read_v1":
                return {
                  conversationId,
                  lastReadSequence: messages.length,
                  lastDeliveredSequence: messages.length,
                };
              case "chatroom_send_message_v3": {
                if (!activated) throw Error("Unexpected inactive reply");
                const existing = saved.get(args.p_client_message_id);
                if (existing)
                  return {
                    message: existing,
                    replayed: true,
                    replyToMessageId: args.p_reply_to_message_id,
                  };
                const source = messages.find(
                  (m) => m.id === args.p_reply_to_message_id,
                );
                if (!source || source.deletedAt) throw Error("Invalid source");
                const message = make(messages.length + 1, args.p_body, userId);
                message.reply = quote(source);
                messages.push(message);
                saved.set(args.p_client_message_id, message);
                throw Error("Disposable lost confirmation");
              }
              default:
                throw Error("Unexpected fixture RPC " + name);
            }
          },
        };
        const auth = { isSignedIn: true, userId, token: async () => "fixture" };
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
            container: document.querySelector("#host"),
            auth,
            api,
            userId,
            workspaceId,
            realtime,
          }))
        )
          throw Error("mount failed");
        window.fixture = {
          calls,
          messages,
          saved,
          deleteSource() {
            messages[60].deletedAt = timestamp;
            messages[60].revision = 1;
            for (const message of messages)
              if (message.reply?.messageId === messages[60].id)
                message.reply = quote(messages[60]);
            callback?.({
              conversation_id: conversationId,
              kind: "message",
              sequence: 61,
            });
          },
        };
      },
      { theme, activated },
    );
    const root = page.locator("[data-chatroom-root]");
    await root.locator(".chatroom-conversation-row").waitFor();
    await root.locator(".chatroom-conversation-row").click();
    const input = root.getByRole("textbox", { name: "Message text" });
    await input.waitFor();
    const source = root
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText("Fixture message 61", { exact: true }) });
    await source.waitFor();
    if (!activated) {
      assert.equal(
        await root.getByRole("button", { name: "Reply to message" }).count(),
        0,
      );
      await page.close();
      continue;
    }
    // Source navigation beyond initial page loads only one existing window expansion.
    const oldQuote = root
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText("Fixture message 80", { exact: true }) })
      .getByRole("button", { name: "Go to original message" });
    const readsBefore = await page.evaluate(
      () =>
        window.fixture.calls.filter(
          (c) => c.name === "chatroom_list_messages_v1",
        ).length,
    );
    await oldQuote.click();
    await page.waitForFunction(
      () =>
        document.activeElement?.id ===
        "chatroom-message-40000000-0000-4000-8000-000000000001",
    );
    const readsAfter = await page.evaluate(
      () =>
        window.fixture.calls.filter(
          (c) => c.name === "chatroom_list_messages_v1",
        ).length,
    );
    assert.equal(readsAfter, readsBefore + 2);
    // Opening/cancelling a draft does not send or fetch; existing text remains.
    await input.fill("Existing draft");
    await source
      .getByRole("button", { name: "Reply to message", exact: true })
      .click();
    const draft = root.getByRole("group", { name: "Reply draft" });
    await draft.getByText("Fixture message 61", { exact: true }).waitFor();
    assert.equal(await input.inputValue(), "Existing draft");
    await draft
      .getByRole("button", { name: "Cancel reply", exact: true })
      .click();
    assert.equal(await input.inputValue(), "Existing draft");
    assert.equal(
      await page.evaluate(
        () =>
          window.fixture.calls.filter(
            (c) => c.name === "chatroom_list_messages_v1",
          ).length,
      ),
      readsAfter,
    );
    await input.fill("");
    await source
      .getByRole("button", { name: "Reply to message", exact: true })
      .click();
    await input.evaluate((element) => {
      window.samples = [];
      element.addEventListener("input", () => {
        const start = performance.now();
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            window.samples.push(performance.now() - start),
          ),
        );
      });
    });
    const body = "Physical quoted reply input";
    await input.pressSequentially(body, { delay: 20 });
    await page.waitForFunction(
      (count) => window.samples.length >= count,
      body.length,
    );
    const samples = await page.evaluate(() =>
      window.samples.slice().sort((a, b) => a - b),
    );
    const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
    assert.ok(p95 < 100, "Input p95 " + p95);
    assert.equal(
      await page.evaluate(
        () =>
          window.fixture.calls.filter(
            (c) => c.name === "chatroom_list_messages_v1",
          ).length,
      ),
      readsAfter,
    );
    await root
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await root
      .getByRole("alert")
      .getByText("Disposable lost confirmation", { exact: true })
      .waitFor();
    assert.equal(await input.inputValue(), body);
    await draft.getByText("Fixture message 61", { exact: true }).waitFor();
    await root
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    const savedRow = root
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText(body, { exact: true }) });
    await savedRow
      .getByRole("button", { name: "Go to original message" })
      .getByText("Fixture message 61", { exact: true })
      .waitFor();
    const evidence = await page.evaluate(() => ({
      calls: window.fixture.calls.filter(
        (c) => c.name === "chatroom_send_message_v3",
      ),
      saved: window.fixture.saved.size,
    }));
    assert.equal(evidence.calls.length, 2);
    assert.equal(evidence.saved, 1);
    assert.deepEqual(evidence.calls[0].args, evidence.calls[1].args);
    await savedRow
      .getByRole("button", { name: "Go to original message" })
      .click();
    await page.waitForFunction(
      () =>
        document.activeElement?.id ===
        "chatroom-message-40000000-0000-4000-8000-000000000061",
    );
    await page.evaluate(() => window.fixture.deleteSource());
    await savedRow
      .getByRole("button", { name: "Go to original message" })
      .getByText("Original message deleted", { exact: true })
      .waitFor();
    assert.equal(
      await savedRow.getByText("Fixture message 61", { exact: true }).count(),
      0,
    );
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "CP_CHATROOM_MESSENGER_REPLIES_BROWSER_PASS",
      JSON.stringify({
        width,
        theme,
        p95,
        readsForOlderJump: 2,
        uniqueWrites: evidence.saved,
      }),
    );
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
