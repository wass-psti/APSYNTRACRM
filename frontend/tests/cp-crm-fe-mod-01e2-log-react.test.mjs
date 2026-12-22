import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TimeTrackerLogScreen } from "../apps/TimeTracker/ui/components/TimeTrackerLogScreen.js";
import { StandardAttendanceEditor } from "../apps/TimeTracker/ui/components/TimeTrackerLogCorrectionEditors.js";
import { LogRecordDetails } from "../apps/TimeTracker/ui/components/TimeTrackerLogDetails.js";
import { timeTrackerLogModel, renderTimeTrackerLog, timeTrackerLogCsv, timeTrackerLogDetailModel } from "../time-tracker-log.js";
import * as hoursFx from "./fixtures/time-tracker-log-hours.mjs";

const now = new Date("2026-12-07T14:00:00Z");
const owner = "00000000-0000-4000-8000-000000000004";
const person = { id: "record-a", ownerId: "cloud:" + owner, name: "Fixture Employee", department: "Engineering", location: "Offsite (Home)", workNote: "Signed <work> plan", clockIn: "2026-12-07T00:00:00Z", clockOut: "2026-12-07T12:00:00Z", status: "Completed", classification: "On time", creditedMs: 39600000 };
const active = { ...person, id: "record-b", ownerId: "cloud:00000000-0000-4000-8000-000000000005", name: "Fixture Active", location: "Office-Base Duty", clockIn: "2026-12-06T01:00:00Z", clockOut: null, status: "Active", classification: "Late", creditedMs: null };
const intern = { ...active, id: "ojt:record-c", ownerId: "ojt:intern-c", name: "Fixture Intern", department: "OJT", isOjt: true };
const rows = [person, active, intern];
const access = { userId: owner, moduleRole: "System Admin", otContractActive: true };
const otRequests = [{ status: "Approved", durationMinutes: 120, ownerId: person.ownerId, date: "2026-12-07", attendanceRecordId: person.id }];
const base = { snapshot: { status: "VERIFIED_READ", access, records: rows }, records: rows, now, filters: {}, scope: "AUTHORIZED_WORKSPACE_TEAM", otRequests, otContractActive: true, adminEligible: true, adminFullAccess: true, adminCanCreate: true };
const render = props => renderToStaticMarkup(h(TimeTrackerLogScreen, { ...base, ...props }));
const native = props => renderTimeTrackerLog({ ...base, ...props });
const record = { id: person.id, ownerId: person.ownerId, ownerName: person.name, clockIn: { timestamp: person.clockIn, location: person.location, department: person.department, geo: { latitude: 10.1, longitude: 123.2, accuracy: 9 } }, clockOut: { timestamp: person.clockOut, location: person.location, department: person.department } };
const formNames = markup => [...markup.matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g)].map(match => match[1]).sort();
const adminDirectory = [{ id: owner, displayName: person.name }];
const adminDepartments = ["Engineering"];
const editorProps = { adminDirectory, adminDepartments };

test("shared model retains authorized records, filter semantics, selection, overtime and CSV", () => {
  const model = timeTrackerLogModel({ ...base, filters: { search: "active" }, selectedIds: [active.id, intern.id] });
  assert.equal(model.rows.length, 3);
  assert.deepEqual(model.visible.map(row => row.id), [active.id, intern.id]);
  assert.deepEqual(model.standardSelected, [active.id]);
  assert.equal(model.selectionLabel, "true");
  assert.equal(model.approvedOtRecords.has(person), true);
  const oldest = timeTrackerLogModel({ ...base, filters: { sort: "oldest", department: "Engineering" } });
  assert.deepEqual(oldest.visible.map(row => row.id), [active.id, person.id]);
  assert.match(timeTrackerLogCsv([person]), /Fixture Employee/);
  assert.doesNotMatch(timeTrackerLogCsv([person]), /Signed <work>/);
});

test("React Log retains ten resize handles, all existing control actions, native data, escaped notes and clock-only loading", () => {
  for (const referenceShell of [false, true]) {
    const html = render({ referenceShell });
    for (const id of ["tt-log-search", "tt-log-date", "tt-log-period", "tt-log-status", "tt-log-location", "tt-log-department", "tt-log-sort", "tt-log-start", "tt-log-end"]) assert.ok(html.includes('id="' + id + '"'), id);
    for (const action of ["tt-log-filter-apply", "tt-log-filter-reset", "tt-log-admin-select-visible", "tt-log-admin-bulk-edit", "tt-log-admin-bulk-delete", "tt-log-admin-add", "tt-log-export", "tt-refresh", "tt-log-insights", "tt-log-open-detail"]) assert.ok(html.includes('data-action="' + action + '"'), action);
    assert.equal((html.match(/data-tt-log-resize=/g) || []).length, 10);
    assert.match(html, /Signed &lt;work&gt; plan/);
    assert.match(html, / - OT/);
    assert.equal(html.includes("data-tt-reference-shell"), referenceShell);
    assert.doesNotMatch(html, /<work>/);
  }
  const loading = render({ snapshot: { ...base.snapshot, clockOnly: true } });
  assert.match(loading, /Loading attendance sessions/);
  assert.doesNotMatch(loading, /tt-log-open-detail|tt-log-admin-add/);
});

test("record detail preserves role-specific evidence and administrative action boundaries", () => {
  const point = { recordId: person.id, userId: owner, kind: "in", timestamp: person.clockIn, latitude: 10.123456, longitude: 123.123456, accuracyM: 8, source: "fixture" };
  const gpsData = { ranges: [{ from: "2026-12-07", to: "2026-12-07" }], events: [point, { ...point, userId: "wrong-owner", latitude: 99.999999 }] };
  const detail = timeTrackerLogDetailModel(person, now, { gpsEligible: true, gpsData });
  assert.equal(detail.events.length, 1);
  const privileged = render({ expandedRecordIds: [person.id], gpsEligible: true, gpsData, mapEnabled: true });
  assert.match(privileged, /data-tt-log-detail-dialog/);
  assert.match(privileged, /10\.123456/);
  assert.doesNotMatch(privileged, /99\.999999/);
  assert.match(privileged, /data-map-scope="log"/);
  const employee = render({ expandedRecordIds: [person.id], gpsEligible: false, gpsData, adminEligible: false, adminFullAccess: false, adminCanCreate: false });
  assert.doesNotMatch(employee, /10\.123456|data-action="tt-log-admin-edit"|data-action="tt-log-admin-delete"|data-action="tt-log-admin-add"/);
  const hr = render({ adminEligible: true, adminFullAccess: false, adminCanCreate: true, expandedRecordIds: [person.id] });
  assert.match(hr, /Correct log/);
  assert.doesNotMatch(hr, /data-action="tt-log-admin-bulk-edit"|data-action="tt-log-admin-delete"/);
  assert.doesNotMatch(render({ expandedRecordIds: [intern.id], gpsEligible: true, gpsData }), /data-tt-log-detail-dialog[^>]*data-record-id="record-a"/);
});

test("HR sees OJT sessions without OJT admin actions while standard HR corrections remain available", () => {
  const hrScreen = {
    ...base,
    snapshot: { ...base.snapshot, access: { ...access, moduleRole: "HR" } },
    adminEligible: true,
    adminFullAccess: false,
    adminCanCreate: true,
    ojtAdminEligible: false
  };
  const internDetail = renderToStaticMarkup(h(LogRecordDetails, { row: intern, screen: hrScreen }));
  const standardDetail = renderToStaticMarkup(h(LogRecordDetails, { row: person, screen: hrScreen }));
  assert.doesNotMatch(internDetail, /tt-log-admin-row-actions|tt-log-admin-correct-time/);
  assert.match(standardDetail, /data-action="tt-log-admin-correct-time"/);

  const itScreen = {
    ...base,
    snapshot: { ...base.snapshot, access: { ...access, moduleRole: "IT Administrator" } },
    adminEligible: true,
    adminFullAccess: false,
    adminCanCreate: false,
    ojtAdminEligible: true
  };
  const itInternDetail = renderToStaticMarkup(h(LogRecordDetails, { row: intern, screen: itScreen }));
  assert.match(itInternDetail, /data-action="tt-log-admin-correct-time"/);
  assert.doesNotMatch(itInternDetail, /data-action="tt-log-admin-edit"|data-action="tt-log-admin-delete"/);
});

test("React HR Log explains when only the optional OJT projection is unavailable", () => {
  const html = render({
    snapshot: { ...base.snapshot, access: { ...access, moduleRole: "HR" } },
    adminEligible: true,
    adminFullAccess: false,
    adminCanCreate: true,
    ojtAdminEligible: false,
    ojtPeerReadUnavailable: true
  });
  assert.match(html, /OJT intern attendance is temporarily unavailable/);
  assert.match(html, /Standard attendance remains available/);
});

test("all administrative form variants preserve native named field contracts and form identity", () => {
  const standard = { mode: "single", records: [record], recordIds: [person.id] };
  const activeRecord = { ...record, clockOut: null };
  const variants = [
    standard,
    { ...standard, timeOnly: true },
    { ...standard, timeOnly: true, records: [activeRecord], correctionFields: ["location"] },
    { ...standard, mode: "bulk", records: [record, activeRecord], recordIds: ["record-a", "record-b"] },
    { ...standard, manualClockout: true, records: [activeRecord] },
    { mode: "manual", draft: { date: "2026-12-06", status: "completed", clockOutMode: "actual", location: "Offsite (Home)" }, roster: [{ id: owner, type: "regular", name: person.name, active: true }], signedCreateReady: true, capability: { activeReady: true, historicalReady: true } },
    { mode: "single", ojt: true, record: intern, revision: 2, recordIds: [intern.id] },
    { mode: "single", ojt: true, timeOnly: true, record: intern, revision: 2, recordIds: [intern.id] }
  ];
  for (const editor of variants) {
    const props = { ...editorProps, adminEditor: editor };
    const actual = render(props), expected = native(props);
    assert.match(actual, /id="tt-attendance-admin-form"/);
    assert.deepEqual(formNames(actual), formNames(expected), JSON.stringify({ mode: editor.mode, timeOnly: editor.timeOnly, ojt: editor.ojt, manualClockout: editor.manualClockout }));
  }
  const deletion = render({ adminDeleteConfirm: { recordIds: [intern.id], records: [intern], ojt: true, revision: null } });
  assert.match(deletion, /role="alertdialog"/);
  assert.match(deletion, /<button\b(?=[^>]*data-action="tt-log-admin-delete-confirm")(?=[^>]*disabled="")[^>]*>/);
});

test("Log uses the existing signed snapshot, React rendering, and delegated controllers without extra RPC", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const begin = app.indexOf("if(state.ttView==='log'){\n  const snapshot=sharedOjtOverview");
  const end = app.indexOf("timeTrackerReactMarkup = renderTimeTrackerNative", begin);
  assert.ok(begin >= 0 && end > begin);
  assert.doesNotMatch(app.slice(begin, end), /\.rpc\s*\(|fetch\s*\(/);
  assert.match(app.slice(begin, end), /timeTrackerLogRowsWithLeave\(snapshot,state\.ttReportLeave\?\.data\)/);
  const log = readFileSync("frontend/time-tracker-log.js", "utf8");
  assert.match(log, /export function timeTrackerLogRowsWithLeave\(snapshot,leave=null\)\{\s*const rows=timeTrackerLogRowsForSnapshot\(snapshot\)/,
    "The display projection must still start with the authorized signed attendance rows");
  for (const name of ["TimeTrackerLogScreen", "TimeTrackerLogRegister", "TimeTrackerLogDetails", "TimeTrackerLogAdminFields", "TimeTrackerLogCorrectionEditors", "TimeTrackerLogAdminDialogs"]) {
    const source = readFileSync("frontend/apps/TimeTracker/ui/components/" + name + ".js", "utf8");
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|\.innerHTML\s*=|\.rpc\s*\(|fetch\s*\(/, name);
  }
});


test("stale attendance editors are read-only until reopened", () => {
  const staleEditor = { mode: "single", records: [record], recordIds: [person.id], stale: true };
  const html = render({
    adminEditor: staleEditor,
    adminError: "Attendance records changed while this editor was open. This editor is now read-only."
  });
  assert.match(html, /This editor is now read-only/);
  assert.match(html, /<fieldset class="tt-admin-editor-fields" disabled="">/);
  assert.match(html, /<button\b(?=[^>]*type="submit")(?=[^>]*disabled="")[^>]*>Save changes<\/button>/);
  assert.match(html, /<button type="button" class="secondary" data-action="tt-log-admin-cancel">Cancel<\/button>/);
  assert.match(html, /aria-label="Close editor">×<\/button>/);
  assert.doesNotMatch(html, /aria-label="Close editor" disabled/);

  const timeOnly = render({
    adminEditor: { ...staleEditor, timeOnly: true },
    adminError: "Attendance records changed while this editor was open."
  });
  assert.match(timeOnly, /<fieldset class="tt-admin-editor-fields" disabled="">/);
  assert.match(timeOnly, /<button\b(?=[^>]*type="submit")(?=[^>]*disabled="")[^>]*>Save time correction<\/button>/);
});

// CP-TT-LOG-03: the React Log shows the same Regular / OT / Total, Arrival, OT Starts,
// OT row colours and Log details cards as the string renderer (same fixtures as
// time-tracker-log-hours.test.mjs).
test("React Log: Arrival, Regular, OT and Total match the string renderer", () => {
  const screen = { ...hoursFx.base, snapshot: { status: "VERIFIED_READ", access: { moduleRole: "Employee" }, records: hoursFx.records } };
  const reactHtml = renderToStaticMarkup(h(TimeTrackerLogScreen, screen));
  const stringHtml = renderTimeTrackerLog(hoursFx.base);
  for (const id of ["a", "b", "c", "d", "e"]) {
    const react = hoursFx.cells(reactHtml, id), string = hoursFx.cells(stringHtml, id);
    assert.deepEqual([react.arrival, react.regular, react.shiftNote, react.overtime, react.otNote, react.total],
      [string.arrival, string.regular, string.shiftNote, string.overtime, string.otNote, string.total], id);
  }
  const a = hoursFx.cells(reactHtml, "a");
  assert.deepEqual([a.arrival, a.regular, a.shiftNote, a.overtime, a.otNote, a.total],
    ["On-Time", "09:00:00", "9 Hour Shift Starts at 07:00 AM", "03:30:00", "OT Starts at 05:00 PM", "12:30:00"]);
  assert.match(a.row, /class="tt-log-row-arrival is-ontime"/);
  assert.match(a.row, /Manual · Lucky Ampalayohan/);
  // The reported case: 3 hours filed stay 3 hours even without an OT ledger.
  const e = hoursFx.cells(reactHtml, "e");
  assert.deepEqual([e.regular, e.shiftNote, e.overtime, e.otNote],
    ["09:00:00", "9 Hour Shift Starts at 06:00 AM", "03:00:00", "OT Starts at 04:00 PM"]);
  assert.doesNotMatch(reactHtml, /tt-log-ot-(approved|pending)/);
  assert.equal((reactHtml.match(/colSpan="10"|colspan="10"/gi) || []).length, 5);
});

test("React Log details: hours, OT for the date, manual entry and activity", () => {
  const markup = renderToStaticMarkup(h(LogRecordDetails, { row: hoursFx.withOt, modal: true, screen: { ...hoursFx.base } }));
  assert.match(markup.match(/data-tt-log-hours[\s\S]*?<\/section>/)?.[0] || "", /OT Starts at 05:00 PM[\s\S]*Regular<\/small><strong>09:00:00[\s\S]*OT<\/small><strong>03:30:00[\s\S]*Total<\/small><strong>12:30:00/);
  const otCard = markup.match(/data-tt-log-ot[\s\S]*?<\/section>/)?.[0] || "";
  assert.match(otCard, /Approved OT[\s\S]*03:30:00 final[\s\S]*04:00:00 requested[\s\S]*approved by Lucky Ampalayohan/);
  assert.match(markup, /data-tt-manual-entry[\s\S]*Biometric was down/);
  const activity = markup.match(/data-tt-log-activity[\s\S]*?<\/section>/)?.[0] || "";
  assert.deepEqual([...activity.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1]), [
    "Overtime approved by Lucky Ampalayohan",
    "Clocked out automatically after approved overtime",
    "Added manually · Added by Lucky Ampalayohan (System Admin)",
    "Offsite note changed · Hana HR (HR)"
  ]);
  const pending = renderToStaticMarkup(h(LogRecordDetails, { row: hoursFx.active, modal: true, screen: { ...hoursFx.base } }));
  assert.match(pending, /OT pending approval[\s\S]*04:30:00 final/);
  assert.match(pending, /Clocked in by Dale Rusiana/);
});

test("individual Edit Attendance keeps advanced controls collapsed and exposes a keyboard scroll region", () => {
  const renderEditor = currentEditor =>
    renderToStaticMarkup(
      h(StandardAttendanceEditor, {
        editor: currentEditor,
        directory: adminDirectory,
        departments: adminDepartments,
      }),
    );
  const editor = {
    mode: "single",
    recordIds: [person.id],
    records: [record],
  };
  const collapsed = renderEditor(editor);
  assert.ok(
    collapsed.includes(
      'class="tt-admin-editor-body" data-tt-edit-record-scroll-region="" role="region" aria-label="Attendance record fields" tabindex="0"',
    ),
  );
  const detailsStart = collapsed.indexOf(
    '<details class="tt-edit-record-advanced">',
  );
  const detailsEnd = collapsed.indexOf("</details>", detailsStart);
  assert.ok(detailsStart >= 0 && detailsEnd > detailsStart);
  const advanced = collapsed.slice(
    detailsStart,
    detailsEnd + "</details>".length,
  );
  assert.ok(advanced.includes('name="durationMode"'));
  assert.ok(advanced.includes('name="durationHours"'));
  assert.ok(advanced.includes("Working duration (advanced)"));

  const manual = renderEditor({
    ...editor,
    records: [{ ...record, creditedMsOverride: 3600000 }],
  });
  assert.ok(
    manual.includes(
      '<details class="tt-edit-record-advanced" open="">',
    ),
  );
  assert.ok(manual.includes('name="durationHours"'));

  const css = readFileSync("frontend/time-tracker-log-admin.css", "utf8");
  assert.ok(
    css.includes(
      ".tt-edit-record-advanced:not([open]) > :not(summary){display:none}",
    ),
  );
  assert.ok(
    css.includes(
      ".tt-admin-editor-body[data-tt-edit-record-scroll-region]:focus-visible",
    ),
  );
  assert.ok(
    css.includes("flex:none;position:static;padding:17px 29px"),
  );
});
