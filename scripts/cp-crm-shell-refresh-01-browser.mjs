// Use real front-end assets with isolated event fixtures. No live credentials or notification writes.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
const hosted = process.argv.includes("--hosted");
const base = hosted
  ? "https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/frontend/"
  : "http://localhost/APSYNTRACRM/frontend/";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
try {
  for (const width of [1440, 768, 390, 320])
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 320 ? 568 : 855 },
        reducedMotion: width === 768 ? "reduce" : "no-preference",
      });
      page.setDefaultTimeout(7000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      await page.route("**/*", async (route) => {
        const url = route.request().url();
        if (!url.startsWith(base) || route.request().method() !== "GET")
          return route.abort();
        if (url === base + "fixture.html")
          return route.fulfill({
            contentType: "text/html",
            body: '<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="apsyntra-styles.bundle.css"><div id="app"><div class="shell"><aside class="aps-sidebar"></aside><main class="main-content"><header class="topbar"><div class="top-actions"></div></header></main></div></div>',
          });
        const path = new URL(url).pathname.slice(new URL(base).pathname.length);
        if (!/^[a-zA-Z0-9_./-]+\.(js|css)$/.test(path) || path.includes(".."))
          return route.abort();
        if (path.endsWith("generated/global-search-react-host.js")) await gate;
        if (hosted) return route.continue();
        return route.fulfill({
          body: await readFile("frontend/" + path),
          contentType: path.endsWith(".js") ? "text/javascript" : "text/css",
        });
      });
      await page.goto(base + "fixture.html");
      await page.evaluate(async (theme) => {
        localStorage.setItem("apsyntra.monday-ui-theme", theme);
        await import("./monday-inspired-ui.js");
        window.events = [];
        for (const key of ["open", "refresh", "mark-read"])
          window.addEventListener("apsyntra:notifications:" + key, (e) =>
            window.events.push([key, e.detail?.id]),
          );
        window.publish = (key = "update", detail = window.snapshot) =>
          window.dispatchEvent(
            new CustomEvent("apsyntra:notifications:" + key, { detail }),
          );
        const sources = [
          "intracom",
          "timetracker",
          "order-intake",
          "fueltrans",
          "tradelink",
          "chatroom",
        ];
        window.snapshot = {
          unreadCount: 2,
          pendingCount: 1,
          failedSources: ["chatroom"],
          sources: sources.map((source, i) => ({
            source,
            status: i === 5 ? "error" : "success",
          })),
          items: sources.slice(0, 5).map((source, i) => ({
            source,
            id: "n" + i,
            title: i ? "Review request" : "<Budget> update",
            kind: "update",
            message: i
              ? "Please review this request."
              : "New document attached",
            isUnread: i < 2,
            requiresAction: i === 1,
            createdAt: new Date(Date.now() - i * 86400000).toISOString(),
          })),
        };
        window.publish();
      }, theme);
      const el = (selector) => page.locator(selector);
      const bell = el("[data-aps-monday-notifications]");
      assert.equal(await bell.locator(".tt-notify-badge").textContent(), "3");
      await bell.click();
      const panel = el("#aps-inbox-panel");
      const select = el("[data-notify-source-filter]");
      const publish = () => page.evaluate(() => window.publish());
      await publish();
      assert.equal(await el("[data-notification-open]").count(), 5);
      assert.equal(await el("[data-notification-read]").count(), 1);
      assert.ok((await panel.innerText()).includes("<Budget> update"));
      assert.ok((await panel.innerText()).includes("Chatroom"));
      await select.focus();
      await select.selectOption("intracom");
      const before = await select.boundingBox();
      release();
      await page.waitForSelector(
        "link[data-crm-global-search-react-styles=ready]",
        { state: "attached" },
      );
      assert.ok(await select.evaluate((n) => n === document.activeElement));
      await page.keyboard.press("Tab");
      await el("#aps-notify-search").focus();
      await page.waitForSelector(".aps-notify-tools[data-ready]");
      const after = await select.boundingBox();
      for (const key of ["x", "y", "width", "height"])
        assert.ok(
          Math.abs(before[key] - after[key]) < 1,
          JSON.stringify({ before, after }),
        );
      assert.equal(await select.inputValue(), "intracom");
      assert.equal(await el("[data-notification-open]:visible").count(), 1);
      await el("#aps-notify-search").fill("absent");
      await el("[data-notify-clear]").click();
      assert.equal(await el("[data-notification-open]:visible").count(), 5);
      await el("[data-notify-refresh]").focus();
      await page.keyboard.press("Enter");
      assert.ok(await panel.evaluate((n) => n === document.activeElement));
      assert.ok(await el("[data-notify-refresh]").isDisabled());
      await publish();
      await el("[data-aps-monday-filter=all]").focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(await el("[data-notification-open]:visible").count(), 2);
      await page.keyboard.press("ArrowRight");
      assert.equal(await el("[data-notification-open]:visible").count(), 1);
      assert.equal(await el("[data-notification-read]").count(), 0);
      await el("[data-aps-monday-filter=all]").click();
      await el("summary").click();
      await page.evaluate(() => {
        window.snapshot.items[0].message = "Updated document";
        window.publish();
      });
      assert.ok(await el("details").evaluate((n) => n.open));
      assert.ok(
        await panel.evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
      );
      await el("summary").click();
      await el("[data-notification-read]").focus();
      await page.keyboard.press("Enter");
      assert.ok(
        await el("[data-notification-open=n0]").evaluate(
          (n) => n === document.activeElement,
        ),
      );
      assert.ok(await el("[data-notification-read]").isDisabled());
      await page.evaluate(() =>
        window.publish("error", { message: "Retry later" }),
      );
      assert.equal(
        await el("[data-notify-feedback]").innerText(),
        "Retry later",
      );
      assert.ok(await el("[data-notification-read]").isEnabled());
      await publish();
      assert.ok(
        await el("#aps-monday-notifications").evaluate(
          (n) =>
            n.scrollWidth <= n.clientWidth + 1 &&
            n.getBoundingClientRect().left >= -1,
        ),
      );
      await page.keyboard.press("Escape");
      assert.ok(await bell.evaluate((n) => n === document.activeElement));
      await bell.click();
      await el("[data-notification-open=n0]").click();
      assert.deepEqual(
        await page.evaluate(() =>
          window.events.filter(([k]) => k !== "refresh"),
        ),
        [
          ["mark-read", "n0"],
          ["open", "n0"],
        ],
      );
      await bell.click();
      await page.evaluate(() => window.publish("reset", null));
      assert.ok(await panel.isHidden());
      assert.equal(await el("[data-notification-open]").count(), 0);
      assert.deepEqual(errors, []);
      console.log("INBOX_PASS", width, theme, hosted ? "hosted" : "local");
      await page.close();
    }
} finally {
  await browser.close();
}
