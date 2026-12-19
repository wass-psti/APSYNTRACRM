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
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const address = server.address();
  await page.goto("http://127.0.0.1:" + address.port);

  const result = await page.evaluate(async () => {
    const bridge =
      await import("/frontend/fund-tracker-solid-host.js?v=registry");
    const root = document.querySelector("#root");
    const auth = { isSignedIn: true, userId: "registry-user" };
    const companies = [
      { code: "WAO", name: "Watchdog Automation OPC" },
      { code: "WASS", name: "Watchdog Automation Sales & Services" },
      { code: "PSTI", name: "PLC Systems Technik, Inc." },
    ];
    const rows = [
      {
        requestId: "11111111-1111-4111-8111-111111111111",
        title: "Zebra Supply",
        voucher: "DV-WASS-202612-001",
        amount: "1200.00",
        status: "PENDING_APPROVAL",
        dateNeeded: "2026-12-25",
        filingStatus: "NOT_FILED",
        requestor: "Alex Example",
        onBehalfOf: "Operations",
        companyCode: "WASS",
        companyName: "Watchdog Automation Sales & Services",
        attachmentCount: 2,
        canArchive: true,
        liquidationStatus: "—",
      },
      {
        requestId: "22222222-2222-4222-8222-222222222222",
        title: "Alpha Printer",
        voucher: "DV-WASS-202612-002",
        amount: "500.50",
        status: "IN_PROGRESS",
        dateNeeded: "2026-12-01",
        filingStatus: "FILED",
        requestor: "Morgan Example",
        onBehalfOf: "",
        companyCode: "WASS",
        companyName: "Watchdog Automation Sales & Services",
        attachmentCount: 0,
        canArchive: true,
        liquidationStatus: "SUBMITTED",
      },
    ];
    const result = {
      status: "PASS",
      role: "GENERAL_MANAGER",
      companyCode: "WASS",
      companyName: "Watchdog Automation Sales & Services",
      companies,
      requests: rows,
      summary: {
        total_requests: 2,
        pending: 1,
        in_progress: 1,
        completed: 0,
        pending_liquidation_count: 0,
      },
      analytics: {
        requestedTotal: "1700.50",
        spentTotal: "500.50",
        topCategories: [],
        monthlyTrend: [],
      },
      totals: {
        requested: "1700.50",
        completed: "0.00",
        inProgress: "500.50",
        blocked: "0.00",
        blockedCount: 0,
        pendingLiquidation: "0.00",
      },
      agingStatus: "PASS",
      aging: {
        awaiting_bank_execution: 0,
        on_track: 0,
        due_soon: 0,
        overdue: 1,
        completed: 0,
        pending_total: 1,
      },
      register: {
        status: "PASS",
        requests: rows,
        canLoadMore: false,
        matching: 2,
        limitedCompanies: [],
      },
      attachmentCounts: {
        "11111111-1111-4111-8111-111111111111": 2,
        "22222222-2222-4222-8222-222222222222": 0,
      },
    };
    const model = {
      summary: result.summary,
      filter: "all",
      filingFilter: "all",
      from: "",
      to: "",
      companyFilter: "",
      companies,
      uniqueStatusOptions: [
        ["all", "all"],
        ["pending", "Pending"],
        ["in_progress", "In progress"],
        ["completed", "Completed"],
      ],
      allowedGroups: ["pending", "in_progress", "completed"],
      filteredRows: rows,
      shown: rows,
      currentPage: 0,
      pageSize: 25,
      pageCount: 1,
      archived: false,
      archiveCount: 0,
      archive: { requests: [], loaded: true, busy: false, error: null },
      overdueIds: ["11111111-1111-4111-8111-111111111111"],
      registerComplete: true,
      unified: true,
      registerAvailable: true,
      updated: "Dec 19, 2026",
      filtersActive: false,
      blocked: 0,
    };
    const waitFor = async (selector) => {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        if (root.querySelector(selector)) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error("Expected registry UI did not render: " + selector);
    };
    if (!(await bridge.prepareFundTrackerRegistrySolid())) {
      throw new Error("Fund Tracker host preparation failed");
    }
    if (
      !bridge.mountFundTrackerRegistrySolid({
        container: root,
        result,
        model,
        auth,
        api: {},
        userId: auth.userId,
        workspaceId: "registry-workspace",
        view: "tracker",
      })
    ) {
      throw new Error("React registry host mount failed");
    }
    await waitFor('[data-frt-react-registry="true"]');
    await waitFor('[data-frt-react-filters="true"]');

    const initial = {
      overviewMounted: !!root.querySelector('[data-frt-react-overview="true"]'),
      overviewMetrics: root.querySelectorAll(".frt-ref-metric").length === 4,
      statusDistribution: !!root.querySelector(".frt-ref-donut"),
      statusComparison: !!root.querySelector(".frt-ref-bars"),
      companySelector: !!root.querySelector("[data-frt-company-menu]"),
      newRequestAction: !!root.querySelector('[data-frt-section="new"]'),
      deadlineAlert: !!root.querySelector("[data-frt-solid-deadline-alert]"),
      registryMounted: !!root.querySelector('[data-frt-react-registry="true"]'),
      filtersMounted: !!root.querySelector('[data-frt-react-filters="true"]'),
      twoRows: root.querySelectorAll("[data-frt-solid-request]").length === 2,
      amountFormatting: root.textContent.includes("₱1,200.00"),
      delegatedRowActions: !!root.querySelector(
        '[data-action="frt-finance-detail"]',
      ),
      filingAction: !!root.querySelector('[data-action="frt-filing-toggle"]'),
      bulkActions:
        !!root.querySelector('[data-action="frt-bulk-approve"]') &&
        !!root.querySelector('[data-action="frt-batch-liquidate"]'),
    };

    root.querySelector("[data-frt-filters-toggle]")?.click();
    const form = root.querySelector("form[data-frt-react-filters]");
    const search = form?.querySelector('[name="search"]');
    if (!form || !search) throw new Error("React filter form did not open");
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(search, "Alpha");
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const status = form.querySelector('[name="status"]');
    Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value",
    ).set.call(status, "in_progress");
    status.dispatchEvent(new Event("change", { bubbles: true }));
    const formData = new FormData(form);
    const filterChecks = {
      searchNamePreserved: formData.get("search") === "Alpha",
      statusNamePreserved: formData.get("status") === "in_progress",
      companyFilterPresent: formData.has("in"),
      filingFilterPresent: formData.has("filing"),
      dateFiltersPresent: formData.has("from") && formData.has("to"),
      nativeSubmitContract: form.hasAttribute("data-frt-search-form"),
    };

    const sortButton = Array.from(root.querySelectorAll(".frt-ref-sort")).find(
      (button) => button.textContent.includes("Request Name"),
    );
    sortButton?.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const sortedTitles = Array.from(
      root.querySelectorAll("[data-frt-solid-request] .frt-ref-request-open"),
    ).map((button) => button.textContent);
    const sortChecks = {
      sortChanged: sortedTitles[0] === "Alpha Printer",
      accessibleSortState:
        root.querySelector('[aria-sort="ascending"]') !== null,
    };

    root.querySelector('[name="frt-select-all"]')?.click();
    const selectionChecks = {
      selectedCount:
        root.querySelector("[data-frt-selected]")?.textContent.trim() ===
        "2 selected",
      selectedRows: root.querySelectorAll("tr.is-selected").length === 2,
    };

    const archiveRow = {
      ...rows[0],
      title: "Archived Zebra Supply",
      archivedAt: "2026-12-18T08:00:00.000Z",
      archivedBy: "Alex Example",
      deleteBlock: null,
    };
    const archivedModel = {
      ...model,
      archived: true,
      archiveCount: 1,
      archive: {
        requests: [archiveRow],
        loaded: true,
        busy: false,
        error: null,
      },
    };
    if (
      !bridge.mountFundTrackerRegistrySolid({
        container: root,
        result,
        model: archivedModel,
        auth,
        api: {},
        userId: auth.userId,
        workspaceId: "registry-workspace",
        view: "tracker",
      })
    ) {
      throw new Error("Archived React registry update failed");
    }
    await waitFor("[data-frt-solid-archive]");
    const archiveChecks = {
      archiveTitle: root.textContent.includes("Archived Fund Requests"),
      archiveRow: root.textContent.includes("Archived Zebra Supply"),
      recoverAction: !!root.querySelector(
        '[data-action="frt-archive-restore"]',
      ),
      deleteAction: !!root.querySelector('[data-action="frt-request-delete"]'),
    };
    bridge.disposeFundTrackerRegistrySolid();
    return {
      initial,
      filterChecks,
      sortChecks,
      selectionChecks,
      archiveChecks,
    };
  });

  for (const [group, checks] of Object.entries(result)) {
    for (const [name, passed] of Object.entries(checks)) {
      assert.equal(passed, true, group + "." + name);
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "FUND_TRACKER_REACT_REGISTRY_PASS " +
      JSON.stringify({
        checks: 28,
        sections: [
          "overview",
          "registry",
          "filters",
          "sorting",
          "selection",
          "archive",
        ],
        framework: "React within existing host lifecycle",
      }),
  );
} finally {
  await browser?.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
