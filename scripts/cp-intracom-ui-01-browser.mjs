import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../frontend/workspace-identity.js";

const configFile = fileURLToPath(new URL("../vite.config.js", import.meta.url));
const server = await createServer({
  configFile,
  logLevel: "error",
  server: {
    host: "127.0.0.1",
    port: 0,
    strictPort: false,
  },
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
  if (process.env.CHROME_BIN) {
    launchOptions.executablePath = process.env.CHROME_BIN;
  }

  browser = await chromium.launch(launchOptions);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];

  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const url =
    "http://127.0.0.1:" +
    address.port +
    "/frontend/tests/fixtures/intracom-react-foundation.html";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () =>
      window.__intracomReady === true &&
      window.__nativeReady === true &&
      window.__galleryReady === true,
  );

  const productionStylesheet = page.locator(
    'link[href*="intracom-react-host.css"]',
  );
  assert.equal(await productionStylesheet.count(), 1);
  await page.waitForFunction(() => {
    const link = document.querySelector(
      'link[href*="intracom-react-host.css"]',
    );
    return Boolean(link?.sheet && link.sheet.cssRules.length > 0);
  });

  const productionRoot = page.locator(
    '#intracom-root [data-ic-react-root][data-mode="demo"]',
  );
  const productionLight = await productionRoot.evaluate((element) => ({
    color: getComputedStyle(element).color,
    scheme: getComputedStyle(element).colorScheme,
  }));
  assert.equal(productionLight.scheme, "light");

  assert.equal(
    await page
      .locator('#intracom-root [data-ic-react-root][data-mode="demo"]')
      .count(),
    1,
  );
  assert.equal(
    await productionRoot.locator('[data-ic-renderer="react"]').count(),
    1,
  );
  assert.equal(await productionRoot.locator(".ic-portal__nav-item").count(), 7);
  assert.equal(
    await productionRoot
      .getByRole("heading", { name: "Discussion Feed" })
      .count(),
    1,
  );

  const nativeRoot = page.locator(
    '#native-intracom-root [data-ic-react-root][data-mode="native"]',
  );
  assert.equal(await nativeRoot.count(), 1);
  assert.equal(
    await nativeRoot.locator('[data-ic-renderer="react-native"]').count(),
    1,
  );
  // The host mount completes before the native data request; wait for the
  // first loaded page before checking its navigation contract.
  await nativeRoot.getByRole("heading", { name: "Discussion Feed" }).waitFor();
  const feedButtons = nativeRoot
    .getByRole("navigation", { name: "Discussion feed views" })
    .getByRole("button");
  const feedFirst = feedButtons.first();
  for (const width of [320, 390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await feedButtons.nth(1).click();
    const idle = await feedFirst.boundingBox();
    await feedFirst.press("Enter");
    await page.waitForFunction(
      () =>
        document
          .querySelector('[aria-label="Discussion feed views"] button')
          ?.getAttribute("aria-current") === "page",
    );
    const current = await feedFirst.boundingBox();
    assert.ok(
      Math.abs(current.width - idle.width) <= 1 &&
        Math.abs(current.height - idle.height) <= 1,
    );
    if (width <= 640) assert.ok(current.height >= 44);
  }

  assert.equal(await nativeRoot.locator(".ic-portal__nav-item").count(), 6);
  await nativeRoot
    .locator(".ic-portal__nav-item")
    .filter({ hasText: "Notification Inbox" })
    .waitFor();
  await nativeRoot
    .locator(".ic-portal__sidebar-footer")
    .getByText("Fixture Employee", { exact: true })
    .waitFor();
  await nativeRoot.getByText("Native CRM data", { exact: true }).waitFor();
  assert.equal(
    await nativeRoot.getByText(/Demo participant|synthetic data only/).count(),
    0,
  );
  const nativeProps = await page.evaluate(() => ({
    signedIn: window.__nativeMountProps.auth.isSignedIn,
    userId: window.__nativeMountProps.auth.userId,
    hasRpc: typeof window.__nativeMountProps.api.rpc === "function",
    workspaceId: window.__nativeMountProps.workspaceId,
  }));
  assert.deepEqual(nativeProps, {
    signedIn: true,
    userId: "00000000-0000-4000-8000-000000000021",
    hasRpc: true,
    workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
  });

  await nativeRoot
    .locator(".ic-portal__nav-item")
    .filter({ hasText: "Daily Toolbox" })
    .click();
  await nativeRoot.getByRole("heading", { name: "Daily Toolbox" }).waitFor();
  await nativeRoot
    .getByRole("heading", { name: "Morning briefing", exact: true })
    .waitFor();
  await nativeRoot
    .getByText("Fixture morning briefing", { exact: true })
    .waitFor();
  const audienceOptions = await nativeRoot
    .locator('select[name="audience"] option')
    .allTextContents();
  assert.deepEqual(audienceOptions, ["All Group Workspaces"]);

  await nativeRoot.getByRole("button", { name: "Open live view" }).click();
  await nativeRoot.getByRole("heading", { name: "Live workload" }).waitFor();
  await nativeRoot
    .getByRole("button", { name: "Return to saved briefing" })
    .click();
  await nativeRoot
    .getByRole("heading", { name: "Morning briefing", exact: true })
    .waitFor();

  await nativeRoot.getByRole("button", { name: "Presentation mode" }).click();
  await nativeRoot.locator(".ic-portal--toolbox-presentation").waitFor();
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const toolboxOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    assert.equal(
      toolboxOverflow,
      false,
      "Daily Toolbox must not cause page overflow at " + width + "px.",
    );
  }
  await nativeRoot.getByRole("button", { name: "Exit presentation" }).click();
  for (const width of [1440, 834, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const labels = nativeRoot.locator(".ic-portal__nav-label");
    assert.ok((await labels.count()) > 3);
    await page.waitForFunction((width) => innerWidth === width, width);
    assert.equal(
      await labels.evaluateAll((elements) =>
        elements.every((label) => {
          const range = document.createRange();
          range.selectNodeContents(label);
          const content = range.getBoundingClientRect();
          const button = label.closest("button").getBoundingClientRect();
          const lineTops = new Set(
            [...range.getClientRects()]
              .filter((rect) => rect.width > 0)
              .map((rect) => Math.round(rect.top)),
          );
          return (
            lineTops.size === 1 &&
            content.left >= button.left - 1 &&
            content.right <= button.right + 1
          );
        }),
      ),
      true,
      "Portal navigation labels must fit without wrapping at " + width,
    );
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  const gallery = page.locator(".ic-ui-preview");
  await gallery.getByRole("heading", { name: "INTRACOM Portal" }).waitFor();
  assert.equal(
    await gallery
      .getByRole("navigation", { name: "INTRACOM sections" })
      .count(),
    1,
  );
  assert.equal(await gallery.getByRole("status").count(), 1);
  assert.equal(await gallery.getByRole("alert").count(), 1);
  assert.equal(
    await gallery.getByText("In Progress", { exact: true }).count(),
    1,
  );
  await gallery.getByLabel("Search discussions").waitFor();
  await gallery.getByRole("button", { name: "Create discussion" }).click();
  assert.equal(await page.evaluate(() => window.__buttonClicked), true);
  await gallery.getByRole("button", { name: "Department Workspaces" }).click();
  assert.equal(
    await page.evaluate(() => window.__selectedSection),
    "departments",
  );

  const light = await gallery.evaluate((element) => ({
    color: getComputedStyle(element).color,
    scheme: getComputedStyle(element).colorScheme,
  }));
  assert.equal(light.scheme, "light");

  await page.evaluate(() => {
    document.documentElement.dataset.apsMondayTheme = "dark";
  });
  const productionDark = await productionRoot.evaluate((element) => ({
    color: getComputedStyle(element).color,
    scheme: getComputedStyle(element).colorScheme,
  }));
  assert.equal(productionDark.scheme, "dark");
  assert.notEqual(productionDark.color, productionLight.color);
  const dark = await gallery.evaluate((element) => ({
    color: getComputedStyle(element).color,
    scheme: getComputedStyle(element).colorScheme,
  }));
  assert.equal(dark.scheme, "dark");
  assert.notEqual(dark.color, light.color);
  await page.waitForFunction(() => {
    const button = document.querySelector(
      ".ic-ui-preview .ic-ui-button--primary",
    );
    return button && getComputedStyle(button).color === "rgb(23, 34, 53)";
  });
  const darkPrimaryText = await gallery
    .getByRole("button", { name: "Create discussion" })
    .evaluate((element) => getComputedStyle(element).color);
  assert.equal(darkPrimaryText, "rgb(23, 34, 53)");

  await page.emulateMedia({ reducedMotion: "reduce" });
  const animation = await gallery
    .locator(".ic-ui-loading__spinner")
    .evaluate((element) => getComputedStyle(element).animationName);
  assert.equal(animation, "none");

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  assert.equal(
    overflow,
    false,
    "INTRACOM component foundation must not cause mobile page overflow.",
  );

  await page.evaluate(() => {
    window.__galleryRoot.unmount();
    window.__intracomMount.dispose();
    window.__nativeMount.dispose();
  });
  assert.equal(
    await page.locator("#intracom-root [data-ic-react-root]").count(),
    0,
  );
  assert.equal(
    await page.locator("#native-intracom-root [data-ic-react-root]").count(),
    0,
  );
  assert.equal(await page.evaluate(() => window.__legacyDisposed), undefined);
  assert.equal(await page.evaluate(() => window.__nativeDisposed), undefined);
  assert.deepEqual(errors, []);

  console.log(
    "CP_INTRACOM_UI_01_BROWSER_PASS " +
      JSON.stringify({
        modes: ["demo", "native"],
        sharedComponents: 10,
        themes: ["light", "dark"],
        mobileViewport: "390x844",
        reducedMotion: "pass",
        lifecycleDisposal: "pass",
        productionBundle: "pass",
        productionStylesheet: "pass",
      }),
  );
} finally {
  await browser?.close();
  await server.close();
}
