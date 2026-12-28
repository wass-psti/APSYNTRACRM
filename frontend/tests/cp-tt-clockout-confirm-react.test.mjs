// CP-TT-CLOCKOUT-CONFIRM-01: React Clock and Log. Needs installed packages, so it is
// kept out of the time-tracker-*.test.mjs files, which CI runs without them.
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TimeTrackerClockScreen } from "../apps/TimeTracker/ui/components/TimeTrackerClockScreen.js";
import { LogRecordDetails } from "../apps/TimeTracker/ui/components/TimeTrackerLogDetails.js";

const user = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0",
  id = "00000000-0000-4000-8000-000000000099";
const at = (t) => new Date("2026-12-17T" + t + ":00+08:00").toISOString();
const row = {
  id,
  ownerId: "cloud:" + user,
  name: "Ana Cruz",
  clockIn: at("08:00"),
  clockOut: at("18:00"),
  department: "Engineering",
  location: "Office-Base Duty",
  status: "Completed",
  classification: "On time",
  clockOutMethod: "automatic",
  creditedMs: 32400000,
  workDurationMs: 32400000,
  overtimeMinutes: 0,
};
const render = ({
  confirm = {
    enabled: true,
    pending: { recordId: id, clockInAt: row.clockIn, clockOutAt: row.clockOut },
  },
  active = null,
  department = "Engineering",
  email = "employee@example.com",
  autoClockout = null,
  ...extra
} = {}) =>
  renderToStaticMarkup(
    createElement(TimeTrackerClockScreen, {
      snapshot: {
        status: "VERIFIED_READ",
        clockOnly: true,
        revision: 5,
        records: [active || row],
        otRequests: [],
        active,
        autoClockout,
        clockOutConfirm: confirm,
        access: {
          userId: user,
          email,
          moduleRole: "Employee",
          attendanceWritesAccepted: true,
          employeeDepartment: department,
          shiftChanges: new Map(),
        },
      },
      now: new Date(at("19:00")),
      clockStage: "idle",
      navigation: {},
      ...extra,
    }),
  );
const button = (html) => html.match(/<button[^>]*tt-clockout-confirm[^>]*>/)[0];

test("React Clock: the only action is Clock out until it is done", () => {
  const due = render();
  assert.match(due, /You still need to clock out/);
  assert.match(due, /data-action="tt-clockout-confirm"[^>]*>Clock out</);
  assert.doesNotMatch(due, /Start session|id="tt-location"|value="clock-in"/);
  assert.doesNotMatch(button(due), /disabled/);
  assert.doesNotMatch(button(render({ department: null })), /disabled/);
  assert.match(
    button(render({ busy: true, clockStage: "location" })),
    /disabled/,
  );
  for (const confirm of [{ enabled: true, pending: null }, null]) {
    const clear = render({ confirm });
    assert.match(clear, /Start session/);
    assert.doesNotMatch(clear, /tt-clockout-confirm/);
  }
  const active = { ...row, clockOut: null, status: "Active", creditedMs: null };
  assert.match(
    render({ confirm: { enabled: true, pending: null }, active }),
    /Clock out yourself when you finish/,
  );
  assert.match(
    render({ confirm: { enabled: false, pending: null }, active }),
    /End the current signed attendance session/,
  );
});
test("React Clock: designated accounts automatically complete legacy GPS confirmation without a manual action", () => {
  const html = render({ email: "asenagan@watchdogautomation.com.ph" });
  assert.match(html, /Automatic clock-out pending/);
  assert.match(html, /obtaining a fresh GPS location/);
  assert.doesNotMatch(html, /data-action="tt-clockout-confirm"/);
  assert.doesNotMatch(html, /Start session|id="tt-location"|value="clock-in"/);
});
test("React Clock: active PENDING_GPS sessions suppress manual End session", () => {
  const active = { ...row, clockOut: null, status: "Active", creditedMs: null };
  const html = render({
    email: "lmsenagan@watchdogautomation.com.ph",
    active,
    confirm: { enabled: true, pending: null },
    autoClockout: {
      recordId: id,
      status: "PENDING_GPS",
      scheduledClockOutAt: row.clockOut,
    },
  });
  assert.match(html, /Automatic clock-out pending/);
  assert.match(html, /fresh GPS fix will complete it without a manual action/);
  assert.doesNotMatch(html, /End session|value="clock-out"/);
});
test("React Log details show the actual clock-out only when there is one", () => {
  const details = (r) =>
    renderToStaticMarkup(
      createElement(LogRecordDetails, {
        row: r,
        screen: { now: new Date(at("20:00")) },
        modal: true,
      }),
    );
  assert.match(
    details({
      ...row,
      clockOutConfirm: { confirmedAt: at("19:42"), required: false },
    }),
    /data-tt-clockout-confirm[\s\S]*Dec 17, 07:42 PM/,
  );
  assert.doesNotMatch(details(row), /data-tt-clockout-confirm/);
});

test("React Clock: automatic clock-out success uses an accurate confirmation heading", () => {
  const legacy = render({
    success:
      "Automatic clock-out confirmed. Scheduled: 06:00 PM. GPS captured: 10:08 AM.",
  });
  assert.match(legacy, /<strong>Automatic clock-out confirmed<\/strong>/);
  assert.doesNotMatch(legacy, /Successfully clocked in/);

  const scheduled = render({
    success:
      "Automatic Clock Out completed. Scheduled: 06:00 PM. GPS captured: 06:01 PM.",
  });
  assert.match(scheduled, /<strong>Automatic clock-out confirmed<\/strong>/);
  assert.doesNotMatch(scheduled, /Successfully clocked in/);
});
