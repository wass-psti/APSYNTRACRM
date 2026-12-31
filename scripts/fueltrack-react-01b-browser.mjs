#!/usr/bin/env node
/** CP-FT-REACT-01B — native React dashboard and analytics browser acceptance. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { FUELTRACK_REACT_HOST_MARKUP } from "../frontend/fueltrack-react-host.js";
import {
  FUELTRACK_V3_ID,
  fuelTrackV3ApplicationView,
} from "../frontend/fueltrack-v3-application.js";

const root = process.cwd();
const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
const workspaceId = "00000000-0000-4000-8000-000000000001";
const dateColumnId = "11111111-1111-4111-8111-111111111111";
const litersColumnId = "22222222-2222-4222-8222-222222222222";
const boardItemId = "33333333-3333-4333-8333-333333333333";
const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const todayParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).formatToParts(new Date());
const today = ["year", "month", "day"]
  .map((type) => todayParts.find((part) => part.type === type)?.value || "00")
  .join("-");

const generatedDirectory = resolve(
  root,
  "frontend/apps/FuelTrack/ui/generated",
);
const reactBundle = readFileSync(
  resolve(generatedDirectory, "fueltrack-react-host.js"),
);
const reactStyles = readFileSync(
  resolve(generatedDirectory, "fueltrack-react-host.css"),
);
const hostAdapter = readFileSync(
  resolve(root, "frontend/fueltrack-react-host.js"),
  "utf8",
);
const applicationStyles = readFileSync(
  resolve(root, "frontend/apsyntra-styles.bundle.css"),
);

const detail = {
  board: {
    id: FUELTRACK_V3_ID,
    name: "FuelTrack+ v3",
    status: "active",
    workspace_id: workspaceId,
    description: "[APSYNTRA:MODULE:fueltrack:v1] React acceptance fixture.",
  },
  items: [{
    id: boardItemId,
    board_id: FUELTRACK_V3_ID,
    title: "React acceptance fuel request",
    status: "Done",
    archived_at: null,
    created_at: today + "T01:00:00+08:00",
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
    { item_id: boardItemId, column_id: dateColumnId, value: today },
    { item_id: boardItemId, column_id: litersColumnId, value: 20 },
  ],
};

const request = {
  id: requestId,
  kind: "vehicle",
  revision: 1,
  state: "completed",
  requestor_name: "React Browser Acceptance",
  details: {
    plate: "FT-01B",
    purpose: "Controlled frontend acceptance fixture",
  },
  created_at: today + "T01:00:00+08:00",
  completed_at: today + "T02:00:00+08:00",
  actual_amount: 500,
  fuel_liters: 20,
};

const snapshot = {
  status: "VERIFIED_READ",
  boardId: FUELTRACK_V3_ID,
  workspaceId,
  role: "Admin",
  rows: [request],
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

const analytics = {
  status: "VERIFIED_READ",
  boardId: FUELTRACK_V3_ID,
  workspaceId,
  days: 365,
  daily: [{
    day: today,
    transactions: 1,
    amount: 500,
    liters: 20,
  }],
};

const boardDashboard = fuelTrackV3ApplicationView({
  detail,
  section: "dashboard",
  actorName: "React Browser Acceptance",
  backend: {},
});

const signedDashboard = fuelTrackV3ApplicationView({
  detail,
  section: "dashboard",
  actorName: "React Browser Acceptance",
  backend: { snapshot, analytics },
});

const boardAnalytics = fuelTrackV3ApplicationView({
  detail,
  section: "analytics",
  actorName: "React Browser Acceptance",
  analyticsView: "efficiency",
  analyticsRange: "week",
  analyticsMetric: "volume",
  analyticsRenderer: () => "<section>Legacy analytics fallback</section>",
  backend: {},
});

const signedAnalytics = fuelTrackV3ApplicationView({
  detail,
  section: "analytics",
  actorName: "React Browser Acceptance",
  analyticsView: "frequency",
  analyticsRange: "all",
  analyticsMetric: "both",
  backend: { snapshot, analytics },
});

const html = "<!doctype html>\n"
  + "<html lang=\"en\"><head><meta charset=\"utf-8\"><link rel=\"icon\" href=\"data:,\">"
  + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
  + "<link rel=\"stylesheet\" href=\"/application.css\">"
  + "</head><body><main id=\"app\">" + FUELTRACK_REACT_HOST_MARKUP + "</main>"
  + "<script type=\"module\" src=\"/bootstrap.js\"></script></body></html>";

// The host loads the real shared stylesheet and its relative font URLs in production.
const referenceFontAssets = {
  "/fund-tracker-fonts.css": [readFileSync(resolve(root, "frontend/fund-tracker-fonts.css")), "text/css; charset=utf-8"],
  "/assets/fonts/PlusJakartaSans-Latin-Variable.woff2": [readFileSync(resolve(root, "frontend/assets/fonts/PlusJakartaSans-Latin-Variable.woff2")), "font/woff2"],
  "/assets/fonts/PlusJakartaSans-LatinExt-Variable.woff2": [readFileSync(resolve(root, "frontend/assets/fonts/PlusJakartaSans-LatinExt-Variable.woff2")), "font/woff2"],
};

const server = createServer((request, response) => {
  const path = new URL(request.url || "/", "http://127.0.0.1").pathname;

  if (path === "/") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(html);
    return;
  }

  if (path === "/bootstrap.js") {
    response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    response.end(
      'import { syncFuelTrackReact } from "/fueltrack-react-adapter.js";'
      + "window.syncFuelTrackReact = syncFuelTrackReact;",
    );
    return;
  }

  const assets = {
    ...referenceFontAssets,
    "/fueltrack-react-adapter.js": [hostAdapter, "text/javascript; charset=utf-8"],
    "/board/presentation/loading.js": [readFileSync(resolve(root, "frontend/board/presentation/loading.js")), "text/javascript; charset=utf-8"],
    "/apps/FuelTrack/ui/generated/fueltrack-react-host.js": [reactBundle, "text/javascript; charset=utf-8"],
    "/apps/FuelTrack/ui/generated/fueltrack-react-host.css": [reactStyles, "text/css; charset=utf-8"],
    "/application.css": [applicationStyles, "text/css; charset=utf-8"],
  };
  const asset = assets[path];

  if (!asset) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  response.writeHead(200, { "content-type": asset[1] });
  response.end(asset[0]);
});

await new Promise((resolveListen) => {
  server.listen(0, "127.0.0.1", resolveListen);
});

const address = server.address();
assert.ok(address && typeof address === "object");
const origin = "http://127.0.0.1:" + address.port;
const browser = await chromium.launch({ headless: true });
const pageErrors = [];
let checks = 0;
let page;

async function mountScreen(screen) {
  assert.equal(
    await page.locator("[data-fueltrack-react-mount]").count(),
    1,
    "The production FuelTrack mount markup must be present",
  );
  const ready = await page.evaluate(async ({ nextScreen, nextUserId, nextWorkspaceId }) => {
    const container = document.querySelector("[data-fueltrack-react-mount]");
    if (!container) throw new Error("The production FuelTrack mount element is missing.");
    return await window.syncFuelTrackReact({
      container,
      auth: { isSignedIn: true, userId: nextUserId },
      userId: nextUserId,
      workspaceId: nextWorkspaceId,
      html: "<section>FuelTrack compatibility fallback</section>",
      screen: nextScreen,
    });
  }, { nextScreen: screen, nextUserId: userId, nextWorkspaceId: workspaceId });

  assert.equal(ready, true, "React host must mount successfully");
  assert.equal(
    await page.locator('[data-fueltrack-renderer="react"]').count(),
    1,
    "Dashboard and analytics must use the native React renderer",
  );
  checks += 2;
}

async function disposeScreen() {
  await page.evaluate(async () => {
    await window.syncFuelTrackReact({});
  });
}

async function assertResponsive(label) {
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflow, false, label + " must not overflow at " + width + "px");
    checks += 1;
  }
}

try {
  page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(origin);
  await page.waitForFunction(
    () => typeof window.syncFuelTrackReact === "function",
  );

  await mountScreen(boardDashboard);
  await page.waitForFunction(() => document.querySelector("link[data-ft-reference-fonts]")?.dataset.ftReferenceFonts === "ready");
  assert.ok(await page.evaluate(async () => {
    const faces = await document.fonts.load('400 12px "Plus Jakarta Sans"', "FuelTrack");
    return faces.length > 0 && faces.every(face => face.status === "loaded");
  }), "The shared Plus Jakarta Sans font must load from the fixture server");
  checks++;
  assert.match(await page.locator(".ft3-app-body").innerText(), /Top Vehicles/);
  assert.match(await page.locator(".ft3-app-body").innerText(), /Status Overview/);
  assert.equal(await page.locator(".ft3-metric").count(), 4);
  assert.equal(await page.locator(".ft3-status-row").count(), 5);
  assert.equal(await page.locator(".ft3-recent-table tbody tr").count(), 1);
  await assertResponsive("Board-only dashboard");
  checks += 5;
  await disposeScreen();

  await mountScreen(signedDashboard);
  assert.match(await page.locator(".ft3-app-body").innerText(), /Status Overview/);
  assert.match(await page.locator(".ftx-page-dashboard").innerText(), /Top Vehicles/);
  assert.equal(await page.locator(".ftx-kpi").count(), 4);
  assert.match(await page.locator(".ftx-kpi").first().innerText(), /500/);
  assert.match(await page.locator(".ftx-kpi").nth(1).innerText(), /20/);
  assert.equal(await page.locator(".ftx-legend li").count(), 4);
  assert.equal(await page.locator(".ftx-kpi-bar").count(), 1);
  assert.equal(await page.locator(".ftx-table tbody tr").count(), 1);
  assert.match(await page.locator(".ftx-table tbody").innerText(), /FT-01B/);
  await assertResponsive("Signed dashboard");
  checks += 6;
  await disposeScreen();

  await mountScreen(boardAnalytics);
  assert.match(await page.locator(".ft3-app-body").innerText(), /Consumption Trend/);
  assert.equal(await page.locator(".ft3-analytics-stat").count(), 4);
  assert.equal(await page.locator(".ft3-analytics-section-tab").count(), 5);
  assert.equal(
    await page.locator(
      '.ft3-analytics-section-tab[href="#/fueltrack/analytics/efficiency/week/volume"]',
    ).count(),
    1,
  );
  assert.doesNotMatch(await page.locator(".ft3-app-body").innerText(), /Service Reminders|Receipts/);
  await assertResponsive("Board-only analytics");
  checks += 6;
  await disposeScreen();

  await mountScreen(signedAnalytics);
  assert.match(await page.locator(".ftx-page-analytics").innerText(), /Consumption Trend/);
  assert.ok(await page.locator(".ftx-trend").count() === 1 || /Not enough data for a trend/.test(await page.locator(".ftx-page-analytics").innerText()));
  assert.equal(await page.locator(".ftx-kpi").count(), 4);
  assert.match(await page.locator(".ftx-kpi").first().innerText(), /500/);
  assert.match(await page.locator(".ftx-kpi").nth(1).innerText(), /20/);
  assert.equal(await page.locator(".ftx-viewtabs a").count(), 5);
  assert.equal(await page.locator('[aria-label="Reporting window"] a').count(), 4);
  assert.equal(await page.locator('[aria-label="Trend metric"] a').count(), 3);
  assert.equal(await page.locator('[data-action="ft3-analytics-export"]').count(), 1);
  assert.equal(await page.locator('[data-action="ft3-analytics-export"]').isDisabled(), false);
  assert.equal(
    await page.locator(
      '.ftx-viewtabs a[href="#/fueltrack/analytics/odometer/all/both"]',
    ).count(),
    1,
  );
  await assertResponsive("Signed analytics");
  checks += 7;

  assert.deepEqual(pageErrors, [], "React dashboard and analytics must not throw browser errors");
  console.log(JSON.stringify({
    milestone: "CP-FT-REACT-01B",
    result: "PASS",
    browser: "Chromium",
    viewports: [1440, 768, 390, 360],
    cases: [
      "board-only dashboard",
      "signed dashboard",
      "board-only analytics",
      "signed analytics",
    ],
    checks,
  }));
} finally {
  await browser.close();
  await new Promise((resolveClose, rejectClose) => {
    server.close((error) => error ? rejectClose(error) : resolveClose());
  });
}
