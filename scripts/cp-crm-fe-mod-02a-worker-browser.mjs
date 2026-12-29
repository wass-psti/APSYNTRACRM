import assert from "node:assert/strict";
import { chromium } from "playwright";
import {
  fixture,
  workspaceId,
  userId,
  boardId,
  id,
} from "./fixtures/cp-ms-crm-03-fixture.mjs";

const origin = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(
  [
    "http://127.0.0.1:8791",
    "https://apsyntracrm.watchdog-521.workers.dev",
  ].includes(origin),
);
const base = origin + "/APSYNTRACRM/",
  fixtureUrl = base + "__cp_crm_fe_mod_02a.html";
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; style-src-attr \'none\'; img-src \'self\' data:; font-src \'self\'; connect-src \'self\'"><link rel="stylesheet" href="' +
  base +
  'frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="shell"><main class="main aps-board-shell"><div class="main-content"></div></main></div></div></body></html>';
const detail = fixture();
detail.items[0].created_by = id(700);
detail.items[1].created_by = id(701);
detail.members = [{ user_id: id(700), display_name: "Fixture Creator" }];
detail.items.push({
  ...detail.items[2],
  id: id(203),
  title: "SYNTHETIC-ARCHIVE",
  archived_at: "2026-11-26T00:00:00Z",
});
const roles = {
  ADMIN: [
    "view",
    "create",
    "edit",
    "approve",
    "reject",
    "release",
    "comment",
    "attach",
    "admin",
  ],
  REQUESTOR: ["view", "create", "edit", "comment", "attach"],
  APPROVER: ["view", "approve", "reject", "comment", "attach"],
  WAREHOUSE: ["view", "release", "comment", "attach"],
  VIEWER: ["view"],
};
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const results = [];
try {
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [834, 1112],
    [390, 844],
  ]) {
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height },
        colorScheme: theme,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      page.on("response", (res) => {
        if (res.status() >= 400 && res.url().includes("/frontend/"))
          errors.push(res.url() + " " + res.status());
      });
      await page.route(fixtureUrl, (route) =>
        route.fulfill({
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: html,
        }),
      );
      await page.goto(fixtureUrl);
      await page.evaluate(
        async ({ detail, workspaceId, userId, boardId, roles, theme }) => {
          document.documentElement.dataset.theme = theme;
          document.body.dataset.theme = theme;
          document.documentElement.dataset.apsMondayTheme = theme;
          const native =
            await import("./frontend/apps/MaterialSourcing/native-screen.js");
          const { projectMaterialSourcingFeatures } =
            await import("./frontend/apps/MaterialSourcing/feature-capabilities.js");
          const { loadOperationalBoardPricing } =
            await import("./frontend/apps/MaterialSourcing/pricing-projection.js");
          const hostAdapter =
            await import("./frontend/material-sourcing-react-host.js");
          const styles = native.ensureNativeMaterialSourcingStyles(document);
          if (!styles.sheet)
            await new Promise((resolve, reject) => {
              styles.addEventListener("load", resolve, { once: true });
              styles.addEventListener("error", reject, { once: true });
            });
          if (!(await hostAdapter.prepareMaterialRegistryReact()))
            throw Error("React bundle unavailable");
          const slot = document.querySelector(".main-content"),
            now = new Date("2026-11-27T12:00:00Z");
          const calls = [];
          const { reconcileRegistryPresentation } =
            await import("./frontend/navigation/stable-registry-presentation.js");
          let lastStablePresentation = null;
          const auth = {
            isSignedIn: true,
            userId,
            getVerifiedUser: async () => ({ id: userId }),
          };
          const active = detail.items.filter((row) => !row.archived_at);
          const costs = {
            php: "10.00",
            shipPhp: "2.00",
            landed: "12.00",
            totalLanded: "30.00",
            selling: "20.28",
            vatIn: "56.78",
          };
          const api = {
            context: async () => ({
              user_id: userId,
              workspace_id: workspaceId,
              profile: { status: "active" },
            }),
            allowed: async () => true,
            rpc: async (name, args, options) => {
              calls.push(name);
              if (name === "material_request_hub_directory")
                return [
                  {
                    id: detail.items[1].created_by,
                    name: "Fixture Directory Creator",
                    email: "synthetic@example.invalid",
                  },
                ];
              if (name === "mrh_sourcing_board_viewer_batch_read_v1") {
                const ids = [...host().querySelectorAll("[data-ms-auto-commercial]")].map(
                  (button) => button.dataset.id,
                );
                if (
                  args.p_board_id !== boardId ||
                  options?.freshRead !== true ||
                  ids.length < 1 ||
                  ids.length > 200 ||
                  JSON.stringify(args.p_item_ids) !== JSON.stringify(ids)
                )
                  throw Error("Wrong signed commercial batch");
                return {
                  boardId,
                  workspaceId,
                  rows: ids.map((itemId) => ({
                    itemId,
                    allowed: true,
                    cells: {
                      "Buying Price": { value: 123.45, revision: 1 },
                      Currency: { value: "USD", revision: 1 },
                      "Vendor Details": {
                        value: "<synthetic vendor>",
                        revision: 1,
                      },
                    },
                  })),
                };
              }
              if (name === "mrh_pricing_board_projection")
                return {
                  boardId,
                  workspaceId,
                  coverage: {
                    total: active.length,
                    current: active.length,
                    missing: 0,
                    stale: 0,
                    partial: 0,
                    incomplete: 0,
                    unavailable: 0,
                  },
                  totals: {
                    buying: "25.00",
                    shipping: "5.00",
                    landed: "30.00",
                    sellingVatIn: "56.78",
                  },
                  rows: active.map((row) => ({
                    itemId: row.id,
                    state: "current",
                    pricingVersionId: "fixture-version",
                    fxSnapshotId: "fixture-fx",
                    formulaVersion: "mrh-pricing-v1",
                    costs,
                  })),
                  latestFx: null,
                };
              if (name === "mrh_read_forex_board_rates")
                return {
                  boardId: "3419881a-a980-4df4-89de-28a467955148",
                  workspaceId,
                  provider: "CRM FOREX board",
                  usd: {
                    itemId: "72b2262e-15a3-4e40-996a-d3be9fc56c8c",
                    date: "2026-10-19",
                    rate: "64.25000000",
                  },
                  eur: {
                    itemId: "331dd991-2a85-4ad1-a7c9-499cf6b21ebd",
                    date: "2026-11-29",
                    rate: "71.49000000",
                  },
                };
              throw Error(
                "Unexpected RPC " + name + " " + JSON.stringify(args),
              );
            },
          };
          const host = () => slot.querySelector(".ms-native-sourcing");
          const clean = (s) => s.replace(/\s+/g, " ").trim();
          const actions = (element) =>
            [...element.querySelectorAll("[data-action]")].map((e) => [
              e.dataset.action,
              e.dataset.id || "",
              e.dataset.column || "",
              e.dataset.source || "",
            ]);
          function signature(element) {
            return {
              columns: [...element.querySelectorAll('th[scope="col"]')].map(
                (e) => [e.dataset.msCol, clean(e.textContent)],
              ),
              rows: [...element.querySelectorAll("tr[data-ms-item]")].map(
                (r) => [
                  r.dataset.msItem,
                  [...r.cells].map((c) => [
                    c.dataset.msCol,
                    clean(c.textContent),
                    c.dataset.msSort || "",
                    c.title,
                  ]),
                ],
              ),
              metrics: [...element.querySelectorAll(".ms-native-metric")].map(
                (e) => clean(e.textContent),
              ),
              actions: actions(element),
              summary: clean(
                element.querySelector(".mrh-loaded-count").textContent,
              ),
              filters: [
                element.querySelector("#mrh-tracker-search").value,
                element.querySelector("#mrh-tracker-source").value,
                element.querySelector("#mrh-tracker-overdue").checked,
              ],
              fx:
                element.querySelector("[data-ms-fx-summary]")?.textContent ||
                "",
              archive: clean(
                element.querySelector(".ms-native-archived").textContent,
              ),
            };
          }
          function render(
            role,
            boardView,
            boardEdit,
            filters = {},
            react = true,
            rows = detail,
          ) {
            const features = projectMaterialSourcingFeatures({
              role,
              capabilities: roles[role],
              boardView,
              boardEdit,
            });
            const opts = {
              workspaceId,
              automatic: true,
              ordinaryOnly: !boardView,
              featureCapabilities: features,
            };
            hostAdapter.disposeMaterialRegistryReact();
            let model;
            const markup = native.renderNativeMaterialSourcing(
              rows,
              filters,
              now,
              {
                ...opts,
                onRegistryModel: (value) => {
                  model = value;
                },
              },
            );
            slot.innerHTML = markup;
            const element = host(),
              expected = signature(element);
            const props = {
              container: element,
              model,
              filters,
              auth,
              api,
              userId,
              workspaceId,
            };
            if (react && !hostAdapter.mountMaterialRegistryReact(props))
              throw Error("Registry mount failed");
            if (react)
              lastStablePresentation = {
                element,
                model,
                filters,
                auth,
                api,
                userId,
                workspaceId,
                props,
                markup,
                rows,
                opts,
              };
            return {
              expected,
              actual: signature(element),
              root: element.hasAttribute("data-ms-react-root"),
              overflow: Math.max(
                0,
                document.documentElement.scrollWidth - innerWidth,
              ),
            };
          }
          function stableRefreshCheck() {
            const current = lastStablePresentation;
            if (!current || !current.element.hasAttribute("data-ms-react-root"))
              throw Error("No mounted Material Sourcing React presentation");
            const element = current.element,
              table = element.querySelector("[data-ms-react-table]");
            if (!table) throw Error("Material Sourcing React table is missing");
            table.dispatchEvent(
              new CustomEvent("ms-registry-sort", {
                detail: { key: "created" },
                cancelable: true,
              }),
            );
            const firstRow = element.querySelector("tr[data-ms-item]"),
              rowId = firstRow?.dataset.msItem;
            const search = element.querySelector("#mrh-tracker-search");
            if (!table || !firstRow || !rowId || !search)
              throw Error("Material Sourcing stable refresh controls missing");
            const horizontal = [...element.querySelectorAll("*")].find(
              (node) =>
                node.scrollWidth > node.clientWidth + 2 &&
                /auto|scroll/.test(getComputedStyle(node).overflowX),
            );
            const details = element.querySelector("details");
            if (details) details.open = true;
            search.value = "UNSAVED-MS-SEARCH";
            search.focus();
            if (horizontal)
              horizontal.scrollLeft = Math.min(
                100,
                horizontal.scrollWidth - horizontal.clientWidth,
              );
            const horizontalBefore = horizontal?.scrollLeft ?? 0;
            const maxScroll = Math.max(
              0,
              document.documentElement.scrollHeight - innerHeight,
            );
            window.scrollTo(0, Math.min(120, maxScroll));
            const scrollBefore = window.scrollY,
              rowTopBefore = firstRow.getBoundingClientRect().top;
            for (let cycle = 0; cycle < 20; cycle++) {
              if (!hostAdapter.mountMaterialRegistryReact(current.props))
                throw Error(
                  "Material Sourcing unchanged update failed at cycle " + cycle,
                );
              if (
                host() !== element ||
                element.querySelector("[data-ms-react-table]") !== table ||
                element.querySelector("tr[data-ms-item]") !== firstRow
              )
                throw Error(
                  "Material Sourcing remounted during unchanged cycle " + cycle,
                );
            }
            const changedRows = {
              ...current.rows,
              items: current.rows.items.map((item) =>
                item.id === rowId
                  ? { ...item, title: "SYNTHETIC-UPDATED-MATERIAL" }
                  : item,
              ),
            };
            let changedModel = null;
            const changedMarkup = native.renderNativeMaterialSourcing(
              changedRows,
              current.filters,
              now,
              {
                ...current.opts,
                onRegistryModel: (value) => {
                  changedModel = value;
                },
              },
            );
            if (
              !changedModel ||
              !reconcileRegistryPresentation(
                slot,
                changedMarkup,
                current.markup,
              )
            )
              throw Error("Material Sourcing native reconciliation failed");
            if (
              !hostAdapter.mountMaterialRegistryReact({
                ...current.props,
                model: changedModel,
              })
            )
              throw Error("Material Sourcing changed-data update failed");
            const updatedRow = element.querySelector(
              'tr[data-ms-item="' + rowId + '"]',
            );
            const state = {
              cycles: 20,
              remounts: 0,
              tableSame:
                element.querySelector("[data-ms-react-table]") === table,
              sortPreserved:
                table.querySelector('th[data-ms-col="created"]')?.getAttribute("aria-sort") === "ascending",
              rowSame: updatedRow === firstRow,
              changedData:
                updatedRow
                  ?.querySelector(".mrh-part-link")
                  ?.textContent.includes("SYNTHETIC-UPDATED-MATERIAL") === true,
              searchSame:
                element.querySelector("#mrh-tracker-search") === search,
              searchValue: search.value,
              focusPreserved: document.activeElement === search,
              detailsOpen: details ? details.open : null,
              horizontalBefore,
              horizontalAfter: horizontal?.scrollLeft ?? 0,
              scrollBefore,
              scrollAfter: window.scrollY,
              rowTopBefore,
              rowTopAfter: updatedRow?.getBoundingClientRect().top,
            };
            if (
              !state.tableSame ||
              !state.sortPreserved ||
              !state.rowSame ||
              !state.changedData ||
              !state.searchSame ||
              state.searchValue !== "UNSAVED-MS-SEARCH" ||
              !state.focusPreserved ||
              state.horizontalBefore !== state.horizontalAfter ||
              state.scrollBefore !== state.scrollAfter ||
              Math.abs(state.rowTopBefore - state.rowTopAfter) > 1 ||
              (details && !state.detailsOpen)
            )
              throw Error(
                "Material Sourcing state preservation failed: " +
                  JSON.stringify(state),
              );
            return state;
          }
          async function hydrate() {
            const element = host(),
              scope = {
                api,
                auth,
                workspaceId,
                boardId,
                isCurrent: () => element.isConnected,
              };
            calls.length = 0;
            await Promise.all([
              loadOperationalBoardPricing(element, scope),
              native.loadOperationalCommercial(element, scope),
            ]);
            return {
              signature: signature(element),
              calls: [...calls].sort(),
              buying: element.querySelector(
                '[data-ms-financial-value="buying"]',
              )?.textContent,
              creator: element.querySelector("[data-ms-requestor-id]")
                ?.textContent,
              commercialBuying: [...element.querySelectorAll('[data-ms-commercial="buyingPrice"]')].map(
                (cell) => cell.textContent,
              ),
            };
          }
          slot.addEventListener("click", (event) => {
            const button = event.target.closest(
              '[data-action="mrh-native-sort"]',
            );
            if (button) native.sortNativeMaterials(button);
          });
          function sortCheck() {
            const element = host(),
              rows = [...element.querySelectorAll("tr[data-ms-item]")];
            const values = new Map(
              rows.map((row) => [
                row.dataset.msItem,
                [...row.querySelectorAll("[data-ms-controller-text]")].map(
                  (e) => e.textContent,
                ),
              ]),
            );
            const count = calls.length,
              button = element.querySelector('[data-column="name"]');
            button.click();
            const ascending = [
              ...element.querySelectorAll("tr[data-ms-item]"),
            ].map((r) => r.querySelector(".mrh-part-link").textContent);
            button.click();
            const descending = [
              ...element.querySelectorAll("tr[data-ms-item]"),
            ].map((r) => r.querySelector(".mrh-part-link").textContent);
            const after = [...element.querySelectorAll("tr[data-ms-item]")];
            return {
              ascending,
              descending,
              sameRows: after.every((row) => rows.includes(row)),
              valuesPreserved: after.every(
                (row) =>
                  JSON.stringify(values.get(row.dataset.msItem)) ===
                  JSON.stringify(
                    [...row.querySelectorAll("[data-ms-controller-text]")].map(
                      (e) => e.textContent,
                    ),
                  ),
              ),
              extraCalls: calls.length - count,
              aria: button.closest("th").getAttribute("aria-sort"),
            };
          }
          function dispose() {
            const element = host();
            hostAdapter.disposeMaterialRegistryReact();
            return (
              !element.hasAttribute("data-ms-react-root") &&
              !element.querySelector("[data-ms-react-table]")
            );
          }
          function benchmark() {
            const samples = { native: [], react: [] };
            for (let i = 0; i < 7; i++)
              for (const mode of i % 2 ? [true, false] : [false, true]) {
                hostAdapter.disposeMaterialRegistryReact();
                slot.replaceChildren();
                const start = performance.now();
                render("ADMIN", true, true, {}, mode);
                const elapsed = performance.now() - start;
                if (i > 0) samples[mode ? "react" : "native"].push(elapsed);
              }
            const median = (values) => {
              const a = [...values].sort((x, y) => x - y);
              return (a[2] + a[3]) / 2;
            };
            return {
              nativeMs: median(samples.native),
              reactMs: median(samples.react),
              samples,
            };
          }
          window.registryFixture = {
            render,
            hydrate,
            sortCheck,
            dispose,
            benchmark,
            stableRefreshCheck,
          };
        },
        { detail, workspaceId, userId, boardId, roles, theme },
      );
      for (const boardView of [false, true]) {
        const result = await page.evaluate(
          (boardView) =>
            window.registryFixture.render(
              boardView ? "ADMIN" : "REQUESTOR",
              boardView,
              boardView,
            ),
          boardView,
        );
        assert.equal(result.root, true);
        assert.deepEqual(
          result.actual,
          result.expected,
          "Native/React registry presentation parity",
        );
        assert.ok(
          result.overflow <= 1,
          "Document overflow: " + result.overflow,
        );
        assert.equal(result.actual.columns.length, boardView ? 25 : 9);
        const sorted = await page.evaluate(() =>
          window.registryFixture.sortCheck(),
        );
        assert.deepEqual(sorted.ascending, [
          "SYNTHETIC-A",
          "SYNTHETIC-B",
          "SYNTHETIC-C",
        ]);
        assert.deepEqual(sorted.descending, [
          "SYNTHETIC-C",
          "SYNTHETIC-B",
          "SYNTHETIC-A",
        ]);
        assert.ok(
          sorted.sameRows &&
            sorted.valuesPreserved &&
            sorted.extraCalls === 0 &&
            sorted.aria === "descending",
        );
        if (
          width === 1440 &&
          height === 900 &&
          theme === "light" &&
          boardView
        ) {
          await page.evaluate(() =>
            window.registryFixture.render("ADMIN", true, true, {}, false),
          );
          const legacy = await page.evaluate(() =>
            window.registryFixture.hydrate(),
          );
          await page.evaluate(() =>
            window.registryFixture.render("ADMIN", true, true),
          );
          const react = await page.evaluate(() =>
            window.registryFixture.hydrate(),
          );
          assert.deepEqual(react, legacy);
          assert.equal(react.buying, "₱25.00");
          assert.equal(react.creator, "Fixture Directory Creator");
          assert.deepEqual(react.calls, [
            "material_request_hub_directory",
            "mrh_pricing_board_projection",
            "mrh_read_forex_board_rates",
            "mrh_sourcing_board_viewer_batch_read_v1",
          ]);
          assert.ok(react.commercialBuying.length > 0);
          assert.ok(react.commercialBuying.every((value) => value === "123.45"));
          const after = await page.evaluate(() =>
            window.registryFixture.sortCheck(),
          );
          assert.ok(
            after.sameRows && after.valuesPreserved && after.extraCalls === 0,
          );
          for (const role of Object.keys(roles))
            for (const [view, edit] of [
              [false, false],
              [true, false],
              [true, true],
            ]) {
              const parity = await page.evaluate(
                ({ role, view, edit }) =>
                  window.registryFixture.render(role, view, edit),
                { role, view, edit },
              );
              assert.deepEqual(
                parity.actual,
                parity.expected,
                role + " " + view + " " + edit,
              );
            }
          for (const filters of [
            { source: "Local" },
            { source: "Import" },
            { source: "Unknown" },
            { search: "Synthetic Brand" },
            { overdue: true },
            { search: "no-match" },
          ]) {
            const parity = await page.evaluate(
              (filters) =>
                window.registryFixture.render("ADMIN", true, true, filters),
              filters,
            );
            assert.deepEqual(parity.actual, parity.expected);
          }
          const perf = await page.evaluate(() =>
            window.registryFixture.benchmark(),
          );
          console.log("CP_CRM_FE_MOD_02A_PERFORMANCE", JSON.stringify(perf));
          assert.ok(
            perf.reactMs - perf.nativeMs <= 50,
            "Small fixture rendering regression exceeds 50 ms",
          );
        }
        if (theme === "light" && boardView) {
          const stable = await page.evaluate(() =>
            window.registryFixture.stableRefreshCheck(),
          );
          assert.equal(stable.cycles, 20);
          assert.equal(stable.remounts, 0);
        }
        assert.equal(
          await page.evaluate(() => window.registryFixture.dispose()),
          true,
        );
        results.push({
          width,
          height,
          theme,
          mode: boardView ? "operational" : "ordinary",
        });
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  }
  assert.equal(results.length, 16);
  console.log(
    "CP_CRM_FE_MOD_02A_WORKER_BROWSER_PASS",
    JSON.stringify({
      presentations: results.length,
      roleBoardFixtures: 15,
      filterFixtures: 6,
      results,
    }),
  );
} finally {
  await browser.close();
}
