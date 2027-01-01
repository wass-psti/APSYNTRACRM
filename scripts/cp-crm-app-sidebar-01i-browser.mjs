/** Read-only browser acceptance of the shipped IntraCom renderer and signed menu projection. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createServer as createViteServer } from "vite";
import { chromium } from "playwright";

const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">
<div id="app"><div class="shell"><aside class="aps-sidebar"><nav aria-label="Primary"></nav></aside>
<main class="main"><div id="intracom-native-host"></div></main></div></div>
<script type="module">
import {startPageMarks} from '/frontend/page-marks.js';
startPageMarks();
import {createIntracomHostSync} from '/frontend/intracom-host.js';
import {INTRACOM_ROUTE,parseIntracomView,intracomHref} from '/frontend/intracom-route.js';
import {sidebarPilotGroups,renderSidebarPilotGroup} from '/frontend/app-sidebar-pilot.js';
import {sidebarIcon} from '/frontend/sidebar-visuals.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '/frontend/workspace-identity.js';
const auth={isSignedIn:true,userId:'00000000-0000-4000-8000-000000000011'};
const canReport=new URLSearchParams(location.search).has('manager');
let kept=location.hash,snapshot=null;
window.fixtureDirectoryReads=0;
let noWrites=0;
const api={async rpc(name,args){
 if(name==='intracom_directory_v1'){
   window.fixtureDirectoryReads++;
   return {contract:'intracom-directory-v1',workspaceId,actor:{id:auth.userId,name:'Synthetic staff',departmentId:'ENG'},
     departments:[{id:'ENG',name:'Engineering',canPost:true}],people:[],officeAvailable:false,canReport};
 }
 if(name==='intracom_list_v1'){
   return {contract:'intracom-list-v1',workspaceId,items:[],nextCursor:null,
      notifications:[],unreadCount:0,totalCount:0,hasMore:false};
 }
 if(name.includes('submit'))noWrites++;
 throw Error('Unexpected test operation: '+name);
}};
window.fixtureWrites=()=>noWrites;
const sync=createIntracomHostSync();
window.addEventListener('hashchange',()=>{
 const view=parseIntracomView(location.hash);
 if(!view)return;
 const accepted=sync.select({view,userId:auth.userId,workspaceId});
 if(accepted===true)kept=location.hash;
 if(accepted===false)history.replaceState(null,'',kept);
});
await sync({container:document.querySelector('#intracom-native-host'),auth,api,userId:auth.userId,workspaceId,
 initialView:parseIntracomView(location.hash),
 onNavigation(next){
  if(next.selected&&parseIntracomView(location.hash)){
    const href=intracomHref(next.selected);
    if(location.hash!==href)history[snapshot?'pushState':'replaceState'](null,'',href);
    kept=href;
  }
  if(JSON.stringify(snapshot)===JSON.stringify(next))return;
  snapshot=next;
  document.querySelector('.aps-sidebar nav').innerHTML=renderSidebarPilotGroup({
   key:'intracom',label:'IntraCom Portal',active:true,escape:String,chevron:sidebarIcon('chevron'),
   parent:'<a class="nav-link" aria-current="page" href="'+INTRACOM_ROUTE+'">IntraCom Portal</a>',
   group:sidebarPilotGroups({intracom:next}).intracom
  });
 }
});
</script>`;
const vite = await createViteServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
const server = createServer((req, res) => {
  if (new URL(req.url, "http://127.0.0.1").pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }
  vite.middlewares(req, res, () => {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  });
});
let browser;
try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const home = "http://127.0.0.1:" + server.address().port;
  for (const width of [1440, 1024, 768, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 840 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(home + "/#/intracom/departments");
    if (width <= 810)
      await page
        .locator(".shell")
        .evaluate((el) => el.classList.add("sidebar-mobile-open"));
    const group = page.locator("[data-sidebar-app-group=intracom]");
    await group
      .locator("[aria-current=page]")
      .filter({ hasText: "Department Workspaces" })
      .waitFor();
    assert.deepEqual(
      await group.locator("[data-sidebar-child]").allTextContents(),
      [
        "Discussion Feed",
        "Notification Inbox",
        "Daily Toolbox",
        "Department Workspaces",
      ],
    );
    const fallback = page.locator(".ic-portal__sidebar");
    assert.equal(await fallback.isVisible(), width <= 980);
    await page
      .locator(".aps-sidebar")
      .evaluate((el) => el.setAttribute("data-apps-folded", ""));
    assert.equal(await fallback.isVisible(), true);
    await page
      .locator(".aps-sidebar")
      .evaluate((el) => el.removeAttribute("data-apps-folded"));
    await group.getByRole("link", { name: "Notification Inbox" }).click();
    await group
      .locator("[aria-current=page]")
      .filter({ hasText: "Notification Inbox" })
      .waitFor();
    await page.goBack();
    await group
      .locator("[aria-current=page]")
      .filter({ hasText: "Department Workspaces" })
      .waitFor();
    assert.equal(
      await page.evaluate(() => window.fixtureDirectoryReads),
      1,
      "same scoped mount",
    );
    await page.evaluate(() => {
      location.hash = "#/intracom/reports";
    });
    await page.waitForURL("**/#/intracom/departments");
    const newThread = page
      .locator(".ic-portal__topbar")
      .getByRole("button", { name: "New thread" });
    await newThread.click();
    const title = page.locator('input[name="title"]');
    await title.fill("Keep this unsent thread");
    await page.evaluate(() => {
      location.hash = "#/intracom";
    });
    await page.waitForURL("**/#/intracom/departments");
    assert.equal(await title.inputValue(), "Keep this unsent thread");
    assert.equal(await page.evaluate(() => window.fixtureWrites()), 0);
    assert.deepEqual(errors, []);
    await page.close();
  }
  const manager = await browser.newPage({
    viewport: { width: 1440, height: 840 },
  });
  await manager.goto(home + "/?manager=1#/intracom");
  await manager
    .locator("[data-sidebar-child]")
    .filter({ hasText: "Management Reports" })
    .waitFor();
  assert.equal(
    await manager
      .locator("[data-sidebar-child]")
      .filter({ hasText: "New Thread" })
      .count(),
    0,
  );
  console.log(
    "INTRACOM SIDEBAR PASS: direct links, Back, signed report visibility, mobile/fold fallback, and draft guard at four widths",
  );
} finally {
  await browser?.close();
  await vite.close();
  await new Promise((resolve) => server.close(resolve));
}
