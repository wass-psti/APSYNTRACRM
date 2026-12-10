import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TimeTrackerLogScreen } from "../apps/TimeTracker/ui/components/TimeTrackerLogScreen.js";
import { LogRecordDetails } from "../apps/TimeTracker/ui/components/TimeTrackerLogDetails.js";
import {
  renderTimeTrackerLog, timeTrackerLogHours, timeTrackerLogOtDays, timeTrackerLogActivity,
  timeTrackerLogApprovedOtRecords, timeTrackerLogCsv, TT_LOG_COLUMNS
} from "../time-tracker-log.js";
import { projectTimeTrackerLog } from "../time-tracker-history.js";
import { timeTrackerOtStartAt } from "../apps/TimeTracker/time-tracker-late-policy.js";
import { buildTimeTrackerAdminPatch } from "../time-tracker-record-management.js";

// CP-TT-LOG-03: Regular / OT / Total, Arrival, OT Starts, OT row colours, Activity.
const now = new Date("2026-12-10T06:00:00Z");
const dale = "cloud:21000000-0000-4000-8000-000000000001";
const ana = "cloud:21000000-0000-4000-8000-000000000002";
const pht = t => new Date(t + "+08:00").toISOString();
const H = 3600000;
// 6:30 AM arrival, paid from 7:00; 4h requested -> 3h 30m final; clock-out 5 PM + 3h 30m.
const withOt = { id: "a", ownerId: dale, name: "Dale Rusiana", department: "IT", location: "Office-Base Duty",
  clockIn: pht("2026-12-02T06:30:00"), clockOut: pht("2026-12-02T20:30:00"), status: "Completed", classification: "On time",
  workDurationMs: 12.5 * H, creditedMs: 12.5 * H, overtimeMinutes: 210, clockOutMethod: "automatic",
  manualEntry: { addedByName: "Lucky Ampalayohan", addedByRole: "System Admin", reason: "Biometric was down", addedAt: pht("2026-12-03T09:00:00") },
  noteHistory: [{ previous: "", note: "Server room", changedByName: "Hana HR", changedByRole: "HR", changedAt: pht("2026-12-03T10:00:00") }] };
// 8:24 AM late arrival, no OT: shift still ends at 6 PM.
const late = { id: "b", ownerId: ana, name: "Ana Cruz", department: "HR", location: "Offsite (Home)", workNote: "Payroll",
  clockIn: pht("2026-12-03T08:24:00"), clockOut: pht("2026-12-03T18:00:00"), status: "Completed", classification: "Late",
  workDurationMs: 8.6 * H, creditedMs: 8.6 * H, overtimeMinutes: 0, clockOutMethod: "automatic", noteHistory: [] };
// Older log extended by approved OT before the OT ledger existed (no overtimeMinutes).
const legacy = { id: "c", ownerId: ana, name: "Ana Cruz", department: "HR", location: "Office-Base Duty",
  clockIn: pht("2026-12-01T08:00:00"), clockOut: pht("2026-12-01T20:00:00"), status: "Completed", classification: "On time",
  workDurationMs: 11 * H, creditedMs: 11 * H, overtimeMinutes: 0, clockOutMethod: "automatic", noteHistory: [] };
const active = { id: "d", ownerId: dale, name: "Dale Rusiana", department: "IT", location: "Office-Base Duty",
  clockIn: pht("2026-12-10T07:10:00"), clockOut: null, status: "Active", classification: "On time", noteHistory: [] };
const records = [withOt, late, legacy, active];
const otRequests = [
  { id: "r1", ownerId: dale, date: "2026-12-02", status: "Approved", durationMinutes: 240, reviewerName: "Lucky Ampalayohan", decidedAt: pht("2026-12-02T15:00:00"), attendanceRecordId: "a" },
  { id: "r2", ownerId: ana, date: "2026-12-01", status: "Approved", durationMinutes: 120, attendanceRecordId: "c" },
  { id: "r3", ownerId: dale, date: "2026-12-10", status: "Submitted", durationMinutes: 300 }
];
const base = { records, otRequests, otContractActive: true, now, filters: {}, scope: "AUTHORIZED_WORKSPACE_TEAM" };
const approved = timeTrackerLogApprovedOtRecords(records, otRequests, true);
const cells = (markup, id) => {
  const row = markup.match(new RegExp('<tr[^>]*data-record-id="' + id + '"[\\s\\S]*?</summary>'))?.[0] || "";
  const text = cls => row.match(new RegExp('class="tt-log-row-' + cls + '[^"]*"[^>]*>([^<]*)<'))?.[1];
  return { row, arrival: text("arrival"), otstart: text("otstart"), regular: text("regular"), overtime: text("overtime"), total: text("duration") };
};

test("hours split: final OT from the log's ledger, regular is the rest, OT starts at shift end", () => {
  const hours = timeTrackerLogHours(withOt, approved);
  assert.equal(hours.totalMs, 12.5 * H);
  assert.equal(hours.overtimeMs, 3.5 * H);
  assert.equal(hours.regularMs, 9 * H);
  assert.equal(new Date(hours.otStartAt).toISOString(), pht("2026-12-02T17:00:00"));
  const lateHours = timeTrackerLogHours(late, approved);
  assert.deepEqual([lateHours.regularMs, lateHours.overtimeMs, lateHours.totalMs], [8.6 * H, 0, 8.6 * H]);
  assert.equal(new Date(lateHours.otStartAt).toISOString(), pht("2026-12-03T18:00:00"));
  // Legacy: approved OT without a ledger -> time after the 6 PM shift end.
  const legacyHours = timeTrackerLogHours(legacy, approved);
  assert.equal(approved.has(legacy), true);
  assert.deepEqual([legacyHours.regularMs, legacyHours.overtimeMs], [9 * H, 2 * H]);
  // Active: only when OT starts (7:10 AM arrival -> paid from 8:00, shift ends 6 PM).
  const activeHours = timeTrackerLogHours(active, approved);
  assert.equal(activeHours.totalMs, null);
  assert.equal(new Date(activeHours.otStartAt).toISOString(), pht("2026-12-10T18:00:00"));
  assert.equal(timeTrackerLogHours({ ...active, isOjt: true }).otStartAt, null);
});

test("OT start mirrors the shift policy for every arrival band", () => {
  const at = t => new Date(timeTrackerOtStartAt(dale, pht("2026-12-02T" + t))).toISOString();
  assert.equal(at("05:10:00"), pht("2026-12-02T16:00:00"));
  assert.equal(at("06:30:00"), pht("2026-12-02T17:00:00"));
  assert.equal(at("08:00:59"), pht("2026-12-02T18:00:00"));
  assert.equal(at("11:00:00"), pht("2026-12-02T18:00:00"));
  assert.equal(at("19:00:00"), pht("2026-12-03T04:00:00"));
});

for (const [label, render] of [
  ["string renderer", props => renderTimeTrackerLog({ ...base, ...props })],
  ["React renderer", props => renderToStaticMarkup(h(TimeTrackerLogScreen, { ...base, snapshot: { status: "VERIFIED_READ", access: { moduleRole: "Employee" }, records }, ...props }))]
]) {
  test("Log table (" + label + "): new columns, values and OT row colours", () => {
    const markup = render();
    assert.deepEqual([...markup.matchAll(/<th>([^<]+)<span class="tt-log-resize"/g)].map(m => m[1]), TT_LOG_COLUMNS.map(([, l]) => l));
    const a = cells(markup, "a");
    assert.deepEqual([a.arrival, a.otstart, a.regular, a.overtime, a.total], ["On-Time", "05:00 PM", "09:00:00", "03:30:00", "12:30:00"]);
    assert.match(a.row, /tt-log-ot-approved/);
    assert.match(a.row, /class="tt-log-row-overtime has-ot"/);
    const b = cells(markup, "b");
    assert.deepEqual([b.arrival, b.otstart, b.regular, b.overtime, b.total], ["Late", "06:00 PM", "08:36:00", "00:00:00", "08:36:00"]);
    assert.match(b.row, /class="tt-log-row-arrival is-late"/);
    assert.doesNotMatch(b.row, /tt-log-ot-(approved|pending)/);
    const d = cells(markup, "d");
    assert.deepEqual([d.otstart, d.regular, d.overtime, d.total], ["06:00 PM", "—", "Pending", ""]);
    assert.match(d.row, /tt-log-ot-pending/);
    assert.match(markup, /colspan="11"|colSpan="11"/i);
    assert.match(a.row, /Manual · Lucky Ampalayohan/);
  });
}

test("Log details (string and React): hours, OT for the date, manual entry and activity", () => {
  const stringHtml = renderTimeTrackerLog({ ...base, expandedRecordIds: ["a"] });
  const reactHtml = renderToStaticMarkup(h(LogRecordDetails, { row: withOt, modal: true, screen: { ...base, now } }));
  for (const markup of [stringHtml, reactHtml]) {
    const hoursCard = markup.match(/data-tt-log-hours[\s\S]*?<\/section>/)?.[0] || "";
    assert.match(hoursCard, /OT starts 05:00 PM/);
    assert.match(hoursCard, /Regular<\/small><strong>09:00:00/);
    assert.match(hoursCard, /OT<\/small><strong>03:30:00/);
    assert.match(hoursCard, /Total<\/small><strong>12:30:00/);
    const otCard = markup.match(/data-tt-log-ot[\s\S]*?<\/section>/)?.[0] || "";
    assert.match(otCard, /Approved OT/);
    assert.match(otCard, /03:30:00 final/);
    assert.match(otCard, /04:00:00 requested/);
    assert.match(otCard, /approved by Lucky Ampalayohan/);
    assert.match(markup, /data-tt-manual-entry/);
    assert.match(markup, /Biometric was down/);
    const activity = markup.match(/data-tt-log-activity[\s\S]*?<\/section>/)?.[0] || "";
    const titles = [...activity.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1]);
    assert.deepEqual(titles, [
      "Overtime approved by Lucky Ampalayohan",
      "Clocked out automatically after approved overtime",
      "Added manually · Added by Lucky Ampalayohan (System Admin)",
      "Offsite note changed · Hana HR (HR)"
    ]);
    assert.match(activity, /Only HR and System Admin can change the offsite note/);
  }
  const pendingDetails = renderToStaticMarkup(h(LogRecordDetails, { row: active, modal: true, screen: { ...base, now } }));
  assert.match(pendingDetails, /OT pending approval/);
  assert.match(pendingDetails, /04:30:00 final/);
  assert.match(pendingDetails, /Clocked in by Dale Rusiana/);
});

test("OT days: approved and pending per employee and date; paid uses the 30-minute rule", () => {
  const days = timeTrackerLogOtDays(otRequests);
  assert.deepEqual(days.get(dale + "|2026-12-02").approved.map(i => [i.requestedMinutes, i.paidMinutes]), [[240, 210]]);
  assert.deepEqual(days.get(dale + "|2026-12-10").pending.map(i => i.paidMinutes), [270]);
  assert.equal(timeTrackerLogOtDays([{ ...otRequests[0], status: "Rejected" }]).size, 0);
  assert.deepEqual(timeTrackerLogActivity(null), []);
});

test("CSV adds OT Starts, Regular, OT (final) and Total columns", () => {
  const csv = timeTrackerLogCsv([withOt, late]);
  assert.match(csv.split("\r\n")[0], /"OT Starts","Regular Hours","OT Hours \(final\)","Total Hours"$/);
  assert.match(csv, /"09:00:00","03:30:00","12:30:00"/);
});

test("projection reads final OT minutes and the offsite note history", () => {
  const log = projectTimeTrackerLog({ userId: "21000000-0000-4000-8000-000000000001", moduleRole: "Employee", sharedRead: true,
    directory: [{ id: "21000000-0000-4000-8000-000000000001", status: "active", display_name: "Dale Rusiana" }],
    value: { version: 1, records: [{ id: "a", ownerId: dale, clockIn: { timestamp: withOt.clockIn, location: "Offsite (Home)", workNote: "Server room" },
      clockOut: { timestamp: withOt.clockOut, automatic: true }, creditedMsOverride: 12.5 * H,
      overtimeAdjustments: { r1: { minutes: 210 }, bad: { minutes: "x" } },
      noteHistory: [{ previous: null, note: "Server room", changedByName: "Hana HR", changedByRole: "HR", changedAt: pht("2026-12-03T10:00:00") }, "junk"] }] } });
  const row = log.rows[0];
  assert.equal(row.overtimeMinutes, 210);
  assert.equal(row.noteHistory.length, 1);
  assert.deepEqual({ ...row.noteHistory[0] }, { previous: "", note: "Server room", changedByName: "Hana HR", changedByRole: "HR", changedAt: pht("2026-12-03T10:00:00") });
});

test("offsite note correction: patch, HR field list and the signed migration", () => {
  const record = { id: "a", ownerId: dale, clockIn: { timestamp: withOt.clockIn, location: "Offsite (Home)", workNote: "Old" }, clockOut: { timestamp: withOt.clockOut, location: "Offsite (Home)" } };
  const patch = form => buildTimeTrackerAdminPatch(new Map(Object.entries(form)), { mode: "single", record }).patch;
  assert.deepEqual(patch({ workNote: "New note" }), { workNote: "New note" });
  assert.deepEqual(patch({ workNote: "  ", location: "Office-Base Duty" }), { workNote: null, location: "Office-Base Duty" });
  assert.throws(() => patch({ workNote: "x".repeat(501) }), /500 characters/);
  const app = readFileSync("frontend/app.js", "utf8");
  assert.match(app, /correctionFields:role==='HR'\?\['location','workNote','clockInAt','clockOutAt'\]/);
  const native = readFileSync("frontend/time-tracker-native.js", "utf8");
  assert.match(native, /\['location','workNote','clockInAt','clockOutAt'\]/);
  const sql = readFileSync("supabase/migrations/20261210110000_cp_tt_log_offsite_note.sql", "utf8");
  assert.match(sql, /''clockOutAt'',''workNote''/);
  assert.match(sql, /noteHistory/);
  assert.match(sql, /module_role_for\(''time-tracker'',p_actor\)/);
  assert.doesNotMatch(sql, /''changedBy'',p_actor/);
});
