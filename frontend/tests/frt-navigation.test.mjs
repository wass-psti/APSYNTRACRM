import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import {
  FUND_TRACKER_APPLICATION_ROUTE,
  fundTrackerApplicationHref,
  parseFundTrackerApplicationRoute,
} from "../apps/FundTracker/fund-tracker-application.js";
import {
  resolveFRTRequestActionScope,
  projectFundTrackerRegistry,
} from "../apps/FundTracker/registry-model.js";
import { renderFRTFinanceReadOnly } from "../frt-finance-ui.js";

const requestId = "33333333-3333-4333-8333-333333333333";
const companyCode = "WASS";
const report = {
  status: "PASS",
  role: "GENERAL_MANAGER",
  companyCode,
  companies: [
    { code: "WASS", name: "Watchdog Automation Sales & Services" },
    { code: "PSTI", name: "Process Solutions Technology Inc." },
    { code: "WAO", name: "Watchdog Automation OPC" },
  ],
  summary: {
    total_requests: 30,
    pending: 10,
    in_progress: 12,
    completed: 8,
    pending_liquidation_count: 4,
  },
  analytics: {
    companyCode,
    requestedTotal: "120000.00",
    spentTotal: "60000.00",
    topCategories: [
      { category: "Office Supplies", requestedAmount: "50000.00" },
    ],
    monthlyTrend: [],
  },
  icStatus: "UNAVAILABLE",
  requests: Array.from({ length: 30 }, (_, index) => ({
    requestId:
      index === 0
        ? requestId
        : "33333333-3333-4333-8333-" + String(index).padStart(12, "0"),
    title: "Request " + String(index + 1).padStart(2, "0"),
    voucher: "DV-WASS-" + String(index + 1).padStart(3, "0"),
    status:
      index % 3 === 0
        ? "PENDING_APPROVAL"
        : index % 3 === 1
          ? "IN_PROGRESS"
          : "COMPLETED",
    dateNeeded: "2026-12-" + String((index % 28) + 1).padStart(2, "0"),
    filingStatus: index % 2 === 0 ? "FILED" : "NOT_FILED",
  })),
};

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const nativeUi = readFileSync(
  new URL("../frt-finance-ui.js", import.meta.url),
  "utf8",
);
const solidRegistry = readFileSync(
  new URL(
    "../apps/FundTracker/ui/components/FundTrackerRegistryFallback.tsx",
    import.meta.url,
  ),
  "utf8",
);
const globalSearch = readFileSync(
  new URL("../global-search.js", import.meta.url),
  "utf8",
);
const dashboardCss = readFileSync(
  new URL("../frt-reference-dashboard.css", import.meta.url),
  "utf8",
);
const styleBundle = readFileSync(
  new URL("../apsyntra-styles.bundle.css", import.meta.url),
  "utf8",
);
const scopeDocument = readFileSync(
  new URL(
    "../../docs/CP-FT-NAV-01A-ROUTE-AWARE-NAVIGATION.md",
    import.meta.url,
  ),
  "utf8",
);

test("Fund Tracker route round-trips view, company, filters, date range and pagination", () => {
  const href = fundTrackerApplicationHref({
    view: "opex",
    companyCode,
    statusFilter: "pending",
    filingStatus: "FILED",
    searchQuery: "office supplies",
    dateFrom: "2026-12-01",
    dateTo: "2026-12-20",
    page: 2,
  });
  assert.equal(
    href,
    "#/fund-tracker?view=opex&company=WASS&status=pending&filing=FILED&search=office+supplies&from=2026-12-01&to=2026-12-20&page=2",
  );
  assert.deepEqual(parseFundTrackerApplicationRoute(href), {
    view: "opex",
    companyCode,
    statusFilter: "pending",
    filingStatus: "FILED",
    searchQuery: "office supplies",
    dateFrom: "2026-12-01",
    dateTo: "2026-12-20",
    page: 2,
    action: "",
    section: "",
    query: "",
    record: null,
    archived: false,
    registerCompany: "",
  });
});

test("Fund Tracker request deep links preserve company and parent list context", () => {
  const href = fundTrackerApplicationHref({
    view: "tracker",
    companyCode,
    statusFilter: "pending",
    searchQuery: "printer",
    dateFrom: "2026-12-01",
    page: 1,
    recordId: requestId,
  });
  const parsed = parseFundTrackerApplicationRoute(href);
  assert.equal(parsed.companyCode, companyCode);
  assert.equal(parsed.view, "tracker");
  assert.equal(parsed.statusFilter, "pending");
  assert.equal(parsed.searchQuery, "printer");
  assert.equal(parsed.dateFrom, "2026-12-01");
  assert.equal(parsed.page, 1);
  assert.deepEqual(parsed.record, { companyCode, requestId });
});

test("invalid Fund Tracker route values fall back to safe defaults without breaking the application route", () => {
  const parsed = parseFundTrackerApplicationRoute(
    "#/fund-tracker?view=admin&company=../private&status=<script>&filing=ROOT&from=2026-02-31&to=not-a-date&page=-3&action=delete",
  );
  assert.equal(parsed.view, "tracker");
  assert.equal(parsed.companyCode, null);
  assert.equal(parsed.statusFilter, "all");
  assert.equal(parsed.filingStatus, "all");
  assert.equal(parsed.dateFrom, "");
  assert.equal(parsed.dateTo, "");
  assert.equal(parsed.page, 0);
  assert.equal(parsed.action, "");
  assert.equal(parsed.record, null);
  assert.equal(parseFundTrackerApplicationRoute("#/settings"), null);
  const invalidRecordHref = fundTrackerApplicationHref({
    recordId: "bad",
    companyCode,
  });
  assert.equal(invalidRecordHref, "#/fund-tracker?company=WASS");
  assert.equal(
    parseFundTrackerApplicationRoute(invalidRecordHref)?.record,
    null,
  );
  assert.equal(
    parseFundTrackerApplicationRoute(invalidRecordHref)?.companyCode,
    companyCode,
  );
});

test("command actions are bookmarkable and only reference existing Fund Tracker operations", () => {
  for (const action of [
    "new",
    "archive",
    "activity",
    "notifications",
    "refresh",
  ]) {
    const parsed = parseFundTrackerApplicationRoute(
      fundTrackerApplicationHref({ companyCode, action }),
    );
    assert.equal(parsed.action, action);
    assert.equal(parsed.companyCode, companyCode);
  }
  const ledger = parseFundTrackerApplicationRoute(
    fundTrackerApplicationHref({
      view: "opex",
      companyCode,
      section: "intercompany",
    }),
  );
  assert.equal(ledger.view, "opex");
  assert.equal(ledger.section, "intercompany");
});

test("request register filters signed rows and paginates without dropping rows from the current projection", () => {
  const html = renderFRTFinanceReadOnly({
    result: report,
    statusFilter: "pending",
    filingStatus: "FILED",
    dateFrom: "2026-12-01",
    dateTo: "2026-12-20",
    page: 0,
    searchQuery: "printer",
  });
  assert.match(html, /data-frt-search-form/);
  assert.match(html, /value="printer"/);
  assert.match(html, /value="pending" selected/);
  assert.match(html, /value="FILED" selected/);
  assert.match(html, /data-action="frt-finance-filter-reset"/);
  assert.match(html, /data-action="frt-finance-page"/);
  assert.match(html, /Pending approval/);
  assert.doesNotMatch(html, /Request 02/);
  assert.match(html, /Request 01/);
});

test("request register paginates the existing safe list in stable pages", () => {
  // Equal dates keep the signed order; different dates list the most recent first.
  const sameDay = {
    ...report,
    requests: report.requests.map((row) => ({
      ...row,
      dateNeeded: "2026-12-10",
    })),
  };
  const first = renderFRTFinanceReadOnly({ result: sameDay, page: 0 });
  const second = renderFRTFinanceReadOnly({ result: sameDay, page: 1 });
  assert.match(first, /Request 01/);
  assert.match(first, /Request 25/);
  assert.doesNotMatch(first, /Request 26/);
  assert.match(second, /Request 26/);
  assert.match(second, /Request 30/);
  assert.doesNotMatch(second, /Request 01/);
  assert.match(second, /Page 2 of 2/);
});

test("KPI and executive status summaries expose functional status-filter navigation", () => {
  const tracker = renderFRTFinanceReadOnly({ result: report, view: "tracker" });
  const executive = renderFRTFinanceReadOnly({
    result: report,
    view: "executive",
  });
  for (const status of ["pending", "in_progress", "completed"]) {
    assert.ok(
      tracker.includes(
        'data-action="frt-finance-filter-status" data-status="' + status + '"',
      ),
    );
    assert.ok(
      executive.includes(
        'data-action="frt-finance-filter-status" data-status="' + status + '"',
      ),
    );
  }
  assert.match(tracker, /data-action="frt-finance-detail"/);
  assert.match(tracker, /data-action="frt-bulk-import" (?:disabled )?title=/);
});

test("OPEX exposes a direct Intercompany Ledger shortcut without inventing unavailable drilldowns", () => {
  const html = renderFRTFinanceReadOnly({ result: report, view: "opex" });
  assert.match(html, /data-action="frt-finance-ledger"/);
  assert.match(html, /id="frt-intercompany-ledger"/);
  assert.match(html, /Open Intercompany Ledger/);
  assert.match(html, /Category Breakdown/);
  assert.doesNotMatch(html, /data-action="frt-category-drilldown"/);
});

test("application routes use the signed FRT native snapshot and URL-backed view/company navigation", () => {
  for (const fragment of [
    "parseFundTrackerApplicationRoute(hash)",
    "state.frtFinanceView=selectedRecord?'tracker':frtRoute.view",
    "state.frtRouteCompanyCode=selectedRecord?.companyCode||frtRoute.companyCode",
    "const frtRoute=parseFundTrackerApplicationRoute(hash);",
    "frtFinanceRunId:0",
    "const runId=++state.frtFinanceRunId",
    "runId===state.frtFinanceRunId&&seq===routeSerial",
    "if(seq===routeSerial&&pending&&pendingNativeSearchSelection===pending)",
    "if(seq!==routeSerial||location.hash!==hash)return;",
    "if(parts[0]!=='fund-tracker'&&state.frtFinanceBusy)",
    "preserveFRTNavigation?state.frtFinanceView:'tracker'",
    "navigateFundTracker({view:next,page:0})",
    "navigateFundTracker({companyCode:code,page:0})",
    "navigateFundTrackerRecord(requestId)",
    "finishFundTrackerRouteActions()",
    "frtFinanceScopeKey=identity+'|'+workspace",
    "focus({preventScroll:true})",
    "data-frt-search-form",
    "frt-finance-page",
    "frt-finance-filter-status",
  ])
    assert.ok(app.includes(fragment), fragment);
  assert.doesNotMatch(app, /createFundTrackerBoard|createFRTBoard/);
  assert.equal(app.includes("fundTracker.createRequest("), true);
});

test("global command palette accepts additional workspace navigation commands without a second palette", () => {
  assert.match(globalSearch, /getNavigation=\(\)=>\[\]/);
  assert.match(globalSearch, /collectNavigation\(doc,getNavigation\(\)\)/);
  for (const command of [
    "Open Fund Tracker",
    "Open Executive Dashboard",
    "Open OPEX Analytics",
    "Open User Manual",
    "Create New Fund Request",
    "Open Archive",
    "Open Activity Log",
    "Open Notification Center",
    "Open Intercompany Ledger",
    "Refresh Fund Tracker",
    "Filter Pending Approval",
    "Switch company:",
  ])
    assert.ok(app.includes(command), command);
});

test("unsupported reference-only navigation features are explicitly deferred without new operations", () => {
  for (const item of [
    "role-perspective and requestor filters",
    "sortable columns",
    "row checkboxes and bulk-action bar",
    "progressive server-side “Load More 50”",
    "permanent archive deletion",
    "bulk mark-all-read and clear-all notification actions",
    "mobile card-based request-list conversion",
    "date presets and OPEX-specific date-range queries",
    "auto-refresh",
    "anomaly and budget-variance alerts",
    "bulk liquidation reminders",
  ])
    assert.ok(scopeDocument.includes(item), item);
  assert.match(
    scopeDocument,
    /This release adds no placeholder controls or backend operations/,
  );
  assert.match(scopeDocument, /client-side in 25-row pages/);
});

test("responsive navigation styles and generated stylesheet include the new controls", () => {
  for (const selector of [
    ".frt-ref-metric-button",
    ".frt-ref-legend button",
    ".frt-ref-filters input",
    ".frt-ref-pagination",
    ".frt-request-detail-actions",
    ".frt-opex-toolbar-actions",
    "@media(max-width:760px)",
    ".frt-request-details[data-frt-detail-root]",
    "@media(max-width:640px)",
  ]) {
    assert.ok(dashboardCss.includes(selector), selector);
    assert.ok(styleBundle.includes(selector), selector);
  }
});

test("cross-company details retain originating company and parent register context", () => {
  const href = fundTrackerApplicationHref({
    companyCode: "WAO",
    recordCompanyCode: "WASS",
    recordId: requestId,
    statusFilter: "pending",
    filingStatus: "FILED",
    searchQuery: "printer",
    dateFrom: "2026-12-01",
    page: 1,
  });
  const parsed = parseFundTrackerApplicationRoute(href);
  assert.match(href, /^#\/fund-tracker\/record\/WASS\//);
  assert.equal(parsed.companyCode, "WASS");
  assert.equal(parsed.returnCompanyCode, "WAO");
  assert.deepEqual(parsed.record, { companyCode: "WASS", requestId });
  assert.equal(parsed.page, 1);
  assert.equal(parsed.searchQuery, "printer");
  assert.equal(parsed.statusFilter, "pending");
  assert.equal(parsed.filingStatus, "FILED");
  assert.equal(parsed.dateFrom, "2026-12-01");
  assert.equal(
    parseFundTrackerApplicationRoute(
      href.replace("company=WAO", "company=..%2Fprivate"),
    ).returnCompanyCode,
    undefined,
  );
  const returnHref = fundTrackerApplicationHref({
    ...parsed,
    companyCode: parsed.returnCompanyCode,
  });
  assert.equal(parseFundTrackerApplicationRoute(returnHref).companyCode, "WAO");
  assert.equal(parseFundTrackerApplicationRoute(returnHref).record, null);
  assert.match(app, /recordCompanyCode:origin,recordId:requestId/);
  assert.match(
    app,
    /parseFundTrackerApplicationRoute\(location.hash\)\?\.returnCompanyCode/,
  );
  assert.match(app, /finance\.companies\.some\(c=>c\.code===previous\)/);
});

function unifiedReport({ sameDay = false } = {}) {
  const globalRequests = report.requests.map((r, i) => ({
    ...r,
    ...(sameDay ? { dateNeeded: "2026-12-10" } : {}),
    companyCode: report.companies[i % 3].code,
    companyName: report.companies[i % 3].name,
  }));
  const attachmentCounts = Object.fromEntries(
    globalRequests.map((row) => [row.requestId, 0]),
  );
  return {
    ...report,
    requests: report.requests.filter((_, i) => i % 3 === 0),
    attachmentCounts,
    register: {
      status: "PASS",
      requests: globalRequests,
      limitedCompanies: [],
      visibleLimitPerCompany: 100,
    },
  };
}
test("unified table includes all companies on stable pages, with appropriate row action contexts", () => {
  const r = unifiedReport({ sameDay: true });
  for (const c of r.companies) {
    const result = {
      ...r,
      companyCode: c.code,
      role: "FINANCE_MANAGER",
      requests: r.register.requests.filter((row) => row.companyCode === c.code),
    };
    const first = renderFRTFinanceReadOnly({ result, page: 0 });
    const second = renderFRTFinanceReadOnly({ result, page: 1 });
    assert.match(first, /30 requests found/);
    assert.match(first, /Request 01/);
    assert.match(first, /Request 25/);
    assert.doesNotMatch(first, /Request 26/);
    assert.match(second, /Request 30/);
    assert.doesNotMatch(second, /Request 01/);
    for (const company of r.companies)
      assert.ok(
        first.includes('data-frt-origin-company="' + company.code + '"'),
      );
    const foreign = r.register.requests.find(
      (row) => row.companyCode !== c.code,
    );
    const foreignRow = first
      .split("<tr ")
      .find((row) =>
        row.includes('data-request-id="' + foreign.requestId + '"'),
      );
    assert.ok(foreignRow);
    assert.doesNotMatch(foreignRow, /Open in /);
    assert.ok(foreignRow.includes('data-frt-section="attachment-upload"'));
    assert.ok(foreignRow.includes('data-action="frt-ui-dialog"'));
    assert.match(foreignRow, /frt-filing-toggle/);
    for (const label of [
      "Discussion",
      "View Details",
      "Editable Disbursement Voucher",
      "Repeat This Request",
      "Edit Request",
    ])
      assert.ok(foreignRow.includes(label), label);
    const own = r.register.requests.find((row) => row.companyCode === c.code);
    const ownRow = first
      .split("<tr ")
      .find((row) => row.includes('data-request-id="' + own.requestId + '"'));
    assert.match(ownRow, /frt-filing-toggle/);
    assert.match(ownRow, /Edit Request/);
    assert.ok(first.includes("Breakdown by approval status · " + c.code));
  }
});
test("unified date, status and filing filters retain exact criteria and exclude undated rows", () => {
  const r = unifiedReport();
  r.register.requests[0].dateNeeded = "—";
  const html = renderFRTFinanceReadOnly({
    result: r,
    statusFilter: "PENDING_APPROVAL",
    filingStatus: "FILED",
    dateFrom: "2026-12-05",
    dateTo: "2026-12-10",
  });
  assert.match(html, /value="2026-12-05"/);
  assert.match(html, /Request 07/);
  assert.doesNotMatch(html, /Request 01|Request 02|Request 13/);
  const empty = renderFRTFinanceReadOnly({
    result: r,
    statusFilter: "REJECTED",
  });
  assert.match(empty, /No requests match the current filters/);
  assert.match(empty, /value="REJECTED" selected/);
});
test("unified register warns when capped or unavailable and escapes company metadata", () => {
  const r = unifiedReport({ sameDay: true });
  r.register.status = "PARTIAL";
  r.register.totalCount = null;
  r.register.limitedCompanies = ["WASS"];
  r.register.requests[1].companyName = "<img src=x onerror=alert(1)>";
  const capped = renderFRTFinanceReadOnly({ result: r });
  assert.match(capped, /Complete pagination is unavailable for WASS/);
  assert.match(capped, /&lt;img src=x/);
  assert.doesNotMatch(capped, /<img src=x/);
  const incomplete = renderFRTFinanceReadOnly({
    result: {
      ...r,
      register: {
        status: "UNAVAILABLE",
        requests: [],
        limitedCompanies: [],
        visibleLimitPerCompany: 100,
      },
    },
  });
  assert.match(incomplete, /Requests unavailable — refresh to retry/);
  assert.doesNotMatch(
    incomplete,
    /Request 01|No requests match the current filters/,
  );
});

test("unified register attachment actions retain the originating company scope", () => {
  // The app now hydrates signed snapshots through the exported integration entrypoint;
  // the metadata module's company-by-company helper is covered by its own contract tests.
  assert.match(
    app,
    /hydrateFRTAttachmentCounts[^;]*frt-attachment-metadata\.js/,
  );
  assert.match(
    app,
    /resolveFRTAttachmentRequest\(state\.frtFinance,requestId\)/,
  );
  assert.match(
    app,
    /const selectedCompanyCode=state\.frtFinance\.companyCode,companyCode=request\.companyCode\|\|selectedCompanyCode/,
  );
  assert.match(
    app,
    /report\.register\.requests\.filter\(row=>row\.companyCode===companyCode\)/,
  );
  assert.match(scopeDocument, /attachment preview/);
  assert.doesNotMatch(
    scopeDocument,
    /general request attachment upload, preview and download-all/,
  );
});

test("initial and background Fund Tracker snapshot replacements both hydrate attachment metadata", () => {
  assert.match(
    app,
    /hydrateFRTAttachmentCounts\(\{api:db,workspaceId:workspace,result\}\)/,
  );
  assert.match(
    app,
    /hydrateFRTAttachmentCounts\(\{api:db,workspaceId,result:signed\}\)/,
  );
  assert.match(app, /state\.frtFinanceRunId===financeRunAtRead/);
});

test("attachment dialog exposes Quick View and Download using the same verified original bytes", () => {
  assert.match(app, /data-frt-preview-id/);
  assert.match(app, /transfer\.download\(scope,attachmentId\)/);
  assert.match(app, /save\(file\.bytes,file\.name,file\.type\)/);
  assert.match(app, /application\/pdf/);
  assert.match(app, /image\/png/);
  assert.match(app, /text\/plain/);
  assert.match(app, /clearFRTAttachmentPreviewUrl/);
  assert.match(app, /data-frt-attachment-preview/);
});

test("Solid and native registries use the same unrestricted presentation model", () => {
  assert.match(
    solidRegistry,
    /frtReferenceActions\(props\.row,\s*props\.role,\s*props\.detailBusy\)/,
  );
  assert.match(
    nativeUi,
    /renderFRTReferenceActions\(r,result\.role,detailBusy\)/,
  );
  for (const renderer of [solidRegistry, nativeUi])
    assert.doesNotMatch(renderer, /Open in |frtReferenceAttachmentActions/);
});

test("row action scopes use the signed owning company for all nine view/owner combinations", () => {
  const result = unifiedReport();
  for (const view of result.companies) {
    const scopeReport = {
      ...result,
      companyCode: view.code,
      requests: result.register.requests.filter(
        (r) => r.companyCode === view.code,
      ),
    };
    for (const owner of result.companies) {
      const row = result.register.requests.find(
        (r) => r.companyCode === owner.code,
      );
      const scope = resolveFRTRequestActionScope(scopeReport, row.requestId);
      assert.equal(scope.companyCode, owner.code);
      assert.equal(scope.viewCompanyCode, view.code);
      assert.equal(scope.role, result.role);
      assert.deepEqual(
        new Set(scope.listedRequestIds),
        new Set(
          result.register.requests
            .filter((r) => r.companyCode === owner.code)
            .map((r) => r.requestId),
        ),
      );
    }
  }
});

test("unverified, unlisted and unauthorized company rows cannot resolve a row action", () => {
  const result = unifiedReport();
  const foreign = result.register.requests.find(
    (r) => r.companyCode !== result.companyCode,
  );
  assert.equal(
    resolveFRTRequestActionScope(
      { ...result, status: "BLOCKED" },
      foreign.requestId,
    ),
    null,
  );
  assert.equal(
    resolveFRTRequestActionScope(
      {
        ...result,
        companies: result.companies.filter(
          (c) => c.code !== foreign.companyCode,
        ),
      },
      foreign.requestId,
    ),
    null,
  );
  assert.equal(
    resolveFRTRequestActionScope(
      { ...result, register: { status: "UNAVAILABLE" } },
      foreign.requestId,
    ),
    null,
  );
  assert.equal(resolveFRTRequestActionScope(result, "not-in-list"), null);
});

function dispatchRowAction(name, state, client) {
  const start = app.indexOf(" case '" + name + "':");
  const body = app.slice(start, app.indexOf("\n case '", start + 8));
  const refreshes = [],
    dialogs = [];
  const context = {
    state,
    auth: { userId: "signed-user", isSignedIn: true },
    db: {},
    routeSerial: 1,
    modal: null,
    button: { dataset: { requestId: client.requestId } },
    name,
    resolveFRTRequestActionScope,
    e: String,
    ApiError: Error,
    fundTracker: client,
    fundTrackerPresentation: { renderFRTActionReview: (props) => props },
    toast: () => {},
    notice: (error) => {
      throw error;
    },
    loadFRTFinance: async (view) => {
      refreshes.push(view);
    },
    openModal: (title, content, submit) => {
      dialogs.push({ title, content, submit });
    },
  };
  return {
    dialogs,
    refreshes,
    run: () =>
      runInNewContext("(async()=>{switch(name){" + body + "}})()", context),
  };
}

test("filing sends the owning company and refreshes the original view after confirmation", async () => {
  const result = unifiedReport();
  const owner = result.register.requests.find(
    (row) => row.companyCode === "WAO",
  );
  const state = {
    tab: "finance",
    frtFinance: { ...result, companyCode: "WASS" },
    context: { workspace_id: "ws" },
    boardId: "board",
  };
  const calls = [];
  const action = dispatchRowAction("frt-filing-toggle", state, {
    requestId: owner.requestId,
    updateFiling: async (args) => calls.push(args),
  });
  await action.run();
  assert.equal(action.dialogs.length, 1);
  assert.equal(calls.length, 0);
  await action.dialogs[0].submit();
  assert.equal(calls[0].companyCode, "WAO");
  assert.equal(calls[0].requestId, owner.requestId);
  assert.deepEqual(action.refreshes, ["WASS"]);
  state.frtFinance = { ...state.frtFinance, companyCode: "PSTI" };
  await assert.rejects(action.dialogs[0].submit, /FRT view changed/);
  assert.equal(calls.length, 1);
});

test("cross-company archive still requires signed eligibility, GM role and an explicit confirmation", async () => {
  const result = unifiedReport();
  const row = result.register.requests.find((row) => row.companyCode === "WAO");
  const state = {
    tab: "finance",
    frtFinance: { ...result, companyCode: "PSTI", role: "GENERAL_MANAGER" },
    context: { workspace_id: "ws" },
    boardId: "board",
  };
  const reads = [],
    writes = [];
  let eligible = false;
  const client = {
    requestId: row.requestId,
    actionSpec: () => ({ label: "Archive request", payload: "none" }),
    loadRequestDetail: async (args) => {
      reads.push(args);
      return {
        status: "PASS",
        detail: {
          title: row.title,
          voucher: row.voucher,
          status: row.status,
          workflow: [{ code: "archive", candidate: eligible }],
        },
      };
    },
    executeAction: async (args) => writes.push(args),
  };
  const denied = dispatchRowAction("frt-archive-review", state, client);
  await denied.run();
  assert.equal(denied.dialogs.length, 0);
  eligible = true;
  const allowed = dispatchRowAction("frt-archive-review", state, client);
  await allowed.run();
  assert.equal(allowed.dialogs.length, 1);
  assert.equal(writes.length, 0);
  await allowed.dialogs[0].submit(new Map());
  assert.equal(reads[1].companyCode, "WAO");
  assert.equal(writes[0].companyCode, "WAO");
  assert.equal(writes[0].requestId, row.requestId);
  assert.deepEqual(allowed.refreshes, ["PSTI"]);
  state.frtFinance = { ...state.frtFinance, role: "FINANCE_APPROVER" };
  const wrongRole = dispatchRowAction("frt-archive-review", state, client);
  await wrongRole.run();
  assert.equal(reads.length, 2);
  assert.equal(writes.length, 1);
});

test("Fund Tracker Manual uses the React view with a native/Solid fallback", () => {
  const wrapper = readFileSync(
    new URL(
      "../apps/FundTracker/ui/components/FundTrackerManual.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  const react = readFileSync(
    new URL("../apps/FundTracker/react-ui/Manual.tsx", import.meta.url),
    "utf8",
  );
  const solidApp = readFileSync(
    new URL("../apps/FundTracker/ui/FundTrackerApp.tsx", import.meta.url),
    "utf8",
  );
  const received = [];
  const html = renderFRTFinanceReadOnly({
    result: report,
    view: "manual",
    onRegistryModel: (value) => received.push(value),
  });
  assert.equal(received.length, 1);
  assert.equal(received[0].view, "manual");
  assert.match(html, /data-frt-solid-host/);
  assert.match(html, /Fund Released Tracker — User Manual/);
  assert.match(wrapper, /loadReactDashboard/);
  assert.match(wrapper, /FundTrackerManualFallback/);
  assert.match(react, /data-frt-react-manual/);
  assert.match(react, /frt-manual-roles/);
  assert.match(react, /frt-manual-steps/);
  assert.match(solidApp, /loadReactDashboard=\{props\.loadReactDashboard\}/);
  assert.match(
    app,
    /\['tracker','manual','executive','opex'\]\.includes\(state\.frtFinanceView\)/,
  );
  assert.doesNotMatch(react, /from ["']solid-js["']/);
});

test("Executive Dashboard uses React presentation inside the existing Solid host lifecycle", () => {
  const component = readFileSync(
    new URL(
      "../apps/FundTracker/ui/components/FundTrackerExecutiveDashboard.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  const react = readFileSync(
    new URL(
      "../apps/FundTracker/react-ui/ExecutiveDashboard.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  const solidApp = readFileSync(
    new URL("../apps/FundTracker/ui/FundTrackerApp.tsx", import.meta.url),
    "utf8",
  );
  const received = [];
  const html = renderFRTFinanceReadOnly({
    result: report,
    view: "executive",
    onRegistryModel: (value) => received.push(value),
  });
  assert.equal(received.length, 1);
  assert.equal(received[0].view, "executive");
  assert.match(html, /data-frt-solid-host/);
  assert.match(html, /Executive Dashboard/);
  assert.match(component, /loadReactDashboard/);
  assert.match(component, /FundTrackerExecutiveDashboardFallback/);
  assert.match(component, /onMount/);
  assert.match(component, /data-frt-react-executive-host/);
  assert.match(react, /data-frt-react-executive/);
  assert.match(react, /StatusDistribution/);
  assert.match(react, /LiquidationAging/);
  assert.match(react, /data-action="frt-finance-filter-status"/);
  assert.match(solidApp, /loadReactDashboard=\{props\.loadReactDashboard\}/);
  assert.doesNotMatch(react, /from ["']solid-js["']/);
});

test("OPEX Analytics uses React charts and existing financial action contracts", () => {
  const wrapper = readFileSync(
    new URL(
      "../apps/FundTracker/ui/components/FundTrackerOpexAnalytics.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  const component = readFileSync(
    new URL("../apps/FundTracker/react-ui/OpexAnalytics.tsx", import.meta.url),
    "utf8",
  );
  const solidApp = readFileSync(
    new URL("../apps/FundTracker/ui/FundTrackerApp.tsx", import.meta.url),
    "utf8",
  );
  const received = [];
  const html = renderFRTFinanceReadOnly({
    result: report,
    view: "opex",
    onRegistryModel: (value) => received.push(value),
  });
  assert.equal(received.length, 1);
  assert.equal(received[0].view, "opex");
  assert.match(html, /data-frt-solid-host/);
  assert.match(html, /OPEX Analytics/);
  assert.match(wrapper, /data-frt-solid-opex/);
  assert.match(wrapper, /FundTrackerOpexAnalyticsFallback/);
  assert.match(component, /data-frt-react-opex/);
  assert.match(component, /FundTrackerLiquidationAgingReact/);
  assert.match(component, /FundTrackerCategoryBarsReact/);
  assert.match(component, /frt-finance-ledger/);
  assert.match(component, /frt-ic-retry-read/);
  assert.match(component, /frt-ic-new-obligation/);
  assert.match(component, /frt-ic-settle/);
  for (const role of ["GENERAL_MANAGER", "FINANCE_MANAGER", "FINANCE_APPROVER"])
    assert.ok(component.includes(role));
  assert.match(solidApp, /loadReactDashboard=\{props\.loadReactDashboard\}/);
  assert.doesNotMatch(component, /from ["']solid-js["']/);
});

test("Fund Tracker register-only company and archive filters round-trip independently of requesting company", () => {
  const href = fundTrackerApplicationHref({
    companyCode: "WASS",
    archived: true,
    registerCompany: "PSTI",
  });
  assert.equal(href, "#/fund-tracker?company=WASS&in=PSTI&list=archived");
  const route = parseFundTrackerApplicationRoute(href);
  assert.equal(route.companyCode, "WASS");
  assert.equal(route.registerCompany, "PSTI");
  assert.equal(route.archived, true);
  assert.equal(
    parseFundTrackerApplicationRoute("#/fund-tracker?in=bad%20code&list=x")
      .registerCompany,
    "",
  );
  assert.equal(
    parseFundTrackerApplicationRoute("#/fund-tracker?list=x").archived,
    false,
  );
});

test("Solid registry projection filters list company without changing requesting company and isolates archived rows", () => {
  const companies = [
    { code: "WASS", name: "Watchdog" },
    { code: "PSTI", name: "PSTI" },
    { code: "WAO", name: "WAO" },
  ];
  const row = (id, companyCode) => ({
    requestId: id,
    voucher: "DV-" + id,
    title: "R " + id,
    status: "PENDING_APPROVAL",
    dateNeeded: "2026-12-10",
    filingStatus: "NOT_FILED",
    companyCode,
  });
  const result = {
    companyCode: "WASS",
    companies,
    summary: {},
    register: {
      status: "PASS",
      requests: [row("a", "WASS"), row("b", "PSTI"), row("c", "WAO")],
      limitedCompanies: [],
    },
  };
  assert.equal(projectFundTrackerRegistry({ result }).filteredRows.length, 3);
  const psti = projectFundTrackerRegistry({ result, registerCompany: "PSTI" });
  assert.deepEqual(
    psti.filteredRows.map((r) => r.requestId),
    ["b"],
  );
  assert.equal(psti.companyFilter, "PSTI");
  assert.equal(psti.companyFilter === result.companyCode, false);
  assert.equal(
    projectFundTrackerRegistry({ result, registerCompany: "NOPE" })
      .companyFilter,
    "",
  );
  const archive = {
    busy: false,
    requests: [
      { requestId: "x", companyCode: "WAO" },
      { requestId: "y", companyCode: "WASS" },
    ],
  };
  const archived = projectFundTrackerRegistry({
    result,
    archived: true,
    registerCompany: "WAO",
    archive,
  });
  assert.equal(archived.archived, true);
  assert.deepEqual(
    archived.archive.requests.map((r) => r.requestId),
    ["x"],
  );
  assert.equal(projectFundTrackerRegistry({ result, archive }).archive, null);
});

test("Fund Tracker native fallback renders deadline alerts first and retains archive filters", () => {
  const result = {
    ...report,
    agingStatus: "PASS",
    aging: {
      pending_total: 5,
      awaiting_bank_execution: 1,
      on_track: 1,
      due_soon: 1,
      overdue: 2,
      completed: 0,
    },
  };
  const active = renderFRTFinanceReadOnly({ result });
  assert.ok(active.indexOf("frt-alert-banner") >= 0);
  assert.ok(
    active.indexOf("frt-alert-banner") < active.indexOf("frt-ref-hero"),
  );
  assert.match(active, /Liquidation Deadlines/);
  assert.doesNotMatch(active, /Pending Liquidation/);
  assert.match(active, /name="list"/);
  assert.match(active, /name="in"/);
  const dueSoonResult = {
    ...result,
    summary: { ...result.summary, pending_liquidation_count: 0 },
    aging: {
      pending_total: 2,
      awaiting_bank_execution: 0,
      on_track: 0,
      due_soon: 2,
      overdue: 0,
      completed: 0,
    },
  };
  const dueSoonHtml = renderFRTFinanceReadOnly({ result: dueSoonResult });
  assert.match(dueSoonHtml, /2 due soon/);
  const alertBanner = dueSoonHtml.slice(
    dueSoonHtml.indexOf("frt-alert-banner"),
    dueSoonHtml.indexOf("frt-ref-hero"),
  );
  assert.match(alertBanner, /2 due within 24 hours/);
  assert.doesNotMatch(alertBanner, /0 pending|0 awaiting liquidation/);
  const overview = readFileSync(
    new URL(
      "../apps/FundTracker/ui/components/FundTrackerOverviewFallback.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(
    overview,
    /dueSoon\(\) \? dueSoon\(\) \+ " due within 24 hours"/,
  );
  assert.ok(
    overview.includes(
      "Breakdown by approval status · {props.result.companyCode}",
    ),
  );

  const archived = renderFRTFinanceReadOnly({
    result,
    archived: true,
    registerCompany: "WAO",
    archive: {
      busy: false,
      requests: [
        {
          requestId: "55555555-5555-4555-8555-000000000001",
          voucher: "DV-WAO-202612-009",
          title: "Archived WAO request",
          status: "PENDING_APPROVAL",
          liquidationStatus: "NOT_STARTED",
          dateNeeded: "2026-12-11",
          archivedAt: "2026-12-12T01:00:00Z",
          companyCode: "WAO",
        },
      ],
    },
  });
  assert.match(archived, /Archived Fund Requests/);
  assert.match(archived, /Archived WAO request/);
  assert.match(archived, /data-company-code="WAO"/);
  assert.doesNotMatch(archived, /data-frt-finance-detail/);
});

test("React registry and filters preserve independent list filters and archived request presentation", () => {
  const registry = readFileSync(
    new URL("../apps/FundTracker/react-ui/Registry.tsx", import.meta.url),
    "utf8",
  );
  const overview = readFileSync(
    new URL("../apps/FundTracker/react-ui/Overview.tsx", import.meta.url),
    "utf8",
  );
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const filters = readFileSync(
    new URL(
      "../apps/FundTracker/react-ui/RegistryFilters.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(filters, /name="list"/);
  assert.match(filters, /name="in"/);
  assert.match(registry, /data-frt-solid-archive/);
  assert.match(registry, /data-action="frt-archive-restore"/);
  assert.match(registry, /data-company-code=\{row\.companyCode\}/);
  assert.ok(
    overview.indexOf("data-frt-solid-deadline-alert") <
      overview.indexOf("frt-ref-hero"),
  );
  assert.match(overview, /Liquidation Deadlines/);
  assert.match(app, /function loadFundTrackerRegisterArchiveIfNeeded/);
  assert.match(app, /archived:values\.get\('list'\)==='archived'/);
  assert.match(app, /registerCompany:String\(values\.get\('in'\)\|\|''\)/);
  assert.match(app, /bindFRTArchiveControls\(container\)/);
});
