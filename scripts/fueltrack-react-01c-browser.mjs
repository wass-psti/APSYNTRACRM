#!/usr/bin/env node
/** CP-FT-REACT-01C — native React request registry and submission browser acceptance. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { FUELTRACK_REACT_HOST_MARKUP } from "../frontend/fueltrack-react-host.js";
import {
  FUELTRACK_V3_ID,
  fuelTrackV3ApplicationView,
} from "../frontend/fueltrack-v3-application.js";
import { fuelTrackRequestsModel } from "../frontend/fueltrack-v3-requests.js";
import { modelFuelTrackSignedRequests as fuelTrackSignedRequestsModel } from "../frontend/fueltrack-v3-signed-views.js";

const root = process.cwd();
const userId = "a1208d7e-8d27-4f77-947a-9c6fcd742ed0";
const workspaceId = "00000000-0000-4000-8000-000000000001";
const dateColumnId = "11111111-1111-4111-8111-111111111111";
const referenceColumnId = "22222222-2222-4222-8222-222222222222";
const litersColumnId = "33333333-3333-4333-8333-333333333333";
const pumpColumnId = "44444444-4444-4444-8444-444444444444";
const reconcileColumnId = "55555555-5555-4555-8555-555555555555";
const boardItemId = "66666666-6666-4666-8666-666666666666";
const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const containerRequestId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const todayParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).formatToParts(new Date());
const today = ["year", "month", "day"]
  .map((type) => todayParts.find((part) => part.type === type)?.value || "00")
  .join("-");

const generatedDirectory = resolve(
  root,
  "frontend/apps/FuelTrack/ui/generated",
);
const reactBundle = readFileSync(
  resolve(generatedDirectory, "fueltrack-react-host.js"),
);
const reactStyles = readFileSync(
  resolve(generatedDirectory, "fueltrack-react-host.css"),
);
const hostAdapter = readFileSync(
  resolve(root, "frontend/fueltrack-react-host.js"),
  "utf8",
);
const applicationStyles = readFileSync(
  resolve(root, "frontend/apsyntra-styles.bundle.css"),
);

const detail = {
  board: {
    id: FUELTRACK_V3_ID,
    name: "FuelTrack+ v3",
    status: "active",
    workspace_id: workspaceId,
    description: "[APSYNTRA:MODULE:fueltrack:v1] React acceptance fixture.",
  },
  items: [{
    id: boardItemId,
    board_id: FUELTRACK_V3_ID,
    title: "React acceptance fuel request",
    status: "Done",
    archived_at: null,
    created_at: today + "T01:00:00+08:00",
    notes: "Controlled request detail fixture",
  }],
  columns: [
    { id: dateColumnId, name: "Event Date", data_type: "date", system_key: null, visible: true },
    { id: referenceColumnId, name: "Fuel Event Ref", data_type: "text", system_key: null, visible: true },
    { id: litersColumnId, name: "Quantity Liters", data_type: "number", system_key: null, visible: true },
    { id: pumpColumnId, name: "Pump Ref", data_type: "text", system_key: null, visible: true },
    { id: reconcileColumnId, name: "Reconcile Status", data_type: "status", system_key: null, visible: true },
  ],
  values: [
    { item_id: boardItemId, column_id: dateColumnId, value: today },
    { item_id: boardItemId, column_id: referenceColumnId, value: "FT-01C-001" },
    { item_id: boardItemId, column_id: litersColumnId, value: 20 },
    { item_id: boardItemId, column_id: pumpColumnId, value: "PUMP-01C" },
    { item_id: boardItemId, column_id: reconcileColumnId, value: "Synchronized" },
  ],
};

const signedRows = [
  {
    id: requestId,
    kind: "vehicle",
    revision: 1,
    state: "submitted",
    requestor_name: "React Requestor",
    details: {
      plate: "FT-01C-001",
      owner: "Vehicle Owner",
      origin: "Cebu City",
      destination: "Mandaue",
      purpose: "Controlled React request acceptance",
      odometer: 12000,
      distance: 18.5,
    },
    created_at: today + "T01:00:00+08:00",
  },
  {
    id: containerRequestId,
    kind: "container",
    revision: 2,
    state: "approved",
    requestor_name: "Container Requestor",
    details: {
      containerCount: 3,
      responsiblePerson: "Fuel Attendant",
      purpose: "Controlled container request acceptance",
    },
    created_at: today + "T02:00:00+08:00",
  },
];

const snapshot = {
  status: "VERIFIED_READ",
  boardId: FUELTRACK_V3_ID,
  workspaceId,
  role: "Admin",
  rows: signedRows,
  summary: {
    total: 2,
    submitted: 1,
    approved: 1,
    rejected: 0,
    refuelingDone: 0,
    completed: 0,
    totalAmount: 0,
    totalLiters: 0,
    approvedToday: 0,
    rejectedToday: 0,
    decisionsToday: 0,
    pendingCount: 1,
    activeQueue: 1,
    completedToday: 0,
    overdueCount: 0,
  },
};

const boardFilters = {
  search: "",
  status: "all",
  from: "",
  to: "",
  sort: "newest",
  limit: 25,
  expandedId: boardItemId,
};
const signedFilters = {
  search: "",
  status: "all",
  from: "",
  to: "",
  sort: "newest",
  limit: 25,
  expandedId: requestId,
};

function makeScreen(section, signed, filters) {
  const backend = signed ? { snapshot } : {};
  const base = fuelTrackV3ApplicationView({
    detail,
    section,
    actorName: "React Browser Acceptance",
    requestsFilters: filters,
    backend,
  });

  if (section === "requests") {
    return {
      ...base,
      boardRequestsModel: signed ? null : fuelTrackRequestsModel(detail, filters),
      signedRequestsModel: signed
        ? fuelTrackSignedRequestsModel(base.signedSnapshot, filters)
        : null,
      requestFilters: filters,
    };
  }

  return {
    ...base,
    newRequestModel: {
      enabled: !!base.signedSnapshot,
      busy: false,
      message: "",
      receiptHref: base.signedSnapshot?.role === "Admin"
        ? "#/fueltrack/lightfuels"
        : null,
    },
  };
}

const boardRequests = makeScreen("requests", false, boardFilters);
const signedRequests = makeScreen("requests", true, signedFilters);
const signedNewRequest = makeScreen("new-request", true, {});
const boardNewRequest = makeScreen("new-request", false, {});

const html = "<!doctype html>\n"
  + "<html lang=\"en\"><head><meta charset=\"utf-8\">"
  + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
  + "<link rel=\"stylesheet\" href=\"/application.css\">"
  + "</head><body><main id=\"app\" class=\"aps-app-reference\">" + FUELTRACK_REACT_HOST_MARKUP + "</main>"
  + "<script type=\"module\" src=\"/bootstrap.js\"></script></body></html>";

const server = createServer((request, response) => {
  const path = new URL(request.url || "/", "http://127.0.0.1").pathname;

  if (path === "/") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(html);
    return;
  }

  if (path === "/bootstrap.js") {
    response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    response.end(
      'import { syncFuelTrackReact } from "/fueltrack-react-adapter.js";'
      + "window.syncFuelTrackReact = syncFuelTrackReact;",
    );
    return;
  }

  const assets = {
    "/fueltrack-react-adapter.js": [hostAdapter, "text/javascript; charset=utf-8"],
    "/apps/FuelTrack/ui/generated/fueltrack-react-host.js": [reactBundle, "text/javascript; charset=utf-8"],
    "/apps/FuelTrack/ui/generated/fueltrack-react-host.css": [reactStyles, "text/css; charset=utf-8"],
    "/application.css": [applicationStyles, "text/css; charset=utf-8"],
  };
  const asset = assets[path];

  if (!asset) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  response.writeHead(200, { "content-type": asset[1] });
  response.end(asset[0]);
});

await new Promise((resolveListen) => {
  server.listen(0, "127.0.0.1", resolveListen);
});

const address = server.address();
assert.ok(address && typeof address === "object");
const origin = "http://127.0.0.1:" + address.port;
const browser = await chromium.launch({ headless: true });
const pageErrors = [];
const consoleErrors = [];
let checks = 0;
let page;

async function mountScreen(screen) {
  assert.equal(
    await page.locator("[data-fueltrack-react-mount]").count(),
    1,
    "The production FuelTrack mount markup must be present",
  );
  const ready = await page.evaluate(async ({ nextScreen, nextUserId, nextWorkspaceId }) => {
    const container = document.querySelector("[data-fueltrack-react-mount]");
    if (!container) throw new Error("The production FuelTrack mount element is missing.");
    const auth = { isSignedIn: true, userId: nextUserId };
    const html = "<section>FuelTrack compatibility fallback</section>";
    let activeScreen = { ...nextScreen };
    window.__fuelTrackFilterPatches = [];
    window.__fuelTrackScreen = activeScreen;
    window.__fuelTrackAuth = auth;
    activeScreen.onRequestFilterChange = (patch) => {
      window.__fuelTrackFilterPatches.push(patch);
      const filters = { ...(activeScreen.requestFilters || {}), ...patch };
      activeScreen = { ...activeScreen, requestFilters: filters };
      if (activeScreen.boardRequestsModel) {
        activeScreen.boardRequestsModel = {
          ...activeScreen.boardRequestsModel,
          filters,
        };
      }
      if (activeScreen.signedRequestsModel) {
        activeScreen.signedRequestsModel = {
          ...activeScreen.signedRequestsModel,
          filters: { ...activeScreen.signedRequestsModel.filters, ...patch },
        };
      }
      window.__fuelTrackScreen = activeScreen;
      void window.syncFuelTrackReact({
        container,
        auth,
        userId: nextUserId,
        workspaceId: nextWorkspaceId,
        html,
        screen: activeScreen,
      });
    };
    window.__fuelTrackContainer = container;
    window.__fuelTrackFallbackHtml = html;
    return await window.syncFuelTrackReact({
      container,
      auth,
      userId: nextUserId,
      workspaceId: nextWorkspaceId,
      html,
      screen: activeScreen,
    });
  }, { nextScreen: screen, nextUserId: userId, nextWorkspaceId: workspaceId });

  assert.equal(ready, true, "React host must mount successfully");
  assert.equal(
    await page.locator('[data-fueltrack-renderer="react"]').count(),
    1,
    "Requests and New Fuel Request must use the native React renderer",
  );
  checks += 2;
}

async function disposeScreen() {
  await page.evaluate(async () => {
    await window.syncFuelTrackReact({});
  });
}

async function assertResponsive(label) {
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflow, false, label + " must not overflow at " + width + "px");
    checks += 1;
  }
}

try {
  page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto(origin);
  await page.waitForFunction(
    () => typeof window.syncFuelTrackReact === "function",
  );

  await mountScreen(boardRequests);
  assert.match(await page.locator(".ft3-app-body").innerText(), /All Requests/);
  assert.match(await page.locator(".ft3-app-body").innerText(), /Request Log/);
  assert.equal(await page.locator(".ft3-request-stat").count(), 4);
  assert.equal(await page.locator(".ft3-request-filter").count(), 6);
  assert.equal(await page.locator(".ft3-request-row").count(), 1);
  assert.match(await page.locator(".ft3-request-detail").innerText(), /Controlled request detail fixture/);
  assert.equal(await page.locator("#ft3-request-search").count(), 1);
  await page.locator("#ft3-request-search").fill("FT-01C");
  await page.waitForFunction(
    () => window.__fuelTrackFilterPatches.some((patch) => patch.search === "FT-01C"),
  );
  assert.equal(await page.locator("#ft3-request-search").inputValue(), "FT-01C");
  assert.equal(await page.locator("#ft3-request-from").count(), 1);
  await page.locator("#ft3-request-from").fill(today);
  await page.waitForFunction(
    (day) => window.__fuelTrackFilterPatches.some((patch) => patch.from === day),
    today,
  );
  assert.equal(await page.locator("#ft3-request-to").count(), 1);
  assert.equal(await page.locator('[data-action="ft3-request-copy"]').count(), 1);
  assert.equal(await page.locator('[data-action="ft3-request-export"]').count(), 1);
  await assertResponsive("Board-only request registry");
  checks += 10;
  await disposeScreen();

  await mountScreen(signedRequests);
  assert.match(await page.locator(".ft3-app-body").innerText(), /Verified signed data/);
  assert.match(await page.locator(".ft3-app-body").innerText(), /React Requestor/);
  assert.equal(await page.locator(".ft3-request-stat").count(), 6);
  assert.equal(await page.locator(".ft3-request-filter").count(), 6);
  assert.equal(await page.locator(".ft3-request-row").count(), 2);
  assert.match(await page.locator(".ft3-request-detail").innerText(), /Cebu City/);
  assert.equal(await page.locator("#ft3-signed-request-search").count(), 1);
  await page.locator("#ft3-signed-request-search").fill("React Requestor");
  await page.waitForFunction(
    () => window.__fuelTrackFilterPatches.some((patch) => patch.search === "React Requestor"),
  );
  assert.equal(await page.locator("#ft3-signed-request-search").inputValue(), "React Requestor");
  assert.equal(await page.locator('[data-action="ft3-signed-request-more"]').count(), 0);
  await assertResponsive("Signed request registry");
  checks += 8;
  await disposeScreen();

  await mountScreen(signedNewRequest);
  assert.equal(await page.locator("#ft3-new-request-form").count(), 1);
  assert.equal(await page.locator("#ft3-mode-vehicle").isChecked(), true);
  assert.equal(await page.locator("#ft3-mode-vehicle").getAttribute("name"), "ft3-fuel-mode");
  assert.equal(await page.locator("#ft3-mode-container").getAttribute("name"), "ft3-fuel-mode");
  assert.equal(await page.locator("#ft3-plate option").count(), 39);
  assert.equal(await page.locator("#ft3-owner option").count(), 39);
  assert.equal(await page.locator("#ft3-plate").getAttribute("name"), "ft3-plate");
  assert.equal(await page.locator("#ft3-owner").getAttribute("name"), "ft3-owner");
  assert.equal(await page.locator("#ft3-plate").isVisible(), true);
  assert.equal(await page.locator("#ft3-quantity").isVisible(), false);
  await page.locator("#ft3-plate").selectOption({ index: 1 });
  const selectedPlate = await page.locator("#ft3-plate").inputValue();
  assert.equal(await page.locator("#ft3-origin").count(), 1);
  assert.equal(await page.locator("#ft3-origin").getAttribute("name"), "ft3-origin");
  assert.equal(await page.locator("#ft3-destination").count(), 1);
  assert.equal(await page.locator("#ft3-destination").getAttribute("name"), "ft3-destination");
  assert.equal(await page.locator("#ft3-odometer").count(), 1);
  assert.equal(await page.locator("#ft3-odometer").getAttribute("name"), "ft3-odometer");
  assert.equal(await page.locator("#ft3-distance").count(), 1);
  assert.equal(await page.locator("#ft3-distance").getAttribute("name"), "ft3-distance");
  assert.equal(await page.locator("#ft3-purpose").count(), 1);
  assert.equal(await page.locator("#ft3-purpose").getAttribute("name"), "purpose");
  assert.equal(await page.locator(".ft3-new-submit").isDisabled(), false);
  assert.equal(await page.locator(".ft3-new-next-steps li").count(), 3);
  await page.locator("#ft3-mode-container").check();
  assert.equal(await page.locator("#ft3-quantity option").count(), 12);
  assert.equal(await page.locator("#ft3-quantity").getAttribute("name"), "ft3-quantity");
  assert.equal(await page.locator("#ft3-custom-count").getAttribute("name"), "customCount");
  assert.equal(await page.locator("#ft3-responsible").getAttribute("name"), "ft3-responsible");
  assert.equal(await page.locator("#ft3-container-purpose").getAttribute("name"), "containerPurpose");
  assert.equal(await page.locator("#ft3-plate").isVisible(), false);
  assert.equal(await page.locator("#ft3-quantity").isVisible(), true);
  assert.equal(await page.locator("#ft3-plate").inputValue(), selectedPlate);
  assert.equal(await page.locator("#ft3-responsible option").count(), 39);
  assert.equal(await page.locator("#ft3-container-purpose").count(), 1);
  assert.equal(await page.locator("#ft3-custom-count").count(), 1);
  await page.locator("#ft3-quantity").selectOption("custom");
  assert.equal(await page.locator(".ft3-new-custom-count").isVisible(), true);
  await page.locator("#ft3-custom-count").fill("12");
  await page.locator("#ft3-mode-vehicle").check();
  assert.equal(await page.locator("#ft3-custom-count").inputValue(), "12");
  assert.equal(await page.locator("#ft3-plate").count(), 1);
  assert.equal(await page.locator("#ft3-plate").isVisible(), true);
  assert.equal(await page.locator("#ft3-plate").inputValue(), selectedPlate);
  assert.equal(await page.locator("#ft3-quantity").count(), 1);
  assert.equal(await page.locator("#ft3-quantity").isVisible(), false);
  assert.equal(await page.locator(".ft3-receipt-action").getAttribute("href"), "#/fueltrack/lightfuels");
  await assertResponsive("Signed New Fuel Request");
  checks += 32;
  await disposeScreen();

  await mountScreen(boardNewRequest);
  assert.equal(await page.locator("#ft3-new-request-form").count(), 0);
  assert.equal(await page.locator(".ft3-new-submit").isDisabled(), true);
  assert.match(await page.locator(".ft3-new-submit").innerText(), /connect signed service first/);
  assert.equal(await page.locator('[data-action="ft3-retry-backend"]').count(), 1);
  await assertResponsive("Board-only New Fuel Request");
  checks += 4;

  assert.deepEqual(pageErrors, [], "React requests must not throw browser errors");
  assert.deepEqual(consoleErrors, [], "React requests must not log browser errors");
  console.log(JSON.stringify({
    milestone: "CP-FT-REACT-01C",
    result: "PASS",
    browser: "Chromium",
    viewports: [1440, 768, 390, 360],
    cases: [
      "board-only request registry",
      "signed request registry",
      "signed vehicle and container request form",
      "board-only submission fallback",
    ],
    checks,
  }));
} finally {
  await browser.close();
  await new Promise((resolveClose, rejectClose) => {
    server.close((error) => error ? rejectClose(error) : resolveClose());
  });
}
