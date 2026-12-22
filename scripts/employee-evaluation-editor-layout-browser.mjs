import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const url =
  "http://127.0.0.1:" +
  server.httpServer.address().port +
  "/frontend/tests/fixtures/employee-evaluation-preview.html";
let browser;
let layouts = 0;
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  });
  const sizes = [[320, 560], [320, 620], [390, 560], [390, 620], [390, 800], [834, 850], [1440, 900]];
  for (const [width, height] of sizes) {
    for (const theme of ["light", "dark"]) {
      const mobile = width <= 600;
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile });
      await page.goto(url);
      await page.evaluate((theme) => { document.documentElement.dataset.apsMondayTheme = theme; }, theme);
      const edit = page.locator(".ee-card").filter({ hasText: "Fixture Finance" }).getByRole("button", { name: "Edit employee", exact: true });
      if (mobile) await edit.tap();
      else await edit.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Employee Evaluation dialog", exact: true });
      const footer = dialog.locator(".ee-employee-editor-footer");
      const body = dialog.locator(".ee-employee-editor-content");
      await footer.waitFor();
      const geometry = await dialog.evaluate((node) => {
        const body = node.querySelector(".ee-employee-editor-content");
        const footer = node.querySelector(".ee-employee-editor-footer");
        const bounds = node.getBoundingClientRect();
        return {
          dialogScrollable: node.scrollHeight > node.clientHeight + 1,
          contentScrollable: body.scrollHeight > body.clientHeight + 1,
          horizontal: [node, body, document.documentElement].some((el) => el.scrollWidth > el.clientWidth + 1),
          buttonsFit: [...footer.querySelectorAll("button")].every((el) => {
            const r = el.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= innerHeight && r.left >= bounds.left && r.right <= bounds.right && el.scrollWidth <= el.clientWidth + 1;
          }),
        };
      });
      assert.equal(geometry.dialogScrollable, false);
      assert.equal(geometry.horizontal, false);
      assert.equal(geometry.buttonsFit, true);
      if (mobile && height <= 620) assert.equal(geometry.contentScrollable, true);
      assert.deepEqual(await body.locator("input[name],select[name]").evaluateAll((items) => items.map((item) => item.name)), ["name", "employeeCode", "email", "jobTitle", "department", "supervisorId", "active"]);
      const footerBefore = await footer.boundingBox();
      await body.getByLabel("Directory status", { exact: true }).focus();
      const lastField = await body.getByLabel("Directory status", { exact: true }).boundingBox();
      assert.ok(lastField.y + lastField.height <= footerBefore.y + 1);
      assert.deepEqual(await footer.boundingBox(), footerBefore);
      await body.getByLabel("Position", { exact: true }).fill("Cancelled fixture edit");
      if (mobile) await footer.getByRole("button", { name: "Cancel", exact: true }).tap();
      else await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.equal(await edit.evaluate((node) => node === document.activeElement), true);
      await edit.press("Enter");
      assert.notEqual(await body.getByLabel("Position", { exact: true }).inputValue(), "Cancelled fixture edit");
      if (width === 390 && height === 560) {
        await body.getByLabel("Position", { exact: true }).fill("Saved fixture edit");
        await footer.getByRole("button", { name: "Save employee", exact: true }).tap();
        await dialog.waitFor({ state: "hidden" });
        await page.waitForFunction(() => document.querySelector("[data-ee-write-status]")?.textContent === "Employee saved. Directory refreshed.");
        await edit.press("Enter");
        assert.equal(await body.getByLabel("Position", { exact: true }).inputValue(), "Saved fixture edit");
      }
      layouts++;
      await page.close();
    }
  }
  console.log(`EMPLOYEE_EDITOR_LAYOUT_PASS: ${layouts} layouts; touch, keyboard, Escape, cancellation and saved readback.`);
} finally {
  await browser?.close();
  await server.close();
}
