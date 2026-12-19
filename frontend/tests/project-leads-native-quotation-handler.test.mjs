import test from "node:test";
import assert from "node:assert/strict";
import {createQuotationHandler} from "../../supabase/functions/project-leads-quotation/handler.js";
import {sha256} from "../../supabase/functions/_shared/project-leads-quotation-issue.js";
const id=n=>"87000000-0000-4000-8000-00000000000"+n;
const identity={workspaceId:id(1),leadId:id(2),quoteId:id(3)},actor=id(4),generationId=id(5),revision={leadVersion:4,quoteVersion:2},reference="QT-2026-0001-R1";
const generatedAt="2026-12-10T08:00:00.000Z",deliveredAt="2026-12-10T09:00:00.000Z";
const origin="https://apsyntracrm.watchdog-521.workers.dev";
const mime={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
const source={sourceHash:"a".repeat(64),reference,record:{id:identity.quoteId,leadId:identity.leadId,version:revision.quoteVersion,status:"DRAFT"}};
function fixture(){
 let g=null;const objects=new Map(),calls=[];
 const adapter={
  async current(){calls.push("current");return g;},
  async loadSource(){calls.push("source");return source;},
  async render(record,format){return {filename:reference+"."+format,mimeType:mime[format],bytes:format==="pdf"?new TextEncoder().encode("%PDF-1.7\nfixture"):Uint8Array.from([80,75,3,4,0,0,0,0,0,0,0,0,0])};},
  async writeArtifact(path,bytes){objects.set(path,bytes.slice());},
  async readArtifact(path){calls.push("read");return objects.get(path)?.slice();},
  async registerGeneration(input,receipt){assert.equal(receipt.malwareScanPerformed,false);calls.push("generation");g={...identity,id:generationId,quoteVersion:revision.quoteVersion,reference,generatedAt,...receipt};return g;},
  async loadGeneration(){calls.push("loadGeneration");return g;},
  async registerDelivery(input,receipt){calls.push("delivery");return {lead:{id:identity.leadId,version:revision.leadVersion+1},quote:{id:identity.quoteId,leadId:identity.leadId,version:revision.quoteVersion+1,status:"SENT",sentAt:input.deliveredAt},delivery:{generationId:input.generationId,delivery:receipt.delivery}};}
 };
 const handler=createQuotationHandler({authenticate:async header=>{if(header!=="Bearer fixture")throw Object.assign(Error("denied"),{code:"28000"});return {sub:actor};},adapterFor:claims=>{assert.equal(claims.sub,actor);return adapter;}});
 const request=(operation,fields={},options={})=>handler(new Request("https://example.test/quotation",{method:"POST",headers:{Authorization:"Bearer fixture",Origin:origin,"Content-Type":"application/json",...options.headers},body:JSON.stringify({operation,...identity,...fields}),...options.request}));
 return {adapter,handler,request,objects,calls,get generation(){return g;}};
}
const manual={...revision,generationId,method:"hand_delivery",deliveredAt,reference:"Actual synthetic delivery receipt",confirmed:true};
test("current and generate expose signed identity and redact internal Storage paths and source hash",async()=>{
 const f=fixture();let r=await f.request("current");assert.equal(r.status,200);assert.equal((await r.json()).generation,null);
 r=await f.request("generate",revision);assert.equal(r.status,200);const out=await r.json();
 assert.equal(out.contract,"project-leads-native-quotation-generate-v1");assert.equal(out.crmUserId,actor);assert.equal(out.generation.id,generationId);assert.equal(out.generation.artifacts.length,2);
 assert.equal(out.generation.sourceHash,undefined);assert.ok(out.generation.artifacts.every(x=>x.objectPath===undefined));assert.equal(f.calls.includes("delivery"),false);
 for(const a of f.generation.artifacts)assert.equal(await sha256(f.objects.get(a.objectPath)),a.checksum);
});
test("download binds exact generation and verifies bytes before returning document headers",async()=>{
 const f=fixture();await f.request("generate",revision);
 const pdf=f.generation.artifacts.find(a=>a.format==="pdf");
 let r=await f.request("download",{generationId,format:"pdf"});assert.equal(r.status,200);assert.equal(r.headers.get("X-Document-SHA256"),pdf.checksum);
 assert.deepEqual(new Uint8Array(await r.arrayBuffer()),f.objects.get(pdf.objectPath));
 r=await f.request("download",{generationId:id(6),format:"pdf"});assert.equal(r.status,409);
 r=await f.request("download",{generationId,format:"pdf",objectPath:pdf.objectPath});assert.equal(r.status,400);
 f.objects.get(pdf.objectPath)[0]^=1;r=await f.request("download",{generationId,format:"pdf"});assert.equal(r.status,409);
});
test("delivery remains a separate confirmed transaction and verifies both originals",async()=>{
 const f=fixture();await f.request("generate",revision);
 let r=await f.request("delivery",{...manual,confirmed:false});assert.equal(r.status,400);assert.equal(f.calls.includes("delivery"),false);
 const before=f.calls.length;r=await f.request("delivery",manual);assert.equal(r.status,200);const out=await r.json();
 assert.deepEqual(f.calls.slice(before),["loadGeneration","read","read","delivery"]);assert.equal(out.quote.status,"SENT");assert.equal(out.delivery.delivery,"MANUAL_EXTERNAL_RECORD");
});
test("delivery rejects a false success receipt and tampered originals",async()=>{
 const f=fixture();await f.request("generate",revision);
 f.adapter.registerDelivery=async()=>({lead:{id:identity.leadId,version:5},quote:{id:identity.quoteId,status:"DRAFT"}});
 let r=await f.request("delivery",manual);assert.equal(r.status,409);
 const a=f.generation.artifacts[1];f.objects.get(a.objectPath)[0]^=1;r=await f.request("delivery",manual);assert.equal(r.status,409);
});
test("unauthenticated, invalid operation, wrong origin, invalid identity and oversized payload are rejected",async()=>{
 const f=fixture();
 for(const [operation,fields,options,status] of [
  ["current",{}, {headers:{Authorization:"invalid"}},401],
  ["current",{}, {headers:{Origin:"https://other.example.test"}},403],
  ["other",{}, {},400],["current",{quoteId:"invalid"},{},400],
  ["current",{extra:"x".repeat(5000)},{},413]
 ]){const r=await f.request(operation,fields,options);assert.equal(r.status,status);}
 assert.equal(f.calls.length,0);
 const preflight=await f.handler(new Request("https://example.test/quotation",{method:"OPTIONS",headers:{Origin:origin}}));assert.equal(preflight.status,204);assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),origin);
});
test("adapter errors preserve existing conflict and permission outcomes without leaking internal messages",async()=>{
 const f=fixture();for(const [code,status] of [["PT409",409],["42501",403],["PT404",404],["unexpected",500]]){
  f.adapter.current=async()=>{throw Object.assign(Error("private backend diagnostic"),{code});};
  const r=await f.request("current");assert.equal(r.status,status);assert.doesNotMatch(await r.text(),/private backend diagnostic/);
 }
});
