import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Serve an isolated form. Use shipped modules and intercept only the fixture.
// No signed session, production records, form action, or remote data.
const benchmark = process.argv.includes("--benchmark");
const hosted = process.argv.includes("--hosted");
const base = hosted
  ? "https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/"
  : "http://localhost/APSYNTRACRM/";
const revision = process.env.COMPONENTS_BASE;
const fixture = base + "frontend/control-acceptance.html";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
const errors = [];
const options = Array.from(
  { length: 400 },
  (_, i) =>
    '<option value="' +
    i +
    '" ' +
    (i === 12 ? "disabled" : "") +
    ">" +
    (i === 11
      ? "Café Cebu"
      : i === 12
        ? "Café South"
        : i === 13
          ? "Café Manila"
          : "Office " + i) +
    "</option>",
).join("");
const html =
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="apsyntra-styles.bundle.css"><div id="app"><form><label>Location<select name="office" id="office"><optgroup label="Sites">' +
  options +
  '</optgroup></select></label><label>Email<input type="email" name="email" required aria-describedby="help"></label><span id="help">Work address</span><label>Due<input type="date" name="due"></label><label>Amount<input type="number" step="0.01" name="amount"></label><label>Include<input type="checkbox" name="include"></label><label>Memo<textarea name="memo"></textarea></label><label>Tag<select multiple name="tag"><option>A</option><option>B</option></select></label><label>File<input type="file" name="file"></label><button>Save</button></form></div>';
try {
  for (const width of benchmark ? [1440] : [320, 390, 768, 1440])
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height: 860 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(4500);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url === fixture)
          return route.fulfill({ contentType: "text/html", body: html });
        if (!url.startsWith(base + "frontend/")) return route.abort();
        if (hosted) return route.continue();
        const path = new URL(url).pathname.slice("/APSYNTRACRM/".length);
        if (!/^frontend\/[a-z0-9.-]+\.(js|css)$/.test(path))
          return route.abort();
        const source =
          revision &&
          [
            "frontend/select-experience.js",
            "frontend/apsyntra-styles.bundle.css",
          ].includes(path)
            ? revision + "/" + path
            : path;
        return route.fulfill({
          body: readFileSync(source),
          contentType: path.endsWith(".css") ? "text/css" : "text/javascript",
        });
      });
      await page.goto(fixture);
      await page.evaluate(async (theme) => {
        document.documentElement.dataset.apsMondayTheme = theme;
        const { startSelectExperience } =
          await import("./select-experience.js");
        const { startInputExperience } = await import("./input-experience.js");
        const { startSearchExperience } =
          await import("./search-experience.js");
        const { startDarkAdapter } = await import("./dark-adapter.js");
        startDarkAdapter(document);
        // Test measured top-layer placement, fail if the positioning fallback runs.
        const unexpected = () => {
          throw Error("Unexpected fallback");
        };
        const floating = {
          autoUpdate: unexpected,
          computePosition: unexpected,
          flip: unexpected,
          shift: unexpected,
          offset: unexpected,
          size: unexpected,
        };
        startSelectExperience(document.body, {
          loadFloating: async () => floating,
        });
        startSearchExperience();
        startInputExperience();
        window.changes = [];
        const form = document.querySelector("form");
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          window.saved = [...new FormData(form)].map(([k, v]) => [
            k,
            v instanceof File ? v.name : v,
          ]);
        });
        for (const key of ["input", "change"])
          form.addEventListener(key, (e) =>
            window.changes.push([key, e.target.name]),
          );
      }, theme);
      const trigger = page.locator(".aps-select-trigger");
      if (benchmark) {
        await trigger.waitFor();
        const result = await page.evaluate(() => {
          const field = document.querySelector("#office");
          const times = [];
          for (let i = 0; i < 23; i++) {
            const start = performance.now();
            for (let j = 0; j < 100; j++) {
              field.selectedIndex = j;
              field.dispatchEvent(new Event("change", { bubbles: true }));
            }
            if (i >= 2) times.push(performance.now() - start);
          }
          return times.sort((a, b) => a - b)[10];
        });
        await trigger.click();
        await page
          .locator(".aps-select-option")
          .first()
          .waitFor({ state: "attached" });
        const writes = await page.evaluate(() => {
          const observer = new MutationObserver(() => {});
          observer.observe(document.querySelector(".aps-select-listbox"), {
            subtree: true,
            attributes: true,
            attributeFilter: ["aria-selected"],
          });
          const target =
            document.querySelector(".aps-select-filter") ||
            document.querySelector(".aps-select-trigger");
          for (let i = 0; i < 50; i++)
            target.dispatchEvent(
              new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
            );
          return observer.takeRecords().length;
        });
        console.log({ theme, medianMs: result, selectionWrites: writes });
        await page.close();
        continue;
      }
      await trigger.click();
      const filter = page.locator(".aps-select-filter");
      await filter.waitFor();
      await page.waitForFunction(() =>
        document.activeElement.matches(".aps-select-filter"),
      );
      await filter.fill("absent");
      assert.equal(await page.locator(".aps-select-option:visible").count(), 0);
      await filter.press("Enter");
      assert.equal(await page.locator("#office").inputValue(), "0");
      await filter.fill("sites cafe");
      assert.equal(await page.locator(".aps-select-option:visible").count(), 3);
      await filter.press("ArrowDown");
      await filter.press("Enter");
      assert.equal(await page.locator("#office").inputValue(), "13");
      assert.deepEqual(await page.evaluate(() => window.changes), [
        ["input", "office"],
        ["change", "office"],
      ]);
      await trigger.click();
      await filter.waitFor();
      await filter.fill("office 99");
      await filter.press("Escape");
      assert.equal(
        await trigger.evaluate((el) => el === document.activeElement),
        true,
      );
      assert.equal(await page.locator("#office").inputValue(), "13");
      await page.locator("button").click();
      assert.equal(
        await page.locator("[name=email]").getAttribute("aria-invalid"),
        "true",
      );
      await page.locator("[name=email]").fill("qa@example.invalid");
      assert.equal(
        await page.locator("[name=email]").getAttribute("aria-describedby"),
        "help",
      );
      await page.locator("[name=due]").fill("2027-01-01");
      await page.locator("[name=amount]").fill("42.25");
      await page.locator("[name=include]").check();
      await page.locator("[name=memo]").fill("OK");
      await page.locator("[name=tag]").selectOption(["A", "B"]);
      await page
        .locator("[name=file]")
        .setInputFiles({
          name: "sample.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("QA"),
        });
      await page.locator("button").click();
      assert.deepEqual(await page.evaluate(() => window.saved), [
        ["office", "13"],
        ["email", "qa@example.invalid"],
        ["due", "2027-01-01"],
        ["amount", "42.25"],
        ["include", "on"],
        ["memo", "OK"],
        ["tag", "A"],
        ["tag", "B"],
        ["file", "sample.txt"],
      ]);
      await page.evaluate(() => document.querySelector("form").reset());
      await page.waitForFunction(
        () =>
          document.querySelector(".aps-select-caption").textContent ===
          "Office 0",
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      console.log("PASS", width, theme);
      await page.close();
    }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
