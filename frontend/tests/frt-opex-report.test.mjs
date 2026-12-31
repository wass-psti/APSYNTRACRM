import assert from "node:assert/strict";
import { test } from "node:test";
import { unzipSync, strFromU8 } from "fflate";
import {
  canExportOpexReport, buildOpexReport, opexReportCsv,
  opexReportXlsx, opexReportPdfDefinition, downloadOpexReport,
} from "../apps/FundTracker/ui/opex-report.ts";

const fixture = () => ({
  status: "PASS", analyticsStatus: "PASS", companyCode: "WASS", role: "FINANCE_MANAGER",
  analytics: {
    companyCode: "WASS", requestedTotal: "90071992547409931234567890.01",
    spentTotal: "90071992547409931234567890.02",
    monthlyTrend: [
      { month: "2026-10", requestedAmount: "0.01", spentAmount: "0.02" },
      { month: "2026-11", requestedAmount: "90071992547409931234567890.00", spentAmount: "90071992547409931234567890.00" },
    ],
    topCategories: [{ category: '=HYPERLINK("unsafe")', requestedAmount: "0.01" }],
  },
  opex: { from: "2026-10-01", to: "2026-11-30", requestCount: 9,
    departments: [{ department: "R&D <QA>", count: 9, requestedAmount: "90071992547409931234567890.01", spentAmount: "90071992547409931234567890.02" }] },
  summary: { pending_liquidation_count: 4, hidden_bank_account: "never-export" },
  agingStatus: "PASS", aging: { overdue: 2, pending_total: 4 },
  icStatus: "PASS", icSnapshot: { asOfDate: "2026-12-31", summary: { netIntercompanyPosition: "-0.01", totalReceivables: "100.00", totalPayables: "100.01", activeLoanCount: 3 },
    obligations: [{ account: "never-export", requestId: "never-export" }] },
});
const find = (report, section, item) => report.rows.find(cells => cells[0] === section && cells[1] === item);

test("signed company/date scope, exact cents, selected trend rows and separate risk/IC scope", () => {
  const result = fixture(), months = result.analytics.monthlyTrend.slice(-1);
  const report = buildOpexReport(result, months, "2026-12-31");
  assert.equal(report.fileStem, "opex-report-WASS-2026-12-31");
  assert.equal(find(report, "Scope", "Company")[7], "WASS");
  assert.match(find(report, "Scope", "Financial period")[7], /2026-10-01 to 2026-11-30 \(date filed\)/);
  assert.deepEqual(find(report, "Summary", "Financial totals").slice(2, 7),
    ["9", "90071992547409931234567890.01", "90071992547409931234567890.02", "-0.01", "100.00"]);
  assert.equal(find(report, "Trend", "Monthly rows")[2], "1");
  assert.equal(find(report, "Trend", "2026-10"), undefined);
  assert.equal(find(report, "Trend", "2026-11")[3], "90071992547409931234567890.00");
  assert.equal(find(report, "Category", '=HYPERLINK("unsafe")')[3], "0.01");
  assert.equal(find(report, "Department", "R&D <QA>")[2], "9");
  assert.equal(find(report, "Risk", "Pending liquidation")[2], "4");
  assert.match(find(report, "Risk", "Pending liquidation")[7], /Current signed company summary/);
  assert.equal(find(report, "Aging", "Overdue")[2], "2");
  assert.equal(find(report, "IC ledger", "Net intercompany position")[7], "PHP -0.01");
  assert.match(find(report, "IC ledger", "Scope")[7], /as of 2026-12-31/);
  assert.ok(!JSON.stringify(report).includes("never-export"));
});

test("all three formats derive exactly the same rows, safe literal labels and negative decimals", () => {
  const result = fixture(), report = buildOpexReport(result, result.analytics.monthlyTrend, "2026-12-31");
  const csv = opexReportCsv(report);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /"'=HYPERLINK\(""unsafe""\)"/);
  assert.match(csv, /"-0\.01"/);
  const workbook = opexReportXlsx(report);
  assert.deepEqual(opexReportXlsx(report), workbook);
  const zip = unzipSync(workbook);
  assert.ok(zip["[Content_Types].xml"]);
  assert.equal(Object.keys(zip).length, 5);
  const sheet = strFromU8(zip["xl/worksheets/sheet1.xml"]);
  assert.equal((sheet.match(/<row r="/g) || []).length, report.rows.length);
  assert.equal((sheet.match(/t="inlineStr"/g) || []).length, report.rows.length * 8);
  assert.ok(!/<f(?:\s|>)/.test(sheet));
  assert.match(sheet, /R&amp;D &lt;QA&gt;/);
  assert.match(sheet, /90071992547409931234567890\.01/);
  assert.match(sheet, />-0\.01</);
  const pdf = opexReportPdfDefinition(report);
  assert.equal(pdf.content[0].text, "OPEX Analytics Report");
  assert.deepEqual(pdf.content[1].table.body.map(cells => cells.map(cell => cell.text)), report.rows);
});

test("ordinary role, unknown counts, zero denominator, and missing/stale signed response", async () => {
  const result = fixture();
  result.role = "REQUESTOR";
  result.opex = { from: "", to: "", requestCount: 0, departments: null };
  result.analytics.requestedTotal = "0";
  result.analytics.spentTotal = "0.01";
  result.agingStatus = "UNAVAILABLE";
  result.icStatus = "UNAVAILABLE";
  result.summary = {};
  const months = result.analytics.monthlyTrend;
  assert.ok(canExportOpexReport(result, months));
  const report = buildOpexReport(result, months);
  assert.equal(find(report, "Summary", "Financial totals")[6], "Unavailable");
  assert.equal(find(report, "Department", "Displayed departments")[2], "Unavailable");
  assert.equal(find(report, "Risk", "Pending liquidation")[2], "Unavailable");
  assert.equal(find(report, "IC ledger", "Scope")[7], "Unavailable in this signed view.");
  assert.equal(find(report, "IC ledger", "Total receivables"), undefined);
  assert.equal(canExportOpexReport({...result, analyticsStatus: "UNAVAILABLE"}, months), false);
  assert.equal(canExportOpexReport({...result, companyCode: "PSTI"}, months), false);
  assert.equal(canExportOpexReport(result, [{...months[0], requestedAmount:"1.23"}]), false);
  assert.equal(canExportOpexReport({...result, analytics:{...result.analytics, requestedTotal:"bad"}}, months), false);
  await assert.rejects(downloadOpexReport({...result,status:"DENIED"}, months, "csv"), /not available/);
  assert.equal(await downloadOpexReport(result, months, "pdf", () => false), false);
});
