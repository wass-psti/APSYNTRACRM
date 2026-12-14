import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FUELTRACK_V3_ID,
  fuelTrackV3ApplicationView,
} from "../fueltrack-v3-application.js";
import {
  FUELTRACK_ANALYTICS_VIEWS,
  fuelTrackAnalyticsModel,
} from "../fueltrack-v3-analytics.js";
import {
  fuelTrackSignedAnalyticsModel,
} from "../fueltrack-v3-signed-views.js";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const dateColumnId = "11111111-1111-4111-8111-111111111111";
const litersColumnId = "22222222-2222-4222-8222-222222222222";
const boardItemId = "33333333-3333-4333-8333-333333333333";
const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function boardDetail() {
  return {
    board: {
      id: FUELTRACK_V3_ID,
      name: "FuelTrack+ v3",
      status: "active",
      workspace_id: workspaceId,
      description: "[APSYNTRA:MODULE:fueltrack:v1] Fuel operations.",
    },
    items: [{
      id: boardItemId,
      board_id: FUELTRACK_V3_ID,
      title: "Fuel request",
      status: "Done",
      archived_at: null,
      created_at: "2026-12-09T02:00:00Z",
    }],
    columns: [
      {
        id: dateColumnId,
        name: "Event Date",
        data_type: "date",
        system_key: null,
        visible: true,
      },
      {
        id: litersColumnId,
        name: "Quantity Liters",
        data_type: "number",
        system_key: null,
        visible: true,
      },
    ],
    values: [
      { item_id: boardItemId, column_id: dateColumnId, value: "2026-12-09" },
      { item_id: boardItemId, column_id: litersColumnId, value: 20 },
    ],
  };
}

function signedSnapshot() {
  const row = {
    id: requestId,
    kind: "vehicle",
    revision: 1,
    state: "completed",
    requestor_name: "Browser Acceptance",
    details: {
      plate: "FT-001",
      purpose: "Controlled React acceptance fixture",
    },
    created_at: "2026-12-09T01:00:00Z",
    completed_at: "2026-12-09T02:00:00Z",
    actual_amount: 500,
    fuel_liters: 20,
  };

  return {
    status: "VERIFIED_READ",
    boardId: FUELTRACK_V3_ID,
    workspaceId,
    role: "Admin",
    rows: [row],
    summary: {
      total: 1,
      submitted: 0,
      approved: 0,
      rejected: 0,
      refuelingDone: 0,
      completed: 1,
      totalAmount: 500,
      totalLiters: 20,
      approvedToday: 0,
      rejectedToday: 0,
      decisionsToday: 0,
      pendingCount: 0,
      activeQueue: 0,
      completedToday: 1,
      overdueCount: 0,
    },
  };
}

function signedAnalytics() {
  return {
    status: "VERIFIED_READ",
    boardId: FUELTRACK_V3_ID,
    workspaceId,
    days: 365,
    daily: [
      { day: "2026-12-09", transactions: 1, liters: 20, amount: 500 },
      { day: "2026-12-10", transactions: 2, liters: 30, amount: 750 },
      { day: "2026-11-01", transactions: 3, liters: 40, amount: 1000 },
    ],
  };
}

test("FuelTrack dashboard and analytics screens expose separate verified data models", (t) => {
  // Keep the week filter anchored to the fixture, not the day CI runs.
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T03:00:00Z") });
  const detail = boardDetail();
  const snapshot = signedSnapshot();
  const analytics = signedAnalytics();

  const dashboard = fuelTrackV3ApplicationView({
    detail,
    section: "dashboard",
    backend: { snapshot, analytics },
  });

  assert.equal(dashboard.section, "dashboard");
  assert.equal(dashboard.dashboardModel.count, 1);
  assert.equal(dashboard.signedSnapshot, snapshot);
  assert.equal(dashboard.boardAnalyticsModel, null);
  assert.equal(dashboard.signedAnalyticsModel, null);

  const boardAnalytics = fuelTrackV3ApplicationView({
    detail,
    section: "analytics",
    analyticsView: "efficiency",
    analyticsRange: "week",
    analyticsMetric: "volume",
    analyticsRenderer: () => "<section>Compatibility fallback</section>",
    backend: {},
  });

  assert.equal(boardAnalytics.boardAnalyticsModel.range, "week");
  assert.equal(boardAnalytics.boardAnalyticsModel.requestCount, 1);
  assert.equal(boardAnalytics.signedSnapshot, null);
  assert.equal(boardAnalytics.signedAnalyticsModel, null);
  assert.equal(boardAnalytics.analyticsView, "efficiency");
  assert.equal(boardAnalytics.analyticsMetric, "volume");

  const signedAnalyticsScreen = fuelTrackV3ApplicationView({
    detail,
    section: "analytics",
    analyticsView: "frequency",
    analyticsRange: "week",
    analyticsMetric: "both",
    backend: { snapshot, analytics },
  });

  assert.equal(signedAnalyticsScreen.boardAnalyticsModel, null);
  assert.equal(signedAnalyticsScreen.signedSnapshot, snapshot);
  assert.equal(signedAnalyticsScreen.signedAnalyticsModel.chosen, "frequency");
  assert.equal(signedAnalyticsScreen.signedAnalyticsModel.selected, "week");
  assert.equal(signedAnalyticsScreen.signedAnalyticsModel.totals.liters, 50);
  assert.equal(signedAnalyticsScreen.signedAnalyticsModel.totals.amount, 1250);
});

test("signed analytics projection applies the selected Manila-local date window", () => {
  const snapshot = signedSnapshot();
  const analytics = signedAnalytics();
  const model = fuelTrackSignedAnalyticsModel(snapshot, analytics, {
    view: "fuel-price",
    range: "week",
    metric: "volume",
    now: new Date("2026-12-10T05:00:00Z"),
  });

  assert.ok(model);
  assert.equal(model.days, 7);
  assert.equal(model.dateCeiling, "2026-12-10");
  assert.equal(model.daily.length, 2);
  assert.deepEqual(model.daily.map((row) => row.day), [
    "2026-12-09",
    "2026-12-10",
  ]);
  assert.equal(model.totals.count, 3);
  assert.equal(model.totals.liters, 50);
  assert.equal(model.totals.amount, 1250);
});

test("signed analytics projection rejects mismatched or malformed signed data", () => {
  const snapshot = signedSnapshot();
  const analytics = signedAnalytics();

  assert.equal(
    fuelTrackSignedAnalyticsModel(snapshot, {
      ...analytics,
      workspaceId: "00000000-0000-4000-8000-000000000002",
    }),
    null,
  );

  assert.equal(
    fuelTrackSignedAnalyticsModel(snapshot, {
      ...analytics,
      daily: [{ day: "2026-12-09", transactions: -1, liters: 20, amount: 500 }],
    }),
    null,
  );
});

test("React analytics retains the five categories and excludes Service and Receipts", () => {
  assert.deepEqual(FUELTRACK_ANALYTICS_VIEWS.map((item) => item.label), [
    "Fuel Price",
    "Efficiency",
    "Frequency",
    "Requestors",
    "Odometer",
  ]);

  const analytics = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackAnalytics.tsx",
    "utf8",
  );
  const dashboard = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackDashboard.tsx",
    "utf8",
  );

  assert.doesNotMatch(analytics, /Service Reminders|Receipts/);
  assert.doesNotMatch(analytics, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(dashboard, /dangerouslySetInnerHTML|innerHTML/);
  assert.match(analytics, /ft3-analytics-export/);
  assert.match(analytics, /fuelTrackAnalyticsHref/);
  assert.match(dashboard, /data-action="refresh-board"/);
});
