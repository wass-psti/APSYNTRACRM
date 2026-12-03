import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FUND_TRACKER_APPLICATION_ROUTE,
  fundTrackerApplicationHref,
  parseFundTrackerApplicationRoute,
} from "../apps/FundTracker/fund-tracker-application.js";
import { renderFRTFinanceReadOnly } from "../frt-finance-ui.js";

const requestId = "33333333-3333-4333-8333-333333333333";
const companyCode = "WASS";
const report = {
  status: "PASS",
  role: "GENERAL_MANAGER",
  companyCode,
  companies: [
    { code: "WASS", name: "Watchdog Automation Sales & Services" },
    { code: "PSTI", name: "PLC Systems Technik, Inc." },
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
    topCategories: [{ category: "Office Supplies", requestedAmount: "50000.00" }],
    monthlyTrend: [],
  },
  icStatus: "UNAVAILABLE",
  allCompanyRequests: Array.from({ length: 30 }, (_, index) => ({
    companyCode: index % 3 === 0 ? 'WASS' : index % 3 === 1 ? 'PSTI' : 'WAO',
    companyName: index % 3 === 0 ? 'Watchdog Automation Sales & Services' :
      index % 3 === 1 ? 'PLC Systems Technik, Inc.' : 'Watchdog Automation OPC',
    requestId: index === 0 ? requestId :
      "33333333-3333-4333-8333-" + String(index).padStart(12, "0"),
    title: "Request " + String(index + 1).padStart(2, "0"),
    voucher: "DV-WASS-" + String(index + 1).padStart(3, "0"),
    status: index % 3 === 0 ? "PENDING_APPROVAL" :
      index % 3 === 1 ? "IN_PROGRESS" : "COMPLETED",
    dateNeeded: "2026-12-" + String((index % 28) + 1).padStart(2, "0"),
    filingStatus: index % 2 === 0 ? "FILED" : "NOT_FILED",
  })),
  requests: Array.from({ length: 10 }, (_, index) => ({
    requestId: '33333333-3333-4333-8333-' + String(index + 1).padStart(12, '0'),
    title: 'Selected company request ' + index, voucher: 'DV-' + index,
    status: 'PENDING_APPROVAL', dateNeeded: '2026-12-02', filingStatus: 'NOT_FILED',
  })),
};

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const globalSearch = readFileSync(new URL("../global-search.js", import.meta.url), "utf8");
const dashboardCss = readFileSync(new URL("../frt-reference-dashboard.css", import.meta.url), "utf8");
const styleBundle = readFileSync(new URL("../apsyntra-styles.bundle.css", import.meta.url), "utf8");
const scopeDocument = readFileSync(
  new URL("../../docs/CP-FT-NAV-01A-ROUTE-AWARE-NAVIGATION.md", import.meta.url),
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
  const invalidRecordHref = fundTrackerApplicationHref({ recordId: "bad", companyCode });
  assert.equal(invalidRecordHref, "#/fund-tracker?company=WASS");
  assert.equal(parseFundTrackerApplicationRoute(invalidRecordHref)?.record, null);
  assert.equal(parseFundTrackerApplicationRoute(invalidRecordHref)?.companyCode, companyCode);
});

test("command actions are bookmarkable and only reference existing Fund Tracker operations", () => {
  for (const action of ["new", "archive", "activity", "notifications", "refresh"]) {
    const parsed = parseFundTrackerApplicationRoute(
      fundTrackerApplicationHref({ companyCode, action }),
    );
    assert.equal(parsed.action, action);
    assert.equal(parsed.companyCode, companyCode);
  }
  const ledger = parseFundTrackerApplicationRoute(
    fundTrackerApplicationHref({ view: "opex", companyCode, section: "intercompany" }),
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
  const first = renderFRTFinanceReadOnly({ result: report, page: 0 });
  const second = renderFRTFinanceReadOnly({ result: report, page: 1 });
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
  const executive = renderFRTFinanceReadOnly({ result: report, view: "executive" });
  for (const status of ["pending", "in_progress", "completed"]) {
    assert.ok(tracker.includes('data-action="frt-finance-filter-status" data-status="' + status + '"'));
    assert.ok(executive.includes('data-action="frt-finance-filter-status" data-status="' + status + '"'));
  }
  assert.match(tracker, /data-action="frt-finance-detail"/);
  assert.match(tracker, /disabled title="Bulk fund-request import is not connected"/);
  assert.match(tracker, /disabled title="Domain export is not connected in this phase"/);
});

test("OPEX exposes a direct Intercompany Ledger shortcut without inventing unavailable drilldowns", () => {
  const html = renderFRTFinanceReadOnly({ result: report, view: "opex" });
  assert.match(html, /data-action="frt-finance-ledger"/);
  assert.match(html, /id="frt-intercompany-ledger"/);
  assert.match(html, /Open Intercompany Ledger/);
  assert.match(html, /Category Breakdown/);
  assert.doesNotMatch(html, /data-action="frt-category-drilldown"/);
});

test("application routes preserve the FRT board snapshot and use URL-backed view/company navigation", () => {
  for (const fragment of [
    "parseFundTrackerApplicationRoute(hash)",
    "state.frtFinanceView=selectedRecord?'tracker':frtRoute.view",
    "state.frtRouteCompanyCode=selectedRecord?.companyCode||frtRoute.companyCode",
    "const reuseFundTrackerBoard=",
    "frtFinanceRunId:0",
    "const runId=++state.frtFinanceRunId",
    "runId===state.frtFinanceRunId&&seq===routeSerial",
    "if(seq===routeSerial&&pending&&pendingNativeSearchSelection===pending)",
    "location.hash===hash&&state.view==='board'&&state.boardId===fundTrackerBoard.id",
    "if(parts[0]!=='fund-tracker'&&state.frtFinanceBusy)",
    "preserveFRTNavigation?state.frtFinanceView:'tracker'",
    "navigateFundTracker({view:next,page:0})",
    "navigateFundTracker({companyCode:code,page:0})",
    "navigateFundTrackerRecord(requestId)",
    "finishFundTrackerRouteActions()",
    "frtFinanceScopeKey=identity+'|'+workspace",
    "scrollIntoView({block:'start'})",
    "data-frt-search-form",
    "frt-finance-page",
    "frt-finance-filter-status",
  ]) assert.ok(app.includes(fragment), fragment);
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
  ]) assert.ok(app.includes(command), command);
});

test("unsupported reference-only navigation features are explicitly deferred without new operations", () => {
  for (const item of [
    "role-perspective and requestor filters",
    "sortable columns",
    "row checkboxes and bulk-action bar",
    "progressive server-side “Load More 50”",
    "general request attachment upload, preview and download-all",
    "permanent archive deletion",
    "bulk mark-all-read and clear-all notification actions",
    "mobile card-based request-list conversion",
    "date presets and OPEX-specific date-range queries",
    "auto-refresh",
    "anomaly and budget-variance alerts",
    "bulk liquidation reminders",
  ]) assert.ok(scopeDocument.includes(item), item);
  assert.match(scopeDocument, /This release adds no placeholder controls or backend operations/);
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

test("unified register displays each originating company and keeps foreign-company mutations out of the row",()=>{
 const html=renderFRTFinanceReadOnly({result:report});
 assert.match(html,/Fund Requests — All Companies/);
 assert.match(html,/Originating Company/);
 assert.match(html,/WASS/);
 assert.match(html,/PSTI/);
 assert.match(html,/WAO/);
 assert.match(html,/data-company-code="PSTI"/);
 assert.match(html,/30 requests across all companies/);
});
test("foreign-company request details are rendered read-only while selected-company details retain actions",()=>{
 const detail={companyCode:"PSTI",title:"Foreign request",voucher:"PSTI-1",status:"PENDING_APPROVAL",
  liquidationStatus:"NOT_SUBMITTED",financeApproved:false,transferConfirmed:false,closed:false,
  workflow:[{code:"approve",label:"Approve",candidate:true}]};
 const foreign=renderFRTFinanceReadOnly({result:report,selectedRequestId:requestId,
  detailResult:{status:"PASS",detail},view:"tracker"});
 assert.match(foreign,/Read-only cross-company request view/);
 assert.doesNotMatch(foreign,/data-action="frt-finance-action"/);
 const local=renderFRTFinanceReadOnly({result:report,selectedRequestId:requestId,
  detailResult:{status:"PASS",detail:{...detail,companyCode:"WASS"}},view:"tracker"});
 assert.match(local,/data-action="frt-finance-action"/);
});
