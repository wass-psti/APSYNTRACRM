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
    viewport: { width: 1440, height: 1000 }
  });
  const errors = [];

  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });

  const url = "http://127.0.0.1:" + address.port +
    "/frontend/tests/fixtures/tradelink-react-host.html";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__tlReady !== null);
  assert.equal(await page.evaluate(() => window.__tlReady), true,
    await page.evaluate(() => window.__tlError || "React host did not become ready."));

  const initial = await page.evaluate(() => {
    const root = document.querySelector("[data-tl-react-root]");
    const editor = document.querySelector('[data-tl-react-component="document-editor"]');
    const form = document.querySelector("[data-tl-react-form]");
    const input = document.querySelector("#customer-name");
    return {
      renderer: root?.dataset.tlRenderer,
      rootReady: root?.dataset.tlReactRoot,
      editorType: editor?.dataset.tlDocumentType,
      formReady: form?.dataset.tlReactForm,
      columns: getComputedStyle(form).gridTemplateColumns,
      inputValue: input?.value,
      scriptCount: document.querySelectorAll("script[data-test-injected]").length,
      unsafeLinkHref: document.querySelector("#unsafe-link")?.getAttribute("href") ?? null,
      unsafeHandler: document.querySelector('[data-action="tradelink-draft-submit"]')
        ?.getAttribute("onclick") ?? null,
      unsafeExecuted: window.__tlUnsafe
    };
  });

  assert.equal(initial.renderer, "react");
  assert.equal(initial.rootReady, "true");
  assert.equal(initial.editorType, "quotation");
  assert.equal(initial.formReady, "true");
  assert.equal(initial.inputValue, "Client A");
  assert.equal(initial.scriptCount, 0);
  assert.equal(initial.unsafeLinkHref, null);
  assert.equal(initial.unsafeHandler, null);
  assert.equal(initial.unsafeExecuted, false);
  assert.equal(initial.columns.trim().split(/\s+/).length, 2,
    "Desktop editor must use a two-column React layout.");

  await page.evaluate(() => {
    const input = document.querySelector("#customer-name");
    input.focus();
    input.value = "Locally edited client";
    input.setSelectionRange(3, 11);
    document.querySelector("#tl-section-terms").open = true;
    window.__tlInputBeforeUpdate = input;
  });

  const updatedMarkup = await page.evaluate(() =>
    window.__tlBuildMarkup({ status: "Updated preview" })
  );
  await page.evaluate(async html => {
    window.__tlLastUpdate = await window.__tlSync({
      container: document.querySelector("#tradelink-react-host"),
      html,
      screen: "drafts:document-1:1",
      userId: "test-user",
      workspaceId: "test-workspace"
    });
  }, updatedMarkup);

  const updated = await page.evaluate(() => {
    const input = document.querySelector("#customer-name");
    return {
      ready: window.__tlLastUpdate,
      sameInput: input === window.__tlInputBeforeUpdate,
      value: input?.value,
      focused: document.activeElement === input,
      selectionStart: input?.selectionStart,
      selectionEnd: input?.selectionEnd,
      termsOpen: document.querySelector("#tl-section-terms")?.open,
      status: document.querySelector("[data-tradelink-draft-preview-status]")?.textContent
    };
  });

  assert.equal(updated.ready, true);
  assert.equal(updated.sameInput, true, "React must reconcile the existing input node.");
  assert.equal(updated.value, "Locally edited client");
  assert.equal(updated.focused, true);
  assert.equal(updated.selectionStart, 3);
  assert.equal(updated.selectionEnd, 11);
  assert.equal(updated.termsOpen, true);
  assert.equal(updated.status, "Updated preview");

  const resetMarkup = await page.evaluate(() =>
    window.__tlBuildMarkup({ clientName: "Reset client", status: "Reset preview" })
  );
  await page.evaluate(async html => {
    window.__tlLastUpdate = await window.__tlSync({
      container: document.querySelector("#tradelink-react-host"),
      html,
      screen: "drafts:document-1:1",
      userId: "test-user",
      workspaceId: "test-workspace"
    });
  }, resetMarkup);
  assert.equal(await page.locator("#customer-name").inputValue(), "Reset client",
    "Intentional form resets must apply new React default values.");

  await page.locator('[data-action="tradelink-draft-submit"]').click();
  assert.equal(await page.evaluate(() => window.__tlActionCount), 1,
    "Existing delegated actions must continue to receive React-rendered events.");
  assert.equal(await page.evaluate(() => window.__tlUnsafe), false,
    "Inline event handlers and injected scripts must not execute.");

  const documentTypes = ["esi", "packing", "delivery", "payment", "quotation", "po"];
  for (const type of documentTypes) {
    await page.evaluate(async documentType => {
      await window.__tlSync({
        container: document.querySelector("#tradelink-react-host"),
        html: window.__tlBuildMarkup({ documentType, clientName: documentType }),
        screen: "drafts:" + documentType,
        userId: "test-user",
        workspaceId: "test-workspace"
      });
    }, type);
    const renderedType = await page.locator(
      '[data-tl-react-component="document-editor"]'
    ).getAttribute("data-tl-document-type");
    assert.equal(renderedType, type);
    assert.equal(await page.locator("#customer-name").inputValue(), type,
      "Switching document modules must not carry unsaved fields into the next editor.");
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLayout = await page.locator("[data-tl-react-form]")
    .evaluate(form => ({
      columns: getComputedStyle(form).gridTemplateColumns,
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth
    }));
  assert.equal(mobileLayout.columns.trim().split(/\s+/).length, 1,
    "Mobile editor must collapse to one column.");
  assert.ok(mobileLayout.documentWidth <= mobileLayout.viewportWidth,
    "Mobile editor must not introduce horizontal page overflow.");

  const oldInput = await page.locator("#customer-name").elementHandle();
  await page.evaluate(async () => {
    await window.__tlSync({
      container: document.querySelector("#tradelink-react-host"),
      html: window.__tlBuildMarkup({ clientName: "Second account" }),
      screen: "drafts:quotation",
      userId: "second-user",
      workspaceId: "test-workspace"
    });
  });
  const newInput = await page.locator("#customer-name").elementHandle();
  assert.notEqual(newInput, oldInput,
    "A changed signed identity must remount the React tree and discard stale form state.");
  assert.equal(await newInput.inputValue(), "Second account");

  assert.deepEqual(errors, [], "React browser acceptance must not emit runtime errors.");
  console.log(JSON.stringify({
    status: "PASS",
    desktopColumns: 2,
    mobileColumns: 1,
    documentTypes,
    persistentRoot: true,
    preservesFocusAndFormValues: true,
    delegatedActions: true,
    unsafeMarkupRemoved: true,
    identityRemount: true
  }));
} finally {
  await browser?.close();
  await server.close();
}
