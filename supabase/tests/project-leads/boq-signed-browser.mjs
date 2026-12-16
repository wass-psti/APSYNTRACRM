import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {createServer} from "vite";
import {chromium} from "playwright";
const [authPort,restPort,db]=process.argv.slice(2);
assert.equal(process.env.CI,"true");
assert.match(db,/^pl-boq-\d+-pg$/);
assert.match(authPort,/^\d+$/);assert.match(restPort,/^\d+$/);
const authUrl="http://127.0.0.1:"+authPort,restUrl="http://127.0.0.1:"+restPort;
const workspace="00000000-0000-4000-8000-000000000001",leadId="87000000-0000-4000-8000-000000000002",emptyId="87000000-0000-4000-8000-000000000003";
function psql(query){
 const result=spawnSync("docker",["exec","-i",db,"psql","-X","-qAt","-U","postgres","-v","ON_ERROR_STOP=1"],{input:query,encoding:"utf8"});
 assert.equal(result.status,0,result.stderr);return result.stdout.trim();
}
async function ready(url){
 for(let i=0;i<60;i++){
  try{if((await fetch(url,{signal:AbortSignal.timeout(1000)})).ok)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,500));
 }
 throw Error("Disposable endpoint unavailable: "+url);
}
async function auth(path,body){
 const r=await fetch(authUrl+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 assert.equal(r.status,200,"GoTrue "+path+" failed");
 return r.json();
}
async function signIn(index){
 const email="boq-"+randomBytes(8).toString("hex")+"@example.test",password=randomBytes(24).toString("base64url")+"Aa1!";
 await auth("/signup",{email,password});
 const login=await auth("/token?grant_type=password",{email,password});
 const userId=login.user.id,token=login.access_token;
 assert.match(userId,/^[0-9a-f-]{36}$/);assert.ok(token);
 const projectUserId="20000000-0000-4000-8000-"+String(index).padStart(12,"0");
 psql("BEGIN; INSERT INTO public.profiles(id,status) VALUES ('"+userId+"','active'); INSERT INTO public.workspace_members VALUES ('"+workspace+"','"+userId+"',true); INSERT INTO project_leads.crm_membership VALUES ('"+workspace+"','"+userId+"','"+projectUserId+"',true); COMMIT;");
 return {restUrl,token,userId};
}
async function rpc(account,name,args){
 const response=await fetch(restUrl+"/rpc/"+name,{method:"POST",headers:{"content-type":"application/json",...(account?{authorization:"Bearer "+account.token}:{})},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 return {status:response.status,data:await response.json()};
}
const server=await createServer({configFile:false,logLevel:"error",server:{host:"127.0.0.1",port:0}});
let browser;
try{
 await ready(authUrl+"/health");
 // PostgREST's schema cache is observable through the OpenAPI endpoint.
 await ready(restUrl+"/");
 await server.listen();const url="http://127.0.0.1:"+server.httpServer.address().port+"/frontend/tests/fixtures/project-leads-boq-signed.html";
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const errors=[];
 const fingerprintSql="select md5(coalesce(string_agg(to_jsonb(b)::text,'|' order by id),'')) from project_leads.boq_lines b";
 const before=psql(fingerprintSql);
 const historyBefore=psql("select md5(coalesce(string_agg(to_jsonb(a)::text,'|' order by id),'')) from project_leads.audit_logs a");
 const roles=["admin","sales_estimator","engineer","viewer"];
 const accounts=[];
 for(const [i,role] of roles.entries()){
  const account=await signIn(i+1);accounts.push(account);
  const commercial=i<2,params={p_workspace_id:workspace,p_lead_id:leadId,p_limit:2,p_offset:0};
  const result=await rpc(account,"project_leads_boq_v1",params);
  assert.equal(result.status,200);assert.equal(result.data.actor.role,role);
  assert.equal(result.data.crmUserId,account.userId);
  assert.equal(result.data.lineCount,5);assert.equal(result.data.lines.length,2);
  assert.equal(result.data.totals.sellingTotal,"1026.00");
  assert.equal(Object.hasOwn(result.data.totals,"costTotal"),commercial);
  assert.equal(Object.hasOwn(result.data.lines[0],"buyingPrice"),commercial);
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(url);await page.waitForFunction(()=>window.plBoqFixtureReady===true);
  assert.equal(await page.evaluate(a=>window.plBoqFixture.open(a),account),true);
  await page.getByRole("button",{name:"BOQ populated",exact:true}).click();
  const drawer=page.getByRole("dialog");
  await drawer.getByRole("button",{name:"BOQ",exact:true}).click();
  const boq=drawer.getByRole("region",{name:"BOQ workspace"});
  await boq.getByText("Selling total: 1026.00 PHP",{exact:true}).waitFor();
  assert.equal(await boq.getByRole("columnheader",{name:"Buying price",exact:true}).count(),commercial?1:0);
  assert.equal(await boq.getByRole("button",{name:"Import BOQ",exact:true}).count(),commercial?1:0);
  assert.equal(await boq.getByRole("button",{name:"Clone BOQ",exact:true}).count(),commercial?1:0);
  assert.equal(await boq.getByRole("button",{name:"Commercial configuration",exact:true}).count(),commercial?1:0);
  if(commercial){
   await boq.getByRole("button",{name:"Commercial configuration",exact:true}).click();
   assert.equal(await boq.getByRole("form",{name:"BOQ currency",exact:true}).count(),1);
   assert.equal(await boq.getByRole("form",{name:"FX rate",exact:true}).count(),role==="admin"?1:0);
   assert.equal(await boq.getByRole("form",{name:"Pricing setting",exact:true}).count(),role==="admin"?1:0);
   await boq.getByRole("button",{name:"Close commercial configuration",exact:true}).click();
  }
  await boq.getByRole("button",{name:"Revision history",exact:true}).click();
  await boq.getByRole("button",{name:"View BOQ revision 1",exact:true}).click();
  await boq.getByText("Selling total: 240.00 PHP",{exact:true}).waitFor();
  await boq.getByText("Previous local",{exact:true}).waitFor();
  assert.equal(await boq.getByRole("columnheader",{name:"Buying price",exact:true}).count(),commercial?1:0);
  await boq.getByRole("button",{name:"Refresh BOQ",exact:true}).click();
  await boq.getByText("Selling total: 1026.00 PHP",{exact:true}).waitFor();
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.equal(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"BOQ overflow "+role+" "+width);
  }
  await drawer.getByRole("button",{name:"Close lead drawer",exact:true}).click();
  await page.getByRole("button",{name:"BOQ empty",exact:true}).click();
  await drawer.getByRole("button",{name:"BOQ",exact:true}).click();
  await boq.getByText("No BOQ lines recorded.",{exact:true}).waitFor();
  await boq.getByRole("button",{name:"Revision history",exact:true}).click();
  await boq.getByText("No BOQ revisions recorded.",{exact:true}).waitFor();
  await page.close();
  console.log("PROJECT_LEADS_BOQ_SIGNED_BROWSER_ROLE_PASS",role);
 }
 const params={p_workspace_id:workspace,p_lead_id:leadId};
 const anon=await rpc(null,"project_leads_boq_v1",params);
 assert.ok([401,403,404].includes(anon.status),"Anonymous BOQ unexpectedly available");
 const foreign=await rpc(accounts[0],"project_leads_boq_history_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_revision_id:"87000000-0000-4000-8000-000000000004"});
 assert.equal(foreign.status,404);
 assert.equal(psql(fingerprintSql),before);assert.equal(psql("select md5(coalesce(string_agg(to_jsonb(a)::text,\'|\' order by id),\'\')) from project_leads.audit_logs a"),historyBefore);
 const [admin,sales,engineer,viewer]=accounts;

 const progressTask="a0100000-0000-4000-8000-000000000001";
 psql("INSERT INTO project_leads.tasks(id,\"leadId\",title,\"startDate\",\"dueDate\",\"updatedAt\") VALUES ('"+progressTask+"','"+leadId+"','ACT-01 planned','2026-12-11','2026-12-14',now()),('a0100000-0000-4000-8000-000000000002','"+leadId+"','ACT-01 unscheduled',NULL,NULL,now());");
 psql("INSERT INTO project_leads.stage_history(id,\"leadId\",\"toStageId\",\"changedById\",reason,\"updatedAt\") SELECT gen_random_uuid(),id,\"stageId\",'20000000-0000-4000-8000-000000000001','ACT-01 stage fixture',now() FROM project_leads.leads WHERE id='"+leadId+"';");
 psql("INSERT INTO project_leads.lead_assignment_history(id,\"leadId\",\"userId\",\"assignedById\",action,reason,\"changedAt\",\"updatedAt\") VALUES (gen_random_uuid(),'"+leadId+"','20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','ASSIGNED','ACT-01 assignment fixture',now(),now());");
 psql("INSERT INTO project_leads.calendar_events(id,\"leadId\",type,title,\"startAt\",\"updatedAt\") VALUES (gen_random_uuid(),'"+leadId+"','SITE_VISIT','ACT-01 field calendar','2026-12-15T01:00:00Z',now());");
 const progressRead=(a,section)=>rpc(a,"project_leads_progress_v1",{...params,p_section:section,p_offset:0,p_limit:100});
 const progressWrite=(a,version,status)=>rpc(a,"project_leads_checklist_update_v1",{...params,p_task_id:progressTask,p_expected_version:version,p_status:status});
 const progressRow=async a=>{
  const result=await progressRead(a,"checklist");assert.equal(result.status,200);
  return result.data.items.find(row=>row.id===progressTask);
 };
 assert.equal((await progressRow(admin)).status,"OPEN");
 for(const [index,account] of accounts.entries()){
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(url);await page.waitForFunction(()=>window.plBoqFixtureReady===true);
  assert.equal(await page.evaluate(a=>window.plBoqFixture.open(a),account),true);
  await page.getByRole("button",{name:"BOQ populated",exact:true}).click();
  const drawer=page.getByRole("dialog");
  await drawer.getByRole("button",{name:"Checklist",exact:true}).click();
  const checklist=drawer.getByRole("region",{name:"Checklist workspace"});
  const toggle=checklist.getByRole("checkbox",{name:"Complete ACT-01 planned"});
  await toggle.waitFor();
  assert.equal(await toggle.isEnabled(),index!==3);
  if(index===2){
   await toggle.click();await checklist.getByText("Checklist saved.",{exact:true}).waitFor();
   await page.waitForFunction(()=>document.querySelector('input[aria-label="Complete ACT-01 planned"]')?.checked===true);
   const completed=await progressRow(sales);assert.equal(completed.status,"DONE");assert.ok(completed.completedAt);
   await checklist.getByRole("button",{name:"Refresh Checklist"}).click();
   await toggle.waitFor();assert.equal(await toggle.isChecked(),true);
   await toggle.click();await checklist.getByText("Checklist saved.",{exact:true}).waitFor();
   await page.waitForFunction(()=>document.querySelector('input[aria-label="Complete ACT-01 planned"]')?.checked===false);
   const reopened=await progressRow(admin);assert.equal(reopened.status,"OPEN");assert.equal(reopened.completedAt,null);
   const stale=await progressWrite(sales,completed.version,"DONE");assert.equal(stale.status,409);
  }
  await drawer.getByRole("button",{name:"History",exact:true}).click();
  const history=drawer.getByRole("region",{name:"History workspace"});
  await history.getByText("ACT-01 stage fixture",{exact:true}).waitFor();
  await history.getByText("ACT-01 assignment fixture",{exact:true}).waitFor();
  await drawer.getByRole("button",{name:"Timeline",exact:true}).click();
  const timeline=drawer.getByRole("region",{name:"Timeline workspace"});
  await timeline.getByText("ACT-01 unscheduled · Unscheduled",{exact:true}).waitFor();
  await timeline.getByLabel("Calendar month").fill("2026-12");
  await timeline.getByText("ACT-01 field calendar",{exact:true}).first().waitFor();
  const exportButton=timeline.getByRole("button",{name:"Download calendar (.ics)"});
  assert.equal(await exportButton.count(),index<2?1:0);
  if(index<2){
   const [download]=await Promise.all([page.waitForEvent("download"),exportButton.click()]);
   const ics=await readFile(await download.path(),"utf8");
   assert.match(ics,/DTSTART;VALUE=DATE:20261211\r\nDTEND;VALUE=DATE:20261215/);
   assert.match(ics,/SUMMARY:ACT-01 field calendar/);
  }
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.equal(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"ACT-01 overflow "+roles[index]+" "+width);
  }
  await page.close();
  console.log("PROJECT_LEADS_ACT_01_SIGNED_BROWSER_ROLE_PASS",roles[index]);
 }
 const viewerTask=await progressRow(viewer);
 assert.equal((await progressWrite(viewer,viewerTask.version,"DONE")).status,403);
 assert.equal((await progressRead(engineer,"calendar_export")).status,403);
 assert.equal(psql("select count(*) from project_leads.audit_logs where \"entityId\"='"+progressTask+"' and action='lead.checklist.updated'"),"2");
 // This is the isolated GoTrue/PostgREST fixture database, not production.
 // Restore the pre-ACT-01 fixture so the existing Team workload counts remain independent.
 psql("BEGIN; DELETE FROM project_leads.audit_logs WHERE \"entityId\"='"+progressTask+"' AND action='lead.checklist.updated'; DELETE FROM project_leads.tasks WHERE id IN ('"+progressTask+"','a0100000-0000-4000-8000-000000000002') AND \"leadId\"='"+leadId+"'; DELETE FROM project_leads.stage_history WHERE \"leadId\"='"+leadId+"' AND reason='ACT-01 stage fixture'; DELETE FROM project_leads.lead_assignment_history WHERE \"leadId\"='"+leadId+"' AND reason='ACT-01 assignment fixture'; DELETE FROM project_leads.calendar_events WHERE \"leadId\"='"+leadId+"' AND title='ACT-01 field calendar'; COMMIT;");
 assert.equal(psql("select count(*) from project_leads.tasks where id in ('"+progressTask+"','a0100000-0000-4000-8000-000000000002')"),"0");
 console.log("PROJECT_LEADS_ACT_01_SIGNED_BROWSER_PASS");

 const write=(a,version,op,more={})=>rpc(a,"project_leads_write_boq_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_expected_version:version,p_operation:op,...more});
 const fields={description:"Panel",section:"Controls",modelPartNo:"P1",quantity:"2",unit:"boq-fixture",note:"A",buyingPrice:"100",buyingCurrencyCode:"PHP"};
 // Invalid inputs must not claim a lead revision or create an audit.
 for(const invalid of [{quantity:"0"},{buyingPrice:"-1"},{unit:"unknown-unit"},{buyingCurrencyCode:"BAD"},{quantity:"1.00001"}]){
  const rejected=await write(admin,1,"create",{p_fields:{...fields,...invalid}});
  assert.equal(rejected.status,400,JSON.stringify(rejected.data));
 }
 const created=await write(admin,1,"create",{p_fields:fields});
 assert.equal(created.status,200,JSON.stringify(created.data));assert.equal(created.data.version,2);assert.equal(created.data.totals.sellingTotal,"270.00");
 const line=created.data.lines[0];assert.equal(line.noteFlag,"LOW_INFORMATION");assert.ok(line.priceRecordedAt);
 const historical=created.data.mutation.revisionId;
 const old=await rpc(admin,"project_leads_boq_history_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_revision_id:historical});
 assert.equal(old.status,200);assert.equal(old.data.selected.snapshot.lines[0].description,"Panel");
 assert.equal((await write(viewer,2,"create",{p_fields:fields})).status,403);
 assert.equal((await write(engineer,2,"update",{p_line_id:line.id,p_line_version:1,p_fields:fields})).status,403);
 const {buyingPrice,buyingCurrencyCode,...notes}=fields;
 const edited=await write(engineer,2,"update",{p_line_id:line.id,p_line_version:1,p_fields:{...notes,note:"Checked"}});
 assert.equal(edited.status,200,JSON.stringify(edited.data));assert.equal(edited.data.version,3);assert.equal(edited.data.lines[0].note,"Checked");assert.equal(Object.hasOwn(edited.data.lines[0],"buyingPrice"),false);
 const retainedPrice=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:emptyId});
 assert.equal(retainedPrice.data.lines[0].priceRecordedAt,line.priceRecordedAt);
 assert.equal(retainedPrice.data.lines[0].buyingPrice,"100");
 const engineerHistory=await rpc(engineer,"project_leads_boq_history_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_revision_id:edited.data.mutation.revisionId});
 assert.equal(engineerHistory.status,200);assert.equal(Object.hasOwn(engineerHistory.data.selected.snapshot.lines[0],"buyingPrice"),false);
 assert.equal((await write(admin,2,"archive",{p_line_id:line.id,p_line_version:1})).status,409);
 assert.equal((await write(admin,3,"archive",{p_line_id:line.id,p_line_version:1})).status,409);
 const concurrent=await Promise.all([write(sales,3,"create",{p_fields:{...fields,description:"Second",buyingPrice:"0"}}),write(admin,3,"create",{p_fields:{...fields,description:"Third",buyingPrice:null}})]);
 assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);const second=concurrent.find(x=>x.status===200).data;assert.equal(second.version,4);assert.equal(second.lineCount,2);
 const ids=second.lines.map(x=>x.id).reverse();
 assert.equal((await write(admin,4,"reorder",{p_line_ids:[ids[0],ids[0]]})).status,400);
 const reordered=await write(admin,4,"reorder",{p_line_ids:ids});assert.equal(reordered.status,200,JSON.stringify(reordered.data));assert.deepEqual(reordered.data.lines.map(x=>x.id),ids);
 const target=reordered.data.lines.find(x=>x.id===line.id);
 const changed=await write(sales,5,"update",{p_line_id:line.id,p_line_version:target.version,p_fields:{...fields,description:"Panel revised",buyingPrice:"125"}});
 assert.equal(changed.status,200,JSON.stringify(changed.data));assert.equal(changed.data.lines.find(x=>x.id===line.id).sellingTotal,"337.50");
 const original=await rpc(admin,"project_leads_boq_history_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_revision_id:historical});
 assert.deepEqual(original.data.selected.snapshot,old.data.selected.snapshot);
 const page=await browser.newPage({viewport:{width:390,height:844}});page.on("pageerror",e=>errors.push(e.message));
 await page.goto(url);await page.waitForFunction(()=>window.plBoqFixtureReady===true);await page.evaluate(a=>window.plBoqFixture.open(a),admin);
 await page.getByRole("button",{name:"BOQ empty",exact:true}).click();
 const drawer=page.getByRole("dialog");await drawer.getByRole("button",{name:"BOQ",exact:true}).click();
 const boq=drawer.getByRole("region",{name:"BOQ workspace"});await boq.getByText("Panel revised",{exact:true}).waitFor();
 await boq.getByRole("button",{name:"Add BOQ line",exact:true}).click();
 const form=boq.getByRole("form",{name:"BOQ line editor"});await form.getByLabel("Description",{exact:true}).fill("Browser added");
 await form.getByLabel("Unit",{exact:true}).selectOption("boq-fixture");await form.getByLabel("Section",{exact:true}).fill("Browser section");await form.getByRole("button",{name:"Save BOQ line"}).click();
 await boq.getByText("Browser added",{exact:true}).waitFor();await boq.getByText("Section: Browser section",{exact:true}).waitFor();
 await boq.getByRole("button",{name:"Edit Browser added",exact:true}).click();await form.getByLabel("Note",{exact:true}).fill("Browser revised");await form.getByRole("button",{name:"Save BOQ line"}).click();
 await boq.getByText("Browser revised",{exact:true}).waitFor();
 await boq.getByRole("button",{name:"Move up Browser added",exact:true}).click();
 await boq.getByText("Current lead version 9",{exact:false}).waitFor();
 await boq.getByRole("button",{name:"Archive Browser added",exact:true}).click();await boq.getByRole("button",{name:"Confirm archive",exact:true}).click();
 await boq.getByText("Browser added",{exact:true}).waitFor({state:"detached"});
 for(const width of [390,768,1440]){await page.setViewportSize({width,height:844});assert.equal(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);}
 await boq.getByRole("button",{name:"Revision history",exact:true}).click();await boq.getByRole("button",{name:"View BOQ revision 10",exact:true}).waitFor();
 await page.close();
 assert.equal(psql("select count(*) from project_leads.audit_logs where \"entityId\"='"+emptyId+"' and action='boq.revision'"),"9");
 assert.equal(psql("select count(*) from project_leads.boq_lines where \"leadId\"='"+emptyId+"' and \"archivedAt\" is not null"),"1");
 console.log("PROJECT_LEADS_BOQ_SIGNED_MUTATION_BROWSER_PASS");

 // Reopen a genuine Engineer browser to confirm note-only editing controls.
 const ordinary=await browser.newPage({viewport:{width:390,height:844}});
 ordinary.on("pageerror",e=>errors.push(e.message));
 await ordinary.goto(url);await ordinary.waitForFunction(()=>window.plBoqFixtureReady===true);await ordinary.evaluate(a=>window.plBoqFixture.open(a),engineer);
 await ordinary.getByRole("button",{name:"BOQ empty",exact:true}).click();const od=ordinary.getByRole("dialog");
 await od.getByRole("button",{name:"BOQ",exact:true}).click();const ob=od.getByRole("region",{name:"BOQ workspace"});
 await ob.getByRole("button",{name:"Edit Panel revised",exact:true}).click();const of=ob.getByRole("form",{name:"BOQ line editor"});
 assert.equal(await of.getByLabel("Description",{exact:true}).isDisabled(),true);assert.equal(await of.getByLabel("Quantity",{exact:true}).isDisabled(),true);
 assert.equal(await of.getByLabel("Buying price",{exact:true}).count(),0);assert.equal(await ob.getByRole("button",{name:"Add BOQ line",exact:true}).count(),0);
 await of.getByLabel("Note",{exact:true}).fill("Engineer browser note");await of.getByRole("button",{name:"Save BOQ line"}).click();
 await ob.getByText("Engineer browser note",{exact:true}).waitFor();await ordinary.close();
 console.log("PROJECT_LEADS_BOQ_ENGINEER_NOTE_BROWSER_PASS");
 // B3: genuine signed operations on the original populated disposable fixture.
 const commercialWrite=(a,op,fields,version=null)=>rpc(a,"project_leads_write_boq_commercial_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_operation:op,p_fields:fields,p_expected_version:version});
 const day=new Date().toISOString().slice(0,10);
 const rate={fromCurrencyCode:"EUR",toCurrencyCode:"PHP",rate:"112",effectiveDate:day,source:"Disposable FX acceptance"};
 const initial=await rpc(admin,"project_leads_boq_history_v1",{...params,p_revision_id:"87000000-0000-4000-8000-000000000004"});
 assert.equal(initial.status,200);
 assert.equal((await commercialWrite(engineer,"currency",{currencyCode:"USD"},1)).status,403);
 assert.equal((await commercialWrite(viewer,"currency",{currencyCode:"USD"},1)).status,403);
 assert.equal((await commercialWrite(sales,"fx",rate)).status,403);
 assert.equal((await commercialWrite(sales,"configuration",{key:"markup_pct",value:"50",effectiveDate:day})).status,403);
 const currency=await commercialWrite(sales,"currency",{currencyCode:"USD"},1);
 assert.equal(currency.status,200,JSON.stringify(currency.data));assert.equal(currency.data.version,2);
 assert.equal(currency.data.totals.sellingTotal,"18.32");assert.equal(currency.data.totals.missingFx,1);
 assert.equal(Object.hasOwn(currency.data,"commercialRegistry"),false);
 assert.equal((await commercialWrite(admin,"currency",{currencyCode:"PHP"},1)).status,409);
 const fx=await commercialWrite(admin,"fx",rate);assert.equal(fx.status,200,JSON.stringify(fx.data));
 assert.equal(fx.data.totals.sellingTotal,"21.02");assert.equal(fx.data.version,2);assert.equal(fx.data.totals.missingFx,0);
 assert.equal((await commercialWrite(admin,"fx",rate)).status,409);
 const direct=await commercialWrite(admin,"fx",{...rate,toCurrencyCode:"USD",rate:"3"});
 assert.equal(direct.status,200,JSON.stringify(direct.data));assert.equal(direct.data.totals.sellingTotal,"22.37");
 const futureDay=new Date(Date.now()+86400000*2).toISOString().slice(0,10);
 const simultaneous=await Promise.all([commercialWrite(admin,"fx",{...rate,effectiveDate:futureDay}),commercialWrite(admin,"fx",{...rate,effectiveDate:futureDay})]);
 assert.deepEqual(simultaneous.map(x=>x.status).sort(),[200,409]);
 const configPage=await browser.newPage({viewport:{width:390,height:844}});configPage.on("pageerror",e=>errors.push(e.message));
 await configPage.goto(url);await configPage.waitForFunction(()=>window.plBoqFixtureReady===true);await configPage.evaluate(a=>window.plBoqFixture.open(a),admin);
 await configPage.getByRole("button",{name:"BOQ populated",exact:true}).click();
 const cd=configPage.getByRole("dialog");await cd.getByRole("button",{name:"BOQ",exact:true}).click();
 const cb=cd.getByRole("region",{name:"BOQ workspace"});await cb.getByText("Selling total: 22.37 USD",{exact:true}).waitFor();
 await cb.getByRole("button",{name:"Commercial configuration",exact:true}).click();
 const settings=cb.getByRole("form",{name:"Pricing setting"});
 await settings.getByLabel("Setting value",{exact:true}).fill("50");
 await settings.getByRole("button",{name:"Save Pricing setting",exact:true}).click();
 await cb.getByText("Selling total: 24.86 USD",{exact:true}).waitFor();
 await settings.getByLabel("Pricing setting",{exact:true}).selectOption("boq_stale_price_days");
 await settings.getByLabel("Setting value",{exact:true}).fill("1");
 await settings.getByRole("button",{name:"Save Pricing setting",exact:true}).click();
 await cb.getByText("Currency: USD · Markup: 50% · Price validity: 1 days",{exact:true}).waitFor();
 for(const width of [390,768,1440]){await configPage.setViewportSize({width,height:844});assert.equal(await cd.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"Commercial configuration overflow "+width);}
 const beforeGlobal=await rpc(admin,"project_leads_boq_history_v1",{...params,p_revision_id:currency.data.commercialMutation.id});
 assert.equal(beforeGlobal.status,200);assert.equal(beforeGlobal.data.selected.snapshot.totals.sellingTotal,"18.32");
 const unchanged=await rpc(admin,"project_leads_boq_history_v1",{...params,p_revision_id:"87000000-0000-4000-8000-000000000004"});
 assert.deepEqual(unchanged.data.selected.snapshot,initial.data.selected.snapshot);
 const currencyForm=cb.getByRole("form",{name:"BOQ currency",exact:true});
 await currencyForm.getByLabel("Quote currency",{exact:true}).selectOption("PHP");
 await currencyForm.getByRole("button",{name:"Save BOQ currency",exact:true}).click();
 await cb.getByText("Selling total: 1308.00 PHP",{exact:true}).waitFor();
 const fxForm=cb.getByRole("form",{name:"FX rate",exact:true});
 await fxForm.getByLabel("From currency",{exact:true}).selectOption("USD");
 await fxForm.getByLabel("To currency",{exact:true}).selectOption("PHP");
 await fxForm.getByLabel("Exchange rate",{exact:true}).fill("60");
 await fxForm.getByLabel("Rate source",{exact:true}).fill("Signed browser fixture");
 await fxForm.getByRole("button",{name:"Save FX rate",exact:true}).click();
 await cb.getByText("Selling total: 1368.00 PHP",{exact:true}).waitFor();
 await cb.getByRole("button",{name:"Close commercial configuration",exact:true}).click();
 await cb.getByRole("button",{name:"Refresh BOQ",exact:true}).click();
 await cb.getByText("Selling total: 1368.00 PHP",{exact:true}).waitFor();
 await configPage.close();
 console.log("PROJECT_LEADS_BOQ_COMMERCIAL_SIGNED_BROWSER_PASS");

 // B4: signed preview/import and clone against the disposable target.
 const beforeBulk=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:emptyId});
 const bulkVersion=beforeBulk.data.version;
 const bulkCount=beforeBulk.data.lineCount;
 const paste={p_text:"Item\tQty\tUnit\nBulk panel\t2\tboq-fixture",p_mapping:{description:0,quantity:1,unit:2},p_has_header:true};
 const bulkPreview=(a)=>rpc(a,"project_leads_boq_import_preview_v1",{p_workspace_id:workspace,p_lead_id:emptyId,...paste});
 const bulkWrite=(a,v,op,fields)=>rpc(a,"project_leads_write_boq_bulk_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_expected_version:v,p_operation:op,...fields});
 assert.equal((await bulkPreview(engineer)).status,403);assert.equal((await bulkPreview(viewer)).status,403);
 assert.equal((await bulkPreview(sales)).data.count,1);
 assert.equal((await bulkWrite(viewer,bulkVersion,"import",paste)).status,403);
 assert.equal((await bulkWrite(engineer,bulkVersion,"clone",{p_source_lead_id:leadId,p_include_prices:true})).status,403);
 const bulkPage=await browser.newPage({viewport:{width:390,height:844}});bulkPage.on("pageerror",e=>errors.push(e.message));
 await bulkPage.goto(url);await bulkPage.waitForFunction(()=>window.plBoqFixtureReady===true);await bulkPage.evaluate(a=>window.plBoqFixture.open(a),admin);
 await bulkPage.getByRole("button",{name:"BOQ empty",exact:true}).click();
 const bd=bulkPage.getByRole("dialog");await bd.getByRole("button",{name:"BOQ",exact:true}).click();
 const bw=bd.getByRole("region",{name:"BOQ workspace"});
 await bw.getByRole("button",{name:"Import BOQ",exact:true}).click();
 const imp=bw.getByRole("region",{name:"BOQ import"});
 await imp.getByLabel("Spreadsheet cells",{exact:true}).fill(paste.p_text);
 await imp.getByLabel("Map Description",{exact:true}).selectOption("0");
 await imp.getByLabel("Map Quantity",{exact:true}).selectOption("1");
 await imp.getByLabel("Map Unit",{exact:true}).selectOption("2");
 await imp.getByRole("button",{name:"Preview import",exact:true}).click();
 await imp.getByText("1 validated rows",{exact:true}).waitFor();
 for(const width of [390,768,1440]){await bulkPage.setViewportSize({width,height:844});assert.equal(await bd.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"Import overflow "+width);}
 await imp.getByRole("button",{name:"Import 1 BOQ lines",exact:true}).click();
 await imp.waitFor({state:"detached"});await bw.getByText("Bulk panel",{exact:true}).waitFor();
 assert.equal((await bulkWrite(admin,bulkVersion,"import",paste)).status,409);
 await bw.getByRole("button",{name:"Clone BOQ",exact:true}).click();
 const clone=bw.getByRole("region",{name:"BOQ clone"});
 await clone.getByLabel("Source lead",{exact:true}).selectOption(leadId);
 await clone.getByRole("button",{name:"Clone BOQ lines",exact:true}).click();
 await bw.getByText("BOQ lines · "+(bulkCount+6),{exact:true}).waitFor();
 await bw.getByRole("button",{name:"Clone BOQ",exact:true}).click();
 await clone.getByLabel("Source lead",{exact:true}).selectOption(leadId);
 await clone.getByLabel("Include buying prices",{exact:true}).check();
 for(const width of [390,768,1440]){await bulkPage.setViewportSize({width,height:844});assert.equal(await bd.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"Clone overflow "+width);}
 await clone.getByRole("button",{name:"Clone BOQ lines",exact:true}).click();
 await bw.getByText("BOQ lines · "+(bulkCount+11),{exact:true}).waitFor();
 const currentBulk=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:emptyId});
 assert.equal(currentBulk.data.version,bulkVersion+3);assert.equal(currentBulk.data.lineCount,bulkCount+11);
 const sourceBulk=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:leadId});
 assert.equal(currentBulk.data.lines[bulkCount+6].priceRecordedAt,sourceBulk.data.lines[0].priceRecordedAt);
 assert.notEqual(currentBulk.data.lines[bulkCount+6].id,sourceBulk.data.lines[0].id);
 const concurrentBulk=await Promise.all([bulkWrite(sales,bulkVersion+3,"import",paste),bulkWrite(admin,bulkVersion+3,"import",paste)]);
 assert.deepEqual(concurrentBulk.map(x=>x.status).sort(),[200,409]);
 const committed=concurrentBulk.find(x=>x.status===200).data;assert.equal(committed.lineCount,bulkCount+12);assert.equal(committed.version,bulkVersion+4);
 const last=await rpc(admin,"project_leads_boq_history_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_revision_id:committed.bulkMutation.revisionId});
 assert.equal(last.status,200);assert.equal(last.data.selected.snapshot.lineCount,bulkCount+12);
 await bulkPage.close();
 console.log("PROJECT_LEADS_BOQ_BULK_SIGNED_BROWSER_PASS");

 // Catalog acceptance: four signed roles and actual catalog-to-BOQ browser flow.
 const catalogWrite=(account,op,fields,id=null,version=null)=>rpc(account,"project_leads_catalog_write_v1",{p_workspace_id:workspace,p_operation:op,p_id:id,p_expected_version:version,p_fields:fields});
 const supplierResult=await catalogWrite(admin,"supplier.create",{name:"Signed supplier",brands:["Signed"],status:"active"});
 assert.equal(supplierResult.status,200,JSON.stringify(supplierResult.data));const supplierId=supplierResult.data.record.id;
 const catalogProduct={partNo:"SIGNED-PLC",description:"Signed catalog panel",brand:"Signed",unit:"boq-fixture",defaultSupplierId:supplierId,listBuyingPrice:"100",currencyCode:"PHP"};
 const productResult=await catalogWrite(sales,"product.create",catalogProduct);
 assert.equal(productResult.status,200,JSON.stringify(productResult.data));const productId=productResult.data.record.id;
 for(const account of [admin,sales,engineer,viewer]){
  const result=await rpc(account,"project_leads_catalog_v1",{p_workspace_id:workspace,p_kind:"products",p_query:"SIGNED-PLC"});
  assert.equal(result.status,200);assert.equal(result.data.count,1);assert.equal(Object.hasOwn(result.data.items[0],"listBuyingPrice"),account===admin||account===sales);
 }
 assert.equal((await catalogWrite(viewer,"product.create",catalogProduct)).status,403);
 assert.equal((await rpc(engineer,"project_leads_catalog_v1",{p_workspace_id:workspace,p_kind:"suppliers"})).status,403);
 const priceResult=await catalogWrite(sales,"supplierProduct.save",{productId,lastPrice:"95",currencyCode:"PHP"},supplierId,1);assert.equal(priceResult.status,200,JSON.stringify(priceResult.data));
 const catalogPage=await browser.newPage({viewport:{width:1440,height:900}});catalogPage.on("pageerror",e=>errors.push(e.message));
 await catalogPage.goto(url);await catalogPage.waitForFunction(()=>window.plBoqFixtureReady===true);await catalogPage.evaluate(a=>window.plBoqFixture.open(a),admin);
 const homeBefore=psql("select md5(concat((select jsonb_agg(to_jsonb(x) order by id) from project_leads.leads x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.clients x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.audit_logs x)))");
 const homeLeads=await rpc(admin,"project_leads_registry_v1",{p_workspace_id:workspace,p_limit:25});
 const homeClients=await rpc(admin,"project_leads_clients_v1",{p_workspace_id:workspace,p_limit:25});
 assert.equal(homeLeads.status,200);assert.equal(homeClients.status,200);
 await catalogPage.getByRole("navigation",{name:"Registry views"}).getByRole("button",{name:"Home",exact:true}).click();
 const home=catalogPage.getByRole("region",{name:"Project Leads home",exact:true});
 await home.getByRole("region",{name:"Home workspace summary"}).waitFor();
 assert.deepEqual(await home.locator(".pl-kpi-value").allTextContents(),[homeLeads.data.items.length,homeLeads.data.items.filter(row=>row.stage?.key==="engineering").length,homeLeads.data.items.filter(row=>row.stage?.key==="quoted").length,homeLeads.data.items.filter(row=>row.stage?.key==="stuck").length,homeClients.data.items.length].map(String));
 for(const width of [390,768,1440]){await catalogPage.setViewportSize({width,height:844});assert.ok(await home.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Home overflow "+width);}
 await home.getByRole("button",{name:"Refresh home",exact:true}).click();
 await home.getByRole("region",{name:"Home workspace summary"}).waitFor();
 assert.equal(psql("select md5(concat((select jsonb_agg(to_jsonb(x) order by id) from project_leads.leads x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.clients x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.audit_logs x)))"),homeBefore);
 console.log("PROJECT_LEADS_HOME_SIGNED_PASS",JSON.stringify({leads:homeLeads.data.items.length,clients:homeClients.data.items.length,viewports:3}));
 // NAV-01B: create explicit disposable assignment and task fixtures; no production records.
 const teamUser="20000000-0000-4000-8000-000000000003";
 psql("UPDATE project_leads.users SET \"jobTitle\"='Controls engineer',\"disciplineTags\"=ARRAY['PLC'] WHERE id='"+teamUser+"'; INSERT INTO project_leads.lead_assignees(id,\"leadId\",\"userId\",\"updatedAt\") VALUES('91000000-0000-4000-8000-000000000001','"+leadId+"','"+teamUser+"',now()); INSERT INTO project_leads.tasks(id,\"leadId\",title,\"assignedToId\",status,\"updatedAt\") VALUES('91000000-0000-4000-8000-000000000002','"+leadId+"','Assigned controls task','"+teamUser+"','OPEN',now()),('91000000-0000-4000-8000-000000000003','"+leadId+"','Unassigned controls task',NULL,'OPEN',now()),('91000000-0000-4000-8000-000000000004','"+leadId+"','Completed controls task','"+teamUser+"','DONE',now());");
 const teamFingerprint=()=>psql("select md5(concat((select jsonb_agg(to_jsonb(x) order by id) from project_leads.users x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.lead_assignees x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.tasks x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.leads x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.audit_logs x)))");
 const teamBefore=teamFingerprint();
 const teamArgs={p_workspace_id:workspace,p_limit:25,p_offset:0,p_query:"",p_discipline:""};
 for(const account of accounts){
  const team=await rpc(account,"project_leads_team_v1",teamArgs);assert.equal(team.status,200,JSON.stringify(team.data));
  assert.equal(team.data.summary.activeUsers,4);assert.equal(team.data.summary.openLeadAssignments,1);
  assert.equal(team.data.summary.assignedTasks,1);assert.equal(team.data.summary.unassignedTasks,1);
  const member=team.data.items.find(x=>x.id===teamUser);assert.equal(member.openLeadCount,1);assert.equal(member.outstandingTaskCount,1);
  assert.equal(member.leads[0].id,leadId);assert.equal(member.tasks[0].title,"Assigned controls task");
  assert.equal(team.data.unassigned[0].title,"Unassigned controls task");
 }
 const teamNav=catalogPage.getByRole("navigation",{name:"Registry views"});
 await teamNav.getByRole("button",{name:"Team directory",exact:true}).click();
 const directory=catalogPage.getByRole("region",{name:"Team directory workspace"});
 await directory.getByText("Controls engineer",{exact:true}).waitFor();
 await directory.getByLabel("Discipline",{exact:true}).selectOption("PLC");
 await directory.getByText("1 matching active team members",{exact:true}).waitFor();
 await directory.getByLabel("Search team",{exact:true}).fill("no matching user");
 await directory.getByRole("button",{name:"Search",exact:true}).click();
 await directory.getByText("No team members found.",{exact:true}).waitFor();
 await teamNav.getByRole("button",{name:"Team workload",exact:true}).click();
 const workload=catalogPage.getByRole("region",{name:"Team workload workspace"});
 await workload.getByText(/Unassigned outstanding tasks: 1/).waitFor();
 await workload.getByText(/Assigned controls task/).waitFor();
 await workload.getByText(/Unassigned controls task/).waitFor();
 for(const width of [390,768,1440]){await catalogPage.setViewportSize({width,height:844});assert.ok(await workload.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Team overflow "+width);}
 await workload.getByRole("button",{name:"Refresh team",exact:true}).click();
 await workload.getByText(/Unassigned outstanding tasks: 1/).waitFor();
 await workload.getByRole("region",{name:"Team members"}).getByRole("button",{name:/BOQ populated/}).first().click();
 await catalogPage.getByRole("dialog").getByRole("button",{name:"Close lead drawer",exact:true}).click();
 assert.equal(teamFingerprint(),teamBefore);
 console.log("PROJECT_LEADS_TEAM_SIGNED_PASS",JSON.stringify({roles:4,users:4,assignments:1,assigned:1,unassigned:1,viewports:3}));
 await catalogPage.getByRole("button",{name:"Product catalog",exact:true}).click();
 const catalogWorkspace=catalogPage.getByRole("region",{name:"Product catalog workspace"});
 await catalogWorkspace.getByText("SIGNED-PLC",{exact:true}).waitFor();
 await catalogPage.getByRole("button",{name:"Suppliers",exact:true}).click();
 const supplierWorkspace=catalogPage.getByRole("region",{name:"Supplier workspace"});
 await supplierWorkspace.getByRole("button",{name:"Signed supplier",exact:true}).click();
 await supplierWorkspace.getByRole("button",{name:"Price history SIGNED-PLC",exact:true}).click();
 await supplierWorkspace.getByRole("region",{name:"Supplier price history"}).getByText("95 PHP",{exact:true}).waitFor();
 for(const width of [390,768,1440]){await catalogPage.setViewportSize({width,height:844});assert.ok(await supplierWorkspace.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Supplier overflow "+width);}
 await catalogPage.getByRole("button",{name:"All leads",exact:true}).click();
 await catalogPage.getByRole("button",{name:"BOQ empty",exact:true}).click();
 const catalogDrawer=catalogPage.getByRole("dialog");await catalogDrawer.getByRole("button",{name:"BOQ",exact:true}).click();
 const catalogBoq=catalogDrawer.getByRole("region",{name:"BOQ workspace"});
 const catalogBefore=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:emptyId});
 await catalogBoq.getByRole("button",{name:"Add catalog product",exact:true}).click();
 const catalogPicker=catalogBoq.getByRole("region",{name:"Catalog BOQ picker"});
 await catalogPicker.getByLabel("Catalog product",{exact:true}).selectOption(productId);
 await catalogPicker.getByLabel("Include catalog list price",{exact:true}).check();
 await catalogPicker.getByRole("button",{name:"Add selected product",exact:true}).click();
 await catalogBoq.getByText("BOQ lines · "+(catalogBefore.data.lineCount+1),{exact:true}).waitFor();
 const catalogAfter=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:emptyId,p_limit:100});
 assert.equal(catalogAfter.data.version,catalogBefore.data.version+1);
 const addedCatalog=catalogAfter.data.lines.at(-1);assert.equal(addedCatalog.catalogProductId,productId);assert.equal(addedCatalog.supplierId,supplierId);assert.equal(addedCatalog.priceRecordedAt,null);assert.equal(addedCatalog.buyingPrice,"100");
 await catalogPage.close();
 console.log("PROJECT_LEADS_CATALOG_SIGNED_BROWSER_PASS");

 // RFQ M3: real signed UI against the exact inactive M2 SQL candidate.
 const secondSupplier=await catalogWrite(admin,"supplier.create",{name:"RFQ second supplier",brands:[],status:"active"});
 assert.equal(secondSupplier.status,200);
 const rfqBefore=psql(fingerprintSql);
 const rfqPage=await browser.newPage({viewport:{width:1440,height:900}});rfqPage.on("pageerror",e=>errors.push(e.message));
 await rfqPage.goto(url);await rfqPage.waitForFunction(()=>window.plBoqFixtureReady===true);await rfqPage.evaluate(a=>window.plBoqFixture.open(a),admin);
 await rfqPage.getByRole("button",{name:"Supplier RFQs",exact:true}).click();
 const rw=rfqPage.getByRole("region",{name:"Supplier RFQ workspace"});
 await rw.getByText("No RFQs found.",{exact:true}).waitFor();
 await rw.getByRole("button",{name:"New RFQ",exact:true}).click();
 const editor=rw.getByRole("form",{name:"Create RFQ drafts"});
 await editor.getByLabel("RFQ lead",{exact:true}).selectOption(leadId);
 await editor.getByLabel("Signed supplier",{exact:true}).check();
 await editor.getByLabel("RFQ second supplier",{exact:true}).check();
 await editor.getByRole("checkbox",{name:/^Local ·/}).check();
 await editor.getByRole("checkbox",{name:/^Pending ·/}).check();
 await editor.getByLabel("Reply due date",{exact:true}).fill("2020-01-01");
 await editor.getByLabel("Requested currency",{exact:true}).selectOption("USD");
 await editor.getByLabel("RFQ notes",{exact:true}).fill("Browser RFQ");
 for(const width of [390,768,1440]){await rfqPage.setViewportSize({width,height:844});assert.ok(await rw.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"RFQ editor overflow "+width);}
 await editor.getByRole("button",{name:"Create RFQs",exact:true}).evaluate(button=>{button.click();button.click();});
 await rw.getByText("2 RFQ draft(s) saved.",{exact:true}).waitFor();
 const rfqList=await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_lead_id:leadId});
 assert.equal(rfqList.status,200);assert.equal(rfqList.data.count,2);
 const first=rfqList.data.items.find(row=>row.supplierId===supplierId);
 await rw.getByRole("button",{name:first.rfqNo,exact:true}).click();
 const detail=rw.getByRole("region",{name:"RFQ detail"});
 await detail.getByText("Browser RFQ",{exact:true}).waitFor();
 await detail.getByRole("button",{name:"Edit RFQ draft",exact:true}).click();
 const edit=rw.getByRole("form",{name:"Edit RFQ draft"});
 await edit.getByRole("checkbox",{name:/^Pending ·/}).uncheck();
 await edit.getByLabel("RFQ notes",{exact:true}).fill("Revised RFQ");
 await edit.getByRole("button",{name:"Save RFQ draft",exact:true}).click();
 await detail.getByText("Revised RFQ",{exact:true}).waitFor();
 await detail.getByText("DRAFT · Revision 2",{exact:true}).waitFor();
 await detail.getByRole("button",{name:"Mark manually issued",exact:true}).click();
 await detail.getByText("SENT · Revision 3 · Overdue",{exact:true}).waitFor();
 await detail.getByText("Manually issued",{exact:true}).waitFor();
 const secondPage=await browser.newPage({viewport:{width:390,height:844}});secondPage.on("pageerror",e=>errors.push(e.message));
 await secondPage.goto(url);await secondPage.waitForFunction(()=>window.plBoqFixtureReady===true);await secondPage.evaluate(a=>window.plBoqFixture.open(a),sales);
 await secondPage.getByRole("button",{name:"Supplier RFQs",exact:true}).click();
 await secondPage.getByRole("button",{name:first.rfqNo,exact:true}).click();
 const otherDetail=secondPage.getByRole("region",{name:"RFQ detail"});
 await otherDetail.getByText("Revised RFQ",{exact:true}).waitFor();
 await otherDetail.getByText("SENT · Revision 3 · Overdue",{exact:true}).waitFor();
 secondPage.once("dialog",dialog=>dialog.accept());
 await otherDetail.getByRole("button",{name:"Cancel RFQ",exact:true}).click();
 await otherDetail.getByText("CANCELLED · Revision 4",{exact:true}).waitFor();
 // The first signed session still holds the previous revision. A stale mutation must fail.
 rfqPage.once("dialog",dialog=>dialog.accept());
 await detail.getByRole("button",{name:"Cancel RFQ",exact:true}).click();
 await rw.getByRole("alert").filter({hasText:"RFQ version or lifecycle changed"}).waitFor();
 await detail.getByRole("button",{name:"Refresh RFQ detail",exact:true}).click();
 await detail.getByText("CANCELLED · Revision 4",{exact:true}).waitFor();
 await rfqPage.reload();await rfqPage.waitForFunction(()=>window.plBoqFixtureReady===true);await rfqPage.evaluate(a=>window.plBoqFixture.open(a),admin);
 await rfqPage.getByRole("button",{name:"Supplier RFQs",exact:true}).click();await rfqPage.getByRole("button",{name:first.rfqNo,exact:true}).click();
 await detail.getByText("CANCELLED · Revision 4",{exact:true}).waitFor();
 assert.equal(await detail.getByText("Draft saved",{exact:true}).count(),2);
 assert.equal(await detail.getByRole("region",{name:"RFQ source items"}).getByRole("row").count(),2);
 for(const width of [390,768,1440]){await rfqPage.setViewportSize({width,height:844});assert.ok(await rw.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"RFQ detail overflow "+width);}
 // Simulate a lost response after the real transaction commits; reconcile by reloading.
 await detail.getByRole("button",{name:"Back to RFQs",exact:true}).click();
 await rw.getByRole("button",{name:"New RFQ",exact:true}).click();
 await editor.getByLabel("RFQ lead",{exact:true}).selectOption(leadId);
 await editor.getByLabel("Signed supplier",{exact:true}).check();
 await editor.getByRole("checkbox",{name:/^Local ·/}).check();
 await editor.getByLabel("RFQ notes",{exact:true}).fill("Lost response fixture");
 let lost=0;
 await rfqPage.route("**/rpc/project_leads_rfq_write_v1",async route=>{
  if(route.request().method()!=="POST")return route.continue();
  const response=await route.fetch();assert.equal(response.status(),200);lost++;await route.abort();
 });
 await editor.getByRole("button",{name:"Create RFQs",exact:true}).click();
 await editor.getByText(/Save not confirmed/).waitFor();
 assert.equal(await editor.getByRole("button",{name:"Create RFQs",exact:true}).isDisabled(),true);
 await rfqPage.unroute("**/rpc/project_leads_rfq_write_v1");
 await editor.getByRole("button",{name:"Close RFQ editor",exact:true}).click();
 await rw.getByText("3 RFQs",{exact:true}).waitFor();
 assert.equal(lost,1);
 const recovered=await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_lead_id:leadId});
 assert.equal(recovered.data.count,3);
 // Exercise real pagination with 27 durable, disposable RFQs, not mocked pages.
 const currentSource=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:leadId});
 assert.equal(currentSource.status,200);
 for(let i=0;i<12;i++){
  const batch=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"create",p_lead_id:leadId,p_lead_version:currentSource.data.version,p_supplier_ids:[supplierId,secondSupplier.data.record.id],p_line_ids:[currentSource.data.lines[0].id],p_request_id:crypto.randomUUID(),p_notes:"Disposable pagination "+i});
  assert.equal(batch.status,200,JSON.stringify(batch.data));assert.equal(batch.data.records.length,2);
 }
 const ordered=await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_limit:100});
 assert.equal(ordered.status,200);assert.equal(ordered.data.count,27);
 const numbers=ordered.data.items.map(row=>row.rfqNo);
 assert.equal(new Set(numbers).size,27);
 const table=rw.getByRole("region",{name:"RFQ registry"});
 const previous=rw.getByRole("button",{name:"Previous RFQs",exact:true});
 const next=rw.getByRole("button",{name:"Next RFQs",exact:true});
 await rw.getByRole("button",{name:"Refresh RFQs",exact:true}).click();
 await rw.getByText("27 RFQs",{exact:true}).waitFor();
 assert.deepEqual(await table.getByRole("button").allTextContents(),numbers.slice(0,25));
 assert.equal(await previous.isDisabled(),true);assert.equal(await next.isEnabled(),true);
 await next.click();await table.getByRole("button",{name:numbers[25],exact:true}).waitFor();
 assert.deepEqual(await table.getByRole("button").allTextContents(),numbers.slice(25));
 assert.equal(await next.isDisabled(),true);assert.equal(await previous.isEnabled(),true);
 await previous.click();await table.getByRole("button",{name:numbers[0],exact:true}).waitFor();
 assert.deepEqual(await table.getByRole("button").allTextContents(),numbers.slice(0,25));
 assert.equal(await previous.isDisabled(),true);
 // Reload must return to the canonical first page and retain every RFQ.
 await rfqPage.reload();await rfqPage.waitForFunction(()=>window.plBoqFixtureReady===true);await rfqPage.evaluate(a=>window.plBoqFixture.open(a),admin);
 await rfqPage.getByRole("button",{name:"Supplier RFQs",exact:true}).click();
 await table.getByRole("button",{name:numbers[0],exact:true}).waitFor();
 assert.deepEqual(await table.getByRole("button").allTextContents(),numbers.slice(0,25));
 console.log("PROJECT_LEADS_RFQ_M3_PAGINATION_PASS",27,25,2);
 // M4.1 uses the actual signed repository adapter in a browser, not a mocked reply.
 const draftReply=ordered.data.items.find(row=>row.supplierId===secondSupplier.data.record.id&&row.status==="DRAFT"&&row.replyDueDate!==null);
 assert.ok(draftReply,"Existing two-line draft for supplier response");
 const issuedReply=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"issue",p_lead_id:leadId,p_id:draftReply.id,p_expected_version:draftReply.version});
 assert.equal(issuedReply.status,200,JSON.stringify(issuedReply.data));
 const replySource=issuedReply.data.records[0];assert.equal(replySource.lines.length,2);
 const replyInput={leadId,id:replySource.id,version:replySource.version,lines:replySource.lines.map((line,index)=>({id:line.id,version:line.version,quotedPrice:index===0?"99999999999999.9999":"0",quotedCurrencyCode:index===0?"USD":"PHP",quotedLeadTimeDays:index===0?3650:0,supplierNote:index===0?"Signed supplier reply":null}))};
 const signedReply=await secondPage.evaluate(async({account,workspace,input})=>{
  const {createProjectLeadsRepository}=await import("/frontend/apps/ProjectLeads/native-repository.js");
  const repository=createProjectLeadsRepository({auth:{isSignedIn:true,userId:account.userId},workspaceId:workspace,api:{async rpc(name,args){
   const response=await fetch(account.restUrl+"/rpc/"+name,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+account.token},body:JSON.stringify(args)});
   const data=await response.json();if(!response.ok)throw Object.assign(Error(data.message),{code:data.code});return data;
  }}});
  return repository.saveRfqReply(input);
 },{account:sales,workspace,input:replyInput});
 assert.equal(signedReply.crmUserId,sales.userId);assert.equal(signedReply.record.version,replySource.version+1);
 for(const patch of replyInput.lines){
  const line=signedReply.record.lines.find(row=>row.id===patch.id);
  assert.equal(line.quotedPrice,patch.quotedPrice);assert.equal(line.version,patch.version+1);
 }
 const adminRead=await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id});
 assert.equal(adminRead.status,200);assert.deepEqual(adminRead.data.record,signedReply.record);
 const staleReply={p_workspace_id:workspace,p_lead_id:leadId,p_id:replySource.id,p_expected_version:replyInput.version,p_lines:replyInput.lines};
 assert.equal((await rpc(admin,"project_leads_rfq_reply_v1",staleReply)).status,409);
 assert.equal((await rpc(engineer,"project_leads_rfq_reply_v1",{...staleReply,p_expected_version:signedReply.record.version})).status,403);
 assert.deepEqual((await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record,signedReply.record);
 console.log("PROJECT_LEADS_RFQ_M4_SIGNED_REPLY_PASS");
 // M4.2: exercise the real React editor through both signed accounts.
 async function openReplyDetail(page,account,finalized=false){
  await page.reload();await page.waitForFunction(()=>window.plBoqFixtureReady===true);await page.evaluate(a=>window.plBoqFixture.open(a),account);
  await page.getByRole("button",{name:"Supplier RFQs",exact:true}).click();
  const workspaceView=page.getByRole("region",{name:"Supplier RFQ workspace"});
  await workspaceView.getByText("27 RFQs",{exact:true}).waitFor();
  const target=workspaceView.getByRole("button",{name:replySource.rfqNo,exact:true});
  if(!await target.count())await workspaceView.getByRole("button",{name:"Next RFQs",exact:true}).click();
  await target.click();
  if(finalized)await workspaceView.getByRole("region",{name:"Supplier quotation lines"}).waitFor();
  else await workspaceView.getByRole("button",{name:"Edit supplier reply",exact:true}).waitFor();
  return workspaceView;
 }
 const av=await openReplyDetail(rfqPage,admin),sv=await openReplyDetail(secondPage,sales);
 await av.getByRole("button",{name:"Edit supplier reply",exact:true}).click();
 await sv.getByRole("button",{name:"Edit supplier reply",exact:true}).click();
 const af=av.getByRole("form",{name:"Edit supplier reply"}),sf=sv.getByRole("form",{name:"Edit supplier reply"});
 const priceLabel="Item 1 — Quoted unit price",noteLabel="Item 1 — Supplier note",daysLabel="Item 2 — Supplier lead time (days)";
 await af.getByLabel(priceLabel,{exact:true}).fill("1.23456");
 await af.getByRole("button",{name:"Save supplier reply",exact:true}).click();
 await af.getByRole("alert").filter({hasText:"4 fractional digits"}).waitFor();
 assert.equal((await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record.version,signedReply.record.version);
 await af.getByLabel(priceLabel,{exact:true}).fill("1234.5678");
 await af.getByLabel(noteLabel,{exact:true}).fill("");
 await af.getByLabel(daysLabel,{exact:true}).fill("15");
 for(const width of [390,768,1440]){
  await rfqPage.setViewportSize({width,height:844});
  assert.ok(await af.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Reply editor overflow "+width);
 }
 await af.getByRole("button",{name:"Save supplier reply",exact:true}).evaluate(el=>{el.click();el.click();});
 await av.getByText("Supplier reply saved.",{exact:true}).waitFor();
 const accepted=(await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record;
 assert.equal(accepted.version,signedReply.record.version+1);
 assert.equal(accepted.lines[0].quotedPrice,"1234.5678");assert.equal(accepted.lines[0].supplierNote,null);
 assert.equal(accepted.lines[1].quotedLeadTimeDays,15);
 assert.equal(accepted.lines[0].quotedCurrencyCode,signedReply.record.lines[0].quotedCurrencyCode);
 await av.getByRole("region",{name:"Supplier reply history"}).getByText("Quotation revision "+accepted.version,{exact:false}).click();
 await av.getByRole("region",{name:"Supplier reply history"}).getByText(/1234.5678/).waitFor();
 // A second editor opened at the prior revision cannot overwrite the committed reply.
 await sf.getByLabel(noteLabel,{exact:true}).fill("stale reply");
 await sf.getByRole("button",{name:"Save supplier reply",exact:true}).click();
 await sf.getByText(/RFQ has changed/).waitFor();
 assert.equal(await sf.getByRole("button",{name:"Save supplier reply",exact:true}).isDisabled(),true);
 await sf.getByRole("button",{name:"Reload RFQ detail",exact:true}).click();
 await sv.getByRole("button",{name:"Edit supplier reply",exact:true}).click();
 await sf.getByLabel(noteLabel,{exact:true}).fill("Recovered response");
 let replyLost=0;
 await secondPage.route("**/rpc/project_leads_rfq_reply_v1",async route=>{
  const payload=route.request().postDataJSON();
  if(!payload.p_lines?.length)return route.continue();
  const response=await route.fetch();assert.equal(response.status(),200);replyLost++;await route.abort();
 });
 await sf.getByRole("button",{name:"Save supplier reply",exact:true}).click();
 await sf.getByText(/Save not confirmed/).waitFor();
 assert.equal(await sf.getByRole("button",{name:"Save supplier reply",exact:true}).isDisabled(),true);
 await secondPage.unroute("**/rpc/project_leads_rfq_reply_v1");
 await sf.getByRole("button",{name:"Reload RFQ detail",exact:true}).click();
 await sv.getByRole("region",{name:"Supplier quotation lines"}).getByText("Recovered response",{exact:true}).waitFor();
 assert.equal(replyLost,1);
 const reconciled=(await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record;
 assert.equal(reconciled.version,accepted.version+1);
 await openReplyDetail(rfqPage,admin);
 await av.getByRole("region",{name:"Supplier quotation lines"}).getByText("Recovered response",{exact:true}).waitFor();
 assert.equal((await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record.version,reconciled.version);
 console.log("PROJECT_LEADS_RFQ_M4_REACT_REPLY_PASS");
 // M4.3: read-only clipboard preview on the actual signed React RFQ detail.
 await av.getByRole("button",{name:"Preview quotation import",exact:true}).click();
 const previewForm=av.getByRole("form",{name:"Quotation import preview"});
 const pasted=previewForm.getByLabel("Quotation spreadsheet",{exact:true});
 const validate=previewForm.getByRole("button",{name:"Validate quotation preview",exact:true});
 const previewRows=previewForm.getByRole("region",{name:"Quotation preview rows"});
 const quotationFingerprint=()=>psql("select md5(concat((select jsonb_agg(to_jsonb(x) order by id)::text from project_leads.rfqs x),(select jsonb_agg(to_jsonb(x) order by id)::text from project_leads.rfq_lines x),(select jsonb_agg(to_jsonb(x) order by id)::text from project_leads.audit_logs x),(select jsonb_agg(to_jsonb(x) order by id)::text from project_leads.boq_lines x)))");
 const previewBefore=quotationFingerprint();
 let previewWrites=0;
 await rfqPage.route("**/rpc/project_leads_rfq*write*",async route=>{previewWrites++;await route.abort();});
 await rfqPage.route("**/rpc/project_leads_rfq_reply_v1",async route=>{previewWrites++;await route.abort();});
 const [previewA,previewB]=reconciled.lines;
 const header="id\tprice\tcurrency\tdays\tnote\n";
 await pasted.fill(header+previewA.id+"\t99999999999999.9999\tUSD\t0\t\"New supplier note\"\n"+previewB.id+"\t0\tPHP\t\t");
 await previewForm.getByLabel("Map Supplier lead time (days)",{exact:true}).selectOption("3");
 await previewForm.getByLabel("Map Supplier note",{exact:true}).selectOption("4");
 await validate.click();
 await previewForm.getByText("2 of 2 rows valid. No quotation saved.",{exact:true}).waitFor();
 await previewRows.getByText("99999999999999.9999",{exact:true}).waitFor();
 assert.equal(quotationFingerprint(),previewBefore);
 for(const width of [390,768,1440]){
  await rfqPage.setViewportSize({width,height:844});
  assert.ok(await previewForm.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Quotation preview overflow "+width);
 }
 await pasted.fill(header+previewA.id+"\t1.23456\tZZZ\t3651\tbad\n"+previewA.id+"\t-1\t\t1.5\tbad\n"+crypto.randomUUID()+"\t2\tUSD\t1\tforeign");
 await validate.click();
 await previewForm.getByText("0 of 3 rows valid. No quotation saved.",{exact:true}).waitFor();
 await previewRows.getByText(/Duplicate RFQ line.*Invalid quoted price precision.*Unknown or inactive quotation currency/).waitFor();
 await previewRows.getByText(/Unknown or foreign RFQ line/).waitFor();
 assert.equal(quotationFingerprint(),previewBefore);
 // A separate signed writer advances the header; preview must not silently rebase.
 const changedReply=await rpc(sales,"project_leads_rfq_reply_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:replySource.id,p_expected_version:reconciled.version,p_lines:[{id:previewA.id,version:previewA.version,supplierNote:"New external revision"}]});
 assert.equal(changedReply.status,200);
 const changedFingerprint=quotationFingerprint();
 await pasted.fill(header+previewA.id+"\t1.2345\tUSD\t0\tnew note");
 await validate.click();
 await previewForm.getByText("0 of 1 rows valid. No quotation saved.",{exact:true}).waitFor();
 await previewForm.getByRole("alert").filter({hasText:"RFQ revision changed"}).waitFor();
 assert.equal(quotationFingerprint(),changedFingerprint);assert.equal(previewWrites,0);
 await rfqPage.unroute("**/rpc/project_leads_rfq*write*");await rfqPage.unroute("**/rpc/project_leads_rfq_reply_v1");
 console.log("PROJECT_LEADS_RFQ_M4_IMPORT_PREVIEW_PASS");
 // M4.4 imports reuse the actual reply transaction. Preview and explicit confirmation remain separate.
 async function openImport(){
  await openReplyDetail(rfqPage,admin);
  await av.getByRole("button",{name:"Preview quotation import",exact:true}).click();
 }
 const confirmImport=previewForm.getByRole("checkbox",{name:"Confirm quotation import",exact:true});
 const importButton=previewForm.getByRole("button",{name:"Import validated quotation",exact:true});
 async function prepareImport(rows){
  await pasted.fill(header+rows);
  await previewForm.getByLabel("Map Supplier lead time (days)",{exact:true}).selectOption("3");
  await previewForm.getByLabel("Map Supplier note",{exact:true}).selectOption("4");
  await validate.click();
  await previewForm.getByText("2 of 2 rows valid. No quotation saved.",{exact:true}).waitFor();
 }
 await openImport();
 const currentImport=changedReply.data.record;
 const [importA,importB]=currentImport.lines;
 const validRows=importA.id+"\t99999999999999.9999\tUSD\t0\tImported A\n"+importB.id+"\t0\tPHP\t\tImported B";
 await prepareImport(validRows);
 assert.equal(await importButton.isDisabled(),true);
 const beforeImport=quotationFingerprint();
 await confirmImport.check();
 assert.equal(quotationFingerprint(),beforeImport);
 // Inject a failure on the second row at the database, not at the HTTP client.
 psql("CREATE FUNCTION project_leads.fixture_import_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.\"supplierNote\"='Imported B' THEN RAISE EXCEPTION 'Injected import rollback' USING ERRCODE='23514'; END IF; RETURN NEW; END $$; CREATE TRIGGER fixture_import_failure BEFORE UPDATE ON project_leads.rfq_lines FOR EACH ROW EXECUTE FUNCTION project_leads.fixture_import_failure();");
 await importButton.click();
 await previewForm.getByRole("alert").filter({hasText:"Injected import rollback"}).waitFor();
 assert.equal(quotationFingerprint(),beforeImport);
 psql("DROP TRIGGER fixture_import_failure ON project_leads.rfq_lines; DROP FUNCTION project_leads.fixture_import_failure();");
 await prepareImport(validRows);
 // Inactivate a currency after preview. The complete batch must be rejected before writing.
 psql("UPDATE project_leads.currencies SET \"isActive\"=false WHERE code='USD';");
 await confirmImport.check();await importButton.click();
 await previewForm.getByRole("alert").filter({hasText:"validation changed"}).waitFor();
 assert.equal(quotationFingerprint(),beforeImport);
 psql("UPDATE project_leads.currencies SET \"isActive\"=true WHERE code='USD';");
 await prepareImport(validRows);await confirmImport.check();
 let commits=0;
 await rfqPage.route("**/rpc/project_leads_rfq_reply_v1",async route=>{if(route.request().postDataJSON().p_lines?.length)commits++;await route.continue();});
 await importButton.evaluate(el=>{el.click();el.click();});
 await av.getByRole("region",{name:"Quotation import receipt"}).getByText(/Quotation import saved. Revision/).waitFor();
 assert.equal(commits,1);
 const imported=(await rpc(sales,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record;
 assert.equal(imported.version,currentImport.version+1);assert.equal(imported.status,"SENT");
 assert.equal(imported.lines.find(line=>line.id===importA.id).quotedPrice,"99999999999999.9999");
 assert.equal(imported.lines.find(line=>line.id===importB.id).quotedPrice,"0");
 assert.equal(imported.lines.find(line=>line.id===importB.id).quotedLeadTimeDays,null);
 assert.equal(imported.history.filter(event=>event.action==="rfq.reply.saved").length,currentImport.history.filter(event=>event.action==="rfq.reply.saved").length+1);
 await av.getByRole("button",{name:"View imported quotation",exact:true}).click();
 await av.getByRole("region",{name:"Supplier quotation lines"}).getByText("Imported A",{exact:true}).waitFor();
 await rfqPage.unroute("**/rpc/project_leads_rfq_reply_v1");
 // A stale confirmed preview cannot rebase onto an external edit.
 await openImport();await prepareImport(validRows);await confirmImport.check();
 const ext=await rpc(sales,"project_leads_rfq_reply_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:replySource.id,p_expected_version:imported.version,p_lines:[{id:importA.id,version:imported.lines.find(line=>line.id===importA.id).version,supplierNote:"External import race"}]});
 assert.equal(ext.status,200);const afterExternal=quotationFingerprint();
 await importButton.click();await previewForm.getByText(/RFQ has changed/).waitFor();
 assert.equal(quotationFingerprint(),afterExternal);
 // Lost response after actual commit must freeze import until signed readback.
 await previewForm.getByRole("button",{name:"Reload RFQ detail",exact:true}).click();
 await openImport();await prepareImport(validRows);await confirmImport.check();
 let lostImports=0;
 await rfqPage.route("**/rpc/project_leads_rfq_reply_v1",async route=>{
  if(!route.request().postDataJSON().p_lines?.length)return route.continue();
  const response=await route.fetch();assert.equal(response.status(),200);lostImports++;await route.abort();
 });
 await importButton.click();await previewForm.getByText(/Import not confirmed/).waitFor();
 assert.equal(await importButton.count(),0);
 await rfqPage.unroute("**/rpc/project_leads_rfq_reply_v1");
 await previewForm.getByRole("button",{name:"Reload RFQ detail",exact:true}).click();
 await av.getByRole("region",{name:"Supplier quotation lines"}).getByText("Imported A",{exact:true}).waitFor();
 const afterLost=(await rpc(sales,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record;
 assert.equal(lostImports,1);assert.equal(afterLost.version,ext.data.record.version+1);
 await openReplyDetail(rfqPage,admin);
 await av.getByRole("region",{name:"Supplier quotation lines"}).getByText("Imported A",{exact:true}).waitFor();
 assert.equal(psql(fingerprintSql),rfqBefore);
 console.log("PROJECT_LEADS_RFQ_M4_ATOMIC_IMPORT_PASS");
 // M4.5: actual signed downloads from the existing native RFQ detail.
 const documentBefore=quotationFingerprint();
 await av.getByRole("button",{name:"Preview RFQ request document",exact:true}).click();
 const documentView=av.getByRole("region",{name:"RFQ request document preview"});
 await documentView.getByRole("article",{name:"Supplier request snapshot"}).waitFor();
 const sourceItems=documentView.getByRole("region",{name:"RFQ document items"});
 for(const line of afterLost.lines)await sourceItems.getByText(line.id,{exact:true}).waitFor();
 async function downloaded(label){
  const pending=rfqPage.waitForEvent("download");await documentView.getByRole("button",{name:label,exact:true}).click();
  const item=await pending;assert.equal(await item.failure(),null);return {name:item.suggestedFilename(),bytes:await readFile(await item.path())};
 }
 const csv=await downloaded("Download quotation response CSV");
 const tsv=await downloaded("Download quotation response TSV");
 const pdf=await downloaded("Download RFQ request PDF");
 assert.equal(csv.name,afterLost.rfqNo+"-r"+afterLost.version+"-response.csv");
 assert.equal(tsv.name,afterLost.rfqNo+"-r"+afterLost.version+"-response.tsv");
 assert.equal(pdf.name,afterLost.rfqNo+"-r"+afterLost.version+"-request.pdf");
 assert.match(pdf.bytes.subarray(0,8).toString(),/^%PDF-/);
 // Parse actual downloaded PDF bytes using the already-pinned PDF.js library in Chromium.
 const pdfText=await rfqPage.evaluate(async bytes=>{
  const pdfjs=await import("/node_modules/pdfjs-dist/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc="/node_modules/pdfjs-dist/build/pdf.worker.mjs";
  const task=pdfjs.getDocument({data:new Uint8Array(bytes),useWasm:false,useSystemFonts:false,disableFontFace:true});
  try{
   const doc=await task.promise;const chunks=[];
   for(let page=1;page<=doc.numPages;page++){
    const text=await (await doc.getPage(page)).getTextContent();chunks.push(text.items.map(item=>item.str??"").join(" "));
   }
   return chunks.join(" ").replace(/\s+/g,"");
  }finally{await task.destroy();}
 },Array.from(pdf.bytes));
 for(const value of [afterLost.rfqNo,afterLost.supplier.name,afterLost.lead.leadNo,afterLost.replyDueDate,...afterLost.lines.flatMap(line=>[line.id,line.quantity])].filter(Boolean))
  assert.ok(pdfText.includes(String(value).replace(/\s+/g,"")),"PDF missing "+value);
 assert.ok(!pdfText.includes("ImportedA"),"Existing supplier reply leaked into request");
 const {parseBoqClipboard}=await import("../../../frontend/apps/ProjectLeads/boq-clipboard.js");
 const rows=parseBoqClipboard(tsv.bytes.toString());
 assert.equal(rows.length,afterLost.lines.length+1);
 for(const [index,line] of afterLost.lines.entries()){
  assert.equal(rows[index+1][0],line.id);assert.equal(rows[index+1][2],line.quantity);assert.deepEqual(rows[index+1].slice(5),["","","",""]);
  assert.ok(csv.bytes.toString().includes(line.id));
 }
 assert.equal(quotationFingerprint(),documentBefore);
 await documentView.getByRole("button",{name:"Close RFQ request document",exact:true}).click();
 await av.getByRole("button",{name:"Preview quotation import",exact:true}).click();
 rows.slice(1).forEach(row=>row.splice(5,4,"123.4567","USD","0","Template test"));
 await pasted.fill(rows.map(row=>row.map(value=>'"'+value.replace(/"/g,'""')+'"').join("\t")).join("\n"));
 await previewForm.getByLabel("Map Quoted unit price",{exact:true}).selectOption("5");
 await previewForm.getByLabel("Map Quotation currency",{exact:true}).selectOption("6");
 await previewForm.getByLabel("Map Supplier lead time (days)",{exact:true}).selectOption("7");
 await previewForm.getByLabel("Map Supplier note",{exact:true}).selectOption("8");
 await validate.click();
 await previewForm.getByText("2 of 2 rows valid. No quotation saved.",{exact:true}).waitFor();
 assert.equal(quotationFingerprint(),documentBefore);
 console.log("PROJECT_LEADS_RFQ_M4_REQUEST_DOCUMENT_PASS");
 // Explicit finalization: invalid readiness, stale version, rollback, one mutation and reload.
 await previewForm.getByRole("button",{name:"Close quotation preview",exact:true}).click();
 await av.getByRole("region",{name:"Supplier quotation lines"}).waitFor();
 const latest=(await rpc(admin,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record;
 const finalizeArgs={p_workspace_id:workspace,p_lead_id:leadId,p_id:replySource.id,p_expected_version:latest.version};
 const beforeFinal=quotationFingerprint();
 assert.equal((await rpc(sales,"project_leads_rfq_finalize_v1",{...finalizeArgs,p_expected_version:latest.version-1})).status,409);
 assert.equal(quotationFingerprint(),beforeFinal);
 // Deactivate all priced currencies; readiness must fail without mutation.
 const codes=[...new Set(latest.lines.map(line=>line.quotedCurrencyCode).filter(Boolean))];
 assert.ok(codes.every(code=>/^[A-Z]{3}$/.test(code)));
 psql("UPDATE project_leads.currencies SET \"isActive\"=false WHERE code IN ("+codes.map(code=>"'"+code+"'").join(",")+");");
 assert.equal((await rpc(sales,"project_leads_rfq_finalize_v1",finalizeArgs)).status,400);
 assert.equal(quotationFingerprint(),beforeFinal);
 psql("UPDATE project_leads.currencies SET \"isActive\"=true WHERE code IN ("+codes.map(code=>"'"+code+"'").join(",")+");");
 // Fail after the status UPDATE, during the audit INSERT; both must roll back.
 psql("CREATE FUNCTION project_leads.fixture_finalize_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='rfq.replied' THEN RAISE EXCEPTION 'Injected finalization audit failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fixture_finalize_failure BEFORE INSERT ON project_leads.audit_logs FOR EACH ROW EXECUTE FUNCTION project_leads.fixture_finalize_failure();");
 try{
  const rejected=await rpc(sales,"project_leads_rfq_finalize_v1",finalizeArgs);
  assert.ok(rejected.status>=400);assert.equal(quotationFingerprint(),beforeFinal);
 }finally{psql("DROP TRIGGER fixture_finalize_failure ON project_leads.audit_logs; DROP FUNCTION project_leads.fixture_finalize_failure();");}
 // Clear a line through the genuine reply RPC to demonstrate partial responses.
 const clear=latest.lines.find(line=>line.quotedPrice!=="0");assert.ok(clear);
 const partial=await rpc(sales,"project_leads_rfq_reply_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:replySource.id,p_expected_version:latest.version,p_lines:[{id:clear.id,version:clear.version,quotedPrice:null,quotedCurrencyCode:null}]});
 assert.equal(partial.status,200);
 const source=partial.data.record;
 assert.ok(source.lines.some(line=>line.quotedPrice==="0"));assert.ok(source.lines.some(line=>line.quotedPrice===null));
 await openReplyDetail(rfqPage,admin);
 const finalizeButton=av.getByRole("button",{name:"Finalize supplier response",exact:true});
 await finalizeButton.waitFor();
 rfqPage.once("dialog",dialog=>dialog.dismiss());
 await finalizeButton.click();
 assert.equal((await rpc(sales,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record.status,"SENT");
 let finalWrites=0;
 await rfqPage.route("**/rpc/project_leads_rfq_finalize_v1",async route=>{
  if(route.request().postDataJSON().p_expected_version===null)return route.continue();
  finalWrites++;const response=await route.fetch();assert.equal(response.status(),200);await route.abort();
 });
 rfqPage.once("dialog",dialog=>dialog.accept());
 await finalizeButton.click();
 await av.getByText(/Finalization response not confirmed. Current RFQ state: REPLIED/).waitFor();
 assert.equal(finalWrites,1);await rfqPage.unroute("**/rpc/project_leads_rfq_finalize_v1");
 const completed=(await rpc(sales,"project_leads_rfq_v1",{p_workspace_id:workspace,p_id:replySource.id})).data.record;
 assert.equal(completed.status,"REPLIED");assert.equal(completed.version,source.version+1);assert.ok(completed.replyReceivedAt);
 assert.deepEqual(completed.lines,source.lines);assert.deepEqual(completed.sourceVersions,source.sourceVersions);
 assert.equal(completed.history.filter(event=>event.action==="rfq.replied").length,1);
 assert.equal(completed.history.find(event=>event.action==="rfq.replied").diff.quotedLineCount,1);
 const afterFinal=quotationFingerprint();
 assert.equal((await rpc(sales,"project_leads_rfq_finalize_v1",{...finalizeArgs,p_expected_version:completed.version})).status,409);
 assert.equal(quotationFingerprint(),afterFinal);
 await openReplyDetail(rfqPage,admin,true);
 await av.getByText("REPLIED · Revision "+completed.version,{exact:true}).waitFor();
 assert.equal(await finalizeButton.count(),0);
 assert.equal(psql(fingerprintSql),rfqBefore);
 console.log("PROJECT_LEADS_RFQ_M4_FINALIZATION_PASS");
 // M5.1: three genuine finalized suppliers, one common BOQ set, and exact signed readback.
 const compareSource=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:leadId});
 assert.equal(compareSource.status,200);
 const compareLines=["Local","Imported"].map(description=>compareSource.data.lines.find(row=>row.description===description)?.id);
 assert.ok(compareLines.every(Boolean));
 assert.equal(compareLines.length,2);
 const thirdSupplier=await catalogWrite(admin,"supplier.create",{name:"RFQ comparison third supplier",brands:[],status:"active"});
 assert.equal(thirdSupplier.status,200);
 const compareDrafts=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"create",p_lead_id:leadId,p_lead_version:compareSource.data.version,p_supplier_ids:[supplierId,secondSupplier.data.record.id,thirdSupplier.data.record.id],p_line_ids:compareLines,p_reply_due_date:futureDay,p_request_id:crypto.randomUUID()});
 assert.equal(compareDrafts.status,200,JSON.stringify(compareDrafts.data));assert.equal(compareDrafts.data.records.length,3);
 const compareIds=[];
 for(const draft of compareDrafts.data.records){
  const issue=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"issue",p_lead_id:leadId,p_id:draft.id,p_expected_version:draft.version});
  assert.equal(issue.status,200,JSON.stringify(issue.data));
  const issued=issue.data.records[0],partial=draft.supplierId===thirdSupplier.data.record.id;
  const lines=issued.lines.filter(line=>!partial||line.boqLineId===compareLines[0]).map(line=>({id:line.id,version:line.version,quotedPrice:partial?"2.5":line.boqLineId===compareLines[0]?"0":"1250.1234",quotedCurrencyCode:partial?"SGD":"USD",quotedLeadTimeDays:0}));
  const reply=await rpc(sales,"project_leads_rfq_reply_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:draft.id,p_expected_version:issued.version,p_lines:lines});
  assert.equal(reply.status,200,JSON.stringify(reply.data));
  const finalized=await rpc(sales,"project_leads_rfq_finalize_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:draft.id,p_expected_version:reply.data.record.version});
  assert.equal(finalized.status,200,JSON.stringify(finalized.data));compareIds.push(draft.id);
 }
 const compareFingerprint=()=>psql("select md5(concat((select jsonb_agg(to_jsonb(x) order by id) from project_leads.rfqs x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.rfq_lines x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.boq_lines x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.leads x),(select jsonb_agg(to_jsonb(x) order by id) from project_leads.audit_logs x)))");
 const compareBefore=compareFingerprint();
 const compared=await secondPage.evaluate(async({account,workspace,input})=>{
  const {createProjectLeadsRepository}=await import("/frontend/apps/ProjectLeads/native-repository.js");
  const repository=createProjectLeadsRepository({auth:{isSignedIn:true,userId:account.userId},workspaceId:workspace,api:{async rpc(name,args){
   const response=await fetch(account.restUrl+"/rpc/"+name,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+account.token},body:JSON.stringify(args)});
   const data=await response.json();if(!response.ok)throw Object.assign(Error(data.message),{code:data.code});return data;
  }}});
  return repository.compareRfqs(input);
 },{account:sales,workspace,input:{leadId,rfqIds:compareIds,lineIds:compareLines}});
 const complete=compared.quotations.filter(row=>row.completeTotal!==null);
 assert.equal(complete.length,2);assert.equal(complete[0].completeTotal,complete[1].completeTotal);assert.ok(complete.every(row=>row.lowestComplete));
 assert.ok(complete.every(row=>row.lines.some(line=>line.quotedPrice==="0"&&line.lowest)));
 assert.equal(compared.currencyCode,"PHP");
 assert.ok(complete.every(row=>row.lines.some(line=>line.quotedPrice==="1250.1234"&&line.normalizedUnitPrice==="75007.40"&&line.exactNormalizedUnitPrice==="75007.404"&&line.normalizedTotal==="75007.40"&&line.quantity==="1")));
 assert.ok(complete.every(row=>row.completeTotal==="75007.40"&&row.exactCompleteTotal==="75007.404"));
 const partialQuote=compared.quotations.find(row=>row.supplierId===thirdSupplier.data.record.id);
 assert.equal(partialQuote.completeTotal,null);assert.equal(partialQuote.lowestComplete,false);
 assert.deepEqual(partialQuote.lines.map(line=>line.state).sort(),["INCOMPLETE","MISSING_FX"]);
 const missingOffer=partialQuote.lines.find(line=>line.quotedCurrencyCode==="SGD");
 assert.equal(missingOffer.quotedPrice,"2.5");assert.equal(missingOffer.quantity,"2");assert.equal(missingOffer.normalizedTotal,null);
 const compareArgs={p_workspace_id:workspace,p_lead_id:leadId,p_rfq_ids:compareIds,p_line_ids:compareLines};
 const adminComparison=await rpc(admin,"project_leads_rfq_compare_v1",compareArgs);
 assert.equal(adminComparison.status,200);assert.deepEqual(adminComparison.data.quotations,compared.quotations);
 assert.equal((await rpc(engineer,"project_leads_rfq_compare_v1",compareArgs)).status,403);
 assert.equal((await rpc(admin,"project_leads_rfq_compare_v1",{...compareArgs,p_line_ids:[compareLines[0],compareLines[0]]})).status,400);
 assert.equal(compareFingerprint(),compareBefore);
 console.log("PROJECT_LEADS_RFQ_M5_COMPARISON_SIGNED_PASS",JSON.stringify({suppliers:3,lines:2,complete:2,missingFx:1,incomplete:1,tied:2}));
 // M5.2: real signed React comparison, including exact ties, missing FX, and common BOQ quantities.
 await rfqPage.reload();await rfqPage.waitForFunction(()=>window.plBoqFixtureReady===true);await rfqPage.evaluate(a=>window.plBoqFixture.open(a),admin);
 await rfqPage.getByRole("button",{name:"Supplier RFQs",exact:true}).click();
 await rfqPage.getByRole("button",{name:"Compare quotations",exact:true}).click();
 const comparisonView=rfqPage.getByRole("region",{name:"Supplier quotation comparison",exact:true});
 await comparisonView.getByLabel("Comparison lead",{exact:true}).selectOption(leadId);
 const runComparison=comparisonView.getByRole("button",{name:"Run quotation comparison"});
 assert.equal(await runComparison.isDisabled(),true);
 for(const row of compareDrafts.data.records)await comparisonView.getByLabel("Compare RFQ "+row.rfqNo,{exact:true}).check();
 for(const id of compareLines){
  const description=compareSource.data.lines.find(row=>row.id===id).description;
  await comparisonView.getByLabel("Compare BOQ "+description+" · "+id,{exact:true}).check();
 }
 await runComparison.click();
 const matrix=comparisonView.getByRole("table",{name:"Side-by-side supplier quotation comparison"});
 await matrix.waitFor();
 assert.equal(await matrix.getByText("Lowest complete total (tie)",{exact:true}).count(),2);
 assert.equal(await matrix.getByText("Missing FX rate",{exact:true}).count(),1);
 assert.equal(await matrix.getByText("Incomplete quotation",{exact:true}).count(),1);
 assert.equal(await matrix.getByText("Not comparable",{exact:true}).count(),1);
 assert.equal(await matrix.getByText("PHP 75007.40",{exact:true}).count(),2);
 for(const width of [390,768,1440]){
  await rfqPage.setViewportSize({width,height:844});
  assert.ok(await comparisonView.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Comparison overflow "+width);
 }
 const unchecked=compareDrafts.data.records[2];
 await comparisonView.getByLabel("Compare RFQ "+unchecked.rfqNo,{exact:true}).uncheck();
 assert.equal(await matrix.count(),0);
 await comparisonView.getByLabel("Compare RFQ "+unchecked.rfqNo,{exact:true}).check();
 await runComparison.click();await matrix.waitFor();
 assert.equal(compareFingerprint(),compareBefore,"Comparison UI changed business records");

 // M6.2: genuine signed React selection and native read-only preview.
 const [firstQuote,secondQuote]=complete;
 assert.equal(await matrix.getByRole("checkbox").count(),4);
 const firstOffer=matrix.getByLabel("Select offer "+firstQuote.rfqNo+" · "+compareLines[0],{exact:true});
 const replacement=matrix.getByLabel("Select offer "+secondQuote.rfqNo+" · "+compareLines[0],{exact:true});
 await firstOffer.check();await replacement.check();assert.equal(await firstOffer.isChecked(),false);
 await matrix.getByLabel("Select offer "+firstQuote.rfqNo+" · "+compareLines[1],{exact:true}).check();
 const previewButton=comparisonView.getByRole("button",{name:"Preview selected BOQ prices",exact:true});
 await previewButton.click();
 const previewRegion=comparisonView.getByRole("region",{name:"Quotation application preview",exact:true});
 await previewRegion.waitFor();
 assert.equal(await previewRegion.getByRole("listitem").count(),2);
 assert.equal(compareFingerprint(),compareBefore);
 await replacement.uncheck();assert.equal(await previewRegion.count(),0);
 await comparisonView.getByRole("button",{name:"Clear selected offers",exact:true}).click();
 assert.equal(await previewButton.isDisabled(),true);
 // Intercept only the capability response to emulate a not-yet-installed RPC.
 const absent=async route=>{const body=route.request().postDataJSON();assert.equal(body.p_operation,"preview");assert.equal(body.p_expected_version,null);await route.fulfill({status:404,contentType:"application/json",body:JSON.stringify({code:"PGRST202",message:"RPC not installed"})});};
 await rfqPage.route("**/rpc/project_leads_rfq_apply_v1",absent);
 await runComparison.click();await matrix.waitFor();
 await comparisonView.getByText("Quotation price application is not available. Comparison remains read-only.",{exact:true}).waitFor();
 assert.equal(await matrix.getByRole("checkbox").count(),0);
 assert.equal(await previewButton.count(),0);
 await rfqPage.unroute("**/rpc/project_leads_rfq_apply_v1",absent);
 assert.equal(compareFingerprint(),compareBefore);
 console.log("PROJECT_LEADS_RFQ_M6_2_SELECTION_PREVIEW_PASS",JSON.stringify({replacement:true,selectedItems:2,previewInvalidated:true,inactiveComparison:true}));

 await comparisonView.getByRole("button",{name:"Back to RFQs",exact:true}).click();
 await rfqPage.getByRole("button",{name:"New RFQ",exact:true}).waitFor();
 console.log("PROJECT_LEADS_RFQ_M5_2_REACT_COMPARISON_PASS");

 // Same displayed price is not an exact tie. Check direct, same-currency, inverse and triangulated reads.
 const fxDraft=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"create",p_lead_id:leadId,p_lead_version:compareSource.data.version,p_supplier_ids:[supplierId],p_line_ids:[compareLines[1]],p_reply_due_date:futureDay,p_request_id:crypto.randomUUID()});
 assert.equal(fxDraft.status,200,JSON.stringify(fxDraft.data));
 const fxRow=fxDraft.data.records[0];
 const fxIssue=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"issue",p_lead_id:leadId,p_id:fxRow.id,p_expected_version:fxRow.version});
 assert.equal(fxIssue.status,200);
 const fxLine=fxIssue.data.records[0].lines[0];
 const fxReply=await rpc(sales,"project_leads_rfq_reply_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:fxRow.id,p_expected_version:fxIssue.data.records[0].version,p_lines:[{id:fxLine.id,version:fxLine.version,quotedPrice:"75007.4001",quotedCurrencyCode:"PHP"}]});
 assert.equal(fxReply.status,200,JSON.stringify(fxReply.data));
 const fxFinal=await rpc(sales,"project_leads_rfq_finalize_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:fxRow.id,p_expected_version:fxReply.data.record.version});
 assert.equal(fxFinal.status,200);
 const nearArgs={...compareArgs,p_rfq_ids:[complete[0].rfqId,fxRow.id],p_line_ids:[compareLines[1]]};
 const nearBefore=compareFingerprint();
 const near=await rpc(admin,"project_leads_rfq_compare_v1",nearArgs);
 assert.equal(near.status,200,JSON.stringify(near.data));
 assert.ok(near.data.quotations.every(q=>q.completeTotal==="75007.40"));
 assert.deepEqual(near.data.quotations.filter(q=>q.lowestComplete).map(q=>q.rfqId),[fxRow.id]);
 assert.deepEqual(near.data.quotations.filter(q=>q.lines[0].lowest).map(q=>q.rfqId),[fxRow.id]);
 assert.equal(compareFingerprint(),nearBefore);
 // Test FX using existing signed currency operations only on this disposable lead.
 const switched=await commercialWrite(sales,"currency",{currencyCode:"USD"},compareSource.data.version);
 assert.equal(switched.status,200,JSON.stringify(switched.data));
 const sgdRate=await commercialWrite(admin,"fx",{fromCurrencyCode:"SGD",toCurrencyCode:"PHP",rate:"120",effectiveDate:day,source:"Comparison fixture"});
 assert.equal(sgdRate.status,200,JSON.stringify(sgdRate.data));
 const triBefore=compareFingerprint();
 const converted=await rpc(admin,"project_leads_rfq_compare_v1",nearArgs);
 assert.equal(converted.status,200,JSON.stringify(converted.data));assert.equal(converted.data.currencyCode,"USD");
 assert.equal(converted.data.quotations.find(q=>q.rfqId===complete[0].rfqId).lines[0].exactNormalizedUnitPrice,"1250.1234");
 assert.equal(converted.data.quotations.find(q=>q.rfqId===fxRow.id).lines[0].normalizedUnitPrice,"1250.12");
 const triangulated=await rpc(admin,"project_leads_rfq_compare_v1",compareArgs);
 assert.equal(triangulated.status,200,JSON.stringify(triangulated.data));
 const triQuote=triangulated.data.quotations.find(q=>q.rfqId===partialQuote.rfqId);
 const triLine=triQuote.lines.find(line=>line.quotedCurrencyCode==="SGD");
 assert.equal(triLine.state,"READY");assert.equal(triLine.quantity,"2");assert.equal(triLine.quotedPrice,"2.5");
 assert.equal(triLine.normalizedUnitPrice,"5.00");assert.equal(triLine.normalizedTotal,"10.00");
 // The established 20-significant-digit inverse rate is rounded before multiplication.
 assert.equal(triLine.exactNormalizedUnitPrice,"5.0000000000000000001");assert.equal(triLine.exactNormalizedTotal,"10");
 assert.equal(triQuote.completeTotal,null);assert.equal(triQuote.lowestComplete,false);
 console.log("PROJECT_LEADS_RFQ_M5_NONZERO_MULTIUNIT_TRIANGULATION_PASS",JSON.stringify({source:"SGD",target:"USD",quantity:triLine.quantity,unit:triLine.normalizedUnitPrice,total:triLine.normalizedTotal}));
 assert.equal(compareFingerprint(),triBefore);
 console.log("PROJECT_LEADS_RFQ_M5_FX_PRECISION_PASS");






 assert.equal(psql(fingerprintSql),rfqBefore);

 // M6.1: real signed browser requests against the disposable native apply candidate.
 {
 const applicationSource=await rpc(admin,"project_leads_rfq_compare_v1",{...compareArgs,p_rfq_ids:[partialQuote.rfqId,fxRow.id]});
 assert.equal(applicationSource.status,200,JSON.stringify(applicationSource.data));
 const pickOffer=(rfqId,boqId)=>{
  const q=applicationSource.data.quotations.find(row=>row.rfqId===rfqId);
  const line=q.lines.find(row=>row.boqLineId===boqId);
  return {rfqId,rfqVersion:q.rfqVersion,quotationLineId:line.quotationLineId,quotationLineVersion:line.quotationLineVersion,boqLineId:boqId,boqVersion:line.boqVersion};
 };
 const selections=[pickOffer(partialQuote.rfqId,compareLines[0]),pickOffer(fxRow.id,compareLines[1])];
 const applyArgs={p_workspace_id:workspace,p_lead_id:leadId,p_expected_version:applicationSource.data.leadVersion,p_operation:"preview",p_selection:selections};
 const applyRpc="project_leads_rfq_apply_v1";
 const signedApplication=(account,args)=>rfqPage.evaluate(async({account,args})=>{
  const response=await fetch(account.restUrl+"/rpc/project_leads_rfq_apply_v1",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+account.token},body:JSON.stringify(args)});
  return {status:response.status,data:await response.json()};
 },{account,args});
 const applyBefore=compareFingerprint();
 const catalogBefore=psql("select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'')) from project_leads.supplier_products x");
 const ids=compareLines.map(id=>"'"+id+"'").join(",");
 const untouched=()=>psql("select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'')) from project_leads.boq_lines x where id not in ("+ids+")");
 const untouchedBefore=untouched();
 const selectedEngineering=()=>psql("select md5(jsonb_agg(to_jsonb(x)-'buyingPrice'-'buyingCurrencyCode'-'supplierId'-'priceStatus'-'version'-'updatedAt'-'updatedById' order by id)::text) from project_leads.boq_lines x where id in ("+ids+")");
 const engineeringBefore=selectedEngineering();
 const quoteLinesBefore=psql("select md5(jsonb_agg(to_jsonb(x) order by id)::text) from project_leads.rfq_lines x");
 const revisionCount=()=>Number(psql("select count(*) from project_leads.audit_logs where action='boq.revision' and \"entityId\"='"+leadId+"'"));
 const revisionsBefore=revisionCount();
 const preview=await signedApplication(sales,applyArgs);
 assert.equal(preview.status,200,JSON.stringify(preview.data));
 assert.equal(preview.data.syncCatalog,false);assert.equal(preview.data.offers.length,2);
 assert.ok(preview.data.offers.some(o=>o.quotedCurrencyCode==="SGD"&&o.quotedPrice==="2.5"&&o.normalizedTotal==="10.00"));
 assert.ok(preview.data.offers.some(o=>o.quotedCurrencyCode==="PHP"&&o.quotedPrice==="75007.4001"));
 assert.equal(compareFingerprint(),applyBefore);
 assert.equal((await rpc(engineer,applyRpc,applyArgs)).status,403);
 assert.equal((await rpc(admin,applyRpc,{...applyArgs,p_selection:[selections[0],selections[0]]})).status,400);
 assert.equal((await rpc(admin,applyRpc,{...applyArgs,p_selection:[{...selections[0],rfqVersion:selections[0].rfqVersion+1},selections[1]]})).status,409);
 assert.equal((await rpc(admin,applyRpc,{...applyArgs,p_selection:[{...selections[0],quotationLineVersion:selections[0].quotationLineVersion+1},selections[1]]})).status,409);
 assert.equal((await rpc(admin,applyRpc,{...applyArgs,p_expected_version:applyArgs.p_expected_version+1})).status,409);
 const incomplete=applicationSource.data.quotations.find(q=>q.rfqId===partialQuote.rfqId).lines.find(line=>line.boqLineId===compareLines[1]);
 assert.equal(incomplete.state,"INCOMPLETE");
 assert.equal((await rpc(admin,applyRpc,{...applyArgs,p_selection:[pickOffer(partialQuote.rfqId,compareLines[1])]})).status,409);
 const commitArgs={...applyArgs,p_operation:"apply",p_preview_fingerprint:preview.data.fingerprint};
 assert.equal((await rpc(admin,applyRpc,{...commitArgs,p_preview_fingerprint:"0".repeat(32)})).status,409);
 assert.equal(compareFingerprint(),applyBefore);
 // Force the later selected row to fail, proving the earlier row is rolled back.
 const lastId=[...compareLines].sort()[1];
 psql("CREATE FUNCTION project_leads.fixture_apply_failure() RETURNS trigger LANGUAGE plpgsql AS $apply_failure$ BEGIN IF NEW.id='"+lastId+"'::uuid THEN RAISE EXCEPTION 'Injected second-item rollback' USING ERRCODE='23514'; END IF; RETURN NEW; END $apply_failure$; CREATE TRIGGER fixture_apply_failure BEFORE UPDATE ON project_leads.boq_lines FOR EACH ROW EXECUTE FUNCTION project_leads.fixture_apply_failure();");
 try{
  const failure=await signedApplication(admin,commitArgs);assert.equal(failure.status,400,JSON.stringify(failure.data));
  assert.equal(compareFingerprint(),applyBefore);
 }finally{psql("DROP TRIGGER fixture_apply_failure ON project_leads.boq_lines; DROP FUNCTION project_leads.fixture_apply_failure();");}
 // Exercise both qualified commit adapters with independent genuine signed sessions.
 const input={leadId,leadVersion:applyArgs.p_expected_version,selection:selections};
 async function prepareAdapter(page,account){
  return page.evaluate(async({account,workspace,input})=>{
   const {createProjectLeadsRepository}=await import("/frontend/apps/ProjectLeads/native-repository.js");
   const repository=createProjectLeadsRepository({auth:{isSignedIn:true,userId:account.userId},workspaceId:workspace,api:{async rpc(name,args){
    const response=await fetch(account.restUrl+"/rpc/"+name,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+account.token},body:JSON.stringify(args)});
    const data=await response.json();if(!response.ok)throw Object.assign(Error(data.message),{code:data.code,status:response.status});return data;
   }}});
   const preview=await repository.previewRfqApplication(input);
   window.plApplyFixture=async()=>{
    try{return {status:200,data:await repository.applyRfqPrices({...input,preview})};}
    catch(error){return {status:error.status??0,data:{message:error.message}};}
   };
   return preview.fingerprint;
  },{account,workspace,input});
 }
 assert.equal(await prepareAdapter(rfqPage,admin),preview.data.fingerprint);
 assert.equal(await prepareAdapter(secondPage,sales),preview.data.fingerprint);
 assert.equal(compareFingerprint(),applyBefore);
 const concurrent=await Promise.all([rfqPage.evaluate(()=>window.plApplyFixture()),secondPage.evaluate(()=>window.plApplyFixture())]);
 assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
 const committed=concurrent.find(r=>r.status===200).data;
 assert.equal(committed.updatedCount,2);assert.equal(committed.version,applyArgs.p_expected_version+1);
 assert.equal(revisionCount(),revisionsBefore+1);
 assert.equal(untouched(),untouchedBefore);assert.equal(selectedEngineering(),engineeringBefore);
 assert.equal(psql("select md5(jsonb_agg(to_jsonb(x) order by id)::text) from project_leads.rfq_lines x"),quoteLinesBefore);
 assert.equal(psql("select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'')) from project_leads.supplier_products x"),catalogBefore);
 const appliedRows=JSON.parse(psql("select jsonb_agg(jsonb_build_object('id',id,'price',trim_scale(\"buyingPrice\")::text,'currency',\"buyingCurrencyCode\",'supplierId',\"supplierId\",'version',version) order by id) from project_leads.boq_lines where id in ("+ids+")"));
 for(const offer of preview.data.offers){
  const row=appliedRows.find(x=>x.id===offer.boqLineId);assert.equal(row.price,offer.quotedPrice);assert.equal(row.currency,offer.quotedCurrencyCode);assert.equal(row.supplierId,offer.supplierId);assert.equal(row.version,offer.boqVersion+1);
 }
 const afterCommit=compareFingerprint();
 assert.equal((await signedApplication(admin,commitArgs)).status,409);assert.equal(compareFingerprint(),afterCommit);
 assert.equal(psql("select count(*) from project_leads.audit_logs where id='"+committed.revisionId+"' and action='boq.revision' and diff->>'operation'='rfq.apply'"),"1");
 console.log("PROJECT_LEADS_RFQ_M6_ATOMIC_APPLICATION_PASS",JSON.stringify({items:2,suppliers:2,revision:committed.version,rollback:true,concurrent:true,catalogPreserved:true}));

 // M6.3: preserve M6.1/M6.2 acceptance above, then use fresh RFQs for UI confirmation.
 async function freshReview(){
  const current=await rpc(admin,"project_leads_boq_v1",{p_workspace_id:workspace,p_lead_id:leadId});
  assert.equal(current.status,200);
  const created=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"create",p_lead_id:leadId,p_lead_version:current.data.version,p_supplier_ids:[supplierId,secondSupplier.data.record.id],p_line_ids:compareLines,p_reply_due_date:futureDay,p_request_id:crypto.randomUUID()});
  assert.equal(created.status,200,JSON.stringify(created.data));
  for(const draft of created.data.records){
   const issue=await rpc(admin,"project_leads_rfq_write_v1",{p_workspace_id:workspace,p_operation:"issue",p_lead_id:leadId,p_id:draft.id,p_expected_version:draft.version});assert.equal(issue.status,200);
   const issued=issue.data.records[0];
   const reply=await rpc(sales,"project_leads_rfq_reply_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:draft.id,p_expected_version:issued.version,p_lines:issued.lines.map(line=>({id:line.id,version:line.version,quotedPrice:"12.3456",quotedCurrencyCode:"USD"}))});assert.equal(reply.status,200,JSON.stringify(reply.data));
   const finalized=await rpc(sales,"project_leads_rfq_finalize_v1",{p_workspace_id:workspace,p_lead_id:leadId,p_id:draft.id,p_expected_version:reply.data.record.version});assert.equal(finalized.status,200);
  }
  await rfqPage.reload();await rfqPage.waitForFunction(()=>window.plBoqFixtureReady===true);await rfqPage.evaluate(a=>window.plBoqFixture.open(a),admin);
  await rfqPage.getByRole("button",{name:"Supplier RFQs",exact:true}).click();await rfqPage.getByRole("button",{name:"Compare quotations",exact:true}).click();
  const view=rfqPage.getByRole("region",{name:"Supplier quotation comparison",exact:true});
  await view.getByLabel("Comparison lead",{exact:true}).selectOption(leadId);
  for(const draft of created.data.records)await view.getByLabel("Compare RFQ "+draft.rfqNo,{exact:true}).check();
  for(const id of compareLines)await view.getByLabel("Compare BOQ "+current.data.lines.find(row=>row.id===id).description+" · "+id,{exact:true}).check();
  await view.getByRole("button",{name:"Run quotation comparison",exact:true}).click();
  const matrix=view.getByRole("table",{name:"Side-by-side supplier quotation comparison"});
  for(const [i,draft] of created.data.records.entries())await matrix.getByLabel("Select offer "+draft.rfqNo+" · "+compareLines[i],{exact:true}).check();
  await view.getByRole("button",{name:"Preview selected BOQ prices",exact:true}).click();
  const review=view.getByRole("region",{name:"Quotation application preview",exact:true});
  await review.waitFor();
  assert.equal(await review.getByRole("listitem").count(),2);
  assert.equal(await review.getByText("Proposed buying unit: USD 12.3456",{exact:true}).count(),2);
  const submit=review.getByRole("button",{name:"Confirm and apply selected prices",exact:true});
  assert.equal(await submit.isDisabled(),true);
  await review.getByLabel("Confirm reviewed quotation prices",{exact:true}).check();
  return {view,submit,version:current.data.version};
 }
 const review=await freshReview(),beforeUi=compareFingerprint(),beforeUiRevisions=revisionCount();
 // Inject a real second-row rollback from the UI, not an artificial API success.
 psql("CREATE FUNCTION project_leads.fixture_apply_failure() RETURNS trigger LANGUAGE plpgsql AS $apply_failure$ BEGIN IF NEW.id='"+lastId+"'::uuid THEN RAISE EXCEPTION 'Injected second-item rollback' USING ERRCODE='23514'; END IF; RETURN NEW; END $apply_failure$; CREATE TRIGGER fixture_apply_failure BEFORE UPDATE ON project_leads.boq_lines FOR EACH ROW EXECUTE FUNCTION project_leads.fixture_apply_failure();");
 try{
  await review.submit.click();await review.view.getByRole("alert").filter({hasText:"Application rejected."}).waitFor();
  assert.equal(compareFingerprint(),beforeUi);assert.equal(revisionCount(),beforeUiRevisions);
 }finally{psql("DROP TRIGGER fixture_apply_failure ON project_leads.boq_lines; DROP FUNCTION project_leads.fixture_apply_failure();");}
 // A fresh signed review commits once. Fail only the follow-up BOQ read, not the commit.
 const success=await freshReview(),beforeSuccess=revisionCount();
 let submits=0,committedUi=false;
 const observe=async route=>{const body=route.request().postDataJSON();if(body.p_operation==="apply"){submits++;const response=await route.fetch();assert.equal(response.status(),200);committedUi=true;await route.fulfill({response});}else await route.continue();};
 const failRead=async route=>{if(committedUi){await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({message:"Injected refresh failure"})});}else await route.continue();};
 await rfqPage.route("**/rpc/project_leads_rfq_apply_v1",observe);await rfqPage.route("**/rpc/project_leads_boq_v1",failRead);
 try{
  await success.submit.evaluate(button=>{button.click();button.click();});
  const receipt=success.view.getByRole("region",{name:"Quotation application receipt",exact:true});
  await receipt.getByText("2 BOQ items applied · BOQ revision "+(success.version+1),{exact:true}).waitFor();
  await receipt.getByRole("alert").waitFor();
  assert.equal(submits,1);assert.equal(revisionCount(),beforeSuccess+1);
  await rfqPage.unroute("**/rpc/project_leads_boq_v1",failRead);
  await receipt.getByRole("button",{name:"Retry BOQ and RFQ refresh",exact:true}).click();
  await receipt.getByRole("alert").waitFor({state:"detached"});
  assert.equal(submits,1);assert.equal(await receipt.count(),1);
 }finally{await rfqPage.unroute("**/rpc/project_leads_rfq_apply_v1",observe);await rfqPage.unroute("**/rpc/project_leads_boq_v1",failRead);}
 // A real commit with a lost HTTP response is recovered via existing signed audit and revision reads.
 const lost=await freshReview(),beforeLost=revisionCount();let lostRequests=0;
 const loseResponse=async route=>{if(route.request().postDataJSON().p_operation==="apply"){lostRequests++;const response=await route.fetch();assert.equal(response.status(),200);await route.abort("failed");}else await route.continue();};
 await rfqPage.route("**/rpc/project_leads_rfq_apply_v1",loseResponse);
 try{
  await lost.submit.click();
  await lost.view.getByRole("region",{name:"Unconfirmed quotation application",exact:true}).waitFor();
  assert.equal(revisionCount(),beforeLost+1);
  await lost.view.getByRole("button",{name:"Check application outcome",exact:true}).click();
  await lost.view.getByRole("region",{name:"Quotation application receipt",exact:true}).getByText("Application verified from revision history",{exact:true}).waitFor();
  assert.equal(lostRequests,1);assert.equal(revisionCount(),beforeLost+1);
 }finally{await rfqPage.unroute("**/rpc/project_leads_rfq_apply_v1",loseResponse);}
 // Concurrent signed change after preview must reject the reviewed UI request without auto-retry.
 const stale=await freshReview();
 const updated=await commercialWrite(sales,"currency",{currencyCode:"PHP"},stale.version);assert.equal(updated.status,200,JSON.stringify(updated.data));
 const beforeConflict=compareFingerprint();let conflictRequests=0;
 const observeConflict=async route=>{if(route.request().postDataJSON().p_operation==="apply")conflictRequests++;await route.continue();};
 await rfqPage.route("**/rpc/project_leads_rfq_apply_v1",observeConflict);
 try{
  await stale.submit.click();await stale.view.getByRole("alert").filter({hasText:"Application conflict."}).waitFor();
  assert.equal(conflictRequests,1);assert.equal(compareFingerprint(),beforeConflict);
  assert.equal(await stale.view.getByRole("region",{name:"Quotation application preview",exact:true}).count(),0);
 }finally{await rfqPage.unroute("**/rpc/project_leads_rfq_apply_v1",observeConflict);}
 console.log("PROJECT_LEADS_RFQ_M6_3_CONFIRMATION_PASS",JSON.stringify({rollback:true,duplicateGuard:true,receipt:true,refreshRetry:true,lostResponseRecovery:true,conflict:true}));

 }
 assert.equal((await rpc(engineer,"project_leads_rfq_v1",{p_workspace_id:workspace})).status,403);
 await rfqPage.close();await secondPage.close();
 console.log("PROJECT_LEADS_RFQ_M3_SIGNED_BROWSER_PASS");


 {
 // ACT-02: genuine signed collaboration across the original role matrix.
 const collabRead=(a,section,query="")=>rpc(a,"project_leads_collaboration_v1",{...params,p_section:section,p_query:query});
 const collabWrite=(a,op,id,version,fields)=>rpc(a,"project_leads_collaboration_write_v1",{...params,p_operation:op,p_id:id,p_expected_version:version,p_fields:fields});
 const collabPages=[];
 for(const [index,account] of accounts.entries()){
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(url);await page.waitForFunction(()=>window.plBoqFixtureReady===true);
  assert.equal(await page.evaluate(a=>window.plBoqFixture.open(a),account),true);
  await page.getByRole("button",{name:"BOQ populated",exact:true}).click();
  const drawer=page.getByRole("dialog");
  await drawer.getByRole("button",{name:"Activity",exact:true}).click();
  const activity=drawer.getByRole("region",{name:"Activity workspace"});
  await activity.getByLabel("Search activity",{exact:true}).waitFor();
  assert.equal(await activity.getByRole("form",{name:"Activity editor"}).count(),index<3?1:0);
  assert.equal(await drawer.getByRole("button",{name:"Tasks",exact:true}).count(),index<3?1:0);
  collabPages.push({page,drawer,activity});
 }
 const [ca,cs,ce,cv]=collabPages;
 const message="ACT-02 pending engineering review";
 await ca.activity.getByLabel("Update text",{exact:true}).fill(message);
 await ca.activity.getByText("Mention team members (0)",{exact:true}).click();
 await ca.activity.getByLabel("engineer",{exact:true}).check();
 await ca.activity.getByRole("button",{name:"Post update",exact:true}).click();
 await ca.activity.getByText("Update posted.",{exact:true}).waitFor();
 const postCard=ca.activity.getByRole("article",{name:"Update by admin"}).filter({hasText:message});
 await postCard.getByRole("button",{name:"Pin",exact:true}).click();
 await ca.activity.getByText("Pin updated.",{exact:true}).waitFor();
 await postCard.getByRole("button",{name:"Edit update",exact:true}).click();
 await ca.activity.getByLabel("Update text",{exact:true}).fill(message+" revised");
 await ca.activity.getByRole("button",{name:"Save edit",exact:true}).click();
 await ca.activity.getByText("Update edited.",{exact:true}).waitFor();
 const viewerFeed=await collabRead(viewer,"activity");
 assert.equal(viewerFeed.status,200);
 for(const action of ["sent manual","reply saved","replied"])assert.ok(viewerFeed.data.items.some(row=>row.kind==="SYSTEM"&&row.body.startsWith("RFQ ")&&row.body.endsWith(" · "+action)),"Native RFQ activity "+action);
 assert.ok(viewerFeed.data.items.filter(row=>row.kind==="SYSTEM"&&row.body.startsWith("RFQ ")).every(row=>!Object.hasOwn(row,"diff")),"Activity must not project financial audit diffs");
 const activityData=await collabRead(sales,"activity");
 assert.equal(activityData.status,200,JSON.stringify(activityData.data));
 const createdPost=activityData.data.items.find(row=>row.body===message+" revised");
 assert.ok(createdPost?.pinned);assert.equal(createdPost.mentions.length,1);
 assert.equal((await collabWrite(engineer,"edit",createdPost.id,createdPost.version,{body:"Unauthorized edit"})).status,409);
 await ce.activity.getByRole("button",{name:"Refresh Activity",exact:true}).click();
 await ce.activity.getByText(message+" revised",{exact:true}).waitFor();
 const engineerCard=ce.activity.getByRole("article",{name:"Update by admin"}).filter({hasText:message});
 await engineerCard.getByRole("button",{name:"like 0",exact:true}).click();
 await ce.activity.getByText("Reaction updated.",{exact:true}).waitFor();
 await engineerCard.getByRole("button",{name:"Reply",exact:true}).click();
 await ce.activity.getByLabel("Update text",{exact:true}).fill("ACT-02 waiting for drawing");
 await ce.activity.getByRole("button",{name:"Post reply",exact:true}).click();
 await ce.activity.getByText("Reply posted.",{exact:true}).waitFor();
 const engineerInbox=await collabRead(engineer,"notifications");assert.equal(engineerInbox.status,200);
 assert.ok(engineerInbox.data.items.some(n=>n.type==="mention"&&n.entityId===createdPost.id));
 await ce.activity.getByText(/Lead notifications \(/).click();
 await ce.activity.getByRole("article").filter({hasText:"mention"}).getByRole("button",{name:"Mark read",exact:true}).click();
 await ce.activity.getByText("Notification updated.",{exact:true}).waitFor();
 assert.ok((await collabRead(engineer,"notifications")).data.items.find(n=>n.type==="mention"&&n.entityId===createdPost.id).readAt);
 await ca.activity.getByRole("button",{name:"Refresh Activity",exact:true}).click();
 await ca.activity.getByText("ACT-02 waiting for drawing",{exact:true}).waitFor();
 await postCard.getByRole("button",{name:"Summarize thread",exact:true}).click();
 await ca.activity.getByText("Assistive extractive summary — review original discussion",{exact:true}).waitFor();
 await ca.activity.getByRole("button",{name:"Close summary",exact:true}).click();
 await Promise.all([ca.page.waitForResponse(response=>response.url().includes("/rpc/project_leads_collaboration_v1")&&response.request().postDataJSON()?.p_query==="waiting for drawing"&&response.status()===200),ca.activity.getByLabel("Search activity",{exact:true}).fill("waiting for drawing")]);
 await ca.activity.getByText("ACT-02 waiting for drawing",{exact:true}).waitFor();
 await ca.activity.getByText(message+" revised",{exact:true}).waitFor();
 await ca.activity.getByLabel("Search activity",{exact:true}).fill("");
 await postCard.getByRole("button",{name:"Convert to task",exact:true}).click();
 await ca.activity.getByText("Task created from update.",{exact:true}).waitFor();
 assert.equal((await collabWrite(sales,"convert",createdPost.id,null,{})).status,409);
 await ca.drawer.getByRole("button",{name:"Tasks",exact:true}).click();
 const taskPanel=ca.drawer.getByRole("region",{name:"Tasks workspace"});
 const converted=taskPanel.getByRole("article").filter({hasText:message+" revised"});
 await converted.getByRole("button",{name:"Edit task",exact:true}).click();
 await taskPanel.getByLabel("Task title",{exact:true}).fill("ACT-02 scheduled review");
 await taskPanel.getByLabel("Task owner",{exact:true}).selectOption("20000000-0000-4000-8000-000000000003");
 await taskPanel.getByLabel("Start date (PHT)",{exact:true}).fill("2026-12-11");
 await taskPanel.getByLabel("Due date (PHT)",{exact:true}).fill("2026-12-14");
 await taskPanel.getByLabel("Task status",{exact:true}).selectOption("IN_PROGRESS");
 await taskPanel.getByRole("button",{name:"Save task",exact:true}).click();
 await taskPanel.getByText("Task saved.",{exact:true}).waitFor();
 await taskPanel.getByRole("button",{name:"Board view",exact:true}).click();
 await taskPanel.getByRole("article").getByText("ACT-02 scheduled review",{exact:true}).waitFor();
 const taskResult=await collabRead(engineer,"tasks");assert.equal(taskResult.status,200,JSON.stringify(taskResult.data));
 const scheduled=taskResult.data.items.find(row=>row.sourcePostId===createdPost.id);
 assert.ok((await collabRead(engineer,"notifications")).data.items.some(n=>n.type==="assignment"&&n.entityId===scheduled.id));
 assert.equal(scheduled.title,"ACT-02 scheduled review");assert.equal(scheduled.startDate,"2026-12-11");assert.equal(scheduled.dueDate,"2026-12-14");assert.equal(scheduled.status,"IN_PROGRESS");
 assert.equal((await collabWrite(sales,"task_update",scheduled.id,scheduled.version-1,{title:"stale",status:"OPEN"})).status,409);
 await taskPanel.getByRole("button",{name:"List view",exact:true}).click();
 await taskPanel.getByLabel("Task title",{exact:true}).fill("ACT-02 child review");
 await taskPanel.getByLabel("Parent task",{exact:true}).selectOption(scheduled.id);
 await taskPanel.getByRole("button",{name:"Save task",exact:true}).click();
 await taskPanel.getByRole("article").getByText("ACT-02 child review",{exact:true}).waitFor();
 const children=await collabRead(admin,"tasks");
 const child=children.data.items.find(row=>row.title==="ACT-02 child review");assert.equal(child.parentTaskId,scheduled.id);
 assert.equal((await collabWrite(admin,"task_update",scheduled.id,scheduled.version,{title:scheduled.title,status:"OPEN",dependsOnTaskId:child.id})).status,400);
 await ca.drawer.getByRole("button",{name:"Timeline",exact:true}).click();
 const timeline02=ca.drawer.getByRole("region",{name:"Timeline workspace"});
 await timeline02.getByText("ACT-02 scheduled review",{exact:true}).first().waitFor();
 assert.ok(await timeline02.locator(".pl-progress-bar").count()>0);
 const [ics02]=await Promise.all([ca.page.waitForEvent("download"),timeline02.getByRole("button",{name:"Download calendar (.ics)"}).click()]);
 assert.match(await readFile(await ics02.path(),"utf8"),/SUMMARY:ACT-02 scheduled review/);
 await ca.drawer.getByRole("button",{name:"Checklist",exact:true}).click();
 await ca.drawer.getByRole("checkbox",{name:"Complete ACT-02 scheduled review"}).waitFor();
 const updatedTeam=await rpc(admin,"project_leads_team_v1",teamArgs);
 assert.equal(updatedTeam.status,200);
 assert.ok(updatedTeam.data.items.find(row=>row.id===teamUser).tasks.some(row=>row.id===scheduled.id));
 assert.equal((await collabRead(viewer,"tasks")).status,403);
 assert.equal((await collabWrite(viewer,"post",null,null,{body:"viewer denied"})).status,403);
 for(const [i,{page,drawer,activity}] of collabPages.entries()){
  await drawer.getByRole("button",{name:"Activity",exact:true}).click();
  await activity.getByRole("button",{name:"Refresh Activity",exact:true}).click();
  await activity.getByText(message+" revised",{exact:true}).waitFor();
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.ok(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"ACT-02 Activity overflow "+roles[i]+" "+width);
  }
  if(i<3){
   await drawer.getByRole("button",{name:"Tasks",exact:true}).click();
   await drawer.getByRole("region",{name:"Tasks workspace"}).getByRole("article").getByText("ACT-02 scheduled review",{exact:true}).waitFor();
   for(const width of [390,768,1440]){
    await page.setViewportSize({width,height:844});
    assert.ok(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"ACT-02 Tasks overflow "+roles[i]+" "+width);
   }
  }
  console.log("PROJECT_LEADS_ACT_02_SIGNED_BROWSER_ROLE_PASS",roles[i]);await page.close();
 }
 console.log("PROJECT_LEADS_ACT_02_SIGNED_BROWSER_PASS",{roles:4,activityViewports:12,taskViewports:9,calendar:true,team:true});
 }


 // ACT-03 native quotation draft and registry acceptance in genuine signed sessions.
 {
 const quoteLead="a0300000-0000-4000-8000-000000000001",quoteLead2="a0300000-0000-4000-8000-000000000002",quoteLead3="a0300000-0000-4000-8000-000000000003";
 psql("INSERT INTO project_leads.leads(id,\"leadNo\",name,\"stageId\",\"clientId\",\"quoteCurrencyCode\",\"updatedAt\") VALUES ('"+quoteLead+"','ACT03-1','ACT-03 quotation fixture','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','PHP',now()),('"+quoteLead2+"','ACT03-2','ACT-03 concurrent fixture A','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','PHP',now()),('"+quoteLead3+"','ACT03-3','ACT-03 concurrent fixture B','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','PHP',now());");
 psql("INSERT INTO project_leads.boq_lines(id,\"leadId\",position,description,quantity,\"unitId\",\"buyingPrice\",\"buyingCurrencyCode\",note,\"updatedAt\") SELECT gen_random_uuid(),id,1,'ACT03 Customer item',2,'87000000-0000-4000-8000-000000000001',100,'PHP','ACT03 INTERNAL NOTE',now() FROM project_leads.leads WHERE id IN ('"+quoteLead+"','"+quoteLead2+"','"+quoteLead3+"');");
 const quoteArgs={p_workspace_id:workspace,p_lead_id:quoteLead};
 const quoteRead=(a,id=null)=>rpc(a,"project_leads_quotes_v1",{...quoteArgs,p_quote_id:id});
 const quoteWrite=(a,k,version,op,id,v,fields)=>rpc(a,"project_leads_quote_write_v1",{p_workspace_id:workspace,p_lead_id:k,p_expected_version:version,p_operation:op,p_quote_id:id,p_quote_version:v,p_fields:fields});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 page.on("pageerror",error=>errors.push(error.message));
 await page.goto(url);await page.waitForFunction(()=>window.plBoqFixtureReady===true);
 assert.equal(await page.evaluate(a=>window.plBoqFixture.open(a),admin),true);
 await page.getByRole("button",{name:"ACT-03 quotation fixture",exact:true}).click();
 const drawer=page.getByRole("dialog");await drawer.getByRole("button",{name:"Quotes",exact:true}).click();
 const panel=drawer.getByRole("region",{name:"Quotes workspace"});
 const editor=panel.getByRole("form",{name:"Quotation editor"});
 await editor.getByLabel("Letterhead name",{exact:true}).fill("ACT03 Quotation Company");
 await editor.getByLabel("Payment terms",{exact:true}).fill("30 days");
 await editor.getByRole("button",{name:"Preview quotation",exact:true}).click();
 await editor.getByText("Quotation ready.",{exact:true}).waitFor();
 await editor.getByRole("button",{name:"Save draft",exact:true}).click();
 await panel.getByText("Quotation saved.",{exact:true}).waitFor();
 let result=await quoteRead(admin);assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.items.length,1);
 let row=result.data.items[0],reference=row.quoteNo+"-R"+row.revision;
 const card=panel.getByRole("article").filter({hasText:reference});
 await card.getByRole("button",{name:"Edit draft",exact:true}).click();
 await editor.getByLabel("Payment terms",{exact:true}).fill("45 days");
 await editor.getByRole("button",{name:"Preview quotation",exact:true}).click();await editor.getByText("Quotation ready.",{exact:true}).waitFor();
 await editor.getByRole("button",{name:"Save draft",exact:true}).click();await panel.getByText("Quotation saved.",{exact:true}).waitFor();
 result=await quoteRead(admin,row.id);assert.equal(result.status,200);row=result.data.items[0];assert.equal(row.version,2);assert.equal(row.customerSnapshot.paymentTerms,"45 days");
 const [pdf]=await Promise.all([page.waitForEvent("download"),card.getByRole("button",{name:"Download draft PDF",exact:true}).click()]);
 assert.equal(await pdf.failure(),null);assert.equal(pdf.suggestedFilename(),reference+".pdf");
 const bytes=await readFile(await pdf.path());assert.match(bytes.subarray(0,8).toString(),/^%PDF-/);
 const pdfText=await page.evaluate(async bytes=>{
  const pdfjs=await import("/node_modules/pdfjs-dist/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc="/node_modules/pdfjs-dist/build/pdf.worker.mjs";
  const task=pdfjs.getDocument({data:new Uint8Array(bytes),useWasm:false,useSystemFonts:false,disableFontFace:true});
  const doc=await task.promise;let output="";
  for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i);const c=await p.getTextContent();output+=c.items.map(x=>x.str??"").join("");}
  await task.destroy();return output.replace(/\s+/g,"");
 },Array.from(bytes));
 for(const expected of ["ACT03QuotationCompany","ACT03Customeritem","45days",row.grandTotal])assert.ok(pdfText.includes(expected),"Customer PDF missing "+expected);
 assert.ok(!pdfText.includes("ACT03INTERNALNOTE"),"Hidden notes leaked into PDF");
 const [docx]=await Promise.all([page.waitForEvent("download"),card.getByRole("button",{name:"Download draft DOCX",exact:true}).click()]);
 assert.equal(await docx.failure(),null);assert.equal(docx.suggestedFilename(),reference+".docx");
 const docxBytes=await readFile(await docx.path());
 const xmlCheck=spawnSync("python3",["-c","import sys,io,zipfile,xml.etree.ElementTree as E; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; assert {'[Content_Types].xml','_rels/.rels','word/document.xml'} <= set(z.namelist()); r=E.fromstring(z.read('word/document.xml')); print(''.join(n.text or '' for n in r.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t')))"],{input:docxBytes});
 assert.equal(xmlCheck.status,0,xmlCheck.stderr.toString());
 const docxText=xmlCheck.stdout.toString().replace(/\s+/g,"");
 for(const expected of ["ACT03QuotationCompany","ACT03Customeritem","45days",row.grandTotal])assert.ok(docxText.includes(expected),"Customer DOCX missing "+expected);
 assert.ok(!docxText.includes("ACT03INTERNALNOTE"),"Hidden notes leaked into DOCX");
 assert.equal((await quoteRead(admin,row.id)).data.items[0].status,"DRAFT");
 const races=await Promise.all([quoteWrite(admin,quoteLead2,1,"create",null,null,{showNotes:false}),quoteWrite(sales,quoteLead3,1,"create",null,null,{showNotes:false})]);
 assert.ok(races.every(x=>x.status===200),JSON.stringify(races));assert.notEqual(races[0].data.quote.quoteNo,races[1].data.quote.quoteNo);
 await drawer.getByRole("button",{name:"Close lead drawer",exact:true}).click();
 await page.getByRole("navigation",{name:"Registry views"}).getByRole("button",{name:"Quotes",exact:true}).click();
 const registry=page.getByRole("region",{name:"Quotation Registry"});await registry.getByText(reference,{exact:true}).waitFor();
 await registry.getByLabel("Search quotations",{exact:true}).fill("ACT03-1");await registry.getByRole("button",{name:"Search",exact:true}).click();
 await registry.getByText("1 matching quotation revisions",{exact:true}).waitFor();
 for(const width of [390,768,1440]){await page.setViewportSize({width,height:844});assert.ok(await registry.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Quote registry overflow "+width);}
 await page.close();
 for(const [i,account] of accounts.entries()){
  const read=await quoteRead(account,row.id);assert.equal(read.status,200);assert.equal(Object.hasOwn(read.data.items[0],"costTotal"),i<2);assert.equal(read.data.items[0].customerSnapshot.lines[0].note,null);
  const rolePage=await browser.newPage({viewport:{width:1440,height:900}});rolePage.on("pageerror",error=>errors.push(error.message));
  await rolePage.goto(url);await rolePage.waitForFunction(()=>window.plBoqFixtureReady===true);
  assert.equal(await rolePage.evaluate(a=>window.plBoqFixture.open(a),account),true);
  await rolePage.getByRole("button",{name:"ACT-03 quotation fixture",exact:true}).click();
  const roleDrawer=rolePage.getByRole("dialog");await roleDrawer.getByRole("button",{name:"Quotes",exact:true}).click();
  const rolePanel=roleDrawer.getByRole("region",{name:"Quotes workspace"});await rolePanel.getByText(reference,{exact:true}).waitFor();
  assert.equal(await rolePanel.getByRole("form",{name:"Quotation editor"}).count(),i<2?1:0);
  assert.equal(await rolePanel.getByRole("button",{name:"Download draft DOCX",exact:true}).count(),1);
  const signedDocument=await rpc(account,"project_leads_quote_draft_document_v1",{...quoteArgs,p_quote_id:row.id,p_quote_version:row.version});
  assert.equal(signedDocument.status,200,JSON.stringify(signedDocument.data));assert.equal(Object.hasOwn(signedDocument.data.quote,"costTotal"),false);
  assert.equal(signedDocument.data.quote.customerSnapshot.lines[0].note,null);
  await rolePanel.getByRole("button",{name:"View customer content",exact:true}).click();await rolePanel.getByRole("region",{name:"Customer quotation content"}).getByText("ACT03 Customer item",{exact:true}).waitFor();
  assert.equal(await rolePanel.getByText("ACT03 INTERNAL NOTE",{exact:true}).count(),0);
  for(const width of [390,768,1440]){await rolePage.setViewportSize({width,height:844});assert.ok(await roleDrawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Quote drawer overflow "+roles[i]+" "+width);}
  console.log("PROJECT_LEADS_ACT_03_SIGNED_DRAFT_ROLE_PASS",roles[i]);await rolePage.close();
 }
 console.log("PROJECT_LEADS_ACT_03_SIGNED_DRAFT_PASS",{roles:4,drawerViewports:12,registryViewports:3,pdf:true,docx:true,concurrentNumbering:true});
 }

 const account=accounts[0];
 psql("DELETE FROM auth.sessions WHERE user_id='"+account.userId+"';");
 const revoked=await rpc(account,"project_leads_boq_v1",params);
 assert.ok([401,403].includes(revoked.status),"Revoked session unexpectedly available: "+revoked.status);

 assert.deepEqual(errors,[]);
 console.log("PROJECT_LEADS_BOQ_GOTRUE_POSTGREST_CHROMIUM_PASS");
}finally{await browser?.close();await server.close();}
