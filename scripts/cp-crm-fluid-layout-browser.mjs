import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";
import { renderNativeMaterialSourcing } from "../frontend/apps/MaterialSourcing/native-screen.js";
import { fixture, workspaceId } from "./fixtures/cp-ms-crm-03-fixture.mjs";

const server = await createServer({ configFile: false, logLevel: "error", optimizeDeps: { noDiscovery: true, include: [] }, server: { host: "127.0.0.1", port: 0 } });
const sizes = [320, 390, 768, 834, 1024, 1440];
const material = renderNativeMaterialSourcing(fixture(), {}, new Date("2026-12-15"), {
  workspaceId, canCreate: true, automatic: true,
});

function modal(fields, specialized = "") {
  const inputs = Array.from({ length: fields }, (_, i) =>
    '<div class="field"><label for="fixture-' + i + '">Project assignment reference</label>' +
    '<input id="fixture-' + i + '" required></div>').join("");
  return '<div class="modal-backdrop" ' + specialized + '><section class="modal" role="dialog" aria-label="Fixture form">' +
    '<div class="modal-head"><h2>Fixture assignment</h2></div><form id="modal-form">' + inputs +
    '<div class="modal-actions"><button type="button" class="secondary">Cancel</button>' +
    '<button type="submit" class="primary">Save assignment changes</button></div></form></section></div>';
}

function fixturePage(markup) {
  return '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">' +
    '<link rel="stylesheet" href="/frontend/apps/MaterialSourcing/native-screen.css">' +
    '<main id="app">' + (markup === material ? material : "") + '</main>' + (markup === material ? "" : markup);
}

function isContained(element) {
  const box = element.getBoundingClientRect();
  return box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1 &&
    element.scrollWidth <= element.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
}

let browser;
try {
  await server.listen();
  const base = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}) });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let markup = modal(3);
  await page.route(base + "/fluid-fixture", (route) =>
    route.fulfill({ contentType: "text/html", body: fixturePage(markup) }));
  for (const theme of ["light", "dark"]) {
    for (const width of sizes) {
      await page.setViewportSize({ width, height: width <= 390 ? 620 : 850 });
      markup = modal(3);
      await page.goto(base + "/fluid-fixture");
      await page.evaluate((theme) => { document.documentElement.dataset.apsMondayTheme = theme; }, theme);
      const dialog = page.getByRole("dialog");
      assert.equal(await dialog.evaluate(isContained), true, theme + " modal " + width);
      const modalWidth = Math.round((await dialog.boundingBox()).width);
      if (width >= 768) assert.ok(modalWidth >= 720 && modalWidth <= 736, "working dialog expands: " + modalWidth);
      for (const button of await dialog.getByRole("button").all()) {
        assert.equal(await button.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), true);
      }

      markup = material;
      await page.goto(base + "/fluid-fixture");
      await page.evaluate((theme) => { document.documentElement.dataset.apsMondayTheme = theme; }, theme);
      const toolbar = page.locator(".ms-native-list-toolbar");
      assert.equal(await toolbar.evaluate(isContained), true, theme + " Material Sourcing " + width);
      await page.getByRole("searchbox", { name: "Search materials" }).fill("Synthetic");
      await page.locator("#mrh-tracker-source").selectOption({ label: "Import" });
      await page.getByLabel("Overdue only").check();
      await page.getByRole("button", { name: "Export CSV" }).focus();
      if (width >= 834) {
        assert.equal(await toolbar.evaluate((element) => {
          const boxes = [...element.children].map((child) => child.getBoundingClientRect());
          return getComputedStyle(element).flexWrap === "nowrap" &&
            Math.max(...boxes.map((box) => box.top)) < Math.min(...boxes.map((box) => box.bottom));
        }), true, "Material Sourcing toolbar stays in one row at " + width);
      }
    }

    for (const [fields, specialized] of [[1, ""], [3, 'data-oi-editor="true"']]) {
      markup = modal(fields, specialized);
      await page.goto(base + "/fluid-fixture");
      assert.ok((await page.getByRole("dialog").boundingBox()).width <= 480, "compact and specialized editors are not widened");
    }

    await page.goto(base + "/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1&engineering=1&crmSidebar=1&drawerUi=1");
    await page.waitForFunction(() => window.plFixtureReady);
    await page.evaluate((theme) => { document.documentElement.dataset.apsMondayTheme = theme; window.plFixture.open("admin"); }, theme);
    await page.getByRole("button", { name: "First Lead", exact: true }).focus();
    await page.keyboard.press("Enter");
    const drawer = page.locator(".pl-lead-drawer[open]");
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 850 });
      const expectedWidth = width <= 920 ? width : Math.min(1152, width - 48);
      // Chromium can acknowledge a new viewport before the next CSS layout frame.
      await page.waitForFunction(({ width, expectedWidth }) => {
        const openDrawer = document.querySelector(".pl-lead-drawer[open]");
        return innerWidth === width &&
          Math.abs((openDrawer?.getBoundingClientRect().width ?? 0) - expectedWidth) <= 1;
      }, { width, expectedWidth }, { timeout: 5000 });
      assert.equal(await drawer.evaluate(isContained), true, theme + " Project Leads " + width);
      assert.equal(Math.round((await drawer.boundingBox()).width), expectedWidth, "drawer expands at " + width);
    }
    await drawer.getByRole("button", { name: "Close lead drawer" }).click();
    await drawer.waitFor({ state: "hidden" });
  }
  assert.deepEqual(errors, []);
  console.log("FLUID_LAYOUT_PASS: shared working dialogs, Material Sourcing, Project Leads; 6 widths × 2 themes plus compact and specialized dialog controls");
} finally {
  await browser?.close();
  await server.close();
}
