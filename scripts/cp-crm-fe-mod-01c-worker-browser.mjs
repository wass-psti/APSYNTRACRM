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

const fixtureUrl = baseUrl.origin + "/APSYNTRACRM/__cp_crm_fe_mod_01c.html";
const fixtureHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; style-src-attr \'none\'; img-src \'self\' data:; font-src \'self\'; connect-src \'self\'; object-src \'none\'; base-uri \'self\'">' +
  '<title>TimeTracker React host acceptance</title>' +
  "</head><body><main id=\"fixture\"></main></body></html>";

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
      const workspaceId = "00000000-0000-4000-8000-000000000001";
      const auth = { isSignedIn: true, userId };
      const api = {};
      const container = document.createElement("div");
      container.id = "tt-react-test-host";
      document.querySelector("#fixture").append(container);

      let delegatedClicks = 0;
      document.addEventListener("click", (event) => {
        if (event.target.closest('[data-action="tt-clock"]')) {
          delegatedClicks += 1;
        }
      });

      const { syncTimeTrackerReact } = await import(
        "/APSYNTRACRM/frontend/time-tracker-react-host.js?v=cp-crm-fe-mod-01c-20261207"
      );
      const markup = (label) =>
        '<section class="tt-native"><div class="tt-application" data-tt-view="clock">' +
        '<button type="button" data-action="tt-clock">' +
        label +
        "</button></div></section>";

      const firstReady = await syncTimeTrackerReact({
        container,
        auth,
        api,
        userId,
        workspaceId,
        html: markup("Clock In"),
      });
      const firstLabel = container.querySelector("button")?.textContent || "";
      container.querySelector("button")?.click();

      const updateReady = await syncTimeTrackerReact({
        container,
        auth,
        api,
        userId,
        workspaceId,
        html: markup("Clock Out"),
      });
      const updatedLabel = container.querySelector("button")?.textContent || "";
      container.querySelector("button")?.click();

      const stylesheet = document.querySelector(
        'link[data-tt-react-styles][data-tt-react-styles="ready"]',
      );
      await syncTimeTrackerReact({ container: null });

      return {
        firstReady,
        updateReady,
        firstLabel,
        updatedLabel,
        delegatedClicks,
        stylesheetLoaded: Boolean(stylesheet),
        disposed: container.childElementCount === 0,
        reactRootCount: container.querySelectorAll("[data-tt-react-root]").length,
      };
    });

    assert.equal(result.firstReady, true, "Initial React host did not become ready.");
    assert.equal(result.updateReady, true, "React host update did not complete.");
    assert.equal(result.firstLabel, "Clock In");
    assert.equal(result.updatedLabel, "Clock Out");
    assert.equal(result.delegatedClicks, 2, "Native CRM event delegation was not preserved.");
    assert.equal(result.stylesheetLoaded, true, "TimeTracker React stylesheet did not load.");
    assert.equal(result.disposed, true, "React host did not dispose its DOM root.");
    assert.equal(result.reactRootCount, 0);
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(failedRequests, []);
    assert.deepEqual(failedResponses, []);

    evidence.push({
      viewport: viewport.name,
      dimensions: viewport.width + "x" + viewport.height,
      initialMount: result.firstReady,
      inPlaceUpdate: result.updateReady,
      delegatedClicks: result.delegatedClicks,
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
    "CP_CRM_FE_MOD_01C_WORKER_BROWSER_PASS " +
      JSON.stringify({ origin: baseUrl.origin, viewports: evidence }),
  );
} finally {
  await browser?.close();
}
