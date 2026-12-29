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

let browser, scrollbarBrowser;
try {
  await server.listen();
  const base = "http://127.0.0.1:" + server.httpServer.address().port;
  const browserOptions = process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {};
  browser = await chromium.launch(browserOptions);
  scrollbarBrowser = await chromium.launch({
    ...browserOptions,
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: ["--disable-features=OverlayScrollbar"],
  });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let markup = modal(3);
  await page.route(base + "/fluid-fixture", (route) =>
    route.fulfill({ contentType: "text/html", body: fixturePage(markup) }));
  const projectScrollbarPage = await scrollbarBrowser.newPage({ reducedMotion: "reduce" });
  projectScrollbarPage.setDefaultTimeout(7000);
  projectScrollbarPage.on("pageerror", (error) => errors.push(error.message));
  const notificationPage = await scrollbarBrowser.newPage({ reducedMotion: "reduce" });
  notificationPage.setDefaultTimeout(7000);
  notificationPage.on("pageerror", (error) => errors.push(error.message));
  await notificationPage.route(base + "/notification-layout-fixture", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><meta name="viewport" content="width=device-width">' +
      '<style>html{overflow-y:scroll}html::-webkit-scrollbar{width:15px}</style>' +
      '<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">' +
      '<div id="app"><div class="shell"><main class="main-content"><header class="topbar">' +
      '<div class="top-actions"></div></header></main></div></div>',
  }));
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

    await projectScrollbarPage.goto(base + "/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1&engineering=1&crmSidebar=1&drawerUi=1");
    await projectScrollbarPage.addStyleTag({
      content: "html{overflow-y:scroll}html::-webkit-scrollbar{width:15px}",
    });
    await projectScrollbarPage.waitForFunction(() => window.plFixtureReady);
    await projectScrollbarPage.evaluate((theme) => {
      document.documentElement.dataset.apsMondayTheme = theme;
      window.plFixture.open("admin");
    }, theme);
    await projectScrollbarPage.getByRole("button", { name: "First Lead", exact: true }).focus();
    await projectScrollbarPage.keyboard.press("Enter");
    const scrollbarDrawer = projectScrollbarPage.locator(".pl-lead-drawer[open]");
    await scrollbarDrawer.waitFor({ state: "visible" });
    for (const width of sizes.filter((width) => width <= 920)) {
      await projectScrollbarPage.setViewportSize({ width, height: 850 });
      await projectScrollbarPage.waitForFunction((width) => innerWidth === width, width);
      const geometry = await scrollbarDrawer.evaluate(async (element) => {
        const measure = () => {
          const viewport = document.documentElement.clientWidth;
          const box = element.getBoundingClientRect();
          return {
            gutter: innerWidth - viewport, left: box.left, right: box.right, viewport,
            contentFits: element.scrollWidth <= element.clientWidth + 1,
          };
        };
        // A resized dialog and its classic scrollbar can settle on separate frames.
        // Wait for stability, not for the geometry we expect the assertions to prove.
        let previous = measure();
        let stableFrames = 0;
        for (let frame = 0; frame < 16; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const current = measure();
          const unchanged = current.viewport === previous.viewport &&
            current.gutter === previous.gutter && current.contentFits === previous.contentFits &&
            Math.abs(current.left - previous.left) < 0.1 &&
            Math.abs(current.right - previous.right) < 0.1;
          stableFrames = unchanged ? stableFrames + 1 : 0;
          if (stableFrames === 2) return current;
          previous = current;
        }
        throw new Error("Project Leads drawer geometry did not settle: " + JSON.stringify(previous));
      });
      const label = theme + " Project Leads drawer with classic scrollbar at " + width;
      assert.ok(geometry.gutter > 0, "fixture must use a classic page scrollbar: " + label);
      assert.ok(Math.abs(geometry.left) <= 1 && Math.abs(geometry.right - geometry.viewport) <= 1,
        label + ": " + JSON.stringify(geometry));
      assert.ok(geometry.contentFits, label + " (drawer content)");
    }
    await scrollbarDrawer.getByRole("button", { name: "Close lead drawer" }).click();
    await scrollbarDrawer.waitFor({ state: "hidden" });

    for (const width of [320, 390, 560, 561, 768, 1440]) {
      await notificationPage.setViewportSize({ width, height: 850 });
      await notificationPage.goto(base + "/notification-layout-fixture");
      await notificationPage.evaluate(async (theme) => {
        localStorage.setItem("apsyntra.monday-ui-theme", theme);
        await import("/frontend/monday-inspired-ui.js");
      }, theme);
      await notificationPage.locator("[data-aps-monday-notifications]").click();
      const panel = notificationPage.locator("#aps-monday-notifications");
      await panel.waitFor();
      const geometry = await panel.evaluate((drawer) => {
        const viewport = document.documentElement.clientWidth;
        const box = drawer.getBoundingClientRect();
        const pageFits = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1;
        return {
          pageFits, gutter: innerWidth - viewport, left: box.left, right: box.right,
          top: box.top, bottom: box.bottom, width: box.width, height: box.height,
          viewport, viewportHeight: document.documentElement.clientHeight,
          drawerFits: drawer.scrollWidth <= drawer.clientWidth + 1,
        };
      });
      assert.ok(geometry.pageFits, theme + " CRM shell fits the usable viewport at " + width);
      const label = theme + " notification drawer at " + width;
      assert.ok(geometry.gutter > 0, "fixture must use a classic page scrollbar: " + label);
      const fullScreen = width <= 560;
      // CP-CRM-TOPBAR-02: flush right, from under the 54 px top bar to the bottom of the window.
      const edgeInset = 0;
      const topInset = fullScreen ? 0 : 54;
      const expectedWidth = fullScreen ? geometry.viewport : Math.min(524, geometry.viewport);
      const expectedHeight = fullScreen ? geometry.viewportHeight : geometry.viewportHeight - 54;
      assert.ok(geometry.drawerFits, "drawer content fits horizontally: " + label);
      assert.ok(geometry.left >= -1 && geometry.right <= geometry.viewport + 1, "drawer fits horizontally: " + label);
      assert.ok(geometry.top >= -1 && geometry.bottom <= geometry.viewportHeight + 1, "drawer fits vertically: " + label);
      assert.ok(Math.abs(geometry.right - (geometry.viewport - edgeInset)) <= 1, "right inset: " + label);
      assert.ok(Math.abs(geometry.top - topInset) <= 1, "top inset: " + label);
      assert.ok(Math.abs(geometry.width - expectedWidth) <= 1, "drawer width: " + label);
      assert.ok(Math.abs(geometry.height - expectedHeight) <= 1, "drawer height: " + label);
      await panel.getByRole("button", { name: "Close notifications" }).click();
      await panel.waitFor({ state: "hidden" });
    }
  }
  assert.deepEqual(errors, []);
  console.log("FLUID_LAYOUT_PASS: shared dialogs, Material Sourcing, Project Leads, notification drawer with a classic scrollbar");
} finally {
  await scrollbarBrowser?.close();
  await browser?.close();
  await server.close();
}

// Run the form lifecycle checks with the existing shared Chromium release gate.
await import('./cp-crm-form-dismissal-browser.mjs');
