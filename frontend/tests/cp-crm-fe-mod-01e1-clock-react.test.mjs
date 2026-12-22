import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TimeTrackerClockScreen } from "../apps/TimeTracker/ui/components/TimeTrackerClockScreen.js";
import { timeTrackerClockModel, renderTimeTrackerNative } from "../time-tracker-ui.js";

const now = new Date("2026-12-07T05:00:00Z");
const access = { userId: "fixture", email: "fixture@example.invalid", moduleRole: "Employee", employeeDepartment: "Engineering", attendanceWritesAccepted: true };
const idle = { status: "VERIFIED_READ", access, active: null, records: [] };
const active = { id: "record-1", clockIn: "2026-12-07T00:00:00Z", clockOut: null, status: "Active", location: "Offsite (Home)", department: "Engineering", creditedMs: null, workNote: "Engineering plan" };
const running = { ...idle, active, records: [active] };
const render = (props = {}) => renderToStaticMarkup(createElement(TimeTrackerClockScreen, {
  snapshot: idle, now, displayName: "Fixture", ...props,
}));

test("Clock renders actual React dashboard, form, accessible navigation and existing action contracts", () => {
  for (const referenceShell of [false, true]) {
    const html = render({ referenceShell });
    for (const feature of ["data-tt-react-clock", "tt-clock-hours", "tt-clock-form", "tt-location", "tt-note", "tt-location-shortcut", "tt-refresh", "tt-session-summary"]) {
      assert.ok(html.includes(feature), feature);
    }
    assert.match(html, /<button\b(?=[^>]*\bname="tt-action")(?=[^>]*\bvalue="clock-in")(?=[^>]*\btype="submit")[^>]*>/);
    assert.match(html, /aria-selected="true" data-action="tt-tab" data-target="clock"/);
    assert.match(html, /aria-label="Current Philippine time"/);
    assert.equal(html.includes("data-tt-reference-shell"), referenceShell);
    assert.doesNotMatch(html, /<script|style=|latitude|longitude/);
  }
});

test("Home Work Plan is required; pending and unavailable writes remain non-submittable", () => {
  const home = render({ locationPreference: "Offsite (Home)", workPlanDraft: "Fixture draft" });
  assert.match(home, /id="tt-note"[^>]*required/);
  assert.match(home, /Fixture draft/);
  const pending = render({ clockPending: true, clockPendingAction: "clock-in" });
  assert.match(pending, /tt-clock-verify/);
  assert.doesNotMatch(pending, /name="tt-action"/);
  const readOnly = render({ snapshot: { ...idle, access: { ...access, attendanceWritesAccepted: false } } });
  assert.match(readOnly, /<button[^>]*disabled=""[^>]*>Start session/);
});

test("Active session, approved OT and pending foreground GPS preserve native presentation policy", () => {
  for (const status of ["MONITORING", "GRACE", "OVERTIME", "PENDING_GPS", "DUE"]) {
    const snapshot = { ...running, autoClockout: { recordId: active.id, status, overtimeCutoffAt: "2026-12-07T11:00:00Z", cutoffAt: "2026-12-07T10:00:00Z" } };
    const model = timeTrackerClockModel(snapshot, false, now);
    const html = render({ snapshot });
    const native = renderTimeTrackerNative({ result: snapshot, view: "clock", now });
    assert.match(html, /<button\b(?=[^>]*\bname="tt-action")(?=[^>]*\bvalue="clock-out")(?=[^>]*\btype="submit")[^>]*>/);
    assert.match(html, /Engineering plan/);
    assert.match(html, /<textarea\b(?=[^>]*\bid="tt-note")(?=[^>]*\breadonly(?:=|\s|>))[^>]*>/i);
    assert.ok(html.includes(model.autoLabel));
    assert.ok(native.includes(model.autoLabel));
    assert.equal(html.includes("data-tt-auto-clockout-countdown"), status !== "PENDING_GPS");
  }
  const gps = render({ snapshot: running, busy: true, geoPromptVisible: true, clockStage: "auto-location" });
  assert.match(gps, /Getting GPS for automatic clock-out/);
  assert.match(render({ geoPromptVisible: true, geoPermission: "denied" }), /Location permission blocked/);
  assert.match(render({ geoPromptVisible: true, geoPermission: "unavailable" }), /GPS unavailable/);
});

test("OJT keeps its own delegated action and refresh-only pending recovery", () => {
  const snapshot = { ...idle, access: { ...access, employeeDepartment: "OJT", attendanceWritesAccepted: false } };
  assert.match(render({ snapshot, ojtMode: true }), /data-action="tt-ojt-clock"/);
  const pending = render({ snapshot, ojtMode: true, clockPending: true });
  assert.doesNotMatch(pending, /tt-clock-verify|tt-ojt-clock/);
  assert.match(pending, /Verify session status/);
});

test("Clock bridge preserves signed controller and single timer without an additional RPC", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const component = readFileSync("frontend/apps/TimeTracker/ui/components/TimeTrackerClockScreen.js", "utf8");
  const start = app.indexOf("if(state.ttView==='clock'){\n  const snapshot=sharedOjtOverview");
  const end = app.indexOf("timeTrackerReactMarkup = renderTimeTrackerNative", start);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(app.slice(start, end), /\.rpc\s*\(|fetch\s*\(/);
  assert.match(app, /else timeTrackerUi\.read\(\)\?\.syncTimeTrackerClock\(root\)/);
  assert.match(app, /if\(root.querySelector\('\[data-tt-react-clock\]'\)\)\{\s*if\(changed\|\|reconciled\)syncMountedTimeTrackerReactClock\(\);\s*return;/);
  const correctionStart = app.indexOf("function syncMountedTimeTrackerReactClock(){");
  const correctionEnd = app.indexOf("function renderFundTrackerApplication(){", correctionStart);
  assert.ok(correctionStart >= 0 && correctionEnd > correctionStart);
  const correction = app.slice(correctionStart, correctionEnd);
  assert.match(correction, /syncTimeTrackerReact\(\{container,auth,api:db,userId,workspaceId,html,screen\}\)/);
  assert.match(correction, /timeTrackerReactScreen!==screen/);
  assert.match(correction, /state\.context\?\.workspace_id!==workspaceId/);
  assert.doesNotMatch(correction, /\brender\s*\(|\.innerHTML\s*=|\.commit\(|\.rpc\s*\(/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML|innerHTML|setInterval\(|\.rpc\s*\(|fetch\s*\(/);
});
