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
// Compare the actual control boxes, not just CSS class names. The text needs a
// clear lane between both affordances even when application input rules load later.
async function assertSearchGeometry(input, context, { clearVisible = false } = {}) {
  const geometry = await input.evaluate(control => {
    const shell = control.closest(".aps-search-field");
    const mark = shell?.querySelector(":scope > .aps-search-mark");
    const clear = shell?.querySelector(":scope > .aps-search-clear");
    if (!mark?.querySelector("svg") || !clear) return null;
    const field = control.getBoundingClientRect();
    const icon = mark.getBoundingClientRect();
    const end = clear.getBoundingClientRect();
    const style = getComputedStyle(control);
    const rtl = style.direction === "rtl";
    return {
      leadingGap: rtl
        ? icon.left - (field.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight))
        : field.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft) - icon.right,
      trailingGap: rtl
        ? field.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft) - end.right
        : end.left - (field.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight)),
      iconWidth: icon.width,
      clearVisible: !clear.hidden && end.width > 0,
    };
  });
  assert.ok(geometry, context + ": missing search controls");
  assert.ok(geometry.iconWidth > 0, context + ": missing icon");
  assert.ok(geometry.leadingGap >= 4, context + ": icon-to-text gap " + geometry.leadingGap);
  assert.equal(geometry.clearVisible, clearVisible, context + ": clear button visibility");
  if (clearVisible) assert.ok(geometry.trailingGap >= 3, context + ": text-to-clear gap " + geometry.trailingGap);
}
let browser;
try {
  await server.listen();
  const url = "http://127.0.0.1:" + server.httpServer.address().port + "/frontend/tests/fixtures/tradelink-document-editor-layout.html";
  browser = await chromium.launch({
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  });
  let editors = 0, registers = 0, supportingScreens = 0;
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
      assert.equal(await page.getByRole("heading", { name: /^All Documents/ }).count(), 1);
      assert.equal(await page.getByRole("searchbox").count(), 1);
      const query = register.locator('input[name="query"]');
      await assertSearchGeometry(query, width + "/" + theme + "/TradeLink All Documents");
      await query.fill("Q-LAYOUT");
      await assertSearchGeometry(query, width + "/" + theme + "/TradeLink All Documents typed", { clearVisible: true });
      await query.locator("..").getByRole("button", { name: /^Clear / }).click();
      assert.equal(await query.inputValue(), "");
      assert.equal(await page.getByRole("button", { name: "Apply Date Range" }).count(), 1);
      assert.equal(await page.getByRole("link", { name: "Create New Document" }).count(), 1);
      assert.equal(await page.getByText("Q-LAYOUT-FIXTURE", { exact: true }).count(), 1);
      const registerStyle = await page.locator(".tl-records-table").evaluate(table => {
        const row = table.querySelector("thead th");
        const data = table.querySelector("tbody td");
        const scroller = table.closest(".tl-records-scroll");
        return {
          headerHeight: row.getBoundingClientRect().height,
          rowHeight: data.getBoundingClientRect().height,
          rowBackground: getComputedStyle(data).backgroundColor,
          headerBackground: getComputedStyle(table.closest(".tl-document-repository").querySelector(".tl-reference-repository-actions")).backgroundColor,
          listBackground: getComputedStyle(table.closest("[data-tradelink-domain-list]")).backgroundColor,
          contentWidth: scroller.clientWidth,
          documentWidth: document.documentElement.scrollWidth
        };
      });
      assert.ok(registerStyle.headerHeight >= 36 && registerStyle.headerHeight <= 56);
      assert.ok(registerStyle.rowHeight >= 52);
      if (theme === "dark") {
        for (const surface of ["rowBackground", "headerBackground", "listBackground"]) {
          const channels = registerStyle[surface].match(/\d+/g)?.map(Number) || [];
          assert.ok(channels.length >= 3 && Math.max(...channels.slice(0, 3)) < 90, surface + ": " + registerStyle[surface]);
        }
      }
      assert.ok(registerStyle.documentWidth <= width + 1 && registerStyle.contentWidth <= width);
      if (process.env.TRADELINK_PORTAL_SCREENSHOTS && width === 1188) {
        await page.screenshot({ path: process.env.TRADELINK_PORTAL_SCREENSHOTS + "/register-" + theme + ".png" });
      }
      assert.equal(await page.evaluate(params => window.renderDocumentEditorFixture(params), {
        theme, module: "quotation", section: "documents", manager: false,
      }), true);
      assert.equal(await page.getByRole("link", { name: "Create New Document" }).count(), 0);
      assert.equal(await page.locator('[data-tl-tab="create"]').getAttribute("aria-disabled"), "true");
      registers++;
      for (const section of ["activity", "analytics", "manual"]) {
        assert.equal(await page.evaluate(params => window.renderDocumentEditorFixture(params), {
          theme, module: "quotation", section, manager: true,
        }), true);
        const screen = page.locator(`.tl-reference-portal[data-tl-section="${section}"]`);
        if (theme === "light") {
          await page.waitForFunction(() => {
            const active = document.querySelector('.tl-reference-portal-links [aria-current="page"]');
            return active && getComputedStyle(active).color === "rgb(23, 61, 166)";
          }, null, { timeout: 3000 });
        }
        const header = await screen.locator(".tl-reference-topbar").evaluate(el => ({
          direction: getComputedStyle(el).flexDirection,
          height: el.getBoundingClientRect().height,
          logoVisible: el.querySelector(".tl-reference-logo").getBoundingClientRect().width > 0,
          width: document.documentElement.scrollWidth,
          activeColor: getComputedStyle(el.querySelector('[aria-current="page"]')).color,
          brandSubtitle: getComputedStyle(el.querySelector('.tl-reference-brand small')).display,
        }));
        assert.equal(header.direction, "row", section);
        assert.ok(header.height >= 64 && header.logoVisible);
        assert.equal(header.brandSubtitle, "none");
        if (theme === "light") assert.equal(header.activeColor, "rgb(23, 61, 166)", section);
        assert.ok(header.width <= width + 1, section);
        assert.equal(await screen.locator('.tl-reference-portal-links [aria-current="page"]').count(), 1);
        supportingScreens++;
      }
    }
    assert.deepEqual(runtimeErrors, []);
    await page.close();
  }
  let sharedSearchLayouts = 0;
  for (const width of [320, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(url.replace("tradelink-document-editor-layout.html", "search-icon-layout.html"));
    await page.locator('[name="fuelRequests"].aps-search-source').waitFor();
    for (const theme of ["light", "dark"]) {
      await page.evaluate(theme => { document.documentElement.dataset.apsMondayTheme = theme; }, theme);
      for (const name of ["fuelRequests", "fuelActivity", "materials", "tasks", "fundActivity", "tickets", "stations", "items", "manual", "people"]) {
        const input = page.locator(`[name="${name}"]`);
        const context = width + "/" + theme + "/" + name;
        await assertSearchGeometry(input, context);
        const duplicates = await input.evaluate(el => [...el.parentElement.parentElement.children]
          .filter(sibling => sibling.matches('svg, [aria-hidden="true"]') && getComputedStyle(sibling).display !== "none").length);
        assert.equal(duplicates, 0, context + ": duplicate decoration");
        await input.fill("Q-123");
        await assertSearchGeometry(input, context, { clearVisible: true });
        await input.locator("..").getByRole("button", { name: /^Clear / }).click();
        assert.equal(await input.inputValue(), "", context);
        assert.equal(await input.evaluate(el => el === el.ownerDocument.activeElement), true, context);
        sharedSearchLayouts++;
      }
    }
    assert.equal(await page.locator('[name="native"],[name="disabled"],[name="ordinary"]').evaluateAll(
      fields => fields.filter(el => el.closest(".aps-search-field")).length), 0);
    await page.close();
  }
  console.log(JSON.stringify({ status: "PASS", editorLayouts: editors, registerLayouts: registers, supportingScreenLayouts: supportingScreens, sharedSearchLayouts, unchangedPermissionControls: true }));
} finally {
  await browser?.close();
  await server.close();
}
