import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const hosted = process.argv.includes("--hosted");
const origin = hosted
  ? "https://apsyntracrm.watchdog-521.workers.dev"
  : "http://localhost";
const base = origin + "/APSYNTRACRM/frontend/";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
const failures = [];
const html =
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="apsyntra-styles.bundle.css"><div id="app"><main class="aps-board-shell"><div style="margin:12vh 20px"><label>Office<select name="office">' +
  Array.from(
    { length: 25 },
    (_, i) => "<option>Office " + i + "</option>",
  ).join("") +
  '</select></label><details class="board-card-actions"><summary aria-label="Actions">Open</summary><div class="board-card-actions-list"><button data-action="edit">Edit</button><button data-action="archive">Archive</button></div></details><details class="ft-date-range"><summary>Date range</summary><div class="ft-date-range-panel"><label>From<input type="date" name="from"></label></div></details><form><input required type="checkbox" name="enabled" role="switch"><input required type="radio" name="team" value="a"><input type="radio" name="team" value="b"><input required type="file" name="attachment"><select multiple required name="tags"><option>A</option><option>B</option></select><input type="number" name="rate" min="0" max="100" step=".01" required><textarea name="notes" required></textarea></form></div></main></div>';
try {
  for (const width of [320, 390, 768, 1440])
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height: 780 },
        reducedMotion: "no-preference",
      });
      page.setDefaultTimeout(3500);
      page.on("pageerror", (e) => failures.push(e.message));
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url === base + "fixture.html")
          return route.fulfill({ contentType: "text/html", body: html });
        if (!url.startsWith(base)) return route.abort();
        const path = new URL(url).pathname.slice("/APSYNTRACRM/".length);
        if (!/^frontend\/[a-z0-9.-]+\.(js|css)$/.test(path))
          return route.abort();
        if (hosted) return route.continue();
        return route.fulfill({
          body: readFileSync((process.env.COMPONENTS_BASE || ".") + "/" + path),
          contentType: path.endsWith(".css") ? "text/css" : "text/javascript",
        });
      });
      await page.goto(base + "fixture.html");
      await page.evaluate(async (theme) => {
        document.documentElement.dataset.apsMondayTheme = theme;
        const { startSelectExperience } =
          await import("./select-experience.js");
        const { startActionMenuExperience } =
          await import("./action-menu-experience.js");
        startActionMenuExperience();
        (await import("./input-experience.js")).startInputExperience();
        (
          await import("./dropdown-experience.js")
        ).installForegroundDetailsMenus(document.body);
        startSelectExperience(document.body, {
          loadFloating: async () => ({
            offset() {},
            shift() {},
            flip() {},
            size() {},
            autoUpdate() {},
            computePosition() {
              throw Error("unexpected fallback");
            },
          }),
        });
      }, theme);
      for (const [kind, selector] of [
        ["select", ".aps-select-trigger"],
        ["action", ".board-card-actions summary"],
        ["calendar", ".ft-date-range summary"],
      ]) {
        const trigger = page.locator(selector);
        await trigger.waitFor();
        const result = await trigger.evaluate(async (button) => {
          const frames = [];
          button.focus();
          button.click();
          const start = performance.now();
          do {
            await new Promise(requestAnimationFrame);
            const menu = document.querySelector(
              ".aps-foreground-surface:popover-open",
            );
            if (!menu || getComputedStyle(menu).visibility !== "visible") {
              if (frames.length) throw Error("Menu disappeared");
              continue;
            }
            const r = menu.getBoundingClientRect();
            frames.push([
              r.left,
              r.top,
              r.width,
              r.height,
              Number(getComputedStyle(menu).opacity),
            ]);
          } while (
            performance.now() - start < 260 ||
            (frames.length < 2 && performance.now() - start < 1000)
          );
          if (frames.length < 2) return { frames: frames.length };
          const drift = Math.max(
            ...[0, 1, 2, 3].map(
              (i) =>
                Math.max(...frames.map((f) => f[i])) -
                Math.min(...frames.map((f) => f[i])),
            ),
          );
          return {
            frames: frames.length,
            drift,
            minOpacity: Math.min(...frames.map((f) => f[4])),
          };
        });
        console.log(width, theme, kind, JSON.stringify(result));
        if (!(result.drift <= 1 && result.minOpacity >= 0.9))
          failures.push([width, theme, kind, result]);
        await page.keyboard.press("Escape");
        await page
          .locator(".aps-foreground-surface:popover-open")
          .waitFor({ state: "detached" });
      }
      const summary = page.locator(".board-card-actions summary");
      await summary.press("ArrowUp");
      await page.waitForFunction(
        () => document.activeElement?.dataset.action === "archive",
      );
      await page.keyboard.press("Escape");
      assert.equal(
        await summary.evaluate((el) => el === document.activeElement),
        true,
      );
      const form = page.locator("form");
      assert.equal(await form.evaluate((el) => el.checkValidity()), false);
      await form.locator("[role=switch]").check();
      await form.locator("[value=b]").check();
      await form.locator("[name=tags]").selectOption(["A", "B"]);
      await form
        .locator("[name=attachment]")
        .setInputFiles({
          name: "sample.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("sample"),
        });
      await form.locator("[name=rate]").fill("101");
      await form.locator("[name=notes]").fill("Ready");
      assert.equal(await form.evaluate((el) => el.checkValidity()), false);
      await form.locator("[name=rate]").fill("99.25");
      assert.equal(await form.evaluate((el) => el.checkValidity()), true);
      assert.equal(await form.locator("[aria-invalid=true]").count(), 0);
      assert.deepEqual(
        await form.evaluate((el) =>
          Array.from(new FormData(el).values(), (v) =>
            v instanceof File ? v.name : v,
          ),
        ),
        ["on", "b", "sample.txt", "A", "B", "99.25", "Ready"],
      );
      await form.evaluate((el) => el.reset());
      assert.equal(await form.locator("[aria-invalid=true]").count(), 0);
      await page.close();
    }
} finally {
  await browser.close();
}
assert.deepEqual(failures, []);
