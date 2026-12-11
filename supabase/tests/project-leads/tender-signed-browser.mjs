import assert from "node:assert/strict";

export async function qualifyTenderLifecycle({sql,context,origin,accounts,workspace,clientA,pdf,docx,xlsx,sha}){
 const [admin,seller,engineer,viewer]=accounts,roles=["admin","sales_estimator","engineer","viewer"];
 const [lead]=await sql`INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","updatedAt") SELECT gen_random_uuid(),'ACT03-TENDER','Tender fixture',id,${clientA}::uuid,now() FROM project_leads.stage_definitions ORDER BY id LIMIT 1 RETURNING id`;
 const call=async(account,name,args)=>{const r=await fetch(origin+"/__document-detail",{method:"POST",headers:{authorization:"Bearer "+account.token,"content-type":"application/json"},body:JSON.stringify({name,args:{p_workspace_id:workspace,p_lead_id:lead.id,...args}})});return {status:r.status,data:await r.json()};};
 const read=async(account=admin)=>{const r=await call(account,"project_leads_tenders_v1",{});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.items;};
 const write=(account,id,version,fields)=>call(account,"project_leads_tender_write_v1",{p_id:id,p_expected_version:version,p_fields:fields});
 const request=async(account,id,operation,body,extra={})=>{const upload=operation==="upload";const r=await fetch(origin+"/__documents?"+new URLSearchParams({workspace,tender:id,operation,...extra}),{method:"POST",headers:{authorization:"Bearer "+account.token,"content-type":upload?extra.mime:"application/json"},body:upload?body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
 const open=async(i)=>{const page=await context.newPage();await page.addInitScript(v=>{window.documentAcceptanceFixture=v;},{...accounts[i],tenderLeadId:lead.id,quoteRole:roles[i],storageOrigin:process.env.S3_ENDPOINT});await page.goto(origin+"/frontend/tests/fixtures/project-leads-documents.html");return page;};
 const page=await open(0),panel=page.getByRole("region",{name:"Tender workspace"}),editor=panel.getByRole("form",{name:"Tender editor"});
 async function saveTender(){
  const pending=page.waitForResponse(r=>r.url().includes("/__document-detail")&&r.request().postDataJSON()?.name==="project_leads_tender_write_v1");
  await editor.getByRole("button",{name:"Save tender",exact:true}).click();
  const response=await pending;assert.equal(response.status(),200,await response.text());
  await panel.getByText("Tender saved.",{exact:true}).waitFor();
 }
 await editor.getByLabel("Submission deadline (PHT)").fill("2025-01-01T12:00");
 await editor.getByLabel("Bid bond status").fill("Pending bond");
 await editor.getByLabel("Tender notes").fill("Disposable tender");
 await saveTender();
 let [row]=await read();assert.equal(row.status,"PREPARING");assert.equal(row.overdue,true);assert.equal(new Date(row.deadline).toISOString(),"2025-01-01T04:00:00.000Z");
 const id=row.id;
 for(const actor of [engineer,viewer])assert.equal((await write(actor,id,row.version,{status:"PREPARING"})).status,403);
 assert.equal((await write(seller,id,row.version,{status:"SUBMITTED"})).status,400);
 await panel.getByRole("button",{name:"Edit tender",exact:true}).click();
 await editor.getByLabel("Tender status").selectOption("SUBMITTED");await editor.getByLabel("Actual submission time (PHT)").fill("2025-01-01T11:30");
 await saveTender();
 [row]=await read();assert.equal(row.status,"SUBMITTED");assert.equal(row.version,2);assert.equal(new Date(row.submittedAt).toISOString(),"2025-01-01T03:30:00.000Z");
 assert.equal((await write(seller,id,1,{status:"PREPARING"})).status,409);
 const sources=[["bid.pdf","application/pdf",pdf("Tender PDF original")],["bid.docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",docx("Tender DOCX original")],["bid.xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",xlsx("Tender XLSX original")]];
 const docs=panel.getByRole("region",{name:"Bid documents"});
 await panel.getByRole("button",{name:"Manage bid documents",exact:true}).click();
 for(const [name,mime,bytes] of sources){
  const version=row.version;
  await docs.getByLabel("Choose bid document").setInputFiles({name,mimeType:mime,buffer:bytes});
  await docs.getByRole("button",{name:"Upload bid document",exact:true}).click();await panel.getByText("Tender document uploaded and scanned.",{exact:true}).waitFor();
  [row]=await read();assert.equal(row.version,version+1);assert.equal(row.documents[0].checksum,sha(bytes));assert.equal(row.documents[0].current,true);
 }
 const version=row.version, [name,mime,bytes]=sources[0],extra={expectedVersion:String(version),filename:name,mime};
 assert.equal((await request(viewer,id,"upload",bytes,extra)).status,403);
 const concurrent=await Promise.all([request(admin,id,"upload",bytes,extra),request(seller,id,"upload",bytes,extra)]);
 assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
 [row]=await read();assert.equal(row.documents.length,4);assert.equal(row.version,version+1);assert.deepEqual(row.documents.map(d=>d.fileVersion),[4,3,2,1]);assert.equal(row.documents.filter(d=>d.current).length,1);
 await page.close();
 for(let i=0;i<4;i++){
  const p=await open(i),view=p.getByRole("region",{name:"Tender workspace"});await view.getByRole("article").getByText("SUBMITTED",{exact:true}).waitFor();
  assert.equal(await view.getByRole("form",{name:"Tender editor"}).count(),i<2?1:0);
  await view.getByRole("button",{name:"Manage bid documents",exact:true}).click();const library=view.getByRole("region",{name:"Bid documents"});
  assert.equal(await library.getByRole("form",{name:"Upload bid document"}).count(),i<2?1:0);
  for(const doc of row.documents){
   const original=sources.find(s=>s[0]===doc.filename)[2];await library.getByRole("button",{name:"Get "+doc.filename+" v"+doc.fileVersion,exact:true}).click();
   const link=library.getByRole("link",{name:"Download "+doc.filename+" v"+doc.fileVersion,exact:true});await link.waitFor();const res=await fetch(await link.getAttribute("href"));assert.equal(res.status,200);assert.deepEqual(Buffer.from(await res.arrayBuffer()),original);
  }
  for(const width of [390,768,1440]){await p.setViewportSize({width,height:844});assert.ok(await view.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Tender overflow "+roles[i]+" "+width);}
  await p.close();console.log("PROJECT_LEADS_ACT_03_TENDER_ROLE_PASS",roles[i]);
 }
 const result=await write(seller,id,row.version,{status:"WON",bidBondStatus:"Released",notes:"Tender won"});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.tender.status,"WON");assert.equal(result.data.tender.submittedAt,row.submittedAt);
 const hub=await context.newPage();
 await hub.addInitScript(v=>{window.documentAcceptanceFixture=v;},{...admin,documentsHubLeadId:lead.id,quoteRole:"admin",storageOrigin:process.env.S3_ENDPOINT});
 await hub.goto(origin+"/frontend/tests/fixtures/project-leads-documents.html");
 const workspaceView=hub.getByRole("region",{name:"Lead documents workspace"});
 const tenderFiles=workspaceView.getByRole("region",{name:"Tender documents"});
 await tenderFiles.getByRole("region",{name:"Bid documents"}).waitFor();
 assert.equal(await tenderFiles.getByRole("form",{name:"Tender editor"}).count(),0);
 assert.equal(await tenderFiles.getByRole("button",{name:/^Get bid\./}).count(),4);
 await tenderFiles.getByRole("button",{name:"Get "+row.documents[0].filename+" v"+row.documents[0].fileVersion,exact:true}).click();
 const hubLink=tenderFiles.getByRole("link",{name:"Download "+row.documents[0].filename+" v"+row.documents[0].fileVersion,exact:true});await hubLink.waitFor();
 const original=await fetch(await hubLink.getAttribute("href"));assert.equal(original.status,200);assert.deepEqual(Buffer.from(await original.arrayBuffer()),sources.find(x=>x[0]===row.documents[0].filename)[2]);
 await workspaceView.getByRole("button",{name:"Quotation files",exact:true}).click();
 const quoteFiles=workspaceView.getByRole("region",{name:"Quotation documents"});await quoteFiles.getByText("No quotations recorded.",{exact:true}).waitFor();
 assert.equal(await quoteFiles.getByRole("form",{name:"Quotation editor"}).count(),0);
 await workspaceView.getByRole("button",{name:"Tender files",exact:true}).click();
 await workspaceView.getByRole("region",{name:"Bid documents"}).waitFor();
 for(const width of [390,768,1440]){await hub.setViewportSize({width,height:844});assert.ok(await workspaceView.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Documents hub overflow "+width);}
 await hub.close();console.log("PROJECT_LEADS_ACT04_DOCUMENT_HUB_PASS");
 console.log("PROJECT_LEADS_ACT_03_TENDER_BROWSER_PASS",{roles:4,viewports:12,formats:3,versions:4,concurrency:true});
}
