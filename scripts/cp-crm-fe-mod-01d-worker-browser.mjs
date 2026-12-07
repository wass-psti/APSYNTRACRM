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
  '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; style-src-attr \'none\'; img-src \'self\' data:; font-src \'self\'; connect-src \'self\'; object-src \'none\'; base-uri \'self\'">' +
  '<link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css?v=cp-crm-fe-mod-01d-20261207">' +
  '<title>TimeTracker React Overview acceptance</title>' +
  "</head><body><main id=\"app\"><div id=\"fixture\"></div></main></body></html>";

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
        { id: teammateId, display_name: "Authorized Teammate", status: "active" },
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

      const { syncTimeTrackerReact } = await import(
        "/APSYNTRACRM/frontend/time-tracker-react-host.js?v=cp-crm-fe-mod-01d-20261207"
      );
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
      const commandMounted = Boolean(container.querySelector(".tt-overview-command"));
      const banner = container.querySelector('[data-tt-banner="overview"]');
      const bannerImages = [...(banner?.querySelectorAll("img") || [])];
      const bannerArtLoaded = (
        await Promise.all(
          bannerImages.map((image) =>
            image.decode().then(
              () => image.naturalWidth > 0,
              () => false,
            ),
          ),
        )
      ).every(Boolean);
      const nativeFallbackRendered = container.textContent.includes("Native fallback markup");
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
      const locationFilterValue = container.querySelector("#tt-overview-location")?.value;
      const locationFilteredRows = container.querySelectorAll(
        ".tt-attendance-list tbody tr[data-tt-search]",
      ).length;

      location.value = "all";
      location.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;

      const department = container.querySelector("#tt-overview-department");
      department.value = "Information Technology";
      department.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const departmentFilterValue = container.querySelector(
        "#tt-overview-department",
      )?.value;
      const departmentFilteredRows = container.querySelectorAll(
        ".tt-attendance-list tbody tr[data-tt-search]",
      ).length;

      department.value = "all";
      department.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;

      const status = container.querySelector("#tt-overview-status");
      status.value = "Active";
      status.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const statusFilterValue = container.querySelector("#tt-overview-status")?.value;
      const statusFilteredRows = container.querySelectorAll(
        ".tt-attendance-list tbody tr[data-tt-search]",
      ).length;

      status.value = "all";
      status.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;

      const sort = container.querySelector("#tt-overview-sort");
      sort.value = "oldest";
      sort.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const firstSortedName = container.querySelector(
        ".tt-attendance-list tbody tr[data-tt-search] td",
      )?.textContent;

      const exportButton = container.querySelector('[data-action="tt-overview-export"]');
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
      const referenceMounted = Boolean(container.querySelector(".ttr-overview"));
      const referenceFallbackRendered = container.textContent.includes("Native fallback markup");
      const referenceSearch = container.querySelector("#tt-overview-search");
      setInputValue(referenceSearch, "Authorized Teammate");
      await updatePromise;
      const referenceSearchRows = container.querySelectorAll(
        ".ttr-overview .ttr-filterbar + .ttr-table-scroll tbody tr",
      ).length;
      setInputValue(referenceSearch, "");
      await updatePromise;
      const referenceLocation = container.querySelector("#tt-overview-location");
      referenceLocation.value = "Local Field Works";
      referenceLocation.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const referenceFilterValue = container.querySelector("#tt-overview-location")?.value;
      const referenceFilteredRows = container.querySelectorAll(
        ".ttr-overview .ttr-filterbar + .ttr-table-scroll tbody tr",
      ).length;
      referenceLocation.value = "all";
      referenceLocation.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;

      const referenceDepartment = container.querySelector("#tt-overview-department");
      referenceDepartment.value = "Information Technology";
      referenceDepartment.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const referenceDepartmentValue = container.querySelector(
        "#tt-overview-department",
      )?.value;
      const referenceDepartmentRows = container.querySelectorAll(
        ".ttr-overview .ttr-filterbar + .ttr-table-scroll tbody tr",
      ).length;

      referenceDepartment.value = "all";
      referenceDepartment.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;

      const referenceStatus = container.querySelector("#tt-overview-status");
      referenceStatus.value = "Active";
      referenceStatus.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const referenceStatusValue = container.querySelector("#tt-overview-status")?.value;
      const referenceStatusRows = container.querySelectorAll(
        ".ttr-overview .ttr-filterbar + .ttr-table-scroll tbody tr",
      ).length;

      referenceStatus.value = "all";
      referenceStatus.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;

      const referenceSort = container.querySelector("#tt-overview-sort");
      referenceSort.value = "oldest";
      referenceSort.dispatchEvent(new Event("change", { bubbles: true }));
      await updatePromise;
      const referenceOldestName = container.querySelector(
        ".ttr-overview .ttr-filterbar + .ttr-table-scroll tbody tr td",
      )?.textContent;

      const referenceExport = container.querySelector('[data-action="tt-overview-export"]');
      referenceExport?.click();

      const layout = {
        bodyWidth: document.body.scrollWidth,
        viewportWidth: window.innerWidth,
        overviewWidth: container.querySelector(".tt-native")?.getBoundingClientRect().width || 0,
        navigationVisible: Boolean(container.querySelector(".tt-navigation")),
      };

      const nativeClockHtml =
        '<section class="tt-native"><p>Native Clock fallback</p></section>';
      const clockFallbackReady = await syncTimeTrackerReact({
        container,
        auth,
        api,
        userId,
        workspaceId,
        html: nativeClockHtml,
        screen: null,
      });
      const clockFallbackRendered = container.textContent.includes(
        "Native Clock fallback",
      );
      const clockFallbackMounted = Boolean(
        container.querySelector(".tt-react-host .tt-native"),
      );

      const stylesheet = document.querySelector(
        'link[data-tt-react-styles][data-tt-react-styles="ready"]',
      );
      await syncTimeTrackerReact({ container: null });

      return {
        firstReady,
        commandMounted,
        bannerVisible: Boolean(banner),
        bannerArtLoaded,
        nativeFallbackRendered,
        commandFeatures,
        searchVisibleRows,
        locationFilterValue,
        locationFilteredRows,
        departmentFilterValue,
        departmentFilteredRows,
        statusFilterValue,
        statusFilteredRows,
        firstSortedName,
        actions,
        referenceReady,
        referenceMounted,
        referenceFallbackRendered,
        referenceSearchRows,
        referenceFilterValue,
        referenceFilteredRows,
        referenceDepartmentValue,
        referenceDepartmentRows,
        referenceStatusValue,
        referenceStatusRows,
        referenceOldestName,
        layout,
        clockFallbackReady,
        clockFallbackRendered,
        clockFallbackMounted,
        stylesheetLoaded: Boolean(stylesheet),
        disposed: container.childElementCount === 0,
      };
    });

    assert.equal(result.firstReady, true, "React Overview did not become ready.");
    assert.equal(result.commandMounted, true, "Command Overview did not mount as React.");
    assert.equal(result.bannerVisible, true, "React Overview page banner is missing.");
    assert.equal(result.bannerArtLoaded, true, "React Overview banner artwork did not load.");
    assert.equal(result.nativeFallbackRendered, false, "Overview unexpectedly rendered native HTML.");
    assert.equal(result.commandFeatures, true, "A required Overview component is missing.");
    assert.equal(result.searchVisibleRows, 1, "Overview search did not filter the table.");
    assert.equal(result.locationFilterValue, "Local Field Works");
    assert.equal(result.locationFilteredRows, 1, "Location filter did not update React rows.");
    assert.equal(result.departmentFilterValue, "Information Technology");
    assert.equal(result.departmentFilteredRows, 1, "Department filter did not update React rows.");
    assert.equal(result.statusFilterValue, "Active");
    assert.equal(result.statusFilteredRows, 1, "Status filter did not update React rows.");
    assert.equal(result.firstSortedName, "Signed Operator", "Oldest-first sorting did not update row order.");
    assert.ok(result.actions.some((item) => item.action === "tt-overview-export"));
    assert.ok(result.actions.some((item) => item.action === "tt-refresh"));
    assert.equal(result.referenceReady, true, "Reference Overview update did not complete.");
    assert.equal(result.referenceMounted, true, "Reference Overview did not mount as React.");
    assert.equal(result.referenceFallbackRendered, false);
    assert.equal(result.referenceSearchRows, 1, "Reference Overview search did not filter records.");
    assert.equal(result.referenceFilterValue, "Local Field Works");
    assert.equal(result.referenceFilteredRows, 1, "Reference Overview location filter did not update rows.");
    assert.equal(result.referenceDepartmentValue, "Information Technology");
    assert.equal(result.referenceDepartmentRows, 1, "Reference Overview department filter did not update rows.");
    assert.equal(result.referenceStatusValue, "Active");
    assert.equal(result.referenceStatusRows, 1, "Reference Overview status filter did not update rows.");
    assert.ok(result.referenceOldestName.includes("Signed Operator"), "Reference Overview sorting did not update row order.");
    assert.equal(result.clockFallbackReady, true, "Native Clock fallback did not update the React root.");
    assert.equal(result.clockFallbackRendered, true, "Native Clock markup was not preserved.");
    assert.equal(result.clockFallbackMounted, true, "Native Clock fallback was not mounted inside the React host.");
    assert.equal(result.layout.navigationVisible, true);
    assert.ok(result.layout.overviewWidth > 0);
    assert.ok(
      result.layout.bodyWidth <= result.layout.viewportWidth + 1,
      "TimeTracker Overview caused horizontal page overflow at " + viewport.name,
    );
    assert.equal(result.stylesheetLoaded, true, "TimeTracker React stylesheet did not load.");
    assert.equal(result.disposed, true, "React host did not dispose its DOM root.");
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(failedRequests, []);
    assert.deepEqual(failedResponses, []);

    evidence.push({
      viewport: viewport.name,
      dimensions: viewport.width + "x" + viewport.height,
      commandMounted: result.commandMounted,
      bannerArtLoaded: result.bannerArtLoaded,
      referenceMounted: result.referenceMounted,
      searchVisibleRows: result.searchVisibleRows,
      locationFilteredRows: result.locationFilteredRows,
      departmentFilteredRows: result.departmentFilteredRows,
      statusFilteredRows: result.statusFilteredRows,
      oldestFirst: result.firstSortedName,
      referenceDepartmentRows: result.referenceDepartmentRows,
      referenceStatusRows: result.referenceStatusRows,
      referenceOldestFirst: result.referenceOldestName,
      clockFallbackRendered: result.clockFallbackRendered,
      delegatedActions: result.actions.length,
      noHorizontalOverflow: result.layout.bodyWidth <= result.layout.viewportWidth + 1,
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
