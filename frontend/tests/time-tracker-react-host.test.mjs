import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createTimeTrackerReactHostSync,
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
  const overview = { peopleCount: 1 };
  const access = { name: "Signed Operator" };
  const now = new Date("2026-12-07T02:00:00.000Z");
  const filters = { search: "Operator" };
  const ready = await fixture.sync({
    container: fixture.container,
    auth: fixture.auth,
    api: fixture.api,
    userId,
    workspaceId,
    html: "<section data-tt-application-root>Attendance</section>",
    overview,
    access,
    now,
    filters,
  });

  assert.equal(ready, true);
  assert.equal(fixture.calls.mounts.length, 1);
  assert.equal(fixture.calls.mounts[0].target, fixture.container);
  assert.equal(fixture.calls.mounts[0].options.auth, fixture.auth);
  assert.equal(fixture.calls.mounts[0].options.api, fixture.api);
  assert.equal(fixture.calls.mounts[0].options.userId, userId);
  assert.equal(fixture.calls.mounts[0].options.workspaceId, workspaceId);
  assert.match(fixture.calls.mounts[0].options.html, /Attendance/);
  assert.equal(fixture.calls.mounts[0].options.overview, overview);
  assert.equal(fixture.calls.mounts[0].options.access, access);
  assert.equal(fixture.calls.mounts[0].options.now, now);
  assert.equal(fixture.calls.mounts[0].options.filters, filters);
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
    overview: null,
    access: null,
    now: new Date("2026-12-07T01:00:00.000Z"),
    filters: {},
  };
  const overview = { peopleCount: 2 };
  const now = new Date("2026-12-07T02:00:00.000Z");
  const filters = { search: "Teammate" };

  await fixture.sync(input);
  await fixture.sync({
    ...input,
    html: "<section>Overview</section>",
    overview,
    access: { name: "Signed Operator" },
    now,
    filters,
  });

  assert.equal(fixture.calls.mounts.length, 1);
  assert.deepEqual(fixture.calls.updates, [
    {
      html: "<section>Overview</section>",
      overview,
      access: { name: "Signed Operator" },
      now,
      filters,
    },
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
  assert.match(TIMETRACKER_REACT_HOST_MARKUP, /id="timetracker-react-host"/);
  assert.match(TIMETRACKER_REACT_HOST_MARKUP, /Loading TimeTracker/);
});

test("the bridge adds no migrations or alternate clients", () => {
  const host = readFileSync("frontend/time-tracker-react-host.js", "utf8");
  const mount = readFileSync("frontend/apps/TimeTracker/ui/mount.js", "utf8");
  const component = readFileSync(
    "frontend/apps/TimeTracker/ui/TimeTrackerApp.js",
    "utf8",
  );
  const overview = readFileSync(
    "frontend/apps/TimeTracker/ui/TimeTrackerOverview.js",
    "utf8",
  );

  assert.doesNotMatch(
    host + mount + component + overview,
    /createClient\s*\(|supabase\.createClient/,
  );
  assert.doesNotMatch(
    host + mount + component + overview,
    /fetch\s*\(|\.rpc\s*\(/,
  );
  assert.match(mount, /createCrmRuntime/);
  assert.match(component, /CrmRuntimeProvider/);
  assert.match(component, /createPortal/);
  assert.match(component, /TimeTrackerOverview/);
  assert.match(overview, /export function TimeTrackerOverview/);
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
