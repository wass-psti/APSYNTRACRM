import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {parseBoqClipboard} from "../../../frontend/apps/ProjectLeads/boq-clipboard.js";

// One actual RFQ across all steps, with separate signed accounts and the existing private gateway.
export async function qualifyRfqLifecycle({sql,context,browser,origin,admin,seller,workspace,pdf,pdfMime,sha,upload}){
 const source=await sql.begin(async tx=>{
  const [stage]=await tx`SELECT id FROM project_leads.stage_definitions ORDER BY id LIMIT 1`;
  const [unit]=await tx`SELECT id FROM project_leads.units ORDER BY id LIMIT 1`;
  const [supplier]=await tx`INSERT INTO project_leads.suppliers(id,name,"normalizedName","updatedAt") VALUES(gen_random_uuid(),'Consolidated supplier','consolidated supplier',now()) RETURNING id`;
  await tx`INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'PHP','Philippine peso',now()),(gen_random_uuid(),'USD','US dollar',now()) ON CONFLICT(code) DO NOTHING`;
  const [lead]=await tx`INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","quoteCurrencyCode","updatedAt") VALUES(gen_random_uuid(),'RFQ-CONSOLIDATED','Consolidated RFQ lead',${stage.id}::uuid,'PHP',now()) RETURNING id`;
  const lines=[];
  for(const [index,description,qty] of [[1,"Consolidated item A","1.2345"],[2,"Consolidated item B","2.5000"]]){
   const [line]=await tx`INSERT INTO project_leads.boq_lines(id,"leadId",position,description,quantity,"unitId","updatedAt") VALUES(gen_random_uuid(),${lead.id}::uuid,${index},${description},${qty}::numeric,${unit.id}::uuid,now()) RETURNING id`;
   lines.push(line.id);
  }
  return {leadId:lead.id,supplierId:supplier.id,lineIds:lines};
 });
 const baseline=async()=>JSON.stringify(await sql`SELECT (SELECT jsonb_agg(to_jsonb(b) ORDER BY id) FROM project_leads.boq_lines b) boq,(SELECT jsonb_agg(to_jsonb(l) ORDER BY id) FROM project_leads.leads l) leads`);
 const original=await baseline();
 const fingerprint=async()=>JSON.stringify(await sql`SELECT (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM project_leads.rfqs r) rfqs,(SELECT jsonb_agg(to_jsonb(l) ORDER BY id) FROM project_leads.rfq_lines l) lines,(SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM project_leads.audit_logs a) audit,(SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM project_leads.attachments a) attachments`);
 const call=async(account,name,args)=>{
  const result=await fetch(origin+"/__document-detail",{method:"POST",headers:{authorization:"Bearer "+account.token,"content-type":"application/json"},body:JSON.stringify({name,args:{p_workspace_id:workspace,...args}})});
  return {status:result.status,data:await result.json()};
 };
 const page=await context.newPage(),second=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 const sellerPage=await second.newPage(),errors=[];
 for(const [p,account] of [[page,admin],[sellerPage,seller]]){
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(data=>{window.documentAcceptanceFixture=data;},{...account,lifecycle:true,storageOrigin:process.env.S3_ENDPOINT});
  await p.goto(origin+"/frontend/tests/fixtures/project-leads-documents.html");
 }
 try{
  const view=page.getByRole("region",{name:"Supplier RFQ workspace"});
  await view.getByRole("button",{name:"New RFQ",exact:true}).click();
  const editor=view.getByRole("form",{name:"Create RFQ drafts"});
  await editor.getByLabel("RFQ lead",{exact:true}).selectOption(source.leadId);
  await editor.getByLabel("Consolidated supplier",{exact:true}).check();
  await editor.getByRole("checkbox",{name:/Consolidated item A/}).check();
  await editor.getByRole("checkbox",{name:/Consolidated item B/}).check();
  await editor.getByLabel("Reply due date",{exact:true}).fill("2027-01-15");
  await editor.getByLabel("Requested currency",{exact:true}).selectOption("USD");
  await editor.getByLabel("RFQ notes",{exact:true}).fill("Consolidated request");
  await editor.getByRole("button",{name:"Create RFQs",exact:true}).click();
  await view.getByRole("region",{name:"RFQ detail"}).waitFor();
  const list=await call(admin,"project_leads_rfq_v1",{p_id:null,p_lead_id:source.leadId,p_limit:25,p_offset:0});
  assert.equal(list.status,200);assert.equal(list.data.items.length,1);
  const id=list.data.items[0].id;
  const get=async(account=admin)=>{const r=await call(account,"project_leads_rfq_v1",{p_id:id,p_lead_id:source.leadId,p_limit:25,p_offset:0});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.record;};
  const draft=await get();assert.equal(draft.status,"DRAFT");assert.equal(draft.version,1);assert.deepEqual(draft.lines.map(line=>line.boqLineId).sort(),source.lineIds.sort());
  const beforeDocs=await fingerprint();
  await view.getByRole("button",{name:"Preview RFQ request document",exact:true}).click();
  const documents=view.getByRole("region",{name:"RFQ request document preview"});
  await documents.getByRole("article",{name:"Supplier request snapshot"}).waitFor();
  async function download(label){
   const pending=page.waitForEvent("download");
   const rejected=documents.getByRole("alert").waitFor({timeout:30000}).then(async()=>{throw Error(label+": "+await documents.getByRole("alert").innerText());});
   await documents.getByRole("button",{name:label,exact:true}).click();
   const file=await Promise.race([pending,rejected]);assert.equal(await file.failure(),null);return {name:file.suggestedFilename(),bytes:await readFile(await file.path())};
  }
  const requestPdf=await download("Download RFQ request PDF"),csv=await download("Download quotation response CSV"),tsv=await download("Download quotation response TSV");
  assert.equal(requestPdf.name,draft.rfqNo+"-r1-request.pdf");
  assert.match(requestPdf.bytes.subarray(0,8).toString(),/^%PDF-/);
 // Use the same pinned PDF.js extraction as the existing qualified signed browser.
 const text=await page.evaluate(async bytes=>{
  const pdfjs=await import("/node_modules/pdfjs-dist/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc="/node_modules/pdfjs-dist/build/pdf.worker.mjs";
  const task=pdfjs.getDocument({data:new Uint8Array(bytes),useWasm:false,useSystemFonts:false,disableFontFace:true});
  try{
   const doc=await task.promise;const chunks=[];
   for(let page=1;page<=doc.numPages;page++){
    const content=await (await doc.getPage(page)).getTextContent();chunks.push(content.items.map(item=>item.str??"").join(" "));
   }
   return chunks.join(" ").replace(/\s+/g,"");
  }finally{await task.destroy();}
 },Array.from(requestPdf.bytes));
 for(const value of [draft.rfqNo,"Consolidated supplier","RFQ-CONSOLIDATED","2027-01-15","USD",...draft.lines.flatMap(line=>[line.id,line.quantity])])assert.ok(text.includes(value.replace(/\s+/g,"")),"Request PDF missing "+value);
  const rows=parseBoqClipboard(tsv.bytes.toString());assert.equal(rows.length,3);
  for(const [index,line] of draft.lines.entries()){assert.equal(rows[index+1][0],line.id);assert.equal(rows[index+1][2],line.quantity);assert.deepEqual(rows[index+1].slice(5),["","","",""]);assert.ok(csv.bytes.toString().includes(line.id));}
  assert.equal(await fingerprint(),beforeDocs);
 console.log("PROJECT_LEADS_RFQ_M4_CONSOLIDATED_REQUEST_FILES_PASS");
  await documents.getByRole("button",{name:"Close RFQ request document",exact:true}).click();
  await view.getByRole("button",{name:"Mark manually issued",exact:true}).click();
  await view.getByText("SENT · Revision 2",{exact:true}).waitFor();
  const sent=await get(seller);assert.equal(sent.status,"SENT");assert.equal(sent.version,2);
  await view.getByRole("button",{name:"Edit supplier reply",exact:true}).click();
  const reply=view.getByRole("form",{name:"Edit supplier reply"});
  await reply.getByLabel("Item 1 — Quoted unit price",{exact:true}).fill("1250.1234");
  await reply.getByLabel("Item 1 — Quotation currency",{exact:true}).selectOption("USD");
  await reply.getByRole("button",{name:"Save supplier reply",exact:true}).click();
  await view.getByText("Supplier reply saved.",{exact:true}).waitFor();
  const manual=await get();assert.equal(manual.version,3);assert.equal(manual.lines[0].quotedPrice,"1250.1234");
  await view.getByRole("button",{name:"Preview quotation import",exact:true}).click();
  const preview=view.getByRole("form",{name:"Quotation import preview"});
  rows[1].splice(5,4,"99999999999999.9999","USD","0","Consolidated A");
  rows[2].splice(5,4,"0","PHP","","Consolidated B");
  await preview.getByLabel("Quotation spreadsheet").fill(rows.map(row=>row.map(value=>'"'+value.replace(/"/g,'""')+'"').join("\t")).join("\n"));
  for(const [label,col] of [["Quoted unit price","5"],["Quotation currency","6"],["Supplier lead time (days)","7"],["Supplier note","8"]])await preview.getByLabel("Map "+label,{exact:true}).selectOption(col);
  const beforePreview=await fingerprint();
  await preview.getByRole("button",{name:"Validate quotation preview",exact:true}).click();
  await preview.getByText("2 of 2 rows valid. No quotation saved.",{exact:true}).waitFor();
  assert.equal(await fingerprint(),beforePreview);
  await preview.getByRole("checkbox",{name:"Confirm quotation import",exact:true}).check();
  await preview.getByRole("button",{name:"Import validated quotation",exact:true}).click();
  await view.getByRole("button",{name:"View imported quotation",exact:true}).click();
  const imported=await get(seller);assert.equal(imported.version,4);assert.deepEqual(imported.lines.map(line=>line.quotedPrice),["99999999999999.9999","0"]);
  const stale=await call(seller,"project_leads_rfq_finalize_v1",{p_lead_id:source.leadId,p_id:id,p_expected_version:3});assert.equal(stale.status,409);
  await view.getByRole("button",{name:"Load document library"}).click();
  const quote=pdf("Consolidated supplier original");
  await upload(page,"consolidated-offer.pdf",pdfMime,quote,"QUOTATION");
  await view.getByRole("button",{name:"Replace consolidated-offer.pdf version 1",exact:true}).click();
  const quote2=pdf("Consolidated supplier revised");
  await view.getByLabel("Document file").setInputFiles({name:"consolidated-offer.pdf",mimeType:pdfMime,buffer:quote2});
  await view.getByRole("button",{name:"Upload new version",exact:true}).click();
  await view.getByRole("button",{name:"Download consolidated-offer.pdf version 2",exact:true}).waitFor();
  const stored=await get();assert.equal(stored.version,4);assert.deepEqual(stored.lines,imported.lines);
  const finalize=view.getByRole("button",{name:"Finalize supplier response",exact:true});
  page.once("dialog",dialog=>dialog.accept());await finalize.click();
  await view.getByText("Supplier response finalized.",{exact:true}).waitFor();
  const final=await get(seller);assert.equal(final.status,"REPLIED");assert.equal(final.version,5);assert.ok(final.replyReceivedAt);assert.deepEqual(final.lines,imported.lines);assert.deepEqual(final.sourceVersions,draft.sourceVersions);
  assert.deepEqual(final.history.filter(event=>["rfq.draft.saved","rfq.sent.manual","rfq.reply.saved","rfq.document.uploaded","rfq.replied"].includes(event.action)).map(event=>event.action),["rfq.draft.saved","rfq.sent.manual","rfq.reply.saved","rfq.reply.saved","rfq.document.uploaded","rfq.document.uploaded","rfq.replied"]);
  await sellerPage.reload();
  const sellerView=sellerPage.getByRole("region",{name:"Supplier RFQ workspace"});
  await sellerView.getByRole("button",{name:draft.rfqNo,exact:true}).click();
  await sellerView.getByText("REPLIED · Revision 5",{exact:true}).waitFor();
  await sellerView.getByRole("button",{name:"Load document library"}).click();
  for(const [version,bytes] of [[1,quote],[2,quote2]]){
   const link=sellerView.getByRole("link",{name:"Download file: consolidated-offer.pdf",exact:true});
   const prior=await link.count()?await link.getAttribute("href"):null;
   await sellerView.getByRole("button",{name:"Download consolidated-offer.pdf version "+version,exact:true}).click();
   await sellerPage.waitForFunction(previous=>{const a=Array.from(document.querySelectorAll("a")).find(a=>a.textContent==="Download file: consolidated-offer.pdf");return a&&a.getAttribute("href")!==previous;},prior);
   await link.waitFor();
   assert.deepEqual(Buffer.from(await (await fetch(await link.getAttribute("href"))).arrayBuffer()),bytes);
  }
  const search=await fetch(origin+"/__documents?"+new URLSearchParams({workspace,rfq:id,rfqRevision:"5",operation:"search"}),{method:"POST",headers:{authorization:"Bearer "+seller.token,"content-type":"application/json"},body:"{}"});
  assert.equal(search.status,200);const versions=(await search.json()).items;
  assert.deepEqual(versions.map(row=>[row.fileVersion,row.rfqVersion,row.checksum]),[[2,4,sha(quote2)],[1,4,sha(quote)]]);
  console.log("PROJECT_LEADS_RFQ_M4_CONSOLIDATED_COMMERCIAL_DOCUMENT_PASS",JSON.stringify({rfqRevision:final.version,documents:versions.length}));
  for(const width of [1440,768,390]){
   await sellerPage.setViewportSize({width,height:900});
   const layout=await sellerPage.evaluate(()=>{
    const viewport=innerWidth,width=document.documentElement.scrollWidth;
    const overflow=width>viewport+2?Array.from(document.querySelectorAll("body *")).filter(el=>el.getBoundingClientRect().right>viewport+2).slice(0,12).map(el=>({tag:el.tagName,className:String(el.className),right:Math.round(el.getBoundingClientRect().right)})):[];
    return {viewport,width,overflow};
   });
   assert.ok(layout.width<=layout.viewport+2,"RFQ workspace horizontal overflow at "+width+": "+JSON.stringify(layout));
   console.log("PROJECT_LEADS_RFQ_M4_CONSOLIDATED_VIEWPORT_PASS",width,layout.width);
  }
  assert.equal(await baseline(),original);assert.deepEqual(errors,[]);
  console.log("PROJECT_LEADS_RFQ_M4_CONSOLIDATED_LIFECYCLE_PASS",JSON.stringify({draftRevision:1,sentRevision:2,manualRevision:3,importRevision:4,finalRevision:5,lines:2,documents:2,formats:3,viewports:3}));
 }finally{await page.close();await second.close();}
}
