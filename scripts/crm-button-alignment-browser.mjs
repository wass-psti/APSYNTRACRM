import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchBoardSearch } from "../frontend/board/selection.js";
import { boardCatalogResultLabel } from "../frontend/board/presentation/catalog-results.js";
import { chromium } from "playwright";
import { createServer } from "vite";
import { renderNativeMaterialSourcing } from "../frontend/apps/MaterialSourcing/native-screen.js";
import { fixture, workspaceId } from "./fixtures/cp-ms-crm-03-fixture.mjs";
import { renderOrderIntake } from "../frontend/order-intake-ui.js";
import { parseOrderIntakeRoute } from "../frontend/order-intake-route.js";
import { renderTimeTrackerLog } from "../frontend/time-tracker-log.js";
import { renderActivityScreen } from "../frontend/apps/DailyDepartmentActivity/activity-screen.js";
import { renderFRTFinanceReadOnly } from "../frontend/frt-finance-ui.js";
import { FUELTRACK_V3_ID } from "../frontend/fueltrack-v3-application.js";
import { renderFuelTrackRequests } from "../frontend/fueltrack-v3-requests.js";
import { renderTeamsConsole } from "../frontend/teams/teams-ui.js";

const server = await createServer({
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0 },
});
const wrap = (content, classes = "") =>
  '<div id="app"><main class="main aps-app-reference ' +
  classes +
  '">' +
  content +
  "</main></div>";
const appSource = readFileSync("frontend/app.js", "utf8");
const boardsPageStart = appSource.indexOf("function boardsPage(){");
const renderBoardCatalog = new Function(
  "state",
  "cards",
  "matchBoardSearch",
  "overviewIcon",
  "boardCard",
  "empty",
  "e",
  "BOARD_CARD_LIFECYCLE_ENABLED",
  "boardCatalogResultLabel",
  appSource.slice(
    boardsPageStart,
    appSource.indexOf("function groupRows(", boardsPageStart),
  ) + "\nreturn boardsPage()",
);
const panes = [
  {
    name: "Boards status",
    html: wrap(
      renderBoardCatalog(
        { boardSearch: "", showArchived: false, showTrash: false },
        () => [],
        matchBoardSearch,
        () => "",
        () => "",
        () => "",
        String,
        true,
        boardCatalogResultLabel,
      ),
      "aps-boards-shell",
    ),
    group: ".boards-status-segments",
    controls: "button",
    count: 3,
    equalRow: () => true,
    equalWidth: true,
  },
  {
    name: "Order Intake",
    html: wrap(
      renderOrderIntake({
        route: parseOrderIntakeRoute("#/order-intake/all-orders"),
        snapshot: { rows: [], busy: false, hasMore: false },
      }),
    ),
    group: ".oi-filter-main",
    controls: ".oi-apply-filters, .oi-reset-filters",
    count: 2,
    equalRow: () => true,
  },
  {
    name: "TimeTracker",
    html: wrap(
      '<div class="tt-native">' +
        renderTimeTrackerLog({ filters: { date: "2026-12-21" } }) +
        "</div>",
      "aps-board-shell aps-time-tracker-shell",
    ),
    group: ".tt-log-flat-stats",
    controls: "#tt-log-date, .tt-log-date-clear, .tt-log-filter-trigger",
    count: 3,
    topPair: ["#tt-log-date", ".tt-log-date-clear"],
  },
  ...[".dda-date-nav > .dda-segmented", ".dda-group-toggle"].map((group) => ({
    name: "Task Traceability " + group,
    html: wrap(
      renderActivityScreen({
        snapshot: {
          directory: { departments: [], people: [] },
          categories: [],
          records: [],
        },
        records: [],
        filters: { query: "" },
        today: "2026-12-21",
      }),
    ),
    css: ["apps/DailyDepartmentActivity/activity-screen.css"],
    group,
    controls: "button",
    count: 2,
    equalRow: () => true,
    equalWidth: true,
  })),
  {
    name: "Fund Tracker",
    html: wrap(
      '<div class="frt-native">' +
        renderFRTFinanceReadOnly({
          view: "tracker",
          result: {
            status: "PASS",
            role: "GENERAL_MANAGER",
            companyCode: "WASS",
            companies: [{ code: "WASS", name: "Fixture company" }],
            summary: {
              total_requests: 0,
              pending: 0,
              in_progress: 0,
              completed: 0,
            },
            requests: [],
          },
        }) +
        "</div>",
      "aps-board-shell aps-fund-tracker-shell",
    ),
    css: ["apps/FundTracker/ui/reference-ui.css"],
    group: ".frt-ui-filter-actions",
    controls: "button",
    count: 2,
    equalRow: () => true,
  },
  {
    name: "FuelTrack+",
    html: wrap(
      renderFuelTrackRequests({
        detail: {
          board: {
            id: FUELTRACK_V3_ID,
            name: "FuelTrack+ v3",
            status: "active",
            workspace_id: workspaceId,
            description: "[APSYNTRA:MODULE:fueltrack:v1]",
          },
          items: [],
          columns: [],
          values: [],
        },
      }),
    ),
    group: ".ft3-request-controls",
    controls: ".ft3-soft-action",
    count: 2,
    equalRow: (width) => width <= 520 || width >= 1188,
  },
  {
    name: "Material Sourcing",
    html: wrap(
      renderNativeMaterialSourcing(fixture(), {}, new Date("2026-12-15"), {
        workspaceId,
        canCreate: true,
        automatic: true,
      }),
    ),
    css: ["apps/MaterialSourcing/native-screen.css"],
    group: ".ms-native-list-toolbar",
    controls: "button:not([hidden])",
    count: 1,
  },
  {
    name: "Teams",
    html: wrap(renderTeamsConsole({ loading: true })),
    css: ["teams/teams.css"],
    group: ".teams-header-actions",
    controls: "button",
    count: 2,
    equalRow: () => true,
  },
];

async function readBoxes(locator) {
  return locator.evaluateAll((nodes) =>
    nodes
      .filter((el) => el.getClientRects().length)
      .map((el) => {
        const rect = el.getBoundingClientRect();
        const computed = getComputedStyle(el);
        return {
          top: rect.top,
          height: rect.height,
          width: rect.width,
          left: rect.left,
          right: rect.right,
          fontSize: computed.fontSize,
          fontWeight: computed.fontWeight,
          paddingInline: computed.paddingInline,
          text: el.textContent.trim(),
          clipped: el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1,
        };
      }),
  );
}

function checkControls(boxes, { context, count, equalRow, equalWidth, width }) {
  assert.equal(boxes.length, count, context + ": control count");
  assert.ok(
    boxes.every((b) => b.left >= -1 && b.right <= width + 1 && !b.clipped),
    context + ": a control overflowed or clipped " + JSON.stringify(boxes),
  );
  const delta = (key) =>
    Math.max(...boxes.map((b) => b[key])) -
    Math.min(...boxes.map((b) => b[key]));
  assert.ok(
    delta("height") <= 1,
    context + ": unequal control heights " + JSON.stringify(boxes),
  );
  if (equalWidth) {
    assert.ok(
      delta("width") <= 1,
      context + ": choice widths differ " + JSON.stringify(boxes),
    );
    for (const property of ["fontSize", "fontWeight", "paddingInline"]) {
      assert.equal(
        new Set(boxes.map((box) => box[property])).size,
        1,
        context + ": differing " + property,
      );
    }
  }
  if (equalRow)
    assert.ok(
      delta("top") <= 1,
      context + ": actions are staggered " + JSON.stringify(boxes),
    );
}

const native = [
  {
    name: "Tool Traceability",
    module: "apps/ToolTraceability/dashboard.js",
    mount: "mountToolTraceability",
    css: "apps/ToolTraceability/dashboard.css",
    checks: [
      ".ttr-header .ttr-actions",
      ".ttr-dialog:not(.ttr-detail):not(.ttr-management) .ttr-actions",
    ],
  },
  {
    name: "Employee Evaluation",
    module: "apps/EmployeeEvaluation/pages/dashboard.js",
    mount: "mountEmployeeEvaluation",
    css: "apps/EmployeeEvaluation/styles/dashboard.css",
    checks: [".ee-header .ee-editor-actions"],
  },
];
let browser;
let cases = 0;
let editorGroups = 0;
try {
  await server.listen();
  const base = "http://127.0.0.1:" + server.httpServer.address().port;
  browser = await chromium.launch(
    process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  );
  const page = await browser.newPage();
  for (const width of [320, 390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.goto(
        base + "/frontend/tests/fixtures/tradelink-document-editor-layout.html",
      );
      await page.waitForFunction(
        () => typeof window.renderDocumentEditorFixture === "function",
      );
      await page.evaluate(
        (theme) =>
          window.renderDocumentEditorFixture({
            theme,
            module: "quotation",
            section: "documents",
            manager: true,
          }),
        theme,
      );
      const dateBar = page.locator(".tl-reference-document-datebar");
      await dateBar.getByRole("button", { name: "Apply Date Range" }).waitFor();
      checkControls(await readBoxes(dateBar.locator("input, button")), {
        context: "TradeLink " + width + "/" + theme,
        count: 8,
        equalRow: width >= 1440,
        width,
      });
      // Confirm the original action targets are still reachable without touching records.
      await dateBar.evaluate((el) =>
        el.addEventListener("click", (event) => {
          const button = event.target.closest("button[data-action]");
          if (button) el.dataset.clickedAction = button.dataset.action;
        }),
      );
      await dateBar.getByRole("button", { name: "Today", exact: true }).click();
      assert.equal(
        await dateBar.getAttribute("data-clicked-action"),
        "tradelink-documents-date",
      );
      await dateBar.getByRole("button", { name: "Apply Date Range" }).click();
      assert.equal(
        await dateBar.getAttribute("data-clicked-action"),
        "tradelink-documents-apply-dates",
      );
      cases++;

      // An action on the register may update the hash. Start each editor from a fresh fixture.
      await page.goto(
        base +
          "/frontend/tests/fixtures/tradelink-document-editor-layout.html?editor-sizing=" +
          width +
          "-" +
          theme,
      );
      await page.waitForFunction(
        () => typeof window.renderDocumentEditorFixture === "function",
      );
      for (const module of [
        "quotation",
        "esi",
        "packing",
        "delivery",
        "payment",
        "po",
      ]) {
        await page.evaluate(
          ({ theme, module }) =>
            window.renderDocumentEditorFixture({
              theme,
              module,
              section: "drafts",
              manager: true,
            }),
          { theme, module },
        );
        const controls = page.locator(".tl-reference-document-toolbar");
        await controls
          .getByRole("button", { name: "Save", exact: true })
          .waitFor();
        const all = await readBoxes(controls.locator("button"));
        const context =
          "TradeLink " + module + " editor " + width + "/" + theme;
        checkControls(all, {
          context,
          count: 3,
          equalRow: width > 620,
          equalWidth: width > 620,
          width,
        });
        checkControls(all.slice(0, 2), {
          context,
          count: 2,
          equalRow: true,
          equalWidth: true,
          width,
        });
        assert.ok(
          all.every((button) => button.height >= (width <= 720 ? 44 : 40)),
          context,
        );
        assert.deepEqual(
          await controls
            .locator("button")
            .evaluateAll((nodes) => nodes.map((button) => button.disabled)),
          [true, true, false],
          context + ": permission-related disabled states unchanged",
        );
        editorGroups++;
      }

      for (const pane of panes) {
        await page.setContent(
          '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
            pane.html,
        );
        await page.evaluate((theme) => {
          document.documentElement.dataset.apsMondayTheme = theme;
        }, theme);
        for (const file of [
          "apsyntra-styles.bundle.css",
          ...(pane.css ?? []),
        ]) {
          await page.addStyleTag({ url: base + "/frontend/" + file });
        }
        const group = page.locator(pane.group);
        const context = pane.name + " " + width + "/" + theme;
        checkControls(await readBoxes(group.locator(pane.controls)), {
          context,
          count: pane.count,
          equalRow: pane.equalRow?.(width),
          equalWidth: pane.equalWidth,
          width,
        });
        if (pane.topPair) {
          checkControls(
            await readBoxes(group.locator(pane.topPair.join(", "))),
            {
              context: context + " date pair",
              count: 2,
              equalRow: true,
              width,
            },
          );
        }
        cases++;
      }
      for (const app of native) {
        await page.setContent(
          '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"><main id="native-host" class="main"></main></div>',
        );
        await page.evaluate(
          async ({ base, theme, app }) => {
            document.documentElement.dataset.apsMondayTheme = theme;
            const { [app.mount]: mount } = await import(
              base + "/frontend/" + app.module
            );
            mount(document.getElementById("native-host"), {
              mode: "fixture",
              submit: async () => {
                throw new Error("Fixture does not submit");
              },
              load: async () => ({
                tools: [],
                personnel: [],
                requests: [],
                employees: [],
                departments: [],
                evaluations: [],
                scope: "read",
              }),
            });
          },
          { base, theme, app },
        );
        for (const file of ["apsyntra-styles.bundle.css", app.css]) {
          await page.addStyleTag({ url: base + "/frontend/" + file });
        }
        for (const selector of app.checks) {
          const group = page.locator(selector);
          if (selector.startsWith(".ttr-dialog")) {
            await group.evaluate((el) => el.closest("dialog").showModal());
          }
          const controls = await readBoxes(
            group.locator("button:not([hidden])"),
          );
          const context = app.name + " " + selector + " " + width + "/" + theme;
          checkControls(controls, { context, count: 2, equalRow: true, width });
          assert.ok(
            controls.every(
              (button) => button.height >= (width <= 720 ? 44 : 40),
            ),
            context,
          );
          for (const property of ["fontSize", "fontWeight", "paddingInline"]) {
            assert.equal(
              new Set(controls.map((button) => button[property])).size,
              1,
              context + ": differing " + property,
            );
          }
          cases++;
        }
      }
    }
  }
  console.log(
    JSON.stringify({
      status: "PASS",
      buttonAlignmentCases: cases,
      tradeLinkEditorCases: editorGroups,
      screenGroups:
        panes.length +
        native.reduce((count, app) => count + app.checks.length, 1),
    }),
  );
} finally {
  await browser?.close();
  await server.close();
}
