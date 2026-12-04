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
  '<link rel="icon" href="data:,"><title>INTRACOM Worker acceptance</title>' +
  "</head><body><main id=\"fixture\"></main></body></html>";

let browser;
const evidence = [];

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport });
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

    const result = await page.evaluate(async () => {
      const entryResponse = await fetch("/APSYNTRACRM/");
      if (!entryResponse.ok) {
        throw new Error("The deployed CRM HTML entry point could not be loaded.");
      }
      const entryHtml = await entryResponse.text();
      if (!entryHtml.includes("cp-intracom-ui-03a-20261204")) {
        throw new Error("The CRM HTML entry point does not reference the INTRACOM recovery cache key.");
      }
      const hostUrl = new URL(
        "/APSYNTRACRM/frontend/intracom-host.js?v=cp-intracom-ui-03a-20261204",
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

      // Verify that a renderer exception remains in the React error state and
      // its own retry action remounts the renderer.
      const reactRetryContainer = document.createElement("div");
      document.querySelector("#fixture").append(reactRetryContainer);
      let rendererAttempts = 0;
      const rendererUser = "cp-intracom-ui-03a-react-retry-" + innerWidth;
      const rendererAuth = { isSignedIn: true, userId: rendererUser };
      const rendererModule = {
        mountNativeIntracom(target) {
          rendererAttempts += 1;
          if (rendererAttempts === 1) {
            throw new Error("Synthetic one-time renderer failure.");
          }
          const recovered = document.createElement("p");
          recovered.textContent = "React renderer recovered";
          target.append(recovered);
          return {
            dispose() {
              recovered.remove();
            },
          };
        },
      };
      const reactRetry = createIntracomHostSync({
        native: true,
        load: async () => rendererModule,
      });
      const reactReady = await reactRetry({
        container: reactRetryContainer,
        auth: rendererAuth,
        api: {},
        userId: rendererUser,
        workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
      });
      if (reactReady !== true) {
        throw new Error("React host did not retain its recoverable error state.");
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
        "React renderer error state did not display its retry action.",
      );
      reactRetryContainer.querySelector(".ic-ui-error button").click();
      await waitFor(
        () =>
          reactRetryContainer.innerText.includes("React renderer recovered"),
        "React renderer retry did not remount the renderer.",
      );
      if (rendererAttempts !== 2) {
        throw new Error("React renderer retry did not perform exactly one retry.");
      }

      const result = {
        viewport: { width: innerWidth, height: innerHeight },
        reactRendererMounted: Boolean(document.querySelector('[data-ic-renderer="react"]')),
        internalNavigationItems: document.querySelector('[data-acceptance-scenario="clean"] .ic-portal__nav')?.querySelectorAll(".ic-portal__nav-item").length || 0,
        scenarios: mounted.map((item) => item.scenario),
        legacyDataPreserved: mounted
          .find((item) => item.scenario === "legacy")
          .text.includes("Legacy saved discussion"),
        malformedStateRecovered: mounted
          .find((item) => item.scenario === "malformed")
          .text.includes("Site survey information missing"),
        hostRetryAttempts: hostAttempts,
        reactRetryAttempts: rendererAttempts,
        stylesheetLoaded: Boolean(
          document.querySelector("link[data-ic-react-styles]")?.sheet,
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
    });

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(failedRequests, []);
    assert.deepEqual(failedResponses, []);
    assert.equal(result.legacyDataPreserved, true);
    assert.equal(result.malformedStateRecovered, true);
    assert.equal(result.hostRetryAttempts, 2);
    assert.equal(result.reactRetryAttempts, 2);
    assert.equal(result.stylesheetLoaded, true);
    assert.equal(result.reactRendererMounted, true);
    assert.equal(result.internalNavigationItems, 7);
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
