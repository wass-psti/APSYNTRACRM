import assert from "node:assert/strict";
import { chromium } from "playwright";

const suppliedBase = process.argv[2] || "http://127.0.0.1:8791";
const baseUrl = new URL(suppliedBase);
const allowedOrigins = new Set([
  "http://127.0.0.1:8791",
  "https://apsyntracrm.watchdog-521.workers.dev",
]);

assert.ok(
  allowedOrigins.has(baseUrl.origin),
  "Use the local Cloudflare Worker or the approved production Worker origin.",
);

const fixtureUrl = baseUrl.origin + "/APSYNTRACRM/__cp_crm_fe_mod_01d.html";
const fixtureHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'none'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'\">" +
  '<link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css?v=cp-crm-fe-mod-01d-20261207">' +
  "<title>TimeTracker React Overview acceptance</title>" +
  '</head><body><div id="app"><div class="shell">' +
  '<aside class="sidebar aps-sidebar"><div class="sidebar-nav-scroll"><nav class="nav-list"></nav></div></aside>' +
  '<main class="main aps-board-shell aps-time-tracker-shell"><header class="topbar"></header><div class="main-content"><div id="fixture"></div></div></main>' +
  '</div></div></body></html>';

const viewportMatrix = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet-portrait", width: 834, height: 1112 },
  { name: "tablet-landscape", width: 1024, height: 768 },
  { name: "mobile", width: 390, height: 844 },
];

let browser;
const evidence = [];

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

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
        response.url().includes("/APSYNTRACRM/frontend/")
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
      const now = new Date("2026-12-07T05:00:00.000Z");
      const directory = [
        { id: userId, display_name: "Signed Operator", status: "active" },
        {
          id: teammateId,
          display_name: "Authorized Teammate",
          status: "active",
        },
      ];
      const overview = {
        scope: "AUTHORIZED_WORKSPACE_TEAM",
        day: "2026-12-07",
        peopleCount: 2,
        activeCount: 1,
        completedCount: 1,
        lateCount: 1,
        onsiteCount: 0,
        onTimeRate: 50,
        averageCreditedMs: 5 * 60 * 60 * 1000,
        arrivalBeforeEight: 1,
        stagnantCount: 0,
        locations: [
          { location: "Office-Base Duty", count: 0 },
          { location: "Offsite (Home)", count: 0 },
          { location: "Local Field Works", count: 1 },
          { location: "Out of Town Assignment", count: 0 },
          { location: "International Field Assignments", count: 0 },
        ],
        departmentCounts: [
          { department: "Human Resources", count: 1 },
          { department: "Information Technology", count: 1 },
        ],
        hourly: [
          { hour: "00", count: 1 },
          { hour: "01", count: 1 },
        ],
        rows: [
          {
            id: "completed-1",
            ownerId: "cloud:" + userId,
            name: "Signed Operator",
            department: "Human Resources",
            location: "Office-Base Duty",
            clockIn: "2026-12-07T00:00:00.000Z",
            clockOut: "2026-12-07T03:00:00.000Z",
            status: "Completed",
            lateMinutes: 0,
            creditedMs: 3 * 60 * 60 * 1000,
          },
          {
            id: "active-1",
            ownerId: "cloud:" + teammateId,
            name: "Authorized Teammate",
            department: "Information Technology",
            location: "Local Field Works",
            clockIn: "2026-12-07T01:30:00.000Z",
            clockOut: null,
            status: "Active",
            lateMinutes: 90,
            creditedMs: 2 * 60 * 60 * 1000,
          },
        ],
        people: [
          {
            id: "completed-1",
            ownerId: "cloud:" + userId,
            name: "Signed Operator",
            department: "Human Resources",
            location: "Office-Base Duty",
            clockIn: "2026-12-07T00:00:00.000Z",
            clockOut: "2026-12-07T03:00:00.000Z",
            status: "Completed",
            lateMinutes: 0,
            creditedMs: 3 * 60 * 60 * 1000,
          },
          {
            id: "active-1",
            ownerId: "cloud:" + teammateId,
            name: "Authorized Teammate",
            department: "Information Technology",
            location: "Local Field Works",
            clockIn: "2026-12-07T01:30:00.000Z",
            clockOut: null,
            status: "Active",
            lateMinutes: 90,
            creditedMs: 2 * 60 * 60 * 1000,
          },
        ],
      };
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
      const container = document.createElement("div");
      container.id = "tt-react-test-host";
      document.querySelector("#fixture").append(container);

      const actions = [];
      container.addEventListener("click", (event) => {
        const button = event.target.closest?.("[data-action]");
        if (button) {
          actions.push({
            action: button.dataset.action,
            target: button.dataset.target || "",
          });
        }
      });

      const { syncTimeTrackerReact } =
        await import("/APSYNTRACRM/frontend/time-tracker-react-host.js?v=cp-crm-fe-mod-01d-20261207");
      const fallbackHtml =
        '<section class="tt-native"><p>Native fallback markup</p></section>';

      let currentScreen = {
        type: "overview",
        overview,
        access,
        snapshot,
        now,
        filters,
        busy: false,
        writeReady: true,
        navigation,
        referenceShell: false,
      };
      let updatePromise = Promise.resolve(true);
      const onFiltersChange = (nextFilters) => {
        currentScreen = {
          ...currentScreen,
          filters: { ...currentScreen.filters, ...nextFilters },
          onFiltersChange,
        };
        updatePromise = syncTimeTrackerReact({
          container,
          auth,
          api,
          userId,
          workspaceId,
          html: fallbackHtml,
          screen: currentScreen,
        });
      };
      currentScreen.onFiltersChange = onFiltersChange;

      const firstReady = await syncTimeTrackerReact({
        container,
        auth,
        api,
        userId,
        workspaceId,
        html: fallbackHtml,
        screen: currentScreen,
      });
      const commandMounted = Boolean(
        container.querySelector(".tt-overview-command"),
      );
      const nativeFallbackRendered = container.textContent.includes(
        "Native fallback markup",
      );
      const commandFeatures = [
        "Clock-In Distribution",
        "Attendance Pulse",
        "Late Arrivals",
        "Arrival Pattern",
        "Department Breakdown",
        "Employee Whereabouts",
        "Attendance Records",
      ].every((label) => container.textContent.includes(label));

      const setInputValue = (input, value) => {
        const setter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set;
        setter.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const search = container.querySelector("#tt-overview-search");
      setInputValue(search, "Authorized Teammate");
      await updatePromise;
      const searchVisibleRows = container.querySelectorAll(
        ".tt-attendance-list tbody tr[data-tt-search]",
      ).length;
      setInputValue(search, "");
      await updatePromise;

      const location = container.querySelector("#tt-overview-location");
      location.value = "Local Field Works";
      location.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const locationFilterValue = container.querySelector(
        "#tt-overview-location",
      )?.value;
      const locationFilteredRows = container.querySelectorAll(
        ".tt-attendance-list tbody tr[data-tt-search]",
      ).length;

      location.value = "all";
      location.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;

      const sort = container.querySelector("#tt-overview-sort");
      sort.value = "oldest";
      sort.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const firstSortedName = container.querySelector(
        ".tt-attendance-list tbody tr[data-tt-search] td",
      )?.textContent;

      const exportButton = container.querySelector(
        '[data-action="tt-overview-export"]',
      );
      exportButton?.click();
      container.querySelector('[data-action="tt-refresh"]')?.click();

      currentScreen = {
        ...currentScreen,
        referenceShell: true,
        filters,
        onFiltersChange,
      };
      const referenceReady = await syncTimeTrackerReact({
        container,
        auth,
        api,
        userId,
        workspaceId,
        html: fallbackHtml,
        screen: currentScreen,
      });
      const referenceMounted = Boolean(
        container.querySelector(".ttr-overview"),
      );
      const referenceFallbackRendered = container.textContent.includes(
        "Native fallback markup",
      );
      const referenceSearch = container.querySelector("#tt-overview-search");
      setInputValue(referenceSearch, "Authorized Teammate");
      await updatePromise;
      const referenceSearchRows = container.querySelectorAll(
        ".ttr-overview .ttr-filterbar + .ttr-table-scroll tbody tr",
      ).length;
      setInputValue(referenceSearch, "");
      await updatePromise;
      const referenceLocation = container.querySelector(
        "#tt-overview-location",
      );
      referenceLocation.value = "Local Field Works";
      referenceLocation.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const referenceFilterValue = container.querySelector(
        "#tt-overview-location",
      )?.value;
      const referenceFilteredRows = container.querySelectorAll(
        ".ttr-overview .ttr-filterbar + .ttr-table-scroll tbody tr",
      ).length;
      const referenceExport = container.querySelector(
        '[data-action="tt-overview-export"]',
      );
      referenceExport?.click();

      const overflowElements = [
        ...document.querySelectorAll("body *"),
      ]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            id: element.id || "",
            className:
              typeof element.className === "string"
                ? element.className
                : element.getAttribute("class") || "",
            left: Math.round(rect.left * 10) / 10,
            right: Math.round(rect.right * 10) / 10,
            width: Math.round(rect.width * 10) / 10,
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
          };
        })
        .filter(
          (element) =>
            element.left < -1 || element.right > window.innerWidth + 1,
        )
        .slice(0, 24);
      const layout = {
        bodyWidth: document.body.scrollWidth,
        documentWidth: document.documentElement.scrollWidth,
        appWidth: document.querySelector("#app")?.scrollWidth || 0,
        viewportWidth: window.innerWidth,
        overviewWidth:
          container.querySelector(".tt-native")?.getBoundingClientRect()
            .width || 0,
        navigationVisible: Boolean(container.querySelector(".tt-navigation")),
        shellPresent: Boolean(
          document.querySelector(
            ".shell .main.aps-board-shell.aps-time-tracker-shell .main-content",
          ),
        ),
        overflowElements,
      };

      const stylesheet = document.querySelector(
        'link[data-tt-react-styles][data-tt-react-styles="ready"]',
      );
      await syncTimeTrackerReact({ container: null });

      return {
        firstReady,
        commandMounted,
        nativeFallbackRendered,
        commandFeatures,
        searchVisibleRows,
        locationFilterValue,
        locationFilteredRows,
        firstSortedName,
        actions,
        referenceReady,
        referenceMounted,
        referenceFallbackRendered,
        referenceSearchRows,
        referenceFilterValue,
        referenceFilteredRows,
        layout,
        stylesheetLoaded: Boolean(stylesheet),
        disposed: container.childElementCount === 0,
      };
    });

    if (result.layout.bodyWidth > result.layout.viewportWidth + 1) {
      console.log(
        "CP_CRM_FE_MOD_01D_MOBILE_OVERFLOW_DIAGNOSTIC " +
          JSON.stringify({ viewport: viewport.name, layout: result.layout }),
      );
    }

    assert.equal(
      result.firstReady,
      true,
      "React Overview did not become ready.",
    );
    assert.equal(
      result.commandMounted,
      true,
      "Command Overview did not mount as React.",
    );
    assert.equal(
      result.nativeFallbackRendered,
      false,
      "Overview unexpectedly rendered native HTML.",
    );
    assert.equal(
      result.commandFeatures,
      true,
      "A required Overview component is missing.",
    );
    assert.equal(
      result.searchVisibleRows,
      1,
      "Overview search did not filter the table.",
    );
    assert.equal(result.locationFilterValue, "Local Field Works");
    assert.equal(
      result.locationFilteredRows,
      1,
      "Location filter did not update React rows.",
    );
    assert.equal(
      result.firstSortedName,
      "Signed Operator",
      "Oldest-first sorting did not update row order.",
    );
    assert.ok(
      result.actions.some((item) => item.action === "tt-overview-export"),
    );
    assert.ok(result.actions.some((item) => item.action === "tt-refresh"));
    assert.equal(
      result.referenceReady,
      true,
      "Reference Overview update did not complete.",
    );
    assert.equal(
      result.referenceMounted,
      true,
      "Reference Overview did not mount as React.",
    );
    assert.equal(result.referenceFallbackRendered, false);
    assert.equal(
      result.referenceSearchRows,
      1,
      "Reference Overview search did not filter records.",
    );
    assert.equal(result.referenceFilterValue, "Local Field Works");
    assert.equal(
      result.referenceFilteredRows,
      1,
      "Reference Overview location filter did not update rows.",
    );
    assert.equal(result.layout.navigationVisible, true);
    assert.equal(
      result.layout.shellPresent,
      true,
      "TimeTracker CRM shell fixture is missing.",
    );
    assert.ok(result.layout.overviewWidth > 0);
    assert.ok(
      result.layout.bodyWidth <= result.layout.viewportWidth + 1,
      "TimeTracker Overview caused horizontal page overflow at " +
        viewport.name,
    );
    assert.equal(
      result.stylesheetLoaded,
      true,
      "TimeTracker React stylesheet did not load.",
    );
    assert.equal(
      result.disposed,
      true,
      "React host did not dispose its DOM root.",
    );
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(failedRequests, []);
    assert.deepEqual(failedResponses, []);

    evidence.push({
      viewport: viewport.name,
      dimensions: viewport.width + "x" + viewport.height,
      commandMounted: result.commandMounted,
      referenceMounted: result.referenceMounted,
      searchVisibleRows: result.searchVisibleRows,
      locationFilteredRows: result.locationFilteredRows,
      oldestFirst: result.firstSortedName,
      delegatedActions: result.actions.length,
      noHorizontalOverflow:
        result.layout.bodyWidth <= result.layout.viewportWidth + 1,
      stylesheetLoaded: result.stylesheetLoaded,
      disposed: result.disposed,
      pageErrors: pageErrors.length,
      consoleErrors: consoleErrors.length,
      failedRequests: failedRequests.length,
      failedResponses: failedResponses.length,
    });

    await page.close();
  }

  console.log(
    "CP_CRM_FE_MOD_01D_WORKER_BROWSER_PASS " +
      JSON.stringify({ origin: baseUrl.origin, viewports: evidence }),
  );
} finally {
  await browser?.close();
}
