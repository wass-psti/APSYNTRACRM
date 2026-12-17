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

const fixtureUrl = baseUrl.origin + "/APSYNTRACRM/__cp_intracom_ui_04a.html";
const fixtureHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; style-src-attr \'none\'; img-src \'self\' data: blob:; font-src \'self\'; connect-src \'self\'; worker-src \'self\'; object-src \'none\'; base-uri \'self\'">' +
  '<link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css">' +
  '<link rel="icon" href="data:,"><title>INTRACOM UI 04A acceptance</title>' +
  "</head><body><main id=\"fixture\"></main></body></html>";

const viewportMatrix = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet-portrait", width: 834, height: 1112 },
  { name: "tablet-landscape", width: 1024, height: 768 },
  { name: "mobile", width: 390, height: 844 },
];

let browser;
const results = [];

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  for (const viewport of viewportMatrix) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      // The hosted CRM is exercised alongside animated global application styles.
      // Honor reduced motion so decorative transitions cannot keep an actionable
      // control in Playwright's "stable" wait state during the acceptance run.
      reducedMotion: "reduce",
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

    const mounted = await page.evaluate(async ({ viewportName }) => {
      const entryResponse = await fetch("/APSYNTRACRM/");
      if (!entryResponse.ok) {
        throw new Error("The deployed CRM HTML entry point could not be loaded.");
      }
      const entryHtml = await entryResponse.text();
      if (!entryHtml.includes("cp-intracom-06a2-20261210-notifications")) {
        throw new Error("The CRM entry point does not reference the UI 04A cache key.");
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

      const accountId = "cp-intracom-ui-04a-" + viewportName;
      localStorage.removeItem("intracom-demo:v1:" + accountId);

      const container = document.createElement("div");
      container.dataset.acceptanceScenario = "detail";
      document.querySelector("#fixture").append(container);

      const auth = { isSignedIn: true, userId: accountId };
      const sync = createIntracomHostSync({ native: false });
      const ready = await sync({
        container,
        auth,
        userId: accountId,
        workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
      });

      if (ready !== true) {
        throw new Error("The React demo portal did not mount.");
      }
      if (!container.querySelector('[data-ic-renderer="react"]')) {
        throw new Error("The React renderer marker is missing.");
      }
      if (!container.querySelector(".ic-portal")) {
        throw new Error("The INTRACOM portal shell is missing.");
      }

      return { accountId };
    }, { viewportName: viewport.name });

    const container = page.locator('[data-acceptance-scenario="detail"]');
    await page.evaluate(() => document.fonts.ready);
    await container.locator(".ic-thread-card__title").first().waitFor();

    const navIcons = container.locator(".ic-portal__nav-icon svg.ic-lucide-icon");
    assert.equal(await navIcons.count(), 7, "All seven portal navigation icons render as Lucide SVGs.");

    await container
      .locator('button[aria-label="IC-0001 · Site survey information missing"]')
      .click();
    await container.locator(".ic-activity-timeline").waitFor();
    await page.getByRole("heading", { name: "Site survey information missing" }).waitFor();

    assert.equal(
      await container.locator(".ic-timeline-item[data-kind='Published']").count(),
      1,
      "The original published post appears in the timeline.",
    );
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "Sample request for site photos.",
      ),
      "The original post body is visible in the activity timeline.",
    );
    assert.ok(
      await container.locator(".ic-timeline-item__header time").count() >= 1,
      "Timeline events display date and time.",
    );
    assert.ok(
      await container.locator(".ic-thread-overview-grid").isVisible(),
      "Thread overview metadata is visible.",
    );
    assert.ok(
      await container.locator(".ic-reply-composer").isVisible(),
      "An active thread exposes the reply composer.",
    );

    // A draft remains in the active React session when the user returns to the feed.
    await page.locator("#ic-reply-body").fill("Unsaved CP-INTRACOM UI 04A draft.");
    await page.getByRole("button", { name: "Back to discussion feed" }).click();
    await container
      .locator('button[aria-label="IC-0001 · Site survey information missing"]')
      .click();
    assert.equal(
      await page.locator("#ic-reply-body").inputValue(),
      "Unsaved CP-INTRACOM UI 04A draft.",
      "Reply drafts survive navigation away from and back to the same thread.",
    );

    await page.locator("#ic-reply-body").fill("First CP-INTRACOM UI 04A reply.");
    await page.locator("#ic-reply-mention").selectOption("demo-1");
    await page.locator("#ic-reply-attachment").fill("survey-photo-reference.png");
    await page.getByRole("button", { name: "Post reply" }).click();

    await container.locator(".ic-timeline-item[data-kind='Reply']").first().waitFor();
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "First CP-INTRACOM UI 04A reply.",
      ),
      "A posted reply appears in the chronological timeline.",
    );
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "survey-photo-reference.png",
      ),
      "The demo attachment reference remains visible.",
    );
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "Demo Sales",
      ),
      "The selected demo mention is displayed.",
    );
    assert.equal(
      await page.locator("#ic-reply-body").inputValue(),
      "",
      "A successfully posted reply clears the composer.",
    );
    assert.ok(
      (await container.innerText()).includes(
        "Reply posted in this synthetic demo session.",
      ),
      "The UI clearly identifies the reply as synthetic demo activity.",
    );

    await page.getByRole("button", { name: "Quote reply" }).first().click();
    assert.ok(
      await page.locator("#ic-reply-quote").inputValue(),
      "The quote action selects the referenced reply in the composer.",
    );
    await page.locator("#ic-reply-body").fill("Second CP-INTRACOM UI 04A reply.");
    await page.getByRole("button", { name: "Post reply" }).click();
    assert.equal(
      await container.locator(".ic-timeline-item[data-kind='Reply']").count(),
      2,
      "Multiple replies render as separate timeline entries.",
    );
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "First CP-INTRACOM UI 04A reply.",
      ),
      "Quoted reply content remains available in the thread history.",
    );

    await page
      .locator("#ic-edit-body")
      .fill("Updated CP-INTRACOM UI 04A description snapshot.");
    await page.getByRole("button", { name: "Save revision" }).click();
    const timelineText = await container.locator(".ic-activity-timeline").innerText();
    assert.ok(
      timelineText.includes("Sample request for site photos."),
      "The published timeline entry retains the original description after an edit.",
    );
    assert.ok(
      (await container.locator(".ic-thread-current-description").innerText()).includes(
        "Updated CP-INTRACOM UI 04A description snapshot.",
      ),
      "The current revised description is shown separately from the original post.",
    );
    assert.ok(
      timelineText.includes("Edited"),
      "The description revision remains represented in the activity timeline.",
    );

    // Existing follow, mute, pin and workflow update actions remain usable.
    await page.getByRole("button", { name: "Follow" }).click();
    await page.getByRole("button", { name: "Unfollow" }).waitFor();
    await page.getByRole("button", { name: "Mute" }).click();
    await page.getByRole("button", { name: "Unmute" }).waitFor();
    await page.getByRole("button", { name: "Pin thread" }).click();
    await page.getByRole("button", { name: "Unpin thread" }).waitFor();

    await page.locator("#ic-update-status").selectOption("In Progress");
    await page.locator("#ic-update-owner").selectOption("demo-2");
    await page.getByRole("button", { name: "Save progress" }).click();
    assert.ok(
      (await container.locator(".ic-detail-meta").innerText()).includes("In Progress"),
      "The existing progress update workflow remains functional.",
    );

    await page.locator("#ic-request-close-outcome").selectOption("Resolved");
    await page
      .locator("#ic-request-close-summary")
      .fill("Request closure after the acceptance workflow is complete.");
    await page.getByRole("button", { name: "Request closure" }).click();
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "Closure requested",
      ),
      "The existing request-closure action appears in the activity timeline.",
    );

    await page.locator("#ic-close-outcome").selectOption("Resolved");
    await page
      .locator("#ic-close-summary")
      .fill("CP-INTRACOM-UI-04A browser acceptance resolution.");
    await page.locator("#ic-close-credited").selectOption("demo-2");
    await page.getByRole("button", { name: "Close thread" }).click();
    assert.ok(
      (await container.locator(".ic-detail-meta").innerText()).includes("Closed"),
      "The existing close workflow updates the thread status.",
    );
    assert.equal(
      await page.locator("#ic-reply-body").count(),
      0,
      "Closed discussions do not expose a reply composer.",
    );
    assert.ok(
      await page.locator("#ic-request-reopen-reason").isVisible(),
      "Closed discussions expose the request-reopening workflow.",
    );
    assert.ok(
      await page.locator("#ic-reopen-reason").isVisible(),
      "Closed discussions expose the reopen workflow.",
    );

    await page
      .locator("#ic-request-reopen-reason")
      .fill("Additional site evidence was received.");
    await page.getByRole("button", { name: "Request reopening" }).click();
    await page.locator("#ic-reopen-reason").fill("The new evidence confirms further work is required.");
    await page.locator("#ic-reopen-owner").selectOption("demo-2");
    await page.getByRole("button", { name: "Reopen thread" }).click();

    assert.ok(
      (await container.locator(".ic-detail-meta").innerText()).includes("Open"),
      "The existing reopen workflow restores the active thread.",
    );
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "Reopened",
      ),
      "The reopening event remains in the chronological activity timeline.",
    );
    assert.ok(
      await page.locator("#ic-reply-body").isVisible(),
      "The reply composer returns after reopening.",
    );

    await page
      .locator("#ic-transfer-department")
      .selectOption("Engineering & Technical Services");
    await page.locator("#ic-transfer-owner").selectOption("demo-2");
    await page.getByRole("button", { name: "Transfer thread" }).click();
    assert.ok(
      (await container.locator(".ic-thread-detail-summary").innerText()).includes(
        "Engineering & Technical Services",
      ),
      "The existing department-transfer action updates the owning workspace.",
    );
    assert.ok(
      (await container.locator(".ic-activity-timeline").innerText()).includes(
        "Transferred",
      ),
      "The transfer event is retained in the activity timeline.",
    );

    const layout = await container.evaluate((root) => {
      const portal = root.querySelector(".ic-portal");
      const content = root.querySelector(".ic-portal__content");
      const detail = root.querySelector(".ic-detail-layout");
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        portalWidth: portal.clientWidth,
        portalScrollWidth: portal.scrollWidth,
        contentWidth: content.clientWidth,
        contentScrollWidth: content.scrollWidth,
        detailWidth: detail.clientWidth,
        detailScrollWidth: detail.scrollWidth,
      };
    });
    assert.ok(
      layout.portalScrollWidth <= layout.portalWidth + 1,
      "The portal shell has no horizontal overflow: " + JSON.stringify(layout),
    );
    assert.ok(
      layout.contentScrollWidth <= layout.contentWidth + 1,
      "The portal content has no horizontal overflow: " + JSON.stringify(layout),
    );
    assert.ok(
      layout.detailScrollWidth <= layout.detailWidth + 1,
      "The thread detail layout has no horizontal overflow: " + JSON.stringify(layout),
    );
    assert.ok(
      layout.documentWidth <= layout.viewportWidth + 1,
      "The page has no horizontal overflow: " + JSON.stringify(layout),
    );

    assert.deepEqual(pageErrors, [], "No uncaught browser errors.");
    assert.deepEqual(consoleErrors, [], "No browser console errors.");
    assert.deepEqual(failedRequests, [], "No failed browser requests.");
    assert.deepEqual(failedResponses, [], "No failed first-party asset responses.");

    results.push({
      viewport: viewport.name,
      dimensions: viewport.width + "x" + viewport.height,
      navigationIcons: await navIcons.count(),
      replyTimelineEntries: 2,
      replyDraftPreserved: true,
      quoteAndMention: true,
      progressCloseReopen: true,
      horizontalOverflow: false,
      pageErrors: pageErrors.length,
      consoleErrors: consoleErrors.length,
      failedRequests: failedRequests.length,
    });

    await page.close();
  }

  console.log(
    JSON.stringify({
      acceptance: "CP_INTRACOM_UI_04A_WORKER_BROWSER_PASS",
      origin: baseUrl.origin,
      renderer: "React",
      persistence: "synthetic demo only",
      iconSystem: "Lucide inline SVG",
      viewports: results,
    }),
  );
} finally {
  await browser?.close();
}
