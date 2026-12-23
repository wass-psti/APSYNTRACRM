import assert from "node:assert/strict";
import {randomBytes,randomUUID,createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {reviewDocumentRecovery} from "../../../services/project-leads-documents/recovery-review.mjs";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createDocumentJournal} from "../../../services/project-leads-documents/journal.mjs";
import {createDocumentListener,documentRoute} from "../../../services/project-leads-documents/listener.mjs";
import {createRequire} from "node:module";
import {Readable} from "node:stream";
import {zipSync,strToU8} from "fflate";
import {createServer} from "vite";
import {chromium} from "playwright";
import {createPrivateDocumentRuntime} from "../../../services/project-leads-documents/runtime.mjs";
import {createSessionVerifier} from "../../../services/project-leads-documents/signed-session.mjs";
import {workspace,clientA,clientB,crmUser,projectUser} from "./document-db-fixture.mjs";
import {qualifyTenderLifecycle} from "./tender-signed-browser.mjs";
import {qualifyHandoverPreparation} from "./handover-signed-browser.mjs";
import {qualifyQuoteLifecycle} from "./quote-issued-browser.mjs";
import {qualifyRfqLifecycle} from "./rfq-consolidated-browser.mjs";

const authUrl=process.env.DOCUMENT_AUTH_URL,databaseUrl=process.env.DOCUMENT_DATABASE_URL;
assert.equal(process.env.CI,"true");
assert.equal(new URL(authUrl).hostname,"127.0.0.1");
assert.equal(new URL(databaseUrl).hostname,"127.0.0.1");
assert.equal(process.env.S3_ENDPOINT,"http://127.0.0.1:9000");
const postgres=createRequire(new URL("../../../services/project-leads-documents/package.json",import.meta.url))("postgres");
const sql=postgres(databaseUrl,{prepare:false,max:2});
const reconciliation=[];
const journalPath=await mkdtemp(join(tmpdir(),"pl-doc-browser-journal-"));
const journal=await createDocumentJournal(journalPath);
const runtime=createPrivateDocumentRuntime({databaseUrl,authUrl,publishableKey:"disposable",reconcile:async entry=>reconciliation.push(entry),journal});
const verify=createSessionVerifier({authUrl,publishableKey:"disposable"});
let browser,server,listener;
const pdfMime="application/pdf",docxMime="application/vnd.openxmlformats-officedocument.wordprocessingml.document",xlsxMime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
function pdf(text) {
  const stream = "BT /F1 12 Tf 20 100 Td (" + text + ") Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "endstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let output = "%PDF-1.4\n";
  const offsets = [];
  for (const [index, value] of objects.entries()) {
    offsets.push(Buffer.byteLength(output));
    output += (index + 1) + " 0 obj\n" + value + "\nendobj\n";
  }
  const start = Buffer.byteLength(output);
  output += "xref\n0 6\n0000000000 65535 f \n" +
    offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n";
  return Buffer.from(output);
}
const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const officeDocument = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const contentTypes = "http://schemas.openxmlformats.org/package/2006/content-types";
function office(parts) {
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(parts).map(([key, value]) => [key, strToU8(value)]))));
}
function docx(text) {
  return office({
    "[Content_Types].xml": '<Types xmlns="' + contentTypes + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="' + relationships + '"><Relationship Id="rId1" Type="' + officeDocument + '/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' + text + '</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'
  });
}
function xlsx(text) {
  return office({
    "[Content_Types].xml": '<Types xmlns="' + contentTypes + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="' + relationships + '"><Relationship Id="rId1" Type="' + officeDocument + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + officeDocument + '"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships xmlns="' + relationships + '"><Relationship Id="rId1" Type="' + officeDocument + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>' + text + '</t></is></c></row></sheetData></worksheet>'
  });
}
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPgT9kCAAGtASh9jUs/AAAAAElFTkSuQmCC", "base64");
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDk6KKK+wPkz//Z", "base64");

async function authCall(path,{method="GET",body,token}={}){
 const result=await fetch(authUrl+path,{method,headers:{...(body?{"content-type":"application/json"}:{}),...(token?{authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
 return {status:result.status,data:await result.json()};
}
async function ready(){
 for(let i=0;i<60;i++){try{const r=await fetch(authUrl+"/health",{signal:AbortSignal.timeout(1000)});if(r.ok)return;}catch{}await new Promise(resolve=>setTimeout(resolve,350));}
 throw Error("Disposable GoTrue unavailable");
}
async function signIn(index){
 const email="document-"+randomBytes(7).toString("hex")+"@example.test",password=randomBytes(24).toString("base64url")+"Aa1!";
 assert.equal((await authCall("/signup",{method:"POST",body:{email,password}})).status,200);
 const login=await authCall("/token?grant_type=password",{method:"POST",body:{email,password}});
 assert.equal(login.status,200);
 const refreshed=await authCall("/token?grant_type=refresh_token",{method:"POST",body:{refresh_token:login.data.refresh_token}});
 assert.equal(refreshed.status,200);
 const token=refreshed.data.access_token,userId=refreshed.data.user.id;
 const claims=await verify("Bearer "+token);
 assert.equal(claims.sub,userId);
 await sql.begin(async tx=>{
  await tx`INSERT INTO public.profiles(id,status) VALUES(${userId}::uuid,'active')`;
  await tx`INSERT INTO public.workspace_members(workspace_id,user_id,active) VALUES(${workspace}::uuid,${userId}::uuid,true)`;
  await tx`UPDATE project_leads.crm_membership SET crm_user_id=${userId}::uuid WHERE crm_user_id=${crmUser(index)}::uuid`;
 });
 return {token,userId,sessionId:claims.session_id};
}
function nodeRequest(req){
 return new Request(new URL(req.url,"http://127.0.0.1"),{method:req.method,headers:req.headers,body:Readable.toWeb(req),duplex:"half"});
}
async function detail(request){
 const claims=await verify(request.headers.get("authorization"));
 const {name,args}=await request.json();
 if(args.p_workspace_id!==workspace)throw Error("Invalid fixture scope");
 return sql.begin(async tx=>{
  await tx`SELECT pg_catalog.set_config('request.jwt.claims',${JSON.stringify(claims)},true)`;
  if(name==="project_leads_client_detail_v1"){
   const [row]=await tx`SELECT public.project_leads_client_detail_v1(${workspace}::uuid,${args.p_client_id}::uuid) AS receipt`;
   return row.receipt;
  }
  if(name==="project_leads_client_records_v1"){
   const [row]=await tx`SELECT public.project_leads_client_records_v1(${workspace}::uuid,${args.p_client_id}::uuid,${args.p_kind}::text,${args.p_limit}::integer,${args.p_cursor_id??null}::uuid) AS receipt`;
   return row.receipt;
  }
  // New lifecycle fixture calls only these existing native RPCs as the signed authenticated role.
  await tx`SET LOCAL ROLE authenticated`;
  const a=args;
  let rows;
  switch(name){
   case "project_leads_registry_v1": rows=await tx`SELECT public.project_leads_registry_v1(${workspace}::uuid,${a.p_limit}::integer,${a.p_cursor_at}::timestamptz,${a.p_cursor_id}::uuid,${a.p_query}::text,${a.p_stage}::text) AS receipt`;break;
   case "project_leads_boq_v1": rows=await tx`SELECT public.project_leads_boq_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_limit}::integer,${a.p_offset}::integer) AS receipt`;break;
   case "project_leads_catalog_v1": rows=await tx`SELECT public.project_leads_catalog_v1(${workspace}::uuid,${a.p_kind}::text,${a.p_id}::uuid,${a.p_product_id}::uuid,${a.p_query}::text,${a.p_limit}::integer,${a.p_offset}::integer) AS receipt`;break;
   case "project_leads_rfq_v1": rows=await tx`SELECT public.project_leads_rfq_v1(${workspace}::uuid,${a.p_id}::uuid,${a.p_lead_id}::uuid,${a.p_limit}::integer,${a.p_offset}::integer) AS receipt`;break;
   case "project_leads_rfq_write_v1": rows=await tx`SELECT public.project_leads_rfq_write_v1(${workspace}::uuid,${a.p_operation}::text,${a.p_lead_id}::uuid,${a.p_lead_version}::integer,${a.p_id}::uuid,${a.p_expected_version}::integer,${a.p_supplier_ids}::uuid[],${a.p_line_ids}::uuid[],${a.p_reply_due_date}::date,${a.p_currency}::text,${a.p_notes}::text,${a.p_request_id}::uuid) AS receipt`;break;
   case "project_leads_rfq_reply_v1": rows=await tx`SELECT public.project_leads_rfq_reply_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_id}::uuid,${a.p_expected_version}::integer,${tx.json(a.p_lines)}::jsonb) AS receipt`;break;
   case "project_leads_rfq_finalize_v1": rows=await tx`SELECT public.project_leads_rfq_finalize_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_id}::uuid,${a.p_expected_version}::integer) AS receipt`;break;
   case "project_leads_quotes_v1": rows=await tx`SELECT public.project_leads_quotes_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_quote_id}::uuid,${a.p_limit}::integer,${a.p_offset}::integer,${a.p_query}::text) AS receipt`;break;
   case "project_leads_quote_preview_v1": rows=await tx`SELECT public.project_leads_quote_preview_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_expected_version}::integer,${tx.json(a.p_fields)}::jsonb) AS receipt`;break;
   case "project_leads_quote_write_v1": rows=await tx`SELECT public.project_leads_quote_write_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_expected_version}::integer,${a.p_operation}::text,${a.p_quote_id}::uuid,${a.p_quote_version}::integer,${tx.json(a.p_fields)}::jsonb) AS receipt`;break;
   case "project_leads_quote_config_v1": rows=await tx`SELECT public.project_leads_quote_config_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_operation}::text,${tx.json(a.p_fields)}::jsonb) AS receipt`;break;
   case "project_leads_quote_draft_document_v1": rows=await tx`SELECT public.project_leads_quote_draft_document_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_quote_id}::uuid,${a.p_quote_version}::integer) AS receipt`;break;
   case "project_leads_change_stage_v1": rows=await tx`SELECT public.project_leads_change_stage_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_expected_version}::integer,${tx.json(a.p_fields)}::jsonb) AS receipt`;break;
   case "project_leads_tenders_v1": rows=await tx`SELECT public.project_leads_tenders_v1(${workspace}::uuid,${a.p_lead_id}::uuid) AS receipt`;break;
   case "project_leads_tender_write_v1": rows=await tx`SELECT public.project_leads_tender_write_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_id}::uuid,${a.p_expected_version}::integer,${tx.json(a.p_fields)}::jsonb) AS receipt`;break;
   case "project_leads_handover_v1": rows=await tx`SELECT public.project_leads_handover_v1(${workspace}::uuid,${a.p_lead_id}::uuid) AS receipt`;break;
   case "project_leads_handover_write_v1": rows=await tx`SELECT public.project_leads_handover_write_v1(${workspace}::uuid,${a.p_lead_id}::uuid,${a.p_expected_version}::integer,${a.p_operation}::text,${tx.json(a.p_fields)}::jsonb) AS receipt`;break;
   default: throw Error("Unexpected fixture RPC");
  }
  return rows[0].receipt;
 });
}
async function send(req,res,next){
 const path=new URL(req.url,"http://127.0.0.1").pathname;
 if(path!=="/__documents"&&path!=="/__document-detail")return next();
 try{
  const request=nodeRequest(req);
  const response=path==="/__documents"?await fetch("http://127.0.0.1:"+listener.address().port+documentRoute+new URL(request.url).search,{method:"POST",headers:{"authorization":request.headers.get("authorization")??"","content-type":request.headers.get("content-type")??"application/json"},body:request.body,duplex:"half",redirect:"error"}):new Response(JSON.stringify(await detail(request)),{headers:{"content-type":"application/json"}});
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
 }catch(error){
  const status=error.code==="PT409"?409:error.code==="PT404"?404:error.code==="42501"?403:typeof error.code==="string"&&error.code.startsWith("22")?400:503;
  res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify({code:error.code,message:error.message??"Disposable transport failed"}));
 }
}
function sha(bytes){return createHash("sha256").update(bytes).digest("hex");}
async function open(context,actor,origin){
 const page=await context.newPage();
 await page.addInitScript(fixture=>{window.documentAcceptanceFixture=fixture;},{...actor,clientId:clientA,storageOrigin:process.env.S3_ENDPOINT});
 await page.goto(origin+"/frontend/tests/fixtures/project-leads-documents.html");
 await page.getByRole("heading",{name:"Document client A",exact:true}).waitFor();
 await page.getByRole("button",{name:"Load document library"}).click();
 return page;
}
async function upload(page,name,mimeType,buffer,category="OTHER"){
 await page.getByLabel("Document category").selectOption(category);
 await page.getByLabel("Document file").setInputFiles({name,mimeType,buffer});
 await page.getByRole("button",{name:"Upload document",exact:true}).click();
 await page.getByText(name+" · version 1 uploaded.",{exact:true}).waitFor();
 await page.getByRole("row").filter({hasText:name}).first().waitFor();
}
async function request(origin,actor,operation,body,client=clientA){
 const params=new URLSearchParams({workspace,client,operation});
 return fetch(origin+"/__documents?"+params,{method:"POST",headers:{authorization:"Bearer "+actor.token,"content-type":"application/json"},body:JSON.stringify(body)});
}

try{
 await ready();
 listener=createDocumentListener(runtime.handle);
 await new Promise(resolve=>listener.listen(0,"127.0.0.1",resolve));
 const admin=await signIn(1),viewer=await signIn(4);
 assert.notEqual(admin.userId,viewer.userId);
 assert.notEqual(admin.token,viewer.token);
 server=await createServer({configFile:false,logLevel:"error",server:{host:"127.0.0.1",port:0},plugins:[{name:"disposable-document-gateway",configureServer(vite){
  // Match the deployed root-relative shared vendor asset route for source-module fixtures.
  vite.middlewares.use((req,res,next)=>{
   if(req.url==="/vendor/frt-pdf-engine.js")req.url="/frontend/vendor/frt-pdf-engine.js";
   next();
  });
  vite.middlewares.use(send);
 }}]});
 await server.listen();const origin="http://127.0.0.1:"+server.httpServer.address().port;
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:900}});
 const page=await open(context,admin,origin);
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const original=pdf("Hydraulic browser scope");
 const files=[["browser.pdf",pdfMime,original,"DRAWING"],["browser.docx",docxMime,docx("Engineering browser proposal"),"OTHER"],["browser.xlsx",xlsxMime,xlsx("Delivery browser schedule"),"OTHER"],["browser.png","image/png",png,"PHOTO"],["browser.jpg","image/jpeg",jpeg,"PHOTO"]];
 for(const [filename,mime,bytes,category] of files)await upload(page,filename,mime,bytes,category);
 const initial=await (await request(origin,admin,"search",{query:""})).json();
 assert.equal(initial.actor.id,projectUser(1));assert.equal(initial.crmUserId,admin.userId);assert.equal(initial.items.length,5);
 for(const [filename,mime,bytes] of files){
  const record=initial.items.find(row=>row.filename===filename);
  assert.equal(record.checksum,sha(bytes));assert.equal(record.sizeBytes,bytes.length);
  await page.getByRole("button",{name:"Download "+filename+" version 1",exact:true}).click();
  const link=page.getByRole("link",{name:"Download file: "+filename,exact:true});
  await link.waitFor();
  const downloaded=await fetch(await link.getAttribute("href"));
  assert.equal(downloaded.status,200);assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),bytes);
  assert.match(downloaded.headers.get("content-disposition"),/^attachment/);
 }
 // Genuine browser download through the visible signed link.
 const downloadPromise=page.waitForEvent("download");
 await page.getByRole("link",{name:"Download file: browser.jpg",exact:true}).click();
 const downloaded=await downloadPromise;
 assert.deepEqual(await readFile(await downloaded.path()),jpeg);
 console.log("DOCUMENT_BROWSER_FIVE_FORMATS_AND_DOWNLOAD_PASS");

 for(const query of ["browser.pdf","DRAWING","Hydraulic browser scope","Engineering browser proposal","Delivery browser schedule"]){
  await page.getByLabel("Search documents",{exact:true}).fill(query);
  await page.getByRole("button",{name:"Search documents",exact:true}).click();
  await page.getByRole("region",{name:"Document versions"}).waitFor();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Document versions"] tbody')?.children.length===1);
 }
 await page.getByRole("button",{name:"Refresh documents",exact:true}).click();
 await page.getByRole("button",{name:"Preview browser.png version 1",exact:true}).waitFor();
 await page.getByRole("button",{name:"Preview browser.pdf version 1",exact:true}).click();
 const pdfLink=page.getByRole("link",{name:"Open preview: browser.pdf",exact:true});await pdfLink.waitFor();
 const pdfResponse=await fetch(await pdfLink.getAttribute("href"));assert.match(pdfResponse.headers.get("content-disposition"),/^inline/);assert.deepEqual(Buffer.from(await pdfResponse.arrayBuffer()),original);
 await page.getByRole("button",{name:"Preview browser.png version 1",exact:true}).click();
 const imageLink=page.getByRole("link",{name:"Open preview: browser.png",exact:true});await imageLink.waitFor();
 const imagePagePromise=context.waitForEvent("page");await imageLink.click();const imagePage=await imagePagePromise;
 await imagePage.waitForFunction(()=>document.querySelector("img")?.naturalWidth===1);await imagePage.close();
 console.log("DOCUMENT_BROWSER_SEARCH_AND_PREVIEW_PASS");

 const revised=pdf("Revised browser document");
 await page.getByRole("button",{name:"Replace browser.pdf version 1",exact:true}).click();
 await page.getByLabel("Document file").setInputFiles({name:"browser.pdf",mimeType:pdfMime,buffer:revised});
 await page.getByRole("button",{name:"Upload new version",exact:true}).click();
 await page.getByText("browser.pdf · version 2 uploaded.",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Download browser.pdf version 2",exact:true}).waitFor();
 await page.getByRole("button",{name:"Replace browser.pdf version 1",exact:true}).click();
 await page.getByLabel("Document file").setInputFiles({name:"browser.pdf",mimeType:pdfMime,buffer:revised});
 await page.getByRole("button",{name:"Upload new version",exact:true}).click();
 await page.getByRole("alert").filter({hasText:"Document version changed"}).waitFor();
 await page.getByRole("button",{name:"Download browser.pdf version 1",exact:true}).waitFor();
 await page.getByRole("button",{name:"Download browser.pdf version 1",exact:true}).click();
 const prior=await fetch(await page.getByRole("link",{name:"Download file: browser.pdf",exact:true}).getAttribute("href"));
 assert.deepEqual(Buffer.from(await prior.arrayBuffer()),original);
 const history=await (await request(origin,admin,"search",{query:"browser.pdf"})).json();
 assert.deepEqual(history.items.map(row=>row.fileVersion),[2,1]);
 console.log("DOCUMENT_BROWSER_VERSION_AND_CONFLICT_PASS");

 await page.getByLabel("Document file").setInputFiles({name:"rejected.pdf",mimeType:pdfMime,buffer:Buffer.concat([original,Buffer.from("PLPDE_CI_SCAN_MARKER")])});
 await page.getByRole("button",{name:"Upload document",exact:true}).click();
 await page.getByRole("alert").filter({hasText:"Invalid or rejected document"}).waitFor();
 const port=process.env.CLAMD_PORT;process.env.CLAMD_PORT="1";
 try{
  await page.getByLabel("Document file").setInputFiles({name:"offline.pdf",mimeType:pdfMime,buffer:original});
  await page.getByRole("button",{name:"Upload document",exact:true}).click();
  await page.getByRole("alert").filter({hasText:"Document service unavailable"}).waitFor();
 }finally{if(port===undefined)delete process.env.CLAMD_PORT;else process.env.CLAMD_PORT=port;}
 const [counts]=await sql`SELECT (SELECT count(*) FROM project_leads.stored_files)::int files,(SELECT count(*) FROM project_leads.attachments)::int attachments,(SELECT count(*) FROM project_leads.audit_logs)::int audit`;
 assert.deepEqual({...counts},{files:6,attachments:6,audit:6});assert.deepEqual(reconciliation,[]);assert.deepEqual(await journal.pending(),[]);
 console.log("DOCUMENT_BROWSER_PROCESSING_FAILURE_PASS");

 // Recreate the post-PUT / uncertain-commit journal state in an isolated child
 // and terminate that process abruptly. Review actual database references,
 // including the previous committed version, without deleting any object.
 const [stored]=await sql`SELECT "storageKey" FROM project_leads.stored_files WHERE id=${initial.items.find(row=>row.filename==="browser.pdf").fileId}::uuid`;
 assert.ok(stored?.storageKey);
 const missingKey="library_client/"+clientA+"/"+randomUUID();
 const journalModule=new URL("../../../services/project-leads-documents/journal.mjs",import.meta.url).href;
 const child=spawnSync(process.execPath,["--input-type=module","-e",
  "const {createDocumentJournal}=await import(process.argv[1]);const j=await createDocumentJournal(process.argv[2]);await j.begin(process.argv[3]);await j.report({key:process.argv[3],reason:'commit-outcome-unknown'});await j.begin(process.argv[4]);process.kill(process.pid,'SIGKILL');",
  journalModule,journalPath,stored.storageKey,missingKey],{encoding:"utf8",timeout:10000});
 assert.equal(child.signal,"SIGKILL");
 const reopened=await createDocumentJournal(journalPath);
 const reviewed=await reviewDocumentRecovery(reopened,sql);
 assert.equal(reviewed.length,2);
 assert.equal(reviewed.find(row=>row.key===stored.storageKey).disposition,"referenced-retain");
 assert.equal(reviewed.find(row=>row.key===missingKey).disposition,"unreferenced-review-required");
 assert.equal((await reopened.pending()).length,2);
 await page.getByRole("button",{name:"Download browser.pdf version 1",exact:true}).click();
 const retained=await fetch(await page.getByRole("link",{name:"Download file: browser.pdf",exact:true}).getAttribute("href"));
 assert.deepEqual(Buffer.from(await retained.arrayBuffer()),original);
 const [afterReview]=await sql`SELECT (SELECT count(*) FROM project_leads.stored_files)::int files,(SELECT count(*) FROM project_leads.attachments)::int attachments,(SELECT count(*) FROM project_leads.audit_logs)::int audit`;
 assert.deepEqual({...afterReview},{files:6,attachments:6,audit:6});
 console.log("DOCUMENT_RECOVERY_PROCESS_INTERRUPTION_DATABASE_REFERENCE_PASS");

 // RFQ-specific association uses the same real private listener and storage.
 const rfqA="91000000-0000-4000-8000-000000000001",rfqB="91000000-0000-4000-8000-000000000002";
 await sql.begin(async tx=>{
  const [stage]=await tx`INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'rfq-doc-fixture','RFQ document fixture',999,now()) RETURNING id`;
  const [lead]=await tx`INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","updatedAt") VALUES(gen_random_uuid(),'RFQ-DOC-LEAD','RFQ document lead',${stage.id}::uuid,now()) RETURNING id`;
  const [supplier]=await tx`INSERT INTO project_leads.suppliers(id,name,"normalizedName","updatedAt") VALUES(gen_random_uuid(),'RFQ document supplier','rfq document supplier',now()) RETURNING id`;
  for(const [i,id] of [rfqA,rfqB].entries())await tx`INSERT INTO project_leads.rfqs(id,"leadId","supplierId","rfqNo",status,version,"updatedAt") VALUES(${id}::uuid,${lead.id}::uuid,${supplier.id}::uuid,${'RFQ-DOC-'+i},'SENT',3,now())`;
 });
 const rfqFingerprint=async()=>JSON.stringify(await sql`SELECT (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM project_leads.rfqs r) rfqs,(SELECT jsonb_agg(to_jsonb(b) ORDER BY id) FROM project_leads.boq_lines b) boq,(SELECT jsonb_agg(to_jsonb(l) ORDER BY id) FROM project_leads.rfq_lines l) lines`);
 await sql.begin(async tx=>{
  const [unit]=await tx`INSERT INTO project_leads.units(id,code,label,"updatedAt") VALUES(gen_random_uuid(),'rfq-doc-unit','pc',now()) RETURNING id`;
  const [rfq]=await tx`SELECT "leadId" FROM project_leads.rfqs WHERE id=${rfqA}::uuid`;
  const [boq]=await tx`INSERT INTO project_leads.boq_lines(id,"leadId",position,description,quantity,"unitId","updatedAt") VALUES(gen_random_uuid(),${rfq.leadId}::uuid,1,'Original source',1.2345,${unit.id}::uuid,now()) RETURNING id`;
  await tx`INSERT INTO project_leads.rfq_lines(id,"rfqId","boqLineId",description,quantity,unit,"updatedAt") VALUES(gen_random_uuid(),${rfqA}::uuid,${boq.id}::uuid,'Original source',1.2345,'pc',now())`;
 });
 const sourceBefore=await rfqFingerprint();
 const rfqPage=await context.newPage();
 await rfqPage.addInitScript(data=>{window.documentAcceptanceFixture=data;},{...admin,rfqId:rfqA,rfqRevision:3,storageOrigin:process.env.S3_ENDPOINT});
 await rfqPage.goto(origin+"/frontend/tests/fixtures/project-leads-documents.html");
 await rfqPage.getByRole("button",{name:"Load document library"}).click();
 const quote=pdf("Supplier offer revision one");
 // Report the actual HTTP rejection rather than a generic UI timeout.
 const firstUpload=rfqPage.waitForResponse(response=>new URL(response.url()).searchParams.get("rfq")===rfqA&&new URL(response.url()).searchParams.get("operation")==="upload");
 const uploadAction=upload(rfqPage,"supplier-offer.pdf",pdfMime,quote,"QUOTATION");
 const firstResponse=await firstUpload;
 assert.equal(firstResponse.status(),200,await firstResponse.text());
 await uploadAction;
 const rfqRequest=(operation,body,id=rfqA)=>fetch(origin+"/__documents?"+new URLSearchParams({workspace,rfq:id,rfqRevision:"3",operation}),{method:"POST",headers:{authorization:"Bearer "+admin.token,"content-type":"application/json"},body:JSON.stringify(body)});
 const first=await (await rfqRequest("search",{})).json();
 assert.equal(first.rfqId,rfqA);assert.equal(first.items.length,1);assert.equal(first.items[0].rfqVersion,3);assert.equal(first.items[0].checksum,sha(quote));
 assert.equal((await rfqRequest("download",{attachmentId:first.items[0].id},rfqB)).status,404);
 const seller=await signIn(2);
 const sellerRead=await fetch(origin+"/__documents?"+new URLSearchParams({workspace,rfq:rfqA,rfqRevision:"3",operation:"search"}),{method:"POST",headers:{authorization:"Bearer "+seller.token,"content-type":"application/json"},body:"{}"});
 assert.equal(sellerRead.status,200);assert.deepEqual((await sellerRead.json()).items,first.items);
 const staleUpload=await fetch(origin+"/__documents?"+new URLSearchParams({workspace,rfq:rfqA,rfqRevision:"2",operation:"upload",expectedVersion:"0",filename:"stale-offer.pdf",category:"QUOTATION"}),{method:"POST",headers:{authorization:"Bearer "+admin.token,"content-type":pdfMime},body:quote});
 assert.equal(staleUpload.status,409);
 assert.equal((await (await rfqRequest("search",{})).json()).items.length,1);
 assert.equal((await journal.pending()).length,2,"Rejected RFQ upload left an unresolved object journal entry");
 await rfqPage.getByRole("button",{name:"Preview supplier-offer.pdf version 1",exact:true}).click();
 const quoteLink=rfqPage.getByRole("link",{name:"Open preview: supplier-offer.pdf"});await quoteLink.waitFor();
 const quoteResponse=await fetch(await quoteLink.getAttribute("href"));assert.deepEqual(Buffer.from(await quoteResponse.arrayBuffer()),quote);
 await rfqPage.getByRole("button",{name:"Download supplier-offer.pdf version 1",exact:true}).click();
 const actualDownload=rfqPage.waitForEvent("download");await rfqPage.getByRole("link",{name:"Download file: supplier-offer.pdf"}).click();
 assert.deepEqual(await readFile(await (await actualDownload).path()),quote);
 await rfqPage.getByRole("button",{name:"Replace supplier-offer.pdf version 1",exact:true}).click();
 await rfqPage.getByLabel("Document file").setInputFiles({name:"supplier-offer.pdf",mimeType:pdfMime,buffer:quote});
 await rfqPage.getByRole("button",{name:"Upload new version",exact:true}).click();
 await rfqPage.getByRole("alert").filter({hasText:"Document version changed"}).waitFor();
 assert.equal((await (await rfqRequest("search",{})).json()).items.length,1);
 await rfqPage.getByRole("button",{name:"Replace supplier-offer.pdf version 1",exact:true}).click();
 const quote2=pdf("Supplier offer revision two");
 await rfqPage.getByLabel("Document file").setInputFiles({name:"supplier-offer.pdf",mimeType:pdfMime,buffer:quote2});
 await rfqPage.route("**/__documents?*",async route=>{
  if(new URL(route.request().url()).searchParams.get("operation")!=="upload")return route.continue();
  const receipt=await route.fetch();assert.equal(receipt.status(),200);await route.abort();
 });
 await rfqPage.getByRole("button",{name:"Upload new version",exact:true}).click();
 await rfqPage.getByText(/Upload outcome uncertain/).waitFor();
 await rfqPage.getByRole("button",{name:"Download supplier-offer.pdf version 2",exact:true}).waitFor();
 await rfqPage.unroute("**/__documents?*");
 await rfqPage.reload();await rfqPage.getByRole("button",{name:"Load document library"}).click();
 await rfqPage.getByRole("button",{name:"Download supplier-offer.pdf version 2",exact:true}).waitFor();
 const versions=(await (await rfqRequest("search",{})).json()).items;
 assert.deepEqual(versions.map(row=>row.fileVersion),[2,1]);assert.equal(versions[0].checksum,sha(quote2));
 assert.equal(await rfqFingerprint(),sourceBefore);
 const priorLink=await (await rfqRequest("download",{attachmentId:versions[1].id})).json();
 assert.deepEqual(Buffer.from(await (await fetch(priorLink.url)).arrayBuffer()),quote);
 const [rfqCounts]=await sql`SELECT (SELECT count(*) FROM project_leads.attachments WHERE "ownerType"='rfq')::int attachments,(SELECT count(*) FROM project_leads.stored_files WHERE "storageKey" LIKE 'rfq/%')::int files`;
 assert.deepEqual({...rfqCounts},{attachments:2,files:2});
 assert.equal((await journal.pending()).length,2);
 assert.equal((await (await request(origin,admin,"search",{})).json()).items.length,6);
 const audit=await sql`SELECT diff FROM project_leads.audit_logs WHERE "entityType"='rfq' AND "entityId"=${rfqA}::uuid AND action='rfq.document.uploaded'`;
 assert.equal(audit.length,2);assert.ok(audit.every(row=>row.diff.rfqVersion===3));
 await rfqPage.close();
 console.log("PROJECT_LEADS_RFQ_M4_DOCUMENT_ASSOCIATION_PASS");
 await qualifyRfqLifecycle({sql,context,browser,origin,admin,seller,workspace,pdf,pdfMime,sha,upload});
 const engineer=await signIn(3);
 await qualifyQuoteLifecycle({sql,context,browser,origin,accounts:[admin,seller,engineer,viewer],workspace,clientA,sha,runDue:at=>runtime.runQuoteDue(at)});

 await qualifyTenderLifecycle({sql,context,origin,accounts:[admin,seller,engineer,viewer],workspace,clientA,pdf,docx,xlsx,sha});
 await qualifyHandoverPreparation({sql,context,origin,accounts:[admin,seller,engineer,viewer],workspace,clientA});
 const viewerContext=await browser.newContext();
 const viewerPage=await open(viewerContext,viewer,origin);
 await viewerPage.getByRole("button",{name:"Download browser.pdf version 2",exact:true}).waitFor();
 assert.equal(await viewerPage.getByLabel("Document file").count(),0);
 assert.equal((await request(origin,viewer,"search",{query:""})).status,200);
 const other=await request(origin,viewer,"download",{attachmentId:history.items[0].id},clientB);assert.equal(other.status,404);
 const forged={...viewer,token:viewer.token.slice(0,-10)+"AAAAAAAAAA"};
 assert.equal((await request(origin,forged,"search",{})).status,401);
 await sql`DELETE FROM auth.sessions WHERE id=${viewer.sessionId}::uuid`;
 assert.equal((await request(origin,viewer,"search",{})).status,401);
 await viewerContext.close();
 assert.deepEqual(errors,[]);
 console.log("DOCUMENT_BROWSER_REAL_SESSION_SCOPE_AND_REVOCATION_PASS");
 await context.close();
}finally{
 await browser?.close();await server?.close();if(listener)await new Promise(resolve=>listener.close(resolve));await runtime.close();await sql.end({timeout:5});await rm(journalPath,{recursive:true,force:true});
}
