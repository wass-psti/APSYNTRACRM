import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";

const configFile = fileURLToPath(new URL("../vite.config.js", import.meta.url));
const server = await createServer({
  configFile,
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, strictPort: false },
});

let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address === "object" && address.port > 0);

  const launchOptions = {
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  };
  if (process.env.CHROME_BIN)
    launchOptions.executablePath = process.env.CHROME_BIN;
  browser = await chromium.launch(launchOptions);

  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  const nativeModuleRequests = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/global-search-native-apps.js"))
      nativeModuleRequests.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/favicon.ico", (route) =>
    route.fulfill({ status: 204, body: "" }),
  );

  const url =
    "http://127.0.0.1:" +
    address.port +
    "/frontend/tests/fixtures/global-search-react-host.html";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__globalSearchStarted === true);
  await page
    .locator("[data-global-search-react-ready]")
    .waitFor({ state: "attached" });

  const initial = await page.evaluate(() => ({
    reactReady:
      document.querySelector("[data-global-search-react-ready]") !== null,
    fallbackRemoved:
      document.querySelector("[data-global-search-react-fallback]") === null,
    iconCount: document.querySelectorAll(
      ".aps-global-search-dialog svg[data-app-icon]",
    ).length,
    closeButton: document
      .querySelector(".aps-global-search-close")
      ?.getAttribute("aria-label"),
  }));
  assert.equal(initial.reactReady, true);
  assert.equal(initial.fallbackRemoved, true);
  assert.equal(initial.closeButton, "Close search");
  assert.equal(nativeModuleRequests.length, 0, "native provider must not load at startup");
  assert.equal(await page.evaluate(() => window.__globalSearchProviderReads), 0);

  const providerResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/global-search-native-apps.js") &&
    response.ok(),
  );
  await page.locator("#trigger").click();
  await page.locator(".aps-global-search-dialog").waitFor({ state: "visible" });
  await providerResponse;
  assert.equal(nativeModuleRequests.length, 1, "palette open must begin provider loading once");
  assert.equal(await page.evaluate(() => window.__globalSearchProviderReads), 0,
    "palette open must not read native records before a query");
  await page.locator(".aps-global-search-input").fill("pump");
  await page.waitForFunction(
    () => document.querySelectorAll(".aps-global-search-option").length === 5,
  );

  assert.equal(await page.evaluate(() => window.__globalSearchProviderReads), 1);
  const resultTypes = await page
    .locator(".aps-global-search-option")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.resultType));
  assert.deepEqual(resultTypes, [
    "page",
    "page",
    "board",
    "native-record",
    "record",
  ]);
  assert.equal(
    await page.locator('[data-app-icon="layout-dashboard"]').count(),
    1,
  );
  assert.equal(
    await page.locator('[data-app-icon="arrow-up-right"]').count(),
    1,
  );
  assert.equal(await page.locator('[data-app-icon="folder-open"]').count(), 1);
  assert.equal(await page.locator('[data-app-icon="file-text"]').count(), 2);
  assert.equal(
    await page
      .locator(".aps-global-search-input")
      .getAttribute("aria-expanded"),
    "true",
  );

  await page.keyboard.press("ArrowDown");
  const active = await page
    .locator(".aps-global-search-input")
    .evaluate((node) => ({
      activeId: node.getAttribute("aria-activedescendant"),
      selected: document
        .getElementById(node.getAttribute("aria-activedescendant"))
        ?.getAttribute("aria-selected"),
    }));
  assert.equal(active.activeId, "aps-global-search-option-0");
  assert.equal(active.selected, "true");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__globalSearchNavigated !== null);
  assert.equal(
    await page.evaluate(() => window.__globalSearchNavigated.type),
    "page",
  );
  assert.equal(
    await page.evaluate(() => window.__globalSearchNavigated.title),
    "Pump Maintenance",
  );
  assert.equal(
    await page.evaluate(() => window.__globalSearchNavigated.href),
    "#/pump-maintenance",
  );

  await page.locator("#trigger").click();
  await page.locator(".aps-global-search-input").waitFor({ state: "visible" });
  await page
    .locator(".aps-global-search-input")
    .evaluate((node) => node.focus());
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    ),
    "Close search",
  );
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.classList.contains("aps-global-search-input"),
    ),
    true,
  );
  await page.keyboard.press("Escape");
  assert.equal(
    await page.locator(".aps-global-search-dialog").isVisible(),
    false,
  );
  assert.equal(await page.evaluate(() => document.activeElement.id), "trigger");

  await page.locator("#trigger").click();
  await page.locator(".aps-global-search-input").fill("error");
  await page.waitForFunction(() =>
    document
      .querySelector(".aps-global-search-status")
      ?.textContent.includes("Record search is temporarily unavailable"),
  );
  assert.equal(await page.evaluate(() => window.__globalSearchErrorCount), 1);
  assert.equal(nativeModuleRequests.length, 1, "reopening search must reuse loaded provider code");

  await page.locator(".aps-global-search-input").fill("zzzz");
  await page.waitForFunction(() =>
    document
      .querySelector(".aps-global-search-empty")
      ?.textContent.includes("No matching applications"),
  );

  await page.evaluate(() => {
    document.documentElement.setAttribute("data-aps-monday-theme", "dark");
  });
  const darkSurface = await page
    .locator(".aps-global-search-dialog")
    .evaluate((node) => getComputedStyle(node).backgroundColor);
  assert.notEqual(darkSurface, "rgb(255, 255, 255)");

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page
      .locator(".aps-global-search-dialog")
      .evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          width: rect.width,
          viewport: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
        };
      });
    assert.ok(
      layout.left >= 0,
      "Dialog must not overflow the left viewport edge at " + width,
    );
    assert.ok(
      layout.right <= width,
      "Dialog must not overflow the right viewport edge at " + width,
    );
    assert.ok(
      layout.documentWidth <= width,
      "Search must not create horizontal page overflow at " + width,
    );
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  const motion = await page
    .locator(".aps-global-search-dialog")
    .evaluate((node) => getComputedStyle(node).animationName);
  assert.equal(motion, "none");

  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      status: "PASS",
      resultTypes,
      viewportWidths: [320, 390, 768, 1440],
      keyboard: ["ArrowDown", "Enter", "Tab", "Escape"],
      focusRestored: true,
      darkTheme: true,
      reducedMotion: true,
      consoleErrors: errors.length,
    }),
  );
} finally {
  await browser?.close();
  await server.close();
}
