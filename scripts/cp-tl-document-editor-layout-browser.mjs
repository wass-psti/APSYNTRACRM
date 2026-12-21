import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ logLevel: "error", server: { host: "127.0.0.1", port: 0 } });
const modules = ["quotation", "esi", "packing", "delivery", "payment", "po"];
const formFields = {
  quotation: '[name="quoteStatus"]',
  esi: '[name="paymentBankAccountId"]',
  packing: '[name="referenceNumber"]',
  delivery: '[name="drIncludePricing"]',
  payment: '[name="paymentForm"]',
  po: '[name="targetDeliveryDate"]',
};
let browser;
try {
  await server.listen();
  const url = "http://127.0.0.1:" + server.httpServer.address().port + "/frontend/tests/fixtures/tradelink-document-editor-layout.html";
  browser = await chromium.launch({
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  });
  let editors = 0, registers = 0;
  for (const width of [320, 768, 1188, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const runtimeErrors = [];
    page.on("pageerror", e => runtimeErrors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => typeof window.renderDocumentEditorFixture === "function");
    for (const theme of ["light", "dark"]) {
      for (const module of modules) {
        const context = width + "/" + theme + "/" + module;
        assert.equal(await page.evaluate(params => window.renderDocumentEditorFixture(params), { theme, module, section: "drafts", manager: true }), true);
        await page.locator('.tl-app-nav-links [aria-current="page"]').waitFor();
        await page.waitForFunction(() => {
          const active = document.querySelector('.tl-app-nav-links [aria-current="page"]');
          const other = document.querySelector('.tl-app-nav-links a:not([aria-current])');
          return active && other && getComputedStyle(active).backgroundColor !== getComputedStyle(other).backgroundColor;
        }, null, { timeout: 3000 });
        const bounds = await page.evaluate(() => {
          const el = selector => document.querySelector(selector);
          const boundsFor = selector => el(selector).getBoundingClientRect().toJSON();
          const tabs = el(".tl-app-nav-links");
          const doc = el("#tl-section-document");
          const client = el("#tl-section-client");
          const active = el('.tl-app-nav-links [aria-current="page"]');
          return {
            tabCount: tabs.querySelectorAll("a").length,
            tabDirection: getComputedStyle(tabs).flexDirection,
            tabOverflow: getComputedStyle(tabs).overflowX,
            tabWrap: getComputedStyle(tabs).flexWrap,
            tabScrollWidth: tabs.scrollWidth, tabClientWidth: tabs.clientWidth,
            document: doc.getBoundingClientRect().toJSON(), client: client.getBoundingClientRect().toJSON(),
            toolbar: boundsFor(".tl-reference-document-topcard"),
            nav: boundsFor(".tl-app-nav-links"),
            documentWidth: document.documentElement.scrollWidth,
            activeBG: getComputedStyle(active).backgroundColor,
            inactiveBG: getComputedStyle(tabs.querySelector("a:not([aria-current])")).backgroundColor,
          };
        });
        assert.equal(bounds.tabCount, 6, context);
        assert.equal(bounds.tabDirection, "row", context);
        assert.equal(bounds.tabOverflow, "auto", context);
        if (width === 320) {
          assert.equal(bounds.tabWrap, "wrap", context);
          assert.ok(bounds.tabScrollWidth <= bounds.tabClientWidth + 1, context);
        }
        assert.ok(bounds.toolbar.bottom <= bounds.nav.top + 1, context);
        assert.ok(bounds.document.bottom <= bounds.client.top + 1, context);
        assert.ok(Math.abs(bounds.document.width - bounds.client.width) < 1, context);
        assert.notEqual(bounds.activeBG, bounds.inactiveBG, context);
        assert.ok(bounds.documentWidth <= width + 1, context);
        assert.equal(await page.getByRole("button", { name: "Save", exact: true }).isEnabled(), true, context);
        assert.equal(await page.getByRole("button", { name: "Print PDF", exact: true }).isEnabled(), false, context);
        assert.equal(await page.getByRole("button", { name: "Templates", exact: true }).isEnabled(), false, context);
        assert.equal(await page.locator(`[data-tl-editor-module="${module}"]`).count(), 1, context);
        assert.equal(await page.locator(formFields[module]).count(), 1, context);
        const party = await page.locator("#tl-section-client h4").textContent();
        assert.equal(party, module === "po" ? "Supplier Information" : "Client Information", context);
        if (module === "delivery") {
          assert.equal(await page.locator(formFields.delivery).isChecked(), false, context);
          assert.ok(await page.locator("[data-tl-delivery-serial]").first().isVisible(), context);
        }
        if (module === "payment") {
          assert.equal(await page.locator(formFields.payment).inputValue(), "cash", context);
          assert.equal(await page.locator('[data-tl-payment-instrument="cheque"]').isVisible(), false, context);
        }
        if (process.env.TRADELINK_EDITOR_SCREENSHOTS && width === 1188 && theme === "light") {
          await page.screenshot({ path: process.env.TRADELINK_EDITOR_SCREENSHOTS + "/" + module + ".png" });
        }
        editors++;
      }
      assert.equal(await page.evaluate(params => window.renderDocumentEditorFixture(params), {
        theme, module: "quotation", section: "documents", manager: true,
      }), true);
      assert.equal(await page.locator("[data-tl-editor-module]").count(), 0);
      const register = page.locator('.tl-reference-portal[data-tl-section="documents"]');
      assert.equal(await register.evaluate(el => getComputedStyle(el).getPropertyValue("--tl-vibe-panel").trim()), "");
      registers++;
    }
    assert.deepEqual(runtimeErrors, []);
    await page.close();
  }
  console.log(JSON.stringify({ status: "PASS", editorLayouts: editors, untouchedRegisterLayouts: registers, unchangedPermissionControls: true }));
} finally {
  await browser?.close();
  await server.close();
}
