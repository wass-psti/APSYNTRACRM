import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.FRT_BROWSER_BASE_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
});

try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(baseUrl + "/scripts/fixtures/frt-request-wizard.html" + (process.env.FRT_WIZARD_RENDERER === "react" ? "?renderer=react" : ""), {
    waitUntil: "networkidle",
  });
  await page.waitForFunction(() => window.__wizardReady === true);

  const step = () =>
    page.locator("[data-frt-step]:not([hidden])").getAttribute("data-frt-step");

  assert.equal(await page.locator('[name="companyCode"]').inputValue(), "");
  assert.equal(await page.locator('[name="companyCode"] option').count(), 4);
  assert.equal(await page.locator('[name="companyCode"] option[value="WASS"]').textContent(), "WASS");
  assert.equal(await page.locator('[name="companyCode"] option[value="PSTI"]').textContent(), "PSTI");
  assert.equal(await page.locator('[name="companyCode"] option[value="WAO"]').textContent(), "WAO");
  assert.deepEqual(
    await page.locator('[name="companyCode"] option').evaluateAll((options) =>
      options.filter((option) => option.value).map((option) => option.value),
    ),
    ["WASS", "WAO", "PSTI"],
  );
  assert.equal(
    await page.locator('[name="fundSource"] option').count(),
    14,
    "placeholder plus 13 canonical fund sources",
  );
  assert.equal(
    await page.locator('[name="expenseCategory"] option').count(),
    72,
    "placeholder plus 71 canonical expense categories",
  );
  assert.equal(
    await page.locator('[name="department"] option').count(),
    7,
    "placeholder plus six canonical departments",
  );
  assert.deepEqual(
    await page.locator('[name="department"] option').evaluateAll(options =>
      options.filter(option => option.value).map(option => option.value)),
    ["Engineering","Sales & Marketing","Materials & Logistics","Finance & Accounting","HR/Admin","Information Technology"],
  );
  assert.equal(await page.locator('[name="recipientName"]').evaluate(element => element.required), false);
  assert.equal(await page.locator('[name="requestName"]').evaluate(element => element.readOnly), true);
  assert.equal(
    await page.locator('[name="expenseCategory"] optgroup').count(),
    4,
  );
  assert.equal(await page.locator('[name="fundSource"] optgroup').count(), 7);

  const submit = page.locator('button[type="submit"]');
  const missing = page.locator("[data-frt-wizard-missing]");
  await page.locator('[data-frt-step-indicator="3"] button:visible').click();
  assert.equal(await step(), "3", "any step opens before the others are finished");
  assert.equal(await submit.isDisabled(), true, "an unfinished request cannot be filed");
  assert.match(await missing.textContent(), /Basic Info \(Company Account, Date Needed, Fund Source Account and 2 more\); Recipient \(Account Number/);
  await missing.getByRole("button", { name: "Recipient" }).click();
  assert.equal(await step(), "2");
  await page.locator('[data-frt-step-indicator="1"] button:visible').click();
  assert.equal(await step(), "1");

  await page.locator('[name="dateNeeded"]').fill("2026-12-15");
  await page.locator('[name="companyCode"]').selectOption("WASS");
  await page
    .locator('[name="fundSource"]')
    .selectOption("CASH IN BANK – WASS – BPI");
  assert.equal(
    await page.locator("[data-frt-fund-source-preview]").getAttribute("data-classification"),
    "same-company",
  );

  await page.locator('[name="companyCode"]').selectOption("PSTI");
  assert.equal(
    await page.locator("[data-frt-fund-source-preview]").getAttribute("data-classification"),
    "intercompany",
  );
  assert.match(
    await page.locator("[data-frt-fund-source-preview]").textContent(),
    /Lender: WASS; Borrower: PSTI/,
  );

  await page.locator('[name="companyCode"]').selectOption("WASS");
  await page.locator('[name="fundSource"]').selectOption("CASH ON HAND");
  assert.equal(
    await page.locator("[data-frt-fund-source-preview]").getAttribute("data-classification"),
    "cash",
  );
  await page.locator('[name="fundSource"]').selectOption("CASH IN BANK – WASS – BPI");

  await page
    .locator('[name="expenseCategory"]')
    .selectOption("Christmas Party Expenses");
  await page.locator('[name="expenseAmount"]').fill("120.50");
  assert.equal(await page.locator('[name="expenseCategory"] optgroup[label="EXPENSES"] option[value="Christmas Party Expenses"]').count(), 1);
  await page.locator("[data-frt-add-expense]").click();
  assert.equal(await page.locator('[name="expenseCategory"]').count(), 2);
  await page.locator('[name="expenseCategory"]').nth(1).selectOption("Freight In");
  await page.locator('[name="expenseAmount"]').nth(1).fill("85.25");

  const po=page.locator('[name="poExpenseNumber"]');
  assert.equal(await po.evaluate(element=>element.required),false);
  assert.equal(await page.locator('[data-frt-po-options] option').count(),3);
  await page.locator('[data-frt-po-options]').selectOption('legacy:cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  assert.equal(await po.inputValue(),'PO-001');
  await page.waitForFunction(()=>document.querySelector('[data-frt-po-status]').textContent.includes('1234.56'));
  await po.fill('MANUAL-PO');
  await page.waitForFunction(()=>document.querySelector('[data-frt-po-options]').options.length===1);
  assert.equal(await page.locator('[name="poExpenseOrderId"]').inputValue(),'');
  await po.fill('PO-001');
  await page.waitForFunction(()=>document.querySelector('[data-frt-po-options]').options.length===3);
  await page.locator('[data-frt-po-options]').selectOption('native:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  await page.locator(".frt-wizard-next").click();
  assert.equal(await step(), "2");
  await page.locator(".frt-wizard-back").click();
  assert.equal(await step(), "1");
  assert.equal(
    await page.locator('[name="expenseCategory"]').nth(0).inputValue(),
    "Christmas Party Expenses",
  );
  assert.equal(
    await page.locator('[name="expenseCategory"]').nth(1).inputValue(),
    "Freight In",
  );
  await page.locator(".frt-wizard-next").click();
  assert.equal(await step(), "2");

  // Exercise the existing signed recipient service against both wizard renderers.
  await page.evaluate(() => window.__mountRecipientFixture());
  const savedAccount = page.locator("[data-frt-saved-recipient]");
  assert.equal(await savedAccount.locator("option").count(), 3);
  const ids = await page.evaluate(() => window.__recipientIds);
  await savedAccount.selectOption(ids.preconfiguredRecipientId);
  assert.equal(await page.locator('[name="recipientAccount"]').inputValue(), "0000111122");
  assert.equal(await page.locator("[data-frt-qr-file]").isDisabled(), true, "Preconfigured accounts cannot receive private QR uploads");
  await savedAccount.selectOption(ids.personalRecipientId);
  assert.equal(await page.locator('[name="recipientAccount"]').inputValue(), "0000000042");
  assert.equal(await page.locator("[data-frt-qr-file]").isEnabled(), true);
  await page.locator("[data-frt-qr-file]").setInputFiles({
    name: "disposable-qr.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==", "base64"),
  });
  assert.equal(await page.locator("[data-frt-upload-qr]").isEnabled(), true);
  await page.locator("[data-frt-upload-qr]").click();
  await page.waitForFunction(() => window.__qrUploads.length === 1);
  assert.deepEqual(await page.evaluate(() => window.__qrUploads), [
    { recipientId: ids.personalRecipientId, name: "disposable-qr.png" },
  ]);
  assert.equal(await page.locator("[data-frt-preview-qr]").isEnabled(), true);
  await savedAccount.selectOption("");
  assert.equal(await page.locator('[name="recipientAccount"]').inputValue(), "");
  assert.equal(await page.locator("[data-frt-qr-file]").isDisabled(), true);

  await page.locator('[name="recipientAccount"]').fill("1234567");
  await page.locator(".frt-wizard-next").click();
  assert.equal(await step(), "3");

  assert.equal(await page.locator('[name="requestName"]').inputValue(),
    "Christmas Party Expenses, Freight In - WASS - 205.75");
  await page.locator('[name="department"]').selectOption("Engineering");
  await page
    .locator('[name="description"]')
    .fill("Two verified expense categories");
  await page.locator('[name="orderIntakeNo"]').fill("OI-2026-01");
  assert.equal(await submit.isEnabled(), true, "a finished request can be filed");
  assert.equal(await missing.isVisible(), false);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('button[type="submit"]')).backgroundColor === "rgb(22, 163, 74)", null, { timeout: 3000 });
  const account = page.locator('[name="recipientAccount"]');
  await account.evaluate(element => { element.value = ""; element.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.equal(await submit.isDisabled(), true, "clearing an entry in another step locks filing again");
  await account.evaluate(element => { element.value = "1234567"; element.dispatchEvent(new Event("input", { bubbles: true })); });
  const centred = await page.locator(".frt-wizard-modal").evaluate(dialog => {
    const box = dialog.getBoundingClientRect(), steps = [...dialog.querySelectorAll("[data-frt-step-indicator]")].map(step => step.getBoundingClientRect()).filter(rect => rect.width);
    return Math.abs((steps[0].left + steps.at(-1).right) / 2 - (box.left + box.right) / 2);
  });
  assert.ok(centred <= 1, "steps are centred, off by " + centred);
  await submit.click();

  const submitted = await page.evaluate(() => window.__submitted);
  assert.ok(submitted, "valid form reaches the existing submit handler");
  assert.equal(submitted.companyCode, "WASS");
  assert.equal(submitted.fundSource, "CASH IN BANK – WASS – BPI");
  assert.equal(submitted.department, "Engineering");
  assert.equal(submitted.title, "Christmas Party Expenses, Freight In - WASS - 205.75");
  assert.deepEqual(submitted.items, [
    { category: "Christmas Party Expenses", amount: "120.50" },
    { category: "Freight In", amount: "85.25" },
  ]);
  assert.equal(submitted.recipientName, "");
  assert.equal(submitted.poExpenseNumber,'PO-001');
  assert.equal(submitted.poExpenseOrderId,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  assert.equal(submitted.poExpenseRecordKind,'native');
  assert.equal(submitted.orderIntakeNo,'OI-2026-01');

  const bounds = await page.locator(".frt-wizard-modal").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      overflow: getComputedStyle(
        document.querySelector(".frt-wizard-scroll"),
      ).overflowY,
    };
  });
  // CP-FRT-REFERENCE-UI-01: 720px reference dialog with a 24px gap above and below.
  assert.equal(bounds.width, 720);
  assert.equal(bounds.height, 752);
  assert.equal(bounds.overflow, "auto");

  const restored = await page.evaluate(() =>
    window.__restoreDraft({
      companyCode: "PSTI",
      requestDate: "2026-12-03",
      dateNeeded: "2026-12-15",
      fundSource: "PSTI PNB",
      requestName: "Legacy draft",
      department: "Operations",
      description: "Restored legacy values",
      items: [{ category: "Trainings & Seminars", amount: "25.00" }],
    }),
  );
  assert.equal(restored, true);
  assert.equal(await page.locator('[name="companyCode"]').inputValue(), "PSTI");
  assert.equal(await page.locator('[name="fundSource"]').inputValue(), "PSTI PNB");
  assert.equal(await page.locator('[name="department"]').inputValue(), "");
  assert.equal(await page.locator('[name="requestName"]').inputValue(), "Trainings & Seminars - PSTI - 25.00");
  assert.equal(
    await page.locator('[name="expenseCategory"]').inputValue(),
    "Trainings & Seminars",
  );
  assert.equal(await page.locator('[name="fundSource"] optgroup[label="Previously saved value"] option').count(), 1);
  assert.equal(await page.locator('[name="department"] optgroup[label="Previously saved value"] option').count(), 0);
  assert.equal(await page.locator('[name="expenseCategory"] optgroup[label="Previously saved value"] option').count(), 1);
  assert.equal(
    await page.locator("[data-frt-fund-source-preview]").getAttribute("data-classification"),
    "same-company",
  );

  const missingDepartmentRestored = await page.evaluate(() =>
    window.__restoreDraft({
      companyCode: "PSTI",
      requestDate: "2026-12-03",
      dateNeeded: "2026-12-15",
      fundSource: "PSTI PNB",
      description: "Older draft without a department field",
      items: [{ category: "Fuel", amount: "10.00" }],
    }),
  );
  assert.equal(missingDepartmentRestored, true);
  assert.equal(await page.locator('[name="department"]').inputValue(), "");

  await page.setViewportSize({ width: 390, height: 780 });
  const mobile = await page.locator(".frt-wizard-modal").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const grid = document.querySelector('[data-frt-step="3"] .frt-wizard-grid');
    return {
      width: Math.round(rect.width),
      columns: getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length,
    };
  });
  assert.ok(mobile.width <= 390 && mobile.width >= 300);
  assert.equal(mobile.columns, 1);
  const layoutCases = [
    [1440, 900, 720, 2],
    [1280, 800, 720, 2],
    [834, 720, 720, 2],
    [834, 850, 720, 2],
    [621, 540, 585, 2],
    [640, 540, 604, 2],
    [621, 540, 585, 2, true],
    [640, 540, 604, 2, true],
    [620, 680, 602, 1],
    [390, 780, 372, 1],
    [390, 620, 372, 1],
    [320, 560, 302, 1],
    [320, 568, 302, 1],
  ];
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      document.documentElement.dataset.apsMondayTheme = value;
    }, theme);
    for (const [width, height, expectedWidth, columns, wideFallbackFont] of layoutCases) {
      await page.setViewportSize({ width, height });
      // Deliberately use a wider platform fallback at the shared/modal breakpoint
      // instead of relying on one runner's font rendering.
      await page.locator(".frt-wizard-modal .modal-actions button").evaluateAll((buttons, wide) => {
        for (const button of buttons) {
          if (wide) button.style.setProperty("font-family", "monospace", "important");
          else button.style.removeProperty("font-family");
        }
      }, Boolean(wideFallbackFont));
      for (const stage of [1, 2, 3]) {
        const layout = await page.locator(".frt-wizard-modal").evaluate((dialog, stage) => {
          window.__setWizardStep(stage);
          const rect = dialog.getBoundingClientRect();
          const header = dialog.querySelector(".modal-head").getBoundingClientRect();
          const scroller = dialog.querySelector(".frt-wizard-scroll");
          const body = scroller.getBoundingClientRect();
          const footer = dialog.querySelector(".modal-actions").getBoundingClientRect();
          const grid = dialog.querySelector("[data-frt-step]:not([hidden]) .frt-wizard-grid");
          const inBox = (box, outer) => box.left >= outer.left - 1 && box.right <= outer.right + 1;
          const buttonChecks = [...dialog.querySelectorAll(".modal-actions button:not([hidden])")]
            .map((button) => {
              const box = button.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(button);
              const content = range.getBoundingClientRect();
              return {
                label: button.textContent.trim(),
                buttonLeft: Math.round(box.left),
                buttonRight: Math.round(box.right),
                textLeft: Math.round(content.left),
                textRight: Math.round(content.right),
                withinFooter: inBox(box, footer),
                withinButton: inBox(content, box),
              };
            });
          const buttonsFit = buttonChecks.every((check) => check.withinFooter && check.withinButton);
          // Different button heights can share a centered flex row.
          const boxes = [...dialog.querySelectorAll(".modal-actions button:not([hidden])")]
            .map((button) => button.getBoundingClientRect());
          const sameRow = Math.max(...boxes.map((box) => box.top)) <
            Math.min(...boxes.map((box) => box.bottom));
          return {
            width: Math.round(rect.width),
            columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
            fitsViewport: rect.left >= 0 && rect.right <= innerWidth + 1 &&
              rect.top >= 0 && rect.bottom <= innerHeight + 1,
            onlyBodyScrolls: header.bottom <= body.top && body.height > 100 &&
              footer.top >= body.bottom && footer.bottom <= rect.bottom + 1 &&
              scroller.scrollWidth <= scroller.clientWidth + 1 &&
              document.documentElement.scrollWidth <= innerWidth,
            buttonsFit,
            sameRow,
            poFits: stage!==1||[...dialog.querySelectorAll('[data-frt-po-expense] input:not([type=hidden]),[data-frt-po-options]')].every(control=>inBox(control.getBoundingClientRect(),body)),
            debug: [header.bottom, body.top, body.bottom, body.height, footer.top, footer.bottom, rect.bottom, scroller.scrollWidth, scroller.clientWidth, document.documentElement.scrollWidth],
            buttonChecks,
          };
        }, stage);
        const label = theme + " " + width + "x" + height + " step " + stage + (wideFallbackFont ? " wide fallback font" : "");
        assert.equal(layout.width, expectedWidth, label);
        assert.equal(layout.columns, columns, label);
        assert.equal(layout.fitsViewport && layout.onlyBodyScrolls && layout.buttonsFit && layout.poFits, true,
          label + " " + JSON.stringify(layout));
        if (width >= 621 || height <= 640) {
          assert.equal(layout.sameRow, true, label + " " + JSON.stringify(layout));
        }
        if (width === 320 && height === 560) {
          assert.ok(layout.debug[3] >= 160, label + " field viewport: " + layout.debug[3]);
        }
      }
    }
  }

  // Unlike the draft-restored matrix, this starts with every required field missing.
  // This is the largest warning and the shortest available space for editable fields.
  const compact = await browser.newPage({
    viewport: { width: 320, height: 560 },
    hasTouch: true,
  });
  const emptyDraftLayouts = [];
  try {
    for (const theme of ["light", "dark"]) {
      const renderer = process.env.FRT_WIZARD_RENDERER === "react" ? "?renderer=react" : "?renderer=native-base";
      await compact.goto(baseUrl + "/scripts/fixtures/frt-request-wizard.html" + renderer);
      await compact.waitForFunction(() => window.__wizardReady === true);
      await compact.evaluate((value) => {
        document.documentElement.dataset.apsMondayTheme = value;
      }, theme);
      await compact.evaluate(() => document.fonts.ready);
      const progress = compact.locator(".frt-wizard-steps");
      for (const wideFallbackFont of [false, true]) {
        await progress.locator("button > strong").evaluateAll((items, wide) => {
          for (const label of items) {
            if (wide) label.style.setProperty("font-family", "monospace", "important");
            else label.style.removeProperty("font-family");
          }
        }, wideFallbackFont);
        const labels = await progress.locator("button > strong").evaluateAll((items) =>
          items.map((label) => {
            const range = document.createRange();
            range.selectNodeContents(label);
            const boxes = [...range.getClientRects()];
            const button = label.closest("button").getBoundingClientRect();
            return {
              text: label.innerText,
              lineCount: boxes.length,
              contained: boxes.every((box) => box.left >= button.left && box.right <= button.right),
              touchSized: button.height >= 44 && button.width >= 44,
              labelBounds: boxes.map((box) => [box.left, box.right]),
              buttonBounds: [button.left, button.right],
            };
          }),
        );
        assert.deepEqual(labels.map((label) => label.text), ["Basic Info", "Recipient", "Details"]);
        assert.ok(labels.every((label) => label.lineCount === 1 && label.contained && label.touchSized), theme + (wideFallbackFont ? " compact wide fallback labels " : " compact progress labels ") + JSON.stringify(labels));
      }
      await progress.locator("button > strong").evaluateAll(
        (items) => items.forEach((label) => label.style.removeProperty("font-family")),
      );
      await progress.getByRole("button", { name: /Details/ }).tap();
      assert.match(await progress.locator('[aria-current="step"]').innerText(), /^3\s*Details$/i);
      const form = compact.locator(".frt-wizard-modal");
      const scroller = form.locator(".frt-wizard-scroll");
      const status = form.locator("[data-frt-wizard-missing]");
      assert.equal(await status.isVisible(), true);
      assert.equal(await form.getByRole("button", { name: "Submit Fund Request" }).isDisabled(), true);
      const bodyHeight = await scroller.evaluate((element) => element.clientHeight);
      assert.ok(bodyHeight >= 160, theme + " empty draft field viewport: " + bodyHeight);
      const description = form.getByRole("textbox", { name: /Expense Description/ });
      const longText = "Unbroken project context ".repeat(65);
      await description.fill(longText);
      assert.equal(await description.inputValue(), longText);
      assert.equal(await scroller.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), true);
      const stepLink = status.getByRole("button", { name: "Recipient", exact: true });
      await stepLink.focus();
      await stepLink.press("Enter");
      assert.match(await progress.locator('[aria-current="step"]').innerText(), /^2\s*Recipient$/i);
      await progress.getByRole("button", { name: /Details/ }).tap();
      assert.equal(await description.inputValue(), longText);
      const close = form.getByRole("button", { name: "Close", exact: true });
      const closeBox = await close.boundingBox();
      assert.ok(closeBox.width >= 44 && closeBox.height >= 44, "Close remains touch-sized");
      emptyDraftLayouts.push({ theme, bodyHeight });
    }
  } finally {
    await compact.close();
  }

  if (process.env.FRT_WIZARD_RENDERER === "react") {
    const lifecycle = await page.evaluate(() => {
      const { controller, dispose } = window.__reactWizard;
      controller.restoreExpenses([{ category: "Fuel", amount: "10.00" }, { category: "Freight In", amount: "20.50" }]);
      const first = document.querySelector('[data-expense-index="1"]');
      controller.removeExpense(1);
      const protectedFirst = first === document.querySelector('[data-expense-index="1"]');
      controller.appendExpense();
      const stableFirst = first === document.querySelector('[data-expense-index="1"]');
      const values = [...document.querySelectorAll('[name="expenseAmount"]')].map(input => input.value);
      controller.setStep(2);
      const synchronous = controller.getStep() === 2 && !document.querySelector('[data-frt-step="2"]').hidden;
      dispose();
      return { protectedFirst, stableFirst, values, synchronous, disposed: !document.querySelector('[data-frt-wizard-host]').children.length };
    });
    assert.deepEqual(lifecycle, { protectedFirst:true, stableFirst:true, values:["10.00","20.50",""], synchronous:true, disposed:true });
  }
  assert.deepEqual(errors, []);

  process.stdout.write(
    "CP_FT_DROPDOWN_01A_BROWSER_PASS: " +
      JSON.stringify({
        canonicalCategories: 71,
        canonicalFundSources: 13,
        canonicalDepartments: 6,
        legacyExpenseAndFundSourceValues: true,
        obsoleteDepartmentExcluded: true,
        companySelection: true,
        intercompanyPreview: true,
        multipleExpenseLines: 2,
        draftRestore: true,
        desktop: bounds,
        mobile,
        layoutChecks: layoutCases.length * 2 * 3,
        emptyDraftLayouts,
      }) +
      "\n",
  );
} finally {
  await browser.close();
}
