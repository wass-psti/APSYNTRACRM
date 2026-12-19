import test from "node:test";
import assert from "node:assert/strict";
import {generateQuotation,recordManualDelivery,sha256,validateGenerationRequest,validateManualDeliveryRequest} from "../../supabase/functions/_shared/project-leads-quotation-issue.js";
const id=n=>"87000000-0000-4000-8000-00000000000"+n;
const input={workspaceId:id(1),leadId:id(2),quoteId:id(3),leadVersion:4,quoteVersion:2};
const reference="QT-2026-0001-R1",generatedAt="2026-12-10T08:00:00Z",now=Date.parse("2026-12-10T10:00:00Z");
const manual={...input,generationId:id(4),method:"hand_delivery",deliveredAt:"2026-12-10T09:00:00Z",reference:"Synthetic signed receipt",confirmed:true};
function fixture(){
 const objects=new Map(),calls=[],source={sourceHash:"a".repeat(64),reference,record:{id:input.quoteId,leadId:input.leadId,version:2,status:"DRAFT"}};
 let generated;
 const adapter={
 async loadSource(){calls.push("source");return source;},
 async render(record,format){assert.equal(record.status,"DRAFT");return {filename:reference+"."+format,mimeType:format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",bytes:format==="pdf"?new TextEncoder().encode("%PDF-1.7\nfixture"):Uint8Array.from([80,75,3,4,0,0,0,0,0,0,0,0,0])};},
 async writeArtifact(path,bytes){assert.equal(objects.has(path),false);objects.set(path,bytes.slice());calls.push("write");},
 async readArtifact(path){calls.push("read");return objects.get(path)?.slice();},
 async registerGeneration(request,receipt){assert.deepEqual(request,input);assert.equal(receipt.malwareScanPerformed,false);calls.push("generation");generated={id:id(4),workspaceId:input.workspaceId,leadId:input.leadId,quoteId:input.quoteId,quoteVersion:2,generatedAt,reference,...receipt};return generated;},
 async loadGeneration(){calls.push("loadGeneration");return generated;},
 async registerDelivery(request,receipt){calls.push("delivery");return {request,receipt};}
 };return {adapter,objects,calls,source};
}
test("generation rejects client-supplied bytes and invalid identities",()=>{
 assert.deepEqual(validateGenerationRequest(input),input);
 for(const bad of [{...input,bytes:"forged"},{...input,quoteVersion:0},{...input,workspaceId:"other"},null])assert.throws(()=>validateGenerationRequest(bad));
});
test("generation stores both originals and never records delivery",async()=>{
 const f=fixture(),r=await generateQuotation(input,f.adapter);
 assert.deepEqual(r.artifacts.map(x=>x.format),["pdf","docx"]);assert.equal(f.objects.size,2);assert.equal(f.calls.includes("delivery"),false);
 for(const a of r.artifacts){assert.equal(await sha256(f.objects.get(a.objectPath)),a.checksum);assert.equal(f.objects.get(a.objectPath).length,a.sizeBytes);}
});
test("stale and non-draft source rejected before rendering",async()=>{
 const f=fixture();f.source.record.version=3;await assert.rejects(generateQuotation(input,f.adapter),/Current approved/);assert.equal(f.objects.size,0);
 f.source.record.version=2;f.source.record.status="SENT";await assert.rejects(generateQuotation(input,f.adapter),/Current approved/);
});
test("incorrect artifact identity and corrupt storage rejected",async()=>{
 const f=fixture(),render=f.adapter.render;f.adapter.render=async(...args)=>({...await render(...args),filename:"other.pdf"});
 await assert.rejects(generateQuotation(input,f.adapter),/Invalid server-generated/);assert.equal(f.calls.includes("generation"),false);
 const g=fixture(),read=g.adapter.readArtifact;g.adapter.readArtifact=async path=>{const data=await read(path);data[data.length-1]^=1;return data;};
 await assert.rejects(generateQuotation(input,g.adapter),/integrity mismatch/);assert.equal(g.calls.includes("generation"),false);
});
test("registration conflict never records delivery or retries writes",async()=>{
 const f=fixture();f.adapter.registerGeneration=async()=>{throw Error("stale generation");};await assert.rejects(generateQuotation(input,f.adapter),/stale generation/);
 assert.equal(f.objects.size,2);assert.equal(f.calls.includes("delivery"),false);
});
test("manual delivery requires actual method, reference, time and confirmation",()=>{
 assert.equal(validateManualDeliveryRequest(manual,now).reference,manual.reference);
 for(const bad of [{...manual,confirmed:false},{...manual,reference:" "},{...manual,deliveredAt:"2026-12-11T08:00:00Z"},{...manual,method:"automatic"},{...manual,checksum:"forged"},{...manual,reference:"bad\nreference"},{...manual,deliveredAt:"2026-02-30T08:00:00Z"}])assert.throws(()=>validateManualDeliveryRequest(bad,now));
});
test("manual delivery rereads both originals before registration",async()=>{
 const f=fixture();await generateQuotation(input,f.adapter);const before=f.calls.length,r=await recordManualDelivery(manual,f.adapter,now);
 assert.deepEqual(f.calls.slice(before),["loadGeneration","read","read","delivery"]);assert.equal(r.receipt.delivery,"MANUAL_EXTERNAL_RECORD");assert.equal(r.request.deliveredAt,manual.deliveredAt);
});
test("missing generation, wrong version and predating delivery rejected",async()=>{
 const f=fixture();await assert.rejects(recordManualDelivery(manual,f.adapter,now),/originals unavailable/);await generateQuotation(input,f.adapter);
 await assert.rejects(recordManualDelivery({...manual,quoteVersion:3},f.adapter,now),/originals unavailable/);
 await assert.rejects(recordManualDelivery({...manual,deliveredAt:"2026-12-10T07:59:59Z"},f.adapter,now),/originals unavailable/);assert.equal(f.calls.includes("delivery"),false);
});
test("corrupt original and substituted object path rejected",async()=>{
 const f=fixture(),r=await generateQuotation(input,f.adapter),a=r.artifacts[0];f.objects.get(a.objectPath)[12]^=1;
 await assert.rejects(recordManualDelivery(manual,f.adapter,now),/integrity mismatch/);a.objectPath="native_quote/other";
 await assert.rejects(recordManualDelivery(manual,f.adapter,now),/originals unavailable/);assert.equal(f.calls.includes("delivery"),false);
});
