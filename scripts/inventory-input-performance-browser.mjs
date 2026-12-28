/** Actual native CRM Inventory host, synthetic signed-contract transport only.
 * No production reads, writes, or credentials. Optional exact baseline bundle. */
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { resolve } from "node:path";

const origin = "https://inv-fixture.test";
const candidate =
  process.env.INVENTORY_PERF_GENERATED ||
  ".cloudflare-build/APSYNTRACRM/frontend/inventory-generated";
const baseline = process.env.INVENTORY_PERF_BASELINE || "";
const reps = Number(process.env.INVENTORY_PERF_REPS || 1);
const count = Number(process.env.INVENTORY_PERF_ROWS || 200);
const layouts = [
  { width: 1440, host: 1068, theme: "light", compact: false },
  { width: 1440, host: 1068, theme: "dark", compact: false },
  { width: 390, host: 366, theme: "light", compact: true },
  { width: 820, host: 513, theme: "dark", compact: true },
  ...(process.env.INVENTORY_QUIET_REFRESH==="1"
    ? [{ width: 390, host: 366, theme: "dark", compact: true }]
    : []),
];
const launch = {
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ["--no-sandbox"],
};
const percentile = (values, p) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
const resultRows = (page, compact) =>
  compact
    ? page
        .locator("[data-mobile-stock]:visible p:first-child")
        .allTextContents()
    : page
        .locator(
          ".inventory-table-layout tbody tr:visible td:first-child p:last-child",
        )
        .allTextContents();
async function measure(layout, legacy) {
  const { width, host, theme, compact } = layout;
  const browser = await chromium.launch(launch),
    page = await browser.newPage({
      viewport: { width, height: 900 },
      acceptDownloads: true,
    });
  const errors = [],
    unexpected = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  try {
    await page.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== origin || route.request().method() !== "GET") {
        unexpected.push([u.pathname, route.request().method()]);
        return route.abort();
      }
      const p = u.pathname;
      if (p === "/")
        return route.fulfill({
          contentType: "text/html",
          body:
            '<html data-aps-monday-theme="' +
            theme +
            '"><meta name="viewport" content="width=device-width, initial-scale=1"><main id="host" style="width:' +
            host +
            'px"></main></html>',
        });
      if (!p.startsWith("/frontend/") || p.includes("..")) return route.abort();
      const dir = legacy ? baseline : candidate;
      const path = p.startsWith("/frontend/inventory-generated/")
        ? resolve(dir, p.split("/").at(-1))
        : resolve("." + p);
      const bytes = await readFile(path).catch(() => null);
      return bytes
        ? route.fulfill({
            contentType: p.endsWith(".css") ? "text/css" : "text/javascript",
            body: bytes,
          })
        : route.fulfill({ status: 404 });
    });
    await page.goto(origin + "/#/inventory/items");
    await page.evaluate(async (count) => {
      const { syncInventory } = await import("/frontend/inventory-host.js");
      const { WORK_MANAGEMENT_WORKSPACE_ID: workspaceId } =
        await import("/frontend/workspace-identity.js");
      const id = (i) =>
          "a0000000-0000-4000-8000-" + String(i).padStart(12, "0"),
        userId = id(90000);
      const items = Array.from({ length: count }, (_, i) => ({
        id: id(i + 100),
        workspace_id: workspaceId,
        company_code: i % 2 ? "PSTI" : "WASS",
        sku: "ITEM-" + i,
        name: i === 177 ? "Zephyr rotor" : "Bearing assembly " + i,
        category_id: id(11),
        unit_id: id(12),
        default_location_id: id(i % 2 ? 15 : 14),
        minimum_quantity: "1.000",
        identifiers: [{ kind: "barcode", value: "SCAN-" + i }],
        version: 1,
        archived_at: null,
        active: true,
      }));
      const ref = (i, name, extra = {}) => ({
        id: id(i),
        workspace_id: workspaceId,
        name,
        version: 1,
        ...extra,
      });
      const calls = (window.calls = []);
      window.stockCalls=[];
      window.stockDelta=null;
      window.allowRefresh=true;
      window.refreshQuiet=(canApply=true)=>syncInventory.refreshQuiet({userId,workspaceId,canApply:()=>canApply&&window.allowRefresh});
      window.wrongScope=()=>syncInventory.refreshQuiet({userId:id(12345),workspaceId,canApply:()=>true});
      window.fixtureOk = await syncInventory({
        container: document.querySelector("#host"),
        auth: { isSignedIn: true, userId },
        userId,
        workspaceId,
        api: {
          async rpc(name, a) {
            calls.push(name);
            const contract = name.replaceAll("_", "-"),
              signed = { contract, workspaceId, actorId: userId };
            const scoped = items.filter(
              (i) => !a.p_company_code || i.company_code === a.p_company_code,
            );
            if (name === "inventory_snapshot_v1") {
              const after = scoped.filter(
                  (i) => !a.p_after_id || i.id > a.p_after_id,
                ),
                batch = after.slice(0, 50);
              return {
                ...signed,
                companies: [
                  { id: id(1), code: "WASS", name: "WASS" },
                  { id: id(2), code: "PSTI", name: "PSTI" },
                ],
                categories: [
                  ref(13, "Mechanical"),
                  ref(11, "Parts", { parent_id: id(13) }),
                ],
                units: [ref(12, "Each")],
                locations: [
                  ref(14, "WASS Warehouse", { company_code: "WASS" }),
                  ref(15, "PSTI Warehouse", { company_code: "PSTI" }),
                ],
                suppliers: [],
                items: batch,
                activeItemCount: scoped.length,
                nextCursor: after.length > 50 ? batch.at(-1).id : null,
                transactionMetricsAvailable: false,
              };
            }
            if (name === "inventory_metrics_v1")
              return {
                ...signed,
                companyCode: a.p_company_code,
                summary: {
                  activeItems: scoped.length,
                  inStock: scoped.length,
                  outOfStock: 0,
                  lowStock: 0,
                  reservedItems: 0,
                },
                openTransfers: 0,
                openRequisitions: 0,
                recent: [],
              };
            if (name === "inventory_stock_overview_v1") {
              window.stockCalls.push([...a.p_item_ids]);
              if(window.stockHold)await new Promise(resolve=>window.releaseStock=resolve);
              if(window.stockFailure)throw Object.assign(Error("Simulated signed stock read failure"),window.stockFailure);
              const delta=window.stockDelta;
              return {
                ...signed,
                companyCode: a.p_company_code,
                records: scoped
                  .filter((i) => a.p_item_ids.includes(i.id))
                  .map((i) => ({
                    item_id: i.id,
                    company_code: i.company_code,
                    on_hand: delta===i.id?"6.125":"5.000",
                    available: delta===i.id?"6.125":"5.000",
                    reserved: "0.000",
                    inbound_in_transit: "0.000",
                    outbound_in_transit: "0.000",
                  })),
              };
            }
            throw Error("Unexpected RPC " + name);
          },
        },
      });
    }, count);
    assert.equal(await page.evaluate(() => window.fixtureOk), true);
    const search = page.getByRole("textbox", { name: "Search loaded items" });
    await search.waitFor();
    for (let loaded = 100; loaded <= count; loaded += 50) {
      await page.getByRole("button", { name: "Load more" }).click();
      await page
        .getByText(
          new RegExp("matching loaded records · " + loaded + " loaded"),
        )
        .waitFor();
    }
    await search.fill("zephyr");
    await page
      .getByText("Zephyr rotor", { exact: true })
      .filter({ visible: true })
      .waitFor();
    await search.fill("");
    await page
      .getByText(new RegExp("^" + count + " matching loaded records"))
      .waitFor();
    // Wait for the stock projection of the last loaded page; do not count
    // preexisting page-load RPCs as search-triggered requests.
    await page
      .getByText(/5\.000 on hand/)
      .filter({ visible: true })
      .first()
      .waitFor();
    await page.waitForTimeout(80);
    assert.equal(
      (await resultRows(page, compact)).length,
      legacy ? count : Math.min(50, count),
    );
    if (!legacy) {
      assert.equal(
        await page
          .locator(
            compact ? ".inventory-table-layout" : ".inventory-mobile-layout",
          )
          .count(),
        0,
      );
    }
    await search.focus();
    await search.evaluate((el) => {
      window.measure = [];
      el.addEventListener("keydown", (e) => {
        if (!e.isTrusted) return;
        const t = performance.now();
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            window.measure.push(performance.now() - t),
          ),
        );
      });
    });
    const before = await page.evaluate(() => window.calls.length);
    for (let i = 0; i < 48; i++) {
      const key = i % 2 === 0 ? "z" : "Backspace";
      await page.keyboard.press(key);
      await page.waitForFunction((n) => window.measure.length === n, i + 1);
      assert.equal(await search.inputValue(), key === "z" ? "z" : "");
      await page
        .getByText(
          new RegExp(
            "^" + (key === "z" ? 1 : count) + " matching loaded records",
          ),
        )
        .waitFor();
      assert.equal(
        (await resultRows(page, compact)).length,
        key === "z" ? 1 : legacy ? count : Math.min(50, count),
      );
    }
    const samples = await page.evaluate(() => window.measure);
    const filterResults = [];
    for (const [query, expected] of [
      ["ITEM-199", 1],
      ["bearing assembly", count - 1],
      ["PSTI", count / 2],
      ["mechanical", count],
      ["SCAN-177", 1],
      ["  ZEPHYR  ", 1],
      ["unavailable string", 0],
      ["", count],
    ]) {
      await search.fill(query);
      await page
        .getByText(new RegExp("^" + expected + " matching loaded records"))
        .waitFor();
      const rows = await resultRows(page, compact);
      if (!legacy && expected > 50) {
        const nav = page.getByRole("navigation", {
          name: "Loaded inventory result pages",
        });
        const next = nav.getByRole("button", { name: "Next" });
        while (await next.isEnabled()) {
          await next.click();
          rows.push(...(await resultRows(page, compact)));
        }
      }
      assert.equal(rows.length, expected);
      filterResults.push({ query, rows });
    }
    async function csv(query, expected) {
      await search.fill(query);
      await page
        .getByText(new RegExp("^" + expected + " matching loaded records"))
        .waitFor();
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export loaded CSV" }).click();
      const download = await downloadPromise,
        bytes = await readFile(await download.path());
      assert.equal(
        bytes.toString("utf8").split(/\r?\n/).filter(Boolean).length,
        expected + 1,
      );
      return createHash("sha256").update(bytes).digest("hex");
    }
    const fullCsv = await csv("", count),
      narrowCsv = await csv("zephyr", 1);
    // Query and company scope survive host/container resizing; only visible
    // layout changes. Verify both directions at constant desktop viewport.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page
      .locator("#host")
      .evaluate((node) => (node.style.width = "600px"));
    await page.locator("[data-mobile-stock]:visible").first().waitFor();
    assert.equal(await search.inputValue(), "zephyr");
    assert.equal((await resultRows(page, true)).length, 1);
    if (!legacy)
      assert.equal(await page.locator(".inventory-table-layout").count(), 0);
    await page
      .locator("#host")
      .evaluate((node) => (node.style.width = "1068px"));
    await page
      .locator(".inventory-table-layout tbody tr:visible")
      .first()
      .waitFor();
    assert.equal(await search.inputValue(), "zephyr");
    assert.equal((await resultRows(page, false)).length, 1);
    if (!legacy)
      assert.equal(await page.locator(".inventory-mobile-layout").count(), 0);
    const after = await page.evaluate(() => window.calls.length);
    assert.equal(
      after,
      before,
      "Typing, filtering, resizing and export must not issue RPCs",
    );
    if(!legacy && process.env.INVENTORY_QUIET_REFRESH==="1"){
      await page.setViewportSize({width,height:900});
      await page.locator("#host").evaluate((node,host)=>node.style.width=host+"px",host);
      await page.locator(compact?".inventory-mobile-layout":".inventory-table-layout").waitFor();
      await search.fill("bearing assembly");
      const nav=page.getByRole("navigation",{name:"Loaded inventory result pages"});
      await nav.getByRole("button",{name:"Next"}).click();
      await page.getByText(/Page 2 of/).waitFor();
      const expected=await resultRows(page, compact);
      await page.evaluate(()=>{
        const shadow=document.querySelector("#host").shadowRoot;
        shadow.activeElement?.blur();
        const table=shadow.querySelector(".inventory-table-layout,.inventory-mobile-layout");
        table.scrollLeft=25;
        window.listNode=table;
        window.firstRow=table.querySelector("tbody tr,article");
        window.startScroll=table.scrollLeft;
        window.stockCalls.length=0;window.calls.length=0;
        window.domMutations=0;
        window.observer=new MutationObserver(records=>window.domMutations+=records.length);
        window.observer.observe(table,{subtree:true,childList:true,characterData:true,attributes:true});
      });
      await page.waitForTimeout(100);
      const unchanged=await page.evaluate(async()=>{
        for(let i=0;i<20;i++)if(await window.refreshQuiet())throw Error("Unchanged refresh applied");
        await new Promise(requestAnimationFrame);
        return {calls:window.calls,stock:window.stockCalls,mutations:window.domMutations,focus:document.querySelector("#host").shadowRoot.activeElement?.tagName,visibility:document.visibilityState,online:navigator.onLine};
      });
      assert.deepEqual(unchanged.calls,Array(20).fill("inventory_stock_overview_v1"),JSON.stringify({calls:unchanged.calls.length,stock:unchanged.stock.length,focus:unchanged.focus}));
      assert.equal(unchanged.stock.every(ids=>ids.length===50&&JSON.stringify(ids)===JSON.stringify(unchanged.stock[0])),true);
      assert.equal(unchanged.mutations,0);
      await search.focus();
      assert.equal(await page.evaluate(()=>window.refreshQuiet()),false);
      assert.equal(await page.evaluate(()=>window.calls.length),20);
      await page.evaluate(()=>{
        document.querySelector("#host").shadowRoot.activeElement?.blur();
        window.stockDelta=window.stockCalls[0][0];
      });
      assert.equal(await page.evaluate(()=>window.refreshQuiet(false)),false);
      assert.equal(await page.evaluate(()=>window.calls.length),20);
      assert.equal(await page.evaluate(()=>window.refreshQuiet()),true);
      await page.getByText(/6\.125 on hand/).filter({visible:true}).waitFor();
      assert.equal(await page.evaluate(()=>window.calls.length),21);
      assert.deepEqual(await resultRows(page,compact),expected);
      assert.equal(await search.inputValue(),"bearing assembly");
      assert.equal(await page.evaluate(()=>{
        const table=document.querySelector("#host").shadowRoot.querySelector(".inventory-table-layout,.inventory-mobile-layout");
        window.observer.disconnect();
        return table===window.listNode&&table.querySelector("tbody tr,article")===window.firstRow&&table.scrollLeft===window.startScroll;
      }),true);
      assert.equal(await page.evaluate(()=>window.wrongScope()),false);
      // Revocation or route change while the signed response is pending must
      // discard it, while an eligible transient error must reach shared backoff.
      await page.evaluate(()=>{window.stockHold=true;window.stockDelta=null;window.pendingStock=window.refreshQuiet();});
      await page.waitForFunction(()=>typeof window.releaseStock==="function");
      await page.evaluate(()=>{window.allowRefresh=false;window.releaseStock();window.stockHold=false;});
      assert.equal(await page.evaluate(()=>window.pendingStock),false);
      await page.getByText(/6\.125 on hand/).filter({visible:true}).waitFor();
      await page.evaluate(()=>{window.allowRefresh=true;window.stockFailure={status:503};});
      assert.equal(await page.evaluate(async()=>{try{await window.refreshQuiet();return false;}catch(e){return e.status===503;}}),true);
      await page.getByText(/6\.125 on hand/).filter({visible:true}).waitFor();
      await page.getByRole("button",{name:"New item",exact:true}).click();
      assert.equal(await page.evaluate(()=>window.refreshQuiet()),false);
      await page.waitForFunction(()=>!!document.querySelector("#host").shadowRoot.querySelector("dialog[open]"));
      await page.keyboard.press("Escape");
      await page.waitForFunction(()=>!document.querySelector("#host").shadowRoot.querySelector("dialog[open]"));
      await page.evaluate(()=>document.querySelector("#host").shadowRoot.activeElement?.blur());
      await page.evaluate(()=>{window.stockFailure={status:403,code:"42501"};});
      assert.equal(await page.evaluate(()=>window.refreshQuiet()),false);
      await page.getByText("Your current CRM session or workspace is unavailable. Reopen Inventory.").waitFor();
      assert.equal(await page.locator(".inventory-table-layout,.inventory-mobile-layout").count(),0);
      console.log("CP_GLOBAL_REFRESH_02F_INVENTORY_PASS",JSON.stringify({layout,width,theme,unchanged:20,changed:1,requests:21,maxIds:50,unchangedMutations:0}));
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    const receipt = {
      width,
      host,
      theme,
      legacy,
      rows: count,
      mounted: legacy ? count : Math.min(50, count),
      keys: samples.length,
      p50: percentile(samples, 0.5),
      p95: percentile(samples, 0.95),
      max: Math.max(...samples),
      restoringP95: percentile(
        samples.filter((_, i) => i % 2 === 1),
        0.95,
      ),
      typingRpcCalls: after - before,
    };
    console.log("INVENTORY_INPUT_PERF", JSON.stringify(receipt));
    if (!legacy) {
      assert.ok(
        receipt.p95 < 100,
        "Inventory p95 must be under 100ms: " + JSON.stringify(receipt),
      );
      assert.ok(
        receipt.restoringP95 < 100,
        "Inventory restoring p95 must be under 100ms: " +
          JSON.stringify(receipt),
      );
    }
    return { receipt, filterResults, fullCsv, narrowCsv };
  } finally {
    await browser.close();
  }
}
const results = [];
for (let round = 0; round < reps; round++)
  for (const layout of layouts) {
    let old, next;
    if (baseline && round % 2 === 0) old = await measure(layout, true);
    next = await measure(layout, false);
    if (baseline && round % 2 === 1) old = await measure(layout, true);
    if (old)
      for (const key of ["filterResults", "fullCsv", "narrowCsv"])
        assert.deepEqual(next[key], old[key], "Baseline parity " + key);
    results.push(next.receipt);
  }
console.log(
  "INVENTORY_INPUT_PERF_PASS",
  JSON.stringify({
    comparison: !!baseline,
    layouts: results.length,
    maxP95: Math.max(...results.map((x) => x.p95)),
  }),
);
