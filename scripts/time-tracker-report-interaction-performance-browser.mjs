/** Synthetic signed snapshot, actual native renderer and app input/page/export
 * handlers. No production access. Optional baseline revision for paired tests. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const origin = "http://timetracker-performance.invalid";
const baseline = process.env.TT_PERF_BASELINE || "";
const repetitions = Number(process.env.TT_PERF_REPS || 1);
const changed = [
  "frontend/time-tracker-ui.js",
  "frontend/time-tracker-reference-pages.js",
  "frontend/time-tracker-time-format.js",
  "frontend/time-tracker-reports.js",
];
const current = await readFile("frontend/app.js", "utf8");
const atBaseline = (path) =>
  execFileSync("git", ["show", baseline + ":" + path], {
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
  });
const original = baseline ? atBaseline("frontend/app.js") : null;
const originalSources = baseline
  ? new Map(changed.map((path) => [path, atBaseline(path)]))
  : new Map();
function handler(source, start, end) {
  const from = source.indexOf(start),
    to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, "Actual app handler missing: " + start);
  return source.slice(from, to);
}
function fixture(source, legacy) {
  const input = handler(
    source,
    " if(event.target.id==='tt-overview-search'",
    " if(event.target.id==='search-board-items'",
  );
  const page = legacy
    ? ""
    : handler(source, " case 'tt-report-page':{", " case 'tt-report-reset':{");
  const exportReport = handler(
    source,
    " case 'tt-export':{",
    " // CP-TT-HOLIDAYS-01:",
  );
  const scheduler = legacy
    ? ""
    : handler(
        source,
        "let ttReportSearchTimer=null;",
        "function applyBoardItemFilter(query){",
      );
  return `import {renderTimeTrackerNative} from '/frontend/time-tracker-ui.js';
 ${legacy ? "" : "import {refreshReferenceReportSearch} from '/frontend/time-tracker-ui.js';"}
 import {startPresentationScopes} from '/frontend/presentation-scope.js';
 import {timeTrackerLogRowsForSnapshot,timeTrackerLogCsv,timeTrackerLogOtDays} from '/frontend/time-tracker-log.js';
 import {timeTrackerReportLeaveRows} from '/frontend/apps/TimeTracker/time-tracker-report-leave.js';
 import {filterTimeTrackerReportRows} from '/frontend/time-tracker-reports.js';
 startPresentationScopes(document);
 const root=document.querySelector('#app'),now=new Date('2026-12-26T12:00:00Z'),auth={isSignedIn:true,userId:'fixture-user'};let routeSerial=1;
 let state,result,view;window.start=(mode,count)=>{
  view=mode;
  const records=Array.from({length:count},(_,i)=>{const day=Date.UTC(2026,11,26)-Math.floor(i/43)*86400000;return {id:'r'+i,ownerId:'cloud:p'+i%43,name:'Fixture Employee '+String(i%43).padStart(2,'0'),department:'Department '+i%5,location:'Office-Base Duty',clockIn:new Date(day+3600000).toISOString(),clockOut:new Date(day+9*3600000).toISOString(),creditedMs:28800000,status:'Completed',classification:'On time',lateMinutes:0};});
  const today=records.slice(0,43);
  result={status:'VERIFIED_READ',access:{moduleRole:'System Admin'},active:null,records,log:{rows:records},otRequests:[],overview:{scope:'AUTHORIZED_WORKSPACE_TEAM',rows:today,people:today,peopleCount:today.length,activeCount:0,lateCount:0,hourly:[],locations:[]}};
  state={view:'board',tab:'attendance',boardId:'fixture-board',context:{workspace_id:'fixture-workspace',user_id:'fixture-user'},ttView:mode,ttAttendance:result,ttBusy:false,ttOverviewFilters:{},ttReportFilters:{},ttReportPeriod:'all',ttReportLeave:null};
  window.renders=[];render();return {rows:records.length,visible:root.querySelectorAll('.ttr-report-records tbody tr').length};
 };
 function render(){const t=performance.now();const html=renderTimeTrackerNative({result,referenceShell:true,view,now,period:state.ttReportPeriod,overviewFilters:state.ttOverviewFilters,reportFilters:state.ttReportFilters});const m=performance.now();root.innerHTML=html;window.renders.push({markup:m-t,dom:performance.now()-m});}
 function timeTrackerDisplaySnapshot(){return result;}
 function ttReportFiltersSorted(){return state.ttReportFilters;}
 function action(name,button){switch(name){${page}${exportReport}}}
 root.addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(button&&!button.disabled)action(button.dataset.action,button);});
 ${scheduler}
 root.addEventListener('input',event=>{${input}});
 window.receipt=()=>({value:root.querySelector('#tt-report-search')?.value,rows:[...root.querySelectorAll('.ttr-report-records tbody tr')].map(row=>row.textContent),metrics:root.querySelector('.ttr-metrics')?.textContent,chart:root.querySelector('.ttr-grid-wide')?.textContent,matching:root.querySelector('.ttr-report-records > p')?.textContent,renderStages:window.renders});
 window.leaveReport=()=>{routeSerial++;state.view='other';root.innerHTML='<p id="other-route">Different route</p>';};
 window.fixtureReady=true;`;
}
const launchOptions = {
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
};
const percentile = (values, p) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
const layouts = [
  [1440, "light"],
  [1440, "dark"],
  [390, "light"],
  [390, "dark"],
];
const allResults = [];
async function measure(width, theme, legacy) {
  const browser = await chromium.launch(launchOptions);
  const page = await browser.newPage({
    viewport: { width, height: 800 },
    acceptDownloads: true,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === "/")
      return route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html data-aps-monday-theme="' +
          theme +
          '"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"></div><script type="module" src="/fixture.js"></script></body></html>',
      });
    if (path === "/fixture.js")
      return route.fulfill({
        contentType: "text/javascript",
        body: fixture(legacy ? original : current, legacy),
      });
    if (!path.startsWith("/frontend/") || path.includes(".."))
      return route.abort();
    if (legacy && originalSources.has(path.slice(1)))
      return route.fulfill({
        contentType: "text/javascript",
        body: originalSources.get(path.slice(1)),
      });
    const bytes = await readFile(path.slice(1)).catch(() => null);
    return bytes
      ? route.fulfill({
          contentType: path.endsWith(".css")
            ? "text/css"
            : path.endsWith(".js")
              ? "text/javascript"
              : path.endsWith(".svg")
                ? "image/svg+xml"
                : "application/octet-stream",
          body: bytes,
        })
      : route.fulfill({ status: 404 });
  });
  try {
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.fixtureReady);
    const setup = await page.evaluate(() => window.start("reports", 860));
    assert.equal(setup.visible, legacy ? 860 : 25);
    const field = page.locator("#tt-report-search");
    await field.focus();
    const samples = [];
    // Broad-match typing and deletion force the original 860-row DOM rebuild.
    const sequence = [
      "f",
      "i",
      "x",
      "t",
      "u",
      "r",
      "e",
      "Backspace",
      "Backspace",
      "Backspace",
      "Backspace",
      "Backspace",
      "Backspace",
      "Backspace",
    ];
    for (const key of [...sequence, ...sequence]) {
      await page.evaluate(() => {
        window.keyMeasurement = new Promise((resolve) =>
          document.addEventListener(
            "keydown",
            () => {
              const t = performance.now();
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve(performance.now() - t)),
              );
            },
            { once: true, capture: true },
          ),
        );
      });
      await page.keyboard.press(key);
      samples.push(await page.evaluate(() => window.keyMeasurement));
    }
    assert.equal(await field.inputValue(), "");
    await page.waitForFunction(
      () => !document.querySelector(".ttr-reports[aria-busy]"),
    );
    const before = await page.evaluate(() => window.receipt());
    let settledMs = null;
    if (!legacy)
      assert.equal(
        before.renderStages.length,
        1,
        "Input never rebuilds the native shell",
      );
    const rows = [...before.rows];
    if (!legacy) {
      const next = page
        .getByRole("navigation", { name: "Attendance report pages" })
        .getByRole("button", { name: "Next" });
      while (await next.isEnabled()) {
        await next.click();
        const result = await page.evaluate(() => window.receipt());
        assert.equal(result.metrics, before.metrics);
        assert.equal(result.chart, before.chart);
        assert.equal(result.matching, before.matching);
        rows.push(...result.rows);
      }
      assert.equal(rows.length, 860);
      // Search on the last page must reset to the first page of matching records.
      const originalField = await field.elementHandle();
      const settledStart = Date.now();
      await field.fill("Fixture Employee 01");
      await page.waitForFunction(
        () => !document.querySelector(".ttr-reports[aria-busy]"),
      );
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      settledMs = Date.now() - settledStart;
      assert.ok(
        settledMs < 350,
        "Report search must settle without a prolonged freeze: " + settledMs,
      );
      assert.equal(
        await originalField.evaluate(
          (input) => input === document.querySelector("#tt-report-search"),
        ),
        true,
        "Search input remains mounted",
      );
      const receipt = await page.evaluate(() => window.receipt());
      assert.equal(receipt.rows.length, 20);
      assert.ok(
        receipt.rows.every((row) => row.includes("Fixture Employee 01")),
      );
      assert.equal(
        await page
          .getByRole("navigation", { name: "Attendance report pages" })
          .count(),
        0,
      );
      await field.fill("");
      await page.waitForFunction(
        () => !document.querySelector(".ttr-reports[aria-busy]"),
      );
      assert.match(
        await page
          .getByRole("navigation", { name: "Attendance report pages" })
          .innerText(),
        /Showing 1–25 of 860/,
      );
    }
    assert.equal(rows.length, 860);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("[data-action=tt-export]").click();
    const download = await downloadPromise;
    const csv = await readFile(await download.path(), "utf8");
    assert.equal(csv.split(/\r?\n/).filter(Boolean).length, 861);
    if (!legacy) {
      // Temporary IME text must never be replaced during a composition. The
      // final composition event updates the same input and exact result set.
      await field.evaluate((input) => {
        input.value = "Fixture Employee 02";
        input.dispatchEvent(
          new InputEvent("input", { bubbles: true, isComposing: true }),
        );
      });
      assert.equal(
        await page.locator(".ttr-reports").getAttribute("aria-busy"),
        null,
      );
      await field.evaluate((input) =>
        input.dispatchEvent(
          new CompositionEvent("compositionend", {
            bubbles: true,
            data: input.value,
          }),
        ),
      );
      await page.waitForFunction(
        () => !document.querySelector(".ttr-reports[aria-busy]"),
      );
      assert.equal(
        (await page.evaluate(() => window.receipt())).rows.length,
        20,
      );
      await field.fill("no matching worker");
      await page.evaluate(() => window.leaveReport());
      await page.waitForTimeout(180);
      assert.equal(await page.locator("#other-route").count(), 1);
      assert.equal(await page.locator(".ttr-reports").count(), 0);
    }
    assert.deepEqual(errors, []);
    const p95 = percentile(samples, 0.95);
    const result = {
      width,
      theme,
      legacy,
      rows: 860,
      mounted: setup.visible,
      keys: samples.length,
      p50: percentile(samples, 0.5),
      p95,
      max: Math.max(...samples),
      samples,
      settledMs,
      markupMs: percentile(
        before.renderStages.map((r) => r.markup),
        0.95,
      ),
      domMs: percentile(
        before.renderStages.map((r) => r.dom),
        0.95,
      ),
    };
    console.log("TT_REPORT_INTERACTION", JSON.stringify(result));
    if (!legacy)
      assert.ok(
        p95 < 100,
        "Report input p95 must be under 100ms: " + JSON.stringify(result),
      );
    return {
      result,
      rows,
      metrics: before.metrics,
      chart: before.chart,
      matching: before.matching,
      csv,
    };
  } finally {
    await browser.close();
  }
}
for (let round = 0; round < repetitions; round++)
  for (const [width, theme] of layouts) {
    let base, candidate;
    if (baseline && round % 2 === 0) base = await measure(width, theme, true);
    candidate = await measure(width, theme, false);
    if (baseline && round % 2 === 1) base = await measure(width, theme, true);
    if (base)
      for (const key of ["rows", "metrics", "chart", "matching", "csv"])
        assert.deepEqual(candidate[key], base[key], "Baseline parity " + key);
    allResults.push(candidate.result);
  }
console.log(
  "TT_REPORT_INTERACTION_PASS",
  JSON.stringify({
    comparison: !!baseline,
    layouts: allResults.length,
    maximumP95: Math.max(...allResults.map((r) => r.p95)),
  }),
);
