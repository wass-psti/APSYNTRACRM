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
  await page.route("**/favicon.ico", route =>
    route.fulfill({ status: 204, body: "" })
  );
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
      textareas: Array.from(document.querySelectorAll("textarea[name]")).map(element => ({
        name: element.name,
        tag: element.tagName,
        value: element.value
      })),
      scriptCount: document.querySelectorAll("script[data-test-injected]").length,
      unsafeHandler: document.querySelector('[data-action="tradelink-draft-submit"]')
        ?.getAttribute("onclick") ?? null,
      unsafeExecuted: window.__tlUnsafe
    };
  });

  assert.equal(initial.renderer, "react");
  assert.equal(await page.locator('[data-tl-tab="documents"] svg[data-app-icon="documents"]').count(), 1);
  assert.equal(await page.locator('.tl-reference-logo svg[data-app-icon="brand"]').count(), 1);
  assert.equal(await page.locator('[data-action="tradelink-draft-submit"][data-slot="button"] svg[data-app-icon="save"]').count(), 1);
  assert.equal(await page.locator('[data-action="tradelink-draft-move-line"] svg[data-app-icon="arrow-up"]').count(), 1);
  assert.equal((await page.locator('[data-tl-tab="documents"]').innerText()).trim(), "All Documents");
  assert.equal((await page.locator('[data-action="tradelink-draft-submit"]').innerText()).trim(), "Save Changes");
  assert.equal(await page.locator('[data-app-icon="save"]').getAttribute("aria-hidden"), "true");
  assert.equal(initial.rootReady, "true");
  assert.equal(initial.editorType, "quotation");
  assert.equal(initial.formReady, "true");
  assert.equal(initial.inputValue, "Client A");
  assert.deepEqual(initial.textareas, [
    { name: "customerAddress", tag: "TEXTAREA", value: "Test address" },
    { name: "lineDescription", tag: "TEXTAREA", value: "Test item" },
    { name: "remarks", tag: "TEXTAREA", value: "Test note" },
    { name: "terms", tag: "TEXTAREA", value: "Test terms" }
  ], "All existing multiline fields must remain editable textarea controls.");
  assert.equal(initial.scriptCount, 0);
  assert.equal(initial.unsafeHandler, null);
  assert.equal(initial.unsafeExecuted, false);
  assert.equal(initial.columns.trim().split(/\s+/).length, 2,
    "Desktop editor must use a two-column React layout.");

  await page.evaluate(() => {
    const input = document.querySelector("#customer-name");
    input.focus();
    input.value = "Locally edited client";
    input.setSelectionRange(3, 11);
    const description = document.querySelector('textarea[name="lineDescription"]');
    document.querySelector('textarea[name="customerAddress"]').value = "Locally edited address";
    description.value = "Locally edited item";
    document.querySelector('textarea[name="remarks"]').value = "Locally edited notes";
    document.querySelector('textarea[name="terms"]').value = "Locally edited terms";
    window.__tlTextareaBeforeUpdate = description;
    window.__tlLineItemBeforeUpdate = document.querySelector("[data-tradelink-line-item]");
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
      status: document.querySelector("[data-tradelink-draft-preview-status]")?.textContent,
      sameTextarea: document.querySelector('textarea[name="lineDescription"]') === window.__tlTextareaBeforeUpdate,
      addressValue: document.querySelector('textarea[name="customerAddress"]')?.value,
      descriptionValue: document.querySelector('textarea[name="lineDescription"]')?.value,
      remarksValue: document.querySelector('textarea[name="remarks"]')?.value,
      termsValue: document.querySelector('textarea[name="terms"]')?.value,
      sameLineItem: document.querySelector("[data-tradelink-line-item]") === window.__tlLineItemBeforeUpdate
    };
  });

  assert.equal(updated.ready, true);
  assert.equal(updated.sameInput, true, "React must reconcile the existing input node.");
  assert.equal(updated.value, "Locally edited client");
  assert.equal(updated.sameTextarea, true, "React must reconcile the existing multiline control.");
  assert.equal(updated.addressValue, "Locally edited address");
  assert.equal(updated.descriptionValue, "Locally edited item");
  assert.equal(updated.remarksValue, "Locally edited notes");
  assert.equal(updated.termsValue, "Locally edited terms");
  assert.equal(updated.sameLineItem, true, "React must preserve the existing line-item DOM identity.");
  assert.equal(updated.focused, true);
  assert.equal(updated.selectionStart, 3);
  assert.equal(updated.selectionEnd, 11);
  assert.equal(updated.termsOpen, true);
  assert.equal(updated.status, "Updated preview");

  await page.evaluate(() => {
    const description = document.querySelector('textarea[name="lineDescription"]');
    description.focus();
    description.setSelectionRange(2, 9);
    window.__tlFocusedTextareaBeforeUpdate = description;
  });
  const secondMarkup = await page.evaluate(() =>
    window.__tlBuildMarkup({ status: "Second preview" })
  );
  await page.evaluate(async html => {
    window.__tlSecondUpdate = await window.__tlSync({
      container: document.querySelector("#tradelink-react-host"),
      html,
      screen: "drafts:document-1:1",
      userId: "test-user",
      workspaceId: "test-workspace"
    });
  }, secondMarkup);
  const textareaFocus = await page.evaluate(() => {
    const description = document.querySelector('textarea[name="lineDescription"]');
    return {
      ready: window.__tlSecondUpdate,
      sameNode: description === window.__tlFocusedTextareaBeforeUpdate,
      focused: document.activeElement === description,
      selectionStart: description?.selectionStart,
      selectionEnd: description?.selectionEnd,
      value: description?.value
    };
  });
  assert.equal(textareaFocus.ready, true);
  assert.equal(textareaFocus.sameNode, true);
  assert.equal(textareaFocus.focused, true);
  assert.equal(textareaFocus.selectionStart, 2);
  assert.equal(textareaFocus.selectionEnd, 9);
  assert.equal(textareaFocus.value, "Locally edited item");

  const resetMarkup = await page.evaluate(() =>
    window.__tlBuildMarkup({
      clientName: "Reset client",
      customerAddress: "Reset address",
      lineDescription: "Reset item",
      remarks: "Reset note",
      terms: "Reset terms",
      status: "Reset preview"
    })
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
  assert.equal(await page.locator('textarea[name="customerAddress"]').inputValue(), "Reset address");
  assert.equal(await page.locator('textarea[name="lineDescription"]').inputValue(), "Reset item");
  assert.equal(await page.locator('textarea[name="remarks"]').inputValue(), "Reset note");
  assert.equal(await page.locator('textarea[name="terms"]').inputValue(), "Reset terms");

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
    assert.equal(await page.locator('textarea[name="lineDescription"]').inputValue(), "Test item",
      "Every document type must retain its editable multiline item description.");
    assert.equal(await page.locator('textarea[name="customerAddress"]').count(),
      type === "quotation" ? 1 : 0,
      "The quotation-only client address field must follow the existing document contract.");
  }

  await page.evaluate(() => {
    window.__tlInputBeforeRevisionChange = document.querySelector("#customer-name");
  });
  await page.evaluate(async () => {
    await window.__tlSync({
      container: document.querySelector("#tradelink-react-host"),
      html: window.__tlBuildMarkup({ documentType: "quotation", clientName: "Revision two" }),
      screen: "drafts:document-1:2",
      userId: "test-user",
      workspaceId: "test-workspace"
    });
  });
  const revisionRemounted = await page.evaluate(() =>
    document.querySelector("#customer-name") !== window.__tlInputBeforeRevisionChange
  );
  assert.equal(revisionRemounted, true,
    "Changing the selected document revision must reinitialize the editor.");

  const lineIdentity = await page.evaluate(async () => {
    const container = document.querySelector("#tradelink-react-host");
    const sync = async lineItems => window.__tlSync({
      container,
      html: window.__tlBuildMarkup({ lineItems }),
      screen: "drafts:line-identity",
      userId: "test-user",
      workspaceId: "test-workspace"
    });
    const ids = rows => rows.map(row =>
      row.querySelector('[name="lineId"]')?.value || ""
    );

    const initialReady = await sync([
      { id: "line-test-1", description: "First item" },
      { id: "line-test-2", description: "Second item" }
    ]);
    const initialRows = Array.from(container.querySelectorAll("[data-tradelink-line-item]"));
    const originalNodes = new Map(initialRows.map(row => [
      row.querySelector('[name="lineId"]').value,
      row
    ]));
    for (const [id, row] of originalNodes) {
      row.querySelector('textarea[name="lineDescription"]').value =
        "Locally edited " + id;
    }

    const reorderReady = await sync([
      { id: "line-test-2", description: "Second item" },
      { id: "line-test-1", description: "First item" }
    ]);
    const reorderedRows = Array.from(container.querySelectorAll("[data-tradelink-line-item]"));
    const reorderPreserved =
      reorderedRows[0] === originalNodes.get("line-test-2") &&
      reorderedRows[1] === originalNodes.get("line-test-1");
    const reorderValues = reorderedRows.map(row =>
      row.querySelector('textarea[name="lineDescription"]').value
    );

    const addReady = await sync([
      { id: "line-test-2", description: "Second item" },
      { id: "line-test-1", description: "First item" },
      { id: "line-test-3", description: "Third item" }
    ]);
    const addedRows = Array.from(container.querySelectorAll("[data-tradelink-line-item]"));
    const addPreserved =
      addedRows[0] === originalNodes.get("line-test-2") &&
      addedRows[1] === originalNodes.get("line-test-1") &&
      addedRows[2] !== originalNodes.get("line-test-1") &&
      ids(addedRows).join(",") === "line-test-2,line-test-1,line-test-3";

    const removeReady = await sync([
      { id: "line-test-2", description: "Second item" },
      { id: "line-test-3", description: "Third item" }
    ]);
    const remainingRows = Array.from(container.querySelectorAll("[data-tradelink-line-item]"));
    const removePreserved =
      remainingRows[0] === originalNodes.get("line-test-2") &&
      remainingRows[1] === addedRows[2] &&
      ids(remainingRows).join(",") === "line-test-2,line-test-3";

    return {
      ready: initialReady && reorderReady && addReady && removeReady,
      initialIds: ids(initialRows),
      reorderedIds: ids(reorderedRows),
      reorderPreserved,
      reorderValues,
      addPreserved,
      removePreserved,
      remainingIds: ids(remainingRows)
    };
  });
  assert.equal(lineIdentity.ready, true, JSON.stringify(lineIdentity));
  assert.deepEqual(lineIdentity.initialIds, ["line-test-1", "line-test-2"]);
  assert.deepEqual(lineIdentity.reorderedIds, ["line-test-2", "line-test-1"]);
  assert.equal(lineIdentity.reorderPreserved, true,
    "React must move existing line-item DOM nodes by persistent UUID.");
  assert.deepEqual(lineIdentity.reorderValues, [
    "Locally edited line-test-2",
    "Locally edited line-test-1"
  ], "Unsaved values must stay attached to their line IDs after reordering.");
  assert.equal(lineIdentity.addPreserved, true,
    "Adding a line must retain existing line-item DOM nodes.");
  assert.equal(lineIdentity.removePreserved, true,
    "Removing a line must retain the remaining line-item DOM nodes.");

  // Reproduce the signed tablet failure with production line markup and
  // a CRM-width-constrained editor, including the rightmost row controls.
  for (const scenario of [
    { width: 1440, editorWidth: 1120 },
    { width: 1024, editorWidth: 700 },
    { width: 837, editorWidth: 527 },
    { width: 390, editorWidth: 390 }
  ]) {
    await page.setViewportSize({ width: scenario.width, height: 900 });
    await page.locator("#tradelink-react-host").evaluate((host, width) => {
      host.style.maxWidth = width + "px";
    }, scenario.editorWidth);
    const layout = await page.locator("[data-tl-react-form]").evaluate(form => ({
      formClient: form.clientWidth,
      formScroll: form.scrollWidth,
      rows: Array.from(form.querySelectorAll("[data-tradelink-line-item]")).map(row => {
        const bounds = row.getBoundingClientRect();
        const actions = row.querySelector(".tl-ref-item-actions");
        const actionBounds = actions.getBoundingClientRect();
        return {
          client: row.clientWidth,
          scroll: row.scrollWidth,
          left: bounds.left,
          right: bounds.right,
          actionLeft: actionBounds.left,
          actionRight: actionBounds.right,
          controls: actions.querySelectorAll("button").length
        };
      })
    }));
    console.log("TradeLink constrained editor:", JSON.stringify({ ...scenario, ...layout }));
    assert.ok(layout.formScroll <= layout.formClient + 1, "Constrained form overflow");
    assert.ok(layout.rows.length > 0);
    for (const row of layout.rows) {
      assert.equal(row.controls, 4, "All production line controls must exist");
      assert.ok(row.scroll <= row.client + 1, "Line row overflow");
      assert.ok(row.actionLeft >= row.left - 1 && row.actionRight <= row.right + 1,
        "Line actions must remain inside their row");
    }
  }
  await page.locator("#tradelink-react-host").evaluate(host => {
    host.style.removeProperty("max-width");
  });

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLayout = await page.locator("[data-tl-react-form]")
    .evaluate(form => {
      const offenders = Array.from(document.querySelectorAll("body *"))
        .map(element => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            tag: element.tagName,
            id: element.id,
            className: typeof element.className === "string" ? element.className : "",
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
            overflowX: style.overflowX
          };
        })
        .filter(element =>
          element.right > window.innerWidth + 1 || element.left < -1
        )
        .sort((left, right) => right.right - left.right)
        .slice(0, 15);
      return {
        columns: getComputedStyle(form).gridTemplateColumns,
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        offenders
      };
    });
  console.log("TradeLink mobile layout:", JSON.stringify(mobileLayout));
  assert.equal(mobileLayout.columns.trim().split(/\s+/).length, 1,
    "Mobile editor must collapse to one column.");
  assert.ok(mobileLayout.documentWidth <= mobileLayout.viewportWidth,
    "Mobile editor must not introduce horizontal page overflow.");

  await page.evaluate(() => {
    window.__tlInputBeforeUserChange = document.querySelector("#customer-name");
  });
  await page.evaluate(async () => {
    await window.__tlSync({
      container: document.querySelector("#tradelink-react-host"),
      html: window.__tlBuildMarkup({ clientName: "Second account" }),
      screen: "drafts:quotation",
      userId: "second-user",
      workspaceId: "test-workspace"
    });
  });
  const userRemounted = await page.evaluate(() =>
    document.querySelector("#customer-name") !== window.__tlInputBeforeUserChange
  );
  assert.equal(userRemounted, true,
    "A changed signed identity must remount the React tree and discard stale form state.");
  assert.equal(await page.locator("#customer-name").inputValue(), "Second account");

  await page.evaluate(() => {
    window.__tlInputBeforeWorkspaceChange = document.querySelector("#customer-name");
  });
  await page.evaluate(async () => {
    await window.__tlSync({
      container: document.querySelector("#tradelink-react-host"),
      html: window.__tlBuildMarkup({ clientName: "Second workspace" }),
      screen: "drafts:quotation",
      userId: "second-user",
      workspaceId: "second-workspace"
    });
  });
  const workspaceRemounted = await page.evaluate(() =>
    document.querySelector("#customer-name") !== window.__tlInputBeforeWorkspaceChange
  );
  assert.equal(workspaceRemounted, true,
    "A changed workspace must dispose the previous React root and form state.");
  assert.equal(await page.locator("#customer-name").inputValue(), "Second workspace");

  await page.locator("#customer-name").evaluate(input => {
    input.value = "Delegated event";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.locator("form[data-tradelink-draft-form]").evaluate(form => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  const lineItem = page.locator("[data-tradelink-line-item]");
  await lineItem.dispatchEvent("dragstart", { bubbles: true, cancelable: true });
  await lineItem.dispatchEvent("dragover", { bubbles: true, cancelable: true });
  await lineItem.dispatchEvent("drop", { bubbles: true, cancelable: true });
  const delegatedEvents = await page.evaluate(() => ({ ...window.__tlDelegatedEvents }));
  for (const eventType of ["input", "change", "submit", "dragstart", "dragover", "drop"]) {
    assert.ok(delegatedEvents[eventType] > 0,
      "React-rendered elements must bubble the existing " + eventType + " event.");
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  const visualReady = await page.evaluate(async () => window.__tlSync({
    container: document.querySelector("#tradelink-react-host"),
    html: window.__tlBuildVisualMarkup(),
    screen: "visual-acceptance",
    userId: "visual-user",
    workspaceId: "visual-workspace"
  }));
  assert.equal(visualReady, true, "The complete TradeLink visual fixture must mount in React.");
  await page.locator("#tradelink-react-host").evaluate(host => {
    host.style.maxWidth = "1120px";
  });

  const visualDesktop = await page.evaluate(() => {
    const root = document.querySelector(".tl-react-app-root");
    const tabs = root.querySelectorAll(".tl-reference-portal-links [data-app-icon]");
    const modules = root.querySelectorAll(".tl-module-short [data-app-icon]");
    const actions = Array.from(root.querySelectorAll(".tl-visual-action-catalog [data-action]"));
    const unmappedActions = actions.filter(button => !button.querySelector("[data-app-icon]"));
    const legacyGlyphs = Array.from(root.querySelectorAll('.tl-reference-portal [aria-hidden="true"]'))
      .filter(element => /^[▦☷◷▥▤♙♲⠿↑↓＋›✓×⌕↻↗⌄←→⋯]+$/u.test(element.textContent.trim()));
    const moduleLinks = root.querySelector(".tl-app-nav-links");
    const form = root.querySelector("form[data-tradelink-draft-form]");
    const kpis = root.querySelector(".tl-analytics-kpis");
    const topbar = root.querySelector(".tl-reference-topbar");
    const totals = root.querySelector("#tl-section-totals");
    const discountFields = totals.querySelector(".tl-ref-total-discount-fields");
    const discountChildren = Array.from(discountFields.children).map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        center: (rect.top + rect.bottom) / 2,
        gridColumn: style.gridColumn
      };
    });
    const discountRows = children => {
      const centers = children.map(element => element.center).sort((a, b) => a - b);
      const rows = [];
      for (const center of centers) {
        const last = rows[rows.length - 1];
        if (last === undefined || Math.abs(center - last) > 2) rows.push(center);
        else rows[rows.length - 1] = (last + center) / 2;
      }
      return rows.length;
    };
    const amountMetrics = selector => {
      const element = totals.querySelector(selector);
      const bounds = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        text: element.textContent.trim(),
        whiteSpace: style.whiteSpace,
        height: bounds.height,
        lineHeight: parseFloat(style.lineHeight) || bounds.height
      };
    };
    return {
      tabIcons: tabs.length,
      moduleIcons: modules.length,
      actionCount: actions.length,
      actionIconCount: actions.length - unmappedActions.length,
      unmappedActions: unmappedActions.map(button => button.getAttribute("data-action")),
      legacyGlyphCount: legacyGlyphs.length,
      moduleColumns: getComputedStyle(moduleLinks).gridTemplateColumns.trim().split(/\s+/).length,
      editorColumns: getComputedStyle(form).gridTemplateColumns.trim().split(/\s+/).length,
      analyticsColumns: getComputedStyle(kpis).gridTemplateColumns.trim().split(/\s+/).length,
      topbarRadius: getComputedStyle(topbar).borderRadius,
      totalsRows: totals.querySelectorAll(".tl-draft-finance-results > div").length,
      totalsPanelWidth: totals.clientWidth,
      totalsPanelScrollWidth: totals.scrollWidth,
      discountDisplay: getComputedStyle(discountFields).display,
      discountGridColumns: getComputedStyle(discountFields).gridTemplateColumns,
      discountRows: discountRows(discountChildren),
      discountChildren,
      discountWidth: discountFields.clientWidth,
      discountScrollWidth: discountFields.scrollWidth,
      vatAmount: amountMetrics('[data-tradelink-draft-amount="vat"]'),
      grandAmount: amountMetrics('[data-tradelink-draft-amount="total"]'),
      repositoryTable: Boolean(root.querySelector(".tl-document-repository .tl-records-table")),
      activityCard: Boolean(root.querySelector(".tl-activity-card")),
      analyticsCard: Boolean(root.querySelector(".tl-analytics-card")),
      manualSearch: Boolean(root.querySelector(".tl-manual-search-control")),
      manualTopics: root.querySelectorAll(".tl-manual-section").length,
      manualLayoutColumns: getComputedStyle(root.querySelector(".tl-manual-layout")).gridTemplateColumns.trim().split(/\s+/).length,
      manualStepsColumns: getComputedStyle(root.querySelector(".tl-manual-steps")).gridTemplateColumns.trim().split(/\s+/).length,
      rowMenuIcon: root.querySelectorAll('.tl-ref-row-action-trigger svg[data-app-icon="more"]').length,
      rowMenu: Boolean(root.querySelector(".tl-ref-actions-menu[popover]")),
      dialog: Boolean(root.querySelector('[role="dialog"]'))
    };
  });
  assert.equal(visualDesktop.tabIcons, 5, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.moduleIcons, 6, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.actionCount, 47, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.actionIconCount, 47, JSON.stringify(visualDesktop));
  assert.deepEqual(visualDesktop.unmappedActions, []);
  assert.equal(visualDesktop.legacyGlyphCount, 0, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.moduleColumns, 3, JSON.stringify(visualDesktop));
  // Match the production editor contract: two desktop tracks, one on mobile.
  assert.equal(visualDesktop.editorColumns, 2, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.analyticsColumns, 6, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.repositoryTable, true);
  assert.equal(visualDesktop.activityCard, true);
  assert.equal(visualDesktop.analyticsCard, true);
  assert.equal(visualDesktop.manualSearch, true);
  assert.equal(visualDesktop.manualTopics, 7, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.manualLayoutColumns, 2, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.manualStepsColumns, 3, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.rowMenuIcon, 1, JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.rowMenu, true);
  assert.equal(visualDesktop.dialog, true);
  assert.equal(visualDesktop.totalsRows, 5, JSON.stringify(visualDesktop));
  assert.ok(visualDesktop.totalsPanelWidth > 0);
  assert.ok(visualDesktop.totalsPanelScrollWidth <= visualDesktop.totalsPanelWidth + 1,
    "The totals panel must not overflow its container.");
  assert.equal(visualDesktop.discountDisplay, "grid", JSON.stringify(visualDesktop));
  assert.equal(visualDesktop.discountRows, 1, JSON.stringify(visualDesktop));
  assert.ok(visualDesktop.discountScrollWidth <= visualDesktop.discountWidth + 1,
    "Discount controls must fit on one desktop row.");
  assert.equal(visualDesktop.vatAmount.text, "9,360.00");
  assert.equal(visualDesktop.vatAmount.whiteSpace, "nowrap");
  assert.ok(visualDesktop.vatAmount.height <= visualDesktop.vatAmount.lineHeight + 1,
    "VAT must remain on a single line.");
  assert.equal(visualDesktop.grandAmount.text, "87,360.00");
  assert.equal(visualDesktop.grandAmount.whiteSpace, "nowrap");
  assert.ok(visualDesktop.grandAmount.height <= visualDesktop.grandAmount.lineHeight + 1,
    "The grand total must remain on a single line.");

  const fallbackTotals = await page.evaluate(() => {
    const host = document.createElement("div");
    host.className = "aps-tradelink-app";
    host.innerHTML = '<div class="tl-reference-portal">' + window.__tlTotalsMarkup() + '</div>';
    document.body.append(host);
    const panel = host.querySelector("#tl-section-totals");
    const fields = panel.querySelector(".tl-ref-total-discount-fields");
    const discountChildren = Array.from(fields.children).map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { tag: element.tagName, top: rect.top, left: rect.left, width: rect.width, height: rect.height, center: (rect.top + rect.bottom) / 2, gridColumn: style.gridColumn };
    });
    const discountRows = children => {
      const centers = children.map(element => element.center).sort((a, b) => a - b);
      const rows = [];
      for (const center of centers) {
        const last = rows[rows.length - 1];
        if (last === undefined || Math.abs(center - last) > 2) rows.push(center);
        else rows[rows.length - 1] = (last + center) / 2;
      }
      return rows.length;
    };
    const vat = panel.querySelector('[data-tradelink-draft-amount="vat"]');
    const result = {
      rows: panel.querySelectorAll(".tl-draft-finance-results > div").length,
      discountDisplay: getComputedStyle(fields).display,
      discountGridColumns: getComputedStyle(fields).gridTemplateColumns,
      discountRows: discountRows(discountChildren),
      discountChildren,
      scrollWidth: panel.scrollWidth,
      clientWidth: panel.clientWidth,
      vatWhiteSpace: getComputedStyle(vat).whiteSpace,
      vatText: vat.textContent.trim()
    };
    host.remove();
    return result;
  });
  assert.equal(fallbackTotals.rows, 5, JSON.stringify(fallbackTotals));
  assert.equal(fallbackTotals.discountDisplay, "grid", JSON.stringify(fallbackTotals));
  assert.equal(fallbackTotals.discountRows, 1, JSON.stringify(fallbackTotals));
  assert.ok(fallbackTotals.scrollWidth <= fallbackTotals.clientWidth + 1,
    "Legacy fallback totals must not overflow.");
  assert.equal(fallbackTotals.vatWhiteSpace, "nowrap");
  assert.equal(fallbackTotals.vatText, "9,360.00");

  await page.locator("#tradelink-react-host").evaluate(host => {
    host.style.removeProperty("max-width");
  });

  const themeAppearance = await page.evaluate(() => {
    const panel = document.querySelector(".tl-reference-topbar");
    const totals = document.querySelector("#tl-section-totals");
    document.documentElement.dataset.apsMondayTheme = "dark";
    const darkBackground = getComputedStyle(panel).backgroundColor;
    const totalsDarkBackground = getComputedStyle(totals).backgroundColor;
    document.documentElement.dataset.apsMondayTheme = "light";
    const lightBackground = getComputedStyle(panel).backgroundColor;
    const totalsLightBackground = getComputedStyle(totals).backgroundColor;
    return { darkBackground, lightBackground, totalsDarkBackground, totalsLightBackground };
  });
  assert.notEqual(themeAppearance.darkBackground, themeAppearance.lightBackground,
    "TradeLink panels must visibly change between light and dark themes.");
  assert.notEqual(themeAppearance.totalsDarkBackground, themeAppearance.totalsLightBackground,
    "The totals panel must retain readable light and dark theme surfaces.");

  await page.setViewportSize({ width: 390, height: 844 });
  const visualMobile = await page.evaluate(() => {
    const root = document.querySelector(".tl-react-app-root");
    const columns = selector => getComputedStyle(root.querySelector(selector))
      .gridTemplateColumns.trim().split(/\s+/).length;
    const totals = root.querySelector("#tl-section-totals");
    const discountFields = totals.querySelector(".tl-ref-total-discount-fields");
    const discountChildren = Array.from(discountFields.children).map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        center: (rect.top + rect.bottom) / 2,
        gridColumn: style.gridColumn
      };
    });
    const discountRows = children => {
      const centers = children.map(element => element.center).sort((a, b) => a - b);
      const rows = [];
      for (const center of centers) {
        const last = rows[rows.length - 1];
        if (last === undefined || Math.abs(center - last) > 2) rows.push(center);
        else rows[rows.length - 1] = (last + center) / 2;
      }
      return rows.length;
    };
    const vatAmount = totals.querySelector('[data-tradelink-draft-amount="vat"]');
    const vatBounds = vatAmount.getBoundingClientRect();
    const vatStyle = getComputedStyle(vatAmount);
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      totalsPanelWidth: totals.clientWidth,
      totalsPanelScrollWidth: totals.scrollWidth,
      discountDisplay: getComputedStyle(discountFields).display,
      discountGridColumns: getComputedStyle(discountFields).gridTemplateColumns,
      discountRows: discountRows(discountChildren),
      discountChildren,
      discountWidth: discountFields.clientWidth,
      discountScrollWidth: discountFields.scrollWidth,
      vatWhiteSpace: vatStyle.whiteSpace,
      vatHeight: vatBounds.height,
      vatLineHeight: parseFloat(vatStyle.lineHeight) || vatBounds.height,
      moduleColumns: columns(".tl-app-nav-links"),
      editorColumns: columns("form[data-tradelink-draft-form]"),
      analyticsColumns: columns(".tl-analytics-kpis"),
      manualLayoutColumns: columns(".tl-manual-layout"),
      manualStepsColumns: columns(".tl-manual-steps")
    };
  });
  assert.equal(visualMobile.moduleColumns, 2, JSON.stringify(visualMobile));
  assert.equal(visualMobile.editorColumns, 1, JSON.stringify(visualMobile));
  assert.equal(visualMobile.analyticsColumns, 2, JSON.stringify(visualMobile));
  assert.equal(visualMobile.manualLayoutColumns, 1, JSON.stringify(visualMobile));
  assert.equal(visualMobile.manualStepsColumns, 1, JSON.stringify(visualMobile));
  assert.ok(visualMobile.documentWidth <= visualMobile.viewportWidth,
    "The complete TradeLink visual system must not introduce mobile page overflow.");
  assert.ok(visualMobile.totalsPanelScrollWidth <= visualMobile.totalsPanelWidth + 1,
    "Mobile totals must not overflow their panel.");
  assert.equal(visualMobile.discountDisplay, "grid", JSON.stringify(visualMobile));
  assert.equal(visualMobile.discountRows, 2, JSON.stringify(visualMobile));
  assert.ok(visualMobile.discountScrollWidth <= visualMobile.discountWidth + 1,
    "Mobile discount controls must fit their row.");
  assert.equal(visualMobile.vatWhiteSpace, "nowrap");
  assert.ok(visualMobile.vatHeight <= visualMobile.vatLineHeight + 1,
    "Mobile VAT amounts must remain on one line.");

  await page.setViewportSize({ width: 320, height: 844 });
  const compactTotals = await page.evaluate(() => {
    const panel = document.querySelector("#tl-section-totals");
    const fields = panel.querySelector(".tl-ref-total-discount-fields");
    const discountChildren = Array.from(fields.children).map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { tag: element.tagName, top: rect.top, left: rect.left, width: rect.width, height: rect.height, center: (rect.top + rect.bottom) / 2, gridColumn: style.gridColumn };
    });
    const discountRows = children => {
      const centers = children.map(element => element.center).sort((a, b) => a - b);
      const rows = [];
      for (const center of centers) {
        const last = rows[rows.length - 1];
        if (last === undefined || Math.abs(center - last) > 2) rows.push(center);
        else rows[rows.length - 1] = (last + center) / 2;
      }
      return rows.length;
    };
    const vat = panel.querySelector('[data-tradelink-draft-amount="vat"]');
    const bounds = vat.getBoundingClientRect();
    const style = getComputedStyle(vat);
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      panelWidth: panel.clientWidth,
      panelScrollWidth: panel.scrollWidth,
      discountDisplay: getComputedStyle(fields).display,
      discountGridColumns: getComputedStyle(fields).gridTemplateColumns,
      discountRows: discountRows(discountChildren),
      discountChildren,
      vatWhiteSpace: style.whiteSpace,
      vatHeight: bounds.height,
      vatLineHeight: parseFloat(style.lineHeight) || bounds.height
    };
  });
  assert.ok(compactTotals.documentWidth <= compactTotals.viewportWidth,
    "320px totals layout must not create horizontal page overflow.");
  assert.ok(compactTotals.panelScrollWidth <= compactTotals.panelWidth + 1,
    "320px totals panel must not overflow.");
  assert.equal(compactTotals.discountDisplay, "grid", JSON.stringify(compactTotals));
  assert.equal(compactTotals.discountRows, 3, JSON.stringify(compactTotals));
  assert.equal(compactTotals.vatWhiteSpace, "nowrap");
  assert.ok(compactTotals.vatHeight <= compactTotals.vatLineHeight + 1,
    "320px VAT amount must remain on one line.");

  const quotationMatrix = [];
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [policy, stages] of [
      ["quotation-local-heads-v1", ["sales-head","rd-head","ifab-head"]],
      ["quotation-local-high-v1", ["sales-head","rd-head","ifab-head","gm"]],
      ["quotation-local-gm-exempt-v1", []],
      ["quotation-foreign-gm-v1", ["gm"]]
    ]) {
      const ready = await page.evaluate(async ({ policy, stages }) => window.__tlSync({
        container: document.querySelector("#tradelink-react-host"),
        html: window.__tlBuildQuotationMatrixMarkup(policy, stages),
        screen: "drafts:quotation-matrix:" + policy, userId: "test-user", workspaceId: "test-workspace"
      }), {policy, stages});
      assert.equal(ready, true);
      const approval = page.locator("#tl-section-approval");
      await approval.waitFor();
      assert.equal(await approval.locator("[data-tl-review-stage]").count(), stages.length);
      assert.equal(await approval.locator("[data-tl-review-stage]:enabled").count(), stages.length ? 1 : 0);
      for (const action of ["tradelink-quotation-request-revision","tradelink-quotation-reject"]) {
        const control = approval.locator('button[data-action="'+action+'"]');
        assert.equal(await control.count(), stages.length ? 1 : 0);
        if (stages.length) assert.equal(await control.isEnabled(), true);
      }
      assert.ok(await approval.evaluate(el => el.scrollWidth <= el.clientWidth + 1),
        "Quotation approval section overflows: " + policy + " at " + width);
      quotationMatrix.push({width, policy, stages: stages.length});
    }
  }
  assert.equal(quotationMatrix.length, 12);
  console.log(JSON.stringify({quotationMatrix, status:"PASS"}));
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
    identityRemount: userRemounted,
    workspaceRemount: workspaceRemounted,
    revisionRemount: revisionRemounted,
    textareaPreservation: true,
    textareaFocusSelection: true,
    lineItemIdentity: lineIdentity.reorderPreserved && lineIdentity.addPreserved && lineIdentity.removePreserved,
    lineIdentityDetails: lineIdentity,
    delegatedEvents,
    visualDesktop,
    fallbackTotals,
    themeAppearance,
    visualMobile,
    compactTotals
  }));
} finally {
  await browser?.close();
  await server.close();
}
