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
import { fuelTrackNewRequestPayload } from "../frontend/fueltrack-v3-new-request.js";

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

function makeUuid(index) {
  return "00000000-0000-4000-8000-" + String(index).padStart(12, "0");
}

const boardItems = Array.from({ length: 32 }, (_, index) => ({
  id: index === 0 ? boardItemId : makeUuid(100 + index),
  board_id: FUELTRACK_V3_ID,
  title: "React acceptance fuel request " + String(index + 1).padStart(2, "0"),
  status: index % 4 === 0
    ? "Done"
    : index % 4 === 1
      ? "Pending"
      : index % 4 === 2
        ? "Approved"
        : "Rejected",
  archived_at: null,
  created_at: new Date(Date.now() - index * 60 * 60 * 1000).toISOString(),
  notes: "Controlled request detail fixture " + String(index + 1),
}));
const boardLastItemId = boardItems[boardItems.length - 1].id;

const detail = {
  board: {
    id: FUELTRACK_V3_ID,
    name: "FuelTrack+ v3",
    status: "active",
    workspace_id: workspaceId,
    description: "[APSYNTRA:MODULE:fueltrack:v1] React acceptance fixture.",
  },
  items: boardItems,
  columns: [
    { id: dateColumnId, name: "Event Date", data_type: "date", system_key: null, visible: true },
    { id: referenceColumnId, name: "Fuel Event Ref", data_type: "text", system_key: null, visible: true },
    { id: litersColumnId, name: "Quantity Liters", data_type: "number", system_key: null, visible: true },
    { id: pumpColumnId, name: "Pump Ref", data_type: "text", system_key: null, visible: true },
    { id: reconcileColumnId, name: "Reconcile Status", data_type: "status", system_key: null, visible: true },
  ],
  values: boardItems.flatMap((item, index) => [
    { item_id: item.id, column_id: dateColumnId, value: today },
    { item_id: item.id, column_id: referenceColumnId, value: "FT-01C-" + String(index + 1).padStart(3, "0") },
    { item_id: item.id, column_id: litersColumnId, value: 20 + index },
    { item_id: item.id, column_id: pumpColumnId, value: "PUMP-" + String(index + 1).padStart(2, "0") },
    { item_id: item.id, column_id: reconcileColumnId, value: "Synchronized" },
  ]),
};

const signedRows = Array.from({ length: 30 }, (_, index) => {
  const kind = index % 2 === 0 ? "vehicle" : "container";
  const state = index < 12
    ? "submitted"
    : index < 20
      ? "approved"
      : index < 25
        ? "refueling_done"
        : index < 28
          ? "completed"
          : "rejected";
  const details = kind === "vehicle"
    ? {
        plate: index === 0 ? "FT-01C-001" : "FT-" + String(index + 1).padStart(3, "0"),
        owner: "Vehicle Owner",
        origin: "Cebu City",
        destination: "Mandaue",
        purpose: index === 0
          ? "Controlled React request acceptance"
          : "Controlled vehicle request " + String(index + 1),
        odometer: 12000 + index,
        distance: 18.5,
      }
    : {
        containerCount: index === 1 ? 3 : index + 1,
        responsiblePerson: "Fuel Attendant",
        purpose: index === 1
          ? "Controlled container request acceptance"
          : "Controlled container request " + String(index + 1),
      };

  return {
    id: index === 0
      ? requestId
      : index === 1
        ? containerRequestId
        : makeUuid(300 + index),
    kind,
    revision: index + 1,
    state,
    requestor_name: index === 0
      ? "React Requestor"
      : index === 1
        ? "Container Requestor"
        : "FuelTrack Requestor " + String(index + 1).padStart(2, "0"),
    details,
    created_at: new Date(Date.now() - index * 60 * 1000).toISOString(),
  };
});
const oldestRequestId = signedRows[signedRows.length - 1].id;

const snapshot = {
  status: "VERIFIED_READ",
  boardId: FUELTRACK_V3_ID,
  workspaceId,
  role: "Admin",
  rows: signedRows,
  summary: {
    total: 30,
    submitted: 12,
    approved: 8,
    rejected: 2,
    refuelingDone: 5,
    completed: 3,
    totalAmount: 0,
    totalLiters: 0,
    approvedToday: 0,
    rejectedToday: 0,
    decisionsToday: 0,
    pendingCount: 12,
    activeQueue: 20,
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
      requestFilters: filters,
    };
  }

  return base;
}

const boardRequests = makeScreen("requests", false, boardFilters);
const signedRequests = makeScreen("requests", true, signedFilters);
const signedNewRequest = makeScreen("new-request", true, {});
const boardNewRequest = makeScreen("new-request", false, {});

const html = "<!doctype html>\n"
  + "<html lang=\"en\"><head><meta charset=\"utf-8\"><link rel=\"icon\" href=\"data:,\">"
  + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
  + "<link rel=\"stylesheet\" href=\"/application.css\">"
  + "</head><body><main id=\"app\" class=\"aps-app-reference\">" + FUELTRACK_REACT_HOST_MARKUP + "</main>"
  + "<script type=\"module\" src=\"/bootstrap.js\"></script></body></html>";

// The host loads the real shared stylesheet and its relative font URLs in production.
const referenceFontAssets = {
  "/fund-tracker-fonts.css": [readFileSync(resolve(root, "frontend/fund-tracker-fonts.css")), "text/css; charset=utf-8"],
  "/assets/fonts/PlusJakartaSans-Latin-Variable.woff2": [readFileSync(resolve(root, "frontend/assets/fonts/PlusJakartaSans-Latin-Variable.woff2")), "font/woff2"],
  "/assets/fonts/PlusJakartaSans-LatinExt-Variable.woff2": [readFileSync(resolve(root, "frontend/assets/fonts/PlusJakartaSans-LatinExt-Variable.woff2")), "font/woff2"],
};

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
    ...referenceFontAssets,
    "/fueltrack-react-adapter.js": [hostAdapter, "text/javascript; charset=utf-8"],
    "/board/presentation/loading.js": [readFileSync(resolve(root, "frontend/board/presentation/loading.js")), "text/javascript; charset=utf-8"],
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
    window.__fuelTrackActionEvents = [];
    if (!window.__fuelTrackActionListener) {
      window.__fuelTrackActionListener = (event) => {
        const target = event.target?.closest?.("[data-action]");
        if (!target) return;
        window.__fuelTrackActionEvents.push({
          action: target.getAttribute("data-action"),
          status: target.getAttribute("data-status"),
          id: target.getAttribute("data-id"),
        });
      };
      document.querySelector("#app")?.addEventListener(
        "click",
        window.__fuelTrackActionListener,
      );
    }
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

function makeFormProxy(values) {
  return {
    querySelector(selector) {
      if (selector === '[name="ft3-fuel-mode"]:checked') {
        return values.kind ? { value: values.kind } : null;
      }
      const id = selector.startsWith("#") ? selector.slice(1) : "";
      return Object.prototype.hasOwnProperty.call(values, id)
        ? { value: values[id] }
        : null;
    },
  };
}

async function assertResponsive(label) {
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    if (overflow) {
      const offenders = await page.evaluate(() => [...document.querySelectorAll("#fueltrack-react-host *")]
        .map(el => ({ element: el.tagName, className: String(el.className), right: Math.round(el.getBoundingClientRect().right) }))
        .filter(el => el.right > window.innerWidth + 1).slice(0, 15));
      console.error("FuelTrack overflow diagnostics", JSON.stringify(offenders));
    }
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
  await page.waitForFunction(() => document.querySelector("link[data-ft-reference-fonts]")?.dataset.ftReferenceFonts === "ready");
  assert.ok(await page.evaluate(async () => {
    const faces = await document.fonts.load('400 12px "Plus Jakarta Sans"', "FuelTrack");
    return faces.length > 0 && faces.every(face => face.status === "loaded");
  }), "The shared Plus Jakarta Sans font must load from the fixture server");
  checks++;
  assert.match(await page.locator(".ft3-app-body").innerText(), /All Requests/);
  assert.match(await page.locator(".ft3-app-body").innerText(), /Request Log/);
  assert.equal(await page.locator(".ft3-request-stat").count(), 4);
  assert.equal(await page.locator(".ft3-request-filter").count(), 6);
  assert.equal(await page.locator(".ft3-request-row").count(), 25);
  assert.match(await page.locator(".ft3-request-detail").innerText(), /Controlled request detail fixture 1/);
  assert.equal(await page.locator("#ft3-request-search").count(), 1);
  await page.locator("#ft3-request-search").fill("FT-01C-001");
  await page.waitForFunction(
    () => window.__fuelTrackFilterPatches.some((patch) => patch.search === "FT-01C-001"),
  );
  assert.equal(await page.locator("#ft3-request-search").inputValue(), "FT-01C-001");
  await mountScreen(makeScreen("requests", false, {
    ...boardFilters,
    search: "FT-01C-001",
    expandedId: null,
  }));
  assert.equal(await page.locator(".ft3-request-row").count(), 1);
  assert.match(await page.locator(".ft3-request-row").innerText(), /FT-01C-001/);
  assert.equal(await page.locator("#ft3-request-from").count(), 1);
  await page.locator("#ft3-request-from").fill(today);
  await page.waitForFunction(
    (day) => window.__fuelTrackFilterPatches.some((patch) => patch.from === day),
    today,
  );
  assert.equal(await page.locator("#ft3-request-to").count(), 1);
  assert.equal(await page.locator('[data-action="ft3-request-copy"]').count(), 1);
  assert.equal(await page.locator('[data-action="ft3-request-export"]').count(), 1);

  await page.locator('[data-action="ft3-request-status"][data-status="done"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-request-status"),
  );
  const boardDoneFilters = {
    ...boardFilters,
    status: "done",
    search: "",
    from: "",
    to: "",
    expandedId: null,
  };
  await mountScreen(makeScreen("requests", false, boardDoneFilters));
  assert.equal(await page.locator(".ft3-request-row").count(), 8);
  assert.equal(await page.locator(".ft3-request-filter.is-active").count(), 1);
  assert.ok(
    (await page.locator(".ft3-status-pill").allTextContents()).every((value) => value === "Done"),
  );

  await page.locator('[data-action="ft3-request-sort"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-request-sort"),
  );
  const boardOldestFilters = {
    ...boardFilters,
    status: "all",
    sort: "oldest",
    search: "",
    from: "",
    to: "",
    expandedId: null,
  };
  await mountScreen(makeScreen("requests", false, boardOldestFilters));
  assert.match(await page.locator(".ft3-request-row").first().innerText(), /React acceptance fuel request 32/);

  await page.locator('.ft3-request-expand[data-id="' + boardLastItemId + '"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-request-expand"),
  );
  const boardExpandedFilters = { ...boardOldestFilters, expandedId: boardLastItemId };
  await mountScreen(makeScreen("requests", false, boardExpandedFilters));
  assert.match(await page.locator(".ft3-request-detail").innerText(), /Controlled request detail fixture 32/);

  await page.locator('[data-action="ft3-request-more"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-request-more"),
  );
  await mountScreen(makeScreen("requests", false, { ...boardExpandedFilters, limit: 50 }));
  assert.equal(await page.locator(".ft3-request-row").count(), 32);
  assert.equal(await page.locator('[data-action="ft3-request-more"]').count(), 0);
  await assertResponsive("Board-only request registry");
  checks += 16;
  await disposeScreen();

  await mountScreen(signedRequests);
  assert.match(await page.locator(".ft3-app-body").innerText(), /existing administrator read/);
  assert.match(await page.locator(".ft3-app-body").innerText(), /React Requestor/);
  assert.equal(await page.locator(".ftx-stat").count(), 4);
  assert.equal(await page.locator('[data-action="ft3-signed-request-scope"]').count(), 2);
  assert.equal(await page.locator('[aria-label="Request status filters"] button').count(), 6);
  assert.equal(await page.locator(".ftx-log-row").count(), 25);
  assert.match(await page.locator(".ftx-detail").innerText(), /Cebu City/);
  assert.equal(await page.locator("#ft3-signed-request-search").count(), 1);
  assert.equal(await page.getByLabel("Submitted from").count(), 1);
  assert.equal(await page.getByLabel("Submitted to").count(), 1);
  assert.equal(await page.locator('[data-action="ft3-signed-request-period"]').count(), 4);
  assert.equal(await page.locator('[data-action="ft3-signed-request-more"]').count(), 1);
  await page.locator("#ft3-signed-request-search").fill("React Requestor");
  await page.waitForFunction(
    () => window.__fuelTrackFilterPatches.some((patch) => patch.search === "React Requestor"),
  );
  assert.equal(await page.locator("#ft3-signed-request-search").inputValue(), "React Requestor");
  await mountScreen(makeScreen("requests", true, {
    ...signedFilters,
    search: "React Requestor",
    expandedId: null,
  }));
  assert.equal(await page.locator(".ftx-log-row").count(), 1);
  assert.match(await page.locator(".ftx-log-row").innerText(), /React Requestor/);

  await page.locator('[data-action="ft3-signed-request-status"][data-status="submitted"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-signed-request-status"),
  );
  const signedSubmittedFilters = {
    ...signedFilters,
    status: "submitted",
    search: "",
    expandedId: null,
  };
  await mountScreen(makeScreen("requests", true, signedSubmittedFilters));
  assert.equal(await page.locator(".ftx-log-row").count(), 12);
  assert.equal(await page.locator(".ftx-log-row .ftx-pill").count(), 12);
  assert.ok(
    (await page.locator(".ftx-log-row .ftx-pill").allTextContents())
      .every((value) => value === "Pending Approval"),
  );

  await page.locator('[data-action="ft3-signed-request-sort"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-signed-request-sort"),
  );
  const signedOldestFilters = {
    ...signedFilters,
    status: "all",
    sort: "oldest",
    search: "",
    expandedId: null,
  };
  await mountScreen(makeScreen("requests", true, signedOldestFilters));
  assert.match(await page.locator(".ftx-log-row").first().innerText(), /FuelTrack Requestor 30/);

  await page.locator('.ftx-row-button[data-id="' + oldestRequestId + '"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-signed-request-expand"),
  );
  const signedExpandedFilters = { ...signedOldestFilters, expandedId: oldestRequestId };
  await mountScreen(makeScreen("requests", true, signedExpandedFilters));
  assert.match(await page.locator(".ftx-detail").innerText(), /Fuel Attendant/);

  await page.locator('[data-action="ft3-signed-request-more"]').click();
  await page.waitForFunction(
    () => window.__fuelTrackActionEvents.some((entry) => entry.action === "ft3-signed-request-more"),
  );
  await mountScreen(makeScreen("requests", true, { ...signedExpandedFilters, limit: 50 }));
  assert.equal(await page.locator(".ftx-log-row").count(), 30);
  assert.equal(await page.locator('[data-action="ft3-signed-request-more"]').count(), 0);
  await assertResponsive("Signed request registry");
  checks += 18;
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
  await page.locator("#ft3-owner").selectOption({ index: 1 });
  const selectedPlate = await page.locator("#ft3-plate").inputValue();
  const selectedOwner = await page.locator("#ft3-owner").inputValue();
  await page.locator("#ft3-origin").fill("Cebu City");
  await page.locator("#ft3-destination").fill("Mandaue");
  await page.locator("#ft3-odometer").fill("12000");
  await page.locator("#ft3-distance").fill("18.5");
  await page.locator("#ft3-purpose").fill("Controlled React vehicle request acceptance");
  assert.equal(await page.locator("#ft3-origin").getAttribute("name"), "ft3-origin");
  assert.equal(await page.locator("#ft3-destination").getAttribute("name"), "ft3-destination");
  assert.equal(await page.locator("#ft3-odometer").getAttribute("name"), "ft3-odometer");
  assert.equal(await page.locator("#ft3-distance").getAttribute("name"), "ft3-distance");
  assert.equal(await page.locator("#ft3-purpose").getAttribute("name"), "purpose");

  const vehicleValues = await page.evaluate(() => ({
    kind: document.querySelector('[name="ft3-fuel-mode"]:checked')?.value || "",
    "ft3-plate": document.querySelector("#ft3-plate")?.value || "",
    "ft3-owner": document.querySelector("#ft3-owner")?.value || "",
    "ft3-origin": document.querySelector("#ft3-origin")?.value || "",
    "ft3-destination": document.querySelector("#ft3-destination")?.value || "",
    "ft3-odometer": document.querySelector("#ft3-odometer")?.value || "",
    "ft3-distance": document.querySelector("#ft3-distance")?.value || "",
    "ft3-purpose": document.querySelector("#ft3-purpose")?.value || "",
  }));
  const vehiclePayload = fuelTrackNewRequestPayload(makeFormProxy(vehicleValues));
  assert.equal(vehiclePayload.kind, "vehicle");
  assert.equal(vehiclePayload.details.plate, selectedPlate);
  assert.equal(vehiclePayload.details.owner, selectedOwner);
  assert.equal(vehiclePayload.details.origin, "Cebu City");
  assert.equal(vehiclePayload.details.destination, "Mandaue");
  assert.equal(vehiclePayload.details.odometer, 12000);
  assert.equal(vehiclePayload.details.distance, 18.5);

  assert.equal(await page.locator(".ftx-submit").isDisabled(), false);
  assert.equal(await page.locator(".ftx-progress li").count(), 3);
  await page.locator('label[for="ft3-mode-container"]').click();
  assert.equal(await page.locator("#ft3-quantity option").count(), 12);
  assert.equal(await page.locator("#ft3-quantity").getAttribute("name"), "ft3-quantity");
  assert.equal(await page.locator("#ft3-custom-count").getAttribute("name"), "customCount");
  assert.equal(await page.locator("#ft3-responsible").getAttribute("name"), "ft3-responsible");
  assert.equal(await page.locator("#ft3-container-purpose").getAttribute("name"), "containerPurpose");
  assert.equal(await page.locator("#ft3-plate").isVisible(), false);
  assert.equal(await page.locator("#ft3-quantity").isVisible(), true);
  assert.equal(await page.locator("#ft3-plate").inputValue(), selectedPlate);
  assert.equal(await page.locator("#ft3-owner").inputValue(), selectedOwner);
  assert.equal(await page.locator("#ft3-origin").inputValue(), "Cebu City");
  assert.equal(await page.locator("#ft3-destination").inputValue(), "Mandaue");
  assert.equal(await page.locator("#ft3-purpose").inputValue(), "Controlled React vehicle request acceptance");
  assert.equal(await page.locator("#ft3-responsible option").count(), 39);
  assert.equal(await page.locator("#ft3-container-purpose").count(), 1);
  assert.equal(await page.locator("#ft3-custom-count").count(), 1);
  await page.locator("#ft3-quantity").selectOption("custom");
  assert.equal(await page.locator("#ft3-custom-count").isVisible(), true);
  await page.locator("#ft3-custom-count").fill("12");
  await page.locator("#ft3-responsible").selectOption({ index: 1 });
  await page.locator("#ft3-container-purpose").fill("Controlled React container request acceptance");

  const containerValues = await page.evaluate(() => ({
    kind: document.querySelector('[name="ft3-fuel-mode"]:checked')?.value || "",
    "ft3-quantity": document.querySelector("#ft3-quantity")?.value || "",
    "ft3-custom-count": document.querySelector("#ft3-custom-count")?.value || "",
    "ft3-responsible": document.querySelector("#ft3-responsible")?.value || "",
    "ft3-container-purpose": document.querySelector("#ft3-container-purpose")?.value || "",
  }));
  const containerPayload = fuelTrackNewRequestPayload(makeFormProxy(containerValues));
  assert.equal(containerPayload.kind, "container");
  assert.equal(containerPayload.details.containerCount, 12);
  assert.equal(containerPayload.details.responsiblePerson, containerValues["ft3-responsible"]);
  assert.equal(containerPayload.details.purpose, "Controlled React container request acceptance");

  await page.locator('label[for="ft3-mode-vehicle"]').click();
  assert.equal(await page.locator("#ft3-custom-count").inputValue(), "12");
  assert.equal(await page.locator("#ft3-quantity").inputValue(), "custom");
  assert.equal(await page.locator("#ft3-responsible").inputValue(), containerValues["ft3-responsible"]);
  assert.equal(await page.locator("#ft3-container-purpose").inputValue(), "Controlled React container request acceptance");
  assert.equal(await page.locator("#ft3-plate").count(), 1);
  assert.equal(await page.locator("#ft3-plate").isVisible(), true);
  assert.equal(await page.locator("#ft3-plate").inputValue(), selectedPlate);
  assert.equal(await page.locator("#ft3-quantity").count(), 1);
  assert.equal(await page.locator("#ft3-quantity").isVisible(), false);
  assert.equal(await page.locator(".ftx-receipt-link").count(), 2);
  assert.deepEqual(
    await page.locator(".ftx-receipt-link").evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")),
    ),
    ["#/fueltrack/lightfuels", "#/fueltrack/lightfuels"],
  );

  await page.evaluate(() => {
    const appRoot = document.querySelector("#app");
    appRoot.addEventListener("submit", (event) => {
      if (event.target?.id === "ft3-new-request-form") {
        event.preventDefault();
        window.__fuelTrackSubmitObserved = true;
      }
    }, { once: true });
    document.querySelector("#ft3-new-request-form").requestSubmit();
  });
  await page.waitForFunction(() => window.__fuelTrackSubmitObserved === true);
  await assertResponsive("Signed New Fuel Request");
  checks += 35;
  await disposeScreen();

  await mountScreen(boardNewRequest);
  assert.equal(await page.locator("#ft3-new-request-form").count(), 0);
  assert.equal(await page.locator(".ftx-submit").isDisabled(), true);
  assert.match(await page.locator(".ftx-page-new-request").innerText(), /Requests cannot be saved until the connection succeeds/);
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
      "board-only request registry with status, sort, details and pagination",
      "signed request registry with status, sort, details and pagination",
      "signed vehicle and container payloads preserve existing submission contracts",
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
