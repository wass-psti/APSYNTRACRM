/** Browser acceptance for the team stylesheet with synthetic board records. */
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { renderTeamBoardHeader } from "../frontend/board/presentation/team-board-header.js";
import {teamBoardNewItemControl,teamBoardToolbarLabel,teamBoardRowDetailIcon} from "../frontend/board/presentation/team-board-controls.js";
import { renderTeamBoardStatus } from "../frontend/board/presentation/team-board-colors.js";
import { boardTable } from "../frontend/board/presentation/presentation.js";
const base = "http://localhost/APSYNTRACRM/";
const columns = [["record", "Item"], ["status", "Status"], ["owner", "Owner"],
 ["due", "Date"], ...Array.from({ length: 6 }, (_, index) => ["col:" + index, "Column " + (index + 1)])
].map(([key, title]) => ({ key, title }));
const statusConfig={labels:[
 {id:"done",name:"Done",color:"#00c875"},
 {id:"blocked",name:"Stuck",color:"#e2445c"},
 {id:"in_progress",name:"Working on it",color:"#fdab3d"}]};
const recordId = "00000000-0000-4000-8000-000000000001";
function contents(teamDesign, isNative = false) {
  const table = boardTable({
    columns, rows: [{
      itemId: recordId,
      cells: {
        record: '<button class="board-item-open" type="button" data-action="board-item-detail" data-id="' + recordId + '" aria-label="Open Test request details">' + (teamDesign ? teamBoardRowDetailIcon() : '▥') + '</button> <span>Test request</span>',
        status: teamDesign?renderTeamBoardStatus('done',statusConfig):'<span class="status">Planned</span>',
        owner: 'Fixture owner',
        due: 'Dec 17',
      }
    }, ...["blocked","in_progress",null].map((value,index)=>({
      itemId:recordId.slice(0,-1)+(index+2),cells:{record:"Fixture item "+(index+2),
      status:teamDesign?renderTeamBoardStatus(value,statusConfig):"<span>Planned</span>"}
    }))],
    groupAccent:"#5b7cfa",
    groupId: "sample-group", virtualize: false, teamDesign,
    selection: { enabled: true, selected: new Set() },
    addColumn: true,
    footer: '<form class="board-inline-add-form"><label><span class="sr-only">New item</span><input placeholder="Add an item"></label><button type="button" class="secondary">Add</button></form>'
  });
  return '<div id="app"><main class="main aps-board-shell mb-board-live' +
    (teamDesign ? ' aps-board-reference-design' : '') + (isNative ? ' aps-fund-tracker-shell' : '') +
    '"><div class="main-content"><div class="page-head"><div><span class="label-top">Workspace / Fixture / Board</span>' +
    (teamDesign ? renderTeamBoardHeader({ name:"Sample Test Board", description:"Fixture description" }) :
      '<h1>Sample Test Board</h1><p>Fixture description</p>') + '</div><div class="head-actions"><button type="button" class="secondary">Invite</button></div></div>' +
    '<div class="tabs board-draggable-tabs"><a href="#items" class="tab active">Items</a><a href="#activity" class="tab">Activity</a></div>' +
    '<div data-board-live-content><div class="toolbar board-customize-toolbar">' + (teamDesign ? teamBoardNewItemControl() : '<button class="primary" data-action="new-item">New item</button>') + '<div class="search-wrap board-toolbar-search"><input class="search-input" aria-label="Search board items" placeholder="Search"></div><details class="board-tool-menu"><summary>' + (teamDesign ? teamBoardToolbarLabel("filter") : "Filter") + '</summary><div class="board-tool-menu-panel"><label for="status">Status</label><select id="status"><option>All statuses</option></select></div></details></div>' +
    '<div class="group-heading" data-group-id="sample-group"><button type="button" class="board-group-toggle" aria-label="Collapse sample group">⌄</button><h3>In progress</h3><small>4 items</small></div>' +
    table + '</div></div></main></div>';
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
try {
  for (const width of [1440, 949, 390, 320]) for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    let loadCss = 0;
    await page.route("**/*", async (route) => {
      const url = route.request().url();
      if (!url.startsWith(base)) return route.abort();
      if (url === base) return route.fulfill({
        headers: { "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'none'" },
        contentType: "text/html",
        body: '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="frontend/apsyntra-styles.bundle.css"><body></body>',
      });
      const pathname = new URL(url).pathname.slice("/APSYNTRACRM/".length);
      if (!["frontend/apsyntra-styles.bundle.css", "frontend/board/presentation/team-board-theme.js", "frontend/board/presentation/monday-board.css"].includes(pathname)) return route.fulfill({ status: 404 });
      if (pathname.endsWith("/monday-board.css")) loadCss++;
      await route.fulfill({ body: await readFile(pathname), contentType: pathname.endsWith(".css") ? "text/css" : "text/javascript" });
    });
    await page.goto(base);
    const mount = async (teamDesign, isNative = false) => {
      await page.evaluate(async ({ markup, theme, teamDesign }) => {
        document.documentElement.setAttribute("data-aps-monday-theme", theme);
        document.body.innerHTML = markup;
        const { syncTeamBoardTheme } = await import("./frontend/board/presentation/team-board-theme.js");
        syncTeamBoardTheme(teamDesign);
        syncTeamBoardTheme(teamDesign);
      }, { markup: contents(teamDesign, isNative), theme, teamDesign });
      if (teamDesign) await page.waitForFunction(() => document.querySelector("link[data-aps-board-team-theme]")?.sheet);
    };
    const metrics = () => page.evaluate(() => {
      const viewport = document.documentElement.clientWidth;
      const table = document.querySelector(".board-group-scroll");
      const panel = document.querySelector(".board-group-panel");
      const shell = document.querySelector(".aps-board-shell");
      const heading = document.querySelector(".page-head");
      const row = table.querySelector("tbody tr");
      return { viewport, bodyWidth: document.documentElement.scrollWidth,
        client: table.clientWidth, scroll: table.scrollWidth,
        overflow: getComputedStyle(table).overflowX,
        flat: getComputedStyle(heading).backgroundImage,
        color: getComputedStyle(shell).getPropertyValue("--mb-canvas").trim(),
        panel: panel.className, rowHeight: row.getBoundingClientRect().height };
    });
    await mount(false);
    const before = await metrics();
    await mount(true);
    const after = await metrics();
    assert.equal(await page.locator("link[data-aps-board-team-theme]").count(), 1);
    assert.equal(loadCss, 1);
    assert.equal(after.color, theme === "dark" ? "#111111" : "#fff");
    assert.match(after.panel, /mb-board-grid/);
    assert.ok(after.scroll > after.client);
    assert.ok(after.bodyWidth <= after.viewport + 1, JSON.stringify(after));
    assert.notEqual(after.overflow, "visible");
    assert.deepEqual(await page.locator(".board-configured-status[data-mb107-paint]").evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundColor)),["rgb(0, 200, 117)","rgb(226, 68, 92)","rgb(253, 171, 61)","rgb(196, 196, 196)"]);
    assert.equal(await page.locator(".mb-board-grid").evaluate(n=>getComputedStyle(n).borderLeftColor),"rgb(91, 124, 250)");
    const caret=page.getByLabel("New board name options");
    await caret.click();
    await page.getByRole("button",{name:"New group of items"}).waitFor({state:"visible"});
    await page.getByRole("button",{name:"Import items"}).waitFor({state:"visible"});
    await caret.click();
    const filter = page.locator(".board-tool-menu summary").filter({hasText:"Filter"});
    await filter.click();
    await page.getByLabel("Status", { exact:true }).waitFor({ state:"visible" });
    await filter.click();
    const title = page.getByRole("button", { name: "Board information: Sample Test Board" });
    await title.focus();
    await page.keyboard.press("Enter");
    const info = page.getByRole("dialog", { name:"Sample Test Board" });
    await info.waitFor({ state:"visible" });
    const box = await info.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1);
    await page.keyboard.press("Escape");
    await info.waitFor({ state:"hidden" });
    const open = page.getByRole("button", { name: "Open Test request details" });
    await open.focus();
    await page.evaluate(() => {
      window.boardUiEvents = [];
      document.body.addEventListener("click", (event) => {
        const b = event.target.closest("[data-action]");
        if (b) window.boardUiEvents.push([b.dataset.action, b.dataset.id]);
      }, { once: true });
    });
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => window.boardUiEvents), [["board-item-detail", recordId]]);
    if(process.env.BOARD_PARITY_SCREENSHOT_DIR){
      await mkdir(process.env.BOARD_PARITY_SCREENSHOT_DIR,{recursive:true});
      await page.mouse.move(0,0);
      await page.locator("body").click({position:{x:1,y:1}}).catch(()=>{});
      await page.screenshot({path:join(process.env.BOARD_PARITY_SCREENSHOT_DIR,"board-"+width+"-"+theme+".png"),fullPage:true});
    }
    await mount(false, true);
    assert.equal(await page.locator("link[data-aps-board-team-theme]").count(), 0);
    assert.equal((await metrics()).color, "");
    assert.equal(before.viewport, after.viewport);
    console.log("PASS: " + width + " px, " + theme + " theme");
    await page.close();
  }
} finally {
  await browser.close();
}
