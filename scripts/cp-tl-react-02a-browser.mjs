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
    strictPort: false
  }
});

let browser;

try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address === "object" && address.port > 0);

  const launchOptions = {
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  };
  if (process.env.CHROME_BIN) {
    launchOptions.executablePath = process.env.CHROME_BIN;
  }

  browser = await chromium.launch(launchOptions);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 }
  });
  const errors = [];

  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });

  const url = "http://127.0.0.1:" + address.port +
    "/frontend/tests/fixtures/tradelink-react-host.html";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => typeof window.__tradeLinkReadyResult === "boolean"
  );

  assert.equal(
    await page.evaluate(() => window.__tradeLinkReadyResult),
    true,
    "TradeLink React host must mount successfully"
  );

  const reactRoot = page.locator(
    '#tradelink-react-host [data-tl-react-root][data-tl-renderer="react"]'
  );
  assert.equal(await reactRoot.count(), 1);
  assert.equal(
    await page.locator('[data-tl-react-component="quotation-editor"]').count(),
    1
  );

  const form = page.locator("form[data-tradelink-draft-form]");
  assert.equal(await form.count(), 1);

  for (const sectionId of [
    "tl-section-document",
    "tl-section-client",
    "tl-section-items",
    "tl-section-totals",
    "tl-section-notes",
    "tl-section-terms",
    "tl-section-approval"
  ]) {
    assert.equal(
      await page.locator("#" + sectionId).count(),
      1,
      "Quotation section must render: " + sectionId
    );
  }

  assert.ok(await page.locator('[name="customerName"]').count());
  assert.ok(await page.locator('[name="currency"]').count());
  assert.ok(await page.locator('[name="lineDescription"]').count());

  const desktopColumns = await form.evaluate(element =>
    getComputedStyle(element).gridTemplateColumns.split(" ").length
  );
  assert.ok(desktopColumns >= 2, "Quotation form must use the desktop card grid");

  await page.evaluate(() => {
    window.__delegatedInput = "";
    window.__delegatedClickCount = 0;
    document.addEventListener("input", event => {
      if (event.target?.name === "customerName") {
        window.__delegatedInput = event.target.value;
      }
    });
    document.addEventListener("click", event => {
      if (event.target?.closest?.(
        '[data-action="tradelink-draft-add-line"]'
      )) {
        window.__delegatedClickCount += 1;
      }
    });
  });

  const customerName = page.locator('[name="customerName"]');
  await customerName.fill("React Client");
  await page.waitForFunction(
    () => window.__delegatedInput === "React Client"
  );

  assert.equal(
    await page.evaluate(() => window.__tradeLinkRefresh("React Client")),
    true
  );
  assert.equal(
    await page.locator('[name="customerName"]').inputValue(),
    "React Client",
    "React snapshot refresh must preserve the saved form value"
  );
  assert.equal(
    await page.evaluate(() => document.activeElement?.name),
    "customerName",
    "React snapshot refresh must preserve focus"
  );

  const addLine = page.locator(
    '[data-action="tradelink-draft-add-line"]'
  ).first();
  assert.equal(await addLine.count(), 1);
  await addLine.click();
  assert.equal(
    await page.evaluate(() => window.__delegatedClickCount),
    1,
    "Existing delegated TradeLink actions must receive React-rendered clicks"
  );

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const metrics = await page.evaluate(() => {
      const editor = document.querySelector("form[data-tradelink-draft-form]");
      return {
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
        columns: getComputedStyle(editor).gridTemplateColumns.split(" ").length
      };
    });

    assert.ok(
      metrics.documentWidth <= metrics.viewportWidth + 1,
      "TradeLink horizontal overflow at " + width + "px"
    );
    if (width === 390) {
      assert.equal(metrics.columns, 1, "Mobile Quotation form must use one column");
    }
  }

  await page.evaluate(() => window.__tradeLinkDispose());
  await page.waitForFunction(
    () => !document.querySelector("#tradelink-react-host [data-tl-react-root]")
  );

  assert.deepEqual(errors, [], "TradeLink React browser console must remain clean");
  console.log("CP-TL-REACT-02A_BROWSER_PASS");
} finally {
  await browser?.close();
  await server.close();
}
