/** Synthetic management acceptance against the packaged or hosted Chatroom bundle. No live RPCs. */
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(
  [
    "http://127.0.0.1:8791",
    "https://apsyntracrm.watchdog-521.workers.dev",
  ].includes(base),
);
const url = base + "/APSYNTRACRM/__cp_chatroom_management_fixture.html";
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css">' +
  "<style>#fixture{width:calc(100% - 340px);margin:auto}@media(max-width:768px){#fixture{width:calc(100% - 24px)}}</style>" +
  '</head><body><main id="fixture"></main></body></html>';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
let passed = 0;
try {
  for (const [width, theme] of [
    [1440, "light"],
    [834, "dark"],
    [390, "dark"],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(url, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: html }),
    );
    await page.route("**/rest/v1/**", (route) => {
      errors.push("Unexpected live RPC");
      return route.abort();
    });
    await page.goto(url);
    await page.evaluate(async (theme) => {
      document.documentElement.setAttribute("data-aps-monday-theme", theme);
      const { createChatroomHostSync } =
        await import("/APSYNTRACRM/frontend/chatroom-host.js");
      const workspaceId = "00000000-0000-4000-8000-000000000001";
      const ids = Array.from(
        { length: 6 },
        (_, i) => `20000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      );
      const [userId, peerId, thirdId] = ids;
      const conversationId = "30000000-0000-4000-8000-000000000001";
      const timestamp = "2026-12-07T00:00:00Z";
      const names = [
        "Fixture actor",
        "Fixture peer",
        "Fixture third",
        "Fixture fourth",
        "Fixture fifth",
        "Fixture sixth",
      ];
      const contacts = ids.map((id, index) => ({
        id,
        name: names[index],
        hasPersonnel: false,
      }));
      let members = ids.slice(0, 3),
        hidden = false,
        owner = true,
        batchAddSupported = false,
        batchCalls = 0,
        failBatch = true,
        callback;
      const messages = Array.from({ length: 56 }, (_, index) => ({
        id: `40000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        sequence: index + 1,
        senderId: index === 1 ? peerId : userId,
        senderName: index === 1 ? names[1] : names[0],
        body: `Fixture message ${index + 1}`,
        createdAt: timestamp,
        recipientCount: 2,
        deliveredCount: 2,
        readCount: 2,
        revision: 0,
        editedAt: null,
        deletedAt: null,
      }));
      const response = { workspaceId, conversationId };
      function invalidate(sequence = 56) {
        callback?.({
          conversation_id: conversationId,
          kind: "message",
          sequence,
        });
      }
      const realtime = {
        subscribePrivateTopic(topic, handler) {
          callback = handler;
          return () => {
            callback = null;
          };
        },
      };
      const api = {
        async rpc(name, args) {
          switch (name) {
            case "chatroom_directory_v1":
              return { workspaceId, contacts };
            case "chatroom_list_conversations_v1":
              return {
                workspaceId,
                conversations: hidden
                  ? []
                  : [
                      {
                        id: conversationId,
                        kind: "group",
                        title: "Management fixture",
                        displayName: "Management fixture",
                        createdAt: timestamp,
                        lastMessageAt: timestamp,
                        lastMessage: messages.at(-1),
                        unreadCount: 0,
                        managementVersion: 1,
                        batchAddSupported,
                        canManageMembers: owner,
                        lastSequence: 56,
                        participants: members.map((id) => ({
                          id,
                          name: contacts.find((c) => c.id === id).name,
                          lastReadSequence: 56,
                          lastDeliveredSequence: 56,
                        })),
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
                ...response,
                hasMore: eligible.length > 50,
                messages: eligible.slice(-50).map((m) => ({ ...m })),
              };
            }
            case "chatroom_mark_read_v1":
            case "chatroom_mark_delivered_v1":
              return {
                conversationId,
                lastReadSequence: 56,
                lastDeliveredSequence: 56,
              };
            case "chatroom_edit_message_v1": {
              const m = messages.find((m) => m.id === args.p_message_id);
              if (
                m.senderId !== userId ||
                m.revision !== args.p_expected_revision
              )
                throw Error("Invalid fixture edit");
              Object.assign(m, {
                body: args.p_body,
                editedAt: timestamp,
                revision: m.revision + 1,
              });
              return { ...response, message: { ...m } };
            }
            case "chatroom_delete_message_v1": {
              const m = messages.find((m) => m.id === args.p_message_id);
              if (
                m.senderId !== userId ||
                m.revision !== args.p_expected_revision
              )
                throw Error("Invalid fixture delete");
              Object.assign(m, {
                body: "Message deleted",
                deletedAt: timestamp,
                revision: m.revision + 1,
              });
              return { ...response, message: { ...m } };
            }
            case "chatroom_add_group_members_v1": {
              if (!owner || !batchAddSupported)
                throw Error("Invalid fixture batch");
              batchCalls++;
              if (failBatch) {
                failBatch = false;
                throw Error("Fixture batch retry");
              }
              const addedParticipantIds = args.p_user_ids.filter(
                (id) => !members.includes(id),
              );
              const alreadyMemberIds = args.p_user_ids.filter((id) =>
                members.includes(id),
              );
              members = [...members, ...addedParticipantIds];
              return { ...response, addedParticipantIds, alreadyMemberIds };
            }
            case "chatroom_change_group_member_v1":
              if (!owner) throw Error("Invalid fixture membership change");
              members = args.p_add
                ? [...members, args.p_user_id]
                : members.filter((id) => id !== args.p_user_id);
              return {
                ...response,
                participantId: args.p_user_id,
                changed: true,
              };
            case "chatroom_delete_conversation_v1":
              if (args.p_expected_sequence !== 56)
                throw Error("Invalid fixture clear");
              hidden = true;
              return { ...response, deleted: true };
            default:
              throw Error("Unexpected fixture RPC: " + name);
          }
        },
      };
      window.cpChatroomFixture = {
        editOlder() {
          Object.assign(messages[1], {
            body: "Remote older edit",
            revision: 1,
            editedAt: timestamp,
          });
          invalidate(2);
        },
        enableBatch() {
          batchAddSupported = true;
          invalidate();
        },
        batchCalls() {
          return batchCalls;
        },
        owner(value) {
          owner = value;
          invalidate();
        },
        hide(value) {
          hidden = value;
          invalidate();
        },
      };
      const sync = createChatroomHostSync();
      if (
        !(await sync({
          container: document.querySelector("#fixture"),
          auth: { isSignedIn: true, userId },
          api,
          userId,
          workspaceId,
          realtime,
        }))
      )
        throw Error("Mount failed");
    }, theme);
    const root = page.locator("[data-chatroom-root]");
    await root.locator(".chatroom-conversation-row").waitFor();
    await root.locator(".chatroom-conversation-row").click();
    await root
      .getByText("Fixture message 56", { exact: true })
      .last()
      .waitFor();
    await root
      .getByRole("button", { name: "Load older messages", exact: true })
      .click();
    const first = root
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText("Fixture message 1", { exact: true }) });
    await first
      .getByRole("button", { name: "Edit message", exact: true })
      .click();
    const dialog = root.getByRole("dialog");
    await dialog
      .getByRole("textbox", { name: "Edited message text" })
      .fill("Edited old fixture message");
    await dialog
      .getByRole("button", { name: "Save edit", exact: true })
      .click();
    await root
      .getByText("Edited old fixture message", { exact: true })
      .waitFor();
    await dialog.waitFor({ state: "hidden" });
    const incoming = root
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText("Fixture message 2", { exact: true }) });
    assert.equal(
      await incoming
        .getByRole("button", { name: "Edit message", exact: true })
        .count(),
      0,
    );
    await page.evaluate(() => window.cpChatroomFixture.editOlder());
    await root.getByText("Remote older edit", { exact: true }).waitFor();
    const latest = root
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText("Fixture message 56", { exact: true }) });
    await latest
      .getByRole("button", { name: "Delete message", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Confirm deletion", exact: true })
      .click();
    await root.locator(".chatroom-message-text.is-deleted").waitFor();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await root
        .locator(".chatroom-message-row")
        .filter({ has: page.getByText("Message deleted", { exact: true }) })
        .getByRole("button", { name: "Edit message", exact: true })
        .count(),
      0,
    );
    await root
      .getByRole("button", { name: "Conversation details", exact: true })
      .click();
    const details = root.locator(".chatroom-details");
    await details.getByText("Participants (3)", { exact: true }).waitFor();
    await details
      .getByRole("button", { name: "Add participants", exact: true })
      .click();
    await dialog
      .getByRole("combobox", { name: "Participant to add" })
      .selectOption({ label: "Fixture fourth" });
    await dialog
      .getByRole("button", { name: "Add participant", exact: true })
      .click();
    await details.getByText("Participants (4)", { exact: true }).waitFor();
    await dialog.waitFor({ state: "hidden" });
    await details
      .getByRole("button", { name: "Remove Fixture third", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Remove participant", exact: true })
      .click();
    await details.getByText("Participants (3)", { exact: true }).waitFor();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await details.getByText("Fixture third", { exact: true }).count(),
      0,
    );
    await page.evaluate(() => window.cpChatroomFixture.enableBatch());
    await details
      .getByRole("button", { name: "Add participants", exact: true })
      .click();
    const search = dialog.getByRole("searchbox", {
      name: "Search participants",
    });
    await search.waitFor();
    const geometry = await dialog.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return {
        width: Math.round(box.width),
        fits: box.left >= 0 && box.right <= innerWidth + 1 &&
          element.scrollWidth <= element.clientWidth + 1,
      };
    });
    assert.equal(geometry.fits, true, "participant dialog exceeds viewport at " + width);
    if (width === 1440) assert.equal(geometry.width, 704, "participant dialog should use its expanded width");

    assert.equal(
      await dialog
        .getByRole("checkbox", { name: "Fixture actor", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await dialog
        .getByRole("button", { name: "Add 0 participants", exact: true })
        .isDisabled(),
      true,
    );
    await search.fill("fifth");
    await dialog
      .getByRole("checkbox", { name: "Fixture fifth", exact: true })
      .check();
    await dialog
      .getByRole("button", { name: "Clear selection", exact: true })
      .click();
    assert.equal(
      await dialog
        .getByRole("checkbox", { name: "Fixture fifth", exact: true })
        .isChecked(),
      false,
    );
    await dialog
      .getByRole("checkbox", { name: "Fixture fifth", exact: true })
      .check();
    await search.fill("sixth");
    await dialog
      .getByRole("button", { name: "Select visible", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Add 2 participants", exact: true })
      .click();
    await dialog.getByRole("alert").waitFor();
    await dialog
      .getByRole("button", { name: "Add 2 participants", exact: true })
      .click();
    await details.getByText("Participants (5)", { exact: true }).waitFor();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() => window.cpChatroomFixture.batchCalls()),
      2,
    );
    await details.getByText("Fixture fifth", { exact: true }).waitFor();
    await details.getByText("Fixture sixth", { exact: true }).waitFor();
    console.log("CP_CHATROOM_01D_BATCH_BROWSER_PASS", width, theme);
    await page.evaluate(() => window.cpChatroomFixture.owner(false));
    await details
      .getByRole("button", { name: "Add participants", exact: true })
      .waitFor({ state: "hidden" });
    await page.evaluate(() => window.cpChatroomFixture.hide(true));
    await root.locator(".chatroom-details").waitFor({ state: "hidden" });
    await root
      .getByRole("textbox", { name: "Message text" })
      .waitFor({ state: "hidden" });
    await page.evaluate(() => window.cpChatroomFixture.hide(false));
    await root.locator(".chatroom-conversation-row").waitFor();
    await root.locator(".chatroom-conversation-row").click();
    await root
      .getByRole("button", { name: "Conversation details", exact: true })
      .click();
    await details
      .getByRole("button", { name: "Delete conversation for me", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Confirm deletion", exact: true })
      .click();
    await root
      .locator(".chatroom-conversation-row")
      .waitFor({ state: "hidden" });
    await dialog.waitFor({ state: "hidden" });
    await root
      .getByRole("textbox", { name: "Message text" })
      .waitFor({ state: "hidden" });
    assert.equal(await root.locator('[role="alert"]').count(), 0);
    assert.deepEqual(errors, []);
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
    console.log(
      "CP_CHATROOM_01C_BROWSER_PASS",
      JSON.stringify({
        width,
        theme,
        edit: true,
        deleteMessage: true,
        olderRealtime: true,
        add: true,
        remove: true,
        externalRemoval: true,
        deleteConversation: true,
      }),
    );
    passed++;
    await page.close();
  }
  assert.equal(passed, 3);
  console.log("CP_CHATROOM_01C_BROWSER_MATRIX_PASS", passed);
} finally {
  await browser.close();
}
