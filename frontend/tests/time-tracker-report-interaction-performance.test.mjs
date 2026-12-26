import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderReferenceReports,
  timeTrackerReferenceReportPage,
  TT_REFERENCE_REPORT_PAGE_SIZE,
} from "../time-tracker-reference-pages.js";
import { filterTimeTrackerReportRows } from "../time-tracker-reports.js";
import {
  timeTrackerLogCsv,
  timeTrackerLogRowsForSnapshot,
  timeTrackerLogOtDays,
} from "../time-tracker-log.js";
import { timeTrackerReportLeaveRows } from "../apps/TimeTracker/time-tracker-report-leave.js";

const now = new Date("2026-12-26T12:00:00Z");
const rows = Array.from({ length: 123 }, (_, index) => ({
  id: "r" + index,
  ownerId: "cloud:p" + index,
  name: "Fixture " + String(index).padStart(3, "0"),
  department: "Operations",
  location: "Office-Base Duty",
  clockIn: "2026-12-22T01:00:00Z",
  clockOut: "2026-12-22T10:00:00Z",
  workDurationMs: 9 * 3600000,
  creditedMs: 9 * 3600000,
  status: "Completed",
  classification: index % 3 ? "On time" : "Late",
}));
const snapshot = {
  status: "VERIFIED_READ",
  access: { moduleRole: "HR" },
  log: { rows },
  otRequests: [],
};
const leave = {
  data: {
    types: [{ id: "vl", name: "Vacation Leave" }],
    employees: [{ id: "p0", name: rows[0].name, department: "Operations" }],
    requests: [
      {
        id: "l1",
        employee_id: "p0",
        employee_name: rows[0].name,
        type_id: "vl",
        status: "Approved",
        start_date: "2026-12-23",
        end_date: "2026-12-23",
      },
    ],
  },
};
const attendance = timeTrackerLogRowsForSnapshot(snapshot);
const all = filterTimeTrackerReportRows(
  [...attendance, ...timeTrackerReportLeaveRows(leave.data, attendance)],
  { period: "all", now },
);
const tbody = (html) =>
  html.match(
    /aria-label="Attendance records">.*?<tbody>(.*?)<\/tbody>/s,
  )?.[1] || "";
const metrics = (html) =>
  html.match(/<div class="ttr-metrics">.*?<\/div>/s)?.[0];
test("all signed rows stay available in bounded report pages and the CSV remains full-scope", () => {
  assert.equal(TT_REFERENCE_REPORT_PAGE_SIZE, 25);
  assert.equal(all.length, 124);
  const pages = Array.from({ length: 5 }, (_, page) =>
    timeTrackerReferenceReportPage(all, page),
  );
  assert.deepEqual(
    pages.flatMap((page) => page.rows.map((row) => row.id)),
    all.map((row) => row.id),
  );
  assert.deepEqual(
    pages.map((page) => page.rows.length),
    [25, 25, 25, 25, 24],
  );
  assert.equal(timeTrackerReferenceReportPage(all, 100).page, 4);
  assert.equal(timeTrackerReferenceReportPage(all, -5).page, 0);
  assert.equal(timeTrackerReferenceReportPage(all, NaN).page, 0);
  assert.deepEqual(timeTrackerReferenceReportPage([], 99), {
    page: 0,
    pages: 1,
    start: 0,
    rows: [],
  });
  const html = pages.map(({ page }) =>
    renderReferenceReports(snapshot, now, "all", { page }, false, leave),
  );
  for (let page = 0; page < html.length; page++) {
    assert.equal(
      (tbody(html[page]).match(/<tr>/g) || []).length,
      pages[page].rows.length,
    );
    assert.equal(metrics(html[page]), metrics(html[0]));
    assert.match(html[page], /123 matching sessions · 1 leave day/);
    assert.match(html[page], /role="status">Showing /);
  }
  assert.match(html[0], /Showing 1–25 of 124 records/);
  assert.match(html[4], /Showing 101–124 of 124 records/);
  const csv = timeTrackerLogCsv(all, timeTrackerLogOtDays(snapshot.otRequests));
  const filtered = filterTimeTrackerReportRows(
    [...attendance, ...timeTrackerReportLeaveRows(leave.data, attendance)],
    { period: "all", filters: { page: 2 }, now },
  );
  assert.equal(
    timeTrackerLogCsv(filtered, timeTrackerLogOtDays(snapshot.otRequests)),
    csv,
  );
  assert.equal(filtered.length, 124);
});
test("search and filters narrow before paging; empty result has no false page controls", () => {
  const html = renderReferenceReports(
    snapshot,
    now,
    "all",
    { search: "Fixture 122", page: 9 },
    false,
    leave,
  );
  assert.match(html, /Fixture 122/);
  assert.doesNotMatch(html, /aria-label="Attendance report pages"/);
  assert.equal((tbody(html).match(/<tr>/g) || []).length, 1);
  const empty = renderReferenceReports(
    snapshot,
    now,
    "all",
    { search: "nonexistent", page: 9 },
    false,
    leave,
  );
  assert.match(empty, /0 matching sessions/);
  assert.doesNotMatch(empty, /aria-label="Attendance report pages"/);
});
test("actual host resets page on filtering and export calls full row projection", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const start = app.indexOf(" case 'tt-export':{"),
    end = app.indexOf(" case 'tt-holiday-manage':", start);
  assert.ok(start >= 0 && end > start);
  const exportCode = app.slice(start, end);
  assert.match(exportCode, /filterTimeTrackerReportRows\(/);
  assert.match(exportCode, /timeTrackerLogCsv\(records,/);
  assert.doesNotMatch(exportCode, /timeTrackerReferenceReportPage|\.slice\(/);
  assert.match(
    app,
    /search:String\(event.target.value\).slice\(0,120\),page:0/,
  );
  assert.match(app, /case 'tt-report-page'/);
});
