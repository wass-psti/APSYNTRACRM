import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";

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

  assert.equal(
    await page
      .locator('#intracom-root [data-ic-react-root][data-mode="demo"]')
      .count(),
    1,
  );
  assert.equal(
    await page.locator('#intracom-root [data-test-legacy="true"]').count(),
    1,
  );
  assert.deepEqual(await page.evaluate(() => window.__legacyMountProps), {
    accountId: "fixture-user",
  });

  assert.equal(
    await page
      .locator('#native-intracom-root [data-ic-react-root][data-mode="native"]')
      .count(),
    1,
  );
  assert.equal(
    await page
      .locator('#native-intracom-root [data-test-native-legacy="true"]')
      .count(),
    1,
  );
  const nativeProps = await page.evaluate(() => ({
    signedIn: window.__nativeMountProps.auth.isSignedIn,
    userId: window.__nativeMountProps.auth.userId,
    hasRpc: typeof window.__nativeMountProps.api.rpc === "function",
    workspaceId: window.__nativeMountProps.workspaceId,
  }));
  assert.deepEqual(nativeProps, {
    signedIn: true,
    userId: "fixture-user",
    hasRpc: true,
    workspaceId: "fixture-workspace",
  });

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
  const dark = await gallery.evaluate((element) => ({
    color: getComputedStyle(element).color,
    scheme: getComputedStyle(element).colorScheme,
  }));
  assert.equal(dark.scheme, "dark");
  assert.notEqual(dark.color, light.color);
  const darkPrimaryText = await gallery
    .getByRole("button", { name: "Create discussion" })
    .evaluate((element) => getComputedStyle(element).color);
  const darkPrimaryDetails = await gallery
    .getByRole("button", { name: "Create discussion" })
    .evaluate((element) => ({
      className: element.className,
      color: getComputedStyle(element).color,
      token: getComputedStyle(element.closest(".ic-react-root"))
        .getPropertyValue("--ic-accent-foreground")
        .trim(),
      theme: document.documentElement.getAttribute("data-aps-monday-theme"),
    }));
  const matchedButtonRules = await gallery
    .getByRole("button", { name: "Create discussion" })
    .evaluate((element) => {
      const matches = [];
      function inspect(rules) {
        for (const rule of rules) {
          if (rule.cssRules?.length) inspect(rule.cssRules);
          else if (rule.selectorText && element.matches(rule.selectorText)) {
            matches.push({
              selector: rule.selectorText,
              color: rule.style?.getPropertyValue("color") || "",
              important: rule.style?.getPropertyPriority("color") || "",
            });
          }
        }
      }
      for (const sheet of document.styleSheets) {
        try {
          inspect(sheet.cssRules);
        } catch {
          // Ignore inaccessible third-party stylesheets in this local fixture.
        }
      }
      return matches;
    });
  console.log(
    "CP_INTRACOM_DARK_BUTTON_DIAGNOSTIC " +
      JSON.stringify({
        ...darkPrimaryDetails,
        matchedButtonRules,
      }),
  );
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
  assert.equal(await page.evaluate(() => window.__legacyDisposed), true);
  assert.equal(await page.evaluate(() => window.__nativeDisposed), true);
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
      }),
  );
} finally {
  await browser?.close();
  await server.close();
}
