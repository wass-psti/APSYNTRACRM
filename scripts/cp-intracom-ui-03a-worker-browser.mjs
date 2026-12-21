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

const base = baseUrl.origin;
const fixtureUrl = base + "/APSYNTRACRM/__cp_intracom_worker_acceptance.html";
const fixtureHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; style-src-attr \'none\'; img-src \'self\' data: blob:; font-src \'self\'; connect-src \'self\'; worker-src \'self\'; object-src \'none\'; base-uri \'self\'">' +
  '<link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css">' +
  '<link rel="icon" href="data:,"><title>INTRACOM Worker acceptance</title>' +
  "</head><body><main id=\"fixture\"></main></body></html>";

let browser;
const evidence = [];
const viewportMatrix = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet-portrait", width: 834, height: 1112 },
  { name: "tablet-landscape", width: 1024, height: 768 },
  { name: "mobile", width: 390, height: 844 },
];

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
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
    const legacyModuleRequests = [];

    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        !message.text().startsWith("[INTRACOM]")
      ) {
        consoleErrors.push(message.text());
      }
    });
    page.on("request", (request) => {
      const url = request.url();
      if (
        url.includes("/frontend/apps/Intracom/portal.js") ||
        url.includes("/frontend/apps/Intracom/storage.js")
      ) {
        legacyModuleRequests.push(url);
      }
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

    const result = await page.evaluate(async ({ viewportName }) => {
      const entryResponse = await fetch("/APSYNTRACRM/");
      if (!entryResponse.ok) {
        throw new Error("The deployed CRM HTML entry point could not be loaded.");
      }
      const entryHtml = await entryResponse.text();
      if (!entryHtml.includes("cp-intracom-06a2-20261210-notifications")) {
        throw new Error("The CRM HTML entry point does not reference the INTRACOM recovery cache key.");
      }
      const hostUrl = new URL(
        "/APSYNTRACRM/frontend/intracom-host.js?v=cp-intracom-06a2-20261210-notifications",
        location.origin,
      ).href;
      const identityUrl = new URL(
        "/APSYNTRACRM/frontend/workspace-identity.js",
        location.origin,
      ).href;
      const [{ createIntracomHostSync }, { WORK_MANAGEMENT_WORKSPACE_ID }] =
        await Promise.all([import(hostUrl), import(identityUrl)]);

      const scenarios = [
        { name: "clean", userId: "cp-intracom-ui-02a-clean-" + innerWidth },
        {
          name: "malformed",
          userId: "cp-intracom-ui-02a-malformed-" + innerWidth,
        },
        { name: "legacy", userId: "cp-intracom-ui-02a-legacy-" + innerWidth },
      ];
      const mounted = [];

      for (const scenario of scenarios) {
        const key = "intracom-demo:v1:" + scenario.userId;
        localStorage.removeItem(key);

        if (scenario.name === "malformed") {
          localStorage.setItem(
            key,
            JSON.stringify({
              version: 1,
              threads: [null],
              notifications: [],
              nextId: 7,
              drafts: {},
              preferences: {},
            }),
          );
        }

        if (scenario.name === "legacy") {
          localStorage.setItem(
            key,
            JSON.stringify({
              version: 1,
              threads: [
                {
                  id: "0099",
                  reference: "IC-0099",
                  department: "IT",
                  type: "Issue",
                  title: "Legacy saved discussion",
                  body: "Existing discussion content must remain available.",
                  author: "demo-1",
                  status: "Open",
                  createdAt: "2026-12-03T08:00:00.000Z",
                  lastActivity: "2026-12-03T08:30:00.000Z",
                },
              ],
              notifications: [null],
              nextId: 7,
              drafts: [],
              preferences: null,
            }),
          );
        }

        const container = document.createElement("div");
        container.dataset.acceptanceScenario = scenario.name;
        document.querySelector("#fixture").append(container);

        const auth = {
          isSignedIn: true,
          userId: scenario.userId,
        };
        const sync = createIntracomHostSync({ native: false });
        const ready = await sync({
          container,
          auth,
          userId: scenario.userId,
          workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
        });

        if (ready !== true) {
          throw new Error(scenario.name + " scenario did not mount successfully.");
        }

        const heading = container.querySelector(".ic-portal__content h1");
        if (!heading || heading.textContent !== "Discussion Feed") {
          throw new Error(scenario.name + " scenario did not render the React Discussion Feed.");
        }
        if (!container.querySelector('[data-ic-renderer="react"]')) {
          throw new Error(scenario.name + " scenario did not mount the React renderer.");
        }

        if (
          scenario.name === "legacy" &&
          !container.innerText.includes("Legacy saved discussion")
        ) {
          throw new Error("Legacy persisted discussion content was not preserved.");
        }

        if (
          scenario.name === "malformed" &&
          !container.innerText.includes("Site survey information missing")
        ) {
          throw new Error("Malformed persistence did not fall back to fixtures.");
        }

        mounted.push({
          scenario: scenario.name,
          text: container.innerText,
          container,
          sync,
        });
      }

      // Verify that a failed host mount can be retried without reloading the CRM.
      const hostRetryContainer = document.createElement("div");
      document.querySelector("#fixture").append(hostRetryContainer);
      let hostAttempts = 0;
      const hostRetryUser = "cp-intracom-ui-03a-host-retry-" + innerWidth;
      const hostRetryAuth = { isSignedIn: true, userId: hostRetryUser };
      const hostRetry = createIntracomHostSync({
        native: false,
        load: async () => ({ mountIntracom() {} }),
        mount: async ({ container }) => {
          hostAttempts += 1;
          if (hostAttempts === 1) {
            throw new Error("Synthetic one-time host failure.");
          }
          const recovered = document.createElement("p");
          recovered.textContent = "Host retry recovered";
          container.replaceChildren(recovered);
          return {
            ready: Promise.resolve(true),
            dispose() {
              recovered.remove();
            },
          };
        },
      });

      const firstAttempt = await hostRetry({
        container: hostRetryContainer,
        auth: hostRetryAuth,
        userId: hostRetryUser,
        workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
      });
      const hostRetryButton = hostRetryContainer.querySelector("[data-ic-retry]");
      if (
        firstAttempt !== false ||
        !hostRetryButton ||
        hostRetryContainer.dataset.icErrorStage !== "react-host"
      ) {
        throw new Error("Host failure did not expose a stage-specific retry action.");
      }
      hostRetryButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (
        hostAttempts !== 2 ||
        !hostRetryContainer.innerText.includes("Host retry recovered")
      ) {
        throw new Error("Host retry did not recover the failed mount.");
      }

      // Verify a native repository failure is rendered by React and that the
      // component retry performs a fresh signed repository read.
      const reactRetryContainer = document.createElement("div");
      document.querySelector("#fixture").append(reactRetryContainer);
      let directoryAttempts = 0;
      const feedReads = [];
      let heldFeedRead;
      let releaseFeedRead;
      const rendererUser = "00000000-0000-4000-8000-000000000031";
      const rendererAuth = { isSignedIn: true, userId: rendererUser };
      const rendererApi = {
        async rpc(name, args) {
          if (name === "intracom_directory_v1") {
            directoryAttempts += 1;
            if (directoryAttempts === 1) {
              throw new Error("Synthetic one-time native directory failure.");
            }
            return {
              contract: "intracom-directory-v1",
              workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
              actor: {
                id: rendererUser,
                name: "Fixture Native",
                departmentId: "ENG",
                company: "WASS",
              },
              departments: [
                {
                  id: "ENG",
                  name: "Engineering",
                  parentId: null,
                  canPost: true,
                  canModerate: true,
                },
              ],
              people: [
                {
                  id: rendererUser,
                  name: "Fixture Native",
                  departmentId: "ENG",
                  company: "WASS",
                  office: null,
                  eligibleDepartments: ["ENG"],
                  hrReadable: false,
                },
              ],
              canReport: true,
              officeAvailable: false,
            };
          }
          if (name === "intracom_list_v1") {
            if (args.p_filter.notificationInbox) {
              return {
                contract: "intracom-list-v1",
                workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
                notifications: [],
                unreadCount: 0,
                totalCount: 0,
                hasMore: false,
                nextCursor: null,
              };
            }
            feedReads.push(args.p_filter);
            if (args.p_filter.ownerId === rendererUser && heldFeedRead) {
              await heldFeedRead;
            }
            return {
              contract: "intracom-list-v1",
              workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
              items: [],
              nextCursor: null,
            };
          }
          throw new Error("Unexpected native retry RPC: " + name);
        },
      };
      const reactRetry = createIntracomHostSync({ native: true });
      const reactReady = await reactRetry({
        container: reactRetryContainer,
        auth: rendererAuth,
        api: rendererApi,
        userId: rendererUser,
        workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
      });
      if (reactReady !== true) {
        throw new Error("React native host did not settle its recoverable repository error.");
      }

      const waitFor = async (condition, message) => {
        const started = Date.now();
        while (Date.now() - started < 10000) {
          if (condition()) return;
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        throw new Error(message);
      };

      await waitFor(
        () => reactRetryContainer.querySelector(".ic-ui-error button"),
        "Native repository error state did not display its retry action.",
      );
      reactRetryContainer.querySelector(".ic-ui-error button").click();
      await waitFor(
        () =>
          reactRetryContainer.querySelector(
            '.ic-portal[data-ic-renderer="react-native"]',
          ),
        "Native React portal did not recover after repository retry.",
      );
      if (directoryAttempts !== 2) {
        throw new Error("Native repository retry did not perform exactly one retry.");
      }

      // Reproduce production latency with a held read. Only the last clicked
      // view should load next, using its own established backend filter.
      await waitFor(() => feedReads.length > 0, "Initial native feed did not load.");
      const nativeFeedButton = (label) =>
        Array.from(reactRetryContainer.querySelectorAll(".ic-ui-section-nav__item"))
          .find((button) => button.textContent.trim() === label);
      await waitFor(
        () => nativeFeedButton("Assigned to Me"),
        "The signed feed navigation did not render.",
      );
      const readsBeforeSwitch = feedReads.length;
      heldFeedRead = new Promise((resolve) => { releaseFeedRead = resolve; });
      nativeFeedButton("Assigned to Me").click();
      await waitFor(
        () => feedReads.length === readsBeforeSwitch + 1 &&
          nativeFeedButton("Assigned to Me")?.getAttribute("aria-current") === "page",
        "The first scoped discussion read did not start.",
      );
      nativeFeedButton("My Department").click();
      nativeFeedButton("All Departments").click();
      if (feedReads.length !== readsBeforeSwitch + 1) {
        throw new Error("A feed click started a second read while one was in flight.");
      }
      releaseFeedRead();
      await waitFor(
        () => feedReads.length === readsBeforeSwitch + 2 &&
          nativeFeedButton("All Departments")?.getAttribute("aria-current") === "page",
        "The last feed choice was dropped while the previous read was loading.",
      );
      if (feedReads.at(-2).ownerId !== rendererUser ||
          feedReads.at(-1).groupOnly !== true ||
          "ownerId" in feedReads.at(-1) || "departmentId" in feedReads.at(-1)) {
        throw new Error("The queued feed choice used the wrong discussion query.");
      }

      const cleanContainer = mounted.find(
        (item) => item.scenario === "clean",
      ).container;
      const portalRoot = cleanContainer.querySelector(".ic-react-root");
      const portal = cleanContainer.querySelector(".ic-portal");
      const internalNav = cleanContainer.querySelector(".ic-portal__nav");
      const internalNavItems = Array.from(
        internalNav?.querySelectorAll(".ic-portal__nav-item") || [],
      );
      let internalNavigationItemsReachable =
        Boolean(internalNav) && internalNavItems.length === 7;

      for (const item of internalNavItems) {
        item.scrollIntoView({ block: "nearest", inline: "nearest" });
        await new Promise((resolve) => requestAnimationFrame(resolve));

        const navBounds = internalNav.getBoundingClientRect();
        const itemBounds = item.getBoundingClientRect();
        if (
          itemBounds.left < navBounds.left - 1 ||
          itemBounds.right > navBounds.right + 1 ||
          itemBounds.top < navBounds.top - 1 ||
          itemBounds.bottom > navBounds.bottom + 1
        ) {
          internalNavigationItemsReachable = false;
        }
      }

      const expectedFeedViews = [
        "All Departments",
        "My Department",
        "Assigned to Me",
        "Following",
        "Closed",
      ];
      const feedViewItems = Array.from(
        cleanContainer.querySelectorAll(".ic-ui-section-nav__item"),
      );
      const discussionFeedViews = feedViewItems.map((item) =>
        item.textContent.trim(),
      );
      let discussionFeedViewsFunctional =
        discussionFeedViews.length === expectedFeedViews.length &&
        expectedFeedViews.every((label) => discussionFeedViews.includes(label));

      for (const label of expectedFeedViews) {
        const item = Array.from(
          cleanContainer.querySelectorAll(".ic-ui-section-nav__item"),
        ).find((button) => button.textContent.trim() === label);

        if (!item) {
          discussionFeedViewsFunctional = false;
          continue;
        }

        item.click();
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const activeItem = cleanContainer.querySelector(
          '.ic-ui-section-nav__item[aria-current="page"]',
        );
        if (activeItem?.textContent.trim() !== label) {
          discussionFeedViewsFunctional = false;
        }
      }

      const metricCards = Array.from(
        cleanContainer.querySelectorAll(".ic-metric-card"),
      );
      const filterForm = cleanContainer.querySelector(
        '[data-ic-form="filter"]',
      );
      const filterControls = Array.from(
        filterForm?.querySelectorAll("input, select") || [],
      );
      const threadCards = Array.from(
        cleanContainer.querySelectorAll(".ic-thread-card"),
      );
      const content = cleanContainer.querySelector(".ic-portal__content");
      const contentBounds = content?.getBoundingClientRect();
      const filterBounds = filterForm?.getBoundingClientRect();
      const fitsWithin = (element, bounds) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.left >= bounds.left - 1 &&
          rect.right <= bounds.right + 1
        );
      };
      const metricCardsFit =
        Boolean(contentBounds) &&
        metricCards.length === 4 &&
        metricCards.every((card) => fitsWithin(card, contentBounds));
      const filterControlsFit =
        Boolean(filterBounds) &&
        filterControls.length >= 9 &&
        filterControls.every((control) => fitsWithin(control, filterBounds));
      const filterControlGeometry = {
        form: filterBounds
          ? {
              left: Math.round(filterBounds.left * 100) / 100,
              right: Math.round(filterBounds.right * 100) / 100,
              width: Math.round(filterBounds.width * 100) / 100,
            }
          : null,
        controls: filterControls.map((control) => {
          const rect = control.getBoundingClientRect();
          return {
            id: control.id || control.name,
            left: Math.round(rect.left * 100) / 100,
            right: Math.round(rect.right * 100) / 100,
            width: Math.round(rect.width * 100) / 100,
          };
        }),
      };
      const threadCardsFit =
        Boolean(contentBounds) &&
        threadCards.length > 0 &&
        threadCards.every((card) => fitsWithin(card, contentBounds));

      const layoutColumnCount = portal
        ? getComputedStyle(portal).gridTemplateColumns.trim().split(/\s+/).length
        : 0;
      const expectedLayoutColumnCount = innerWidth <= 980 ? 1 : 2;
      const layoutMatchesViewport =
        layoutColumnCount === expectedLayoutColumnCount;
      const navOverflowX = internalNav
        ? getComputedStyle(internalNav).overflowX
        : "";
      const responsiveNavigationModeVerified =
        innerWidth <= 980
          ? navOverflowX === "auto"
          : navOverflowX === "visible";

      const previousTheme = document.documentElement.getAttribute(
        "data-aps-monday-theme",
      );
      document.documentElement.setAttribute("data-aps-monday-theme", "light");
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const lightTheme = {
        colorScheme: getComputedStyle(portalRoot).colorScheme,
        background: getComputedStyle(portal).backgroundColor,
        foreground: getComputedStyle(portal).color,
      };
      document.documentElement.setAttribute("data-aps-monday-theme", "dark");
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const darkTheme = {
        colorScheme: getComputedStyle(portalRoot).colorScheme,
        background: getComputedStyle(portal).backgroundColor,
        foreground: getComputedStyle(portal).color,
      };
      if (previousTheme === null) {
        document.documentElement.removeAttribute("data-aps-monday-theme");
      } else {
        document.documentElement.setAttribute(
          "data-aps-monday-theme",
          previousTheme,
        );
      }
      const themeRenderingVerified =
        lightTheme.colorScheme === "light" &&
        darkTheme.colorScheme === "dark" &&
        lightTheme.background !== darkTheme.background &&
        lightTheme.foreground !== darkTheme.foreground;

      const result = {
        viewportName,
        viewport: { width: innerWidth, height: innerHeight },
        reactRendererMounted: Boolean(
          cleanContainer.querySelector('[data-ic-renderer="react"]'),
        ),
        internalNavigationItems: internalNavItems.length,
        internalNavigationItemsReachable,
        discussionFeedViews,
        discussionFeedViewsFunctional,
        metricCards: metricCards.length,
        metricCardsFit,
        filterControls: filterControls.length,
        filterControlsFit,
        filterControlGeometry,
        threadCards: threadCards.length,
        threadCardsFit,
        layoutColumnCount,
        layoutMatchesViewport,
        responsiveNavigationModeVerified,
        lightTheme,
        darkTheme,
        themeRenderingVerified,
        scenarios: mounted.map((item) => item.scenario),
        legacyDataPreserved: mounted
          .find((item) => item.scenario === "legacy")
          .text.includes("Legacy saved discussion"),
        malformedStateRecovered: mounted
          .find((item) => item.scenario === "malformed")
          .text.includes("Site survey information missing"),
        hostRetryAttempts: hostAttempts,
        nativeRepositoryRetryAttempts: directoryAttempts,
        stylesheetLoaded: Boolean(
          document.querySelector("link[data-ic-react-styles]")?.sheet,
        ),
        globalStylesheetLoaded: Boolean(
          document.querySelector('link[href*="apsyntra-styles.bundle.css"]')
            ?.sheet,
        ),
        entryCacheKeyVerified: true,
        pageOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      };

      for (const item of mounted) {
        item.sync({ container: null });
        item.container.remove();
      }
      hostRetry({ container: null });
      reactRetry({ container: null });
      hostRetryContainer.remove();
      reactRetryContainer.remove();

      return result;
    }, { viewportName: viewport.name });

    console.log(
      "CP_INTRACOM_UI_03A_VIEWPORT_DIAGNOSTIC " + JSON.stringify(result),
    );
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(failedRequests, []);
    assert.deepEqual(failedResponses, []);
    assert.equal(result.legacyDataPreserved, true);
    assert.equal(result.malformedStateRecovered, true);
    assert.equal(result.hostRetryAttempts, 2);
    assert.equal(result.nativeRepositoryRetryAttempts, 2);
    assert.equal(result.stylesheetLoaded, true);
    assert.equal(result.globalStylesheetLoaded, true);
    assert.equal(result.reactRendererMounted, true);
    assert.equal(result.internalNavigationItems, 7);
    assert.equal(result.internalNavigationItemsReachable, true);
    assert.deepEqual(result.discussionFeedViews, [
      "All Departments",
      "My Department",
      "Assigned to Me",
      "Following",
      "Closed",
    ]);
    assert.equal(result.discussionFeedViewsFunctional, true);
    assert.equal(result.metricCards, 4);
    assert.equal(result.metricCardsFit, true);
    assert.ok(result.filterControls >= 9);
    assert.equal(result.filterControlsFit, true);
    assert.ok(result.threadCards > 0);
    assert.equal(result.threadCardsFit, true);
    assert.equal(result.layoutMatchesViewport, true);
    assert.equal(result.responsiveNavigationModeVerified, true);
    assert.equal(result.themeRenderingVerified, true);
    assert.deepEqual(legacyModuleRequests, []);
    assert.equal(result.entryCacheKeyVerified, true);
    assert.equal(result.pageOverflow, false);

    evidence.push({ ...result, legacyModuleRequests });
    await page.close();
  }

  console.log("CP_INTRACOM_UI_03A_WORKER_BROWSER_PASS " + JSON.stringify(evidence));
} finally {
  await browser?.close();
}
