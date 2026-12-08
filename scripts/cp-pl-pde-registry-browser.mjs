import assert from "node:assert/strict";
import {createServer} from "vite";
import {chromium} from "playwright";
const server=await createServer({configFile:false,logLevel:"error",server:{host:"127.0.0.1",port:0}});
let browser;
try{
 await server.listen();
 const address=server.httpServer.address();
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on("pageerror",error=>errors.push(error.message));
 await page.goto("http://127.0.0.1:"+address.port+"/frontend/tests/fixtures/project-leads-registry.html");
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("admin")),true);
 await page.getByText("First Lead",{exact:true}).waitFor();
 const summary=page.getByRole("region",{name:"Lead registry summary"});
 assert.equal(await summary.locator(".pl-kpi-card").count(),5);
 assert.equal(await summary.locator(".pl-kpi-value").first().textContent(),"1");
 assert.equal(await page.evaluate(async()=>{
  const fonts=await Promise.all([document.fonts.load('400 15px Barlow'),document.fonts.load('700 27px "Barlow Semi Condensed"')]);
  return fonts.every(group=>group.length>0&&group.every(font=>font.status==="loaded"));
 }),true);
 const initial=await page.evaluate(()=>window.plFixture.calls.length);
 assert.equal(await page.evaluate(()=>window.plFixture.same()),true);
 assert.equal(await page.evaluate(()=>window.plFixture.calls.length),initial);
 await page.getByRole("button",{name:"Next page"}).click();
 await page.getByText("Second Lead",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Previous page"}).click();
 await page.getByText("First Lead",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Load stage filters"}).click();
 await page.getByLabel("Stage",{exact:true}).selectOption("open");
 await page.getByLabel("Search",{exact:true}).fill("fixture");
 await page.getByRole("button",{name:"Search",exact:true}).click();
 await page.waitForFunction(()=>window.plFixture.calls.some(c=>c.name==="project_leads_registry_v1"&&c.args.p_query==="fixture"&&c.args.p_stage==="open"));
 await page.getByLabel("Lead type",{exact:true}).selectOption("project");
 await page.getByLabel("Lead source",{exact:true}).selectOption("email");
 await page.getByLabel("Assignee",{exact:true}).selectOption({label:"Fixture Member"});
 await page.getByLabel("Stuck status",{exact:true}).selectOption("false");
 await page.getByLabel("Due from",{exact:true}).fill("2026-12-01");
 await page.getByLabel("Due to",{exact:true}).fill("2026-12-31");
 await page.getByLabel("Inactive days",{exact:true}).fill("7");
 await page.waitForFunction(()=>window.plFixture.calls.some(c=>c.name==="project_leads_registry_filtered_v1"&&c.args.p_cursor_id===null&&c.args.p_filters.typeKey==="project"&&c.args.p_filters.sourceKey==="email"&&c.args.p_filters.assigneeId&&c.args.p_filters.stuck==="false"&&c.args.p_filters.fromDate==="2026-12-01"&&c.args.p_filters.toDate==="2026-12-31"&&c.args.p_filters.inactiveDays===7));
 await page.getByRole("button",{name:"Clear filters"}).click();
 await page.getByRole("navigation",{name:"Registry views"}).getByRole("button",{name:"Pipeline",exact:true}).click();
 await page.getByRole("region",{name:"Pipeline Kanban",exact:true}).waitFor();
 await page.getByRole("navigation",{name:"Registry views"}).getByRole("button",{name:"All leads",exact:true}).click();
 await page.getByText("First Lead",{exact:true}).waitFor();
 assert.equal(await page.locator(".pl-original-sidebar").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(27, 40, 51)");
 assert.equal(await page.locator(".pl-original-main").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(238, 241, 244)");
 assert.equal(await page.getByRole("navigation",{name:"Registry views"}).locator("[aria-disabled=true]").filter({hasText:"Product catalog"}).count(),1);
 for(const [mode,region] of [["Kanban","Pipeline Kanban"],["Calendar","Lead due-date calendar"],["Timeline","Lead timeline"]]){
  await page.getByRole("button",{name:mode,exact:true}).click();
  await page.getByRole("region",{name:region,exact:true}).waitFor();
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true,mode+" page overflow at "+width);
  }
 }
 await page.getByRole("button",{name:"Calendar",exact:true}).click();
 await page.getByRole("button",{name:"Next month",exact:true}).click();
 await page.getByRole("button",{name:"Previous month",exact:true}).click();
 await page.getByRole("button",{name:"Table",exact:true}).click();
 await page.getByText("First Lead",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Clients",exact:true}).click();
 await page.getByText("Automation",{exact:true}).waitFor();
 await page.getByRole("columnheader",{name:"Preferred currency"}).waitFor();
 await page.getByRole("button",{name:"View client Fixture Client"}).click();
 await page.getByRole("heading",{name:"Fixture Client",exact:true}).waitFor();
 await page.getByText("Fixture Address",{exact:true}).waitFor();
 await page.getByRole("region",{name:"Quote value by currency",exact:true}).waitFor();
 for(const [label,kind] of [["Contacts","contacts"],["Sites","sites"],["Leads","leads"],["Quotes","quotes"],["Purchase orders","purchase-orders"]]){
  await page.getByRole("navigation",{name:"Client detail sections"}).getByRole("button",{name:label,exact:true}).click();
  await page.getByText("Fixture "+kind,{exact:true}).waitFor();
 }
 await page.getByRole("navigation",{name:"Client detail sections"}).getByRole("button",{name:"Overview",exact:true}).click();
 await page.getByRole("button",{name:"Edit client",exact:true}).click();
 await page.getByLabel("Address",{exact:true}).fill("Updated fixture address");
 await page.getByRole("button",{name:"Save client",exact:true}).click();
 await page.getByText("Updated fixture address",{exact:true}).waitFor();
 for(const [label,kind,field] of [["Contacts","contact","Name"],["Sites","site","Site name"]]){
  await page.getByRole("navigation",{name:"Client detail sections"}).getByRole("button",{name:label,exact:true}).click();
  await page.getByRole("button",{name:"Add "+kind,exact:true}).click();
  await page.getByLabel(field,{exact:true}).fill("Browser "+kind);
  if(kind==="site")await page.getByLabel("Address",{exact:true}).fill("Browser site address");
  await page.getByRole("button",{name:"Save "+kind,exact:true}).click();
  await page.getByText("Browser "+kind,{exact:true}).waitFor();
  await page.getByRole("button",{name:"Edit Browser "+kind,exact:true}).click();
  await page.getByLabel(field,{exact:true}).fill("Revised "+kind);
  await page.getByRole("button",{name:"Save "+kind,exact:true}).click();
  await page.getByText("Revised "+kind,{exact:true}).waitFor();
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"Archive Revised "+kind,exact:true}).click();
  await page.getByText("Revised "+kind,{exact:true}).waitFor({state:"detached"});
 }
 await page.getByRole("button",{name:"Back to clients"}).click();
 await page.getByRole("button",{name:"Add client",exact:true}).click();
 await page.getByLabel("Client name",{exact:true}).fill("Fixture Client");
 await page.getByRole("button",{name:"Create client",exact:true}).click();
 await page.getByText("Potential duplicate clients found.",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Open existing Fixture Client",exact:true}).click();
 await page.getByRole("heading",{name:"Fixture Client",exact:true}).waitFor();
 await page.getByRole("button",{name:"Back to clients"}).click();
 await page.getByRole("button",{name:"Add client",exact:true}).click();
 await page.getByLabel("Client name",{exact:true}).fill("Browser merge source");
 await page.getByRole("button",{name:"Create client",exact:true}).click();
 await page.getByRole("heading",{name:"Browser merge source",exact:true}).waitFor();
 await page.getByRole("button",{name:"Merge duplicate client",exact:true}).click();
 await page.getByRole("button",{name:"Fixture Client",exact:true}).click();
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"Merge client",exact:true}).click();
 await page.getByRole("heading",{name:"Fixture Client",exact:true}).waitFor();
 await page.getByRole("button",{name:"Back to clients"}).click();
 await page.getByRole("button",{name:"Fixture Client · Filter leads"}).click();
 await page.waitForFunction(()=>window.plFixture.calls.some(c=>c.name==="project_leads_registry_filtered_v1"&&c.args.p_filters.clientId));
 await page.getByRole("button",{name:"Remove client filter"}).click();
 await page.getByText("First Lead",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Role Configuration",exact:true}).click();
 await page.getByLabel("Workspace member").selectOption({label:"Fixture Member"});
 for(const role of ["admin","sales_estimator","engineer","viewer"]){
  await page.getByLabel("Application role").selectOption(role);
  await page.getByRole("button",{name:"Save application role"}).click();
  await page.getByText("Role saved and verified. Application access unchanged.",{exact:true}).waitFor();
  const membership=await page.evaluate(()=>window.plFixture.membership());
  assert.equal(membership.role,role);assert.equal(membership.enabled,false);
 }
 await page.evaluate(()=>window.plFixture.bumpRevision());
 await page.getByLabel("Application role").selectOption("engineer");
 await page.getByRole("button",{name:"Save application role"}).click();
 await page.getByRole("alert").filter({hasText:"Role change could not be verified"}).waitFor();
 assert.equal((await page.evaluate(()=>window.plFixture.membership())).role,"viewer");
 for(const role of ["sales_estimator","engineer","viewer"]){
  assert.equal(await page.evaluate(role=>window.plFixture.open(role),role),true);
  await page.getByText("First Lead",{exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Role Configuration",exact:true}).count(),0);
  await page.getByRole("button",{name:"Clients",exact:true}).click();
  await page.getByRole("button",{name:"View client Fixture Client"}).click();
  await page.getByRole("region",{name:"Quote value by currency",exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Edit client",exact:true}).count(),role==="sales_estimator"?1:0);
  await page.getByRole("navigation",{name:"Registry views",exact:true}).getByRole("button",{name:"All leads",exact:true}).click();
  await page.getByText("First Lead",{exact:true}).waitFor();
 }
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true,"page overflow at "+width);
 }
 await page.evaluate(()=>window.plFixture.holdNext());
 await page.getByRole("button",{name:"Refresh",exact:true}).click();
 await page.waitForFunction(()=>window.plFixture.pending());
 assert.equal(await page.evaluate(()=>window.plFixture.switchWorkspace()),false);
 await page.evaluate(()=>window.plFixture.release());
 assert.equal(await page.locator("[data-pl-react-root]").count(),0);
 assert.equal(await page.evaluate(()=>window.plFixture.open("engineer")),true);
 await page.getByText("First Lead",{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.plFixture.signOut()),false);
 assert.equal(await page.locator("[data-pl-react-root]").count(),0);
 const calls=await page.evaluate(()=>window.plFixture.calls);
 assert.ok(calls.filter(c=>["project_leads_registry_v1","project_leads_registry_filtered_v1","project_leads_clients_v1"].includes(c.name)).every(c=>c.args.p_limit===25));
 assert.ok(calls.filter(c=>c.name==="project_leads_set_role_v1").every(c=>Number.isInteger(c.args.p_expected_revision)&&!Object.hasOwn(c.args,"p_enabled")));
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_DISPOSABLE_CHROMIUM_PASS");
}finally{await browser?.close();await server.close();}
