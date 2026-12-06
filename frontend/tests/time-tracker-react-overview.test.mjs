import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TT_LOCATIONS } from "../time-tracker-policy.js";
import { renderTimeTrackerNative } from "../time-tracker-ui.js";

const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
const teammateId = "ed2ef1bc-50ea-4eea-8b83-2d6ec8434797";
const now = new Date("2026-12-07T02:00:00.000Z");

const active = {
  id: "active-record",
  ownerId: "cloud:" + userId,
  name: "<img src=x onerror=alert(1)>",
  department: "Engineering",
  location: "Office-Base Duty",
  clockIn: "2026-12-07T00:00:00.000Z",
  clockOut: null,
  status: "Active",
  lateMinutes: 0,
  creditedMs: 3600000,
};

const completed = {
  id: "completed-record",
  ownerId: "cloud:" + teammateId,
  name: "Verified Teammate",
  department: "Finance",
  location: "Out of Town Assignment",
  clockIn: "2026-12-07T01:00:00.000Z",
  clockOut: "2026-12-07T03:00:00.000Z",
  status: "Completed",
  lateMinutes: 30,
  creditedMs: 7200000,
};

const overview = {
  scope: "AUTHORIZED_WORKSPACE_TEAM",
  day: "2026-12-07",
  peopleCount: 2,
  activeCount: 1,
  completedCount: 1,
  lateCount: 1,
  onsiteCount: 1,
  onTimeRate: 50,
  averageCreditedMs: 5400000,
  arrivalBeforeEight: 0,
  stagnantCount: 0,
  locations: TT_LOCATIONS.map((location) => ({
    location,
    count: location === "Office-Base Duty" ? 1 : 0,
  })),
  departmentCounts: [
    { department: "Engineering", count: 1 },
    { department: "Finance", count: 1 },
  ],
  hourly: [
    { hour: "08", count: 1 },
    { hour: "09", count: 1 },
  ],
  rows: [active, completed],
  people: [active, completed],
};

const access = {
  userId,
  name: "Signed Operator",
  moduleRole: "HR",
};

test(
  "React Overview source exposes the complete component and existing interaction contracts",
  () => {
  const component = readFileSync(
    "frontend/apps/TimeTracker/ui/TimeTrackerOverview.js",
    "utf8",
  );

  for (const content of [
    "export function TimeTrackerOverview",
    "OverviewHero",
    "OverviewSearch",
    "OverviewMetrics",
    "OverviewFilters",
    "OverviewLocationCards",
    "LocationDistribution",
    "ClockInDistribution",
    "AttendancePulse",
    "LateArrivals",
    "ArrivalPattern",
    "DepartmentBreakdown",
    "EmployeeWhereabouts",
    "AttendanceRecords",
    "tt-overview-command",
    "tt-overview-search",
    "tt-overview-location",
    "tt-overview-department",
    "tt-overview-status",
    "tt-overview-sort",
    "tt-overview-filterable",
    "data-tt-search",
    "data-tt-location",
    "data-tt-department",
    "data-tt-status",
    "data-tt-late",
    "tt-refresh",
    "tt-overview-export",
  ]) {
    assert.ok(
      component.includes(content),
      "Expected React Overview component contract: " + content,
    );
  }

  assert.doesNotMatch(component, /createClient\s*\(|supabase\.createClient/);
  assert.doesNotMatch(component, /fetch\s*\(|\.rpc\s*\(/);
});

test(
  "the native renderer retains a complete fallback inside the React mount point",
  () => {
  const html = renderTimeTrackerNative({
    result: {
      status: "VERIFIED_READ",
      access,
      records: [active, completed],
      active,
      overview,
      otRequests: [],
    },
    view: "overview",
    reactOverview: true,
    now,
  });

  assert.match(html, /data-tt-react-overview-mount/);
  assert.match(html, /class="tt-overview tt-overview-command"/);
  assert.match(html, /Verified Teammate/);
  assert.match(html, /30m/);
  assert.match(html, /data-action="tt-overview-export"/);
});

test(
  "only the standard Overview view opts into React component mounting",
  () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const renderer = readFileSync("frontend/time-tracker-ui.js", "utf8");
  const host = readFileSync(
    "frontend/apps/TimeTracker/ui/TimeTrackerApp.js",
    "utf8",
  );

  assert.match(
    app,
    /reactOverview:state\.ttStandalone!==true&&!timeTrackerOjtScope\(\)/,
  );
  assert.match(app, /overview:timeTrackerReactOverview/);
  assert.match(renderer, /if\(referencePage\)/);
  assert.match(renderer, /if\(reactOverview\)/);
  assert.match(host, /createPortal/);
  assert.match(host, /target\.replaceChildren\(\)/);
});
