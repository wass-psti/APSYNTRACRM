import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {randomUUID,createHash} from "node:crypto";
import {zipSync,strToU8,unzipSync,strFromU8} from "fflate";
import {createNativeProcurement} from "../../../frontend/apps/ProjectLeads/native-procurement.js";
import {createNativeTenderDocuments,TENDER_BUCKET} from "../../../frontend/apps/ProjectLeads/native-tender-documents.js";
import {createNativeLeadDocuments,LEAD_DOCUMENT_BUCKET} from "../../../frontend/apps/ProjectLeads/native-lead-documents.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspace} from "../../../frontend/workspace-identity.js";

assert.equal(process.env.CI,"true");
assert.equal(process.env.GITHUB_ACTIONS,"true");
const status=readFileSync(process.env.LOCAL_STATUS,"utf8");
function setting(name){
 const match=status.match(new RegExp("^"+name+'="([^"\\r\\n]+)"$',"m"));
 assert.ok(match,"Missing local setting: "+name);
 return match[1];
}
const base=setting("API_URL").replace(/\/$/,"");
assert.equal(base,"http://127.0.0.1:55431");
const apiKey=setting("ANON_KEY");
const container=process.env.PL_NATIVE_DB;
assert.match(container,/^supabase_db_pl-native-tender-\d+-\d+$/);
const lead="50000000-0000-4000-8000-000000000004";
const otherWorkspace="00000000-0000-4000-8000-000000000002";
const mimePDF="application/pdf",mimeDOCX="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
 mimeXLSX="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPgT9kCAAGtASh9jUs/AAAAAElFTkSuQmCC", "base64");
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDk6KKK+wPkz//Z", "base64");
const sha=bytes=>createHash("sha256").update(Buffer.from(bytes)).digest("hex");
function sql(query){
 return execFileSync("docker",["exec","-i",container,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres"],{input:query,encoding:"utf8"}).trim();
}
const uuid=value=>{assert.match(value,/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);return "'"+value+"'::uuid";};
async function request(path,{token=apiKey,method="POST",body,mime="application/json"}={}){
 const response=await fetch(base+path,{method,headers:{apikey:apiKey,Authorization:"Bearer "+token,"Content-Type":mime,"x-upsert":"false"},...(body===undefined?{}:{body}),redirect:"error",signal:AbortSignal.timeout(30000)});
 return response;
}
async function json(response,label){
 const value=await response.json();
 assert.ok(response.ok,label+" HTTP "+response.status+" "+(value.code??value.error_code??""));
 return value;
}
async function account(index){
 const email="native-tender-"+index+"-"+randomUUID()+"@example.test",password="Fixture-"+randomUUID();
 await json(await request("/auth/v1/signup",{body:JSON.stringify({email,password})}),"signup");
 const data=await json(await request("/auth/v1/token?grant_type=password",{body:JSON.stringify({email,password})}),"signin");
 const user=uuid(data.user.id);
 sql("INSERT INTO public.profiles(id,status) VALUES("+user+",'active'); INSERT INTO public.workspace_members VALUES("+uuid(workspace)+","+user+",true); UPDATE project_leads.crm_membership SET crm_user_id="+user+" WHERE crm_user_id="+uuid("30000000-0000-4000-8000-"+String(index).padStart(12,"0"))+";");
 const auth={isSignedIn:true,userId:data.user.id,token:async()=>data.access_token};
 const api={async rpc(name,args){
  const response=await request("/rest/v1/rpc/"+name,{token:data.access_token,body:JSON.stringify(args)});
  const value=await response.json();
  if(!response.ok)throw Object.assign(Error(name+" HTTP "+response.status+" "+(value.code??"")),{status:response.status,code:value.code});
  return value;
 }};
 const transport=createNativeTenderDocuments({auth,api,workspaceId:workspace,baseUrl:base,apiKey});
 return {auth,api,transport,token:data.access_token};
}
function write(account,id=null,version=null,fields={status:"PREPARING",notes:"Native document qualification"}){
 return account.api.rpc("project_leads_tender_write_v1",{p_workspace_id:workspace,p_lead_id:lead,p_id:id,p_expected_version:version,p_fields:fields});
}
async function readTender(account,id){
 const data=await account.api.rpc("project_leads_tenders_v1",{p_workspace_id:workspace,p_lead_id:lead});
 const row=data.items.find(t=>t.id===id);
 assert.ok(row);
 return row;
}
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

test("real signed Supabase native tender Storage lifecycle",async t=>{
 const [admin,seller,engineer,viewer]=await Promise.all([1,2,3,4].map(account));
 const accounts=[admin,seller,engineer,viewer];
 t.after(()=>accounts.forEach(a=>a.transport.close()));
 const initial=await write(admin);
 const id=initial.tender.id;
 let row=initial.tender;
 const files=[
  new File([pdf("Native tender PDF")],"bid.pdf",{type:mimePDF}),
  new File([docx("Native tender DOCX")],"bid.docx",{type:mimeDOCX}),
  new File([xlsx("Native tender XLSX")],"bid.xlsx",{type:mimeXLSX})
 ];
 const originals=new Map();
 await t.test("all three actual document formats persist with exact bytes and honest scan state",async()=>{
  for(const file of files){
   const version=row.version;
   row=await admin.transport.uploadTender(id,version,file);
   assert.equal(row.version,version+1);
   const current=row.documents.find(d=>d.current);
   assert.equal(current.filename,file.name);
   assert.equal(current.checksum,sha(await file.arrayBuffer()));
   assert.equal(current.scannedAt,null);
   originals.set(current.id,Buffer.from(await file.arrayBuffer()));
   assert.deepEqual(await readTender(admin,id),row);
   const {url}=await admin.transport.downloadTender(id,current.id);
   assert.deepEqual(Buffer.from(await(await fetch(url)).arrayBuffer()),originals.get(current.id));
  }
  assert.deepEqual(row.documents.map(d=>d.fileVersion),[3,2,1]);
 });
 await t.test("two concurrent writers yield exactly one success and one stale-version conflict",async()=>{
  const version=row.version;
  const next=new File([pdf("Concurrent tender revision")],"revision.pdf",{type:mimePDF});
  const results=await Promise.allSettled([admin,seller].map(a=>a.transport.uploadTender(id,version,next)));
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  const failure=results.find(r=>r.status==="rejected");
  assert.equal(failure.reason.status,409);
  row=await readTender(admin,id);
  assert.equal(row.version,version+1);
  assert.deepEqual(row.documents.map(d=>d.fileVersion),[4,3,2,1]);
  assert.equal(row.documents.filter(d=>d.current).length,1);
  originals.set(row.documents[0].id,Buffer.from(await next.arrayBuffer()));
 });
 await t.test("all four existing roles retrieve every version; nonwriters cannot upload",async()=>{
  for(const a of accounts){
   const reopened=await readTender(a,id);
   assert.deepEqual(reopened,row);
   for(const doc of reopened.documents){
    const {url}=await a.transport.downloadTender(id,doc.id);
    assert.deepEqual(Buffer.from(await(await fetch(url)).arrayBuffer()),originals.get(doc.id));
   }
  }
  for(const a of [engineer,viewer]){
   await assert.rejects(a.transport.uploadTender(id,row.version,files[0]),error=>[400,403].includes(error.status));
  }
  assert.equal((await readTender(admin,id)).version,row.version);
 });
 await t.test("scope, immutable objects and anonymous access preserve existing safeguards",async()=>{
  const doc=row.documents[0],args={p_workspace_id:workspace,p_tender_id:id,p_attachment_id:doc.id};
  const metadata=await admin.api.rpc("project_leads_native_tender_document_read_v1",args);
  await assert.rejects(admin.api.rpc("project_leads_native_tender_document_read_v1",{...args,p_workspace_id:otherWorkspace}));
  await assert.rejects(admin.api.rpc("project_leads_native_tender_document_read_v1",{...args,p_tender_id:randomUUID()}));
  const path="/storage/v1/object/"+TENDER_BUCKET+"/"+metadata.objectPath;
  const authenticated="/storage/v1/object/authenticated/"+TENDER_BUCKET+"/"+metadata.objectPath;
  assert.equal((await request(authenticated,{method:"GET"})).ok,false);
  assert.equal((await request(path,{method:"PUT",token:admin.token,mime:mimePDF,body:files[0]})).ok,false);
  assert.equal((await request(path,{method:"DELETE",token:admin.token})).ok,false);
  const missing={p_workspace_id:workspace,p_tender_id:id,p_expected_version:row.version,p_object_id:randomUUID(),p_filename:files[0].name,p_mime_type:mimePDF,p_size_bytes:files[0].size,p_checksum:sha(await files[0].arrayBuffer())};
  await assert.rejects(admin.api.rpc("project_leads_native_tender_document_commit_v1",missing));
  assert.equal((await readTender(admin,id)).version,row.version);
 });
 await t.test("lead library persists independent series, exact original bytes, stale replacement and existing roles",async()=>{
  const libraries=accounts.map(a=>createNativeLeadDocuments({auth:a.auth,api:a.api,workspaceId:workspace,baseUrl:base,apiKey}));
  try{
   const initial=await libraries[0].search(lead);assert.equal(initial.items.length,0);
   const leadFiles=[...files,new File([png],"site.png",{type:"image/png"}),new File([jpeg],"site.jpg",{type:"image/jpeg"})];
   for(const file of leadFiles){
    const r=await libraries[2].upload(lead,{category:"OTHER",expectedVersion:0,file});
    assert.equal(r.document.fileVersion,1);assert.equal(r.document.scannedAt,null);
    for(const library of libraries){const {url}=await library.download(lead,r.document.id);assert.deepEqual(Buffer.from(await(await fetch(url)).arrayBuffer()),Buffer.from(await file.arrayBuffer()));}
    if(["application/pdf","image/png","image/jpeg"].includes(file.type)){
     const {url}=await libraries[3].download(lead,r.document.id,true);const preview=await fetch(url);assert.equal(preview.headers.get("content-type"),file.type);assert.deepEqual(Buffer.from(await preview.arrayBuffer()),Buffer.from(await file.arrayBuffer()));
    }else await assert.rejects(libraries[3].download(lead,r.document.id,true));
   }
   const page=await libraries[0].search(lead,{limit:2});assert.equal(page.items.length,2);assert.ok(page.nextCursor);
   const page2=await libraries[0].search(lead,{limit:2,cursor:page.nextCursor});assert.equal(page2.items.length,2);assert.ok(page2.nextCursor);
   const page3=await libraries[0].search(lead,{limit:2,cursor:page2.nextCursor});assert.equal(page3.items.length,1);assert.equal(new Set([...page.items,...page2.items,...page3.items].map(x=>x.id)).size,5);
   const next=new File([pdf("Lead library revised")],"bid.pdf",{type:mimePDF});
   const results=await Promise.allSettled(libraries.slice(0,2).map(library=>library.upload(lead,{category:"OTHER",expectedVersion:1,file:next})));
   assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.find(r=>r.status==="rejected").reason.status,409);
   const history=await libraries[3].search(lead,{query:"bid.pdf"});assert.deepEqual(history.items.map(r=>r.fileVersion),[2,1]);assert.deepEqual(history.items.map(r=>r.current),[true,false]);
   await assert.rejects(libraries[3].upload(lead,{category:"OTHER",expectedVersion:0,file:next}));
   await assert.rejects(libraries[0].download(randomUUID(),history.items[0].id));
   assert.equal(sql("SELECT public::text FROM storage.buckets WHERE id='"+LEAD_DOCUMENT_BUCKET+"';"),"false");
  }finally{libraries.forEach(library=>library.close());}
 });

 await t.test("genuine signed Edge procurement, native PO bytes, four persisted artifacts and atomic project conversion",async()=>{
  const handoverLead="a0400000-0000-4000-8000-000000000101",quote="a0400000-0000-4000-8000-000000000102",unit="a0400000-0000-4000-8000-000000000103",boq="a0400000-0000-4000-8000-000000000104";
  sql(
   "INSERT INTO project_leads.stage_definitions(id,key,label,\"sortOrder\",\"updatedAt\") VALUES(gen_random_uuid(),'po_received','PO received',30,now()),(gen_random_uuid(),'handed_over','Handed over',31,now()) ON CONFLICT(key) DO NOTHING;"+
   "INSERT INTO project_leads.checklist_item_defs(id,key,label,\"sortOrder\",\"autoCheckRule\",\"updatedAt\") VALUES"+
   "(gen_random_uuid(),'scope_boq_approved','Scope approved',10,NULL,now()),(gen_random_uuid(),'po_checked','PO checked',20,NULL,now()),(gen_random_uuid(),'documents_transferred','Documents transferred',30,NULL,now()),(gen_random_uuid(),'procurement_list_issued','Procurement issued',40,'procurement_list_generated',now()),(gen_random_uuid(),'kickoff_scheduled','Kick-off scheduled',50,NULL,now()),(gen_random_uuid(),'client_informed','Client informed',60,NULL,now()) ON CONFLICT(key) DO NOTHING;"+
   "INSERT INTO project_leads.currencies(id,code,name,\"updatedAt\") VALUES(gen_random_uuid(),'PHP','Philippine peso',now()) ON CONFLICT(code) DO NOTHING;"+
   "INSERT INTO project_leads.leads(id,\"leadNo\",name,\"stageId\",\"clientId\",\"updatedAt\") SELECT "+uuid(handoverLead)+",'ACT04-NATIVE-CI','Disposable native Handover',id,'50000000-0000-4000-8000-000000000001',now() FROM project_leads.stage_definitions WHERE key='po_received';"+
   "INSERT INTO project_leads.quotes(id,\"leadId\",\"quoteNo\",status,\"currencyCode\",\"markupPctSnapshot\",\"fxSnapshot\",\"taxRuleSnapshot\",\"taxRateSnapshot\",\"grandTotal\",\"costTotal\",\"sentAt\",\"customerSnapshot\",\"updatedAt\") VALUES("+uuid(quote)+","+uuid(handoverLead)+",'ACT04-NATIVE-QUOTE','ACCEPTED','PHP',0,'{\"quoteCurrencyCode\":\"PHP\",\"baseCurrencyCode\":\"PHP\",\"calculationDate\":\"2026-12-07\",\"rates\":[]}'::jsonb,'{}',0,580,120,now(),'"+JSON.stringify({schemaVersion:1,currencyCode:"PHP",minorUnit:2,lines:[{boqLineId:boq,position:1,description:"PLC fixture",partNo:"ACT04-PLC",quantity:"2",unit:"act04-native-ea",note:null}]})+"'::jsonb,now());"+
   "INSERT INTO project_leads.units(id,code,label,\"updatedAt\") VALUES("+uuid(unit)+",'act04-native-ea','Each',now());"+
   "INSERT INTO project_leads.boq_lines(id,\"leadId\",position,description,\"modelPartNo\",quantity,\"unitId\",note,\"buyingPrice\",\"buyingCurrencyCode\",\"priceStatus\",\"updatedAt\") VALUES("+uuid(boq)+","+uuid(handoverLead)+",1,'PLC fixture','ACT04-PLC',2,"+uuid(unit)+",'Fixture note',60,'PHP','PRICED',now());"+
   "INSERT INTO project_leads.quote_lines(id,\"quoteId\",\"boqLineId\",description,note,quantity,unit,\"unitPrice\",\"lineTotal\",\"unitCost\",\"updatedAt\") VALUES(gen_random_uuid(),"+uuid(quote)+","+uuid(boq)+",'PLC fixture','Fixture note',2,'act04-native-ea',290,580,60,now());"
  );
  const library=createNativeLeadDocuments({auth:admin.auth,api:admin.api,workspaceId:workspace,baseUrl:base,apiKey});
  try{
   const original=pdf("ACT04 disposable PO");
   const attachment=(await library.upload(handoverLead,{category:"OTHER",expectedVersion:0,file:new File([original],"PO-native.pdf",{type:mimePDF})})).document;
   assert.equal(attachment.scannedAt,null);assert.equal(attachment.checksum,sha(original));
   const read=a=>a.api.rpc("project_leads_handover_v1",{p_workspace_id:workspace,p_lead_id:handoverLead});
   let data=await read(admin);
   const save=async(operation,fields)=>{data=await admin.api.rpc("project_leads_handover_write_v1",{p_workspace_id:workspace,p_lead_id:handoverLead,p_expected_version:data.lead.version,p_operation:operation,p_fields:fields});return data;};
   assert.equal(data.attachments.some(a=>a.id===attachment.id),true);
   await save("order",{id:null,version:null,quoteId:quote,poNo:"ACT04-NATIVE-PO",poDate:"2026-12-11",amount:"580",currencyCode:"PHP",attachmentId:attachment.id,note:""});
   await save("manager",{managerId:data.managers[0].id});
   for(const item of data.checklist.filter(item=>!item.autoCheckRule))await save("checklist",{definitionId:item.id,complete:true,notes:"Disposable signed review"});
   assert.equal(data.procurement.canGenerate,true);assert.equal(data.canComplete,false);
   const transport=a=>createNativeProcurement({auth:a.auth,workspaceId:workspace,baseUrl:base,apiKey});
   const activeVersion=data.lead.version;
   await assert.rejects(transport(viewer).generate(handoverLead,activeVersion),e=>e.status===403);
   await assert.rejects(transport(admin).generate(handoverLead,activeVersion-1),e=>e.status===409);
   const issued=await transport(admin).generate(handoverLead,activeVersion);
   assert.equal(issued.lead.version,activeVersion+1);assert.equal(issued.procurement.generation.malwareScanPerformed,false);
   assert.equal(issued.checklist.filter(i=>i.complete).length,6);assert.equal(issued.canComplete,true);
   data=await read(admin);assert.deepEqual(data.procurement.generation,issued.procurement.generation);
   const ordinary=await read(viewer);assert.equal(ordinary.procurement.canGenerate,false);assert.equal(ordinary.procurement.generation.documents.length,2);
   const stored=JSON.parse(sql("SELECT jsonb_agg(jsonb_build_object('path',f.\"storageKey\",'checksum',f.checksum,'filename',f.\"originalName\",'size',f.\"sizeBytes\",'scannedAt',f.\"scannedAt\")) FROM project_leads.stored_files f JOIN project_leads.attachments a ON a.\"fileId\"=f.id JOIN project_leads.handovers h ON h.id=a.\"ownerId\" WHERE h.\"leadId\"="+uuid(handoverLead)+" AND a.\"ownerType\" IN ('procurement_public','procurement_commercial');"));
   assert.equal(stored.length,4);assert.ok(stored.every(a=>a.scannedAt===null));
   const hashes=new Set();
   for(const [account,view] of [[admin,data],[viewer,ordinary]]){
    for(const doc of view.procurement.generation.documents){
     const downloaded=await transport(account).download(handoverLead,doc.format,doc),bytes=Buffer.from(await downloaded.blob.arrayBuffer());
     const persisted=stored.find(a=>a.filename===doc.filename);
     assert.ok(persisted);assert.equal(sha(bytes),persisted.checksum);assert.equal(bytes.length,persisted.size);hashes.add(doc.checksum);
     const response=await request("/storage/v1/object/authenticated/"+LEAD_DOCUMENT_BUCKET+"/"+persisted.path,{method:"GET",token:setting("SERVICE_ROLE_KEY")});
     assert.ok(response.ok);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
     if(doc.format==="pdf")assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
     else {const sheet=strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"]);assert.match(sheet,/Official procurement list/);assert.match(sheet,/PLC fixture/);assert.doesNotMatch(sheet,/DRAFT/);assert.equal(sheet.includes("Approved budget total"),account===admin);}
     const denied=await request("/storage/v1/object/authenticated/"+LEAD_DOCUMENT_BUCKET+"/"+persisted.path,{method:"GET",token:viewer.token});
     assert.equal(denied.ok,false);
    }
   }
   assert.equal(hashes.size,4);
   const evidence=JSON.parse(sql("SELECT diff FROM project_leads.audit_logs WHERE action='handover.procurement.generated' AND \"entityId\"="+uuid(data.handover.id)+" ORDER BY \"createdAt\" DESC LIMIT 1;"));
   assert.equal(evidence.evidenceContract,"native-integrity-procurement-v1");assert.equal(evidence.malwareScanPerformed,false);assert.equal(evidence.poEvidence.checksum,sha(original));assert.equal(evidence.files.length,4);
   await assert.rejects(transport(admin).generate(handoverLead,data.lead.version),e=>e.status===409);
   await save("complete",{});const project=data.project;assert.match(project.code,/^PRJ-\d{4}-\d{3,9}$/);assert.equal(data.lead.stage.key,"handed_over");
   await assert.rejects(admin.api.rpc("project_leads_handover_write_v1",{p_workspace_id:workspace,p_lead_id:handoverLead,p_expected_version:data.lead.version,p_operation:"complete",p_fields:{}}));
   await save("reopen",{reason:"Disposable native evidence acceptance"});assert.equal(data.project.id,project.id);assert.equal(data.canComplete,true);
   await save("complete",{});assert.equal(data.project.id,project.id);assert.equal(data.project.code,project.code);
   assert.equal(sql("SELECT count(*) FROM project_leads.projects WHERE \"leadId\"="+uuid(handoverLead)+";"),"1");
   console.log("PROJECT_LEADS_ACT04_NATIVE_PROCUREMENT_EDGE_PASS",{artifacts:4,byteParity:4,checklist:6,projects:1,reopened:true,malwareScanPerformed:false});
  }finally{library.close();}
 });

 await t.test("persistent Storage evidence reconciles committed and stale objects; session revocation enforced",async()=>{
  const counts=sql("SELECT count(*) FILTER (WHERE f.id IS NOT NULL)||','||count(*) FILTER (WHERE f.id IS NULL) FROM storage.objects o LEFT JOIN project_leads.stored_files f ON f.\"storageKey\"=o.name WHERE o.bucket_id='project-leads-tender-documents';");
  assert.equal(counts,"4,1");
  sql("DELETE FROM auth.sessions WHERE user_id="+uuid(viewer.auth.userId)+";");
  await assert.rejects(viewer.transport.downloadTender(id,row.documents[0].id));
  assert.equal((await readTender(admin,id)).documents.length,4);
 });
});
