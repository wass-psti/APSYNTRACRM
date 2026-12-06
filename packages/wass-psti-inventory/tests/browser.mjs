import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright";
const base = "/APSYNTRACRM/inventory-preview";
const root = resolve("out");
const mime = { ".html":"text/html", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".txt":"text/plain", ".svg":"image/svg+xml" };
const server = createServer(async (request,response)=>{
  try {
    const url=new URL(request.url,"http://localhost");
    if (!url.pathname.startsWith(base+"/")) { response.writeHead(404).end(); return; }
    let file=resolve(root,"."+decodeURIComponent(url.pathname.slice(base.length)));
    if(file!==root&&!file.startsWith(root+sep)){response.writeHead(404).end();return;}
    if((await stat(file)).isDirectory())file=resolve(file,"index.html");
    response.writeHead(200,{"Content-Type":mime[extname(file)]??"application/octet-stream"}).end(await readFile(file));
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+server.address().port+base+"/";
await mkdir("browser-evidence",{recursive:true});
let browser;
try {
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(url,{waitUntil:"networkidle"});
  await page.getByRole("heading",{name:"Dashboard",exact:true}).waitFor();
  await page.screenshot({path:"browser-evidence/dashboard-desktop.png",fullPage:true});
  await page.getByRole("button",{name:"Inventory",exact:true}).click();
  await page.getByRole("textbox",{name:"Search stock"}).fill("LAB-0231");
  assert.equal(await page.getByRole("row").count(),3);
  await page.getByRole("combobox",{name:"Company"}).selectOption("WASS");
  assert.equal(await page.getByRole("row").count(),2);
  await page.getByRole("textbox",{name:"Search stock"}).clear();
  await page.getByRole("combobox",{name:"Company"}).selectOption("ALL");
  await page.getByRole("button",{name:"Low stock",exact:true}).click();
  assert.equal(await page.getByRole("row").count(),4);
  await page.getByRole("button",{name:"All items",exact:true}).click();
  const downloadPromise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export CSV"}).click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),"inventory-demo.csv");
  await page.screenshot({path:"browser-evidence/inventory-desktop.png",fullPage:true});
  await page.getByRole("button",{name:"Transfers",exact:true}).click();
  await page.getByLabel("Source / item").selectOption("7");
  await page.getByLabel("Destination warehouse").selectOption("psti-lab");
  await page.getByLabel("Quantity").fill("61");
  await page.getByRole("button",{name:"Submit demo request"}).click();
  await page.getByRole("alert").getByText("Quantity exceeds available demo stock.").waitFor();
  await page.getByLabel("Quantity").fill("30");
  await page.getByRole("button",{name:"Submit demo request"}).click();
  await page.getByText("Awaiting approval",{exact:true}).waitFor();
  await page.getByLabel("Quantity").fill("31");
  await page.getByRole("button",{name:"Submit demo request"}).click();
  await page.getByRole("alert").getByText("Quantity exceeds available demo stock.").waitFor();
  await page.getByLabel("Quantity").fill("5");
  await page.getByRole("button",{name:"Save demo draft"}).click();
  await page.getByText("Draft",{exact:true}).waitFor();
  await page.screenshot({path:"browser-evidence/transfers-desktop.png",fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:"Dark mode"}).click();
  assert.equal(await page.locator("[data-theme]").getAttribute("data-theme"),"dark");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:"browser-evidence/transfers-mobile-dark.png",fullPage:true});
  await page.getByRole("button",{name:"Inventory",exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await page.locator("[data-mobile-stock]:visible").count(),7);
  await page.locator("[data-mobile-stock=\"1\"]").getByText("12 reams").waitFor();
  await page.locator("[data-mobile-stock=\"1\"]").getByText("Low stock").waitFor();
  assert.equal(await page.getByRole("button",{name:"Inventory",exact:true}).getAttribute("aria-current"),"page");
  await page.screenshot({path:"browser-evidence/inventory-mobile-dark.png",fullPage:true});
  await page.reload({waitUntil:"networkidle"});
  await page.getByRole("button",{name:"Transfers",exact:true}).click();
  await page.getByText("No requests yet. Create a demo transfer above.").waitFor();
  assert.deepEqual(errors,[]);
  console.log("PASS: desktop/mobile, company scope, search, status, CSV, invalid and valid transfers, draft, theme, reload, no page errors");
} finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
