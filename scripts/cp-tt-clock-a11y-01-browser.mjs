import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const axeSource = require("axe-core").source;
const executablePath =
  process.env.CHROMIUM_PATH ||
  (process.platform === "darwin"
    ? "/Applications/Chromium.app/Contents/MacOS/Chromium"
    : chromium.executablePath());
const port = process.env.TT_CLOCK_A11Y_PORT || "5194";
const url = `http://127.0.0.1:${port}/frontend/tests/fixtures/time-tracker-component.html`;

let server;
let browser;

try {
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      port,
      "--strictPort",
    ],
    { stdio: "ignore" },
  );
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null)
      throw new Error("Vite exited before the Clock fixture loaded.");
    try {
      const response = await fetch(url);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Wait for the local fixture server.
    }
    await delay(100);
  }
  if (!ready) throw new Error("Timed out waiting for the Clock fixture.");

  browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
  });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__timeTrackerFixtureReady === true);

  await page.evaluate(async () => {
    const active = {
      id: "clock-state-fixture",
      clockIn: "2026-11-24T00:53:06Z",
      clockOut: null,
      status: "Active",
      creditedMs: null,
      location: "Offsite (Home)",
      department: "Engineering",
      workNote: "Offsite development",
    };
    window.__timeTrackerRender({
      result: {
        status: "VERIFIED_READ",
        access: {
          moduleRole: "Employee",
          employeeDepartment: "Engineering",
          attendanceWritesAccepted: true,
        },
        records: [active],
        active,
        otRequests: [],
      },
      now: new Date("2026-11-24T06:07:00Z"),
    });
  });

  await page.addScriptTag({ content: axeSource });
  const activeAccessibility = await page.evaluate(async () => {
    const workPlan = document.querySelector("#tt-note-wrap");
    const ring = document.querySelector(".tt-session-ring");
    const progress = document.querySelector("#tt-session-progress");
    const result = await window.axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
    });
    const workPlanStyle = getComputedStyle(workPlan);
    const ringStyle = getComputedStyle(ring);
    const progressStyle = getComputedStyle(progress);
    return {
      workPlanAnimation: workPlanStyle.animationName,
      workPlanTransform: workPlanStyle.transform,
      ringAnimation: ringStyle.animationName,
      ringTransform: ringStyle.transform,
      ringProgressTransition: progressStyle.transitionProperty,
      ringProgressTransitionDuration: progressStyle.transitionDuration,
      activeAnimations:
        workPlan.getAnimations().length + ring.getAnimations().length,
      violations: result.violations.map((item) => ({
        id: item.id,
        nodes: item.nodes.map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
      })),
    };
  });
  assert.equal(activeAccessibility.workPlanAnimation, "none");
  assert.equal(activeAccessibility.workPlanTransform, "none");
  assert.equal(activeAccessibility.ringAnimation, "none");
  assert.equal(activeAccessibility.ringTransform, "none");
  assert.equal(activeAccessibility.ringProgressTransition, "none");
  assert.equal(activeAccessibility.ringProgressTransitionDuration, "0s");
  assert.equal(activeAccessibility.activeAnimations, 0);
  assert.deepEqual(activeAccessibility.violations, []);

  const update = await page.evaluate(async () => {
    const { syncTimeTrackerClockView } =
      await import("/frontend/time-tracker-ui.js");
    const root = document.querySelector("#app");
    const selectors = [
      ".tt-native",
      ".tt-app-header",
      ".tt-navigation",
      ".tt-clock-stage",
      ".tt-command-layout",
      ".tt-time-dashboard",
      ".tt-clock-face",
      ".tt-clock-card",
      "#tt-clock-form",
      "#tt-session-elapsed",
      "#tt-session-progress",
      ".tt-start-button",
      "#tt-note",
    ];
    const before = Object.fromEntries(
      selectors.map((selector) => [selector, root.querySelector(selector)]),
    );
    const note = before["#tt-note"];
    note.focus();
    window.scrollTo(0, 80);
    const scrollBefore = window.scrollY;
    const stageBefore = before[".tt-clock-stage"].getBoundingClientRect();
    const corrected = {
      id: "clock-state-fixture",
      clockIn: "2026-11-24T00:48:06Z",
      clockOut: null,
      status: "Active",
      creditedMs: null,
      location: "Offsite (Home)",
      department: "Engineering",
      workNote: "Offsite development",
    };
    const patched = syncTimeTrackerClockView(root, {
      result: {
        status: "VERIFIED_READ",
        access: {
          moduleRole: "Employee",
          employeeDepartment: "Engineering",
          attendanceWritesAccepted: true,
        },
        records: [corrected],
        active: corrected,
        otRequests: [],
      },
      now: new Date("2026-11-24T06:07:00Z"),
      locationPreference: "Offsite (Home)",
      workPlanDraft: "Offsite development",
    });
    const after = Object.fromEntries(
      selectors.map((selector) => [selector, root.querySelector(selector)]),
    );
    const stageAfter = after[".tt-clock-stage"].getBoundingClientRect();
    const liveTotal = root.querySelector("[data-tt-live-total] strong");
    return {
      patched,
      stable: selectors.every(
        (selector) => before[selector] === after[selector],
      ),
      focused: document.activeElement === note,
      scrollBefore,
      scrollAfter: window.scrollY,
      stageTopDelta: Math.abs(stageAfter.top - stageBefore.top),
      stageHeightDelta: Math.abs(stageAfter.height - stageBefore.height),
      elapsed: root.querySelector("#tt-session-elapsed")?.textContent,
      creditedTotal: liveTotal?.textContent,
      clockIn: root.querySelector("#tt-session-elapsed")?.dataset.clockIn,
      noteValue: note.value,
    };
  });
  assert.equal(update.patched, true);
  assert.equal(
    update.stable,
    true,
    "Background refresh must retain Clock DOM nodes",
  );
  assert.equal(
    update.focused,
    true,
    "Background refresh must preserve focused control",
  );
  assert.equal(update.scrollAfter, update.scrollBefore);
  assert.equal(update.stageTopDelta, 0);
  assert.equal(update.stageHeightDelta, 0);
  assert.equal(update.elapsed, "05:18:54");
  assert.equal(update.creditedTotal, "04:18:54");
  assert.equal(update.clockIn, "2026-11-24T00:48:06Z");
  assert.equal(update.noteValue, "Offsite development");

  const transition = await page.evaluate(async () => {
    const { syncTimeTrackerClockView } =
      await import("/frontend/time-tracker-ui.js");
    const root = document.querySelector("#app");
    const selectors = [
      ".tt-native",
      ".tt-app-header",
      ".tt-navigation",
      ".tt-clock-stage",
      ".tt-command-layout",
      ".tt-time-dashboard",
      ".tt-clock-card",
      "#tt-clock-form",
    ];
    const before = Object.fromEntries(
      selectors.map((selector) => [selector, root.querySelector(selector)]),
    );
    const completed = {
      id: "clock-state-fixture",
      clockIn: "2026-11-24T00:48:06Z",
      clockOut: "2026-11-24T06:07:00Z",
      status: "Completed",
      creditedMs: 15534000,
      location: "Offsite (Home)",
      department: "Engineering",
      workNote: "Offsite development",
    };
    const patched = syncTimeTrackerClockView(root, {
      result: {
        status: "VERIFIED_READ",
        access: {
          moduleRole: "Employee",
          employeeDepartment: "Engineering",
          attendanceWritesAccepted: true,
        },
        records: [completed],
        active: null,
        otRequests: [],
      },
      now: new Date("2026-11-24T06:07:00Z"),
      locationPreference: "Offsite (Home)",
      workPlanDraft: "Next work plan",
    });
    const after = Object.fromEntries(
      selectors.map((selector) => [selector, root.querySelector(selector)]),
    );
    const result = await window.axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
    });
    return {
      patched,
      stable: selectors.every(
        (selector) => before[selector] === after[selector],
      ),
      sessionState:
        root.querySelector(".tt-command-layout")?.dataset.sessionState,
      badge: root.querySelector(".tt-idle-badge")?.textContent,
      action: root.querySelector('[name="tt-action"]')?.value,
      ringCount: root.querySelectorAll("#tt-session-progress").length,
      violations: result.violations.map((item) => item.id),
    };
  });
  assert.equal(transition.patched, true);
  assert.equal(
    transition.stable,
    true,
    "Idle/active transition must retain the Clock shell",
  );
  assert.equal(transition.sessionState, "idle");
  assert.equal(transition.badge, "Not clocked in");
  assert.equal(transition.action, "clock-in");
  assert.equal(transition.ringCount, 0);
  assert.deepEqual(transition.violations, []);
  assert.deepEqual(pageErrors, []);

  const locationContrastFailures = [];
  const overtimeContrastFailures = [];
  for (const width of [320, 390, 834, 1440]) {
    for (const theme of ["light", "dark"]) {
      const clock = await browser.newPage({
        viewport: { width, height: 844 },
        colorScheme: theme,
        hasTouch: width < 500,
        reducedMotion: "reduce",
      });
      await clock.goto(url, { waitUntil: "networkidle" });
      await clock.waitForFunction(
        () => window.__timeTrackerFixtureReady === true,
      );
      await clock.evaluate(async (mode) => {
        document.documentElement.dataset.apsMondayTheme = mode;
        const { startDarkAdapter } = await import("/frontend/dark-adapter.js");
        window.__timeTrackerRender({
          referenceShell: true,
          displayName: "Fixture employee",
          now: new Date("2026-11-24T06:07:00Z"),
          result: {
            status: "VERIFIED_READ",
            access: {
              moduleRole: "Employee",
              employeeDepartment: "Engineering",
              attendanceWritesAccepted: true,
            },
            records: [],
            active: null,
            otRequests: [],
          },
        });
        startDarkAdapter(document, {
          cssHref: "/frontend/dark-adapter.css?v=cp-dash-dark-01-20261205",
        });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      }, theme);
      await clock.addScriptTag({ content: axeSource });
      const contrast = await clock.evaluate(async () => {
        const selectors = [
          'label[for="tt-location"]',
          ".tt-quick-location > span",
        ];
        const result = await window.axe.run(
          { include: selectors.map((selector) => [selector]) },
          { runOnly: { type: "rule", values: ["color-contrast"] } },
        );
        return {
          passed: result.passes.flatMap((rule) =>
            rule.nodes
              .filter((node) => selectors.includes(node.target.join(" ")))
              .map((node) => ({
                target: node.target.join(" "),
                ratio: node.any.find((check) => check.id === "color-contrast")
                  ?.data?.contrastRatio,
              })),
          ),
          failed: result.violations.flatMap((rule) =>
            rule.nodes.map((node) => node.failureSummary),
          ),
          colors: selectors.map(
            (selector) =>
              getComputedStyle(document.querySelector(selector)).color,
          ),
        };
      });
      if (process.env.TT_CLOCK_DESIGN_SHOTS && [320, 1440].includes(width)) {
        await clock.screenshot({
          path:
            process.env.TT_CLOCK_DESIGN_SHOTS +
            "/clock-" +
            width +
            "-" +
            theme +
            ".png",
        });
      }
      if (
        contrast.passed.length !== 2 ||
        contrast.passed.some(
          ({ ratio }) => !Number.isFinite(ratio) || ratio < 4.5,
        ) ||
        contrast.failed.length
      ) {
        locationContrastFailures.push({ width, theme, contrast });
      }
      console.log(
        "TT_CLOCK_LOCATION_CONTRAST",
        JSON.stringify({ width, theme, ...contrast }),
      );
      const overtime = await clock.evaluate(async () => {
        const { parseColor, luminance } =
          await import("/frontend/dark-adapter.js");
        window.__timeTrackerRender({
          view: "ot",
          referenceShell: true,
          now: new Date("2026-11-24T06:07:00Z"),
          otFilters: { status: "All" },
          result: {
            status: "VERIFIED_READ",
            access: {
              moduleRole: "Employee",
              otContractActive: true,
              durationOtContractActive: true,
            },
            records: [],
            otRequests: ["Submitted", "Approved", "Rejected"].map((status) => ({
              id: status,
              name: "Fixture employee",
              status,
              date: "2026-11-24",
              submittedAt: "2026-11-24T04:00:00Z",
              otPolicy: "duration-v1",
              durationMinutes: 100,
            })),
          },
        });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const composite = (front, back) => ({
          r: front.r * front.a + back.r * (1 - front.a),
          g: front.g * front.a + back.g * (1 - front.a),
          b: front.b * front.a + back.b * (1 - front.a),
        });
        const sample = (element) => {
          const style = getComputedStyle(element);
          const ink = parseColor(style.color);
          if (!ink) throw new Error("Expected a readable OT badge color");
          const layers = [];
          for (let node = element; node; node = node.parentElement) {
            const surface = parseColor(getComputedStyle(node).backgroundColor);
            if (surface) layers.unshift(surface);
            if (surface?.a === 1) break;
          }
          const fill = layers.reduce((back, front) => composite(front, back), {
            r: 255,
            g: 255,
            b: 255,
          });
          const values = [
            luminance(composite(ink, fill)),
            luminance(fill),
          ].sort((a, b) => b - a);
          return {
            text: element.textContent.trim(),
            contrast: (values[0] + 0.05) / (values[1] + 0.05),
            crossedOut: style.textDecorationLine.includes("line-through"),
          };
        };
        return [
          ...document.querySelectorAll(".tt-ot-reference-row[data-request-id]"),
        ].map((row) => ({
          status: sample(row.querySelector(".tt-ot-pill")),
          finalHours: sample(row.querySelector(".tt-ot-reference-final")),
        }));
      });
      assert.deepEqual(overtime.map(({ status }) => status.text).sort(), [
        "Approved",
        "Pending",
        "Rejected",
      ]);
      for (const { status, finalHours } of overtime) {
        assert.equal(finalHours.text, "1h 40m");
        assert.equal(finalHours.crossedOut, status.text === "Rejected");
        if (status.contrast < 4.5 || finalHours.contrast < 4.5) {
          overtimeContrastFailures.push({ width, theme, status, finalHours });
        }
      }
      if (process.env.TT_CLOCK_DESIGN_SHOTS && [320, 1440].includes(width)) {
        await clock.screenshot({
          path:
            process.env.TT_CLOCK_DESIGN_SHOTS +
            "/overtime-" +
            width +
            "-" +
            theme +
            ".png",
          fullPage: true,
        });
      }
      console.log(
        "TT_OT_STATUS_CONTRAST",
        JSON.stringify({ width, theme, overtime }),
      );
      await clock.close();
    }
  }
  assert.deepEqual(
    locationContrastFailures,
    [],
    JSON.stringify(locationContrastFailures),
  );
  console.log(
    "TT_CLOCK_LOCATION_CONTRAST_PASS: eight responsive light/dark cases",
  );
  assert.deepEqual(
    overtimeContrastFailures,
    [],
    JSON.stringify(overtimeContrastFailures),
  );
  console.log("TT_OT_STATUS_CONTRAST_PASS: eight responsive light/dark cases");
  console.log("CP_TT_CLOCK_A11Y_01_BROWSER_PASS");
  console.log(
    "WCAG 2.2 AA Clock checks passed; Work Plan text opacity stays constant; background refresh preserves Clock DOM, focus, scroll, and layout; active-to-idle reconciliation passed.",
  );
} finally {
  if (browser) await browser.close();
  if (server) server.kill("SIGTERM");
}
