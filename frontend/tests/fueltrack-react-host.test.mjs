import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createFuelTrackReactHostSync,
  FUELTRACK_REACT_HOST_MARKUP,
} from "../fueltrack-react-host.js";

const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
const workspaceId = "00000000-0000-4000-8000-000000000001";

function createFixture() {
  const calls = {
    mounts: [],
    updates: [],
    disposals: 0,
    stylesheetLoads: 0,
  };
  const container = {
    id: "fueltrack-react-host",
    innerHTML: "",
    isConnected: true,
  };
  const auth = { isSignedIn: true, userId };
  const api = {};
  const sync = createFuelTrackReactHostSync({
    loadStylesheet: async () => {
      calls.stylesheetLoads += 1;
    },
    loadHost: async () => ({
      mountFuelTrackReactHost(target, options) {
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

const screen = {
  available: true,
  section: "dashboard",
  actorName: "FuelTrack User",
  modeLabel: "Board-only fallback",
  backendBusy: false,
  backendError: "",
  preflightBusy: false,
  preflight: null,
  tabs: [],
  contentHtml: "<section>Dashboard</section>",
};

test("FuelTrack integration preserves the existing TimeTracker API contract", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const timeTrackerStart = app.indexOf(
    "syncTimeTrackerReact({\n  container:timeTrackerReactContainer,",
  );
  const timeTrackerEnd = app.indexOf("}).then", timeTrackerStart);
  assert.ok(timeTrackerStart >= 0 && timeTrackerEnd > timeTrackerStart);
  const timeTrackerCall = app.slice(timeTrackerStart, timeTrackerEnd);
  assert.match(
    timeTrackerCall,
    /auth,api:db,userId:state\.context\?\.user_id,workspaceId:state\.context\?\.workspace_id,/,
  );

  const fuelTrackStart = app.indexOf(
    "syncFuelTrackReact({\n  container:fuelTrackReactContainer,",
  );
  const fuelTrackEnd = app.indexOf("});", fuelTrackStart);
  assert.ok(fuelTrackStart >= 0 && fuelTrackEnd > fuelTrackStart);
  const fuelTrackCall = app.slice(fuelTrackStart, fuelTrackEnd);
  assert.match(
    fuelTrackCall,
    /auth,userId:state\.context\?\.user_id,workspaceId:state\.context\?\.workspace_id\|\|''/,
  );
  assert.doesNotMatch(fuelTrackCall, /api:db/);
});

test("FuelTrack host mounts through the existing signed identity without an API client", async () => {
  const fixture = createFixture();
  const ready = await fixture.sync({
    container: fixture.container,
    auth: fixture.auth,
    api: fixture.api,
    userId,
    workspaceId,
    html: "<section>Legacy fallback</section>",
    screen,
  });

  assert.equal(ready, true);
  assert.equal(fixture.calls.mounts.length, 1);
  assert.equal(fixture.calls.mounts[0].target, fixture.container);
  assert.equal(fixture.calls.mounts[0].options.auth, fixture.auth);
  assert.equal(fixture.calls.mounts[0].options.api, undefined);
  assert.equal(fixture.calls.mounts[0].options.userId, userId);
  assert.equal(fixture.calls.mounts[0].options.workspaceId, undefined);
  assert.equal(fixture.calls.mounts[0].options.screen, screen);
  assert.equal(fixture.calls.stylesheetLoads, 1);
});

test("board-only rendering does not require a live API client or workspace projection", async () => {
  const fixture = createFixture();
  const ready = await fixture.sync({
    container: fixture.container,
    auth: fixture.auth,
    api: null,
    userId,
    workspaceId: "",
    html: "<section>Board-only fallback</section>",
    screen,
  });

  assert.equal(ready, true);
  assert.equal(fixture.calls.mounts.length, 1);
  assert.equal(fixture.calls.mounts[0].options.api, undefined);
  assert.equal(fixture.calls.mounts[0].options.workspaceId, undefined);
});

test("same-route renders update the existing React root", async () => {
  const fixture = createFixture();
  const input = {
    container: fixture.container,
    auth: fixture.auth,
    api: fixture.api,
    userId,
    workspaceId,
    html: "<section>Legacy dashboard</section>",
    screen,
  };
  await fixture.sync(input);
  const nextScreen = { ...screen, section: "analytics" };
  await fixture.sync({ ...input, screen: nextScreen });

  assert.equal(fixture.calls.mounts.length, 1);
  assert.deepEqual(fixture.calls.updates, [{ screen: nextScreen }]);
  assert.equal(fixture.calls.disposals, 0);
  assert.equal(fixture.calls.stylesheetLoads, 1);
});

test("route and signed identity changes dispose the previous React root", async () => {
  const fixture = createFixture();
  const input = {
    container: fixture.container,
    auth: fixture.auth,
    api: fixture.api,
    userId,
    workspaceId,
    html: "<section>Legacy dashboard</section>",
    screen,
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

test("workspace changes remount without forwarding workspace identity to the React view", async () => {
  const fixture = createFixture();
  const input = {
    container: fixture.container,
    auth: fixture.auth,
    userId,
    workspaceId,
    screen,
  };
  assert.equal(await fixture.sync(input), true);
  assert.equal(await fixture.sync({ ...input, workspaceId: "" }), true);
  assert.equal(fixture.calls.disposals, 1);
  assert.equal(fixture.calls.mounts.length, 2);
  for (const mount of fixture.calls.mounts) {
    assert.deepEqual(mount.options, { auth: fixture.auth, userId, screen });
  }
});

test("stale async mounts cannot replace a newer route", async () => {
  let resolveHost;
  let mountCount = 0;
  const container = { id: "fueltrack-react-host", innerHTML: "", isConnected: true };
  const auth = { isSignedIn: true, userId };
  const sync = createFuelTrackReactHostSync({
    loadStylesheet: async () => {},
    loadHost: () =>
      new Promise((resolve) => {
        resolveHost = resolve;
      }),
  });

  const pending = sync({
    container,
    auth,
    api: {},
    userId,
    workspaceId,
    html: "Legacy",
    screen,
  });
  await Promise.resolve();
  await sync({ container: null });
  resolveHost({
    mountFuelTrackReactHost() {
      mountCount += 1;
      return { ready: Promise.resolve(true), dispose() {} };
    },
  });

  assert.equal(await pending, false);
  assert.equal(mountCount, 0);
});

test("failed React bundle loading preserves the existing FuelTrack renderer", async () => {
  const container = { innerHTML: "" };
  const html = "<section>Existing FuelTrack screen</section>";
  const sync = createFuelTrackReactHostSync({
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
      screen,
    });
    assert.equal(result, false);
    assert.equal(container.innerHTML, html);
  } finally {
    console.error = previousError;
  }
});

test("the CRM route exposes all seven native React sections and preserves the compatibility bridge", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const application = readFileSync("frontend/fueltrack-v3-application.js", "utf8");
  const component = readFileSync(
    "frontend/apps/FuelTrack/ui/FuelTrackApp.tsx",
    "utf8",
  );
  const dashboard = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackDashboard.tsx",
    "utf8",
  );
  const analytics = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackAnalytics.tsx",
    "utf8",
  );
  const requests = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackRequests.tsx",
    "utf8",
  );
  const newRequest = readFileSync(
    "frontend/apps/FuelTrack/ui/components/FuelTrackNewRequest.tsx",
    "utf8",
  );
  const approvals = readFileSync("frontend/apps/FuelTrack/ui/components/FuelTrackApprovals.tsx", "utf8");
  const lightFuels = readFileSync("frontend/apps/FuelTrack/ui/components/FuelTrackLightFuels.tsx", "utf8");
  const activity = readFileSync("frontend/apps/FuelTrack/ui/components/FuelTrackActivity.tsx", "utf8");
  const mount = readFileSync(
    "frontend/apps/FuelTrack/ui/mount.ts",
    "utf8",
  );
  const host = readFileSync("frontend/fueltrack-react-host.js", "utf8");
  assert.match(app, /FUELTRACK_REACT_HOST_MARKUP/);
  assert.match(app, /syncFuelTrackReact/);
  assert.match(app, /screen:fuelTrackReactScreen/);
  assert.match(app, /fueltrack-react-host\.js\?v=cp-ft-react-02a/);
  assert.match(application, /modelFuelTrackSignedRequests/);
  assert.match(application, /signedRequestsModel/);
  assert.match(application, /newRequestModel/);
  assert.match(application, /approvalsModel/);
  assert.match(application, /lightFuelsModel/);
  assert.match(application, /activityModel/);
  assert.match(app, /onRequestFilterChange:/);
  assert.match(FUELTRACK_REACT_HOST_MARKUP, /id="fueltrack-react-host"/);
  assert.match(component, /FuelTrackNavigation/);
  assert.match(component, /<FuelTrackDashboard/);
  assert.match(component, /<FuelTrackAnalytics/);
  assert.match(component, /<FuelTrackRequests/);
  assert.match(component, /<FuelTrackNewRequest/);
  assert.match(component, /<FuelTrackApprovals/);
  assert.match(component, /<FuelTrackLightFuels/);
  assert.match(component, /<FuelTrackActivity/);
  assert.match(component, /data-fueltrack-renderer/);
  assert.doesNotMatch(dashboard, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(analytics, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(requests, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(newRequest, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(approvals, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(lightFuels, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(activity, /dangerouslySetInnerHTML|innerHTML/);
  assert.match(requests, /onFilterChange\?\.\(\{/);
  assert.match(newRequest, /ft3-new-request-form/);
  assert.doesNotMatch(mount, /workspaceId/);
  assert.match(host, /active\.workspaceId === workspaceId/);
  assert.match(host, /mountFuelTrackReactHost\(container, \{\s*auth,\s*userId,\s*screen:/);
  assert.doesNotMatch(host, /mountFuelTrackReactHost\(container, \{\s*auth,\s*userId,\s*workspaceId/);
});
