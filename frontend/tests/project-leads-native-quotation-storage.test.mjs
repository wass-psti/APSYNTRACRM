import test from "node:test";
import assert from "node:assert/strict";
import {createQuotationStorage,QUOTATION_BUCKET} from "../../supabase/functions/project-leads-quotation/storage.js";
const id=n=>"87000000-0000-4000-8000-00000000000"+n;
const workspaceId=id(1),quoteId=id(2),pdfPath="native_quote/"+workspaceId+"/"+quoteId+"/"+id(3)+".pdf",docxPath="native_quote/"+workspaceId+"/"+quoteId+"/"+id(4)+".docx";
const pdf=new TextEncoder().encode("%PDF-1.7\nfixture"),docx=Uint8Array.of(80,75,3,4,1,2,3,4,5,6,7,8);
const pdfMime="application/pdf",docxMime="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
function fixture(){
 const calls=[],objects=new Map();
 const adapter=createQuotationStorage({baseUrl:"https://storage.example.test",workspaceId,quoteId,authorizedFetch:async(url,options)=>{
  calls.push({url,options});const path=url.slice(url.indexOf("native_quote/"));
  if(options.method==="POST"){
   if(objects.has(path))return new Response("duplicate",{status:400});
   objects.set(path,{bytes:new Uint8Array(await options.body.arrayBuffer()),mime:options.headers["Content-Type"]});
   return Response.json({ok:true});
  }
  const object=objects.get(path);
  return object?new Response(object.bytes,{headers:{"Content-Type":object.mime,"Content-Length":String(object.bytes.length)}}):new Response("missing",{status:404});
 }});
 return {adapter,calls,objects};
}
test("native transport uploads two new paths without upsert and reads exact original bytes",async()=>{
 const f=fixture();
 for(const [path,bytes,mime] of [[pdfPath,pdf,pdfMime],[docxPath,docx,docxMime]]){
  await f.adapter.writeArtifact(path,bytes,mime);assert.deepEqual(await f.adapter.readArtifact(path),bytes);
 }
 assert.equal(f.objects.size,2);
 assert.equal(f.calls[0].url,"https://storage.example.test/storage/v1/object/"+QUOTATION_BUCKET+"/"+pdfPath);
 assert.equal(f.calls[0].options.headers["x-upsert"],"false");
 assert.equal(f.calls[1].url,"https://storage.example.test/storage/v1/object/authenticated/"+QUOTATION_BUCKET+"/"+pdfPath);
 assert.equal(f.calls[1].options.redirect,"error");
});
test("duplicate upload does not replace original",async()=>{
 const f=fixture();await f.adapter.writeArtifact(pdfPath,pdf,pdfMime);
 const other=pdf.slice();other[5]^=1;
 await assert.rejects(f.adapter.writeArtifact(pdfPath,other,pdfMime),/upload failed/);
 assert.deepEqual(await f.adapter.readArtifact(pdfPath),pdf);
});
test("wrong quote, workspace, path traversal and unsupported formats are rejected before fetch",async()=>{
 const f=fixture();
 for(const path of [pdfPath.replace(quoteId,id(9)),pdfPath.replace(workspaceId,id(9)),pdfPath.replace(".pdf","/../x.pdf"),pdfPath.replace(".pdf",".xlsx"),pdfPath+"?download=1"]){
  await assert.rejects(f.adapter.readArtifact(path),/Invalid stored quotation path/);
  await assert.rejects(f.adapter.writeArtifact(path,pdf,pdfMime),/Invalid stored quotation path/);
 }
 assert.equal(f.calls.length,0);
});
test("invalid MIME and upload byte limits are rejected",async()=>{
 const f=fixture();
 for(const bytes of [new Uint8Array(11),new Uint8Array(5*1024*1024+1)])await assert.rejects(f.adapter.writeArtifact(pdfPath,bytes,pdfMime),/Invalid quotation artifact/);
 await assert.rejects(f.adapter.writeArtifact(pdfPath,pdf,docxMime),/Invalid quotation artifact/);
 assert.equal(f.calls.length,0);
});
test("unavailable, mismatched MIME and incorrect response length cannot return bytes",async()=>{
 for(const response of [()=>new Response("no",{status:404}),()=>new Response(pdf,{headers:{"Content-Type":"text/html"}}),()=>new Response(pdf,{headers:{"Content-Type":pdfMime,"Content-Length":"30"}}),()=>new Response(new Uint8Array(11),{headers:{"Content-Type":pdfMime}})]){
  const adapter=createQuotationStorage({baseUrl:"https://storage.example.test",workspaceId,quoteId,authorizedFetch:response});
  await assert.rejects(adapter.readArtifact(pdfPath),/Stored quotation/);
 }
});
test("bounded streaming rejects a response larger than the bucket limit even without a length header",async()=>{
 const adapter=createQuotationStorage({baseUrl:"https://storage.example.test",workspaceId,quoteId,authorizedFetch:()=>new Response(new Uint8Array(5*1024*1024+1),{headers:{"Content-Type":pdfMime}})});
 await assert.rejects(adapter.readArtifact(pdfPath),/exceeds supported size/);
});
