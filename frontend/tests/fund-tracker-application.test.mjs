import test from "node:test";
import { createHash } from "node:crypto";
import {
  fundTrackerAssets,
  verifyFundTrackerHosted,
} from "../../scripts/inventory-release-evidence.mjs";
import { workspaceApplicationsForNavigation } from "../workspace-application-routing.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../workspace-identity.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  findFundTrackerBoard,
  fundTrackerRecordHref,
  FUND_TRACKER_APPLICATION_ROUTE,
  parseFundTrackerRecordRoute,
  fundTrackerReadCompanyCode,
} from "../fund-tracker-application.js";
import { renderFundTrackerNative } from "../fund-tracker-ui.js";

const boardId = "f36da8fe-8d9d-4629-9938-12533cb3ca39";
const requestId = "33333333-3333-4333-8333-333333333333";
const board = {
  id: boardId,
  name: "Fund Released Tracker",
  status: "active",
  description: "[APSYNTRA:MODULE:frt:v1] Existing Fund Tracker board",
};
const report = {
  status: "PASS",
  role: "GENERAL_MANAGER",
  companyCode: "WASS",
  companies: [
    { code: "WAO", name: "Watchdog Automation OPC" },
    { code: "WASS", name: "Watchdog Automation Sales & Services" },
    { code: "PSTI", name: "PLC Systems Technik, Inc." },
  ],
  summary: {
    total_requests: 40,
    pending: 9,
    in_progress: 18,
    completed: 13,
    pending_liquidation_count: 7,
  },
  analytics: {
    companyCode: "WASS",
    requestedTotal: "1234567.89",
    spentTotal: "456789.12",
    topCategories: [
      { category: "Office Supplies", requestedAmount: "750000.00" },
      { category: "Equipment", requestedAmount: "500000.00" },
    ],
    monthlyTrend: [
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ].map((month, index) => ({
      month,
      requestedAmount: (100000 + index * 10000).toFixed(2),
      spentAmount: (50000 + index * 5000).toFixed(2),
    })),
  },
  requests: [
    {
      requestId,
      title: "Operating Supplies",
      voucher: "DV-WASS-202611-009",
      status: "PENDING_APPROVAL",
      dateNeeded: "2026-11-13",
      filingStatus: "NOT_FILED",
    },
  ],
};

const app = readFileSync("frontend/app.js", "utf8");
const sidebarIcons = readFileSync("frontend/sidebar-visuals.js", "utf8");
const css = readFileSync("frontend/fund-tracker-application.css", "utf8");
const manifest = readFileSync("scripts/priority5-style-manifest.mjs", "utf8");
const bundle = readFileSync("frontend/apsyntra-styles.bundle.css", "utf8");
const htmlEntry = readFileSync("index.html", "utf8");
const pagesSmoke = readFileSync("scripts/pages-smoke.mjs", "utf8");
const native = readFileSync("frontend/fund-tracker-native.js", "utf8");
const solidOverview = readFileSync(
  "frontend/apps/FundTracker/ui/components/FundTrackerOverviewFallback.tsx",
  "utf8",
);
const solidHost = readFileSync("frontend/fund-tracker-solid-host.js", "utf8");
const routeModule = readFileSync(
  "frontend/fund-tracker-application.js",
  "utf8",
);

test("Fund Tracker resolves only the existing authoritative board and never provisions a replacement", () => {
  assert.equal(
    findFundTrackerBoard([board, { id: "other", name: "Contacts" }]),
    board,
  );
  assert.equal(findFundTrackerBoard([{ id: "other", name: "Contacts" }]), null);
  assert.equal(findFundTrackerBoard(null), null);
  assert.equal(findFundTrackerBoard([{ ...board, id: "other" }]), null);
  assert.equal(findFundTrackerBoard([{ ...board, status: "archived" }]), null);
  assert.equal(
    findFundTrackerBoard([{ ...board, description: "unmapped board" }]),
    null,
  );
  assert.equal(FUND_TRACKER_APPLICATION_ROUTE, "#/fund-tracker");
  assert.equal(routeModule.includes(".rpc("), false);
  assert.equal(routeModule.includes("create board"), false);
});

test("Fund Tracker request deep links validate company code and request UUID", () => {
  assert.deepEqual(
    parseFundTrackerRecordRoute(["fund-tracker", "record", "WASS", requestId]),
    { companyCode: "WASS", requestId },
  );
  assert.equal(
    fundTrackerRecordHref("WASS", requestId),
    "#/fund-tracker/record/WASS/" + requestId,
  );
  assert.equal(
    parseFundTrackerRecordRoute(["fund-tracker", "record", "WASS", "bad"]),
    null,
  );
  assert.equal(
    parseFundTrackerRecordRoute([
      "fund-tracker",
      "record",
      "../WASS",
      requestId,
    ]),
    null,
  );
  assert.equal(
    fundTrackerRecordHref("WASS", "bad"),
    FUND_TRACKER_APPLICATION_ROUTE,
  );
});

test("native adapter composes the existing signed FRT domain APIs instead of introducing a parallel backend", () => {
  assert.ok(native.includes("loadFRTFinanceReadOnly"));
  assert.ok(native.includes("searchFRTRequestsReadOnly"));
  assert.ok(native.includes("class FundTrackerNativeClient"));
  assert.ok(native.includes("snapshot("));
  assert.ok(native.includes("searchRequests("));
  assert.ok(
    native.includes("this.recipients = new FRTRecipientClient({ auth, api })"),
  );
  for (const method of [
    "createRequest(",
    "updateFiling(",
    "updateRequestDate(",
    "loadPersonAssignment(",
    "savePersonAssignment(",
    "executeAction(",
    "loadLiquidation(",
    "submitLiquidation(",
    "submitLiquidationBatch(",
    "loadBankExecution(",
    "recordBankExecution(",
    "loadComments(",
    "addComment(",
    "loadAuditPage(",
    "auditCsv(",
    "projectNotifications(",
    "loadDeadlineSnapshots(",
    "loadAgingSummary(",
    "loadArchive(",
    "restoreRequest(",
    "loadVoucher(",
    "loadRequestDetail(",
    "createIntercompanyObligation(",
    "recordIntercompanySettlement(",
    "loadCompanyProfile(",
    "saveCompanyProfileWithLogo(",
    "loadCompanyLogoDataUrl(",
    "mountAccountingEditor(",
  ])
    assert.ok(native.includes(method), method);
  for (const projection of [
    "projectFRTAccountingSnapshot",
    "projectFRTCompanyProfile",
    "projectFRTWorkflowProgress",
    "projectFRTVoucherSnapshot",
    "validateFRTReceipts",
    "describeFRTBankExecution",
  ])
    assert.ok(native.includes(projection), projection);
  assert.equal(native.includes("createClient"), false);
  assert.equal(native.includes(".rpc("), false);
  const solidRegistry = readFileSync(
    new URL("../apps/FundTracker/react-ui/Registry.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(solidRegistry.includes("frt-batch-liquidate"));
  assert.ok(solidRegistry.includes("clipboard-list"));
  assert.ok(solidOverview.includes("frt-ui-dialog"));
  const version = solidHost.match(/const HOST_VERSION\s*=\s*"([^"]+)";/)?.[1];
  assert.equal(version, "cp-frt-react-dashboard-01a-20261219-cp-crm-button-align-01");
  assert.ok(app.includes("fund-tracker-solid-host.js?v=" + version));
});

test("native renderer keeps semantic application structure and existing FRT delegated actions", () => {
  const html = renderFundTrackerNative({ result: report, view: "tracker" });
  for (const fragment of [
    "data-fund-tracker-root",
    '<header class="frt-app-header">',
    '<main class="frt-app-content">',
    '<footer class="frt-app-footer">',
    "Fund Tracker",
    "System Admin",
    "Watchdog Automation Sales &amp; Services",
    'data-action="frt-finance-view" data-view="tracker"',
    'data-action="frt-finance-view" data-view="executive"',
    'data-action="frt-finance-refresh"',
    'data-action="frt-batch-liquidate"',
    'data-frt-section="new"',
    'name="list"',
    'name="in"',
    'data-frt-section="activity"',
    'data-frt-section="discussion"',
  ])
    assert.ok(html.includes(fragment), fragment);
});

test("Fund Tracker route uses native context with the existing adapter, renderer and delegated event state", () => {
  for (const fragment of [
    "import {FundTrackerNativeClient} from './fund-tracker-native.js?v=cp-frt-wizard-navigation-03a-20261217-cp-frt-profile-identity-01-20261223'",
    "readFundTrackerRouteContext({auth,api:db,currentContext:()=>state.context})",
    "if(parts[0]==='fund-tracker'){",
    "state.view='fund-tracker'",
    "await loadFRTFinanceDetail(selectedRecord.requestId,seq);",
    "const fundTracker=new FundTrackerNativeClient({auth,api:db})",
    "fundTracker.snapshot(",
    "fundTracker.searchRequests(query,{limit})",
    "getHref:row=>fundTrackerRecordHref(row.companyCode,row.requestId)",
    "workspaceApplicationsForNavigation(state.context?.workspace_id,state.boards)",
    "case 'frt-batch-liquidate':",
    "case 'frt-finance-view':",
    "case 'frt-finance-detail':",
    "case 'frt-finance-action':",
    "state.frtFinanceView",
    ":renderFundTrackerApplication());",
  ])
    assert.ok(app.includes(fragment), fragment);
  const presentation = readFileSync(new URL("../fund-tracker-presentation.js", import.meta.url), "utf8");
  assert.match(app, /import\('\.\/fund-tracker-presentation\.js\?v=cp-frt-profile-identity-01-20261223'\)/);
  assert.match(presentation, /export \{renderFundTrackerNative\} from '\.\/fund-tracker-ui\.js\?v=[^']+'/);
  assert.match(app, /Promise\.all\(\[prepareFundTrackerPresentation\(\),fundTracker\.snapshot\(/);
  assert.doesNotMatch(app, /from '\.\/fund-tracker-(?:ui|presentation)\.js/);
  const fundTracker = workspaceApplicationsForNavigation(
    WORK_MANAGEMENT_WORKSPACE_ID,
    [],
  ).find((application) => application.id === "frt");
  assert.equal(fundTracker?.href, "#/fund-tracker");
  assert.equal(fundTracker?.icon, "wallet");
  assert.equal(app.includes("loadFRTFinanceReadOnly("), false);
  assert.equal(app.includes("searchFRTRequestsReadOnly("), false);
  for (const call of [
    "fundTracker.createRequest(",
    "fundTracker.updateFiling(",
    "fundTracker.updateRequestDate(",
    "fundTracker.loadPersonAssignment(",
    "fundTracker.savePersonAssignment(",
    "fundTracker.executeAction(",
    "fundTracker.loadLiquidation(",
    "fundTracker.submitLiquidation(",
    "fundTracker.submitLiquidationBatch(",
    "fundTracker.loadBankExecution(",
    "fundTracker.recordBankExecution(",
    "fundTracker.loadComments(",
    "fundTracker.addComment(",
    "fundTracker.loadAuditPage(",
    "fundTracker.loadDeadlineSnapshots(",
    "fundTracker.loadAgingSummary(",
    "fundTracker.loadArchive(",
    "fundTracker.restoreRequest(",
    "fundTracker.loadVoucher(",
    "fundTracker.loadRequestDetail(",
    "fundTracker.createIntercompanyObligation(",
    "fundTracker.recordIntercompanySettlement(",
    "fundTracker.loadCompanyProfile(",
    "fundTracker.saveCompanyProfileWithLogo(",
    "fundTracker.loadCompanyLogoDataUrl(",
    "fundTracker.mountAccountingEditor(",
    "fundTracker.recipients",
  ])
    assert.ok(app.includes(call), call);
  for (const directImport of [
    "from './frt-filing-workflow.js'",
    "from './frt-board-date-edit.js'",
    "from './frt-board-person-assignment.js'",
    "from './frt-board-domain-actions.js'",
    "from './frt-liquidation.js'",
    "from './frt-bank-execution.js'",
    "from './frt-collaboration.js'",
    "from './frt-archive.js'",
    "from './frt-voucher.js'",
    "from './frt-intercompany-client.js'",
    "from './frt-recipient-client.js'",
    "from './frt-finance-workflow.js'",
    "from './frt-accounting.js'",
  ])
    assert.equal(app.includes(directImport), false, directImport);
});

test("Fund Tracker application styles are scoped and registered in the generated stylesheet pipeline", () => {
  for (const fragment of [
    ".frt-native",
    "--fm1-ink",
    "@media (max-width: 720px)",
    "@media (prefers-reduced-motion: reduce)",
    "focus-visible",
  ])
    assert.ok(css.includes(fragment), fragment);
  assert.ok(manifest.includes("frontend/fund-tracker-application.css"));
  assert.ok(bundle.includes("/* frontend/fund-tracker-application.css */"));
  assert.ok(bundle.includes("frt-app-header"));
  assert.ok(htmlEntry.includes("frontend/fund-tracker-application.css"));
  assert.ok(pagesSmoke.includes("frontend/fund-tracker-application.js"));
  assert.ok(pagesSmoke.includes("frontend/fund-tracker-native.js"));
  assert.ok(pagesSmoke.includes("frontend/fund-tracker-ui.js"));
  assert.ok(pagesSmoke.includes("frontend/fund-tracker-application.css"));
  assert.ok(sidebarIcons.includes("finance:"));
});

test("Fund Tracker hosted release must match all eight exact public asset fingerprints", async () => {
  const paths = [
    "frontend/fund-tracker-solid-host.js",
    "frontend/fund-tracker-ui.js",
    "frontend/frt-finance-ui.js",
    "frontend/fund-tracker-application.css",
    "frontend/apsyntra-styles.bundle.css",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css",
    "frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js",
  ].map((path) => "APSYNTRACRM/" + path);
  const manifest = {
    files: paths.map((path) => ({
      path,
      bytes: Buffer.byteLength(path),
      sha256: createHash("sha256").update(path).digest("hex"),
    })),
  };
  const request = async (url) =>
    new Response(decodeURIComponent(url.pathname.slice(1)));
  assert.deepEqual(
    fundTrackerAssets(manifest).map((file) => file.path),
    paths,
  );
  assert.equal(
    await verifyFundTrackerHosted(manifest, "https://example.invalid", request),
    8,
  );
  for (const missing of paths) {
    await assert.rejects(
      verifyFundTrackerHosted(
        { files: manifest.files.filter((file) => file.path !== missing) },
        "https://example.invalid",
        request,
      ),
      /Missing Fund Tracker release asset/,
    );
  }
  for (const changed of paths) {
    await assert.rejects(
      verifyFundTrackerHosted(
        manifest,
        "https://example.invalid",
        async (url) => {
          const path = decodeURIComponent(url.pathname.slice(1));
          return new Response(path === changed ? "X" + path.slice(1) : path);
        },
      ),
      /Hosted SHA-256 mismatch/,
    );
  }
  await assert.rejects(
    verifyFundTrackerHosted(
      manifest,
      "https://example.invalid",
      async () => new Response("", { status: 404 }),
    ),
    /Hosted response/,
  );
});

test("standalone Fund Tracker routes override stale company snapshots during background board refreshes", () => {
  assert.equal(
    fundTrackerReadCompanyCode({
      standalone: true,
      routeCompanyCode: "PSTI",
      currentCompanyCode: "WAO",
    }),
    "PSTI",
  );
  assert.equal(
    fundTrackerReadCompanyCode({
      standalone: true,
      routeCompanyCode: "WASS",
      currentCompanyCode: "WAO",
    }),
    "WASS",
  );
  assert.equal(
    fundTrackerReadCompanyCode({
      standalone: true,
      routeCompanyCode: null,
      currentCompanyCode: "WAO",
    }),
    null,
  );
});

test("ordinary Fund Tracker board navigation preserves its current signed company", () => {
  assert.equal(
    fundTrackerReadCompanyCode({
      standalone: false,
      routeCompanyCode: "PSTI",
      currentCompanyCode: "WASS",
    }),
    "WASS",
  );
  assert.equal(
    fundTrackerReadCompanyCode({
      standalone: false,
      routeCompanyCode: null,
      currentCompanyCode: "PSTI",
    }),
    "PSTI",
  );
  assert.equal(
    fundTrackerReadCompanyCode({
      standalone: false,
      routeCompanyCode: "PSTI",
      currentCompanyCode: "../WAO",
    }),
    null,
  );
});

test("the FRT background reconciliation uses the route-aware company selection helper", () => {
  assert.match(app, /fundTrackerReadCompanyCode\(\{/);
  assert.match(app, /standalone:state\.frtStandalone===true/);
  assert.match(app, /routeCompanyCode:state\.frtRouteCompanyCode/);
  assert.match(
    app,
    /currentCompanyCode:state\.frtFinance\?\.status==='PASS'\?state\.frtFinance\.companyCode:null/,
  );
});
