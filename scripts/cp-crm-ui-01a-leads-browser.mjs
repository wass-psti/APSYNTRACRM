// Exercise the real registry inside the shared CRM stylesheet with disposable data.
import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";

const server = await createServer({
  configFile: false,
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0 },
});
let browser;
try {
  await server.listen();
  const origin = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    chromiumSandbox: true,
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(
    origin + "/frontend/tests/fixtures/project-leads-registry.html",
  );
  await page.waitForFunction(() => window.plFixtureReady);
  await page.evaluate(() => {
    const app = document.createElement("div");
    app.id = "app";
    const shell = document.createElement("div");
    shell.className = "shell sidebar-user-collapsed";
    const content = document.createElement("main");
    content.className = "main";
    content.append(document.querySelector("#pl-root"));
    shell.append(document.createElement("aside"), content);
    app.append(shell);
    document.body.append(app);
  });
  await page.addStyleTag({
    url: origin + "/frontend/apsyntra-styles.bundle.css",
  });
  await page.evaluate(() => window.plFixture.open("admin"));
  await page
    .getByRole("navigation", { name: "Registry views" })
    .getByRole("button", { name: "Home", exact: true })
    .click();
  const region = page.getByRole("region", { name: "Recent lead records" });
  await region.waitFor();
  const initial = await page.evaluate(() => window.plFixture.calls.length);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (mode) => (document.documentElement.dataset.apsMondayTheme = mode),
        theme,
      );
      await region.focus();
      const report = await page.evaluate(() => {
        const table = document.activeElement;
        return {
          pageOverflow: document.documentElement.scrollWidth - innerWidth,
          controls: [...document.querySelectorAll(".pl-controls button")].map(
            (b) => b.getBoundingClientRect().height,
          ),
          focus: table.classList.contains("pl-table-scroll"),
          scheme: getComputedStyle(table).colorScheme,
        };
      });
      assert.ok(
        report.pageOverflow <= 1,
        JSON.stringify({ width, theme, report }),
      );
      assert.ok(report.focus);
      assert.equal(report.scheme, theme);
      assert.ok(
        report.controls.length > 0 &&
          report.controls.every((size) => size >= (width <= 810 ? 44 : 36)),
      );
      console.log("PASS", width, theme);
    }
  }
  assert.equal(
    await page.evaluate(() => window.plFixture.calls.length),
    initial,
  );
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
