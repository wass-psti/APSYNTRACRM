import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderTimeTrackerLog, timeTrackerLogHours, timeTrackerLogOtDays, timeTrackerLogActivity,
  timeTrackerLogCsv, TT_LOG_COLUMNS, timeTrackerLogShiftStartNote
} from "../time-tracker-log.js";
import { projectTimeTrackerLog } from "../time-tracker-history.js";
import { timeTrackerOtStartAt, timeTrackerShiftCreditStart, timeTrackerArrival, projectTimeTrackerLatePolicy } from "../apps/TimeTracker/time-tracker-late-policy.js";
import { buildTimeTrackerAdminPatch } from "../time-tracker-record-management.js";
import { dale, pht, H, withOt, late, legacy, active, earlyBird, otRequests, otDays, base, cells } from "./fixtures/time-tracker-log-hours.mjs";

// CP-TT-LOG-03: Regular / OT / Total, Arrival, OT Starts, OT row colours, Activity.
// The React Log is checked with the same fixtures in cp-crm-fe-mod-01e2-log-react.test.mjs.
test("hours split: OT is what was granted, regular is the rest of the day", () => {
  const hours = timeTrackerLogHours(withOt, otDays);
  assert.equal(hours.totalMs, 12.5 * H);
  assert.equal(hours.overtimeMs, 3.5 * H);
  assert.equal(hours.regularMs, 9 * H);
  assert.equal(new Date(hours.shiftStartAt).toISOString(), pht("2026-12-02T07:00:00"));
  assert.equal(new Date(hours.otStartAt).toISOString(), pht("2026-12-02T17:00:00"));
  // No OT: no OT start, and a late arrival is paid from the clock-in itself.
  const lateHours = timeTrackerLogHours(late, otDays);
  assert.deepEqual([lateHours.regularMs, lateHours.overtimeMs, lateHours.totalMs], [8.6 * H, 0, 8.6 * H]);
  assert.equal(lateHours.otStartAt, null);
  assert.equal(new Date(lateHours.shiftStartAt).toISOString(), pht("2026-12-03T08:24:00"));
  // No ledger in the snapshot: the approved request supplies the OT hours.
  const legacyHours = timeTrackerLogHours(legacy, otDays);
  assert.deepEqual([legacyHours.regularMs, legacyHours.overtimeMs], [9 * H, 2 * H]);
  assert.deepEqual([timeTrackerLogHours(legacy).regularMs, timeTrackerLogHours(legacy).overtimeMs], [11 * H, 0]);
  // Active: the shift start always, the OT start only once OT is approved.
  const activeHours = timeTrackerLogHours(active, otDays);
  assert.equal(activeHours.totalMs, null);
  assert.equal(new Date(activeHours.shiftStartAt).toISOString(), pht("2026-12-10T08:00:00"));
  assert.equal(activeHours.otStartAt, null);
  // OJT rows without a frozen policy are credited from clock-in, so the shift starts at clock-in.
  assert.deepEqual(timeTrackerLogHours({ ...active, isOjt: true }), { regularMs: null, overtimeMs: null, totalMs: null, otStartAt: null, shiftStartAt: Date.parse(active.clockIn) });
});

test("reported 2026-12-10: 3 hours filed stay 3 hours, and the 9-hour shift stays 9 hours", () => {
  // 5:51:55 AM arrival paid from 6:00 AM, 3h approved, no OT ledger in the snapshot.
  // Wall-clock time after the 4 PM shift end is only 2:51:55; the granted 3h must win.
  const hours = timeTrackerLogHours(earlyBird, otDays);
  assert.equal(hours.overtimeMs, 3 * H);
  assert.equal(hours.regularMs, 9 * H);
  assert.equal(hours.totalMs, 12 * H);
  assert.equal(new Date(hours.shiftStartAt).toISOString(), pht("2026-12-09T06:00:00"));
  assert.equal(new Date(hours.otStartAt).toISOString(), pht("2026-12-09T16:00:00"));
  // The OT column is the paid overtime, never the raw requested hours: 30 minutes come off
  // at 4 hours or more, matching private.tt_ot_paid_minutes.
  const requested = minutes => timeTrackerLogHours(earlyBird,
    timeTrackerLogOtDays([{ ...otRequests[3], durationMinutes: minutes }])).overtimeMs / 60000;
  assert.deepEqual([60, 180, 239, 240, 241, 300, 600].map(requested), [60, 180, 239, 210, 211, 270, 570]);
  // A ledger already holds paid minutes, so it is used as it stands.
  assert.equal(timeTrackerLogHours({ ...earlyBird, overtimeMinutes: 210 }, otDays).overtimeMs, 3.5 * H);
  // OT can never exceed the day itself.
  const short = timeTrackerLogHours({ ...earlyBird, workDurationMs: 2 * H }, otDays);
  assert.deepEqual([short.regularMs, short.overtimeMs], [0, 2 * H]);
});

test("the paid 9-hour shift starts at 6, 7 or 8 AM for early arrivals", () => {
  const at = t => new Date(timeTrackerShiftCreditStart(dale, pht("2026-12-02T" + t))).toISOString();
  assert.equal(at("05:42:15"), pht("2026-12-02T06:00:00"));
  assert.equal(at("06:00:00"), pht("2026-12-02T06:00:00"));
  assert.equal(at("06:47:18"), pht("2026-12-02T07:00:00"));
  assert.equal(at("07:51:48"), pht("2026-12-02T08:00:00"));
  assert.equal(at("08:00:59"), pht("2026-12-02T08:00:00"));
  // After 8:00 AM the employee is paid from the clock-in itself.
  assert.equal(at("08:24:00"), pht("2026-12-02T08:24:00"));
});

test("OT start mirrors the shift policy for every arrival band", () => {
  const at = t => new Date(timeTrackerOtStartAt(dale, pht("2026-12-02T" + t))).toISOString();
  assert.equal(at("05:10:00"), pht("2026-12-02T16:00:00"));
  assert.equal(at("06:30:00"), pht("2026-12-02T17:00:00"));
  assert.equal(at("08:00:59"), pht("2026-12-02T18:00:00"));
  assert.equal(at("11:00:00"), pht("2026-12-02T18:00:00"));
  assert.equal(at("19:00:00"), pht("2026-12-03T04:00:00"));
});

test("Log table: eleven columns, hour values and the shift and OT start notes", () => {
  const markup = renderTimeTrackerLog(base);
  assert.deepEqual([...markup.matchAll(/<th>([^<]+)<span class="tt-log-resize"/g)].map(m => m[1]), TT_LOG_COLUMNS.map(([, l]) => l));
  assert.deepEqual(TT_LOG_COLUMNS.map(([, l]) => l),
    ["Clock In", "Employee", "Working Location", "Department", "Arrival", "Clock Out", "Regular", "OT", "Total", "Status", "Holiday"]);
  assert.doesNotMatch(markup, /OT Starts<span class="tt-log-resize"/);
  const a = cells(markup, "a");
  assert.deepEqual([a.arrival, a.regular, a.shiftNote, a.overtime, a.otNote, a.total],
    ["On-Time", "09:00:00", "9 Hour Shift Starts at 07:00 AM", "03:30:00", "OT Starts at 05:00 PM", "12:30:00"]);
  assert.match(a.row, /class="tt-log-row-arrival is-ontime"/);
  assert.match(a.row, /class="tt-log-row-overtime has-ot"/);
  assert.match(a.row, /Manual · Lucky Ampalayohan/);
  const b = cells(markup, "b");
  assert.deepEqual([b.arrival, b.regular, b.shiftNote, b.overtime, b.otNote, b.total],
    ["Late", "08:36:00", "9 Hour Shift Starts at 08:24 AM", "00:00:00", "", "08:36:00"]);
  assert.match(b.row, /class="tt-log-row-arrival is-late"/);
  const d = cells(markup, "d");
  assert.deepEqual([d.regular, d.overtime, d.otNote, d.total], ["—", "Pending", "", ""]);
  const e = cells(markup, "e");
  assert.deepEqual([e.regular, e.shiftNote, e.overtime, e.otNote],
    ["09:00:00", "9 Hour Shift Starts at 06:00 AM", "03:00:00", "OT Starts at 04:00 PM"]);
  assert.match(markup, /colspan="11"/);
  // No row tinting: OT is read from its own column.
  assert.doesNotMatch(markup, /tt-log-ot-(approved|pending)/);
});

test("Log details: hours, OT for the date, manual entry and activity", () => {
  const markup = renderTimeTrackerLog({ ...base, expandedRecordIds: ["a"] });
  const hoursCard = markup.match(/data-tt-log-hours[\s\S]*?<\/section>/)?.[0] || "";
  assert.match(hoursCard, /OT Starts at 05:00 PM/);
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
  const regularCard = renderTimeTrackerLog({ ...base, expandedRecordIds: ["b"] });
  assert.doesNotMatch(regularCard.match(/data-tt-log-hours[\s\S]*?<\/section>/)?.[0] || "", /OT Starts at/);
  const pending = renderTimeTrackerLog({ ...base, expandedRecordIds: ["d"] });
  assert.match(pending, /OT pending approval/);
  assert.match(pending, /04:30:00 final/);
  assert.match(pending, /Clocked in by Dale Rusiana/);
});

test("OT days: approved and pending per employee and date; paid uses the 30-minute rule", () => {
  const days = timeTrackerLogOtDays(otRequests);
  assert.deepEqual(days.get(dale + "|2026-12-02").approved.map(i => [i.requestedMinutes, i.paidMinutes]), [[240, 210]]);
  assert.deepEqual(days.get(dale + "|2026-12-10").pending.map(i => i.paidMinutes), [270]);
  assert.equal(timeTrackerLogOtDays([{ ...otRequests[0], status: "Rejected" }]).size, 0);
  assert.deepEqual(timeTrackerLogActivity(null), []);
});

test("CSV adds Shift Starts, Regular, OT (final), OT Starts and Total columns", () => {
  const csv = timeTrackerLogCsv([withOt, earlyBird], otDays);
  assert.match(csv.split("\r\n")[0], /"Shift Starts","Regular Hours","OT Hours \(final\)","OT Starts","Total Hours","Actual Clock Out","Holiday"$/);
  assert.match(csv, /"09:00:00","03:30:00"/);
  // The same granted hours as the screen, for a log with no OT ledger.
  assert.match(csv, /"09:00:00","03:00:00"/);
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

test("reported 2026-12-10: overtime never turns a late arrival into an on-time one", () => {
  // Standard employees who filed overtime the day before showed "On-Time" at 08:04 and 08:09
  // while colleagues who clocked in earlier, at 08:01 and 08:06, showed "Late".
  const ws = "10000000-0000-4000-8000-000000000001", board = "30000000-0000-4000-8000-000000000001";
  const admin = "20000000-0000-4000-8000-000000000001", worker = "20000000-0000-4000-8000-000000000006";
  const policy = projectTimeTrackerLatePolicy({
    contract: "tt-late-policy-1", workspaceId: ws, boardId: board, actorId: admin, canManage: true,
    employees: [{ userId: admin, rule: "standard", override: null, department: "Information Technology" },
      { userId: worker, rule: "standard", override: null, department: "Engineering" }],
    otDays: [{ userId: worker, date: "2026-12-09" }]
  }, { userId: admin, workspaceId: ws, boardId: board });
  for (const time of ["08:01:07", "08:04:00", "08:09:52", "08:24:33"]) {
    assert.equal(timeTrackerArrival("cloud:" + worker, pht("2026-12-10T" + time), policy), "Late", time);
    assert.equal(timeTrackerArrival("cloud:" + admin, pht("2026-12-10T" + time), policy), "Late", time);
  }
  assert.equal(timeTrackerArrival("cloud:" + worker, pht("2026-12-10T07:52:52"), policy), "On time");
  // The grace still protects the pay: nine credited hours from the clock-in, nothing deducted.
  assert.equal(new Date(timeTrackerOtStartAt("cloud:" + worker, pht("2026-12-10T08:04:00"), policy)).toISOString(), pht("2026-12-10T18:04:00"));
  assert.equal(new Date(timeTrackerOtStartAt("cloud:" + admin, pht("2026-12-10T08:04:00"), policy)).toISOString(), pht("2026-12-10T18:00:00"));
});

test("OJT rows without a frozen policy show the 9-hour shift starting at clock-in", () => {
  const ojt = { ownerId: "cloud:ojt-shared", isOjt: true, status: "Completed", classification: "Late",
    clockIn: "2026-12-16T08:04:44+08:00", clockOut: "2026-12-16T17:27:37+08:00" };
  const hours = timeTrackerLogHours(ojt);
  assert.equal(hours.shiftStartAt, Date.parse(ojt.clockIn));
  assert.equal(hours.regularMs, ((8 * 60 + 22) * 60 + 53) * 1000, "hours are unchanged: clock-in to clock-out minus lunch");
  assert.equal(hours.overtimeMs, 0);
  assert.equal(timeTrackerLogShiftStartNote(hours.shiftStartAt), "9 Hour Shift Starts at 08:04 AM");
  assert.equal(timeTrackerLogHours({ ...ojt, classification: "Administrative closure" }).shiftStartAt, null);
});
