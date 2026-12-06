import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const testPort = process.env.TT_OVERVIEW_TEST_PORT || "5190";
const origin = process.env.TT_OVERVIEW_TEST_URL
  ? new URL(process.env.TT_OVERVIEW_TEST_URL).origin
  : "http://127.0.0.1:" + testPort;
const fixtureUrl = origin + "/__cp_crm_fe_mod_01d.html";
const serverUrl = origin + "/";
const executablePath =
  process.env.CHROMIUM_PATH ||
  process.env.CHROME_BIN ||
  chromium.executablePath();

assert.equal(
  new URL(origin).hostname,
  "127.0.0.1",
  "The component fixture must use the isolated local Vite server.",
);

const fixtureHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">' +
  '<title>TimeTracker React Overview acceptance</title>' +
  "</head><body><div id=\"app\"><div class=\"aps-board-shell\"><main id=\"fixture\"></main></div></div></body></html>";

const viewportMatrix = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet-portrait", width: 834, height: 1112 },
  { name: "tablet-landscape", width: 1024, height: 768 },
  { name: "mobile", width: 390, height: 844 },
];

let devServer = null;
let browser = null;
const evidence = [];

async function ensureViteServer() {
  try {
    const response = await fetch(serverUrl);
    if (response.ok) return;
  } catch {
    // Start the isolated Vite server when no server is available.
  }

  if (process.env.TT_OVERVIEW_TEST_URL) {
    throw new Error(
      "TT_OVERVIEW_TEST_URL is not reachable; refusing to start another server.",
    );
  }

  devServer = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      testPort,
      "--strictPort",
    ],
    { stdio: "ignore" },
  );

  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (devServer.exitCode !== null) {
      throw new Error("Vite exited before the React Overview fixture loaded.");
    }
    try {
      const response = await fetch(serverUrl);
      if (response.ok) return;
    } catch {
      // Wait for Vite to become ready.
    }
    await delay(100);
  }

  throw new Error("Timed out waiting for the React Overview Vite fixture.");
}

try {
  await ensureViteServer();
  browser = await chromium.launch({ headless: true, executablePath });

  for (const viewport of viewportMatrix) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const pageErrors = [];
    const consoleErrors = [];
    const failedRequests = [];
    const failedResponses = [];

    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("requestfailed", (request) => {
      failedRequests.push({
        url: request.url(),
        error: request.failure()?.errorText || "request failed",
      });
    });
    page.on("response", (response) => {
      if (
        response.status() >= 400 &&
        response.url().includes("/frontend/")
      ) {
        failedResponses.push({
          status: response.status(),
          url: response.url(),
        });
      }
    });

    await page.route(fixtureUrl, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: fixtureHtml,
      }),
    );
    await page.goto(fixtureUrl, { waitUntil: "domcontentloaded" });

    const result = await page.evaluate(async () => {
      const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
      const teammateId = "ed2ef1bc-50ea-4eea-8b83-2d6ec8434797";
      const workspaceId = "00000000-0000-4000-8000-000000000001";
      const auth = { isSignedIn: true, userId };
      const api = {};
      const container = document.createElement("div");
      container.id = "tt-react-overview-test-host";
      document.querySelector("#fixture").append(container);

      const locations = [
        "Office-Base Duty",
        "Offsite (Home)",
        "Local Field Works",
        "Out of Town Assignment",
        "International Field Assignments",
      ];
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
      const makeOverview = (peopleCount) => ({
        scope: "AUTHORIZED_WORKSPACE_TEAM",
        day: "2026-12-07",
        peopleCount,
        activeCount: 1,
        completedCount: 1,
        lateCount: 1,
        onsiteCount: 1,
        onTimeRate: 50,
        averageCreditedMs: 5400000,
        arrivalBeforeEight: 0,
        stagnantCount: 0,
        locations: locations.map((location) => ({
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
      });
      const access = { name: "Signed Operator", moduleRole: "HR" };
      const now = new Date("2026-12-07T02:00:00.000Z");
      const filters = {
        search: "",
        location: "all",
        department: "all",
        status: "all",
        sort: "newest",
      };
      const fallback =
        '<section class="tt-native"><div class="fm1-app tt-application" data-tt-view="overview">' +
        '<div class="tt-react-overview-mount" data-tt-react-overview-mount>' +
        '<div class="tt-overview tt-overview-command">Native fallback</div>' +
        "</div></div></section>";

      const delegatedActions = [];
      document.addEventListener("click", (event) => {
        const button = event.target.closest("[data-action]");
        if (button) delegatedActions.push(button.dataset.action);
      });

      const { syncTimeTrackerReact } = await import(
        "/frontend/time-tracker-react-host.js?v=cp-crm-fe-mod-01d-20261207"
      );
      const firstReady = await syncTimeTrackerReact({
        container,
        auth,
        api,
        userId,
        workspaceId,
        html: fallback,
        overview: makeOverview(2),
        access,
        now,
        filters,
      });

      const rendered = container.querySelector(".tt-overview");
      const nativeFallbackRemoved =
        !container.textContent.includes("Native fallback");
      const tableRows = container.querySelectorAll(
        ".tt-attendance-list tbody tr.tt-overview-filterable",
      ).length;
      const lateMinutesRendered = container.textContent.includes("30m");
      const unsafeMarkupInserted = Boolean(
        container.querySelector('img[src="x"][onerror]'),
      );
      const stylesheetLoaded = Boolean(
        document.querySelector(
          'link[data-tt-react-styles][data-tt-react-styles="ready"]',
        ),
      );
      const componentWidth = rendered?.getBoundingClientRect().width || 0;
      const pageHasHorizontalOverflow =
        document.documentElement.scrollWidth > window.innerWidth + 2;

      const search = container.querySelector("#tt-overview-search");
      search.value = "Verified Teammate";
      const { applyTimeTrackerOverviewFilters, syncTimeTrackerOverviewClock } =
        await import("/frontend/time-tracker-overview.js");
      const visibleRows = applyTimeTrackerOverviewFilters(container);
      const clockUpdated = syncTimeTrackerOverviewClock(container, now);
      const clockText =
        container.querySelector("#tt-overview-time")?.textContent || "";

      container.querySelector('[data-action="tt-refresh"]')?.click();
      container.querySelector('[data-action="tt-overview-export"]')?.click();

      const updateReady = await syncTimeTrackerReact({
        container,
        auth,
        api,
        userId,
        workspaceId,
        html: fallback,
        overview: makeOverview(3),
        access,
        now,
        filters,
      });
      const updatedEmployeeCount =
        container
          .querySelector(".tt-overview-metric strong")
          ?.textContent || "";
      const rootCount = container.querySelectorAll(
        "[data-tt-react-root]",
      ).length;

      await syncTimeTrackerReact({ container: null });

      return {
        firstReady,
        updateReady,
        nativeFallbackRemoved,
        tableRows,
        lateMinutesRendered,
        unsafeMarkupInserted,
        visibleRows,
        clockUpdated,
        clockText,
        delegatedActions,
        stylesheetLoaded,
        componentWidth,
        pageHasHorizontalOverflow,
        updatedEmployeeCount,
        rootCount,
        disposed: container.childElementCount === 0,
      };
    });

    assert.equal(result.firstReady, true, "React Overview did not mount.");
    assert.equal(result.updateReady, true, "React Overview did not update.");
    assert.equal(
      result.nativeFallbackRemoved,
      true,
      "Native fallback was not replaced.",
    );
    assert.equal(
      result.tableRows,
      2,
      "Expected two authorized attendance rows.",
    );
    assert.equal(result.lateMinutesRendered, true);
    assert.equal(result.unsafeMarkupInserted, false);
    assert.equal(
      result.visibleRows,
      1,
      "Overview search did not filter the React rows.",
    );
    assert.equal(
      result.clockUpdated,
      true,
      "The existing Overview clock hook was not found.",
    );
    assert.match(result.clockText, /10:00:00 AM/);
    assert.deepEqual(
      result.delegatedActions,
      ["tt-refresh", "tt-overview-export"],
    );
    assert.equal(
      result.stylesheetLoaded,
      true,
      "TimeTracker React stylesheet did not load.",
    );
    assert.ok(
      result.componentWidth > 0,
      "Overview component has no rendered width.",
    );
    assert.equal(
      result.pageHasHorizontalOverflow,
      false,
      "Overview caused page-level horizontal overflow.",
    );
    assert.equal(
      result.updatedEmployeeCount,
      "3",
      "React host did not update Overview data.",
    );
    assert.equal(result.rootCount, 1, "Expected one React application root.");
    assert.equal(
      result.disposed,
      true,
      "React host did not dispose the Overview root.",
    );
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(failedRequests, []);
    assert.deepEqual(failedResponses, []);

    evidence.push({
      viewport: viewport.name,
      dimensions: viewport.width + "x" + viewport.height,
      initialMount: result.firstReady,
      inPlaceUpdate: result.updateReady,
      nativeFallbackReplaced: result.nativeFallbackRemoved,
      attendanceRows: result.tableRows,
      lateMinutesRendered: result.lateMinutesRendered,
      unsafeMarkupInserted: result.unsafeMarkupInserted,
      searchVisibleRows: result.visibleRows,
      clockUpdated: result.clockUpdated,
      delegatedActions: result.delegatedActions.length,
      stylesheetLoaded: result.stylesheetLoaded,
      horizontalOverflow: result.pageHasHorizontalOverflow,
      disposed: result.disposed,
      pageErrors: pageErrors.length,
      consoleErrors: consoleErrors.length,
      failedRequests: failedRequests.length,
      failedResponses: failedResponses.length,
    });

    await page.close();
  }

  console.log(
    "CP_CRM_FE_MOD_01D_BROWSER_PASS " +
      JSON.stringify({ origin, viewports: evidence }),
  );
} finally {
  await browser?.close();
  if (devServer && devServer.exitCode === null) {
    devServer.kill("SIGTERM");
  }
}
