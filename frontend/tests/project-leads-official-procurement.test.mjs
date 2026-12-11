import test from "node:test";
import assert from "node:assert/strict";
import {zipSync,strToU8,unzipSync,strFromU8} from "fflate";
import pdfMake from "../vendor/frt-pdf-engine.js";
import {createOfficialRenderer} from "../../supabase/functions/project-leads-procurement/renderer.js";
import {issueProcurement,sha256,validateGenerationRequest} from "../../supabase/functions/project-leads-procurement/issue.js";
const workspaceId="00000000-0000-4000-8000-000000000001",leadId="a0400000-0000-4000-8000-000000000001",handoverId="a0400000-0000-4000-8000-000000000002",fileId="a0400000-0000-4000-8000-000000000003";
const input={workspaceId,leadId,expectedVersion:7,confirmed:true};
const model={reference:"FIXTURE-R1",currencyCode:"PHP",budgetTotal:"120.00",rows:[{description:"PLC & <panel>",partNo:"=1+1",quantity:"2",unit:"ea",note:"Approved",supplier:"Supplier A",budgetUnitCost:"60.0000",budgetCost:"120.00"}]};
const render=createOfficialRenderer({pdfMake,zipSync,strToU8});
async function fixture(){
 const po=(await render(model,"public","pdf")).bytes,objects=new Map(),calls=[];
 const source={handoverId,sourceHash:"a".repeat(64),model,po:{fileId,checksum:await sha256(po),sizeBytes:po.length,mimeType:"application/pdf",objectPath:"native_library_lead/"+workspaceId+"/"+leadId+"/"+fileId+"/"+fileId}};
 const adapter={loadSource:async()=>source,readPO:async()=>po,render,writeArtifact:async(path,bytes)=>{assert.ok(!objects.has(path));objects.set(path,bytes.slice());},readArtifact:async path=>objects.get(path).slice(),register:async(request,receipt)=>{calls.push({request,receipt});return receipt;}};
 return {adapter,objects,calls,source,po};
}
test("trusted producer renders four genuine PDF/XLSX files and verifies every saved byte before registering",async()=>{
 const f=await fixture(),receipt=await issueProcurement(input,f.adapter);
 assert.equal(f.calls.length,1);assert.equal(f.objects.size,4);assert.equal(receipt.malwareScanPerformed,false);
 assert.equal(receipt.po.checksum,await sha256(f.po));
 for(const a of receipt.artifacts){
  const bytes=f.objects.get(a.objectPath);assert.equal(bytes.length,a.sizeBytes);assert.equal(await sha256(bytes),a.checksum);
  if(a.format==="pdf")assert.equal(new TextDecoder().decode(bytes.slice(0,5)),"%PDF-");
  else {const sheet=strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"]);assert.match(sheet,/Official procurement list/);assert.doesNotMatch(sheet,/DRAFT|<f>/);assert.match(sheet,/PLC &amp; &lt;panel&gt;/);assert.equal(sheet.includes("Approved budget total"),a.variant==="commercial");}
 }
 assert.deepEqual(receipt.artifacts.map(a=>a.variant+":"+a.format),["public:pdf","public:xlsx","commercial:pdf","commercial:xlsx"]);
});
test("producer rejects mismatching PO bytes before any output or registration",async()=>{
 const f=await fixture();f.adapter.readPO=async()=>{const bytes=f.po.slice();bytes[bytes.length-1]^=1;return bytes;};
 await assert.rejects(issueProcurement(input,f.adapter),/integrity mismatch/);assert.equal(f.objects.size,0);assert.equal(f.calls.length,0);
});
test("producer rejects tampered saved artifact before registration",async()=>{
 const f=await fixture();f.adapter.readArtifact=async path=>{const bytes=f.objects.get(path).slice();bytes[bytes.length-1]^=1;return bytes;};
 await assert.rejects(issueProcurement(input,f.adapter),/integrity mismatch/);assert.equal(f.calls.length,0);
});
test("producer rejects client supplied hashes, missing confirmation and wrong source scope",async()=>{
 assert.throws(()=>validateGenerationRequest({...input,sourceHash:"a".repeat(64)}),/Invalid generation request/);
 assert.throws(()=>validateGenerationRequest({...input,confirmed:false}),/Invalid generation request/);
 const f=await fixture();f.source.po.objectPath="native_library_lead/other";await assert.rejects(issueProcurement(input,f.adapter),/source unavailable/);assert.equal(f.calls.length,0);
});
test("registration failure never reports success or deletes possibly committed artifacts",async()=>{
 const f=await fixture();f.adapter.register=async()=>{throw Error("Stale source");};
 await assert.rejects(issueProcurement(input,f.adapter),/Stale source/);assert.equal(f.objects.size,4);
});
