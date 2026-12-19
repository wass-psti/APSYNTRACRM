import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderFundTrackerNative } from "../fund-tracker-ui.js";
const companies = [
  { code: "WASS", name: "WASS" },
  { code: "PSTI", name: "PSTI" },
  { code: "WAO", name: "WAO" },
];
const requests = [
  {
    requestId: "11111111-1111-4111-8111-111111111111",
    title: "Fixture",
    status: "PENDING_APPROVAL",
    filingStatus: "NOT_FILED",
    dateNeeded: "2026-12-07",
    voucher: "—",
    companyCode: "WASS",
  },
];
const result = {
  status: "PASS",
  role: "GENERAL_MANAGER",
  companyCode: "WASS",
  companies,
  requests,
  summary: { total_requests: 1 },
  register: {
    status: "PASS",
    requests,
    limitedCompanies: [],
    visibleLimitPerCompany: 100,
  },
};

test("tracker, User Manual, Executive Dashboard and OPEX expose SolidJS hosts", () => {
  const native = renderFundTrackerNative({ result });
  let bridge;
  const candidate = renderFundTrackerNative({
    result,
    onRegistryModel: (value) => {
      bridge = value;
    },
  });
  assert.ok(bridge);
  assert.equal(bridge.result, result);
  assert.equal(bridge.model.shown[0], requests[0]);
  assert.doesNotMatch(candidate, /aria-label="Liquidation aging"/);
  assert.equal(
    candidate
      .replace("<div data-frt-solid-host>", "")
      .replace("</nav></footer></section></div>", "</nav></footer></section>"),
    native,
  );
  for (const view of ["manual", "executive", "opex"]) {
    let viewBridge;
    const html = renderFundTrackerNative({
      result,
      view,
      onRegistryModel: (value) => {
        viewBridge = value;
      },
    });
    assert.ok(viewBridge);
    assert.equal(viewBridge.view, view);
    assert.match(html, /data-frt-solid-host/);
    assert.match(
      html,
      view === "manual"
        ? /Fund Released Tracker — User Manual/
        : view === "executive"
          ? /Executive Dashboard/
          : /OPEX Analytics/,
    );
  }
  for (const input of [
    { result, busy: true },
    { result: { status: "BLOCKED", reason: "SIGNED_SESSION_EXPIRED" } },
    { result: null },
  ])
    assert.doesNotMatch(
      renderFundTrackerNative({
        ...input,
        onRegistryModel: () => assert.fail("Unexpected SolidJS bridge"),
      }),
      /data-frt-solid-host/,
    );
});

test("SolidJS presentation remains attached to the existing controller and production packager", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const mount = readFileSync(
    new URL("../apps/FundTracker/ui/mount.tsx", import.meta.url),
    "utf8",
  );
  const host = readFileSync(
    new URL("../fund-tracker-solid-host.js", import.meta.url),
    "utf8",
  );
  const packageScript = readFileSync(
    new URL("../../scripts/package-cloudflare-assets.mjs", import.meta.url),
    "utf8",
  );
  const component = readFileSync(
    new URL("../apps/FundTracker/ui/FundTrackerApp.tsx", import.meta.url),
    "utf8",
  );
  assert.match(app, /function mountFundTrackerPresentation/);
  assert.match(app, /state\.frtFinance===candidate\.result/);
  assert.match(app, /state\.context\?\.workspace_id===candidate\.workspaceId/);
  assert.match(
    app,
    /if\(ready&&current\(\)&&!interacted&&!interactionScope\.contains\(document\.activeElement\)\)/,
  );
  assert.match(
    app,
    /interactionScope\.removeEventListener\(event,retainNative,true\)/,
  );
  assert.match(app, /case 'frt-finance-detail':/);
  assert.match(app, /case 'frt-finance-page':/);
  assert.match(app, /mountFundTrackerRegistrySolid/);
  assert.match(mount, /createStore/);
  assert.match(mount, /solid-js\/web/);
  assert.doesNotMatch(mount, /from ["']react|react-dom/);
  assert.match(component, /onMount/);
  assert.doesNotMatch(component, /from ["']react/);
  assert.doesNotMatch(host, /\.rpc\(/);
  assert.match(
    packageScript,
    /frontend\/apps\/FundTracker\/ui\/generated\/fund-tracker-solid-host\.js/,
  );
});

test("packaged browser parity validates SolidJS row identity attributes", () => {
  const browserAcceptance = readFileSync(
    new URL(
      "../../scripts/cp-crm-fe-mod-03a-worker-browser.mjs",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(browserAcceptance.includes("r.dataset.frtSolidRequest"));
  assert.ok(browserAcceptance.includes("row.dataset.frtSolidRequest"));
  assert.ok(browserAcceptance.includes("firstRow?.dataset.frtSolidRequest"));
  assert.ok(!browserAcceptance.includes("frtReactRequest"));
});

test("React request filters keep live search state and native form names", () => {
  const registry = readFileSync(
    new URL(
      "../apps/FundTracker/react-ui/RegistryFilters.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(registry.includes("value={search}"));
  assert.ok(
    registry.includes(
      "onChange={(event) => setSearch(event.currentTarget.value)}",
    ),
  );
  for (const name of ["search", "list", "in", "status", "filing", "from", "to"])
    assert.ok(registry.includes('name="' + name + '"'));
  assert.ok(registry.includes("data-frt-search-form"));
});

test("Solid bank-execution subsection preserves the native h4 heading level", () => {
  const approval = readFileSync(
    new URL(
      "../apps/FundTracker/ui/components/FundTrackerApprovalCards.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(
    approval.includes(
      '<h4 class="tw:flex tw:items-center tw:gap-2"><FundTrackerIcon name="receipt" size={18} />Bank execution information</h4>',
    ),
  );
  assert.ok(
    !approval.includes(
      '<h3 class="tw:flex tw:items-center tw:gap-2"><FundTrackerIcon name="receipt" size={18} />Bank execution information</h3>',
    ),
  );
});

test("packaged parity separates local section navigation from financial action contracts", () => {
  const browserAcceptance = readFileSync(
    new URL(
      "../../scripts/cp-crm-fe-mod-03a-worker-browser.mjs",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(
    browserAcceptance.includes(
      '!button.closest("[data-frt-detail-solid],[data-frt-voucher-solid],[data-frt-local]")',
    ),
  );
  assert.ok(
    browserAcceptance.includes(
      "Detail navigation labels or button semantics changed",
    ),
  );
  assert.ok(browserAcceptance.includes("Detail section focus failed"));
  assert.ok(
    browserAcceptance.includes("Detail section scroll position did not change"),
  );
});
