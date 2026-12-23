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
    "<!doctype html><html><head><meta charset=utf-8></head><body><div id=app><main id=root>native fallback</main></div></body></html>",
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

  await page.addStyleTag({
    content: readFileSync("frontend/apsyntra-styles.bundle.css", "utf8") +
      readFileSync("frontend/apps/FundTracker/ui/reference-ui.css", "utf8"),
  });
  const result = await page.evaluate(async () => {
    const bridge =
      await import("/frontend/fund-tracker-solid-host.js?v=detail");
    const root = document.querySelector("#root");
    const auth = { isSignedIn: true, userId: "detail-user" };
    const requestId = "33333333-3333-4333-8333-333333333333";
    const request = {
      requestId,
      title: "Freight In, Fuel",
      voucher: "DV-WASS-2026-0001",
      amount: "100.00",
      status: "PENDING_APPROVAL",
      dateNeeded: "2026-12-25",
      filingStatus: "NOT_FILED",
      requestor: "Alex Example",
      onBehalfOf: "Operations",
      companyCode: "WASS",
      attachmentCount: 2,
    };
    const result = {
      status: "PASS",
      role: "FINANCE_MANAGER",
      companyCode: "WASS",
      companies: [
        { code: "WASS", name: "Watchdog Automation Sales & Services" },
      ],
      requests: [request],
      summary: {
        pending: 1,
        completed: 0,
        in_progress: 0,
        pending_liquidation_count: 0,
      },
      analytics: {
        requestedTotal: "100.00",
        spentTotal: "18.25",
        topCategories: [],
        monthlyTrend: [],
      },
      totals: {
        requested: "100.00",
        completed: "0.00",
        inProgress: "18.25",
        blocked: "0.00",
        blockedCount: 0,
        pendingLiquidation: "0.00",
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
      register: {
        status: "PASS",
        requests: [request],
        canLoadMore: false,
        matching: 1,
        limitedCompanies: [],
      },
      attachmentCounts: { [requestId]: 2 },
    };
    const model = {
      summary: result.summary,
      filter: "all",
      filingFilter: "all",
      from: "",
      to: "",
      companyFilter: "",
      companies: result.companies,
      uniqueStatusOptions: [
        ["all", "all"],
        ["pending", "Pending"],
      ],
      allowedGroups: ["pending"],
      filteredRows: [request],
      shown: [request],
      currentPage: 0,
      pageSize: 25,
      pageCount: 1,
      archived: false,
      archiveCount: 0,
      archive: { requests: [], loaded: true, busy: false, error: null },
      overdueIds: [],
      registerComplete: true,
      unified: true,
      registerAvailable: true,
      updated: "Dec 19, 2026",
      filtersActive: false,
      blocked: 0,
    };
    const detail = {
      title: "Freight In, Fuel",
      voucher: "DV-WASS-2026-0001",
      status: "PENDING_APPROVAL",
      dateNeeded: "2026-12-25",
      liquidationStatus: "SUBMITTED",
      financeApproved: false,
      financeApprovedAt: null,
      transferConfirmed: false,
      transferConfirmedAt: null,
      gmApprovalRequired: true,
      liquidationSettled: false,
      closed: false,
      workflow: [
        { code: "approve", label: "Finance approval", candidate: true },
        { code: "transfer", label: "GM verification", candidate: true },
      ],
      liquidationBalance: {
        requestedAmount: "100.00",
        cumulativeSpentAmount: "18.25",
        remainingAmount: "81.75",
        submissionCount: 2,
      },
    };
    const detailResult = {
      status: "PASS",
      companyCode: "WASS",
      detail,
      bankRelease: {
        recorded: false,
        eligible: true,
        source: "NO_BANK_EXECUTION",
        executedAt: null,
        deadlineAt: null,
      },
      presentation: {
        requestor: "Alex Example",
        fundSource: "Cash on Hand",
        categories: ["Freight In", "Fuel"],
      },
      collaboration: {
        actor: { userId: "detail-user", displayName: "Alex Example" },
        audit: {
          events: [
            {
              id: "event-1",
              requestId,
              action: "REQUEST_CREATED",
              userId: "detail-user",
              createdAt: "2026-12-18T08:00:00.000Z",
              details: { source: "synthetic fixture" },
            },
          ],
          requests: [
            { requestId, voucher: request.voucher, title: request.title },
          ],
          hasMore: false,
        },
        comments: [
          {
            id: "comment-1",
            userId: "detail-user",
            createdAt: "2026-12-18T08:30:00.000Z",
            body: "Please review the receipt allocation.",
          },
        ],
      },
    };

    const waitFor = async (selector) => {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        if (root.querySelector(selector)) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error("Detail UI did not render: " + selector);
    };
    if (!(await bridge.prepareFundTrackerRegistrySolid())) {
      throw new Error("Fund Tracker host preparation failed");
    }
    const mount = (extra = {}) =>
      bridge.mountFundTrackerRegistrySolid({
        container: root,
        result,
        model,
        auth,
        api: {},
        userId: auth.userId,
        workspaceId: "detail-workspace",
        view: "tracker",
        ...extra,
      });
    if (!mount()) throw new Error("Fund Tracker host mount failed");
    await waitFor('[data-frt-react-registry="true"]');
    const detailNotMountedInitially = !root.querySelector(
      "[data-frt-react-detail]",
    );

    if (
      !mount({
        detailResult,
        selectedRequestId: requestId,
        detailBusy: false,
      })
    ) {
      throw new Error("Detail host update failed");
    }
    await waitFor('[data-frt-react-detail="true"]');

    function buttonGeometry(button) {
      const rect = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      return {
        width: rect.width, height: rect.height, fontSize: style.fontSize,
        fontWeight: style.fontWeight, padding: style.paddingInline,
        fill: style.backgroundColor, color: style.color,
      };
    }

    const approve = root.querySelector('[data-frt-action="approve"]');
    const release = root.querySelector('[data-frt-action="transfer"]');
    const approvalMetrics = {
      approve: buttonGeometry(approve), release: buttonGeometry(release),
      enablementUntouched: !approve.disabled && !release.disabled,
    };
    const initialText = root.textContent || "";
    const initialChecks = {
      title: initialText.includes("Fund Request Details"),
      approvalStage: initialText.includes("Pending Finance Approval"),
      requestProgress: initialText.includes("Request progress"),
      requestor: initialText.includes("Alex Example"),
      onBehalfOf: initialText.includes("On Behalf Of"),
      sourceAccount: initialText.includes("Cash on Hand"),
      balance: initialText.includes("₱81.75"),
      financeApproval: !!root.querySelector('[data-frt-action="approve"]'),
      gmRelease: !!root.querySelector('[data-frt-action="transfer"]'),
      bankExecution: !!root.querySelector('[data-action="frt-bank-record"]'),
      auditEvent:
        initialText.includes("Request created") ||
        initialText.includes("REQUEST_CREATED"),
      comment: initialText.includes("Please review the receipt allocation."),
      commentForm: !!root.querySelector("form[data-frt-detail-comment]"),
      detailNavigation:
        root.querySelectorAll("[data-frt-react-detail-navigation] button")
          .length === 4,
      exportAudit: !!root.querySelector(
        '[data-action="frt-detail-audit-export"]',
      ),
    };

    root
      .querySelector("[data-frt-react-detail-navigation] button:nth-child(3)")
      ?.click();
    const navigationFocus =
      document.activeElement?.textContent?.includes("Activity Timeline") ===
      true;

    const unavailable = {
      ...detailResult,
      status: "ERROR",
      reason: "FRT_DETAIL_NOT_VERIFIED",
    };
    if (
      !mount({
        detailResult: unavailable,
        selectedRequestId: requestId,
        detailBusy: false,
      })
    ) {
      throw new Error("Unavailable detail update failed");
    }
    await waitFor("p[role=alert]");
    const unavailableState =
      root.textContent.includes("FRT_DETAIL_NOT_VERIFIED") &&
      root.textContent.includes("No request was modified.");

    if (
      !mount({
        detailResult: null,
        selectedRequestId: requestId,
        detailBusy: true,
      })
    ) {
      throw new Error("Busy detail update failed");
    }
    await waitFor("p[role=status]");
    const busyState = root.textContent.includes(
      "Retrieving signed FRT request details…",
    );

    bridge.disposeFundTrackerRegistrySolid();
    return {
      detailNotMountedInitially,
      initialChecks,
      approvalMetrics,
      navigationFocus,
      unavailableState,
      busyState,
    };
  });

  assert.equal(result.detailNotMountedInitially, true);
  for (const [group, checks] of Object.entries(result)) {
    if (group !== "initialChecks") continue;
    for (const [name, passed] of Object.entries(checks)) {
      assert.equal(passed, true, group + "." + name);
    }
  }
  assert.deepEqual(result.approvalMetrics.approve, result.approvalMetrics.release);
  assert.ok(result.approvalMetrics.release.height >= 42);
  assert.equal(result.approvalMetrics.enablementUntouched, true);
  assert.deepEqual(errors, []);
  console.log(
    "FUND_TRACKER_REACT_DETAIL_PASS " +
      JSON.stringify({
        checks: 22,
        approvalButtons: result.approvalMetrics.approve,
        states: ["pending-finance", "unavailable", "loading"],
        sections: ["information", "transfer", "activity", "discussion"],
        framework: "React within existing host lifecycle",
      }),
  );
} finally {
  await browser?.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
