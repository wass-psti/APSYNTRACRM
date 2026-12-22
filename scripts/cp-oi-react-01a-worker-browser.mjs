import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(
  [
    "http://127.0.0.1:8791",
    "https://apsyntracrm.watchdog-521.workers.dev",
  ].includes(origin),
);
const base = origin + "/APSYNTRACRM/";
const fixtureUrl = base + "__cp_oi_react_01a.html";
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'\">" +
  '<link rel="stylesheet" href="' +
  base +
  'frontend/apsyntra-styles.bundle.css"></head>' +
  '<body><div id="app"><div class="shell"><main class="main aps-order-intake-shell"><div class="main-content"></div></main></div></div></body></html>';
const userId = "11111111-1111-4111-8111-111111111111";
const workspaceId = "22222222-2222-4222-8222-222222222222";
const rows = Array.from({ length: 60 }, (_, index) => ({
  id: "33333333-3333-4333-8333-" + String(index + 1).padStart(12, "0"),
  revision: 1,
  record_kind: "native",
  source_key: "fixture-" + index,
  po_number: "PO-" + String(index + 1).padStart(4, "0"),
  client_name: "Fixture client " + (index % 6),
  historical_client_name: null,
  status: index % 2 ? "Working on it" : "Processed",
  currency: "PHP",
  po_amount: (1000 + index * 10).toFixed(2),
  vat_exclusive_amount: (1000 + index * 10).toFixed(2),
  vat_amount: "120.00",
  gross_profit: "150.00",
  procurement_expenses: "25.00",
  company: "Company " + (index % 3),
  industry: "Industry " + (index % 4),
  account_manager: "Manager " + (index % 5),
  buyer_in_charge: "Fixture buyer",
  end_user_in_charge: "Fixture end user",
  fiscal_year: 2026,
  po_date: "2026-11-01",
  date_received: "2026-11-02",
  delivery_date: "2026-12-01",
  archived: false,
  notes: "Synthetic browser acceptance record " + index,
}));
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400 && response.url().includes("/frontend/"))
        errors.push(response.url() + " " + response.status());
    });
    await page.route(fixtureUrl, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: html,
      }),
    );
    // The fixture must be styled before comparing scroll and row geometry.
    await page.goto(fixtureUrl, { waitUntil: "load" });
    assert.ok(
      await page.locator('link[rel="stylesheet"]').evaluate((link) => !!link.sheet),
      "Order Intake fixture stylesheet did not load",
    );
    const result = await page.evaluate(
      async ({ rows, userId, workspaceId }) => {
        const [
          { renderOrderIntake },
          { parseOrderIntakeRoute },
          {
            prepareOrderIntakeRegistryReact,
            mountOrderIntakeRegistryReact,
            disposeOrderIntakeRegistryReact,
          },
          { reconcileRegistryPresentation },
          { shouldRenderOrderIntakeReadChange },
        ] = await Promise.all([
          import("./frontend/order-intake-ui.js"),
          import("./frontend/order-intake-route.js"),
          import("./frontend/order-intake-react-host.js"),
          import("./frontend/navigation/stable-registry-presentation.js"),
          import("./frontend/order-intake-read-state.js"),
        ]);
        const route = parseOrderIntakeRoute(
          "#/order-intake/all-orders/record/" +
            rows[0].id +
            "?q=PO-&sort=received-desc",
        );
        const tableState = {
          page: 0,
          selected: new Set([rows[0].id]),
          busy: false,
          results: [],
        };
        const snapshot = { rows, busy: false, hasMore: false, error: "" };
        const record = { row: rows[0], activity: { rows: [] } };
        const auth = { isSignedIn: true, userId };
        const api = { rpc: async () => ({}) };
        const slot = document.querySelector(".main-content");
        function render(nextSnapshot, nextRecord = record) {
          let candidate = null;
          const markup = renderOrderIntake({
            route,
            snapshot: nextSnapshot,
            record: nextRecord,
            tableState,
            onRegistryModel: (value) => {
              candidate = value;
            },
          });
          if (!candidate)
            throw Error("Order Intake native model bridge was not produced");
          return { markup, candidate };
        }
        const first = render(snapshot);
        slot.innerHTML = first.markup;
        const container = slot.querySelector("[data-oi-react-host]");
        if (!container)
          throw Error("Order Intake React host container is missing");
        if (!(await prepareOrderIntakeRegistryReact()))
          throw Error("Order Intake React bundle unavailable");
        const props = {
          container,
          ...first.candidate,
          auth,
          api,
          userId,
          workspaceId,
        };
        if (!mountOrderIntakeRegistryReact(props))
          throw Error("Order Intake React mount failed");
        const table = container.querySelector("[data-oi-react-table]");
        const firstRow = container.querySelector("[data-oi-react-row]");
        const rowId = firstRow?.getAttribute("data-oi-react-row");
        const menu = firstRow?.querySelector("details.oi-row-menu");
        const checkbox = container.querySelector("input[data-oi-select]");
        const secondCheckbox = container.querySelectorAll(
          "input[data-oi-select]",
        )[1];
        const filter = slot.querySelector('#oi-filter-form input[name="q"]');
        const drawer = slot.querySelector('.oi-drawer[role="dialog"]');
        const tableScroll = container.querySelector(".oi-table-scroll");
        if (
          !table ||
          !firstRow ||
          !menu ||
          !checkbox ||
          !secondCheckbox ||
          !filter ||
          !drawer ||
          !tableScroll
        )
          throw Error(
            "Expected Order Intake table, filter, selection, menu and drawer controls",
          );
        // Trigger layout for the mounted table before waiting on its fonts.
        table.getBoundingClientRect();
        await document.fonts.ready;
        menu.open = true;
        checkbox.checked = true;
        secondCheckbox.checked = true;
        filter.value = "UNSAVED-SEARCH-INPUT";
        filter.focus();
        const beforeFocus = document.activeElement === filter;
        const beforeHorizontal = tableScroll.scrollLeft;
        const targetHorizontal = Math.min(
          120,
          Math.max(0, tableScroll.scrollWidth - tableScroll.clientWidth),
        );
        tableScroll.scrollLeft = targetHorizontal;
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - innerHeight,
        );
        window.scrollTo(0, Math.min(240, maxScroll));
        const beforeScroll = window.scrollY;
        const beforeDrawer = drawer;
        const beforeRowTop = firstRow.getBoundingClientRect().top;
        for (let cycle = 0; cycle < 20; cycle++) {
          if (!mountOrderIntakeRegistryReact(props))
            throw Error("Unchanged update failed at cycle " + cycle);
          if (
            container.querySelector("[data-oi-react-table]") !== table ||
            container.querySelector("[data-oi-react-row]") !== firstRow
          )
            throw Error(
              "Unchanged update remounted Order Intake at cycle " + cycle,
            );
        }
        const busySnapshot = { ...snapshot, busy: true, refreshing: true };
        const busyRenderSkipped = !shouldRenderOrderIntakeReadChange(busySnapshot);
        if (!busyRenderSkipped || container.querySelector("[data-oi-react-table]") !== table)
          throw Error("Order Intake intermediate refresh replaced the mounted presentation");
        const changedRows = rows.map((row, index) =>
          index === 0
            ? { ...row, client_name: "SYNTHETIC-UPDATED-CLIENT", revision: row.revision + 1 }
            : row,
        );
        const changedSnapshot = { ...snapshot, rows: changedRows };
        const changedRecord = { row: changedRows[0], activity: { rows: [] } };
        const next = render(changedSnapshot, changedRecord);
        if (!reconcileRegistryPresentation(slot, next.markup, first.markup))
          throw Error("Compatible native shell reconciliation was rejected");
        if (
          !mountOrderIntakeRegistryReact({
            container,
            ...next.candidate,
            auth,
            api,
            userId,
            workspaceId,
          })
        )
          throw Error("Changed Order Intake presentation update failed");
        const updatedRow = container.querySelector(
          '[data-oi-react-row="' + rowId + '"]',
        );
        const updatedDrawer = slot.querySelector('.oi-drawer[role="dialog"]');
        const updatedFilter = slot.querySelector(
          '#oi-filter-form input[name="q"]',
        );
        const updatedScroll = container.querySelector(".oi-table-scroll");
        const state = {
          busyRenderSkipped,
          hostSame: slot.querySelector("[data-oi-react-host]") === container,
          tableSame: container.querySelector("[data-oi-react-table]") === table,
          rowSame: updatedRow === firstRow,
          changedData: updatedRow?.querySelector(".oi-client-cell")?.innerText.includes("SYNTHETIC-UPDATED-CLIENT") === true,
          drawerSame: updatedDrawer === beforeDrawer,
          drawerUpdated:
            updatedDrawer?.innerText.includes("SYNTHETIC-UPDATED-CLIENT") === true,
          detailsSame: firstRow.querySelector("details.oi-row-menu") === menu,
          detailsOpen: menu.open,
          firstSelected: checkbox.checked,
          secondSelected: secondCheckbox.checked,
          filterSame: updatedFilter === filter,
          filterValue: updatedFilter?.value,
          focusPreserved: document.activeElement === filter && beforeFocus,
          documentScrollBefore: beforeScroll,
          documentScrollAfter: window.scrollY,
          horizontalBefore: targetHorizontal,
          horizontalAfter: updatedScroll?.scrollLeft,
          rowTopBefore: beforeRowTop,
          rowTopAfter: updatedRow?.getBoundingClientRect().top,
          pageCount: next.candidate.model.page?.pages,
          visibleRows: next.candidate.model.visibleRows.length,
          viewport: [innerWidth, innerHeight],
          viewportOverflow:
            document.documentElement.scrollWidth > innerWidth + 1,
        };
        if (
          !state.busyRenderSkipped ||
          !state.hostSame ||
          !state.tableSame ||
          !state.rowSame ||
          !state.changedData ||
          !state.drawerSame ||
          !state.drawerUpdated ||
          !state.detailsSame ||
          !state.detailsOpen ||
          !state.firstSelected ||
          !state.secondSelected ||
          !state.filterSame ||
          state.filterValue !== "UNSAVED-SEARCH-INPUT" ||
          !state.focusPreserved ||
          state.documentScrollBefore !== state.documentScrollAfter ||
          state.horizontalBefore !== state.horizontalAfter ||
          Math.abs(state.rowTopBefore - state.rowTopAfter) > 1 ||
          state.pageCount !== 2 ||
          state.visibleRows !== 50 ||
          state.viewportOverflow
        )
          throw Error(
            "Order Intake state preservation failed: " + JSON.stringify(state),
          );
        disposeOrderIntakeRegistryReact();
        return { cycles: 20, remounts: 0, changedUpdates: 1, ...state };
      },
      { rows, userId, workspaceId },
    );
    assert.equal(result.cycles, 20);
    assert.equal(result.remounts, 0);
    assert.equal(result.changedUpdates, 1);
    // The real drawer Close link must be easy to hit on phones and keep its
    // existing keyboard navigation and compact desktop geometry.
    const close = page.getByRole("link", { name: "Close details" });
    const closeSize = width <= 560 ? 44 : 36;
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => {
        document.documentElement.setAttribute("data-aps-monday-theme", value);
      }, theme);
      const rect = await close.boundingBox();
      assert.equal(rect?.width, closeSize, "Close width: " + theme);
      assert.equal(rect?.height, closeSize, "Close height: " + theme);
    }
    const closeHref = await close.getAttribute("href");
    assert.ok(closeHref?.startsWith("#/order-intake/"));
    assert.ok(!closeHref.includes("/record/"));
    await close.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction((href) => location.hash === href, closeHref);
    assert.deepEqual(errors, []);
    console.log(
      "PASS Order Intake React " +
        width +
        "x" +
        height +
        ": " +
        JSON.stringify(result),
    );
    await page.close();
  }
  console.log(
    "PASS: actual Order Intake React component, 60 unchanged refreshes, 3 responsive viewports, changed-data reconciliation, filters, pagination, selection, expanded row menu, open drawer, focus, unsaved search input, document/nested scrolling and stable record anchor.",
  );
} finally {
  await browser.close();
}
