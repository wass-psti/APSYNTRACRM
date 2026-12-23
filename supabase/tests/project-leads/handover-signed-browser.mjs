import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {unzipSync,strFromU8} from "fflate";

// Genuine signed GoTrue session, actual PostgreSQL candidate RPCs; disposable CI only.
export async function qualifyHandoverPreparation({sql,context,origin,accounts,workspace,clientA}){
 const [admin,seller,engineer,viewer]=accounts,roles=["admin","sales_estimator","engineer","viewer"];
 await sql`INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'po_received','PO received',30,now()) ON CONFLICT(key) DO NOTHING`;
 await sql`INSERT INTO project_leads.checklist_item_defs(id,key,label,"sortOrder","autoCheckRule","updatedAt") VALUES(gen_random_uuid(),'scope_boq_approved','Scope and BOQ approved',1,NULL,now()),(gen_random_uuid(),'procurement_list_issued','Procurement list issued',2,'procurement_list_generated',now()) ON CONFLICT(key) DO NOTHING`;
 const [lead]=await sql`INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","updatedAt") SELECT gen_random_uuid(),'ACT04-HANDOVER','Handover fixture',id,${clientA}::uuid,now() FROM project_leads.stage_definitions WHERE key='po_received' RETURNING id`;
 await sql`INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'PHP','Philippine peso',now()),(gen_random_uuid(),'USD','US dollar',now()) ON CONFLICT(code) DO NOTHING`;
 const [quote]=await sql`INSERT INTO project_leads.quotes(id,"leadId","quoteNo",status,"currencyCode","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot","grandTotal","sentAt","updatedAt") VALUES(gen_random_uuid(),${lead.id}::uuid,'ACT04-PO-QUOTE','ACCEPTED','PHP',0,${sql.json({quoteCurrencyCode:"PHP",baseCurrencyCode:"PHP",calculationDate:"2026-12-07",rates:[{fromCurrencyCode:"USD",toCurrencyCode:"PHP",rate:"58",effectiveDate:"2026-12-01"},{fromCurrencyCode:"USD",toCurrencyCode:"PHP",rate:"60",effectiveDate:"2026-12-08"}]})},'{}',0,580,now(),now()) RETURNING id`;
 const [unit]=await sql`INSERT INTO project_leads.units(id,code,label,"updatedAt") VALUES(gen_random_uuid(),'act04-browser-ea','Each',now()) RETURNING id`;
 const [boq]=await sql`INSERT INTO project_leads.boq_lines(id,"leadId",position,description,"modelPartNo",quantity,"unitId",note,"buyingPrice","buyingCurrencyCode","priceStatus","updatedAt") VALUES(gen_random_uuid(),${lead.id}::uuid,1,'PLC fixture','ACT04-PLC',2,${unit.id}::uuid,'Fixture note',60,'PHP','PRICED',now()) RETURNING id`;
 await sql`INSERT INTO project_leads.quote_lines(id,"quoteId","boqLineId",description,note,quantity,unit,"unitPrice","lineTotal","unitCost","updatedAt") VALUES(gen_random_uuid(),${quote.id}::uuid,${boq.id}::uuid,'PLC fixture','Fixture note',2,'act04-browser-ea',290,580,60,now())`;
 await sql`UPDATE project_leads.quotes SET "costTotal"=120,"customerSnapshot"=${sql.json({schemaVersion:1,currencyCode:"PHP",minorUnit:2,lines:[{boqLineId:boq.id,position:1,description:"PLC fixture",partNo:"ACT04-PLC",quantity:"2",unit:"act04-browser-ea",note:null}]})} WHERE id=${quote.id}::uuid`;
 const call=async(account,name,args={})=>{
  const response=await fetch(origin+"/__document-detail",{method:"POST",headers:{authorization:"Bearer "+account.token,"content-type":"application/json"},body:JSON.stringify({name,args:{p_workspace_id:workspace,p_lead_id:lead.id,...args}})});
  return {status:response.status,data:await response.json()};
 };
 const read=async(account=admin)=>{const result=await call(account,"project_leads_handover_v1");assert.equal(result.status,200,JSON.stringify(result.data));return result.data;};
 const open=async(i)=>{
  const page=await context.newPage();await page.addInitScript(v=>{window.documentAcceptanceFixture=v;},{...accounts[i],handoverLeadId:lead.id,quoteRole:roles[i],storageOrigin:process.env.S3_ENDPOINT});
  await page.goto(origin+"/frontend/tests/fixtures/project-leads-documents.html");return page;
 };
 const first=await read();assert.equal(first.handover,null);assert.equal(first.lead.version,1);
 const page=await open(0),view=page.getByRole("region",{name:"Handover workspace"});
 await view.getByText("Preparation available.",{exact:true}).waitFor();
 await view.getByText("No purchase orders recorded.",{exact:true}).waitFor();
 assert.equal(await view.getByRole("button",{name:"Complete handover",exact:true}).count(),0);
 await view.getByLabel("Choose active project manager").selectOption(first.managers[0].id);
 await view.getByRole("button",{name:"Assign project manager",exact:true}).click();
 await view.getByText("Handover preparation saved.",{exact:true}).waitFor();
 const selected=await read();assert.equal(selected.handover.managerId,first.managers[0].id);assert.equal(selected.lead.version,2);
 const auto=selected.checklist.find(x=>x.key==="procurement_list_issued"),manual=selected.checklist.find(x=>x.key==="scope_boq_approved");
 assert.ok(auto&&manual);
 assert.equal((await call(admin,"project_leads_handover_write_v1",{p_expected_version:2,p_operation:"checklist",p_fields:{definitionId:auto.id,complete:true}})).status,400);
 assert.equal((await call(viewer,"project_leads_handover_write_v1",{p_expected_version:2,p_operation:"manager",p_fields:{managerId:first.managers[0].id}})).status,403);
 const item=view.locator(".pl-collaboration-card").filter({has:page.getByText(manual.label,{exact:true})}).filter({has:page.getByLabel("Notes — "+manual.label)}).last();
 await item.getByLabel("Notes — "+manual.label).fill("Disposable review");
 await item.getByRole("button",{name:"Complete item",exact:true}).click();
 await item.getByRole("button",{name:"Reopen item",exact:true}).waitFor();
 const saved=await read(seller);assert.equal(saved.lead.version,3);assert.equal(saved.checklist.find(x=>x.id===manual.id).complete,true);
 const stale=await call(admin,"project_leads_handover_write_v1",{p_expected_version:2,p_operation:"checklist",p_fields:{definitionId:manual.id,complete:false}});assert.equal(stale.status,409);
 const orderForm=view.getByRole("form",{name:"Purchase order editor"});
 assert.equal(await orderForm.count(),1,"Exactly one PO form after manager and checklist writes");
 assert.equal(await view.getByRole("article",{name:"Procurement preview"}).count(),1,"Exactly one procurement preview");
 await orderForm.getByRole("combobox",{name:"Accepted quotation",exact:true}).selectOption(quote.id);
 await orderForm.getByLabel("Purchase order number").fill("ACT04-PO-BROWSER");
 await orderForm.getByLabel("Purchase order date").fill("2026-12-11");
 await orderForm.getByLabel("Purchase order amount").fill("10");
 await orderForm.getByRole("combobox",{name:"Purchase order currency",exact:true}).selectOption("USD");
 await orderForm.getByRole("button",{name:"Record purchase order",exact:true}).click();
 await orderForm.getByRole("button",{name:"Save purchase order changes",exact:true}).waitFor();
 assert.equal(await orderForm.count(),1,"Exactly one PO form after recording");
 let recorded=await read(seller);assert.equal(recorded.lead.version,4);assert.equal(recorded.orders[0].varianceVsQuote,"0.0000");assert.equal(recorded.orders[0].documentAssociated,false);assert.equal(recorded.procurement.preview.budgetTotal,"120.00");
 await orderForm.getByLabel("Purchase order amount").fill("11");
 await orderForm.getByLabel("Variance note").fill("Approved disposable variance");
 await orderForm.getByRole("button",{name:"Save purchase order changes",exact:true}).click();
 await view.getByText("Variance in quotation currency: 58.0000",{exact:true}).waitFor();
 assert.equal(await orderForm.count(),1,"Exactly one PO form after editing");
 recorded=await read(seller);assert.equal(recorded.lead.version,5);assert.equal(recorded.orders[0].varianceVsQuote,"58.0000");assert.equal(recorded.orders[0].verifiedAt,null);
 await page.reload();await view.getByText("Handover preparation saved.",{exact:true}).waitFor({state:"detached"});await view.getByRole("button",{name:"Reopen item",exact:true}).waitFor();
 assert.equal(await orderForm.getByLabel("Purchase order number").inputValue(),"ACT04-PO-BROWSER");
 assert.equal(await orderForm.getByLabel("Purchase order amount").inputValue(),"11.0000");
 for(let i=0;i<4;i++){
  const p=i===0?page:await open(i),panel=p.getByRole("region",{name:"Handover workspace"});
  await panel.getByText(first.managers[0].name,{exact:true}).first().waitFor();
  assert.equal(await panel.getByRole("button",{name:"Assign project manager",exact:true}).count(),i<2?1:0);
  assert.equal(await panel.getByRole("form",{name:"Purchase order editor"}).count(),i<2?1:0);
  for(const width of [390,768,1440]){
   await p.setViewportSize({width,height:844});
   const layout=await panel.evaluate(e=>{
    const table=e.querySelector('[aria-label="Reconciled procurement lines"]');
    const bounds=e.getBoundingClientRect(),tableBounds=table?.getBoundingClientRect();
    return {width:e.clientWidth,scrollWidth:e.scrollWidth,tableContained:!!tableBounds&&tableBounds.left>=bounds.left-1&&tableBounds.right<=bounds.right+1,tableScrollable:!!table&&["auto","scroll"].includes(getComputedStyle(table).overflowX),tableWidth:table?.clientWidth,tableScrollWidth:table?.scrollWidth};
   });
   assert.ok(layout.scrollWidth<=layout.width+1,"Handover overflow "+roles[i]+" "+width+" "+JSON.stringify(layout));
   assert.ok(layout.tableContained&&layout.tableScrollable,"Procurement table must remain accessible inside its scroll region "+JSON.stringify(layout));
  }
  if(i===0||i===3){
   const preview=panel.getByRole("article",{name:"Procurement preview"});
   await preview.getByText("PLC fixture",{exact:true}).waitFor();
   assert.equal(await preview.getByText("Approved budget total: PHP 120.00",{exact:true}).count(),i===0?1:0);
   for(const format of ["PDF","XLSX"]){
    const pending=p.waitForEvent("download");await preview.getByRole("button",{name:"Download draft "+format,exact:true}).click();
    const download=await pending,local=await download.path(),bytes=await readFile(local);assert.match(download.suggestedFilename(),/draft/i);
    let content;
    if(format==="PDF"){assert.equal(bytes.subarray(0,5).toString(),"%PDF-");const extracted=spawnSync("pdftotext",[local,"-"],{encoding:"utf8"});assert.equal(extracted.status,0,extracted.stderr);content=extracted.stdout;}
    else {content=strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"]);}
    assert.match(content,/DRAFT/i);assert.match(content,/PLC fixture/);assert.equal(/Approved budget total/i.test(content),i===0);
   }
  }
  if(i!==0)await p.close();
 }
 await page.close();
 const [counts]=await sql`SELECT (SELECT count(*) FROM project_leads.handovers WHERE "leadId"=${lead.id}::uuid)::int AS handovers,(SELECT count(*) FROM project_leads.projects WHERE "leadId"=${lead.id}::uuid)::int AS projects`;
 assert.deepEqual({...counts},{handovers:1,projects:0});
 console.log("PROJECT_LEADS_ACT04_HANDOVER_BROWSER_PASS",{roles:4,viewports:12,manager:true,checklist:true,stale:true,noProject:true,purchaseOrder:true,fxSnapshot:true,procurementDrafts:4});
}
