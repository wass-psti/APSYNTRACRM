import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(
  [
    "http://127.0.0.1:8791",
    "https://apsyntracrm.watchdog-521.workers.dev",
  ].includes(origin),
);
const base = origin + "/APSYNTRACRM/",
  fixtureUrl = base + "__cp_crm_fe_mod_03a.html";
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; style-src-attr \'none\'; img-src \'self\' data:; font-src \'self\'; connect-src \'self\'"><link rel="stylesheet" href="' +
  base +
  'frontend/apsyntra-styles.bundle.css"><title>Fund Tracker fixture</title></head><body><div id="app"><div class="shell"><main class="main aps-fund-tracker-shell aps-app-reference aps-board-shell"><div class="main-content"></div></main></div></div></body></html>';
const companies = [
  { code: "WASS", name: "Watchdog Automation Sales & Services" },
  { code: "PSTI", name: "PLC Systems Technik, Inc." },
  { code: "WAO", name: "Watchdog Automation OPC" },
];
const requests = Array.from({ length: 32 }, (_, i) => {
  const company = companies[i % 3];
  return {
    requestId: "33333333-3333-4333-8333-" + String(i + 1).padStart(12, "0"),
    companyCode: company.code,
    companyName: company.name,
    title: i === 0 ? "<Synthetic & request>" : "Synthetic request " + i,
    voucher: "DV-" + company.code + "-" + i,
    status: ["PENDING_APPROVAL", "IN_PROGRESS", "COMPLETED", "REJECTED"][i % 4],
    filingStatus: i % 2 ? "FILED" : "NOT_FILED",
    dateNeeded: "2026-12-" + String((i % 28) + 1).padStart(2, "0"),
  };
});
const summary = {
  total_requests: 11,
  pending: 3,
  in_progress: 4,
  completed: 4,
  pending_liquidation_count: 2,
};
const aging = {
  pending_total: 2,
  awaiting_bank_execution: 1,
  on_track: 0,
  due_soon: 1,
  overdue: 0,
  completed: 1,
};
const userId = "11111111-1111-4111-8111-111111111111",
  workspaceId = "22222222-2222-4222-8222-222222222222";
const browserLaunchStarted = performance.now();
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const browserLaunchMs = performance.now() - browserLaunchStarted;
const phaseTimings = [];
const results = [];
try {
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [834, 1112],
    [390, 844],
  ]) {
    for (const theme of ["light", "dark"]) {
      const pageSetupStarted = performance.now();
      const page = await browser.newPage({
        viewport: { width, height },
        colorScheme: theme,
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("response", (response) => {
        if (response.status() >= 400 && response.url().includes("/frontend/"))
          errors.push(response.url() + " " + response.status());
      });
      await page.route(fixtureUrl, (route) =>
        route.fulfill({
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: html,
        }),
      );
      const pageSetupMs = performance.now() - pageSetupStarted;
      const navigationStarted = performance.now();
      await page.goto(fixtureUrl);
      const navigationMs = performance.now() - navigationStarted;
      const evaluationStarted = performance.now();
      const output = await page.evaluate(
        async ({
          companies,
          requests,
          summary,
          aging,
          userId,
          workspaceId,
          theme,
        }) => {
          const fixtureStarted = performance.now();
          const importsStarted = performance.now();
          let nativeRenderMs = 0;
          let appMountMs = 0;
          let renderCalls = 0;
          let mounts = 0;
          document.documentElement.dataset.theme = theme;
          document.body.dataset.theme = theme;
          document.documentElement.dataset.apsMondayTheme = theme;
          const { resolveFRTRequestActionScope } =
            await import("./frontend/apps/FundTracker/registry-model.js");
          const { renderFundTrackerNative } =
            await import("./frontend/fund-tracker-ui.js");
          const adapter = await import("./frontend/fund-tracker-solid-host.js");
          const { reconcileRegistryPresentation } =
            await import("./frontend/navigation/stable-registry-presentation.js");
          const importsMs = performance.now() - importsStarted;
          const slot = document.querySelector(".main-content");
          let lastStablePresentation = null;
          if (innerWidth <= 570)
            document
              .querySelector(".shell")
              .classList.add("apsm-shell", "apsm-destination-route");
          const auth = { isSignedIn: true, userId };
          let rpcCalls = 0;
          const api = {
            rpc: async () => {
              rpcCalls++;
              throw Error("Presentation must not call RPC");
            },
          };
          const preloadStarted = performance.now();
          if (!(await adapter.prepareFundTrackerRegistrySolid()))
            throw Error("Bundle unavailable");
          const preloadMs = performance.now() - preloadStarted;
          const stylesheet = document.querySelector(
            'link[data-frt-solid-styles="ready"]',
          );
          if (
            !stylesheet?.sheet ||
            !stylesheet.href.includes("fund-tracker-solid-host.css?v=")
          )
            throw Error("Versioned Fund Tracker stylesheet unavailable");
          const clean = (text) =>
            String(text ?? "")
              .replace(/\s+/g, " ")
              .trim();
          const actionSignature = (element) =>
            [...element.querySelectorAll("button")]
              // data-frt-local marks presentation-only Solid controls (sorting, copy, CSV,
              // filter toggle, company shortcut) that the signed native fallback does not need.
              .filter((button) => !button.closest("[data-frt-detail-solid],[data-frt-voucher-solid],[data-frt-local]"))
              .map((b) => [
              clean(b.textContent),
              b.disabled,
              b.type,
              b.getAttribute("data-action"),
              b.getAttribute("data-request-id"),
              b.getAttribute("data-frt-section"),
              b.getAttribute("data-status"),
              b.getAttribute("data-page"),
              b.getAttribute("aria-pressed"),
              b.getAttribute("aria-label"),
              b.title,
            ]);
          const signature = (element) => ({
            headings: [...element.querySelectorAll("h2,h3,thead th")].map((e) =>
              clean(e.textContent),
            ),
            rows: [...element.querySelectorAll(".frt-ref-table tbody tr")].map(
              (r) =>
                [...r.cells].map((c) => [
                  c.querySelector(".frt-ref-row-actions")
                    ? Array.from(c.querySelectorAll("button"))
                        .map((b) => clean(b.textContent))
                        .join(" | ")
                    : clean(c.textContent),
                  c.title,
                  c.colSpan,
                ]),
            ),
            actions: actionSignature(element),
            metric: [
              ...element.querySelectorAll(
                ".frt-ref-metric,.frt-exec-aging-card,.frt-alert-banner,.frt-lifecycle-note,.frt-ref-table-heading,.frt-ref-table-footer",
              ),
            ].map((e) => clean(e.textContent)),
            filters: [
              ...element.querySelectorAll(
                "form[data-frt-search-form] input,form[data-frt-search-form] select",
              ),
            ].map((e) => [
              e.id,
              e.name,
              e.value,
              e.type,
              [...(e.options || [])].map((o) => [o.value, o.textContent]),
            ]),
            charts: [...element.querySelectorAll('svg[role="img"]')].map(
              (e) => [e.getAttribute("aria-label"), clean(e.textContent)],
            ),
          });
          const same = (a, b, label) => {
            const different = Object.keys(a).filter(
              (key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]),
            );
            if (different.length) {
              const key = different[0];
              let evidence = { native: a[key], solid: b[key] };
              if (key === "actions") {
                const native = a.actions || [];
                const solid = b.actions || [];
                const length = Math.max(native.length, solid.length);
                for (let index = 0; index < length; index++) {
                  if (JSON.stringify(native[index]) !== JSON.stringify(solid[index])) {
                    evidence = { actionIndex: index, native: native[index] ?? null, solid: solid[index] ?? null };
                    break;
                  }
                }
              }
              throw Error(label + " parity " + different.join(",") + " " + JSON.stringify(evidence).slice(0, 1600));
            }
          };
          const report = (companyCode, role, mode = "unified") => {
            const result = {
              status: "PASS",
              role,
              companyCode,
              companies,
              attachmentCounts: Object.fromEntries(
                requests.map((row) => [
                  row.requestId,
                  row.companyCode === "PSTI" ? 0 : 1,
                ]),
              ),
              summary,
              aging,
              agingStatus: "PASS",
              requests: requests.filter((r) => r.companyCode === companyCode),
            };
            if (mode === "unified")
              result.register = {
                status: "PARTIAL",
                requests,
                limitedCompanies: ["WAO"],
              };
            if (mode === "unavailable")
              result.register = {
                status: "UNAVAILABLE",
                requests: [],
                limitedCompanies: [],
              };
            return result;
          };
          async function render(result, filters = {}, solid = true) {
            adapter.disposeFundTrackerRegistrySolid();
            let bridge;
            const start = performance.now();
            const markup = renderFundTrackerNative({
              result,
              ...filters,
              onRegistryModel: (value) => {
                bridge = value;
              },
            });
            slot.innerHTML = markup;
            const host = slot.querySelector("[data-frt-solid-host]");
            if (!host || !bridge) throw Error("Missing native model bridge");
            const nativeMs = performance.now() - start;
            const expected = signature(host);
            const mountStart = performance.now();
            const props = {
              container: host,
              ...bridge,
              auth,
              api,
              userId,
              workspaceId,
            };
            if (solid && !adapter.mountFundTrackerRegistrySolid(props))
              throw Error("Fund Tracker host mount failed");
            if (solid) {
              await new Promise((resolve, reject) => {
                const finish = () => {
                  if (
                    !host.querySelector("[data-frt-solid-registry]") ||
                    !host.querySelector("[data-frt-react-overview]") ||
                    (filters.detailResult &&
                      !host.querySelector('[data-action="frt-date-edit"]'))
                  ) return;
                  clearTimeout(timeout);
                  observer.disconnect();
                  resolve();
                };
                const observer = new MutationObserver(finish);
                const timeout = setTimeout(() => {
                  observer.disconnect();
                  reject(Error("React registry did not mount within 2 seconds"));
                }, 2000);
                observer.observe(host, { childList: true, subtree: true });
                finish();
              });
            }
            if (solid)
              lastStablePresentation = {
                host,
                bridge,
                result,
                filters,
                markup,
                props,
              };
            const mountMs = performance.now() - mountStart;
            nativeRenderMs += nativeMs;
            renderCalls++;
            if (solid) {
              appMountMs += mountMs;
              mounts++;
            }
            if (solid) {
              same(
                expected,
                signature(host),
                result.role + " " + result.companyCode,
              );
              if (
                host.getAttribute("data-frt-solid-root") !== "true" ||
                host.querySelectorAll("[data-frt-solid-table]").length !== 1
              )
                throw Error("SolidJS activation missing");
              const rows = [
                ...host.querySelectorAll("tr[data-frt-solid-request]"),
              ];
              if (
                rows.length !== bridge.model.shown.length ||
                rows.some(
                  (r, i) =>
                    r.dataset.frtSolidRequest !==
                    bridge.model.shown[i].requestId,
                )
              )
                throw Error("Row identity/order mismatch");
              const toggle = host.querySelector("[data-frt-filters-toggle]");
              const panel = host.querySelector("#frt-filter-panel");
              if (!toggle || !panel || panel.hidden === (toggle.getAttribute("aria-expanded") === "true"))
                throw Error("Filter panel state is not announced");
              if (panel.hidden) {
                toggle.click();
                for (let attempt = 0; attempt < 20 && panel.hidden; attempt++)
                  await new Promise((resolve) => setTimeout(resolve, 10));
              }
              if (panel.hidden) throw Error("React filters did not open");
              if (
                [...host.querySelectorAll(".frt-ref-private")].some(
                  (c) => c.textContent !== "—",
                )
              )
                throw Error("Unexpected private field presentation");
              for (const row of rows) {
                const owner = row.dataset.frtOriginCompany;
                const id = row.dataset.frtSolidRequest;
                const scope = resolveFRTRequestActionScope(result, id);
                if (!scope || scope.companyCode !== owner ||
                    scope.viewCompanyCode !== result.companyCode ||
                    !row.querySelector('[data-frt-section="discussion"]') ||
                    !row.querySelector('[data-action="frt-voucher-open"]') ||
                    !row.querySelector('[data-frt-section="repeat"]') ||
                    !row.querySelector('[data-frt-section="edit"]') ||
                    !row.querySelector('[data-action="frt-filing-toggle"]') ||
                    row.querySelector(".frt-ref-row-actions").textContent.includes("Open in "))
                  throw Error("Request actions depend on the selected company: " + owner);
                const archive = row.querySelector('[data-action="frt-archive-review"]');
                if (!archive || archive.disabled !== (result.role !== "GENERAL_MANAGER"))
                  throw Error("Company action visibility changed archive eligibility");
              }
              const ids = [...host.querySelectorAll("[id]")].map((e) => e.id);
              if (
                ids.length !== new Set(ids).size ||
                [...host.querySelectorAll("label[for]")].some(
                  (e) => !host.querySelector("#" + e.htmlFor),
                )
              )
                throw Error("Invalid input labels");
              if (host.querySelector("img"))
                throw Error("Unescaped request content");
              const toolbar = host.querySelector(".frt-ref-toolbar");
              const tools = host.querySelector(".frt-ref-table-tools");
              const batchLiquidate = tools.querySelector(
                'button[data-action="frt-batch-liquidate"]',
              );
              const bulkApproval = tools.querySelector(
                'button[data-action="frt-bulk-approve"]',
              );
              if (
                toolbar.querySelectorAll('button[data-slot="button"]')
                  .length !== 8 ||
                [...toolbar.querySelectorAll('button[data-slot="button"]')].some((button) => !button.querySelector("svg")) ||
                !toolbar.querySelector('[data-frt-section="notifications"]') ||
                !toolbar.querySelector('[data-frt-section="archive"]') ||
                !bulkApproval ||
                bulkApproval.disabled ||
                bulkApproval.title !== "Review selected approvals" ||
                !batchLiquidate ||
                batchLiquidate.disabled ||
                batchLiquidate.title !==
                  "Select eligible requests and submit liquidation sequentially"
              )
                throw Error("Reference toolbar or bulk register controls unavailable");
              const form = host.querySelector(".frt-ui-filters"),
                bounds = form.getBoundingClientRect();
              const controls = [...form.querySelectorAll("input,select")];
              if (
                controls.length !== 7 ||
                !form.querySelector('select[name="list"] option[value="archived"]') ||
                !form.querySelector('select[name="in"] option[value=""]') ||
                controls.some((control) => {
                  const box = control.getBoundingClientRect();
                  return (
                    box.left < bounds.left - 1 ||
                    box.right > bounds.right + 1 ||
                    box.width <= 0
                  );
                })
              )
                throw Error("Filter controls overflow the available workspace");
            }
            return {
              host,
              bridge,
              nativeMs,
              mountMs,
              overflow: Math.max(
                0,
                document.documentElement.scrollWidth - innerWidth,
              ),
            };
          }
          function stableRefreshCheck() {
            const current = lastStablePresentation;
            if (
              !current ||
              current.host.getAttribute("data-frt-solid-root") !== "true"
            )
              throw Error("No mounted Fund Tracker SolidJS presentation");
            const host = current.host,
              table = host.querySelector("[data-frt-solid-table]");
            const firstRow = host.querySelector("tr[data-frt-solid-request]"),
              requestId = firstRow?.dataset.frtSolidRequest;
            const search = host.querySelector('input[name="search"]'),
              scroll = host.querySelector(".frt-ref-table-scroll");
            const drawer = slot.querySelector("[data-frt-detail-root]");
            if (
              !table ||
              !firstRow ||
              !requestId ||
              !search ||
              !scroll ||
              !drawer
            )
              throw Error("Fund Tracker stable refresh controls missing");
            const menu = host.querySelector("details");
            if (menu) menu.open = true;
            const setSearchValue = Object.getOwnPropertyDescriptor(
              HTMLInputElement.prototype,
              "value",
            )?.set;
            setSearchValue?.call(search, "UNSAVED-FRT-SEARCH");
            search.dispatchEvent(new Event("input", { bubbles: true }));
            search.focus();
            scroll.scrollLeft = Math.min(
              100,
              Math.max(0, scroll.scrollWidth - scroll.clientWidth),
            );
            const horizontalBefore = scroll.scrollLeft;
            const maxScroll = Math.max(
              0,
              document.documentElement.scrollHeight - innerHeight,
            );
            window.scrollTo(0, Math.min(160, maxScroll));
            const scrollBefore = window.scrollY,
              rowTopBefore = firstRow.getBoundingClientRect().top;
            for (let cycle = 0; cycle < 20; cycle++) {
              if (!adapter.mountFundTrackerRegistrySolid(current.props))
                throw Error(
                  "Fund Tracker unchanged update failed at cycle " + cycle,
                );
              if (
                host.querySelector("[data-frt-solid-table]") !== table ||
                host.querySelector("tr[data-frt-solid-request]") !== firstRow
              )
                throw Error(
                  "Fund Tracker remounted during unchanged cycle " + cycle,
                );
            }
            const updateRequest = (request) =>
              request.requestId === requestId
                ? { ...request, title: "SYNTHETIC-UPDATED-REQUEST" }
                : request;
            const changedResult = {
              ...current.result,
              requests: current.result.requests.map(updateRequest),
            };
            if (current.result.register?.requests)
              changedResult.register = {
                ...current.result.register,
                requests: current.result.register.requests.map(updateRequest),
              };
            let changedBridge = null;
            const changedMarkup = renderFundTrackerNative({
              result: changedResult,
              ...current.filters,
              onRegistryModel: (value) => {
                changedBridge = value;
              },
            });
            if (
              !changedBridge ||
              !reconcileRegistryPresentation(
                slot,
                changedMarkup,
                current.markup,
              )
            )
              throw Error(
                "Fund Tracker native presentation reconciliation failed",
              );
            const changedProps = {
              container: host,
              ...changedBridge,
              auth,
              api,
              userId,
              workspaceId,
            };
            if (!adapter.mountFundTrackerRegistrySolid(changedProps))
              throw Error("Fund Tracker changed-data update failed");
            const updatedRow = host.querySelector(
              'tr[data-frt-solid-request="' + requestId + '"]',
            );
            const state = {
              cycles: 20,
              remounts: 0,
              tableSame: host.querySelector("[data-frt-solid-table]") === table,
              rowSame: updatedRow === firstRow,
              changedData:
                updatedRow?.innerText.includes("SYNTHETIC-UPDATED-REQUEST") ===
                true,
              drawerSame:
                slot.querySelector("[data-frt-detail-root]") === drawer,
              searchSame: host.querySelector('input[name="search"]') === search,
              searchValue: search.value,
              focusPreserved: document.activeElement === search,
              menuOpen: menu ? menu.open : null,
              horizontalBefore,
              horizontalAfter: scroll.scrollLeft,
              scrollBefore,
              scrollAfter: window.scrollY,
              rowTopBefore,
              rowTopAfter: updatedRow?.getBoundingClientRect().top,
            };
            if (
              !state.tableSame ||
              !state.rowSame ||
              !state.changedData ||
              !state.drawerSame ||
              !state.searchSame ||
              state.searchValue !== "UNSAVED-FRT-SEARCH" ||
              !state.focusPreserved ||
              state.horizontalBefore !== state.horizontalAfter ||
              state.scrollBefore !== state.scrollAfter ||
              Math.abs(state.rowTopBefore - state.rowTopAfter) > 1 ||
              (menu && !state.menuOpen)
            )
              throw Error(
                "Fund Tracker state preservation failed: " +
                  JSON.stringify(state),
              );
            return state;
          }
          const presentation = [];
          for (const mode of ["unified", "local"]) {
            const rendered = await render(report("WASS", "GENERAL_MANAGER", mode));
            if (rendered.overflow > 2)
              throw Error("Document overflow " + rendered.overflow);
            const tableScroll = rendered.host.querySelector(
              ".frt-ref-table-scroll",
            );
            if (
              innerWidth < 980 &&
              (!tableScroll ||
                tableScroll.scrollWidth <= tableScroll.clientWidth)
            )
              throw Error(
                "Responsive registry lost its contained horizontal scrolling",
              );
            presentation.push(mode);
          }
          let roleFixtures = 0;
          for (const role of [
            "GENERAL_MANAGER",
            "FINANCE_MANAGER",
            "FINANCE_APPROVER",
            "REQUESTOR",
          ]) {
            for (const company of companies) {
              const rendered = await render(report(company.code, role));
              for (const row of rendered.host.querySelectorAll(
                "tr[data-frt-solid-request]",
              )) {
                const foreign = row.dataset.frtOriginCompany !== company.code;
                if (
                  role === "REQUESTOR" &&
                  row.querySelector(
                    '[data-action="frt-date-edit"],[data-action="frt-payee-correct"],[data-action="frt-person-edit"]',
                  )
                )
                  throw Error("Requestor action changed");
                if (
                  foreign &&
                  ["FINANCE_MANAGER", "FINANCE_APPROVER"].includes(role)
                ) {
                  const upload = row.querySelector(
                    'button[aria-label="Upload attachments"]',
                  );
                  const view = row.querySelector(
                    'button[aria-label="View Attachments"]',
                  );
                  const downloadAll = row.querySelector(
                    'button[aria-label="Download All Attachments"]',
                  );
                  const hasAttachments =
                    row.dataset.frtOriginCompany !== "PSTI";
                  if (
                    !upload ||
                    upload.disabled ||
                    !view ||
                    view.disabled ||
                    !downloadAll ||
                    downloadAll.disabled === hasAttachments
                  )
                    throw Error(
                      "Cross-company attachment actions unavailable for " +
                        role +
                        " / " +
                        row.dataset.frtOriginCompany,
                    );
                }
              }
              roleFixtures++;
            }
          }
          const full = report("WASS", "GENERAL_MANAGER");
          const cases = [
            { statusFilter: "pending" },
            { statusFilter: "COMPLETED", filingStatus: "NOT_FILED" },
            { filingStatus: "FILED" },
            { dateFrom: "2026-12-05", dateTo: "2026-12-10" },
            { statusFilter: "UNKNOWN_STATUS" },
            { page: 1 },
            { page: 99 },
            { searchQuery: "DV-WASS" },
          ];
          for (const filter of cases) await render(full, filter);
          await render(report("WASS", "GENERAL_MANAGER", "unavailable"));
          await render({ ...full, aging: null, agingStatus: "UNAVAILABLE" });
          const { host } = await render(full);
          const events = [];
          const click = (e) => {
            const action = e.target.closest("[data-action]");
            if (action)
              events.push([
                action.dataset.action,
                action.dataset.requestId || "",
                action.dataset.page || "",
              ]);
          };
          const submit = (e) => {
            e.preventDefault();
            events.push([
              "submit",
              Object.fromEntries(new FormData(e.target)),
            ]);
          };
          slot.addEventListener("click", click);
          slot.addEventListener("submit", submit);
          host
            .querySelector('[data-action="frt-finance-page"][data-page="1"]')
            .click();
          host.querySelector('[data-action="frt-finance-detail"]').click();
          host.querySelector('input[name="search"]').value = "synthetic";
          host.querySelector('form button[type="submit"]').click();
          slot.removeEventListener("click", click);
          slot.removeEventListener("submit", submit);
          if (
            events[0]?.[0] !== "frt-finance-page" ||
            events[1]?.[0] !== "frt-finance-detail" ||
            events[2]?.[0] !== "submit" ||
            events[2]?.[1]?.list !== "active" ||
            events[2]?.[1]?.in !== "" ||
            events[2]?.[1]?.search !== "synthetic"
          )
            throw Error("Delegated events did not reach native owner");
          const details = {
            status: "PASS",
            detail: {
              voucher: requests[0].voucher,
              title: requests[0].title,
              dateNeeded: requests[0].dateNeeded,
              status: "IN_PROGRESS",
              liquidationStatus: "NOT_SUBMITTED",
              financeApproved: true,
              transferConfirmed: false,
              closed: false,
              workflow: [
                {
                  code: "transfer",
                  label: "General Manager verification",
                  candidate: true,
                },
              ],
            },
            presentation: {
              requestor: "Fixture Requestor",
              fundSource: "Operating Fund",
              categories: ["Office supplies"],
            },
            collaboration: {
              comments: [],
              audit: { events: [], requests: [], hasMore: false },
            },
          };
          await render(full, {
            detailResult: details,
            selectedRequestId: requests[0].requestId,
          });
          const panel = slot.querySelector("[data-frt-detail-root]");
          const nav = panel.querySelector("[data-frt-detail-solid]");
          if (
            !nav ||
            nav.querySelectorAll('button[data-slot="button"]').length !== 4
          )
            throw Error("Shared detail navigation missing");
          const body = panel.querySelector(".frt-reference-detail-body");
          const panelBox = panel.getBoundingClientRect();
          if (
            panelBox.left < 0 ||
            panelBox.right > innerWidth + 1 ||
            panelBox.top < 0 ||
            panelBox.bottom > innerHeight + 1 ||
            body.scrollWidth > body.clientWidth + 2
          )
            throw Error("Detail overflow");
          const navButtons = [
            ...nav.querySelectorAll('button[data-slot="button"]'),
          ];
          const sections = [
            "information",
            "transfer",
            "activity",
            "discussion",
          ];
          const labels = [
            "Request information",
            "Transfer",
            "Activity",
            "Discussion",
          ];
          if (nav.getAttribute("aria-label") !== "Request detail sections")
            throw Error("Detail navigation label missing");
          if (
            navButtons.some(
              (button, index) =>
                button.type !== "button" ||
                button.innerText.trim() !== labels[index],
            )
          )
            throw Error("Detail navigation labels or button semantics changed");
          const nativeComment = panel.querySelector(
            "[data-frt-detail-comment]",
          );
          const nativeTransfer = panel.querySelector("[data-frt-gm-card]");
          const nativeActions = [
            ...panel.querySelectorAll('[data-action="frt-finance-action"]'),
          ];
          if (!nativeComment || !nativeTransfer)
            throw Error("Native financial detail controls missing");
          for (const [index, section] of sections.entries()) {
            const target = panel.querySelector(
              '[data-frt-detail-section="' + section + '"]',
            );
            if (!target) throw Error("Detail section missing: " + section);
            const heading = target.querySelector("h3");
            if (!heading)
              throw Error("Detail section heading missing: " + section);
            const beforeRect = heading.getBoundingClientRect(),
              beforeBody = body.getBoundingClientRect();
            const wasVisible =
              beforeRect.bottom > beforeBody.top &&
              beforeRect.top < beforeBody.bottom;
            const previousScroll = body.scrollTop;
            navButtons[index].click();
            if (!target.contains(document.activeElement))
              throw Error("Detail section focus failed: " + section);
            const afterRect = heading.getBoundingClientRect(),
              afterBody = body.getBoundingClientRect();
            if (
              afterRect.bottom <= afterBody.top ||
              afterRect.top >= afterBody.bottom
            )
              throw Error(
                "Detail section did not scroll into view: " + section,
              );
            if (!wasVisible && body.scrollTop === previousScroll)
              throw Error(
                "Detail section scroll position did not change: " + section,
              );
            if (
              panel.querySelector("[data-frt-detail-comment]") !==
                nativeComment ||
              panel.querySelector("[data-frt-gm-card]") !== nativeTransfer ||
              JSON.stringify(
                [
                  ...panel.querySelectorAll(
                    '[data-action="frt-finance-action"]',
                  ),
                ].map((button) => button.dataset.frtAction),
              ) !==
                JSON.stringify(
                  nativeActions.map((button) => button.dataset.frtAction),
                )
            )
              throw Error(
                "Native financial controls changed during section navigation: " +
                  section,
              );
          }
          const approvalDrafts = [...nativeTransfer.querySelectorAll('textarea')];
          for (const [index, field] of approvalDrafts.entries()) field.value = 'Lifecycle draft '+index;
          adapter.disposeFundTrackerRegistrySolid();
          const restoredPanel = slot.querySelector("[data-frt-detail-root]");
          const restoredTransfer = restoredPanel?.querySelector("[data-frt-gm-card]");
          const restoredDrafts = [...(restoredTransfer?.querySelectorAll("textarea") || [])];
          if (!restoredPanel || !restoredTransfer || restoredDrafts.length !== approvalDrafts.length ||
              restoredDrafts.some((field,index)=>field.value!=='Lifecycle draft '+index))
            throw Error("Native fallback did not preserve approval drafts during SolidJS disposal");
          if (restoredPanel.querySelector("[data-frt-detail-solid]"))
            throw Error("Detail SolidJS navigation not disposed");
          if (!restoredPanel.querySelector("[data-frt-detail-comment]"))
            throw Error("Native discussion controls were not restored");
          const restoredActions = [...restoredPanel.querySelectorAll('[data-action="frt-finance-action"]')]
            .map(button=>button.dataset.frtAction);
          if (JSON.stringify(restoredActions) !== JSON.stringify(nativeActions.map(button=>button.dataset.frtAction)))
            throw Error("Native financial actions changed during SolidJS disposal");
          adapter.disposeFundTrackerRegistrySolid({disposeApproval:true});
          if (restoredPanel.querySelector('[data-frt-solid-approval]') || !restoredPanel.querySelector('[data-frt-gm-card]'))
            throw Error('Explicit approval cleanup did not retain native fallback');
          const voucherUI = await import("./frontend/frt-voucher-document.js");
          const voucherHost = document.createElement("div");
          voucherHost.className = "modal-backdrop";
          voucherHost.innerHTML =
            '<section class="modal frt-collab-panel"><div class="frt-collab-panel-body">' +
            voucherUI.renderFRTVoucherDocument({
              workspaceId,
              requestId: requests[0].requestId,
              company: companies[0],
              voucherNumber: "DV-FIXTURE",
              title: "Synthetic voucher",
              totalAmount: "205.75",
              items: [{ category: "Office supplies", amount: "205.75" }],
              accounting: {
                lines: [],
                balanced: false,
                debitTotal: "0.00",
                creditTotal: "0.00",
              },
            }) +
            "</div></section>";
          document.body.append(voucherHost);
          const voucherPanel = voucherHost.querySelector(".frt-collab-panel"),
            accountingInput = voucherPanel.querySelector(
              "[data-accounting-field]",
            );
          if (!(await voucherUI.enhanceFRTVoucherPresentation(voucherPanel)))
            throw Error("Voucher SolidJS navigation unavailable");
          const voucherNav = voucherPanel.querySelector(
            "[data-frt-voucher-solid]",
          );
          if (
            voucherNav.querySelectorAll('button[data-slot="button"]').length !==
            3
          )
            throw Error("Voucher shared buttons missing");
          for (const [index, section] of [
            "accounting",
            "document",
            "workflow",
          ].entries()) {
            voucherNav.querySelectorAll("button")[index].click();
            if (
              !voucherPanel
                .querySelector('[data-frt-voucher-section="' + section + '"]')
                .contains(document.activeElement)
            )
              throw Error("Voucher section focus failed");
          }
          if (
            voucherPanel.querySelector("[data-accounting-field]") !==
              accountingInput ||
            voucherPanel.querySelectorAll(
              ".frt-voucher-toolbar button:disabled",
            ).length !== 4
          )
            throw Error("Voucher native controls changed");
          const voucherBox = voucherPanel.getBoundingClientRect();
          if (
            voucherBox.left < 0 ||
            voucherBox.right > innerWidth + 1 ||
            voucherPanel.scrollWidth > voucherPanel.clientWidth + 2
          )
            throw Error("Voucher workspace overflow");
          if (
            voucherPanel.querySelectorAll(".frt-voucher-table-scroll")
              .length !== 2
          )
            throw Error("Voucher table containment missing");
          voucherHost.remove();
          await new Promise((resolve) => setTimeout(resolve, 0));
          const samples = [];
          for (let i = 0; i < 6; i++) {
            const r = await render(full);
            samples.push(r.mountMs);
          }
          samples.sort((a, b) => a - b);
          const median = (samples[2] + samples[3]) / 2;
          if (median > 100)
            throw Error(
              "Median SolidJS mount overhead exceeded 100ms: " + median,
            );
          adapter.disposeFundTrackerRegistrySolid();
          if (slot.querySelector("[data-frt-solid-root]"))
            throw Error("SolidJS root not disposed");
          const direct =
            await import("./frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js");
          const native = await render(full, {}, false);
          const mounted = direct.mountFundTrackerHost(native.host, {
            ...native.bridge,
            auth,
            api,
            userId,
            workspaceId,
            loadReactDashboard: () =>
              import(
                new URL(
                  "./frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js?v=cp-frt-react-dashboard-01a-20261219",
                  location.href,
                ).href,
              ),
          });
          try {
            const ready = await Promise.race([
              mounted.ready,
              new Promise((resolve) => setTimeout(() => resolve(false), 1000)),
            ]);
            if (!ready)
              throw Error("Shared CRM host readiness was not signaled");
          } finally {
            mounted.dispose();
          }
          let blockedBridge = false;
          slot.innerHTML = renderFundTrackerNative({
            result: { status: "BLOCKED", reason: "SIGNED_SESSION_EXPIRED" },
            onRegistryModel: () => {
              blockedBridge = true;
            },
          });
          if (blockedBridge || slot.querySelector("[data-frt-solid-host]"))
            throw Error("Blocked view mounted");
          if (rpcCalls) throw Error("Unexpected RPC calls");
          const wizard = await import("./frontend/frt-request-wizard.js");
          const recipientUI = await import("./frontend/frt-recipient-ui.js");
          const preparedWizard = await adapter.prepareFundTrackerRequestWizard();
          if (!preparedWizard) throw Error("Solid request wizard bundle unavailable");
          const exerciseWizard = async (useSolid) => {
            const modal = document.createElement("div");
            modal.className = "modal-backdrop";
            modal.innerHTML =
              '<section class="modal"><div class="modal-head"><h2>New Fund Request</h2><button type="button" class="modal-close" aria-label="Close">Close</button></div><form id="modal-form">' +
              wizard.renderFRTRequestWizard({ companies, requestDate: "2026-12-11" }) +
              '<div class="modal-actions"><button type="button" data-dismiss>Cancel</button><button type="submit">Submit Fund Request</button></div></form></section>';
            document.body.append(modal);
            try {
              const form = modal.querySelector("form");
              if (useSolid && !adapter.mountPreparedFundTrackerRequestWizard(modal, preparedWizard))
                throw Error("Solid request wizard did not mount");
              if (!useSolid && adapter.mountPreparedFundTrackerRequestWizard(modal, null))
                throw Error("Native fallback was not retained");
              if (Boolean(modal.querySelector("[data-frt-wizard-form-solid]")) !== useSolid)
                throw Error("Incorrect wizard renderer");
              const originalCompany = form.elements.companyCode;
              const qrInput = modal.querySelector("[data-frt-qr-file]");
              const controller = wizard.enhanceFRTRequestWizard(modal);
              const next = () => modal.querySelector(".frt-wizard-next").click();
              const back = () => modal.querySelector(".frt-wizard-back").click();
              const expectStep = (step) => {
                if (controller.getStep() !== step ||
                    modal.querySelector('[aria-current="step"]').dataset.frtStepIndicator !== String(step) ||
                    modal.querySelector("[data-frt-step]:not([hidden])").dataset.frtStep !== String(step))
                  throw Error("Wizard navigation mismatch at step " + step);
              };
              // Every step opens without finishing the others; only filing is gated.
              const submitButton = modal.querySelector("[type=submit]");
              next(); expectStep(2); next(); expectStep(3);
              if (!submitButton.disabled || modal.querySelector("[data-frt-wizard-missing]").hidden ||
                  !modal.querySelector("[data-frt-wizard-missing]").textContent.includes("Account Number"))
                throw Error("Incomplete request must disable filing and name what is missing");
              modal.querySelector('[data-frt-step-indicator="1"] [data-frt-step-go]').click(); expectStep(1);
              if (!wizard.restoreFRTWizardDraft(modal, {
                companyCode: "WASS", requestDate: "2026-12-11", dateNeeded: "2026-12-20",
                fundSource: "CASH ON HAND", department: "Engineering", description: "Synthetic",
                items: [{category: "Freight In", amount: "120.50"}, {category: "Fuel", amount: "85.25"}],
              }, {companies})) throw Error("Draft restore failed");
              const total = () => modal.querySelector("[data-frt-wizard-total]").textContent;
              if (total() !== "₱205.75") throw Error("Draft exact total changed");
              modal.querySelector("[data-frt-add-expense]").click();
              const rows = [...modal.querySelectorAll(".frt-wizard-expense")];
              if (rows.length !== 3) throw Error("Expense append failed");
              rows[2].querySelector("[name=expenseCategory]").value = "Freight In";
              const amount = rows[2].querySelector("[name=expenseAmount]");
              amount.value = "9.25"; amount.dispatchEvent(new Event("input",{bubbles:true}));
              if (total() !== "₱215.00") throw Error("Expense edit total mismatch");
              rows[2].querySelector("[data-frt-remove-expense]").click();
              if (total() !== "₱205.75" || modal.querySelectorAll(".frt-wizard-expense").length !== 2)
                throw Error("Expense removal failed");
              next(); expectStep(2);
              const id = "12345678-1234-4123-8123-123456789abc";
              const recipient = {id,recipientName:"Synthetic supplier",accountName:"Synthetic holder",bankName:"Test bank",accountNumber:"123456",qrPath:null};
              let saves=0,uploads=0;
              const client = {
                async list(){return [{...recipient}]},
                async save(payload){saves++;if(payload.accountNumber!=="123456")throw Error("Recipient payload mismatch");return {id}},
                async uploadQR(payload){uploads++;if(payload.recipientId!==id || payload.file.name!=="test.png")throw Error("QR payload mismatch");recipient.qrPath="synthetic/qr.png";},
              };
              await recipientUI.mountFRTRecipientUI(modal,{client,scope:()=>({companyCode:"WASS"})});
              const selection=modal.querySelector("[data-frt-saved-recipient]");
              selection.value=id;selection.dispatchEvent(new Event("change",{bubbles:true}));
              if(form.elements.recipientAccount.value!=="123456")throw Error("Recipient selection did not fill account");
              modal.querySelector("[data-frt-save-recipient]").click();
              for(let i=0;i<40&&modal.querySelector("[data-frt-save-recipient]").disabled;i++)await new Promise(resolve=>setTimeout(resolve,5));
              if(saves!==1||selection.value!==id)throw Error("Recipient save/select persistence failed");
              const transfer=new DataTransfer();transfer.items.add(new File(["synthetic"],"test.png",{type:"image/png"}));
              qrInput.files=transfer.files;qrInput.dispatchEvent(new Event("change",{bubbles:true}));
              back();expectStep(1);next();expectStep(2);
              if(qrInput!==modal.querySelector("[data-frt-qr-file]")||qrInput.files.length!==1||selection.value!==id)
                throw Error("Step change destroyed recipient or selected file");
              modal.querySelector("[data-frt-upload-qr]").click();
              for(let i=0;i<40&&modal.querySelector("[data-frt-preview-qr]").disabled;i++)await new Promise(resolve=>setTimeout(resolve,5));
              if(uploads!==1||modal.querySelector("[data-frt-preview-qr]").disabled)
                throw Error("QR upload or preview availability failed");
              next();expectStep(3);
              if(submitButton.disabled||!modal.querySelector("[data-frt-wizard-missing]").hidden)throw Error("Complete request must enable filing");
              if(form!==modal.querySelector("form")||form.elements.companyCode!==originalCompany)
                throw Error("Wizard replaced live form controls");
              let submitted=null;
              form.addEventListener("submit",event=>{event.preventDefault();submitted=wizard.collectFRTWizardRequest(new FormData(form));});
              modal.querySelector("[type=submit]").click();
              if(!submitted||submitted.title!=="Freight In, Fuel - WASS - 205.75"||submitted.recipientAccount!=="123456")
                throw Error("Wizard submission payload changed");
              const box=modal.querySelector(".modal").getBoundingClientRect();
              if(box.left<0||box.right>innerWidth+1||box.top<0||box.bottom>innerHeight+1)
                throw Error("Wizard exceeds viewport");
              return submitted;
            } finally {
              modal.remove();
              await new Promise(resolve=>setTimeout(resolve,0));
            }
          };
          // Failed optional mounts must leave the exact native controls available.
          const failedWizard=document.createElement("div");
          failedWizard.innerHTML='<form id="modal-form">'+wizard.renderFRTRequestWizard({companies})+'</form>';
          document.body.append(failedWizard);
          try{
            const original=failedWizard.querySelector("[name=companyCode]");
            if(adapter.mountPreparedFundTrackerRequestWizard(failedWizard,{mountFundTrackerRequestWizard(){throw Error("Synthetic mount failure");}})||
               failedWizard.querySelector("[name=companyCode]")!==original||
               failedWizard.querySelector("[data-frt-wizard-form-solid]"))
              throw Error("Native wizard fallback failed");
          }finally{failedWizard.remove();}
          const nativeWizardPayload=await exerciseWizard(false);
          const solidWizardPayload=await exerciseWizard(true);
          if(JSON.stringify(nativeWizardPayload)!==JSON.stringify(solidWizardPayload))
            throw Error("Native and Solid wizard submission payloads differ");
          // The production adapter now prefers React; retain Solid and native behavior
          // as verified fallbacks while asserting exact signed payload parity.
          const reactHost=await adapter.prepareFundTrackerRequestWizard();
          if(reactHost?.framework!=='react')throw Error("React wizard production adapter unavailable");
          const exerciseReact=async()=>{
            const view=document.createElement("div");
            view.className="modal-backdrop";
            view.innerHTML='<section class="modal"><div class="modal-head"><h2>New Fund Request</h2><button class="modal-close" type="button">Close</button></div><form id="modal-form">'+wizard.renderFRTRequestWizard({companies,requestDate:"2026-12-11"})+'<div class="modal-actions"><button type="submit">Submit Fund Request</button></div></form></section>';
            document.body.append(view);
            try{
              if(!adapter.mountPreparedFundTrackerRequestWizard(view,reactHost))throw Error("React wizard production mount failed");
              const mounted=view.querySelector('[data-frt-wizard-form-react]');
              if(!mounted||mounted.frtWizardController?.getStep()!==1)throw Error("React wizard synchronous controller unavailable");
              const controller=wizard.enhanceFRTRequestWizard(view);
              if(!wizard.restoreFRTWizardDraft(view,{
                companyCode:"WASS",requestDate:"2026-12-11",dateNeeded:"2026-12-20",
                fundSource:"CASH ON HAND",department:"Engineering",description:"Synthetic",
                items:[{category:"Freight In",amount:"120.50"},{category:"Fuel",amount:"85.25"}],
                recipientName:"Synthetic supplier"
              },{companies}))throw Error("React production draft restoration failed");
              if(view.querySelectorAll('[data-frt-expenses] .frt-wizard-expense').length!==2)throw Error("React production expense count changed");
              const first=view.querySelector('[data-expense-index="1"]');
              mounted.frtWizardController.removeExpense(1);
              mounted.frtWizardController.appendExpense();
              if(first!==view.querySelector('[data-expense-index="1"]')||view.querySelectorAll('[name="expenseAmount"]').length!==3)
                throw Error("React row identity or first-row protection changed");
              const third=view.querySelectorAll('[data-frt-expenses] .frt-wizard-expense')[2];
              third.querySelector('[name="expenseCategory"]').value="Freight In";
              const amount=third.querySelector('[name="expenseAmount"]');amount.value="9.25";amount.dispatchEvent(new Event("input",{bubbles:true}));
              if(view.querySelector('[data-frt-wizard-total]').textContent!=="₱215.00")throw Error("React expense total changed");
              third.querySelector('[data-frt-remove-expense]').click();
              if(view.querySelector('[data-frt-wizard-total]').textContent!=="₱205.75")throw Error("React restored total changed");
              controller.setStep(2);
              const recipientId="12345678-1234-4123-8123-123456789abc";
              let uploads=0;
              await recipientUI.mountFRTRecipientUI(view,{client:{
                async list(){return [{id:recipientId,recipientName:"Synthetic supplier",accountName:"Synthetic holder",bankName:"Test bank",accountNumber:"123456",qrPath:null}]},
                async uploadQR(payload){if(payload.recipientId!==recipientId||payload.file.name!=="test.png")throw Error("React QR payload mismatch");uploads++;}
              },scope:()=>({companyCode:"WASS"})});
              const selected=view.querySelector('[data-frt-saved-recipient]');
              selected.value=recipientId;selected.dispatchEvent(new Event("change",{bubbles:true}));
              const input=view.querySelector('[data-frt-qr-file]');
              const transfer=new DataTransfer();transfer.items.add(new File(["synthetic"],"test.png",{type:"image/png"}));
              input.files=transfer.files;input.dispatchEvent(new Event("change",{bubbles:true}));
              controller.setStep(1);controller.setStep(2);
              if(view.querySelector('[data-frt-qr-file]')!==input||input.files.length!==1||selected.value!==recipientId)
                throw Error("React navigation lost native recipient or QR file");
              view.querySelector('[data-frt-upload-qr]').click();
              for(let i=0;i<40&&uploads!==1;i++)await new Promise(resolve=>setTimeout(resolve,5));
              if(uploads!==1)throw Error("React QR upload integration failed");
              controller.setStep(3);
              const form=view.querySelector('form');
              const payload=wizard.collectFRTWizardRequest(new FormData(form));
              if(payload.title!=="Freight In, Fuel - WASS - 205.75"||payload.recipientAccount!=="123456"||
                 JSON.stringify(payload.items)!==JSON.stringify([{category:"Freight In",amount:"120.50"},{category:"Fuel",amount:"85.25"}]))
                throw Error("React signed collection payload changed");
              return payload;
            }finally{view.remove();await new Promise(resolve=>setTimeout(resolve,0));}
          };
          const reactWizardPayload=await exerciseReact();
          if(JSON.stringify(reactWizardPayload)!==JSON.stringify(solidWizardPayload))
            throw Error("React and Solid wizard signing payloads differ");
          const editWizard=await import("./frontend/frt-request-edit.js");
          for(const useSolid of [false,true]){
            const edit=document.createElement("div");
            edit.className="modal-backdrop";
            edit.innerHTML='<section class="modal"><div class="modal-head"><h2>Edit Fund Request</h2><button class="modal-close" type="button">Close</button></div><form id="modal-form">'+
              wizard.renderFRTRequestWizard({companies,requestDate:"2026-12-11",editing:true,filingStatus:"FILED"})+
              '<div class="modal-actions"><button type="submit">Save Changes</button></div></form></section>';
            document.body.append(edit);
            try {
              if(useSolid&&!adapter.mountPreparedFundTrackerRequestWizard(edit,preparedWizard))throw Error("Edit Solid mount failed");
              const snapshot={companyCode:"WAO",requestDate:"2026-12-11",dateNeeded:"2026-12-20",
                fundSource:"CASH ON HAND",department:"Engineering",description:"Edit fixture",recipientName:"Synthetic",
                recipientBank:"Test bank",hasDestinationAccount:true,canEditFinancial:true,
                items:[{id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",category:"Freight In",amount:"12.75"}]};
              if(!editWizard.hydrateFRTEditWizard(edit,snapshot,companies))throw Error("Edit hydration failed");
              const editForm=edit.querySelector("form"),button=edit.querySelector("[data-frt-save-recipient]");
              const controller=wizard.enhanceFRTRequestWizard(edit);
              if(!editForm.elements.companyCode.disabled||!editForm.elements.requestDate.disabled||
                editForm.elements.recipientAccount.required||!button.disabled||
                !edit.querySelector(".frt-wizard-status").textContent.includes("Filed"))throw Error("Edit mode parity failed");
              controller.setStep(3);
              const payload=editWizard.collectFRTEditPayload(new FormData(editForm),edit,snapshot);
              if(payload.items[0].id!==snapshot.items[0].id||payload.items[0].amount!=="12.75")
                throw Error("Edit payload lost existing item identity");
            } finally {edit.remove();await new Promise(resolve=>setTimeout(resolve,0));}
          }
          {
            const liquidation =
              await import("./frontend/frt-liquidation-ui.js");
            const finance = await import("./frontend/frt-finance-ui.js");
            const liquidationHost = document.createElement("div");
            liquidationHost.className = "modal-backdrop";
            liquidationHost.innerHTML =
              '<section class="modal"><form>' +
              liquidation.renderFRTLiquidationForm({
                requestedAmount: "100.00",
                spentAmount: "0.00",
                remainingAmount: "100.00",
                reconciliationState: "NOT_SUBMITTED",
                items: [
                  {
                    description: "Synthetic receipt",
                    receiptDate: "2026-12-11",
                    amount: "18.25",
                  },
                ],
              }) +
              '<div class="modal-actions"><button type="submit">Submit liquidation</button></div></form></section>';
            document.body.append(liquidationHost);
            liquidation.enhanceFRTLiquidationForm(liquidationHost);
            const total = () =>
              liquidationHost.querySelector(
                "[data-frt-liquidation-draft-total]",
              ).textContent;
            const balance = () =>
              liquidationHost.querySelector(
                "[data-frt-liquidation-draft-balance]",
              ).textContent;
            if (total() !== "₱18.25" || balance() !== "To Return — ₱81.75")
              throw Error("Liquidation saved draft total");
            if (
              !liquidationHost.querySelector("[data-frt-receipt-remove]")
                .disabled
            )
              throw Error("Only receipt can be removed");
            liquidationHost.querySelector("[data-frt-receipt-add]").click();
            if (
              total() !== "Incomplete receipts" ||
              balance() !== "Incomplete receipts"
            )
              throw Error("Incomplete receipt total");
            const row = liquidationHost.querySelectorAll(".frt-receipt-row")[1];
            for (const [name, value] of Object.entries({
              description: "Second receipt",
              receiptDate: "2026-12-11",
              amount: "31.75",
            })) {
              const input = row.querySelector(
                '[data-frt-receipt="' + name + '"]',
              );
              input.value = value;
              input.dispatchEvent(new Event("input", { bubbles: true }));
            }
            if (
              total() !== "₱50.00" ||
              liquidation.collectFRTLiquidationForm(liquidationHost).items
                .length !== 2
            )
              throw Error("Liquidation exact receipt reconciliation changed");
            const amount = row.querySelector('[data-frt-receipt="amount"]');
            for (const [value, expected] of [
              ["81.75", "Balanced — ₱0.00"],
              ["81.76", "Excess — ₱0.01"],
            ]) {
              amount.value = value;
              amount.dispatchEvent(new Event("input", { bubbles: true }));
              if (balance() !== expected)
                throw Error("Draft variance mismatch " + expected);
            }
            const box = liquidationHost
              .querySelector(".modal")
              .getBoundingClientRect();
            if (
              box.left < 0 ||
              box.right > innerWidth + 1 ||
              liquidationHost.querySelector(".modal").scrollWidth >
                liquidationHost.querySelector(".modal").clientWidth + 2
            )
              throw Error("Liquidation workspace overflow");
            row.querySelector("[data-frt-receipt-remove]").click();
            if (total() !== "₱18.25" || balance() !== "To Return — ₱81.75")
              throw Error("Liquidation remove failed");
            liquidationHost.remove();
            const extendedHost = document.createElement("div");
            extendedHost.className = "modal-backdrop";
            const savedId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
            let downloaded = null;
            extendedHost.innerHTML =
              '<section class="modal"><form>' +
              liquidation.renderFRTLiquidationForm({
                detailVersion: 1,
                requestedAmount: "100.00",
                spentAmount: "18.25",
                remainingAmount: "81.75",
                reconciliationState: "UNLIQUIDATED",
                items: [
                  {
                    description: "Extended receipt",
                    receiptDate: "2026-12-15",
                    amount: "18.25",
                    requestedAmount: "20.00",
                    vendorAddress: "Cebu City",
                    vendorTin: "001-002-003",
                  },
                ],
                attachments: [
                  {
                    id: savedId,
                    name: "Saved receipt.pdf",
                    type: "application/pdf",
                    size: 14,
                    available: true,
                  },
                ],
              }) +
              '<div class="modal-actions"><button type="submit">Submit liquidation</button></div></form></section>';
            document.body.append(extendedHost);
            liquidation.enhanceFRTLiquidationForm(extendedHost, {
              downloadAttachment: async (id) => {
                downloaded = id;
              },
            });
            if (
              extendedHost.querySelector('[data-frt-receipt="vendorTin"]')
                .value !== "001-002-003" ||
              extendedHost.querySelector('[data-frt-receipt="vendorAddress"]')
                .value !== "Cebu City"
            )
              throw Error("Persistent vendor details were not hydrated");
            if (
              !extendedHost
                .querySelector("[data-frt-allocation-total]")
                .textContent.includes("₱80.00") ||
              !extendedHost
                .querySelector("[data-frt-expense-variance]")
                .textContent.includes("₱1.75")
            )
              throw Error("Allocation variance incorrect");
            extendedHost
              .querySelector("[data-frt-liquidation-download]")
              .click();
            await Promise.resolve();
            if (downloaded !== savedId)
              throw Error("Saved document download action not bound");
            const fileInput = extendedHost.querySelector(
              "[data-frt-liquidation-files]",
            );
            const selectFiles = (files) => {
              const transfer = new DataTransfer();
              files.forEach((file) => transfer.items.add(file));
              fileInput.files = transfer.files;
              fileInput.dispatchEvent(new Event("change", { bubbles: true }));
            };
            selectFiles([
              new File(["%PDF-1.4"], "receipt.pdf", {
                type: "application/pdf",
              }),
            ]);
            if (
              liquidation.collectFRTLiquidationForm(extendedHost).files
                .length !== 1
            )
              throw Error("Supporting document staging failed");
            selectFiles(
              Array.from(
                { length: 19 },
                (_, i) =>
                  new File(["%PDF-1.4"], "extra-" + i + ".pdf", {
                    type: "application/pdf",
                  }),
              ),
            );
            if (
              liquidation.collectFRTLiquidationForm(extendedHost).files
                .length !== 1 ||
              !extendedHost
                .querySelector("[data-frt-file-status]")
                .textContent.includes("20")
            )
              throw Error("Document limit not enforced");
            extendedHost.querySelector("[data-frt-remove-file]").click();
            if (
              liquidation.collectFRTLiquidationForm(extendedHost).files
                .length !== 0
            )
              throw Error("Staged document removal failed");
            const extendedBox = extendedHost
              .querySelector(".modal")
              .getBoundingClientRect();
            if (
              extendedBox.left < 0 ||
              extendedBox.right > innerWidth + 1 ||
              extendedHost.querySelector(".modal").scrollWidth >
                extendedHost.querySelector(".modal").clientWidth + 2
            )
              throw Error("Extended liquidation workspace overflow");
            extendedHost.remove();
            const review = document.createElement("div");
            review.className = "modal-backdrop";
            review.innerHTML =
              '<section class="modal"><form>' +
              finance.renderFRTActionReview({
                label: "Finance approval",
                title: "<Synthetic>",
                voucher: "DV-FIXTURE",
                status: "PENDING_APPROVAL",
                payloadMarkup: '<input name="reason" value="Fixture">',
              }) +
              '<button type="submit">Confirm Finance approval</button></form></section>';
            document.body.append(review);
            if (
              review.querySelector("[name=reason]").value !== "Fixture" ||
              review.querySelector(".frt-action-review-card strong")
                .textContent !== "<Synthetic>"
            )
              throw Error("Review contract changed");
            const reviewBox = review
              .querySelector(".modal")
              .getBoundingClientRect();
            if (reviewBox.left < 0 || reviewBox.right > innerWidth + 1)
              throw Error("Approval review overflow");
            review.remove();
          }
          if (theme === "light") {
            await render(full, {
              detailResult: details,
              selectedRequestId: requests[0].requestId,
            });
            const stable = stableRefreshCheck();
            if (stable.cycles !== 20 || stable.remounts !== 0)
              throw Error("Fund Tracker stable refresh acceptance failed");
          }
          return {
            presentation,
            roleFixtures,
            filterFixtures: cases.length + 2,
            medianMountMs: median,
            phaseTiming: {
              importsMs,
              preloadMs,
              nativeRenderMs,
              appMountMs,
              renderCalls,
              mounts,
              checksAndInteractionsMs: Math.max(
                0,
                performance.now() - fixtureStarted - importsMs - preloadMs - nativeRenderMs - appMountMs,
              ),
            },
          };
        },
        { companies, requests, summary, aging, userId, workspaceId, theme },
      );
      const evaluateMs = performance.now() - evaluationStarted;
      assert.deepEqual(errors, [], width + " " + theme + " browser errors");
      const { phaseTiming, ...result } = output;
      results.push({ width, height, theme, ...result });
      const closeStarted = performance.now();
      await page.close();
      phaseTimings.push({
        width,
        height,
        theme,
        pageSetupMs,
        navigationMs,
        evaluateMs,
        closeMs: performance.now() - closeStarted,
        ...phaseTiming,
      });
    }
  }
  console.log(
    "CP_CRM_FE_MOD_03A_WORKER_BROWSER_PASS " +
      JSON.stringify({
        presentations: results.length * 2,
        roleFixtures: results[0].roleFixtures,
        filterFixtures: results[0].filterFixtures,
        results,
      }),
  );
} finally {
  const browserCloseStarted = performance.now();
  await browser.close();
  console.log(
    "CP_FRT_BROWSER_PHASE_TIMING " +
      JSON.stringify({
        browserLaunchMs,
        browserCloseMs: performance.now() - browserCloseStarted,
        scenarios: phaseTimings,
      }),
  );
}
