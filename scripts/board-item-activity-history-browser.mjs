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
  const person=page.getByLabel("Person",{exact:true}),column=page.getByLabel("Column",{exact:true});
  const date=page.getByLabel("Date range",{exact:true});
  await page.getByRole("button",{name:"Load earlier activity"}).waitFor();
  assert.equal(await page.locator(".bu-activity-list li").count(),50);
  assert.equal(await person.locator('option[value="id:11111111-1111-4111-8111-111111111111"]').textContent(),"QA Owner (54)");
  assert.equal(await date.locator('option[value="today"]').textContent(),"Today (55)");
  const change=page.getByRole("group",{name:"Recorded value change"}).first();
  assert.equal(await change.locator("code").first().textContent(),"=SUM(1,2)");
  assert.match(await change.locator("code").last().textContent(),/9007199254740993/);
  assert.match(await change.locator("code").last().textContent(),/<script>bad<\/script>/);
  assert.equal(await change.locator("script").count(),0);
  await page.getByText("Previous/new value not recorded",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Load earlier activity"}).click();
  assert.equal(await page.locator(".bu-activity-list li").count(),56);
  const itemChange=page.locator(".bu-activity-list li").filter({hasText:"QA full-item edit"});
  assert.match(await itemChange.locator("code").first().textContent(),/"title": "Old item"/);
  assert.match(await itemChange.locator("code").last().textContent(),/"title": "New item"/);

  // Self-excluding facet counts: retain conflicting selected zero-count options.
  await person.selectOption("id:11111111-1111-4111-8111-111111111111");
  await column.selectOption("Notes");
  await page.getByText("0 of 56 recorded events").waitFor();
  assert.equal(await person.locator('option:checked').textContent(),"QA Owner (0)");
  assert.equal(await person.locator('option[value="id:22222222-2222-4222-8222-222222222222"]').textContent(),"QA Editor (1)");
  assert.equal(await column.locator('option:checked').textContent(),"Notes (0)");
  assert.equal(await column.locator('option[value="Status"]').textContent(),"Status (54)");
  await person.selectOption("id:22222222-2222-4222-8222-222222222222");
  await page.getByText("1 of 56 recorded events").waitFor();
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Export to Excel"}).click()]);
  const zip=unzipSync(await readFile(await download.path()));
  const xml=strFromU8(zip["xl/worksheets/sheet1.xml"]);
  assert.match(xml,/autoFilter ref="A1:H2"/);
  assert.match(xml,/r="F2" t="inlineStr"><is><t xml:space="preserve">&quot;=SUM\(1,2\)&quot;/);
  assert.match(xml,/r="H2" t="inlineStr"><is><t xml:space="preserve">Recorded/);
  assert.ok(xml.includes("&lt;script&gt;bad&lt;/script&gt;"));
  assert.ok(xml.includes("9007199254740993"));
  assert.ok(!xml.includes("<f>"));
  await page.getByRole("button",{name:"Reset filters"}).click();
  await date.selectOption("today");
  await page.getByText("55 of 56 recorded events").waitFor();
  assert.equal(await page.getByLabel("From (Manila)",{exact:true}).inputValue(),"2026-12-24");
  assert.equal(await page.getByLabel("Through (Manila)",{exact:true}).inputValue(),"2026-12-24");
  await page.getByRole("button",{name:"Reset filters"}).click();
  const [allDownload]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Export to Excel"}).click()]);
  const allXml=strFromU8(unzipSync(await readFile(await allDownload.path()))["xl/worksheets/sheet1.xml"]);
  assert.match(allXml,/autoFilter ref="A1:H56"/);
  assert.match(allXml,/r="H3" t="inlineStr"><is><t xml:space="preserve">Not recorded/);
  assert.match(allXml,/r="F4" t="inlineStr"><is><t xml:space="preserve">null/);
  assert.match(allXml,/r="G4" t="inlineStr"><is><t xml:space="preserve">&quot;&quot;/);
  assert.ok(!allXml.includes("QA full-item edit"));

  const geometry=await page.evaluate(()=>{
   const panel=document.querySelector(".bu-workspace-panel").getBoundingClientRect();
   const controls=Array.from(document.querySelectorAll(".bu-activity-filter-grid input,.bu-activity-filter-grid select,.bu-activity-tools button"));
   const cards=Array.from(document.querySelectorAll(".bu-activity-change"));
   return {
    overflow:[...controls,...cards].some(e=>{const r=e.getBoundingClientRect();return r.left<panel.left-.5||r.right>panel.right+.5}),
    touch:controls.every(e=>e.getBoundingClientRect().height>=44),
   };
  });
  assert.equal(geometry.overflow,false);
  if(width<=720)assert.equal(geometry.touch,true);
  assert.deepEqual(errors,[]);await page.close();console.log("ACTIVITY_HISTORY_BROWSER_PASS",width,theme);
 }
}finally{await browser?.close();await server.close();await rm(cacheDir,{recursive:true,force:true});}
