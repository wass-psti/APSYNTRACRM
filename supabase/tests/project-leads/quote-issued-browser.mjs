import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";

// Actual GoTrue sessions, isolated PostgreSQL, scanner, storage and Mailpit.
export async function qualifyQuoteLifecycle({sql,context,browser,origin,accounts,workspace,clientA,sha,runDue}){
 const roles=["admin","sales_estimator","engineer","viewer"],admin=accounts[0];
 const source=await sql.begin(async tx=>{
  const [stage]=await tx`SELECT id FROM project_leads.stage_definitions ORDER BY id LIMIT 1`;
  await tx`INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'quoted','Quoted',13,now()),(gen_random_uuid(),'po_received','PO received',14,now()) ON CONFLICT(key) DO NOTHING`;
  const [unit]=await tx`SELECT id FROM project_leads.units ORDER BY id LIMIT 1`;
  const [contact]=await tx`INSERT INTO project_leads.contacts(id,"clientId",name,email,"updatedAt") VALUES(gen_random_uuid(),${clientA}::uuid,'Quotation test contact','quotation-customer@example.test',now()) RETURNING id`;
  const [lead]=await tx`INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","contactId","quoteCurrencyCode","updatedAt") VALUES(gen_random_uuid(),'ACT03-ISSUE','Issued quotation fixture',${stage.id}::uuid,${clientA}::uuid,${contact.id}::uuid,'PHP',now()) RETURNING id`;
  await tx`INSERT INTO project_leads.boq_lines(id,"leadId",position,description,quantity,"unitId","buyingPrice","buyingCurrencyCode","priceStatus",note,"updatedAt") VALUES(gen_random_uuid(),${lead.id}::uuid,1,'Issued customer item',2,${unit.id}::uuid,100,'PHP','PRICED','ACT03 PRIVATE NOTE',now())`;
  return {leadId:lead.id,contactId:contact.id};
 });
 const call=async(account,name,args)=>{const r=await fetch(origin+"/__document-detail",{method:"POST",headers:{authorization:"Bearer "+account.token,"content-type":"application/json"},body:JSON.stringify({name,args:{p_workspace_id:workspace,...args}})});return {status:r.status,data:await r.json()};};
 const read=async(account=admin)=>{const r=await call(account,"project_leads_quotes_v1",{p_lead_id:source.leadId,p_quote_id:null,p_limit:25,p_offset:0,p_query:""});assert.equal(r.status,200,JSON.stringify(r.data));return r.data;};
 const request=async(account,id,operation,body)=>{const r=await fetch(origin+"/__documents?"+new URLSearchParams({workspace,quote:id,operation}),{method:"POST",headers:{authorization:"Bearer "+account.token,"content-type":"application/json"},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
 const open=async(account,i)=>{const page=await context.newPage();await page.addInitScript(v=>{window.documentAcceptanceFixture=v;},{...account,quoteLeadId:source.leadId,quoteRole:roles[i],storageOrigin:process.env.S3_ENDPOINT});await page.goto(origin+"/frontend/tests/fixtures/project-leads-documents.html");return page;};
 const metrics=async()=>{const r=await call(admin,"project_leads_client_detail_v1",{p_client_id:clientA});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.metrics;};
 const baseline=await metrics();
 const page=await open(admin,0);
 const panel=page.getByRole("region",{name:"Quotes workspace"}),editor=panel.getByRole("form",{name:"Quotation editor"});
 await editor.getByLabel("Letterhead name",{exact:true}).fill("Issued Test Company");
 await editor.getByLabel("Payment terms",{exact:true}).fill("30 days");
 await editor.getByRole("button",{name:"Preview quotation",exact:true}).click();
 await editor.getByText("Quotation ready.",{exact:true}).waitFor();
 await editor.getByRole("button",{name:"Save draft",exact:true}).click();
 await panel.getByText("Quotation saved.",{exact:true}).waitFor();
 let state=await read(),row=state.items[0];assert.equal(row.status,"DRAFT");
 const firstId=row.id,firstReference=row.quoteNo+"-R"+row.revision;
 const issue=async(current)=>{
  const payload={leadId:source.leadId,contactId:source.contactId,leadVersion:current.lead.version,quoteVersion:current.items[0].version};
  const id=current.items[0].id;
  const result=await request(admin,id,"issue",payload);assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.delivery.delivery,"CAPTURED_BY_DISPOSABLE_MAILBOX");assert.equal(result.data.quote.status,"SENT");
  const stale=await request(admin,id,"issue",payload);assert.equal(stale.status,409,JSON.stringify(stale.data));
  return result.data;
 };
 const stage=(version,key)=>call(admin,"project_leads_change_stage_v1",{p_lead_id:source.leadId,p_expected_version:version,p_fields:{stageKey:key}});
 assert.equal((await stage(state.lead.version,"quoted")).status,409);
 assert.equal((await stage(state.lead.version,"po_received")).status,409);
 const first=await issue(state);
 const quoted=await stage(first.lead.version,"quoted");assert.equal(quoted.status,200,JSON.stringify(quoted.data));assert.equal(quoted.data.lead.stage.key,"quoted");
 assert.equal((await stage(quoted.data.lead.version,"po_received")).status,409);
 const firstMetrics=await metrics();assert.equal(firstMetrics.quoteCount,baseline.quoteCount+1);
 async function getOriginal(account,id,format){
  const result=await request(account,id,"download",{format});assert.equal(result.status,200,JSON.stringify(result.data));
  const response=await fetch(result.data.url);assert.equal(response.status,200);const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(sha(bytes),result.data.checksum);assert.equal(bytes.length,result.data.sizeBytes);
  return {bytes,checksum:result.data.checksum,filename:result.data.filename};
 }
 const originals={pdf:await getOriginal(admin,firstId,"pdf"),docx:await getOriginal(admin,firstId,"docx")};
 assert.equal(first.delivery.checksum,originals.pdf.checksum);
 const pdfText=spawnSync("pdftotext",["-","-"],{input:originals.pdf.bytes});assert.equal(pdfText.status,0,pdfText.stderr.toString());
 const docxText=spawnSync("python3",["-c","import sys,io,zipfile,xml.etree.ElementTree as E; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; assert {'[Content_Types].xml','_rels/.rels','word/document.xml'} <= set(z.namelist()); print(' '.join(n.text or '' for n in E.fromstring(z.read('word/document.xml')).iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t')))"],{input:originals.docx.bytes});assert.equal(docxText.status,0,docxText.stderr.toString());
 for(const extracted of [pdfText,docxText]){const value=extracted.stdout.toString().replace(/\s+/g,"");for(const expected of ["IssuedTestCompany","Issuedcustomeritem","30days"])assert.ok(value.includes(expected),expected);assert.ok(!value.includes("ACT03PRIVATENOTE"));}
 await panel.getByRole("button",{name:"Refresh quotations",exact:true}).click();
 await panel.getByText(firstReference,{exact:true}).waitFor();
 await panel.getByRole("article").filter({hasText:firstReference}).getByRole("button",{name:"Create revision",exact:true}).click();
 await editor.getByLabel("Payment terms",{exact:true}).fill("45 days");
 await editor.getByRole("button",{name:"Preview quotation",exact:true}).click();await editor.getByText("Quotation ready.",{exact:true}).waitFor();
 await editor.getByRole("button",{name:"Save draft",exact:true}).click();await panel.getByText("Quotation saved.",{exact:true}).waitFor();
 state=await read();row=state.items.find(x=>x.revision===2);assert.ok(row);assert.equal(state.items.find(x=>x.id===firstId).status,"SENT");
 assert.deepEqual((await metrics()).quoteValuesByCurrency,firstMetrics.quoteValuesByCurrency);
 // Use explicit revision selection rather than relying on list ordering.
 const second=await issue({...state,items:[row]});
 state=await read();assert.equal(state.items.find(x=>x.id===firstId).status,"SUPERSEDED");assert.equal(state.items.find(x=>x.id===row.id).status,"SENT");
 const [follow]=await sql`SELECT count(*) FILTER(WHERE "quoteId"=${firstId}::uuid AND status='CANCELLED')::int AS cancelled,count(*) FILTER(WHERE "quoteId"=${row.id}::uuid AND status='SCHEDULED')::int AS scheduled FROM project_leads.quote_follow_ups WHERE "leadId"=${source.leadId}::uuid`;
 assert.deepEqual({...follow},{cancelled:3,scheduled:3});
 assert.equal((await metrics()).quoteCount,firstMetrics.quoteCount);
 const dueAt=new Date(Date.parse(second.quote.sentAt)+4*86400000);
 assert.equal((await runDue(dueAt)).reminders,1);
 assert.equal((await runDue(dueAt)).reminders,0);
 await page.close();
 for(const [i,account] of accounts.entries()){
  const rolePage=await open(account,i),view=rolePage.getByRole("region",{name:"Quotes workspace"}),card=view.getByRole("article").filter({hasText:firstReference});
  await card.getByText(firstReference,{exact:true}).waitFor();
  for(const format of ["pdf","docx"]){
   const fetched=await getOriginal(account,firstId,format);assert.deepEqual(fetched.bytes,originals[format].bytes);
   await card.getByRole("button",{name:"Get original "+format.toUpperCase(),exact:true}).click();
   const link=card.getByRole("link",{name:"Download original "+fetched.filename,exact:true});await link.waitFor();
   const bytes=Buffer.from(await (await fetch(await link.getAttribute("href"))).arrayBuffer());assert.deepEqual(bytes,fetched.bytes);
  }
  for(const width of [390,768,1440]){await rolePage.setViewportSize({width,height:844});assert.ok(await view.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Issued quotation overflow "+roles[i]+" "+width);}
  console.log("PROJECT_LEADS_ACT_03_ISSUED_ROLE_PASS",roles[i]);await rolePage.close();
 }
 const expiryAt=new Date(Date.parse(second.quote.validityDate+"T16:00:00Z")+1000);
 assert.equal((await runDue(expiryAt)).expired,1);
 assert.equal((await runDue(expiryAt)).expired,0);
 const expired=await read();assert.equal(expired.items.find(x=>x.id===row.id).status,"EXPIRED");
 assert.equal((await metrics()).quoteCount,baseline.quoteCount);
 assert.deepEqual((await getOriginal(accounts[3],firstId,"pdf")).bytes,originals.pdf.bytes);
 const mailbox=await (await fetch("http://127.0.0.1:8025/api/v1/messages?limit=100")).json();
 for(const receipt of [first,second])assert.ok(mailbox.messages.some(m=>m.ID===receipt.delivery.messageId));
 console.log("PROJECT_LEADS_ACT_03_ISSUED_BROWSER_PASS",{roles:4,viewports:12,pdf:true,docx:true,immutable:true,mailboxMessages:2,followups:true,expiry:true,reporting:true});
}
