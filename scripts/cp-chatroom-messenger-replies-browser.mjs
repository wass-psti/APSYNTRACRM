/** Actual native Chatroom host, disposable contract transport. No remote writes. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright";

const paths = new Map([
  ["/frontend/chatroom-host.js", "frontend/chatroom-host.js"],
  [
    "/frontend/board/presentation/loading.js",
    "frontend/board/presentation/loading.js",
  ],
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
          ...(activated
            ? {
                reply: null,
                reactionState: { version: 0, entries: [] },
                forwarded: false,
              }
            : {}),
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
        let callback,
          archived = false,
          archiveVersion = 0,
          muteUntil = null,
          manualUnread = false,
          preferenceVersion = 0;
        const api = {
          async rpc(name, args) {
            calls.push({ name, args });
            switch (name) {
              case "chatroom_directory_v1":
                return {
                  workspaceId,
                  contacts: [
                    ...participants.map((p) => ({
                      id: p.id,
                      name: p.name,
                      hasPersonnel: false,
                    })),
                    {
                      id: "20000000-0000-4000-8000-000000000099",
                      name: "A very long recipient name with many words",
                      hasPersonnel: true,
                      isHead: false,
                      departmentName: "LongDepartmentWithoutSpaces".repeat(4),
                      employeeId: "LongIdentifier".repeat(4),
                      company: "Fixture company",
                    },
                  ],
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
                      ...(activated
                        ? {
                            archived,
                            archiveVersion,
                            muteUntil,
                            manualUnread,
                            preferenceVersion,
                          }
                        : {}),
                    },
                  ],
                };
              case "chatroom_set_archived_v1":
                if (!activated) throw Error("Inactive archive");
                if (args.p_archived !== archived) {
                  if (args.p_expected_version !== archiveVersion)
                    throw Error("Stale archive");
                  archived = args.p_archived;
                  archiveVersion++;
                }
                return {
                  workspaceId,
                  conversationId,
                  archived,
                  archiveVersion,
                  changed: true,
                };
              case "chatroom_set_preference_v1": {
                if (!activated || args.p_expected_version !== preferenceVersion)
                  throw Error("Stale preferences");
                if (args.p_action === "mute")
                  muteUntil =
                    args.p_mute_minutes === -1
                      ? "forever"
                      : args.p_mute_minutes === 0
                        ? null
                        : new Date(
                            Date.now() + args.p_mute_minutes * 60000,
                          ).toISOString();
                else manualUnread = args.p_manual_unread;
                return {
                  workspaceId,
                  conversationId,
                  muteUntil,
                  manualUnread,
                  preferenceVersion: ++preferenceVersion,
                  changed: true,
                };
              }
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
              case "chatroom_set_reaction_v1": {
                const message = messages.find(
                  (m) => m.id === args.p_message_id,
                );
                const entries = message.reactionState.entries.filter(
                  (entry) => entry.userId !== userId,
                );
                if (args.p_reaction)
                  entries.push({
                    userId,
                    name: "Fixture actor",
                    reaction: args.p_reaction,
                  });
                message.reactionState = {
                  version: message.reactionState.version + 1,
                  entries,
                };
                return {
                  workspaceId,
                  conversationId,
                  messageId: message.id,
                  sequence: message.sequence,
                  reactionState: message.reactionState,
                  changed: true,
                };
              }
              case "chatroom_read_reactions_v1":
                return {
                  workspaceId,
                  conversationId,
                  items: messages
                    .filter((m) => args.p_sequences.includes(m.sequence))
                    .map((m) => ({
                      messageId: m.id,
                      sequence: m.sequence,
                      reactionState: m.reactionState,
                    })),
                };
              case "chatroom_forward_message_v1": {
                const existing = saved.get(args.p_client_message_id);
                if (existing) return { message: existing, replayed: true };
                const source = messages.find(
                  (m) => m.id === args.p_source_message_id,
                );
                if (!source || source.deletedAt)
                  throw Error("Source unavailable");
                const message = make(messages.length + 1, source.body, userId);
                message.forwarded = true;
                saved.set(args.p_client_message_id, message);
                messages.push(message);
                throw Error("Disposable lost forward confirmation");
              }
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
          deliverReactionBurst() {
            for (const message of [messages[60], messages[61]]) {
              message.reactionState = {
                version: message.reactionState.version + 1,
                entries: [
                  ...message.reactionState.entries,
                  { userId: peerId, name: "Fixture peer", reaction: "wow" },
                ],
              };
              callback?.({
                conversation_id: conversationId,
                kind: "reaction",
                sequence: message.sequence,
              });
            }
          },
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
      assert.equal(
        await root.getByRole("button", { name: "React to message" }).count(),
        0,
      );
      assert.equal(
        await root
          .getByRole("button", { name: "Forward message", exact: true })
          .count(),
        0,
      );
      assert.equal(await root.locator(".chatroom-archive-action").count(), 0);
      assert.equal(
        await root.getByRole("tab", { name: "Archived", exact: true }).count(),
        0,
      );
      await page.close();
      continue;
    }
    // Reaction-only UI is independent of the ordinary history/receipt flow.
    await page.waitForFunction(() =>
      window.fixture.calls.some((c) => c.name === "chatroom_mark_read_v1"),
    );
    // The initial signed read receipt must finish before testing an unchanged
    // wake burst. Read advances delivered and read together on this contract.
    await page.waitForFunction(
      () =>
        window.fixture.calls.filter(
          (c) => c.name === "chatroom_list_conversations_v1",
        ).length >= 2,
    );
    const wakeStart = await page.evaluate(() => window.fixture.calls.length);
    await page.evaluate(() => {
      window.dispatchEvent(new Event("offline"));
      for (let i = 0; i < 20; i++) {
        window.dispatchEvent(new Event("online"));
        window.dispatchEvent(new Event("focus"));
        document.dispatchEvent(new Event("visibilitychange"));
      }
    });
    await page.waitForFunction(
      (start) =>
        window.fixture.calls
          .slice(start)
          .some((c) => c.name === "chatroom_list_messages_v1"),
      wakeStart,
    );
    await page.waitForTimeout(150);
    const wakeCalls = await page.evaluate(
      (start) => window.fixture.calls.slice(start).map((c) => c.name),
      wakeStart,
    );
    assert.equal(
      wakeCalls.filter((name) => name === "chatroom_list_conversations_v1")
        .length,
      1,
    );
    assert.equal(
      wakeCalls.filter((name) => name === "chatroom_list_messages_v1").length,
      1,
    );
    assert.equal(
      wakeCalls.filter((name) =>
        ["chatroom_mark_read_v1", "chatroom_mark_delivered_v1"].includes(name),
      ).length,
      0,
    );
    console.log(
      "CHATROOM_REFRESH_BURST_PASS",
      JSON.stringify({
        theme,
        wakeEvents: 60,
        conversations: 1,
        historyReads: 1,
        duplicateReceipts: 0,
      }),
    );
    const react = source.getByRole("button", { name: "React to message" });
    const baseline = await page.evaluate(() => window.fixture.calls.length);
    await react.click();
    await source.getByRole("button", { name: "Love", exact: true }).click();
    await source
      .getByRole("button", { name: "View 1 message reactions" })
      .waitFor();
    assert.deepEqual(
      await page.evaluate(
        (start) => window.fixture.calls.slice(start).map((c) => c.name),
        baseline,
      ),
      ["chatroom_set_reaction_v1"],
    );
    const burstStart = await page.evaluate(() => window.fixture.calls.length);
    await page.evaluate(() => window.fixture.deliverReactionBurst());
    await source
      .getByRole("button", { name: "View 2 message reactions" })
      .waitFor();
    const burst = await page.evaluate(
      (start) => window.fixture.calls.slice(start),
      burstStart,
    );
    assert.equal(burst.length, 1);
    assert.equal(burst[0].name, "chatroom_read_reactions_v1");
    assert.deepEqual(burst[0].args.p_sequences, [61, 62]);
    await source
      .getByRole("button", { name: "View 2 message reactions" })
      .click();
    await source
      .getByRole("group", { name: "People who reacted" })
      .getByText("Fixture peer", { exact: true })
      .waitFor();
    await source
      .getByRole("button", { name: "View 2 message reactions" })
      .click();
    if (width < 600) {
      // Exercise the touch hold path without introducing a native OS gesture dependency.
      const message = source.locator(".chatroom-message-text");
      await message.dispatchEvent("pointerdown", {
        pointerType: "touch",
        clientX: 20,
        clientY: 20,
      });
      await source.getByRole("group", { name: "Choose reaction" }).waitFor();
      await message.dispatchEvent("pointerup", {
        pointerType: "touch",
        clientX: 20,
        clientY: 20,
      });
    } else await react.click();
    assert.equal(
      await source
        .getByRole("button", { name: "Love", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await source.getByRole("button", { name: "Love", exact: true }).click();
    await source
      .getByRole("button", { name: "View 1 message reactions" })
      .waitFor();
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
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
    // Forward a quoted reply without its source-only quote or reaction state.
    const forwardStart = await page.evaluate(() => window.fixture.calls.length);
    await input.fill("Unsent draft");
    await savedRow
      .getByRole("button", { name: "Forward message", exact: true })
      .click();
    const forwardDialog = root.getByRole("dialog", { name: "Forward message" });
    assert.equal(
      await forwardDialog.evaluate(
        (element) => element.scrollWidth - element.clientWidth,
      ),
      0,
    );
    for (const label of ["Cancel", "Close forward dialog"]) {
      const button = forwardDialog.getByRole("button", {
        name: label,
        exact: true,
      });
      const metrics = await button.evaluate((el) => ({
        height: el.getBoundingClientRect().height,
        minHeight: getComputedStyle(el).minHeight,
        width: el.getBoundingClientRect().width,
      }));
      assert.ok(
        metrics.height >= 44 && metrics.width >= 44,
        JSON.stringify(metrics),
      );
    }
    await forwardDialog
      .getByRole("searchbox", { name: "Search people and groups" })
      .fill("Fixture peer");
    assert.equal(
      await forwardDialog.locator("[data-forward-target]").count(),
      1,
    );
    await forwardDialog.getByRole("checkbox").check();
    assert.ok(
      (await forwardDialog
        .getByRole("button", { name: "Forward (1)", exact: true })
        .evaluate((el) => el.getBoundingClientRect().height)) >= 44,
    );
    await forwardDialog
      .getByRole("button", { name: "Forward (1)", exact: true })
      .click();
    await forwardDialog
      .getByText("Disposable lost forward confirmation", { exact: true })
      .waitFor();
    await forwardDialog
      .getByRole("button", { name: "Retry selected", exact: true })
      .click();
    await forwardDialog
      .getByText("Forwarded to 1 chat.", { exact: true })
      .waitFor();
    await forwardDialog
      .getByRole("button", { name: "Done", exact: true })
      .click();
    assert.equal(await input.inputValue(), "Unsent draft");
    const fw = await page.evaluate(
      (start) =>
        window.fixture.calls
          .slice(start)
          .filter((c) => c.name === "chatroom_forward_message_v1"),
      forwardStart,
    );
    assert.equal(fw.length, 2);
    assert.deepEqual(fw[0].args, fw[1].args);
    await root
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText("Forwarded", { exact: true }) })
      .waitFor();
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
    // Archive from the list, restore on the same screen; no history reads.
    if (width < 600)
      await root
        .getByRole("button", { name: "Back to conversations", exact: true })
        .click();
    const archive = root.getByRole("button", {
      name: "Archive conversation: Fixture peer",
      exact: true,
    });
    const geometry = await archive.evaluate((el) => ({
      width: el.getBoundingClientRect().width,
      height: el.getBoundingClientRect().height,
    }));
    assert.ok(
      geometry.width >= 44 && geometry.height >= 44,
      JSON.stringify(geometry),
    );
    const archiveStart = await page.evaluate(() => window.fixture.calls.length);
    await archive.click();
    await root
      .getByRole("status")
      .filter({ hasText: "Conversation archived." })
      .waitFor();
    await root
      .locator(".chatroom-conversation-row")
      .waitFor({ state: "hidden" });
    await root.getByRole("tab", { name: "Archived", exact: true }).click();
    await root
      .getByRole("heading", { name: "Archived Chats", exact: true })
      .waitFor();
    await root.locator(".chatroom-conversation-row").waitFor();
    await root
      .getByRole("button", {
        name: "Restore conversation: Fixture peer",
        exact: true,
      })
      .click();
    await root
      .getByRole("status")
      .filter({ hasText: "Conversation restored." })
      .waitFor();
    await root.getByRole("tab", { name: "All", exact: true }).click();
    await root.locator(".chatroom-conversation-row").waitFor();
    const archiveCalls = await page.evaluate(
      (start) => window.fixture.calls.slice(start).map((x) => x.name),
      archiveStart,
    );
    assert.equal(
      archiveCalls.filter((n) => n === "chatroom_set_archived_v1").length,
      2,
    );
    assert.equal(
      archiveCalls.filter((n) => n === "chatroom_list_messages_v1").length,
      0,
    );
    const options = root.getByRole("button", {
      name: "Conversation options: Fixture peer",
      exact: true,
    });
    const optionRect = await options.boundingBox();
    assert.ok(optionRect.width >= 44 && optionRect.height >= 44);
    const preferenceStart = await page.evaluate(
      () => window.fixture.calls.length,
    );
    await options.click();
    const dialog = page.getByRole("dialog", { name: "Conversation options" });
    await dialog
      .getByRole("button", { name: "15 minutes", exact: true })
      .click();
    await dialog.waitFor({ state: "hidden" });
    await root.locator(".chatroom-muted-icon").waitFor();
    await options.click();
    await dialog
      .getByRole("button", { name: "Mark as unread", exact: true })
      .click();
    await root.locator(".chatroom-manual-unread").waitFor();
    await root.getByRole("tab", { name: "Unread", exact: true }).click();
    await options.waitFor();
    await options.click();
    await dialog
      .getByRole("button", { name: "Unmute notifications", exact: true })
      .click();
    await root.locator(".chatroom-muted-icon").waitFor({ state: "hidden" });
    await options.click();
    await dialog
      .getByRole("button", { name: "Clear unread reminder", exact: true })
      .click();
    await options.waitFor({ state: "hidden" });
    await root.getByRole("tab", { name: "All", exact: true }).click();
    const preferences = await page.evaluate(
      (start) => window.fixture.calls.slice(start).map((c) => c.name),
      preferenceStart,
    );
    assert.equal(
      preferences.filter((n) => n === "chatroom_set_preference_v1").length,
      4,
    );
    assert.equal(
      preferences.filter((n) => n === "chatroom_list_messages_v1").length,
      0,
    );
    console.log(
      "CP_CHATROOM_PREFERENCES_BROWSER_PASS",
      JSON.stringify({ width, theme, actions: 4, noHistoryReads: true }),
    );
    if (width >= 600) assert.equal(await input.inputValue(), "Unsent draft");
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "CP_CHATROOM_ARCHIVE_BROWSER_PASS",
      JSON.stringify({ width, theme, geometry, writes: 2, historyReads: 0 }),
    );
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
