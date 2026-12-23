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
 const nav=page.getByRole("navigation",{name:"Registry views"});
 await nav.getByRole("button",{name:"Home",exact:true}).click();
 const home=page.getByRole("region",{name:"Project Leads home",exact:true});
 await home.getByRole("region",{name:"Home workspace summary"}).waitFor();
 assert.equal(await home.locator(".pl-kpi-value").first().textContent(),"1");
 await home.getByText("More records are available in the registries.",{exact:true}).waitFor();
 await home.getByText("First Lead",{exact:false}).waitFor();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true,"Home overflow at "+width);
 }
 await home.getByRole("button",{name:"Refresh home",exact:true}).click();
 await home.getByRole("region",{name:"Home workspace summary"}).waitFor();
 await home.getByRole("button",{name:"Open lead registry",exact:true}).click();
 await page.getByText("First Lead",{exact:true}).waitFor();
 const pagination=page.getByRole("group",{name:"Registry pagination"}).getByRole("button");
 for(const width of [320,390,834,1440]){
  await page.setViewportSize({width,height:844});
  for(const theme of ["light","dark"]){
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const boxes=await pagination.evaluateAll(buttons=>buttons.map(b=>{
    const {width,height,right}=b.getBoundingClientRect();
    return {width,height,right,clipped:b.scrollWidth>b.clientWidth+1};
   }));
   assert.equal(boxes.length,4);
   assert.ok(boxes.every(box=>box.height>=44&&Math.abs(box.width-boxes[0].width)<=1&&Math.abs(box.height-boxes[0].height)<=1&&!box.clipped&&box.right<=width+1),JSON.stringify({width,theme,boxes}));
  }
 }
 await page.evaluate(()=>delete document.documentElement.dataset.apsMondayTheme);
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
 await page.getByRole("columnheader",{name:"Currency",exact:true}).waitFor();
 const clientTable=page.getByRole("region",{name:"Client registry table"});
 assert.deepEqual(await clientTable.getByRole("columnheader").allTextContents(),["Client","Industry","Contacts","Sites","Leads","Currency","Language"]);
 assert.equal(await page.getByLabel("Search",{exact:true}).getAttribute("placeholder"),"Client name, industry or notes");
 await clientTable.getByText("Fixture Address",{exact:true}).waitFor();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true,"client registry overflow at "+width);
 }
 await page.getByRole("button",{name:"View client Fixture Client"}).click();
 await page.getByRole("heading",{name:"Fixture Client",exact:true}).waitFor();
 await page.getByText("Fixture Address",{exact:true}).waitFor();
 await page.getByRole("region",{name:"Quote value by currency",exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Contacts",exact:true}).textContent(),"Contacts · 1");
 await page.getByRole("button",{name:"Load document library",exact:true}).click();
 await page.getByText("Fixture scanned.pdf",{exact:false}).waitFor();
 await page.getByRole("button",{name:"Hide document library",exact:true}).click();
 for(const [label,kind] of [["Contacts","contacts"],["Sites","sites"],["Leads","leads"],["Quotes","quotes"],["Purchase orders","purchase-orders"]]){
  await page.getByRole("navigation",{name:"Client detail sections"}).getByRole("button",{name:label,exact:true}).click();
  await page.getByText("Fixture "+kind,{exact:false}).first().waitFor();
  if(kind==="contacts")await page.getByText("Primary",{exact:true}).waitFor();
  if(kind==="sites")await page.getByText("0, 123.1",{exact:true}).waitFor();
  if(kind==="leads")await page.getByText("Fixture Member",{exact:true}).waitFor();
  if(kind==="quotes")await page.getByText("R2",{exact:true}).waitFor();
  if(kind==="quotes"||kind==="purchase-orders")await page.getByText("100.0000 PHP",{exact:true}).waitFor();
 }
 await page.getByRole("navigation",{name:"Client detail sections"}).getByRole("button",{name:"Overview",exact:true}).click();
 await page.getByRole("button",{name:"Edit client",exact:true}).click();
 assert.equal(await page.getByLabel("Preferred currency",{exact:true}).inputValue(),"PHP");
 assert.equal(await page.getByLabel("Preferred language",{exact:true}).inputValue(),"English");
 await page.getByLabel("Address",{exact:true}).fill("Updated fixture address");
 await page.getByRole("button",{name:"Save client",exact:true}).click();
 await page.getByText("Updated fixture address",{exact:true}).waitFor();
 for(const [label,kind,field] of [["Contacts","contact","Name"],["Sites","site","Site name"]]){
  await page.getByRole("navigation",{name:"Client detail sections"}).getByRole("button",{name:label,exact:true}).click();
  await page.getByRole("button",{name:"Add "+kind,exact:true}).click();
  await page.getByLabel(field,{exact:true}).fill("Browser "+kind);
  if(kind==="contact")assert.equal(await page.getByLabel("Preferred language",{exact:true}).inputValue(),"en-PH");
  if(kind==="site"){
   assert.equal(await page.getByLabel("Address",{exact:true}).getAttribute("required"),"");
   await page.getByLabel("Address",{exact:true}).fill("Browser site address");
  }
  await page.getByRole("button",{name:"Save "+kind,exact:true}).click();
  await page.getByText("Browser "+kind,{exact:true}).waitFor();
  await page.getByRole("button",{name:"Edit Browser "+kind,exact:true}).click();
  await page.getByLabel(field,{exact:true}).fill("Revised "+kind);
  await page.getByRole("button",{name:"Save "+kind,exact:true}).click();
  await page.getByText("Revised "+kind,{exact:false}).first().waitFor();
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"Archive Revised "+kind,exact:true}).click();
  await page.getByRole("button",{name:"Archive Revised "+kind,exact:true}).waitFor({state:"detached"});
 }
 await page.getByRole("button",{name:"Back to clients"}).click();
 await page.getByRole("button",{name:"Add client",exact:true}).click();
 assert.equal(await page.getByLabel("Preferred currency",{exact:true}).inputValue(),"PHP");
 assert.equal(await page.getByLabel("Preferred language",{exact:true}).inputValue(),"en-PH");
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.getByRole("form",{name:"Add client form"}).evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"client form overflow at "+width);
 }
 await page.getByLabel("Client name",{exact:true}).fill("Fixture Client");
 await page.getByRole("button",{name:"Create client",exact:true}).click();
 await page.getByText("Potential duplicate clients found.",{exact:true}).waitFor();
 await page.getByText("Automation · 100% match",{exact:true}).waitFor();
 await page.getByLabel("Client name",{exact:true}).fill("Different fixture");
 assert.equal(await page.getByText("Potential duplicate clients found.",{exact:true}).count(),0);
 await page.getByLabel("Client name",{exact:true}).fill("Fixture Client");
 await page.getByRole("button",{name:"Create client",exact:true}).click();
 await page.getByText("Automation · 100% match",{exact:true}).waitFor();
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
 await page.getByRole("button",{name:"Filter leads for Fixture Client",exact:true}).click();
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
 // Exercise the independently configured lifecycle-enabled fixture.
 await page.goto("http://127.0.0.1:"+address.port+"/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1");
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("admin")),true);
 await page.getByRole("button",{name:"Clients",exact:true}).click();
 await page.getByRole("button",{name:"View client Fixture Client"}).click();
 await page.getByRole("navigation",{name:"Client detail sections"}).getByRole("button",{name:"Leads",exact:true}).click();
 await page.getByRole("button",{name:"First Lead",exact:true}).click();
 const drawer=page.getByRole("dialog",{name:"Lead detail",exact:true});
 await drawer.getByText("Version 1 · Checklist 0/2",{exact:true}).waitFor();
 await drawer.getByRole("button",{name:"Close lead drawer"}).click();
 await page.getByRole("navigation",{name:"Registry views"}).getByRole("button",{name:"All leads",exact:true}).click();
 await page.getByRole("button",{name:"First Lead",exact:true}).click();
 await drawer.getByLabel("Lead name",{exact:true}).fill("Edited fixture lead");
 await drawer.getByRole("button",{name:"Save lead",exact:true}).click();
 await drawer.getByText("Lead saved.",{exact:true}).waitFor();
 await drawer.getByLabel("Role on lead for Fixture Member",{exact:true}).selectOption("lead engineer");
 await drawer.getByRole("button",{name:"Save assignees",exact:true}).click();
 await drawer.getByText("Assignees saved.",{exact:true}).waitFor();
 await drawer.getByLabel("Move to stage",{exact:true}).selectOption("engineering");
 await drawer.getByRole("button",{name:"Update stage",exact:true}).click();
 await drawer.getByText("Stage updated.",{exact:true}).waitFor();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  const bounds=await drawer.boundingBox();
  assert.ok(bounds&&Math.abs(bounds.width-(width>920?Math.min(1060,width-76):width))<=1,"responsive drawer width at "+width);
  assert.equal(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"drawer overflow at "+width);
 }
 await drawer.getByRole("button",{name:"Close lead drawer"}).click();
 await page.getByRole("button",{name:"Edited fixture lead",exact:true}).click();
 await drawer.getByText("Version 4 · Checklist 0/2",{exact:true}).waitFor();
 await page.evaluate(()=>window.plFixture.bumpLead("20000000-0000-4000-8000-000000000001"));
 await drawer.getByLabel("Lead name",{exact:true}).fill("Stale fixture edit");
 await drawer.getByRole("button",{name:"Save lead",exact:true}).click();
 await drawer.getByRole("alert").filter({hasText:"Lead changed."}).waitFor();
 await drawer.getByRole("button",{name:"Close lead drawer"}).click();
 await page.getByRole("button",{name:"Add lead",exact:true}).click();
 const intake=page.getByRole("dialog",{name:"Add lead",exact:true});
 await intake.getByLabel("Lead name",{exact:true}).fill("Duplicate fixture lead");
 await intake.getByLabel("Client",{exact:true}).selectOption({label:"Fixture Client"});
 await intake.getByLabel("Lead type",{exact:true}).selectOption("project");
 await intake.getByLabel("Lead source",{exact:true}).selectOption("email");
 await intake.getByRole("checkbox",{name:"Fixture Member",exact:true}).check();
 await intake.getByRole("button",{name:"Create lead",exact:true}).click();
 await intake.getByText("Potential duplicate leads found.",{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.plFixture.calls.filter(call=>call.name==="project_leads_create_lead_v1").length),0);
 await intake.getByRole("button",{name:"Create lead anyway",exact:true}).click();
 await drawer.getByText("Version 1 · Checklist 0/2",{exact:true}).waitFor();
 await drawer.getByRole("button",{name:"Close lead drawer"}).click();
 await page.getByRole("button",{name:"Duplicate fixture lead",exact:true}).waitFor();
 const lifecycleCalls=await page.evaluate(()=>window.plFixture.calls);
 assert.ok(lifecycleCalls.some(call=>call.name==="project_leads_update_lead_v1"&&call.args.p_expected_version===1));
 assert.ok(lifecycleCalls.some(call=>call.name==="project_leads_replace_assignees_v1"&&call.args.p_expected_version===2));
 assert.ok(lifecycleCalls.some(call=>call.name==="project_leads_change_stage_v1"&&call.args.p_expected_version===3));
 assert.ok(lifecycleCalls.some(call=>call.name==="project_leads_create_lead_v1"&&call.args.p_fields.name==="Duplicate fixture lead"));
 assert.equal(await page.evaluate(()=>window.plFixture.open("viewer")),true);
 assert.equal(await page.getByRole("button",{name:"Add lead",exact:true}).count(),0);
 await page.getByRole("button",{name:"Edited fixture lead",exact:true}).click();
 assert.equal(await drawer.getByRole("button",{name:"Save lead",exact:true}).count(),0);
 assert.equal(await drawer.getByLabel("Lead name",{exact:true}).isDisabled(),true);
 assert.equal(await page.getByRole("button",{name:"Add lead",exact:true}).count(),0);
 await drawer.getByRole("button",{name:"Close lead drawer"}).click();
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_ORIGINAL_DRAWER_FIXTURE_PASS");
 // Dedicated capability-enabled fixture. Real SQL is separately qualified in registry job.
 await page.goto("http://127.0.0.1:"+address.port+"/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1&engineering=1");
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("engineer")),true);
 await page.getByRole("button",{name:"First Lead",exact:true}).click();
 await drawer.getByRole("button",{name:"Engineering",exact:true}).click();
 const engineering=drawer.getByRole("region",{name:"Engineering workspace",exact:true});
 await engineering.getByLabel("Standards",{exact:true}).fill("IEC 61131");
 await engineering.getByLabel("DI count",{exact:true}).fill("16");
 await engineering.getByLabel("Protocols (one per line)",{exact:true}).fill("Modbus TCP\nModbus TCP");
 await engineering.getByRole("button",{name:"Save engineering brief",exact:true}).click();
 await engineering.getByText("Engineering brief saved.",{exact:true}).waitFor();
 assert.equal(await engineering.getByLabel("Protocols (one per line)",{exact:true}).inputValue(),"Modbus TCP");
 await drawer.getByText("Version 2 · Checklist 0/2",{exact:true}).waitFor();
 assert.equal(await engineering.getByLabel("Discipline template",{exact:true}).locator("option").count(),8);
 await engineering.getByLabel("Discipline template",{exact:true}).selectOption({label:"PLC upgrade"});
 await engineering.getByRole("button",{name:"Apply discipline template",exact:true}).click();
 await engineering.getByText("Discipline template applied.",{exact:true}).waitFor();
 await engineering.getByRole("heading",{name:"Engineering register · 1",exact:true}).waitFor();
 await engineering.getByRole("button",{name:"Apply discipline template",exact:true}).click();
 await drawer.getByText("Version 4 · Checklist 0/2",{exact:true}).waitFor();
 await engineering.getByRole("heading",{name:"Engineering register · 1",exact:true}).waitFor();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  assert.equal(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"engineering drawer overflow at "+width);
 }
 await page.evaluate(()=>window.plFixture.bumpLead("20000000-0000-4000-8000-000000000001"));
 await engineering.getByLabel("Standards",{exact:true}).fill("Stale fixture");
 await drawer.getByRole("button",{name:"Overview",exact:true}).click();
 await drawer.getByRole("alert").filter({hasText:"Save or discard engineering brief changes"}).waitFor();
 assert.equal(await engineering.getByLabel("Standards",{exact:true}).inputValue(),"Stale fixture");
 await engineering.getByRole("button",{name:"Save engineering brief",exact:true}).click();
 await engineering.getByRole("alert").filter({hasText:"Lead changed."}).waitFor();
 await engineering.getByRole("button",{name:"Discard brief changes",exact:true}).click();
 await engineering.getByRole("button",{name:"Refresh engineering",exact:true}).click();
 await drawer.getByText("Version 5 · Checklist 0/2",{exact:true}).waitFor();
 await drawer.getByRole("button",{name:"Overview",exact:true}).click();
 assert.equal(await drawer.getByLabel("Applicable standards",{exact:true}).inputValue(),"IEC 61131");
 await drawer.getByRole("button",{name:"Close lead drawer"}).click();
 assert.equal(await page.evaluate(()=>window.plFixture.open("viewer")),true);
 await page.getByRole("button",{name:"First Lead",exact:true}).click();
 assert.equal(await drawer.getByRole("button",{name:"Engineering",exact:true}).count(),0);
 assert.equal(await drawer.locator('[aria-disabled="true"]').filter({hasText:"Engineering"}).count(),1);
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_ENGINEERING_BROWSER_PASS");
 // Real React lifecycle controls with disposable contract fixture; SQL transactions are separately qualified.
 await page.goto("http://127.0.0.1:"+address.port+"/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1&engineering=1&engineeringLifecycle=1");
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("admin")),true);
 await page.getByRole("button",{name:"First Lead",exact:true}).click();
 await drawer.getByRole("button",{name:"Engineering",exact:true}).click();
 await engineering.getByRole("button",{name:"Add register",exact:true}).click();
 await engineering.getByLabel("Register kind",{exact:true}).selectOption("RISK");
 await engineering.getByLabel("Register title",{exact:true}).fill("Survey risk");
 await engineering.getByLabel("Register description",{exact:true}).fill("Check existing controls");
 await engineering.getByRole("button",{name:"Save register item",exact:true}).click();
 await engineering.getByRole("heading",{name:"Engineering register · 1",exact:true}).waitFor();
 await engineering.getByRole("button",{name:"Edit register Survey risk",exact:true}).click();
 await engineering.getByLabel("Register status",{exact:true}).selectOption("RESOLVED");
 await engineering.getByRole("button",{name:"Save register item",exact:true}).click();
 await engineering.getByText("Outstanding items 0",{exact:false}).waitFor();
 await engineering.getByRole("button",{name:"Add visit",exact:true}).click();
 await engineering.getByLabel("Scheduled visit",{exact:true}).fill("2026-12-20T08:00");
 await engineering.getByLabel("Visit findings",{exact:true}).fill("Survey findings");
 await engineering.getByRole("button",{name:"Add checklist item",exact:true}).click();
 await engineering.getByLabel("Checklist item 1",{exact:true}).fill("Panel");
 await engineering.getByLabel("HTTPS photo references (one per line)",{exact:true}).fill("https://example.com/photo.png");
 await engineering.getByRole("button",{name:"Save site visit",exact:true}).click();
 await engineering.getByRole("heading",{name:"Site visits · 1",exact:true}).waitFor();
 await engineering.getByRole("button",{name:/^Edit visit /}).click();
 await engineering.getByLabel("Visit status",{exact:true}).selectOption("COMPLETED");
 await engineering.getByLabel("Checklist item 1 completed",{exact:true}).check();
 await engineering.getByRole("button",{name:"Save site visit",exact:true}).click();
 await engineering.getByText("Done: Panel",{exact:true}).waitFor();
 await engineering.getByRole("button",{name:"Require technical review",exact:true}).click();
 await engineering.getByRole("button",{name:"Make technical review optional",exact:true}).waitFor();
 await engineering.getByRole("button",{name:"Add deliverable",exact:true}).click();
 await engineering.getByLabel("Deliverable type",{exact:true}).fill("Technical review");
 await engineering.getByLabel("Deliverable title",{exact:true}).fill("Review fixture");
 await engineering.getByRole("button",{name:"Save deliverable",exact:true}).click();
 await engineering.getByRole("heading",{name:"Deliverables · 1",exact:true}).waitFor();
 await engineering.getByRole("button",{name:"Edit deliverable Review fixture",exact:true}).click();
 await engineering.getByLabel("Deliverable status",{exact:true}).selectOption("IN_REVIEW");
 await engineering.getByRole("button",{name:"Save deliverable",exact:true}).click();
 await engineering.getByRole("cell",{name:"IN_REVIEW",exact:true}).waitFor();
 await engineering.getByRole("button",{name:"Edit deliverable Review fixture",exact:true}).click();
 await engineering.getByLabel("Deliverable status",{exact:true}).selectOption("APPROVED");
 await engineering.getByLabel("Deliverable reviewer",{exact:true}).selectOption({index:1});
 await engineering.getByRole("button",{name:"Save deliverable",exact:true}).click();
 await engineering.getByText("Technical review: Required · Signed off",{exact:true}).waitFor();
 await engineering.getByRole("button",{name:"Edit deliverable Review fixture",exact:true}).click();
 await engineering.getByLabel("Deliverable revision",{exact:true}).fill("B");
 await engineering.getByRole("button",{name:"Save deliverable",exact:true}).click();
 await engineering.getByText("Technical review: Required · Not signed off",{exact:true}).waitFor();
 await engineering.getByRole("cell",{name:"DRAFT",exact:true}).waitFor();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  assert.equal(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"Engineering lifecycle drawer overflow at "+width);
 }
 await engineering.getByRole("button",{name:"Add register",exact:true}).click();
 await drawer.getByRole("button",{name:"Overview",exact:true}).click();
 await drawer.getByRole("alert").filter({hasText:"Save or discard engineering brief changes"}).waitFor();
 await engineering.getByRole("button",{name:"Cancel register item",exact:true}).click();
 await drawer.getByRole("button",{name:"Close lead drawer"}).click();
 assert.equal(await page.evaluate(()=>window.plFixture.open("engineer")),true);
 await page.getByRole("button",{name:"First Lead",exact:true}).click();
 await drawer.getByRole("button",{name:"Engineering",exact:true}).click();
 await engineering.getByRole("button",{name:"Add register",exact:true}).waitFor();
 assert.equal(await engineering.getByRole("button",{name:"Make technical review optional",exact:true}).count(),0);
 assert.equal(await engineering.getByRole("button",{name:"Require technical review",exact:true}).count(),0);
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_ENGINEERING_LIFECYCLE_BROWSER_PASS");
 await page.goto("http://127.0.0.1:"+address.port+"/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1&navigation=1");
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("admin")),true);
 await page.getByText("First Lead",{exact:true}).waitFor();
 const side=page.getByRole("navigation",{name:"Registry views"});
 const views=[["Knowledge base","Knowledge base workspace"],["Projects","Projects workspace"],["Dashboards","Dashboards workspace"],["Settings","Settings workspace"]];
 for(const [label,region] of views){
  const navButton=side.getByRole("button",{name:label,exact:true});
  await navButton.click();
  const pane=page.getByRole("region",{name:region,exact:true});
  await pane.waitFor();
  assert.equal(await navButton.getAttribute("aria-current"),"page");
  if(label==="Knowledge base"){
   await pane.getByLabel("Reference lead").selectOption({index:1});
   await pane.getByText("Reference fixture.pdf",{exact:false}).waitFor();
   await pane.getByRole("button",{name:"Upload document",exact:true}).waitFor();
  }
  if(label==="Projects"){
   await pane.getByText("PRJ-001",{exact:true}).waitFor();
   await pane.getByLabel("Project stage").selectOption("po_received");
   await pane.getByText("PRJ-002",{exact:true}).waitFor();
   assert.equal(await pane.getByText("PRJ-001",{exact:true}).count(),0);
  }
  if(label==="Dashboards"){
   await pane.getByRole("region",{name:"Stage distribution"}).waitFor();
   assert.equal(await pane.locator(".pl-kpi-value").first().textContent(),"2");
  }
  if(label==="Settings"){
   await pane.getByRole("region",{name:"Lead stages",exact:true}).waitFor();
   await pane.getByRole("button",{name:"Open Role Configuration",exact:true}).waitFor();
  }
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true,label+" overflow at "+width);
  }
 }
 assert.equal(await page.evaluate(()=>window.plFixture.open("viewer")),true);
 await side.getByRole("button",{name:"Settings",exact:true}).click();
 const settings=page.getByRole("region",{name:"Settings workspace"});
 await settings.getByText("Current role: viewer",{exact:true}).waitFor();
 assert.equal(await settings.getByRole("button",{name:"Open Role Configuration",exact:true}).count(),0);
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_FOUR_SIDEBAR_WORKSPACES_PASS",{views:4,viewports:12,roles:2});
 const sidebarUrl="http://127.0.0.1:"+address.port+"/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1&navigation=1&crmSidebar=1";
 await page.goto(sidebarUrl+"#/project-leads/pipeline");
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("admin")),true);
 const crm=page.locator(".aps-sidebar");
 const appMenu=page.locator(".pl-original-sidebar");
 const click=label=>crm.getByRole("link",{name:label,exact:true}).click();
 const check=async(label,heading=label)=>{
  await page.locator(".pl-original-content > h2").getByText(heading,{exact:true}).waitFor();
  assert.equal((await crm.locator('[aria-current="page"]').textContent()).trim(),label);
 };
 await check("Pipeline");
 assert.equal(await crm.locator("a[data-sidebar-child]").count(),15);
 for(const [label,heading] of [["Home","Home"],["All leads","All leads"],["Clients","Clients"],["Knowledge base","Knowledge base"],
  ["Product catalog","Product catalog"],["Suppliers","Suppliers"],["Supplier RFQs","Supplier RFQs"],["Quotes","Quotation Registry"],
  ["Projects","Projects"],["Dashboards","Dashboards"],["Team directory","Team directory"],["Team workload","Team workload"],
  ["Settings","Settings"],["Role Configuration","Role configuration"],["Pipeline","Pipeline"]]){
  await page.locator("#project-leads-native-host [aria-busy=true]").waitFor({state:"hidden"});
  await click(label);await check(label,heading);
 }
 assert.deepEqual(await crm.locator(".aps-sidebar-child-group-label").allTextContents(),["Workspace","Commercial","Delivery","Insights","People","Administration"]);
 await page.goBack();await check("Role Configuration","Role configuration");
 await page.goForward();await check("Pipeline");
 for(const width of [1440,1024,768,390]){
  await page.setViewportSize({width,height:900});
  await appMenu.waitFor({state:width>=981?"hidden":"visible"});
 }
 await appMenu.getByRole("button",{name:"All leads",exact:true}).click();
 await page.waitForURL(url=>url.hash==="#/project-leads");
 await check("All leads");
 await page.setViewportSize({width:1440,height:900});
 for(const variant of ["sidebar-user-collapsed","folded","searching","group"]){
  await page.evaluate(value=>{
   const shell=document.querySelector(".shell"),rail=shell.querySelector("aside");
   shell.classList.toggle("sidebar-user-collapsed",value==="sidebar-user-collapsed");
   rail.toggleAttribute("data-apps-folded",value==="folded");
   rail.classList.toggle("aps-sidebar-searching",value==="searching");
   rail.querySelector("[data-sidebar-app-toggle]").setAttribute("aria-expanded",String(value!=="group"));
  },variant);
  await appMenu.waitFor({state:"visible"});
 }
 await click("Clients");await check("Clients");
 await page.getByRole("button",{name:"Add client",exact:true}).click();
 const clientForm=page.getByRole("form",{name:"Add client form"});
 await clientForm.getByLabel("Client name",{exact:true}).fill("Do not lose this draft");
 page.once("dialog",prompt=>prompt.dismiss());
 await page.evaluate(()=>{location.hash="#/project-leads/projects";});
 await page.waitForURL(url=>url.hash==="#/project-leads/clients");
 assert.equal(await clientForm.getByLabel("Client name",{exact:true}).inputValue(),"Do not lose this draft");
 await clientForm.getByRole("button",{name:"Cancel",exact:true}).click();
 await click("All leads");await check("All leads");
 await page.getByRole("button",{name:"Add lead",exact:true}).click();
 await page.locator("dialog.pl-lead-drawer[open]").waitFor();
 await page.evaluate(()=>{location.hash="#/project-leads/projects";});
 await page.waitForURL(url=>url.hash==="#/project-leads");
 assert.equal(await page.locator("dialog.pl-lead-drawer[open]").count(),1);
 await page.getByRole("button",{name:"Close lead drawer"}).click();
 assert.equal(await page.evaluate(()=>window.plFixture.calls.filter(c=>/_(?:write|create|update|set|merge|save)_/.test(c.name)).length),0);
 await page.goto(sidebarUrl+"#/project-leads/roles");
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("viewer")),true);
 await check("All leads");
 assert.equal(await crm.getByRole("link",{name:"Role Configuration",exact:true}).count(),0);
 assert.equal(await crm.getByRole("link",{name:"Suppliers",exact:true}).count(),0);
 assert.equal(await crm.getByRole("link",{name:"Supplier RFQs",exact:true}).count(),0);
 assert.equal(await crm.locator("[aria-disabled=true]").getByText("Supplier RFQs",{exact:true}).count(),1);
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_CRM_SIDEBAR_PASS",{views:15,viewports:4,roles:2});
 // Qualify the same drawer markup with the real shared CRM theme styles applied.
 const drawerUrl="http://127.0.0.1:"+address.port+"/frontend/tests/fixtures/project-leads-registry.html?lifecycle=1&engineering=1&crmSidebar=1&drawerUi=1";
 await page.setViewportSize({width:1440,height:844});
 await page.goto(drawerUrl);
 await page.waitForFunction(()=>window.plFixtureReady===true);
 assert.equal(await page.evaluate(()=>window.plFixture.open("admin")),true);
 const recordLink=page.getByRole("button",{name:"First Lead",exact:true});
 await recordLink.focus();
 await page.keyboard.press("Enter");
 await drawer.getByRole("heading",{name:"Lead information",exact:true}).waitFor();
 const assignees=drawer.getByRole("region",{name:"Assignee list",exact:true});
 const filter=drawer.getByRole("searchbox",{name:"Filter assignees",exact:true});
 await filter.fill("Ada");
 await filter.press("Enter");
 assert.equal(await assignees.getByRole("checkbox",{name:"Ada Fixture",exact:true}).count(),1);
 assert.equal(await assignees.getByRole("checkbox",{name:"Fixture Member",exact:true}).count(),0);
 await filter.clear();
 assert.equal(await assignees.getByRole("checkbox",{name:"Fixture Member",exact:true}).isChecked(),true);
 const clients=drawer.getByRole("searchbox",{name:"Client search",exact:true});
 await clients.fill("Fixture");
 await clients.press("Enter");
 await drawer.getByLabel("Client",{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.plFixture.calls.filter(c=>/_(?:write|create|update|set|merge|save|replace)_/.test(c.name)).length),0);
 const scroller=drawer.locator(".pl-drawer-scroll");
 const widths=[1440,1024,768,390,320];
 const shots=process.env.PROJECT_LEADS_DRAWER_SHOTS;
 const visual=[];
 for(const mode of ["light","dark"]){
  await page.evaluate(value=>document.documentElement.setAttribute("data-aps-monday-theme",value),mode);
  for(const width of widths){
   await page.setViewportSize({width,height:844});
   // CP-CRM-FLUID-LAYOUT-01B: this fixture loads the shared CRM stylesheet.
   // Desktop drawers use 72rem (1152px) with a 48px viewport inset;
   // tablets and phones remain full width. Match the dedicated fluid-layout test.
   const rootFontSize=await page.evaluate(()=>parseFloat(getComputedStyle(document.documentElement).fontSize));
   const expectedWidth=width>920?Math.min(72*rootFontSize,width-48):width;
   // Chromium may acknowledge viewport changes before responsive CSS has laid out.
   // Wait for the actual geometry, keeping the exact width contract mandatory.
   await page.waitForFunction(({width,expectedWidth,mode})=>{
    const element=document.querySelector("dialog.pl-lead-drawer[open]");
    return innerWidth===width&&element&&
     Math.abs(element.getBoundingClientRect().width-expectedWidth)<=1&&
     getComputedStyle(element).colorScheme===mode;
   },{width,expectedWidth,mode},{timeout:5000}).catch(async error=>{
    const actual=await drawer.evaluate(element=>({width:element.getBoundingClientRect().width,viewport:innerWidth,scheme:getComputedStyle(element).colorScheme}));
    throw new Error(`Drawer layout did not settle: expected ${expectedWidth}px at ${width}px in ${mode}; actual ${JSON.stringify(actual)}`,{cause:error});
   });
   await scroller.evaluate(element=>{element.scrollTop=0;});
   const m=await drawer.evaluate(element=>{
    const s=element.querySelector(".pl-drawer-scroll");
    const field=element.querySelector('input[aria-label="Lead name"]');
    const chip=element.querySelector(".pl-detail-assignee input");
    const mobile=element.querySelector(".pl-drawer-section-picker");
    const visible=e=>e.getBoundingClientRect().width>0;
    return {
     width:element.getBoundingClientRect().width,area:s.clientWidth,scroll:s.scrollWidth,
     rootFontSize:parseFloat(getComputedStyle(document.documentElement).fontSize),
     field:field.getBoundingClientRect().height,checkbox:chip.getBoundingClientRect().height,
     scheme:getComputedStyle(element).colorScheme,compact:visible(mobile),
     headerY:element.querySelector(".pl-drawer-header").getBoundingClientRect().top
    };
   });
   assert.ok(Math.abs(m.width-expectedWidth)<=1,`drawer width ${m.width} differs from ${expectedWidth} at ${width} in ${mode}`);
   assert.equal(m.rootFontSize,rootFontSize);
   assert.ok(m.scroll<=m.area+1,"drawer content clips at "+width+" in "+mode);
   assert.ok(m.field>=38&&m.field<=48,"lead name must stay one normal-height control");
   assert.ok(m.checkbox>=15&&m.checkbox<=20,"assignee checkbox must not stretch with the row");
   assert.equal(m.scheme,mode);
   assert.equal(m.compact,width<=650);
   if(shots&&[1440,390].includes(width))await page.screenshot({path:shots+"/lead-drawer-"+width+"-"+mode+".png"});
   await scroller.evaluate(element=>{element.scrollTop=element.scrollHeight;});
   const sticky=await drawer.evaluate(element=>({
    headerY:element.querySelector(".pl-drawer-header").getBoundingClientRect().top,
    headerBottom:element.querySelector(".pl-drawer-header").getBoundingClientRect().bottom,
    sectionY:element.querySelector(".pl-drawer-section-bar").getBoundingClientRect().top,
    pos:element.querySelector(".pl-drawer-scroll").scrollTop
   }));
   assert.ok(sticky.pos>0);
   assert.ok(Math.abs(sticky.headerY-m.headerY)<1);
   assert.ok(sticky.sectionY>=sticky.headerBottom-1&&sticky.sectionY<=sticky.headerBottom+26);
   visual.push(mode+":"+width);
  }
 }
 await page.setViewportSize({width:390,height:844});
 const picker=drawer.getByLabel("Lead detail section",{exact:true});
 await picker.selectOption("Engineering");
 await drawer.getByRole("region",{name:"Engineering workspace",exact:true}).waitFor();
 await picker.selectOption("Overview");
 await drawer.getByRole("heading",{name:"Lead information",exact:true}).waitFor();
 await drawer.getByLabel("Lead name",{exact:true}).fill("Local draft should not disappear");
 await picker.selectOption("Engineering");
 await drawer.getByRole("alert").filter({hasText:"Save or reopen the lead before switching sections."}).waitFor();
 assert.equal(await picker.inputValue(),"Overview");
 assert.equal(await drawer.getByLabel("Lead name",{exact:true}).inputValue(),"Local draft should not disappear");
 await page.keyboard.press("Escape");
 await drawer.waitFor({state:"hidden"});
 assert.equal(await recordLink.evaluate(el=>document.activeElement===el),true);
 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_DRAWER_REDESIGN_PASS "+visual.join(" "));
 console.log("PROJECT_LEADS_DISPOSABLE_CHROMIUM_PASS");
}finally{await browser?.close();await server.close();}
