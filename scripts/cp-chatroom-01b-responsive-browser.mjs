/** Synthetic browser regression against the packaged Chatroom host. No production RPCs. */
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(
  [
    "http://127.0.0.1:8791",
    "https://apsyntracrm.watchdog-521.workers.dev",
  ].includes(base),
);
const fixtureUrl = base + "/APSYNTRACRM/__cp_chatroom_responsive_fixture.html";
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css">' +
  "<style>#fixture{width:calc(100% - 340px);margin:auto}@media(max-width:768px){#fixture{width:calc(100% - 24px)}}</style>" +
  '</head><body><main id="fixture"></main></body></html>';
const widths = [1440, 1021, 1020, 820, 681, 680, 390];
const sections = ["Chats", "Contacts", "Stories"];
let browser;
let passed = 0;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(fixtureUrl, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: html }),
    );
    // The fixture uses only synthetic in-memory RPC responses.
    await page.route("**/rest/v1/**", (route) => {
      errors.push("Unexpected database request in synthetic fixture");
      return route.abort();
    });
    await page.goto(fixtureUrl);
    const ready = await page.evaluate(async () => {
      const { createChatroomHostSync } =
        await import("/APSYNTRACRM/frontend/chatroom-host.js");
      const workspaceId = "00000000-0000-4000-8000-000000000001";
      const userId = "20000000-0000-4000-8000-000000000001";
      const peerId = "20000000-0000-4000-8000-000000000002";
      const conversationId = "30000000-0000-4000-8000-000000000001";
      const timestamp = "2026-12-07T00:00:00Z";
      const message = {
        id: "40000000-0000-4000-8000-000000000001",
        sequence: 1,
        senderId: userId,
        senderName: "Fixture actor",
        body: "Synthetic responsive acceptance message",
        createdAt: timestamp,
        recipientCount: 1,
        deliveredCount: 1,
        readCount: 1,
      };
      const api = {
        async rpc(name) {
          switch (name) {
            case "chatroom_directory_v1":
              return {
                workspaceId,
                contacts: [
                  { id: userId, name: "Fixture actor", hasPersonnel: false },
                  { id: peerId, name: "Fixture peer", hasPersonnel: false },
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
                    createdAt: timestamp,
                    lastMessageAt: timestamp,
                    lastMessage: message,
                    unreadCount: 0,
                    participants: [
                      {
                        id: userId,
                        name: "Fixture actor",
                        lastReadSequence: 1,
                        lastDeliveredSequence: 1,
                      },
                      {
                        id: peerId,
                        name: "Fixture peer",
                        lastReadSequence: 1,
                        lastDeliveredSequence: 1,
                      },
                    ],
                  },
                ],
              };
            case "chatroom_list_messages_v1":
              return {
                workspaceId,
                conversationId,
                hasMore: false,
                messages: [message],
              };
            case "chatroom_mark_read_v1":
            case "chatroom_mark_delivered_v1":
              return {
                conversationId,
                lastDeliveredSequence: 1,
                lastReadSequence: 1,
              };
            default:
              throw new Error("Unexpected fixture RPC: " + name);
          }
        },
      };
      const sync = createChatroomHostSync();
      return sync({
        container: document.querySelector("#fixture"),
        auth: { isSignedIn: true, userId },
        api,
        userId,
        workspaceId,
      });
    });
    assert.equal(ready, true);
    const root = page.locator("[data-chatroom-root]");
    await root.locator(".chatroom-conversation-row").waitFor();
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) =>
          document.documentElement.setAttribute("data-aps-monday-theme", value),
        theme,
      );
      assert.equal(await root.locator('[aria-label="Calls"]').count(), 0);
      for (const section of sections) {
        const button = root.getByRole("button", { name: section, exact: true });
        assert.equal(
          await button.count(),
          1,
          width + "px " + section + " must have one visible accessible control",
        );
        await button.click();
        await page.waitForFunction(
          (expected) =>
            document.querySelector("[data-chatroom-root]")?.dataset
              .chatroomSection === expected,
          section.toLowerCase(),
        );
      }
      await root.getByRole("button", { name: "Chats", exact: true }).click();
      await root
        .locator(".chatroom-conversation-row")
        .filter({ hasText: "Fixture peer" })
        .click();
      await root
        .getByText("Synthetic responsive acceptance message", { exact: true })
        .last()
        .waitFor();
      await root
        .locator(".chatroom-read-receipt")
        .getByText("Read", { exact: true })
        .waitFor();
      assert.equal(
        await root.locator('[aria-label="Start voice call"]').count(),
        0,
      );
      assert.equal(await root.locator(".chatroom-call-panel").count(), 0);
      const composer = root.getByRole("textbox", { name: "Message text" });
      const send = root.getByRole("button", {
        name: "Send message",
        exact: true,
      });
      await composer.fill("Synthetic draft only");
      assert.equal(await send.isEnabled(), true);
      const geometry = await root.evaluate((element) => {
        const box = (selector) =>
          element.querySelector(selector).getBoundingClientRect();
        const nav = element.querySelector(".chatroom-mobile-nav");
        const thread = box(".chatroom-thread");
        const input = box(".chatroom-composer-input");
        const send = box(".chatroom-send-button");
        const bounds = element.getBoundingClientRect();
        const inside = (item) =>
          item.width > 0 &&
          item.height > 0 &&
          item.left >= bounds.left - 1 &&
          item.right <= bounds.right + 1 &&
          item.top >= bounds.top - 1 &&
          item.bottom <= bounds.bottom + 1;
        return {
          overflow: element.scrollWidth - element.clientWidth,
          colorScheme: getComputedStyle(element).colorScheme,
          composerContained: inside(input) && inside(send),
          navigationSeparate:
            getComputedStyle(nav).display === "none" ||
            thread.bottom <= nav.getBoundingClientRect().top + 1,
        };
      });
      assert.equal(geometry.overflow, 0);
      assert.equal(geometry.colorScheme, theme);
      assert.equal(geometry.composerContained, true);
      assert.equal(geometry.navigationSeparate, true);
      await root
        .getByRole("button", { name: "Conversation details", exact: true })
        .click();
      const details = root.locator(".chatroom-details");
      await details.waitFor();
      if (width <= 1020) {
        const detailBounds = await details.boundingBox();
        const navBounds = await root
          .locator(".chatroom-mobile-nav")
          .boundingBox();
        assert.ok(
          detailBounds &&
            navBounds &&
            detailBounds.y + detailBounds.height <= navBounds.y + 1,
          "Details must not cover responsive navigation",
        );
      }
      await root
        .getByRole("button", { name: "Close details", exact: true })
        .click();
      await root.getByRole("button", { name: "Chats", exact: true }).click();
      assert.equal(await root.locator('[role="alert"]').count(), 0);
      assert.deepEqual(errors, []);
      passed++;
      console.log(
        "CP_CHATROOM_RESPONSIVE_PASS",
        JSON.stringify({ width, theme, ...geometry }),
      );
    }
    await page.close();
  }
  assert.equal(passed, widths.length * 2);
  console.log("CP_CHATROOM_RESPONSIVE_MATRIX_PASS", passed);
} finally {
  await browser?.close();
}
