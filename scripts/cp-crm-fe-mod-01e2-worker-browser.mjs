import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(["http://127.0.0.1:8791", "https://apsyntracrm.watchdog-521.workers.dev"].includes(origin));
const base = origin + "/APSYNTRACRM/";
const fixture = base + "__cp_crm_fe_mod_01e2.html";
const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; style-src-attr \'none\'; img-src \'self\' data:; font-src \'self\'; connect-src \'self\'"><link rel="stylesheet" href="' + base + 'frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="aps-board-shell"><div class="main aps-time-tracker-shell"><div class="main-content"><div id="timetracker-react-host"></div></div></div></div></div></body></html>';
const viewports = [[1440, 900], [834, 1112], [1024, 768], [390, 844]];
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
        const { syncTimeTrackerReact } = await import("./frontend/time-tracker-react-host.js?v=cp-crm-fe-mod-01e2-20261207");
        const { startTimeTrackerLogColumnResize, TT_LOG_DEFAULT_FILTERS, timeTrackerLogCsv, filterTimeTrackerLogRows } = await import("./frontend/time-tracker-log.js");
        const { syncManualAttendanceForm } = await import("./frontend/apps/TimeTracker/time-tracker-manual-attendance-ui.js");
        const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0", workspaceId = "00000000-0000-4000-8000-000000000001";
        const access = { userId, moduleRole: "System Admin", employeeDepartment: "Engineering", attendanceWritesAccepted: true };
        const now = new Date("2026-12-07T14:00:00Z");
        const first = { id: "record-a", ownerId: "cloud:" + userId, name: "Alpha Employee", clockIn: "2026-12-07T00:00:00Z", clockOut: "2026-12-07T12:00:00Z", status: "Completed", classification: "On time", department: "Engineering", location: "Offsite (Home)", workNote: "Signed work plan", creditedMs: 39600000 };
        const second = { ...first, id: "record-b", name: "Beta Employee", clockIn: "2026-12-06T00:00:00Z", clockOut: null, status: "Active", department: "Operations", location: "Office-Base Duty", creditedMs: null };
        const rows = [first, second];
        const record = { id: first.id, ownerId: first.ownerId, ownerName: first.name, clockIn: { timestamp: first.clockIn, department: first.department, location: first.location }, clockOut: { timestamp: first.clockOut, department: first.department, location: first.location } };
        let screen = { type: "log", snapshot: { status: "VERIFIED_READ", access, records: rows }, records: rows, now, referenceShell: true, identityKey: "fixture", filters: { ...TT_LOG_DEFAULT_FILTERS }, adminEligible: true, adminFullAccess: true, adminCanCreate: true, adminDirectory: [{ id: userId, displayName: first.name }], adminDepartments: ["Engineering", "Operations"], selectedIds: [], expandedRecordIds: [], navigation: { leaveEligible: true } };
        const actions = [], auth = { isSignedIn: true, userId }, api = {};
        const update = patch => { screen = { ...screen, ...patch }; return syncTimeTrackerReact({ container, auth, api, userId, workspaceId, html: "<p>native fallback</p>", screen }); };
        const disposeResize = startTimeTrackerLogColumnResize(container);
        document.addEventListener("input", event => {
          if (event.target.id === "tt-log-search") screen.filters = { ...screen.filters, search: event.target.value };
          const form = event.target.closest("#tt-attendance-admin-form[data-mode=manual]");
          if (form) syncManualAttendanceForm(form, now);
        });
        document.addEventListener("change", event => {
          const form = event.target.closest("#tt-attendance-admin-form[data-mode=manual]");
          if (form) syncManualAttendanceForm(form, now);
        });
        document.addEventListener("click", event => {
          const control = event.target.closest("[data-action]");
          if (!control) return;
          const action = control.dataset.action, id = control.dataset.recordId;
          actions.push({ action, id });
          if (action === "tt-log-open-detail") { event.preventDefault(); void update({ expandedRecordIds: [id] }); }
          if (action === "tt-log-detail-close") { void update({ expandedRecordIds: [] }); }
          if (action === "tt-log-row-select") { void update({ selectedIds: screen.selectedIds.includes(id) ? [] : [id] }); }
          if (action === "tt-log-filter-apply") {
            const filters = { ...screen.filters };
            for (const key of ["status", "location", "department", "sort"]) filters[key] = container.querySelector("#tt-log-" + key).value;
            void update({ filters });
          }
          if (action === "tt-log-filter-reset") void update({ filters: { ...TT_LOG_DEFAULT_FILTERS, search: screen.filters.search } });
          if (action === "tt-log-export") actions.at(-1).csv = timeTrackerLogCsv(filterTimeTrackerLogRows(rows, screen.filters, now));
          if (action === "tt-log-admin-edit") void update({ adminEditor: { mode: "single", records: [record], recordIds: [id] } });
          if (action === "tt-log-admin-cancel") void update({ adminEditor: null });
        });
        document.addEventListener("submit", event => {
          event.preventDefault();
          actions.push({ action: "form-submit", fields: [...new FormData(event.target).entries()] });
        });
        window.logFixture = { update, actions, rows, record, dispose: () => { disposeResize(); return syncTimeTrackerReact({ container: null }); } };
        if (!(await update({}))) throw Error("Log did not mount");
      }, theme);
      const stage = page.locator("[data-tt-react-log]");
      const table = page.locator(".tt-log-table");
      await stage.waitFor();
      const adminTools=page.locator(".tt-log-admin-toolbar-actions > .tt-log-icon");
      assert.equal(await adminTools.count(),3);
      for (const tool of await adminTools.all()) {
        const bounds=await tool.boundingBox();
        const size=width<=720?44:40;
        assert.equal(bounds.width,size);
        assert.equal(bounds.height,size);
        assert.equal(await tool.isDisabled(),true);
      }

      assert.equal(await page.locator(".tt-log-filterable").count(), 2);
      assert.equal(await page.locator("[data-tt-log-resize]").count(), 11);
      assert.equal(await page.locator('[data-target="log"]').getAttribute("aria-selected"), "true");
      const search = page.locator("#tt-log-search");
      await search.fill("Alpha");
      assert.equal(await page.locator("#tt-log-visible-count").textContent(), "1");
      await page.evaluate(() => {
        window.logFixture.originalTable = document.querySelector(".tt-log-table");
        window.logFixture.originalSearch = document.querySelector("#tt-log-search");
        return window.logFixture.update({ adminSuccess: "Signed refresh" });
      });
      assert.equal(await search.inputValue(), "Alpha");
      assert.equal(await page.evaluate(() => document.querySelector(".tt-log-table") === window.logFixture.originalTable && document.activeElement === window.logFixture.originalSearch), true);
      await page.locator('[data-action="tt-log-export"]').click();
      const csv = await page.evaluate(() => window.logFixture.actions.findLast(a => a.action === "tt-log-export").csv);
      assert.match(csv, /Alpha Employee/);
      assert.doesNotMatch(csv, /Beta Employee/);
      await search.fill("");
      const trigger = page.locator(".tt-log-filter-trigger");
      await trigger.click();
      await page.locator("#tt-log-department").selectOption("Operations");
      await page.locator('[data-action="tt-log-filter-apply"]').click();
      assert.equal(await page.locator("#tt-log-visible-count").textContent(), "1");
      await trigger.click();
      await page.locator('[data-action="tt-log-filter-reset"]').click();
      assert.equal(await page.locator("#tt-log-visible-count").textContent(), "2");
      const row = page.locator('[data-action="tt-log-open-detail"][data-record-id="record-a"]');
      await row.click();
      await page.locator("[data-tt-log-detail-dialog]").waitFor();
      assert.match(await page.locator(".tt-record-note-text").textContent(), /Signed work plan/);
      assert.equal(await page.locator(".tt-log-admin-selected").textContent(), "0");
      await page.locator('[data-tt-log-detail-dialog] [data-action="tt-log-admin-edit"]').click();
      const form = page.locator("#tt-attendance-admin-form");
      await form.waitFor();
      await form.locator('[name="reason"]').fill("Synthetic correction draft");
      await page.evaluate(() => window.logFixture.update({ adminError: "Synthetic signed error" }));
      assert.equal(await form.locator('[name="reason"]').inputValue(), "Synthetic correction draft");
      await form.locator('[data-action="tt-log-admin-cancel"]').first().click();
      await page.locator('[data-tt-log-detail-dialog] [data-action="tt-log-detail-close"]').first().click();
      await page.locator('[data-action="tt-log-row-select"][data-record-id="record-a"]').click();
      assert.equal(await page.locator(".tt-log-admin-selected").textContent(), "1");
      if (width > 720) {
        await page.locator('[data-tt-log-resize="person"]').focus();
        await page.keyboard.press("ArrowRight");
        assert.ok(await table.getAttribute("data-tt-log-width-person"));
      } else {
        // CP-TT-BRAND-02: on a phone each row is a card, so there are no columns to resize.
        assert.equal(await page.locator('[data-tt-log-resize="person"]').isVisible(), false);
        assert.ok(await row.evaluate(card => card.getBoundingClientRect().right <= innerWidth), "card fits");
      }
      for (const referenceShell of [true, false]) {
        await page.evaluate(referenceShell => window.logFixture.update({ referenceShell }), referenceShell);
        assert.equal(await stage.getAttribute("data-tt-reference-shell"), referenceShell ? "" : null);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "viewport overflow");
      }
      await page.evaluate(() => window.logFixture.update({ adminEditor: { mode: "manual", roster: [], signedCreateReady: true, capability: { activeReady: true, historicalReady: true }, draft: { date: "2026-12-07", status: "active" } } }));
      await form.waitFor();
      await form.locator('[name="date"]').fill("2026-12-06");
      assert.equal(await form.locator('[name="status"]').inputValue(), "completed");
      await form.locator('[name="clockOutMode"]').selectOption("actual");
      await form.locator('[name="clockOutTime"]').waitFor({ state: "visible" });
      await form.locator('[name="location"]').selectOption("Offsite (Home)");
      assert.equal(await form.locator('[name="workNote"]').getAttribute("required"), "");
      await page.evaluate(() => window.logFixture.update({ adminEditor: null, adminEligible: false, adminFullAccess: false, adminCanCreate: false }));
      assert.equal(await page.locator('[data-action="tt-log-admin-add"]').count(), 0);
      await page.evaluate(() => window.logFixture.dispose());
      assert.equal(await stage.count(), 0);
      assert.deepEqual(errors, []);
      evidence.push({ width, height, theme, presentations: 2, result: "PASS" });
      await page.close();
    }
  }
  console.log("CP_CRM_FE_MOD_01E2_WORKER_BROWSER_PASS", JSON.stringify(evidence));
} finally {
  await browser.close();
}
