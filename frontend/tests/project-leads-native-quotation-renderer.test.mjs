import test from "node:test";
import assert from "node:assert/strict";
import {unzipSync,strFromU8} from "fflate";
import pdfMake from "../vendor/frt-pdf-engine.js";
import {createOriginalQuoteRenderer} from "../apps/ProjectLeads/quote-original-renderer.js";
import {buildQuotePdfDefinition} from "../apps/ProjectLeads/lead-quotes.js";
import {generateQuotation,sha256} from "../../supabase/functions/_shared/project-leads-quotation-issue.js";

const id=n=>"87000000-0000-4000-8000-00000000000"+n;
const request={workspaceId:id(1),leadId:id(2),quoteId:id(3),leadVersion:4,quoteVersion:2};
const record={id:id(3),leadId:id(2),version:2,quoteNo:"QT-2026-0001",revision:1,status:"DRAFT",sentAt:null,customerSnapshot:{
 schemaVersion:1,leadName:"Controlled quotation fixture",clientName:"Synthetic client",letterheadName:"Synthetic company",currencyCode:"PHP",minorUnit:2,validityDate:"2026-12-31",showNotes:false,taxName:"VAT",taxRate:"12",
 lines:[{boqLineId:id(4),position:1,description:"PLC & <panel>",partNo:"P-1",quantity:"2",unit:"ea",note:"INTERNAL_ONLY",sellingUnitPrice:"135.00",lineTotal:"270.00",unitCost:"SECRET_COST"}],totals:{subtotal:"270.00",taxTotal:"32.40",grandTotal:"302.40"},fxSnapshot:"SECRET_FX"}};
const render=createOriginalQuoteRenderer(pdfMake);

test("canonical renderers create genuine original PDF and DOCX, not a delivery receipt",async()=>{
 const before=structuredClone(record);
 const originals=await Promise.all(["pdf","docx"].map(format=>render(record,format)));
 assert.deepEqual(record,before);
 assert.equal(originals[0].filename,"QT-2026-0001-R1.pdf");
 assert.equal(originals[0].mimeType,"application/pdf");
 const pdf=new TextDecoder().decode(originals[0].bytes);
 assert.match(pdf,/^%PDF-/);assert.match(pdf,/%%EOF\s*$/);
 const doc=originals[1];
 assert.equal(doc.filename,"QT-2026-0001-R1.docx");
 assert.equal(doc.mimeType,"application/vnd.openxmlformats-officedocument.wordprocessingml.document");
 const zip=unzipSync(doc.bytes),xml=strFromU8(zip["word/document.xml"]);
 assert.ok(zip["[Content_Types].xml"]);assert.ok(zip["_rels/.rels"]);
 assert.match(xml,/QUOTATION QT-2026-0001-R1 · ORIGINAL/);assert.match(xml,/PLC &amp; &lt;panel&gt;/);assert.match(xml,/302.40/);
 assert.doesNotMatch(xml,/SENT|SECRET_|INTERNAL_ONLY/);
 const pdfModel=JSON.stringify(buildQuotePdfDefinition({...record,status:"ORIGINAL"}));
 assert.match(pdfModel,/ORIGINAL/);assert.match(pdfModel,/302.40/);assert.doesNotMatch(pdfModel,/SENT|SECRET_|INTERNAL_ONLY/);
});
test("orchestration registers both genuine originals only after byte-for-byte storage readback",async()=>{
 const objects=new Map();let registrations=0;
 const result=await generateQuotation(request,{
  loadSource:async()=>({sourceHash:"a".repeat(64),reference:"QT-2026-0001-R1",record}),
  render,
  writeArtifact:async(path,bytes)=>{assert.equal(objects.has(path),false);objects.set(path,bytes.slice());},
  readArtifact:async path=>objects.get(path).slice(),
  registerGeneration:async(input,receipt)=>{assert.deepEqual(input,request);registrations++;return receipt;}
 });
 assert.equal(registrations,1);assert.equal(objects.size,2);assert.equal(result.malwareScanPerformed,false);
 for(const artifact of result.artifacts){
  const persisted=objects.get(artifact.objectPath);
  assert.equal(await sha256(persisted),artifact.checksum);
  assert.equal(persisted.byteLength,artifact.sizeBytes);
 }
 assert.equal(record.status,"DRAFT");assert.equal(record.sentAt,null);
});
test("renderer rejects already sent quotations and nonquotation formats",async()=>{
 await assert.rejects(render({...record,status:"SENT"},"pdf"),/Current unsent/);
 await assert.rejects(render({...record,sentAt:"2026-12-10T00:00:00Z"},"pdf"),/Current unsent/);
 await assert.rejects(render(record,"xlsx"),/Unsupported/);
});
