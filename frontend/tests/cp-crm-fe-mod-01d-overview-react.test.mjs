import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { projectTimeTrackerOverview } from "../time-tracker-overview.js";
import { TimeTrackerOverviewScreen } from "../apps/TimeTracker/ui/components/TimeTrackerOverview.js";

const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
const teammateId = "ed2ef1bc-50ea-4eea-8b83-2d6ec8434797";
const now = new Date("2026-12-07T05:00:00.000Z");
const directory = [
  { id: userId, display_name: "Signed Operator", status: "active" },
  { id: teammateId, display_name: "Authorized Teammate", status: "active" },
];
const records = [
  {
    id: "completed-1",
    ownerId: "cloud:" + userId,
    clockIn: {
      timestamp: "2026-12-07T00:00:00.000Z",
      location: "Office-Base Duty",
      department: "Human Resources",
      geo: { latitude: 10.3, longitude: 123.9 },
      memo: "Private GPS details must not render",
    },
    clockOut: { timestamp: "2026-12-07T03:00:00.000Z" },
  },
  {
    id: "active-1",
    ownerId: "cloud:" + teammateId,
    clockIn: {
      timestamp: "2026-12-07T01:30:00.000Z",
      location: "Local Field Works",
      department: "Information Technology",
      geo: { latitude: 10.31, longitude: 123.95 },
    },
    clockOut: null,
  },
];
const overview = projectTimeTrackerOverview({
  value: { version: 1, records },
  directory,
  userId,
  moduleRole: "HR",
  now,
});
const access = {
  userId,
  name: "Signed Operator",
  moduleRole: "HR",
  attendanceWritesAccepted: true,
  overviewDirectory: directory,
  otContractActive: false,
};
const snapshot = {
  status: "VERIFIED_READ",
  access,
  overview,
  records: overview.rows,
  otRequests: [],
};
const filters = {
  search: "",
  location: "all",
  department: "all",
  status: "all",
  sort: "newest",
};
const navigation = {
  teamEligible: true,
  gpsEligible: true,
  employeesEligible: false,
  leaveEligible: true,
};
const render = (props = {}) =>
  renderToStaticMarkup(
    createElement(TimeTrackerOverviewScreen, {
      type: "overview",
      overview,
      access,
      snapshot,
      now,
      filters,
      navigation,
      ...props,
    }),
  );

test("command Overview is rendered as a structured React component tree", () => {
  const html = render();

  for (const feature of [
    "tt-native",
    "tt-app-header",
    "tt-page-banner",
    "tt-navigation",
    "tt-overview-command",
    "tt-overview-hero",
    "tt-overview-metrics",
    "tt-overview-filters",
    "tt-location-distribution",
    "Clock-In Distribution",
    "Attendance Pulse",
    "Late Arrivals",
    "Arrival Pattern",
    "Department Breakdown",
    "Employee Whereabouts",
    "Attendance Records",
    "tt-overview-time",
  ]) {
    assert.ok(
      html.includes(feature),
      "Expected React Overview feature: " + feature,
    );
  }

  assert.match(html, /Authorized workspace team/);
  assert.match(html, /Signed Operator/);
  assert.match(html, /Authorized Teammate/);
  assert.match(html, /Working now/);
  assert.match(html, /data-tt-banner="overview"/);
  assert.match(html, /src="\.\/frontend\/assets\/tt-banners\/waves\.svg"/);
  assert.match(html, /src="\.\/frontend\/assets\/tt-banners\/overview\.svg"/);
  assert.match(html, /Today’s attendance at a glance\./);
  assert.match(html, /Export CSV/);
  assert.match(html, /Philippine Time/);
  assert.match(html, /data-action="tt-overview-export"/);
  assert.match(html, /data-action="tt-refresh"/);
  assert.match(html, /data-target="hours"/);
});

test("command Overview preserves filter, table and live-clock DOM contracts", () => {
  const html = render();

  for (const id of [
    "tt-overview-search",
    "tt-overview-location",
    "tt-overview-department",
    "tt-overview-status",
    "tt-overview-sort",
  ]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }

  assert.match(
    html,
    /data-tt-search="authorized teammate information technology local field works active-1"/,
  );
  assert.match(html, /data-tt-location="Local Field Works"/);
  assert.match(html, /data-tt-department="Information Technology"/);
  assert.match(html, /data-tt-status="Active"/);
  assert.match(html, /data-tt-late="true"/);
  assert.match(html, /<table class="board-table">/);
  assert.match(html, /id="tt-overview-time"/);
});

test("React Overview renders no GPS coordinates or private attendance metadata", () => {
  const html = render();

  assert.doesNotMatch(html, /10\.31|123\.95|10\.3|123\.9/);
  assert.doesNotMatch(html, /Private GPS details|latitude|longitude|geo/);
});

test("personnel names are rendered as escaped React text, not injected markup", () => {
  const unsafeDirectory = [
    {
      id: userId,
      display_name: "<img src=x onerror=alert(1)>",
      status: "active",
    },
    directory[1],
  ];
  const unsafeOverview = projectTimeTrackerOverview({
    value: { version: 1, records },
    directory: unsafeDirectory,
    userId,
    moduleRole: "HR",
    now,
  });
  const html = renderToStaticMarkup(
    createElement(TimeTrackerOverviewScreen, {
      overview: unsafeOverview,
      access,
      snapshot: { ...snapshot, overview: unsafeOverview },
      now,
      filters,
      navigation,
    }),
  );

  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<img src=x onerror=/);
});

test("Reference Overview is also React-rendered and retains its action targets", () => {
  const html = render({ referenceShell: true });

  assert.match(html, /data-tt-reference-shell/);
  assert.match(html, /class="tt-reference-pages ttr-overview"/);
  assert.match(html, /Today’s attendance at a glance/);
  assert.match(html, /Hours this week/);
  assert.match(html, /Today’s attendance records/);
  assert.match(html, /Who’s in today/);
  assert.match(html, /Needs your attention/);
  assert.match(html, /tt-overview-search/);
  assert.match(html, /tt-overview-export/);
  assert.match(html, /data-action="tt-tab" data-target="ot"/);
  assert.match(html, /data-action="tt-tab" data-target="log"/);
  assert.match(html, /Export attendance/);
});

test("Reference Overview preserves signed snapshot metrics and PHT date labels", () => {
  const html = render({ referenceShell: true });

  assert.match(html, /Clocked in now/);
  assert.match(html, /Late today/);
  assert.match(html, /authorized employees/);
  assert.match(html, /Mon, Dec 7/);
  assert.doesNotMatch(html, /Private GPS details|latitude|longitude/);
});

test("Overview exposes accessible navigation, controls and landmarks", () => {
  const commandHtml = render();
  const referenceHtml = render({ referenceShell: true });

  for (const html of [commandHtml, referenceHtml]) {
    assert.match(
      html,
      /aria-label="TimeTracker attendance application"/,
    );
    assert.match(html, /aria-label="TimeTracker sections"/);
    assert.match(html, /role="tablist" aria-label="TimeTracker views"/);
  }

  assert.match(commandHtml, /aria-label="Refresh authorized attendance"/);
  assert.match(referenceHtml, /aria-label="Refresh attendance"/);

  for (const id of [
    "tt-overview-search",
    "tt-overview-location",
    "tt-overview-department",
    "tt-overview-status",
    "tt-overview-sort",
  ]) {
    assert.match(commandHtml, new RegExp('for="' + id + '"'));
  }

  assert.match(referenceHtml, /aria-label="TimeTracker Overview"/);
  assert.match(
    referenceHtml,
    /<label>Search attendance <input[^>]+id="tt-overview-search"/,
  );
  assert.match(
    referenceHtml,
    /<label>Location <select[^>]+id="tt-overview-location"/,
  );
});

test("React Overview component source does not render HTML strings", () => {
  const component = readFileSync(
    "frontend/apps/TimeTracker/ui/components/TimeTrackerOverview.js",
    "utf8",
  );
  const app = readFileSync(
    "frontend/apps/TimeTracker/ui/TimeTrackerApp.js",
    "utf8",
  );
  const runtime = readFileSync("frontend/app.js", "utf8");
  const native = readFileSync("frontend/time-tracker-ui.js", "utf8");

  assert.doesNotMatch(
    component,
    /dangerouslySetInnerHTML|insertAdjacentHTML|innerHTML/,
  );
  assert.match(app, /screen\?\.type === "overview"/);
  assert.match(app, /h\(TimeTrackerOverviewScreen, screen\)/);
  assert.match(app, /dangerouslySetInnerHTML/);
  assert.match(native, /renderTimeTrackerOverview/);

  const searchStart = runtime.indexOf(
    "if(event.target.id==='tt-overview-search'",
  );
  const searchEnd = runtime.indexOf(
    "if(event.target.id==='tt-log-search'",
    searchStart,
  );
  assert.ok(searchStart >= 0 && searchEnd > searchStart);
  const overviewSearchHandler = runtime.slice(searchStart, searchEnd);
  assert.match(overviewSearchHandler, /state.ttView==='overview'/);
  assert.doesNotMatch(overviewSearchHandler, /state.view==='board'/);
});
