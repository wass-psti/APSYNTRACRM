import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(["http://127.0.0.1:8791", "https://apsyntracrm.watchdog-521.workers.dev"].includes(origin));
const base = origin + "/APSYNTRACRM/";
const fixture = base + "__cp_crm_fe_mod_01e1.html";
const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; style-src-attr \'none\'; img-src \'self\' data:; font-src \'self\'; connect-src \'self\'"><link rel="stylesheet" href="' + base + 'frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="aps-board-shell"><div class="main aps-time-tracker-shell"><div class="main-content"><div id="timetracker-react-host"></div></div></div></div></div></body></html>';
const viewports = [[1440, 900], [834, 1112], [1024, 768], [390, 844], [320, 800]];
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const evidence = [];
try {
  for (const [width, height] of viewports) {
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme });
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      page.on("requestfailed", request => errors.push(request.url() + " " + request.failure()?.errorText));
      page.on("response", response => { if (response.status() >= 400 && response.url().includes("/frontend/")) errors.push(response.url() + " " + response.status()); });
      await page.route(fixture, route => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }));
      await page.goto(fixture);
      await page.evaluate(async theme => {
        document.documentElement.dataset.theme = theme;
        document.body.dataset.theme = theme;
        const container = document.querySelector("#timetracker-react-host");
        const { syncTimeTrackerReact } = await import("./frontend/time-tracker-react-host.js?v=cp-crm-fe-mod-01e1-20261207b");
        const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
        const workspaceId = "00000000-0000-4000-8000-000000000001";
        const access = { userId, moduleRole: "Employee", employeeDepartment: "Engineering", attendanceWritesAccepted: true, email: "fixture@example.invalid" };
        const idle = { status: "VERIFIED_READ", access, records: [], active: null };
        const active = { id: "fixture-record", clockIn: "2026-12-07T00:00:00Z", status: "Active", department: "Engineering", location: "Offsite (Home)", workNote: "Signed plan", creditedMs: null };
        const running = { ...idle, records: [active], active };
        let screen = { type: "clock", snapshot: idle, now: new Date("2026-12-07T05:00:00Z"), referenceShell: true, locationPreference: "Office-Base Duty", identityKey: "fixture", displayName: "Fixture", navigation: { leaveEligible: true } };
        const actions = [];
        // Exercise the actual DOM event boundary; never submit to a production API.
        document.addEventListener("submit", event => {
          event.preventDefault();
          actions.push({ action: event.submitter?.value, location: new FormData(event.target).get("tt-location"), note: event.target.querySelector("#tt-note")?.value });
        });
        document.addEventListener("click", event => {
          const button = event.target.closest("[data-action]");
          if (!button) return;
          if (button.dataset.action === "tt-location-shortcut") {
            const select = container.querySelector("#tt-location");
            select.value = button.dataset.location;
            select.dispatchEvent(new Event("change", { bubbles: true }));
          } else actions.push({ action: button.dataset.action });
        });
        document.addEventListener("change", event => {
          if (event.target.id === "tt-location") {
            screen.locationPreference = event.target.value;
            event.target.closest("form").dispatchEvent(new CustomEvent("tt-clock-location", { detail: event.target.value }));
          }
        });
        document.addEventListener("input", event => {
          if (event.target.id === "tt-note") screen.workPlanDraft = event.target.value;
        });
        // Keep runtime identity objects stable during host updates.
        const auth = { isSignedIn: true, userId };
        const api = {};
        const update = async patch => {
          screen = { ...screen, ...patch };
          return syncTimeTrackerReact({ container, auth, api, userId, workspaceId, html: "<p>native fallback</p>", screen });
        };
        window.clockFixture = { update, actions, running, idle, active, dispose: () => syncTimeTrackerReact({ container: null }) };
        if (!(await update({}))) throw Error("Clock did not mount");
      }, theme);
      const stage = page.locator("[data-tt-react-clock]");
      const note = page.locator("#tt-note");
      const submit = page.locator("#tt-clock-form button[type=submit]");
      const quickLocations = page.locator('.tt-quick-location button[data-action="tt-location-shortcut"]');
      async function checkLocationAlignment(selected) {
        const boxes = await quickLocations.evaluateAll(buttons => buttons.map(button => {
          const { top, height } = button.getBoundingClientRect();
          return { top, height, pressed: button.getAttribute("aria-pressed"), value: button.dataset.location };
        }));
        const context = width + "/" + theme + "/" + selected;
        assert.equal(boxes.length, 2, context);
        assert.ok(Math.abs(boxes[0].height - boxes[1].height) <= 1, context + " action heights " + JSON.stringify(boxes));
        assert.ok(Math.abs(boxes[0].top - boxes[1].top) <= 1, context + " action row " + JSON.stringify(boxes));
        assert.equal(boxes.find(box => box.pressed === "true")?.value, selected, context);
      }
      await stage.waitFor();
      assert.equal(await submit.textContent(), "Start session");
      await checkLocationAlignment("Office-Base Duty");
      assert.equal(await page.locator('[data-target="clock"]').getAttribute("aria-selected"), "true");
      await page.locator('[data-action="tt-location-shortcut"][data-location="Offsite (Home)"]').click();
      await note.waitFor({ state: "visible" });
      await checkLocationAlignment("Offsite (Home)");
      assert.equal(await page.locator("#tt-location").inputValue(), "Offsite (Home)");
      assert.equal(await note.getAttribute("required"), "");
      await submit.click();
      assert.equal(await page.evaluate(() => window.clockFixture.actions.length), 0);
      await page.locator("#tt-work-plan-validation").waitFor({ state: "visible" });
      await note.fill("Synthetic offsite work plan");
      await page.evaluate(() => window.clockFixture.update({ geoPromptVisible: true, geoPermission: "denied", error: "GPS denied fixture" }));
      assert.equal(await note.inputValue(), "Synthetic offsite work plan");
      await page.evaluate(() => document.querySelector("[data-tt-react-clock]").dispatchEvent(new CustomEvent("tt-clock-tick", { detail: Date.parse("2026-12-07T05:00:07Z") })));
      await page.waitForFunction(() => document.querySelector("#tt-clock-seconds")?.textContent === "07");
      assert.equal(await note.inputValue(), "Synthetic offsite work plan");
      await submit.click();
      assert.deepEqual(await page.evaluate(() => window.clockFixture.actions.at(-1)), { action: "clock-in", location: "Offsite (Home)", note: "Synthetic offsite work plan" });
      await page.evaluate(() => window.clockFixture.update({ clockPending: true, clockPendingAction: "clock-in" }));
      assert.equal(await submit.count(), 0);
      await page.locator('[data-action="tt-clock-verify"]').click();
      assert.equal(await page.evaluate(() => window.clockFixture.actions.at(-1).action), "tt-clock-verify");
      await page.evaluate(() => window.clockFixture.update({ snapshot: window.clockFixture.running, clockPending: false, error: "", geoPromptVisible: false }));
      assert.equal(await submit.textContent(), "End session");
      assert.equal(await note.inputValue(), "Signed plan");
      assert.equal(await note.getAttribute("readonly"), "");
      await note.focus();
      await page.evaluate(() => {
        window.clockFixture.originalStage = document.querySelector("[data-tt-react-clock]");
        window.clockFixture.originalForm = document.querySelector("#tt-clock-form");
        window.clockFixture.originalRing = document.querySelector("#tt-session-progress");
      });
      await page.evaluate(() => {
        const { running, active, update } = window.clockFixture;
        const corrected = { ...active, workNote: "Corrected plan" };
        return update({ snapshot: { ...running, active: corrected, records: [corrected], autoClockout: { recordId: active.id, status: "OVERTIME", overtimeCutoffAt: "2026-12-07T11:00:00Z" } } });
      });
      assert.equal(await note.inputValue(), "Signed plan");
      assert.equal(await page.evaluate(() => {
        const fixture = window.clockFixture;
        return document.querySelector("[data-tt-react-clock]") === fixture.originalStage &&
          document.querySelector("#tt-clock-form") === fixture.originalForm &&
          document.querySelector("#tt-session-progress") === fixture.originalRing &&
          document.activeElement === document.querySelector("#tt-note");
      }), true, "Signed correction must retain the mounted Clock, form, progress ring and focus");
      await note.blur();
      await page.waitForFunction(() => document.querySelector("#tt-note")?.value === "Corrected plan");
      assert.match(await page.locator(".tt-auto-clockout-state").textContent(), /Approved overtime active/);
      await submit.click();
      assert.equal(await page.evaluate(() => window.clockFixture.actions.at(-1).action), "clock-out");
      for (const referenceShell of [true, false]) {
        await page.evaluate(referenceShell => window.clockFixture.update({ referenceShell }), referenceShell);
        assert.equal(await stage.count(), 1);
        const layout = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth, ids: document.querySelectorAll("#tt-clock-form").length }));
        assert.ok(layout.scroll <= layout.width + 1, JSON.stringify({ width, height, theme, referenceShell, layout }));
        assert.equal(layout.ids, 1);
      }
      assert.deepEqual(errors, []);
      await page.evaluate(() => window.clockFixture.dispose());
      assert.equal(await stage.count(), 0);
      evidence.push({ width, height, theme, presentations: 2, result: "PASS" });
      await page.close();
    }
  }
  console.log("CP_CRM_FE_MOD_01E1_WORKER_BROWSER_PASS " + JSON.stringify(evidence));
} finally {
  await browser.close();
}
