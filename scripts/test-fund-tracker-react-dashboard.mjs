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
const requests = [];
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  requests.push(path);
  if (assets.has(path)) {
    const file = readFileSync(resolve(root, assets.get(path)));
    const css = path.endsWith(".css");
    response.writeHead(200, {
      "content-type": css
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
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const address = server.address();
  await page.goto("http://127.0.0.1:" + address.port);

  const result = await page.evaluate(async () => {
    const bridge =
      await import("/frontend/fund-tracker-solid-host.js?v=acceptance");
    const root = document.querySelector("#root");
    const auth = { isSignedIn: true, userId: "synthetic-user" };
    const api = {};
    const model = {};
    const userId = "synthetic-user";
    const workspaceId = "synthetic-workspace";
    const fixtures = {
      WAO: {
        companyCode: "WAO",
        summary: {
          pending: 0,
          completed: 0,
          in_progress: 0,
          pending_liquidation_count: 0,
        },
        analytics: {
          requestedTotal: "0.00",
          spentTotal: "0.00",
          topCategories: [],
          monthlyTrend: [],
        },
        agingStatus: "PASS",
        aging: {
          awaiting_bank_execution: 0,
          on_track: 0,
          due_soon: 0,
          overdue: 0,
          completed: 0,
          pending_total: 0,
        },
      },
      WASS: {
        companyCode: "WASS",
        summary: {
          pending: 9,
          completed: 13,
          in_progress: 18,
          pending_liquidation_count: 7,
        },
        analytics: {
          requestedTotal: "1234567.89",
          spentTotal: "456789.12",
          topCategories: [
            { category: "Office Supplies", requestedAmount: "750000.00" },
            { category: "Equipment", requestedAmount: "500000.00" },
          ],
          monthlyTrend: [
            "2026-06",
            "2026-07",
            "2026-08",
            "2026-09",
            "2026-10",
            "2026-11",
          ].map((month, index) => ({
            month,
            requestedAmount: (100000 + index * 10000).toFixed(2),
            spentAmount: (50000 + index * 5000).toFixed(2),
          })),
        },
        agingStatus: "PASS",
        aging: {
          awaiting_bank_execution: 2,
          on_track: 1,
          due_soon: 1,
          overdue: 2,
          completed: 1,
          pending_total: 7,
        },
      },
      PSTI: {
        companyCode: "PSTI",
        summary: {
          pending: 3,
          completed: 0,
          in_progress: 0,
          pending_liquidation_count: 1,
        },
        analytics: {
          requestedTotal: "999999999999999999999999.99",
          spentTotal: "12345678901234567890.12",
          topCategories: [
            {
              category: "<img src=x onerror=alert(1)>",
              requestedAmount: "999999999999999999999999.99",
            },
          ],
          monthlyTrend: [
            {
              month: "2026-12",
              requestedAmount: "999999999999999999999999.99",
              spentAmount: "12345678901234567890.12",
            },
          ],
        },
        agingStatus: "UNAVAILABLE",
        aging: null,
      },
    };
    const waitForCompany = async (companyCode) => {
      for (let attempt = 0; attempt < 80; attempt += 1) {
        if (
          root.querySelector(
            '[aria-label="Executive Dashboard for ' + companyCode + '"]',
          )
        )
          return;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error("React dashboard did not render company " + companyCode);
    };
    if (!(await bridge.prepareFundTrackerRegistrySolid())) {
      throw new Error("Fund Tracker Solid host preparation failed");
    }
    const dashboardRequestedBeforeExecutive = performance
      .getEntriesByType("resource")
      .some((entry) => entry.name.includes("fund-tracker-react-dashboard.js"));
    const mount = (result) =>
      bridge.mountFundTrackerRegistrySolid({
        container: root,
        result: { status: "PASS", ...result },
        model,
        auth,
        api,
        userId,
        workspaceId,
        view: "executive",
      });
    if (!mount(fixtures.WASS)) throw new Error("Executive host mount failed");
    await waitForCompany("WASS");

    const initial = root.textContent || "";
    const initialChecks = {
      reactFrameworkMarker: !!root.querySelector(
        '[data-frt-react-executive="true"]',
      ),
      metricCards: root.querySelectorAll(".frt-exec-card").length === 4,
      chartPanels: root.querySelectorAll(".frt-soft-panel").length === 3,
      requestChart: !!root.querySelector(
        '[aria-label*="13 completed, 18 in progress, 9 pending approval"]',
      ),
      statusSliceCounts: ["9", "13", "18"].every((value) =>
        root.querySelector(".frt-ref-donut").textContent.includes(value),
      ),
      category:
        initial.includes("Office Supplies") && initial.includes("Equipment"),
      aging:
        initial.includes("Awaiting bank execution") &&
        initial.includes("Pending: 7."),
      exactAmounts:
        initial.includes("1,234,567.89") && initial.includes("456,789.12"),
    };

    if (!mount(fixtures.PSTI)) throw new Error("PSTI dashboard update failed");
    await waitForCompany("PSTI");
    const psti = root.textContent || "";
    const pstiChecks = {
      updatedCompany:
        root.querySelector('[aria-label="Executive Dashboard for PSTI"]') !==
        null,
      largeExactAmount: psti.includes("999,999,999,999,999,999,999,999.99"),
      untrustedCategoryText: psti.includes("<img src=x onerror=alert(1)>"),
      noInjectedImage: root.querySelector("img") === null,
      agingUnavailable: psti.includes(
        "Liquidation aging is unavailable right now.",
      ),
    };

    if (!mount(fixtures.WAO)) throw new Error("WAO dashboard update failed");
    await waitForCompany("WAO");
    const wao = root.textContent || "";
    const zeroChecks = {
      updatedCompany:
        root.querySelector('[aria-label="Executive Dashboard for WAO"]') !==
        null,
      emptyCategory: wao.includes("No categorized expenses yet."),
      emptyTrend: wao.includes("No monthly figures yet."),
      noFalseAlert: !wao.includes("Budget utilization exceeds 90%"),
    };
    bridge.disposeFundTrackerRegistrySolid();
    return {
      dashboardRequestedBeforeExecutive,
      initialChecks,
      pstiChecks,
      zeroChecks,
    };
  });

  assert.equal(
    result.dashboardRequestedBeforeExecutive,
    false,
    "dashboard bundle stays unloaded until the executive view opens",
  );
  for (const [group, checks] of Object.entries(result)) {
    if (typeof checks !== "object" || checks === null) continue;
    for (const [name, passed] of Object.entries(checks)) {
      assert.equal(passed, true, group + "." + name);
    }
  }
  assert.ok(
    requests.includes(
      "/frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js",
    ),
    "React dashboard asset requested on the executive route",
  );
  assert.deepEqual(errors, []);

  for (const viewport of [
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    const responsivePage = await browser.newPage({ viewport });
    const responsiveErrors = [];
    responsivePage.on("pageerror", (error) =>
      responsiveErrors.push(error.message),
    );
    await responsivePage.goto("http://127.0.0.1:" + address.port);
    const layout = await responsivePage.evaluate(async () => {
      const bridge =
        await import("/frontend/fund-tracker-solid-host.js?v=responsive");
      const root = document.querySelector("#root");
      const auth = { isSignedIn: true, userId: "responsive-user" };
      const result = {
        status: "PASS",
        companyCode: "WASS",
        summary: {
          pending: 2,
          completed: 3,
          in_progress: 1,
          pending_liquidation_count: 1,
        },
        analytics: {
          requestedTotal: "1200.00",
          spentTotal: "600.00",
          topCategories: [{ category: "Supplies", requestedAmount: "1200.00" }],
          monthlyTrend: [
            {
              month: "2026-12",
              requestedAmount: "1200.00",
              spentAmount: "600.00",
            },
          ],
        },
        agingStatus: "PASS",
        aging: {
          awaiting_bank_execution: 0,
          on_track: 0,
          due_soon: 1,
          overdue: 0,
          completed: 0,
          pending_total: 1,
        },
      };
      if (!(await bridge.prepareFundTrackerRegistrySolid())) {
        throw new Error("Responsive Solid host preparation failed");
      }
      if (
        !bridge.mountFundTrackerRegistrySolid({
          container: root,
          result,
          model: {},
          auth,
          api: {},
          userId: auth.userId,
          workspaceId: "responsive-workspace",
          view: "executive",
        })
      ) {
        throw new Error("Responsive dashboard host mount failed");
      }
      for (let attempt = 0; attempt < 80; attempt += 1) {
        if (root.querySelector('[data-frt-react-executive="true"]')) break;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      const dashboard = root.querySelector('[data-frt-react-executive="true"]');
      if (!dashboard)
        throw new Error("Responsive React dashboard did not render");
      const measurement = {
        width: innerWidth,
        dashboardWidth: Math.round(dashboard.getBoundingClientRect().width),
        metricCards: dashboard.querySelectorAll(".frt-exec-card").length,
        pageOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        rootOverflow: root.scrollWidth > root.clientWidth + 2,
      };
      bridge.disposeFundTrackerRegistrySolid();
      return measurement;
    });
    assert.equal(layout.width, viewport.width);
    assert.equal(layout.metricCards, 4);
    assert.equal(layout.pageOverflow, false, JSON.stringify(layout));
    assert.equal(layout.rootOverflow, false, JSON.stringify(layout));
    assert.deepEqual(responsiveErrors, []);
    await responsivePage.close();
  }

  console.log(
    "FUND_TRACKER_REACT_DASHBOARD_PASS " +
      JSON.stringify({
        companies: 3,
        checks: 17,
        responsiveViewports: ["1440x1000", "768x1024", "390x844"],
        framework: "React within existing Solid host lifecycle",
        lazyBundle: true,
        calculations: "shared exact-decimal money.ts",
      }),
  );
} finally {
  await browser?.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
