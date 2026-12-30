/** M10B.1 read-only item Activity Log: responsive fixture, no production session. */
import assert from "node:assert/strict";
import {createServer} from "vite";
import {chromium} from "playwright";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {unzipSync,strFromU8} from "fflate";

const fixture="/frontend/tests/fixtures/board-item-activity-history/index.html";
const cacheDir=await mkdtemp(join(tmpdir(),"board-activity-vite-"));
const server=await createServer({configFile:false,cacheDir,optimizeDeps:{entries:[fixture.slice(1)]},
 server:{host:"127.0.0.1",port:9791,strictPort:true}});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox"]});
 for(const width of [1440,768,390,320])for(const theme of ["light","dark"]){
  const page=await browser.newPage({viewport:{width,height:800},acceptDownloads:true});
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-12-23T16:00:00Z"));
  await page.goto("http://127.0.0.1:9791"+fixture);
  await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
  const rows=page.locator(".bu-log-list>li"),filter=page.getByRole("button",{name:/^Filter log/}),popover=page.getByRole("dialog",{name:"Filter log"});
  const chip=(section,name)=>popover.getByRole("region",{name:section}).getByRole("button",{name:new RegExp("^"+name)});
  await page.getByRole("button",{name:"Load earlier activity"}).waitFor();
  assert.equal(await rows.count(),50);
  // Exact values, and stored text is never markup.
  const change=page.getByRole("group",{name:"Recorded value change"}).first();
  assert.match(await change.innerText(),/=SUM\(1,2\)/);assert.match(await change.innerText(),/9007199254740993/);assert.match(await change.innerText(),/<script>bad<\/script>/);
  assert.equal(await change.locator("script").count(),0);
  await page.getByText("Values not recorded",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Load earlier activity"}).click();
  assert.equal(await rows.count(),56);
  assert.match((await rows.last().innerText()).replace(/\s+/g," "),/Updated.*Title: Old item.*New item/);
  assert.equal(await rows.first().locator(".bu-log-who").getAttribute("title"),"QA Editor");
  // Filter log: Time, Group and Column with counts.
  await filter.click();await popover.getByText("Showing 56 activities").waitFor();
  assert.deepEqual(await popover.locator("h4").allTextContents(),["Time","Group","Column"]);
  assert.deepEqual((await popover.getByRole("region",{name:"Time"}).getByRole("button").allInnerTexts()).map(t=>t.replace(/\s+/g," ")),["Today 55","This Week 56","This Month 56","This Year 56"]);
  await chip("Time","Today").click();await popover.getByText("Showing 55 activities").waitFor();
  await chip("Column","Notes").click();await popover.getByText("Showing 1 activity",{exact:true}).waitFor();
  assert.equal(await filter.innerText(),"Filter log / 2");
  await page.keyboard.press("Escape");await popover.waitFor({state:"hidden"});assert.equal(await rows.count(),1);
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Export to Excel"}).click()]);
  const xml=strFromU8(unzipSync(await readFile(await download.path()))["xl/worksheets/sheet1.xml"]);
  assert.match(xml,/autoFilter ref="A1:H2"/);assert.ok(xml.includes("&lt;script&gt;bad&lt;/script&gt;"));assert.ok(xml.includes("9007199254740993"));assert.ok(!xml.includes("<f>"));
  // Person: conflicting choices keep their zero counts.
  await page.getByRole("button",{name:"Person",exact:true}).click();const people=page.getByRole("dialog",{name:"Filter by person"});
  assert.deepEqual((await people.locator(".bu-log-person").allInnerTexts()).map(t=>t.replace(/\s+/g," ")),["QE QA Editor 1","QO QA Owner 0"]);
  await people.getByRole("button",{name:/QA Owner/}).click();await page.getByText("No matching activity").waitFor();
  await people.getByRole("button",{name:"Clear"}).click();await page.keyboard.press("Escape");
  await filter.click();await popover.getByRole("button",{name:"Clear all"}).click();await popover.getByText("Showing 56 activities").waitFor();
  const geometry=await page.evaluate(()=>{
   const panel=document.querySelector(".bu-workspace-panel").getBoundingClientRect();
   const seen=[...document.querySelectorAll(".bu-log-bar button,.bu-log-list>li,.bu-log-popover")].filter(e=>e.getClientRects().length);
   const flat=[...document.querySelectorAll(".bu-log-list>li,.bu-log-list>li>span,.bu-workspace-panel")].every(e=>getComputedStyle(e).borderTopWidth==="0px"&&getComputedStyle(e).borderLeftWidth==="0px");
   return {overflow:seen.some(e=>{const r=e.getBoundingClientRect();return r.left<panel.left-1||r.right>innerWidth}),flat,
    touch:[...document.querySelectorAll(".bu-log-bar button")].filter(e=>e.getClientRects().length&&!e.matches(".bu-log-clear")).every(e=>e.getBoundingClientRect().height>=44)};
  });
  assert.equal(geometry.overflow,false);assert.equal(geometry.flat,true,"rows have no boxes");
  if(width<=720)assert.equal(geometry.touch,true);
  await page.keyboard.press("Escape");await page.getByRole("button",{name:"Refresh activity"}).click();assert.equal(await page.evaluate(()=>window.refreshed),1);
  assert.deepEqual(errors,[]);await page.close();console.log("ACTIVITY_HISTORY_BROWSER_PASS",width,theme);
 }
}finally{await browser?.close();await server.close();await rm(cacheDir,{recursive:true,force:true});}
