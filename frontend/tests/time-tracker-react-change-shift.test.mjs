import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TimeTrackerClockScreen } from "../apps/TimeTracker/ui/components/TimeTrackerClockScreen.js";
import { LogSessionRow } from "../apps/TimeTracker/ui/components/TimeTrackerLogRegister.js";
import { LogDetailDialog } from "../apps/TimeTracker/ui/components/TimeTrackerLogDetails.js";
import { logShift } from "../apps/TimeTracker/ui/components/TimeTrackerLogShift.js";
import { projectShiftChanges } from "../apps/TimeTracker/time-tracker-late-policy.js";

const userId = "12345678-1234-4234-8234-123456789abc";
const at = time => "2026-12-20T" + time + ":00+08:00";
const change = { userId, expectedAt: at("14:00"), setAt: at("09:12") };

function clock(access = {}, props = {}, records = []) {
  return renderToStaticMarkup(createElement(TimeTrackerClockScreen, {
    now: new Date(at("12:00")), referenceShell: true, displayName: "Test Employee",
    snapshot: { records, active: null, access: { userId, moduleRole: "Employee",
      attendanceWritesAccepted: true, employeeDepartment: "Sales and Marketing", ...access } },
    ...props,
  }));
}

test("React Clock offers Change Shift only before a verified first clock-in", () => {
  const action = /data-action="tt-change-shift"/;
  assert.match(clock(), action);
  assert.match(clock({ moduleRole: "System Admin" }), action);
  assert.doesNotMatch(clock({ moduleRole: "OJT" }), action);
  assert.doesNotMatch(clock({}, { ojtMode: true }), action);
  assert.doesNotMatch(clock({}, { clockPending: true }), action);
  assert.doesNotMatch(clock({ attendanceWritesAccepted: false }), action);
  assert.doesNotMatch(clock({}, {}, [{ clockIn: at("08:00"), clockOut: at("09:00"), creditedMs: 3600000 }]), action);
});

test("React Clock submits the existing changed/regular choices with the signed cutoff", () => {
  const access = { shiftChanges: projectShiftChanges([change]),
    latePolicy: { byUser: new Map([[userId, { rule: "extended" }]]) } };
  const html = clock(access);
  assert.match(html, /data-tt-shift="changed"/);
  assert.match(html, /Start my .*2:00.*shift/);
  assert.match(html, /data-tt-shift="regular"/);
  assert.match(html, /Start regular shift/);
  assert.match(html, /Late after 10:00 AM/);
  assert.doesNotMatch(clock(access, { clockPending: true }), /data-tt-shift=/);
});

test("React Log uses the employee and Manila day of the signed snapshot", () => {
  const row = { ownerId: "cloud:" + userId, clockIn: at("14:05") };
  const screen = { snapshot: { access: { shiftChanges: projectShiftChanges([change]) } } };
  const other = { snapshot: { access: { shiftChanges: projectShiftChanges([{ ...change, setAt: at("10:20") }]) } } };
  assert.match(logShift(row, screen).label, /Shift change: .*2:00/);
  assert.match(logShift(row, screen).detail, /set at .*9:12/);
  assert.match(logShift(row, other).detail, /set at .*10:20/);
  assert.equal(logShift({ ...row, isOjt: true }, screen), null);
  assert.equal(logShift({ ...row, clockIn: "2026-12-21T00:05:00+08:00" }, screen), null);
  assert.equal(logShift({ ...row, ownerId: "cloud:other" }, screen), null);
});

test("React Log shows the shift change under Arrival and in record details", () => {
  const row = { id: "row", ownerId: "cloud:" + userId, clockIn: at("14:05"),
    clockOut: at("17:00"), creditedMs: 10500000, status: "Completed" };
  const screen = { snapshot: { access: { shiftChanges: projectShiftChanges([change]) } } };
  const model = { approvedOtRecords: new Set(), otDays: new Map() };
  const register = renderToStaticMarkup(createElement(LogSessionRow, { row, screen, model, visible: true }));
  // Under Arrival (not above the clock-in), with when it was set in the tooltip.
  assert.match(register, /class="tt-log-row-arrival[^"]*has-shift"[^>]*title="[^"]*set at .*9:12[^"]*"><strong>[^<]*<\/strong><small class="tt-log-shift-note">Shift change: 0?2:00 PM<\/small>/);
  assert.doesNotMatch(register, /tt-log-row-clock[^>]*>(?:(?!<\/span>).)*Shift change/);
  const dialog = renderToStaticMarkup(createElement(LogDetailDialog, { row, screen }));
  assert.match(dialog, /Shift change · starts .*2:00/);
});
