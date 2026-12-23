import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const assets = new Map([
  [
    "/frontend/fund-tracker-solid-host.js",
    "frontend/fund-tracker-solid-host.js",
  ],
  [
    "/frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js",
  ],
  [
    "/frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css",
  ],
  [
    "/frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js",
    "frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js",
  ],
  ["/frontend/fund-tracker-fonts.css", "frontend/fund-tracker-fonts.css"],
]);
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (assets.has(path)) {
    const file = readFileSync(resolve(root, assets.get(path)));
    response.writeHead(200, {
      "content-type": path.endsWith(".css")
        ? "text/css; charset=utf-8"
        : "text/javascript; charset=utf-8",
    });
    response.end(file);
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(
    "<!doctype html><html><head><meta charset=utf-8></head><body><main id=root>native fallback</main></body></html>",
  );
});
await new Promise((resolveListen) =>
  server.listen(0, "127.0.0.1", resolveListen),
);

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : {}),
  });
  const address = server.address();

  const manualPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  manualPage.on("pageerror", (error) => errors.push(error.message));
  await manualPage.goto("http://127.0.0.1:" + address.port);
  const manual = await manualPage.evaluate(async () => {
    const bridge =
      await import("/frontend/fund-tracker-solid-host.js?v=manual");
    const root = document.querySelector("#root");
    const auth = { isSignedIn: true, userId: "manual-user" };
    if (!(await bridge.prepareFundTrackerRegistrySolid())) {
      throw new Error("Manual host preparation failed");
    }
    if (
      !bridge.mountFundTrackerRegistrySolid({
        container: root,
        result: {
          status: "PASS",
          companyCode: "WASS",
          role: "GENERAL_MANAGER",
        },
        model: {},
        auth,
        api: {},
        userId: auth.userId,
        workspaceId: "manual-workspace",
        view: "manual",
      })
    ) {
      throw new Error("Manual host mount failed");
    }
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (root.querySelector('[data-frt-react-manual="true"]')) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const manualRoot = root.querySelector('[data-frt-react-manual="true"]');
    if (!manualRoot) throw new Error("React manual did not render");
    const output = {
      company: manualRoot.getAttribute("data-company-code") === "WASS",
      roles:
        manualRoot.querySelectorAll(".frt-manual-roles article").length === 4,
      steps: manualRoot.querySelectorAll(".frt-manual-steps > li").length === 4,
      statuses:
        manualRoot.querySelectorAll(".frt-manual-statuses > p").length === 5,
      workflow: manualRoot.textContent.includes("Approval & Transfer Workflow"),
      liquidation: manualRoot.textContent.includes("Liquidation Submission"),
      opex: manualRoot.textContent.includes("OPEX Analytics Dashboard"),
      mobileNoOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
    };
    bridge.disposeFundTrackerRegistrySolid();
    return output;
  });
  await manualPage.close();

  const opexPage = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  opexPage.on("pageerror", (error) => errors.push(error.message));
  await opexPage.goto("http://127.0.0.1:" + address.port);
  const opex = await opexPage.evaluate(async () => {
    const bridge = await import("/frontend/fund-tracker-solid-host.js?v=opex");
    const root = document.querySelector("#root");
    const auth = { isSignedIn: true, userId: "opex-user" };
    const result = {
      status: "PASS",
      role: "FINANCE_MANAGER",
      companyCode: "WASS",
      summary: { pending_liquidation_count: 2 },
      analytics: {
        requestedTotal: "100000.00",
        spentTotal: "75000.00",
        topCategories: [
          { category: "Fuel", requestedAmount: "40000.00" },
          { category: "Supplies", requestedAmount: "30000.00" },
        ],
        monthlyTrend: [
          {
            month: "2026-10",
            requestedAmount: "40000.00",
            spentAmount: "30000.00",
          },
          {
            month: "2026-11",
            requestedAmount: "60000.00",
            spentAmount: "45000.00",
          },
        ],
      },
      opex: {
        from: "2026-12-01",
        to: "2026-12-19",
        departments: [
          {
            department: "Operations",
            count: 2,
            requestedAmount: "100000.00",
            spentAmount: "75000.00",
          },
        ],
      },
      agingStatus: "PASS",
      aging: {
        awaiting_bank_execution: 0,
        on_track: 0,
        due_soon: 1,
        overdue: 1,
        completed: 0,
        pending_total: 2,
      },
      icStatus: "PASS",
      icSnapshot: {
        asOfDate: "2026-12-19",
        disclosure: "Synthetic intercompany ledger acceptance fixture.",
        summary: {
          totalReceivables: "100.00",
          totalPayables: "40.00",
          netIntercompanyPosition: "60.00",
          activeLoanCount: 1,
          activeLoanBalance: "50.00",
          overdueCount: 1,
          highExposurePairCount: 0,
          exposureThreshold: "100000.00",
        },
        companies: [{ code: "WAO" }, { code: "WASS" }],
        entities: [
          {
            companyCode: "WAO",
            receivables: "100.00",
            payables: "40.00",
            netPosition: "60.00",
          },
        ],
        receivablesMatrix: [
          {
            rowCompanyCode: "WAO",
            columnCompanyCode: "WASS",
            amount: "100.00",
          },
        ],
        payablesMatrix: [
          { rowCompanyCode: "WASS", columnCompanyCode: "WAO", amount: "40.00" },
        ],
        loans: [
          {
            id: "loan-1",
            lenderCode: "WAO",
            borrowerCode: "WASS",
            originalAmount: "100.00",
            outstandingBalance: "50.00",
            issueDate: "2026-11-01",
            daysOutstanding: 48,
            maturityDate: "2026-12-01",
            riskStatus: "OVERDUE",
          },
        ],
        obligations: [
          {
            id: "obligation-1",
            reference: "IC-2026-001",
            kind: "ADVANCE",
            creditorCode: "WAO",
            debtorCode: "WASS",
            principalAmount: "100.00",
            settledAmount: "60.00",
            outstandingAmount: "40.00",
            dueOn: "2026-12-01",
            riskStatus: "OVERDUE",
          },
        ],
      },
    };
    if (!(await bridge.prepareFundTrackerRegistrySolid())) {
      throw new Error("OPEX host preparation failed");
    }
    const mount = (nextResult) =>
      bridge.mountFundTrackerRegistrySolid({
        container: root,
        result: nextResult,
        model: {},
        auth,
        api: {},
        userId: auth.userId,
        workspaceId: "opex-workspace",
        view: "opex",
      });
    if (!mount(result)) throw new Error("OPEX host mount failed");
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (root.querySelector('[data-frt-react-opex="true"]')) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const opexRoot = root.querySelector('[data-frt-react-opex="true"]');
    if (!opexRoot) throw new Error("React OPEX view did not render");
    const initialText = opexRoot.textContent || "";
    const initial = {
      fourMetricCards:
        opexRoot.querySelectorAll(".frt-opex-cards article").length === 4,
      netPosition: initialText.includes("Net position"),
      requestedTrend: initialText.includes("Requested vs. Actual Trend"),
      categoryBreakdown: initialText.includes("Category Breakdown"),
      departmentMatrix: initialText.includes("Department Performance Matrix"),
      burnRate: initialText.includes("Burn Rate Analysis"),
      aging: initialText.includes("Liquidation aging"),
      intercompany: initialText.includes("Risk-Aware IC Matrix"),
      receivablesMatrix: initialText.includes("Receivables Matrix"),
      payablesMatrix: initialText.includes("Payables Matrix"),
      loan: initialText.includes("Active Intercompany Loans"),
      obligation: initialText.includes("IC-2026-001"),
      settlementAction: !!opexRoot.querySelector(
        '[data-action="frt-ic-settle"]',
      ),
      newEntryAction: !!opexRoot.querySelector(
        '[data-action="frt-ic-new-obligation"]',
      ),
      dateRange: !!opexRoot.querySelector('[data-action="frt-opex-range"]'),
    };
    const rangeButton = Array.from(
      opexRoot.querySelectorAll('[data-action="frt-opex-range"]'),
    ).find((button) => button.textContent.includes("Quarter"));
    const rangeCheck = !!rangeButton && !!rangeButton.getAttribute("data-from");

    const unavailable = {
      ...result,
      icSnapshot: null,
      icStatus: "UNAVAILABLE",
    };
    if (!mount(unavailable)) throw new Error("OPEX unavailable update failed");
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (root.textContent.includes("Intercompany ledger unavailable")) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const unavailableCheck =
      root.textContent.includes("Intercompany ledger unavailable") &&
      !!root.querySelector('[data-action="frt-ic-retry-read"]');
    bridge.disposeFundTrackerRegistrySolid();
    return { initial, rangeCheck, unavailableCheck };
  });
  await opexPage.close();

  for (const [group, checks] of Object.entries({ manual, ...opex })) {
    if (typeof checks !== "object" || checks === null) {
      assert.equal(checks, true, group);
      continue;
    }
    for (const [name, passed] of Object.entries(checks)) {
      assert.equal(passed, true, group + "." + name);
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "FUND_TRACKER_REACT_MANUAL_OPEX_PASS " +
      JSON.stringify({
        checks: 25,
        views: ["manual", "opex"],
        responsiveManualViewport: "390x844",
        intercompanyStates: ["available", "unavailable"],
      }),
  );
} finally {
  await browser?.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
