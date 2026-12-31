import { strToU8, zipSync } from "fflate";
import { amountCents, centsToDecimal, validMoney } from "./money.ts";

export type OpexReportFormat = "csv" | "xlsx" | "pdf";
type Row = string[];
export type OpexReport = { fileStem: string; rows: Row[] };
const headers = [
  "Section", "Item", "Count", "Requested (PHP)", "Liquidated (PHP)",
  "Difference (PHP)", "Utilization (%)", "Notes",
];
const signedMoney = /^-?\d{1,30}(?:\.\d{1,2})?$/;
const day = /^\d{4}-\d{2}-\d{2}$/;
const validCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const decimal = (value: unknown): string => {
  if (typeof value !== "string" || !signedMoney.test(value)) return "Unavailable";
  const negative = value.startsWith("-");
  const cents = amountCents(negative ? value.slice(1) : value);
  return (negative && cents !== 0n ? "-" : "") + centsToDecimal(cents);
};
const difference = (requested: string, liquidated: string): string => {
  const cents = amountCents(requested) - amountCents(liquidated);
  return (cents < 0n ? "-" : "") + centsToDecimal(cents);
};
const percent = (requestedTotal: string, spentTotal: string): string => {
  // Keep the exact integer basis-point calculation; avoid floating point loss.
  const requested = amountCents(requestedTotal);
  if (!requested) return "Unavailable";
  const bp = (amountCents(spentTotal) * 10000n + requested / 2n) / requested;
  return centsToDecimal(bp);
};
const count = (value: unknown) => validCount(value) ? String(value) : "Unavailable";
const label = (value: unknown) => typeof value === "string" && value.trim() ? value : "Unavailable";
const row = (section: string, item: string, values: Partial<{ count: string; requested: string; spent: string; difference: string; used: string; note: string }> = {}): Row =>
  [section, item, values.count ?? "", values.requested ?? "", values.spent ?? "", values.difference ?? "", values.used ?? "", values.note ?? ""];
const today = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
};

type AmountPair = { requestedAmount: string; spentAmount: string };
type Month = AmountPair & { month: string };
type Category = { category: string; requestedAmount: string };
type Department = AmountPair & { department: string; count: number };

function isPair(value: any): value is AmountPair {
  return !!value && validMoney(value.requestedAmount) && validMoney(value.spentAmount);
}
function isMonth(value: any): value is Month {
  return isPair(value) && typeof (value as Month).month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test((value as Month).month);
}
function isCategory(value: any): value is Category {
  return !!value && typeof value.category === "string" && validMoney(value.requestedAmount);
}
function isDepartment(value: any): value is Department {
  return isPair(value) && typeof (value as Department).department === "string" && validCount((value as Department).count);
}

/** Only already validated, rendered signed projections are exportable. */
export function canExportOpexReport(result: any, visibleMonths: unknown): boolean {
  const a = result?.analytics;
  if (result?.status !== "PASS" || result.analyticsStatus !== "PASS" || (a?.companyCode !== undefined && a.companyCode !== result.companyCode) || typeof result.companyCode !== "string" || !/^[A-Za-z0-9_-]{1,32}$/.test(result.companyCode) ||
      !validMoney(a?.requestedTotal) || !validMoney(a?.spentTotal) ||
      !Array.isArray(a.monthlyTrend) || !a.monthlyTrend.every(isMonth) ||
      !Array.isArray(a.topCategories) || !a.topCategories.every(isCategory) ||
      !Array.isArray(visibleMonths) || !visibleMonths.every(isMonth)) return false;
  const matching = visibleMonths.length <= a.monthlyTrend.length &&
    visibleMonths.every((month: Month, index: number) => {
      const original = a.monthlyTrend[a.monthlyTrend.length - visibleMonths.length + index];
      return month.month === original.month && month.requestedAmount === original.requestedAmount && month.spentAmount === original.spentAmount;
    });
  if (!matching) return false;
  const opex = result.opex;
  if (opex?.departments != null) {
    return Array.isArray(opex.departments) && opex.departments.every(isDepartment) &&
      typeof opex.from === "string" && typeof opex.to === "string" &&
      (!opex.from || day.test(opex.from)) && (!opex.to || day.test(opex.to)) &&
      (!opex.from || !opex.to || opex.from <= opex.to);
  }
  return true;
}

/**
 * The signed OPEX projection is the source of truth. Do not infer actual bank
 * disbursement, approved budgets, or cross-company amounts from these figures.
 * Pending liquidation and IC metrics keep their distinct as-of scopes.
 */
export function buildOpexReport(result: any, visibleMonths: Month[], generatedDay = today()): OpexReport {
  if (!canExportOpexReport(result, visibleMonths)) throw Error("Signed OPEX analytics are not available for this view.");
  const a = result.analytics;
  const opex = result.opex;
  const finance = Array.isArray(opex?.departments);
  const totals = (requested: string, spent: string) => ({
    requested: decimal(requested), spent: decimal(spent), difference: difference(requested, spent),
    used: percent(requested, spent),
  });
  const rows: Row[] = [
    headers,
    row("Scope", "Company", { note: result.companyCode }),
    row("Scope", "Generated date", { note: generatedDay }),
    row("Scope", "Financial period", { note: finance
      ? (opex.from || "All earlier dates") + " to " + (opex.to || "All later dates") + " (date filed)"
      : "Signed company aggregate; visible trend period only changes trend rows" }),
    row("Scope", "Currency", { note: "PHP; exact decimal strings (no rounding or currency conversion)" }),
    row("Scope", "Data basis", { note: (opex ? "Archived requests included; deleted requests excluded. " : "Archived requests excluded. ") +
      "Requested total is not an approved budget. Liquidated is the latest submitted liquidation, not proof of bank payment." }),
    row("Summary", "Financial totals", { ...totals(a.requestedTotal, a.spentTotal), count: count(opex?.requestCount),
      note: "Difference = requested minus submitted liquidations; not an outstanding balance." }),
    row("Risk", "Pending liquidation", { count: count(result.summary?.pending_liquidation_count),
      note: "Current signed company summary; not the filed-date-filtered financial total." }),
    row("Trend", "Monthly rows", { count: String(visibleMonths.length), note: "Exactly the displayed trend period." }),
    ...visibleMonths.map(month => row("Trend", month.month, totals(month.requestedAmount, month.spentAmount))),
    row("Category", "Displayed categories", { count: String(a.topCategories.length), note: "Top categories by requested amount; not all categories." }),
    ...a.topCategories.map((item: Category) => row("Category", item.category, { requested: decimal(item.requestedAmount) })),
    row("Department", "Displayed departments", { count: finance ? String(opex.departments.length) : "Unavailable",
      note: finance ? "Signed department totals for the filed-date period." : "Department totals not provided to this view." }),
    ...(finance ? opex.departments.map((item: Department) => row("Department", item.department, { ...totals(item.requestedAmount, item.spentAmount), count: String(item.count) })) : []),
  ];
  if (result.agingStatus === "PASS" && result.aging) {
    rows.push(row("Aging", "Current signed liquidation aging", { note: "Current company deadlines, not date-filtered financial totals." }));
    for (const [key, name] of [
      ["awaiting_bank_execution", "Awaiting bank execution"], ["on_track", "On track"],
      ["due_soon", "Due soon"], ["overdue", "Overdue"],
      ["completed", "Completed"], ["pending_total", "Pending total"],
    ]) rows.push(row("Aging", name, { count: count(result.aging[key]) }));
  } else {
    rows.push(row("Aging", "Liquidation aging", { note: "Unavailable in this signed view." }));
  }
  // Keep the detailed ledger in the existing IC Register export: its amount
  // columns have a different meaning from OPEX requested/liquidated figures.
  const ic = result.icStatus === "PASS" ? result.icSnapshot : null;
  rows.push(row("IC ledger", "Scope", { note: ic ? "Separate signed ledger as of " + label(ic.asOfDate) + "; not OPEX period-filtered. Detailed records: IC Register." : "Unavailable in this signed view." }));
  if (ic) {
    const summary = ic.summary || {};
    for (const [key, name] of [
      ["totalReceivables", "Total receivables"], ["totalPayables", "Total payables"],
      ["netIntercompanyPosition", "Net intercompany position"], ["activeLoanBalance", "Active loan balance"],
      ["exposureThreshold", "Exposure threshold"],
    ]) rows.push(row("IC ledger", name, { note: "PHP " + decimal(summary[key]) }));
    for (const [key, name] of [
      ["activeLoanCount", "Active loans"], ["overdueCount", "Overdue items"],
      ["highExposurePairCount", "High exposure pairs"],
    ]) rows.push(row("IC ledger", name, { count: count(summary[key]) }));
  }
  return { fileStem: "opex-report-" + result.companyCode + "-" + generatedDay, rows };
}

const csvCell = (value: string) => {
  // Numeric columns remain exact even when negative; labels cannot become formulas.
  const safe = /^(?:[\t\r\n]|[\s\uFEFF]*[=+\-@])/.test(value) && !signedMoney.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
};
export const opexReportCsv = (report: OpexReport) =>
  "\uFEFF" + report.rows.map(cells => cells.map(csvCell).join(",")).join("\r\n");

const xml = (value: string) => value
  .replace(/_x[0-9a-f]{4}_/gi, match => "_x005F_" + match.slice(1))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, match =>
    "_x" + match.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase() + "_")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
export const opexXlsxMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** A genuine OOXML workbook. Inline strings preserve exact decimals and prevent formulas. */
export function opexReportXlsx(report: OpexReport): Uint8Array {
  if (report.rows.length > 1048576 || report.rows.some(cells => cells.length !== headers.length || cells.some(value => value.length > 32767))) {
    throw Error("The report exceeds the Excel worksheet limits.");
  }
  const sheetRows = report.rows.map((cells, index) => {
    const n = index + 1;
    return '<row r="' + n + '">' + cells.map((value, c) =>
      '<c r="' + String.fromCharCode(65 + c) + n + '" t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>'
    ).join("") + "</row>";
  }).join("");
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const sheet = head + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<cols><col min="1" max="2" width="29" customWidth="1"/><col min="3" max="7" width="24" customWidth="1"/><col min="8" max="8" width="80" customWidth="1"/></cols>' +
    '<sheetData>' + sheetRows + '</sheetData><autoFilter ref="A1:H' + report.rows.length + '"/></worksheet>';
  return zipSync({
    "[Content_Types].xml": strToU8(head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    "_rels/.rels": strToU8(head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    "xl/workbook.xml": strToU8(head + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="OPEX Analytics" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8(head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": strToU8(sheet),
  }, { level: 6, mtime: new Date("2000-01-01T00:00:00Z") });
}

/** Use the same report rows and existing vetted PDF engine as the spreadsheet. */
export function opexReportPdfDefinition(report: OpexReport) {
  return {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [30, 30, 30, 34],
    defaultStyle: { font: "Roboto", fontSize: 8 },
    content: [
      { text: "OPEX Analytics Report", fontSize: 17, bold: true, margin: [0, 0, 0, 12] },
      { table: { headerRows: 1, widths: [58, 95, 38, 82, 82, 82, 55, "*"],
        body: report.rows.map((cells, index) => cells.map(value => index === 0
          ? { text: value, bold: true, fillColor: "#eef2f6" } : { text: value })) }, layout: "lightHorizontalLines" },
    ],
    footer: (page: number, total: number) => ({ text: "Page " + page + " of " + total, alignment: "right", margin: [0, 8, 30, 0], fontSize: 8 }),
  };
}
export async function downloadOpexReport(
  result: any, visibleMonths: Month[], format: OpexReportFormat, isCurrent = () => true,
): Promise<boolean> {
  if (!isCurrent()) return false;
  const report = buildOpexReport(result, visibleMonths);
  let blob: Blob;
  if (format === "csv") blob = new Blob([opexReportCsv(report)], { type: "text/csv;charset=utf-8" });
  else if (format === "xlsx") {
    const bytes = opexReportXlsx(report);
    blob = new Blob([new Uint8Array(bytes)], { type: opexXlsxMime });
  } else if (format === "pdf") {
    // Both existing generated React and Solid hosts are four levels below frontend.
    // Do not inline the large PDF engine into either dashboard startup bundle.
    const engineUrl = new URL("../../../../vendor/" + "frt-pdf-engine.js", import.meta.url).href;
    const { default: pdfMake } = await import(/* @vite-ignore */ engineUrl);
    if (!isCurrent()) return false;
    blob = await pdfMake.createPdf(opexReportPdfDefinition(report)).getBlob();
  } else throw Error("Unsupported OPEX export format.");
  if (!isCurrent()) return false;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = report.fileStem + "." + format;
  document.body.append(anchor);
  try { anchor.click(); }
  finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return true;
}
