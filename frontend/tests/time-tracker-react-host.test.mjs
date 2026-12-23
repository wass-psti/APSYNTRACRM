import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createTimeTrackerReactHostSync,
  createTimeTrackerUiLoader,
  TIMETRACKER_REACT_HOST_MARKUP,
} from "../time-tracker-react-host.js";

const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
const workspaceId = "00000000-0000-4000-8000-000000000001";

function createFixture() {
  const calls = {
    mounts: [],
    updates: [],
    disposals: 0,
    stylesheetLoads: 0,
  };
  const container = { id: "timetracker-react-host" };
  const auth = { isSignedIn: true, userId };
  const api = {
    context: async () => ({ user_id: userId, workspace_id: workspaceId }),
  };
  const sync = createTimeTrackerReactHostSync({
    loadStylesheet: async () => {
      calls.stylesheetLoads += 1;
    },
    loadHost: async () => ({
      mountTimeTrackerReactHost(target, options) {
        calls.mounts.push({ target, options });
        return {
          ready: Promise.resolve(true),
          update(next) {
            calls.updates.push(next);
            return true;
          },
          dispose() {
            calls.disposals += 1;
          },
        };
      },
    }),
  });

  return { calls, container, auth, api, sync };
}

test("TimeTracker host reuses signed CRM runtime inputs", async () => {
  const fixture = createFixture();
  const ready = await fixture.sync({
    container: fixture.container,
    auth: fixture.auth,
    api: fixture.api,
    userId,
    workspaceId,
    html: "<section data-tt-application-root>Attendance</section>",
    screen: { type: "overview", overview: { activeCount: 2 } },
  });

  assert.equal(ready, true);
  assert.equal(fixture.calls.mounts.length, 1);
  assert.equal(fixture.calls.mounts[0].target, fixture.container);
  assert.equal(fixture.calls.mounts[0].options.auth, fixture.auth);
  assert.equal(fixture.calls.mounts[0].options.api, fixture.api);
  assert.equal(fixture.calls.mounts[0].options.userId, userId);
  assert.equal(fixture.calls.mounts[0].options.workspaceId, workspaceId);
  assert.match(fixture.calls.mounts[0].options.html, /Attendance/);
  assert.equal(fixture.calls.mounts[0].options.screen.type, "overview");
  assert.equal(fixture.calls.stylesheetLoads, 1);
});

test("same-route renders update the existing React root", async () => {
  const fixture = createFixture();
  const input = {
    container: fixture.container,
    auth: fixture.auth,
    api: fixture.api,
    userId,
    workspaceId,
    html: "<section>Clock</section>",
    screen: null,
  };
  const overviewScreen = { type: "overview", overview: { activeCount: 4 } };

  await fixture.sync(input);
  await fixture.sync({
    ...input,
    html: "<section>Overview</section>",
    screen: overviewScreen,
  });

  assert.equal(fixture.calls.mounts.length, 1);
  assert.deepEqual(fixture.calls.updates, [
    { html: "<section>Overview</section>", screen: overviewScreen },
  ]);
  assert.equal(fixture.calls.disposals, 0);
  assert.equal(fixture.calls.stylesheetLoads, 1);
});

test("route and identity changes dispose the React root", async () => {
  const fixture = createFixture();
  const input = {
    container: fixture.container,
    auth: fixture.auth,
    api: fixture.api,
    userId,
    workspaceId,
    html: "<section>Clock</section>",
  };

  await fixture.sync(input);
  await fixture.sync({ container: null });
  assert.equal(fixture.calls.disposals, 1);

  await fixture.sync(input);
  await fixture.sync({
    ...input,
    auth: {
      isSignedIn: true,
      userId: "ed2ef1bc-50ea-4eea-8b83-2d6ec8434797",
    },
  });
  assert.equal(fixture.calls.disposals, 2);
});

test("stale async mounts cannot replace a newer route", async () => {
  let resolveHost;
  let disposeCount = 0;
  const container = { id: "first" };
  const auth = { isSignedIn: true, userId };
  const api = {};
  const sync = createTimeTrackerReactHostSync({
    loadStylesheet: async () => {},
    loadHost: () =>
      new Promise((resolve) => {
        resolveHost = resolve;
      }),
  });

  const pending = sync({
    container,
    auth,
    api,
    userId,
    workspaceId,
    html: "Clock",
  });
  await Promise.resolve();
  await sync({ container: null });
  resolveHost({
    mountTimeTrackerReactHost() {
      return {
        ready: Promise.resolve(true),
        dispose() {
          disposeCount += 1;
        },
      };
    },
  });

  assert.equal(await pending, false);
  assert.equal(disposeCount, 0);
});

test("the CRM route provides a React mount point", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  assert.match(app, /TIMETRACKER_REACT_HOST_MARKUP/);
  assert.match(app, /syncTimeTrackerReact/);
  assert.match(app, /screen:timeTrackerReactScreen/);
  assert.match(TIMETRACKER_REACT_HOST_MARKUP, /id="timetracker-react-host"/);
  assert.match(TIMETRACKER_REACT_HOST_MARKUP, /Loading TimeTracker/);
});

test("Overview receives a structured screen model and keeps native markup as fallback", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const component = readFileSync(
    "frontend/apps/TimeTracker/ui/TimeTrackerApp.js",
    "utf8",
  );
  const overview = readFileSync(
    "frontend/apps/TimeTracker/ui/components/TimeTrackerOverview.js",
    "utf8",
  );

  assert.match(app, /timeTrackerDisplaySnapshot\(\)/);
  assert.match(app, /timeTrackerReactScreen\s*=\s*overviewSnapshot\?\.status/);
  assert.match(app, /screen:timeTrackerReactScreen/);

  const bridgeStart = app.indexOf(
    "const overviewSnapshot = state.ttView === 'overview'",
  );
  const bridgeEnd = app.indexOf(
    "timeTrackerReactMarkup = renderTimeTrackerNative",
    bridgeStart,
  );
  assert.ok(bridgeStart >= 0 && bridgeEnd > bridgeStart);
  const overviewBridge = app.slice(bridgeStart, bridgeEnd);
  assert.match(overviewBridge, /timeTrackerDisplaySnapshot\(\)/);
  assert.doesNotMatch(overviewBridge, /\.rpc\s*\(|fetch\s*\(/);
  assert.match(component, /screen\?\.type === "overview"/);
  assert.match(component, /h\(TimeTrackerOverviewScreen, screen\)/);
  assert.match(component, /dangerouslySetInnerHTML/);
  assert.match(overview, /export function TimeTrackerOverviewScreen/);
  assert.doesNotMatch(overview, /dangerouslySetInnerHTML|innerHTML/);
});
test("the bridge adds no migrations or alternate clients", () => {
  const host = readFileSync("frontend/time-tracker-react-host.js", "utf8");
  const mount = readFileSync("frontend/apps/TimeTracker/ui/mount.js", "utf8");
  const component = readFileSync(
    "frontend/apps/TimeTracker/ui/TimeTrackerApp.js",
    "utf8",
  );

  assert.doesNotMatch(
    host + mount + component,
    /createClient\s*\(|supabase\.createClient/,
  );
  assert.doesNotMatch(host + mount + component, /fetch\s*\(|\.rpc\s*\(/);
  assert.match(mount, /createCrmRuntime/);
  assert.match(component, /CrmRuntimeProvider/);
});

test("failed bundle loads fall back to native TimeTracker markup", async () => {
  const container = { innerHTML: "" };
  const html =
    "<section data-tt-application-root>Native attendance view</section>";
  const sync = createTimeTrackerReactHostSync({
    loadStylesheet: async () => {},
    loadHost: async () => {
      throw new Error("bundle unavailable");
    },
  });

  const previousError = console.error;
  console.error = () => {};
  try {
    const result = await sync({
      container,
      auth: { isSignedIn: true, userId },
      api: {},
      userId,
      workspaceId,
      html,
    });
    assert.equal(result, false);
    assert.equal(container.innerHTML, html);
  } finally {
    console.error = previousError;
  }
});

test("TimeTracker code loads only when requested and deduplicates in-flight routes", async () => {
  let count = 0;
  let finish;
  const expected = { renderTimeTrackerNative() {} };
  const loader = createTimeTrackerUiLoader(() => {
    count++;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  assert.equal(loader.read(), undefined);
  assert.equal(count, 0);
  const first = loader.prepare();
  assert.equal(loader.prepare(), first);
  await Promise.resolve();
  assert.equal(count, 1);
  assert.equal(loader.read(), undefined);
  finish(expected);
  assert.equal(await first, expected);
  assert.equal(loader.read(), expected);
  assert.equal(await loader.prepare(), expected);
  assert.equal(count, 1);
});

test("a failed or abandoned load does not retain a failed TimeTracker presentation", async () => {
  let count = 0;
  const expected = { renderTimeTrackerNative() {} };
  const loader = createTimeTrackerUiLoader(() => {
    if (++count === 1) throw new Error("Unavailable code");
    return expected;
  });
  await assert.rejects(loader.prepare(), /Unavailable code/);
  assert.equal(loader.read(), undefined);
  assert.equal(await loader.prepare(), expected);
  assert.equal(count, 2);
});

test("the route-owned module exposes the actual Clock, Log, OT, Reports and section renderer", async () => {
  const presentation = await createTimeTrackerUiLoader().prepare();
  assert.equal(typeof presentation.renderTimeTrackerNative, "function");
  assert.equal(typeof presentation.syncTimeTrackerClockView, "function");
  assert.equal(typeof presentation.probeTimeTrackerMonitor, "function");
  assert.equal(typeof presentation.timeTrackerCalendarMonth, "function");
  assert.equal(typeof presentation.timeTrackerMyHoursWeek, "function");
});
