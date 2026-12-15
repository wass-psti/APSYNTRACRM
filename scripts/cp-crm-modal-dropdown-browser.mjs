/** Signed writes are not exercised; the actual Fund Request wizard is a local fixture. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = "http://localhost";
const url = base + "/scripts/fixtures/frt-request-wizard.html";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
});
try {
  for (const width of [1440, 834, 390, 320]) {
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height: 720 },
        hasTouch: width < 500,
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", async (route) => {
        const address = new URL(route.request().url());
        if (
          address.origin !== base ||
          !/^\/(frontend|scripts\/fixtures)\/[a-z0-9_./-]+\.(js|css|html)$/i.test(
            address.pathname,
          )
        )
          return route.abort();
        try {
          return await route.fulfill({
            body: await readFile(address.pathname.slice(1)),
            contentType: address.pathname.endsWith(".js")
              ? "text/javascript"
              : address.pathname.endsWith(".css")
                ? "text/css"
                : "text/html",
          });
        } catch {
          return route.fulfill({ status: 404 });
        }
      });
      await page.goto(url);
      await page.waitForFunction(() => window.__wizardReady);
      await page.evaluate(async (theme) => {
        document.documentElement.dataset.apsMondayTheme = theme;
        const { startSelectExperience } =
          await import("/frontend/select-experience.js");
        const fail = () => {
          throw Error("Dropdown attempted clipped fallback");
        };
        startSelectExperience(document.body, {
          loadFloating: async () =>
            Object.fromEntries(
              [
                "computePosition",
                "autoUpdate",
                "offset",
                "flip",
                "shift",
                "size",
              ].map((name) => [name, fail]),
            ),
        });
      }, theme);
      const category = page
        .locator('.aps-select-anchor:has(>[name="expenseCategory"]) > .aps-select-trigger')
        .first();
      await category.scrollIntoViewIfNeeded();
      await category.click({ timeout: 5000 });
      const layer = page.locator(".aps-select-listbox:popover-open");
      await layer.waitFor({ state: "visible", timeout: 5000 });
      const summary = await layer.evaluate((menu) => {
        const panel = menu.getBoundingClientRect();
        const filter = menu
          .querySelector(".aps-select-filter")
          .getBoundingClientRect();
        const list = menu.querySelector("[role=listbox]");
        const rows = list.getBoundingClientRect();
        return {
          outsideApp: !menu.closest("#app"),
          insideWizard: !!menu.closest(".frt-wizard-modal"),
          inViewport:
            panel.left >= 0 &&
            panel.right <= innerWidth + 1 &&
            panel.top >= 0 &&
            panel.bottom <= innerHeight + 1,
          filterSeparate: filter.bottom <= rows.top + 1,
          scrollable:
            list.clientHeight > 0 && list.scrollHeight > list.clientHeight,
        };
      });
      assert.deepEqual(summary, {
        outsideApp: true,
        insideWizard: true,
        inViewport: true,
        filterSeparate: true,
        scrollable: true,
      });

      const filter = layer.locator(".aps-select-filter");
      await filter.fill("DC Supplies & Materials Expense");
      const match = layer.getByRole("option", {
        name: /DC Supplies & Materials Expense/,
      });
      const canClick = await match.evaluate((option) => {
        const box = option.getBoundingClientRect();
        return option.contains(
          document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          ),
        );
      });
      assert.equal(canClick, true);
      if (width < 500) await match.tap();
      else await match.click();
      assert.equal(
        await page.locator('[name="expenseCategory"]').inputValue(),
        "DC Supplies & Materials Expense",
      );
      assert.equal(await layer.count(), 0);

      const reopened = page
        .locator('.aps-select-anchor:has(>[name="expenseCategory"]) > .aps-select-trigger')
        .first();
      await reopened.click();
      await layer.waitFor();
      await page.keyboard.press("Escape");
      assert.equal(await layer.count(), 0);
      assert.equal(await page.locator(".frt-wizard-modal").isVisible(), true);

      // Native browser dialogs share the top layer with popovers.
      await page.evaluate(() => {
        document.querySelector(".frt-wizard-backdrop").remove();
        const modal = document.createElement("dialog");
        modal.id = "qa-native-dialog";
        modal.innerHTML =
          "<label>Company<select><option>WASS</option><option>WAO</option></select></label>";
        document.body.append(modal);
        modal.showModal();
      });
      const nativeTrigger = page.locator(
        "#qa-native-dialog .aps-select-trigger",
      );
      await nativeTrigger.click();
      await layer.waitFor();
      assert.ok(await layer.evaluate((menu) => !!menu.closest("dialog[open]")));
      await layer.getByRole("option", { name: "WAO" }).click();
      assert.equal(
        await page.locator("#qa-native-dialog select").inputValue(),
        "WAO",
      );
      await nativeTrigger.click();
      await layer.waitFor();
      await page.keyboard.press("Escape");
      assert.equal(
        await page.locator("#qa-native-dialog").evaluate((d) => d.open),
        true,
      );
      assert.equal(await layer.count(), 0);
      assert.deepEqual(errors, []);
      console.log("PASS", width, theme, "Fund Request and native dialog");
      await page.close();
    }
  }
} finally {
  await browser.close();
}
