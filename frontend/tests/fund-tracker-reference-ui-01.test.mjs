import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  projectFundTrackerRegistry, registryAgeDays, registryAmountLabel, registryDateLabel, registryLiquidationLabel,
  needsDeadline, sortRegistryRows,
} from "../apps/FundTracker/registry-model.js";
import { parseFundTrackerApplicationRoute, fundTrackerApplicationHref } from "../apps/FundTracker/fund-tracker-application.js";
import { renderFRTActivityTable } from "../frt-collaboration-ui.js";
import { renderFundTrackerNative } from "../fund-tracker-ui.js";
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const companies = [{ code: "WASS", name: "Watchdog" }, { code: "PSTI", name: "PSTI" }, { code: "WAO", name: "WAO" }];
const row = (requestId, title, extra = {}) => ({ requestId, title, voucher: "DV-" + requestId, status: "DONE", approvalStage: "released", liquidationStatus: "NOT_SUBMITTED", filingStatus: "NOT_FILED", dateNeeded: "2026-12-10", companyCode: "WASS", ...extra });
const result = (requests, extra = {}) => ({ status: "PASS", role: "FINANCE_MANAGER", companyCode: "WASS", companies, requests, summary: { total_requests: requests.length }, ...extra });

test("amounts come only from a generated request name and only for finance roles", () => {
  const named = row("a", "Fuel, Oil & Lubricants - WASS - 1,234,567.80");
  assert.equal(registryAmountLabel(named, "FINANCE_APPROVER"), "₱1,234,567.80");
  assert.equal(registryAmountLabel(row("b", "Other Expense - PSTI - ₱8,500.00"), "GENERAL_MANAGER"), "₱8,500.00");
  assert.equal(registryAmountLabel(named, "REQUESTOR"), "—");
  for (const title of ["Operating Supplies", "Invoice 1,234.50", "Rent - WASS - 12,34.00", "Rent - WASS - 100"])
    assert.equal(registryAmountLabel(row("c", title), "FINANCE_MANAGER"), "—", title);
});

test("register sorts by date, amount and name without losing rows or the signed order of ties", () => {
  const rows = [row("a", "B - WASS - 20.00", { dateNeeded: "2026-12-01" }), row("b", "A - WASS - 100.00", { dateNeeded: "2026-12-05" }), row("c", "C - WASS - 3.00", { dateNeeded: "2026-12-05" })];
  assert.deepEqual(projectFundTrackerRegistry({ result: result(rows) }).shown.map((item) => item.requestId), ["b", "c", "a"]);
  assert.deepEqual(sortRegistryRows(rows, "amount", "desc", "FINANCE_MANAGER").map((item) => item.requestId), ["b", "a", "c"]);
  assert.deepEqual(sortRegistryRows(rows, "name", "asc", "FINANCE_MANAGER").map((item) => item.requestId), ["b", "a", "c"]);
});

test("dates, age and liquidation labels are derived from signed values only", () => {
  const now = new Date(2026, 11, 17, 9);
  assert.equal(registryDateLabel("2026-12-07"), "12/7/2026");
  assert.equal(registryDateLabel("—"), "—");
  assert.equal(registryAgeDays("2026-12-03", now), 14);
  assert.equal(registryAgeDays("2026-12-12", now), 0);
  assert.equal(registryAgeDays("2027-01-01", now), 0);
  assert.equal(registryLiquidationLabel(row("a", "x")), "Pending");
  assert.equal(registryLiquidationLabel(row("a", "x", { status: "PENDING_APPROVAL", approvalStage: "pending_finance_approval" })), "—");
  assert.equal(registryLiquidationLabel(row("a", "x", { liquidationStatus: "APPROVED" })), "Approved");
  assert.equal(registryLiquidationLabel(row("a", "x", { liquidationStatus: undefined })), "—");
  assert.equal(needsDeadline(row("a", "x", { liquidationStatus: "APPROVED" })), false);
  assert.equal(needsDeadline(row("a", "x")), true);
});

test("approval-stage filters survive the route instead of resetting to all", () => {
  for (const status of ["pending_finance_approval", "pending_gm_approval", "approved_for_release", "released", "closed"]) {
    assert.equal(parseFundTrackerApplicationRoute(fundTrackerApplicationHref({ companyCode: "WASS", statusFilter: status })).statusFilter, status);
  }
  assert.equal(parseFundTrackerApplicationRoute("#/fund-tracker?status=not_a_stage").statusFilter, "all");
});

test("overdue rows are highlighted only for supplied signed deadlines", () => {
  const report = result([row("a", "One"), row("b", "Two")]);
  const html = renderFundTrackerNative({ result: report, overdueIds: ["b"] });
  assert.equal((html.match(/<tr class="is-overdue"/g) || []).length, 1);
  assert.equal((html.match(/frt-ref-overdue">Overdue/g) || []).length, 1);
  assert.doesNotMatch(renderFundTrackerNative({ result: report }), /<tr class="is-overdue"/);
});

test("company banner can be hidden but never while access is unresolved", () => {
  assert.match(renderFundTrackerNative({ result: result([]), bannerHidden: true }), /data-frt-company-banner hidden/);
  assert.doesNotMatch(renderFundTrackerNative({ result: { status: "BLOCKED", reason: "X" }, bannerHidden: true }), /data-frt-company-banner hidden/);
});

test("activity table escapes audit content", () => {
  const html = renderFRTActivityTable([{ id: 1, requestId: "a", userId: null, action: "REQUEST_CREATED", createdAt: "2026-12-11T08:00:00Z", details: { remarks: "<img src=x>" } }], [{ requestId: "a", title: "<b>x</b>", voucher: "DV-1" }]);
  assert.doesNotMatch(html, /<img|<b>x/);
  assert.match(html, /System/);
});

test("register paints before attachment counts and secondary reads", () => {
  const app = read("app.js");
  const loader = app.slice(app.indexOf("async function loadFRTFinance("), app.indexOf("async function loadFundTrackerAttachmentCounts("));
  assert.doesNotMatch(loader, /await hydrateFRTAttachmentCounts/);
  assert.match(loader, /void loadFundTrackerAttachmentCounts\(result,workspace\)/);
  assert.match(app, /requestIdleCallback\(read/);
});

test("reference typeface is self-hosted within the existing font policy", () => {
  const fonts = read("fund-tracker-fonts.css");
  for (const [, file] of fonts.matchAll(/url\("\.\/(assets\/fonts\/[^"]+)"\)/g)) assert.ok(existsSync(new URL("../" + file, import.meta.url)), file);
  assert.doesNotMatch(fonts, /https?:|data:/);
  assert.match(read("fund-tracker-solid-host.js"), /fund-tracker-fonts\.css/);
  assert.doesNotMatch(read("apps/FundTracker/ui/reference-ui.css"), /@import|https?:\/\/(?!www\.w3\.org)/);
});
