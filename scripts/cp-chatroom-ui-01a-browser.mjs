// Actual bundled Chatroom, synthetic local data. --hosted downloads only the
// public static assets below and checks their content before executing them.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const hosted = process.argv.includes("--hosted");
const base =
  (hosted
    ? "https://apsyntracrm.watchdog-521.workers.dev"
    : "http://localhost") + "/APSYNTRACRM/";
const fixture = base + "fixture.html";
const generated = "frontend/apps/Chatroom/ui/generated/chatroom-react-host.";
const assets = [
  "frontend/chatroom-host.js",
  "frontend/board/presentation/loading.js",
  "frontend/workspace-identity.js",
  "frontend/apsyntra-styles.bundle.css",
  generated + "js",
  generated + "css",
];
const digest = (body) => createHash("sha256").update(body).digest("hex");
const verified = new Map();
const html =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="frontend/apsyntra-styles.bundle.css"><style>body{margin:0}#chatroom-native-host{width:calc(100% - 284px);margin:24px auto}@media(max-width:1020px){#chatroom-native-host{width:calc(100% - 24px);margin:12px auto}}</style><body><main id="chatroom-native-host"></main></body></html>';

async function mountFixture(theme) {
  document.documentElement.dataset.apsMondayTheme = theme;
  const { createChatroomHostSync } =
    await import("./frontend/chatroom-host.js");
  const id = (kind, index) =>
    kind + "0000000-0000-4000-8000-" + String(index).padStart(12, "0");
  const workspaceId = id(0, 1),
    userId = id(2, 1),
    conversationId = id(3, 1);
  const contacts = [
    "Sam Cruz",
    "Maya Santos",
    "Luis Garcia",
    "Ella Torres",
    "Paolo Diaz",
    "Bea Lim",
    "Nico VandenBerghDelaCruzMontenegroSantosVillanueva-Ramos",
  ].map((name, i) => ({
    id: id(2, i + 1),
    name,
    hasPersonnel: true,
    isHead: false,
    departmentName:
      i === 6
        ? "ManufacturingEngineeringAndCommissioningPMO"
        : ["Operations", "Design", "Sales"][i % 3],
    position: ["Project manager", "Designer", "Account lead"][i % 3],
  }));
  const timestamps = (i) =>
    new Date(Date.UTC(2026, 11, 14, 1, 10 + i)).toISOString();
  const messages = [
    [1, "Good morning! The revised floor plan is in the project folder."],
    [2, "I checked the quantities against the latest estimate."],
    [0, "Thanks. Can we walk through the remaining items at 11?"],
    [1, "That works for me. I’ll bring the updated drawings."],
    [0, "Great, see you in the meeting room."],
  ].map(([person, body], i) => ({
    id: id(4, i + 1),
    senderId: contacts[person].id,
    senderName: contacts[person].name,
    body,
    sequence: i + 1,
    createdAt: timestamps(i),
    recipientCount: 2,
    deliveredCount: 2,
    readCount: 2,
    revision: 0,
  }));
  const conversations = [
    "Project coordination",
    "Maya Santos",
    "Luis Garcia",
    "Operations team",
    "Ella Torres",
    "Paolo Diaz",
  ].map((name, i) => {
    const group = i === 0 || i === 3;
    const lastMessage = i
      ? {
          ...messages[0],
          id: id(5, i),
          body: [
            "",
            "I sent the new layout.",
            "The supplier confirmed delivery.",
            "Schedule for this week",
            "Ready for review",
            "See you tomorrow.",
          ][i],
          sequence: 1,
          createdAt: timestamps(-i * 3),
          recipientCount: group ? 2 : 1,
          deliveredCount: 1,
          readCount: 0,
        }
      : messages.at(-1);
    const participants = group
      ? [0, i || 1, i ? 6 : 2]
      : [0, i > 3 ? i - 1 : i];
    if (i) {
      lastMessage.senderId = contacts[participants[1]].id;
      lastMessage.senderName = contacts[participants[1]].name;
    }
    return {
      id: id(3, i + 1),
      kind: group ? "group" : "direct",
      displayName: name,
      title: group ? name : null,
      lastMessage,
      createdAt: timestamps(-120),
      lastMessageAt: lastMessage.createdAt,
      unreadCount: i === 1 || i === 3 ? 1 : 0,
      lastSequence: lastMessage.sequence,
      managementVersion: 1,
      mediaSupported: true,
      canManageMembers: group,
      participants: participants.map((index) => ({
        id: contacts[index].id,
        name: contacts[index].name,
        lastReadSequence: i ? 0 : 5,
        lastDeliveredSequence: lastMessage.sequence,
      })),
    };
  });
  window.proof = { sent: [], unexpected: [] };
  const api = {
    async rpc(name, args) {
      switch (name) {
        case "chatroom_directory_v1":
          return { workspaceId, contacts };
        case "chatroom_list_conversations_v1":
          return structuredClone({ workspaceId, conversations });
        case "chatroom_list_mentions_v1":
          return {
            workspaceId,
            conversationId: args.p_conversation_id,
            mentions:
              args.p_conversation_id === id(3, 4)
                ? [{ messageId: id(5, 3), sequence: 1, introducedRevision: 0 }]
                : [],
            hasMore: false,
          };
        case "chatroom_list_messages_v1":
          return structuredClone({
            workspaceId,
            conversationId,
            hasMore: false,
            messages,
          });
        case "chatroom_mark_read_v1":
        case "chatroom_mark_delivered_v1":
          return {
            conversationId: args.p_conversation_id,
            lastReadSequence: messages.length,
            lastDeliveredSequence: messages.length,
          };
        case "chatroom_send_message_v1": {
          if (
            args.p_conversation_id !== conversationId ||
            args.p_workspace_id !== workspaceId
          )
            throw Error("Wrong send target");
          window.proof.sent.push(args.p_body);
          const next = {
            ...messages.at(-1),
            id: id(4, 6),
            sequence: 6,
            createdAt: timestamps(5),
            body: args.p_body,
            readCount: 0,
            deliveredCount: 0,
          };
          messages.push(next);
          Object.assign(conversations[0], {
            lastMessage: next,
            lastSequence: 6,
            lastMessageAt: next.createdAt,
          });
          return { message: next, replayed: false };
        }
        default:
          window.proof.unexpected.push(name);
          throw Error("Unexpected fixture RPC " + name);
      }
    },
  };
  return createChatroomHostSync()({
    container: document.querySelector("main"),
    auth: { isSignedIn: true, userId },
    api,
    userId,
    workspaceId,
  });
}

async function typingProbe(page, input) {
  await input.focus();
  await page.evaluate(() => {
    const previous = Intl.DateTimeFormat;
    const nodes = [...document.querySelectorAll(".chatroom-message-row")];
    let created = 0;
    Intl.DateTimeFormat = new Proxy(previous, {
      construct(target, args) {
        created++;
        return Reflect.construct(target, args);
      },
    });
    window.finishProbe = () => {
      Intl.DateTimeFormat = previous;
      return {
        dateFormatters: created,
        retained: nodes.filter((n) => n.isConnected).length,
      };
    };
  });
  await input.pressSequentially("Looks good");
  assert.equal(await input.inputValue(), "Looks good");
  const metrics = await page.evaluate(() => window.finishProbe());
  assert.equal(metrics.retained, 5);
  assert.equal(metrics.dateFormatters, 0);
  return metrics;
}

async function exercise(browser, width, theme) {
  const page = await browser.newPage({
    viewport: { width, height: width < 500 ? 844 : 900 },
    locale: "en-US",
    timezoneId: "Asia/Manila",
    serviceWorkers: "block",
    reducedMotion: width === 768 ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = req.url();
    if (url === fixture)
      return route.fulfill({ contentType: "text/html", body: html });
    const path = url.split("?")[0].slice(base.length);
    if (
      req.method() !== "GET" ||
      !url.startsWith(base) ||
      !assets.includes(path)
    ) {
      errors.push("Non-fixture request blocked");
      return route.abort();
    }
    if (!verified.has(path)) {
      const expected = readFileSync(path);
      if (hosted) {
        const response = await route.fetch({ maxRedirects: 0, timeout: 30000 });
        assert.ok(response.ok(), path);
        const body = await response.body();
        assert.equal(
          digest(body),
          digest(expected),
          path + " differs from package",
        );
        verified.set(path, body);
      } else verified.set(path, expected);
    }
    return route.fulfill({
      body: verified.get(path),
      contentType: path.endsWith(".css") ? "text/css" : "text/javascript",
    });
  });
  await page.goto(fixture);
  assert.equal(await page.evaluate(mountFixture, theme), true);
  const root = page.locator("[data-chatroom-root]");
  const rows = root.locator(".chatroom-conversation-row");
  const button = (name) => root.getByRole("button", { name, exact: true });
  const capture = async (name) => {
    if (process.env.CAPTURE)
      await root.screenshot({
        animations: "disabled",
        path: join(
          process.env.CAPTURE,
          name + "-" + width + "-" + theme + ".png",
        ),
      });
  };
  const tab = (name) => root.getByRole("tab", { name: new RegExp(name, "i") });
  const expectRows = async (count) => {
    await page.waitForFunction(
      (n) =>
        document.querySelectorAll(".chatroom-conversation-row").length === n,
      count,
    );
  };
  await expectRows(6);
  await tab("Mentions").waitFor();
  await capture("inbox");
  await tab("All").press("ArrowRight");
  assert.equal(await tab("Unread").getAttribute("aria-selected"), "true");
  await expectRows(2);
  await tab("Groups").click();
  await expectRows(2);
  await tab("Mentions").click();
  await expectRows(1);
  assert.ok(
    await rows
      .first()
      .getByText("Operations team", { exact: false })
      .isVisible(),
  );
  await tab("All").click();
  const search = root.getByRole("searchbox", { name: "Search conversations" });
  await search.fill("Paolo");
  await expectRows(1);
  await search.fill("");
  await expectRows(6);
  await button("Create group conversation").click();
  await root.getByRole("dialog").waitFor();
  await capture("group");
  const people = root.getByRole("searchbox", { name: "Filter participants" });
  await people.fill("VandenBergh");
  const contact = root.locator(".chatroom-group-contact-option");
  await contact.waitFor();
  const geometry = await contact.evaluate((row) => {
    const list = row.parentElement;
    const clip = list.getBoundingClientRect();
    const check = row.querySelector("input").getBoundingClientRect();
    const text = [...row.querySelectorAll("strong, small")].flatMap(
      (element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()];
      },
    );
    return {
      listWidth: list.clientWidth,
      listScrollWidth: list.scrollWidth,
      rightOverflow: Math.max(...text.map((box) => box.right)) - clip.right,
      checkboxInside: check.left >= clip.left && check.right <= clip.right,
    };
  });
  await capture("group-long-contact");
  assert.ok(
    geometry.checkboxInside &&
      geometry.listScrollWidth <= geometry.listWidth + 1 &&
      geometry.rightOverflow <= 1,
    "Long directory label fits without horizontal scrolling: " +
      JSON.stringify({ width, theme, geometry }),
  );
  await root.getByRole("checkbox").press("Space");
  assert.equal(await root.getByRole("checkbox").isChecked(), true);
  await root.getByRole("checkbox").press("Space");
  assert.equal(await root.getByRole("checkbox").isChecked(), false);
  if (width <= 390) {
    const viewport = page.viewportSize();
    await page.setViewportSize({ width, height: 420 });
    const groupDialog = root.getByRole("dialog", {
      name: "New group conversation",
    });
    const short = await groupDialog.evaluate((dialog) => {
      window.scrollTo(0, 0);
      dialog.scrollTop = 0;
      const panel = dialog.getBoundingClientRect();
      const close = dialog
        .querySelector(".chatroom-group-dialog-header button")
        .getBoundingClientRect();
      return {
        top: panel.top,
        bottom: panel.bottom,
        closeTop: close.top,
        closeBottom: close.bottom,
        viewport: innerHeight,
        scroll: dialog.scrollHeight,
        area: dialog.clientHeight,
      };
    });
    if (process.env.CAPTURE)
      await page.screenshot({
        path: join(
          process.env.CAPTURE,
          "group-short-" + width + "-" + theme + ".png",
        ),
      });
    assert.ok(
      short.top >= 0 &&
        short.bottom <= short.viewport + 1 &&
        short.closeTop >= 0 &&
        short.closeBottom <= short.viewport + 1,
      "Group dialog and Close remain inside a short mobile viewport: " +
        JSON.stringify({ width, theme, short }),
    );
    await groupDialog.evaluate((dialog) => {
      dialog.scrollTop = dialog.scrollHeight;
    });
    assert.ok(
      await groupDialog
        .locator(".chatroom-group-dialog-actions")
        .evaluate((actions) => {
          const rect = actions.getBoundingClientRect();
          const dialog = actions.closest(".chatroom-group-dialog");
          const panel = dialog.getBoundingClientRect();
          return (
            rect.top >= panel.top - 1 &&
            rect.bottom <= panel.bottom + 1 &&
            rect.top >= 0 &&
            rect.bottom <= innerHeight + 1 &&
            window.scrollY === 0
          );
        }),
      "Group actions reachable without scrolling the outer CRM page",
    );
    await page.setViewportSize(viewport);
  }
  await people.fill("Maya");
  await root.getByRole("checkbox").check();
  const backdrop = root.locator(".chatroom-group-dialog-backdrop");
  const outside = await backdrop.evaluate((el) => {
    const rect = el.getBoundingClientRect(),
      tree = el.getRootNode();
    for (
      let y = Math.max(1, Math.ceil(rect.top) + 1);
      y < Math.min(innerHeight, rect.bottom);
      y += 4
    )
      for (
        let x = Math.max(1, Math.ceil(rect.left) + 1);
        x < Math.min(innerWidth, rect.right);
        x += 4
      )
        if (tree.elementFromPoint(x, y) === el) return { x, y };
    return null;
  });
  if (outside) await page.mouse.click(outside.x, outside.y);
  else {
    await backdrop.dispatchEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
    });
    await backdrop.dispatchEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
  }
  assert.equal(await root.getByRole("dialog").isVisible(), true);
  assert.equal(await people.inputValue(), "Maya");
  assert.equal(await root.getByRole("checkbox", { checked: true }).count(), 1);
  await people.fill("Paolo");
  assert.equal(await root.getByRole("checkbox").count(), 1);
  await people.press("Escape");
  assert.equal(await root.getByRole("checkbox", { checked: true }).count(), 1);
  await people.press("Escape");
  await root.getByRole("dialog").waitFor({ state: "hidden" });
  assert.ok(
    await button("Create group conversation").evaluate(
      (el) => el === document.activeElement,
    ),
  );
  await button("Contacts").click();
  await root.locator(".chatroom-contact-row").first().waitFor();
  await capture("directory");
  await root.getByRole("searchbox", { name: "Search contacts" }).fill("Paolo");
  await expectRows(1);
  await button("Chats").click();
  await expectRows(6);
  const chat = rows.filter({ hasText: "Project coordination" });
  await chat.press("Enter");
  const input = root.getByRole("textbox", { name: "Message text" });
  await input.waitFor();
  await root.locator(".chatroom-message-row").nth(4).waitFor();
  await capture("thread");
  await button("Conversation details").click();
  await button("Close details").waitFor();
  await capture("details");
  await button("Close details").press("Escape");
  await button("Close details").waitFor({ state: "hidden" });
  await button("Search loaded messages").click();
  const find = root.getByRole("searchbox", { name: "Search loaded messages" });
  await find.fill("the");
  const match = root.locator('[data-search-match="true"]');
  await match.waitFor();
  const previous = await match.getAttribute("id");
  await find.press("Enter");
  await page.waitForFunction(
    (id) => document.querySelector('[data-search-match="true"]')?.id !== id,
    previous,
  );
  await find.fill("unmatched-text");
  await root.getByText("No matches", { exact: true }).waitFor();
  await find.press("Escape");
  await find.waitFor({ state: "hidden" });
  assert.ok(
    await button("Search loaded messages").evaluate(
      (el) => el === document.activeElement,
    ),
  );
  const metrics = await typingProbe(page, input);
  await input.press("Shift+Enter");
  assert.equal((await page.evaluate(() => window.proof.sent)).length, 0);
  await input.fill("Ready for review.");
  await button("Send message").click();
  await root
    .locator(".chatroom-message-row")
    .getByText("Ready for review.", { exact: true })
    .waitFor();
  assert.deepEqual(await page.evaluate(() => window.proof), {
    sent: ["Ready for review."],
    unexpected: [],
  });
  assert.equal(await input.inputValue(), "");
  const dimensions = await root.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return {
      overflow: el.scrollWidth - el.clientWidth,
      colorScheme: getComputedStyle(el).colorScheme,
      composerInside: [
        ".chatroom-composer-input",
        ".chatroom-send-button",
      ].every((key) => {
        const rect = el.querySelector(key).getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top >= box.top - 1 &&
          rect.bottom <= box.bottom + 1 &&
          rect.left >= box.left - 1 &&
          rect.right <= box.right + 1
        );
      }),
    };
  });
  assert.equal(dimensions.overflow, 0);
  assert.equal(dimensions.colorScheme, theme);
  assert.ok(dimensions.composerInside);
  assert.deepEqual(errors, []);
  console.log("CHATROOM_UI_PASS", width, theme, JSON.stringify(metrics));
  await page.close();
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
try {
  for (const width of [1440, 768, 390, 320])
    for (const theme of ["light", "dark"])
      await exercise(browser, width, theme);
  assert.equal(verified.size, assets.length);
  console.log(
    "CHATROOM_ASSETS",
    verified.size,
    hosted ? "verified hosted" : "local",
  );
} finally {
  await browser.close();
}
