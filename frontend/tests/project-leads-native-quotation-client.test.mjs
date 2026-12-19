import test from "node:test";
import assert from "node:assert/strict";
import {createNativeQuotation} from "../apps/ProjectLeads/native-quotation.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";
const id=n=>"87000000-0000-4000-8000-00000000000"+n;
const leadId=id(1),quoteId=id(2),actor=id(3),generationId=id(4),leadVersion=5,quoteVersion=2;
const reference="QT-2026-0001-R1",generatedAt="2026-12-10T08:00:00.000Z";
const bytes=new TextEncoder().encode("%PDF-1.7\nfixture");
const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
const generation={id:generationId,workspaceId,leadId,quoteId,quoteVersion,reference,generatedAt,malwareScanPerformed:false,artifacts:[
 {fileId:id(5),format:"pdf",mimeType:"application/pdf",filename:reference+".pdf",sizeBytes:bytes.length,checksum:hash,objectPath:"private/path"},
 {fileId:id(6),format:"docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",filename:reference+".docx",sizeBytes:15,checksum:"b".repeat(64),objectPath:"private/path"}
 ],sourceHash:"c".repeat(64)};
const evidence={method:"hand_delivery",reference:"UAT receipt",deliveredAt:"2026-12-10T09:00:00Z",confirmed:true};
const envelope=(operation,fields)=>({contract:"project-leads-native-quotation-"+operation+"-v1",workspaceId,crmUserId:actor,leadId,quoteId,...fields});
const delivery=()=>envelope("delivery",{lead:{id:leadId,version:leadVersion+1},quote:{id:quoteId,leadId,version:quoteVersion+1,status:"SENT",sentAt:evidence.deliveredAt},delivery:{generationId,delivery:"MANUAL_EXTERNAL_RECORD"}});
function fixture(handler){
 const calls=[],auth={isSignedIn:true,userId:actor,token:async()=>"fixture-token"};
 const api=createNativeQuotation({auth,workspaceId,baseUrl:"https://example.test",apiKey:"fixture",fetchImpl:async(url,options)=>{
  const body=JSON.parse(options.body);calls.push(body);
  assert.equal(url,"https://example.test/functions/v1/project-leads-quotation");assert.equal(options.headers.Authorization,"Bearer fixture-token");assert.equal(options.redirect,"error");
  return handler(body);
 }});
 return {api,auth,calls};
}
test("generation sends only signed revision identity and exposes only necessary document metadata",async()=>{
 const {api,calls}=fixture(()=>Response.json(envelope("generate",{generation})));
 const result=await api.generate(leadId,quoteId,leadVersion,quoteVersion);
 assert.deepEqual(calls,[{operation:"generate",workspaceId,leadId,quoteId,leadVersion,quoteVersion}]);
 assert.equal(result.id,generationId);assert.equal(result.artifacts.length,2);assert.equal(result.sourceHash,undefined);assert.equal(result.artifacts[0].objectPath,undefined);
});
test("read current generation handles no generation and validates identity",async()=>{
 const empty=fixture(()=>Response.json(envelope("current",{generation:null})));
 assert.equal(await empty.api.current(leadId,quoteId),null);
 const wrong=fixture(()=>Response.json(envelope("current",{generation:{...generation,quoteId:id(7)}})));
 await assert.rejects(wrong.api.current(leadId,quoteId),/generation receipt/);
});
test("generation rejects stale version, duplicate formats and wrong actor",async()=>{
 for(const value of [envelope("generate",{generation:{...generation,quoteVersion:3}}),envelope("generate",{generation:{...generation,artifacts:[generation.artifacts[0],generation.artifacts[0]]}}),{...envelope("generate",{generation}),crmUserId:id(7)}]){
  const {api}=fixture(()=>Response.json(value));await assert.rejects(api.generate(leadId,quoteId,leadVersion,quoteVersion),/revision mismatch|generation receipt|signed quotation receipt/);
 }
});
test("manual delivery is a separate operation and requires actual confirmation",async()=>{
 const {api,calls}=fixture(()=>Response.json(delivery()));
 await assert.rejects(api.recordDelivery(leadId,quoteId,leadVersion,quoteVersion,generationId,{...evidence,confirmed:false}),/Actual external/);
 assert.equal(calls.length,0);
 const result=await api.recordDelivery(leadId,quoteId,leadVersion,quoteVersion,generationId,evidence);
 assert.equal(result.quote.status,"SENT");assert.equal(calls[0].operation,"delivery");assert.equal(calls[0].generationId,generationId);assert.equal(calls[0].deliveredAt,new Date(evidence.deliveredAt).toISOString());
});
test("reject delivery success if quote or lead identity, version or evidence is wrong",async()=>{
 const r=delivery();
 for(const value of [{...r,quote:{...r.quote,status:"DRAFT"}},{...r,lead:{...r.lead,version:5}},{...r,delivery:{...r.delivery,generationId:id(7)}},{...r,quote:{...r.quote,sentAt:generatedAt}}]){
  const {api}=fixture(()=>Response.json(value));await assert.rejects(api.recordDelivery(leadId,quoteId,leadVersion,quoteVersion,generationId,evidence),/manual delivery transaction receipt/);
 }
});
test("download verifies size, MIME, header checksum and exact bytes",async()=>{
 const headers={"Content-Type":"application/pdf","X-Document-SHA256":hash};
 const good=fixture(()=>new Response(bytes,{headers}));
 const result=await good.api.download(leadId,quoteId,generation,"pdf");
 assert.equal(result.filename,reference+".pdf");assert.deepEqual(new Uint8Array(await result.blob.arrayBuffer()),bytes);
 const tampered=bytes.slice();tampered[0]^=1;
 for(const response of [()=>new Response(tampered,{headers}),()=>new Response(bytes.slice(0,4),{headers}),()=>new Response(bytes,{headers:{...headers,"X-Document-SHA256":"b".repeat(64)}}),()=>new Response(bytes,{headers:{...headers,"Content-Type":"text/html"}})]){
  const {api}=fixture(response);await assert.rejects(api.download(leadId,quoteId,generation,"pdf"),/mismatch/);
 }
});
test("session change, wrong workspace and stale conflict do not appear successful",async()=>{
 const signedOut=fixture(()=>Response.json(envelope("current",{generation})));signedOut.auth.isSignedIn=false;
 await assert.rejects(signedOut.api.current(leadId,quoteId),/Signed Project Leads/);assert.equal(signedOut.calls.length,0);
 const changed=fixture(()=>{changed.auth.userId=id(7);return Response.json(envelope("current",{generation}));});
 await assert.rejects(changed.api.current(leadId,quoteId),/Signed Project Leads/);
 const conflict=fixture(()=>Response.json({error:"stale"},{status:409}));await assert.rejects(conflict.api.generate(leadId,quoteId,leadVersion,quoteVersion),e=>e.status===409);
 const wrong=createNativeQuotation({auth:conflict.auth,workspaceId:id(7),fetchImpl:()=>{throw Error("unexpected network call");}});await assert.rejects(wrong.current(leadId,quoteId),/Signed Project Leads/);
});
