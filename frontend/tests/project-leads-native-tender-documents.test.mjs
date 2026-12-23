import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createNativeTenderDocuments,TENDER_BUCKET} from "../apps/ProjectLeads/native-tender-documents.js";
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from "../workspace-identity.js";

const actor="11111111-1111-4111-8111-111111111111";
const tender="22222222-2222-4222-8222-222222222222";
const attachment="33333333-3333-4333-8333-333333333333";
const other="44444444-4444-4444-8444-444444444444";
const pdf="application/pdf";
const docx="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const xlsx="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const source=(name,type)=>new File([type===pdf?"%PDF-1.7\nfixture\n%%EOF":new Uint8Array([80,75,3,4,5,6,7,8,9,10,11,12])],name,{type});
const sha=bytes=>createHash("sha256").update(Buffer.from(bytes)).digest("hex");

function harness({lostUpload=false,corruptUpload=false,stale=false,wrongScope=false,corruptDownload=false}={}){
 const objects=new Map(),calls=[],rpcCalls=[],urls=new Map(),revoked=[];
 const auth={userId:actor,isSignedIn:true,token:async()=>"test-token"};
 let metadata,created=0;
 const api={rpc:async(name,args)=>{
  rpcCalls.push({name,args});
  const scope={workspaceId,crmUserId:wrongScope?other:actor,tenderId:tender};
  if(name==="project_leads_native_tender_document_commit_v1"){
   if(stale)throw Object.assign(Error("Tender changed"),{status:409});
   const path=["native_pre_bid",workspaceId,tender,actor,args.p_object_id].join("/");
   assert.ok(objects.has(path),"cannot commit a nonexistent file");
   metadata={id:attachment,objectPath:path,filename:args.p_filename,mimeType:args.p_mime_type,sizeBytes:args.p_size_bytes,checksum:args.p_checksum,scannedAt:null,current:true};
   assert.equal(args.p_checksum,sha(objects.get(path)));
   return {...scope,contract:"project-leads-tender-document-commit-v1",tender:{id:tender,version:args.p_expected_version+1,documents:[metadata]}};
  }
  assert.equal(name,"project_leads_native_tender_document_read_v1");
  assert.equal(args.p_attachment_id,attachment);
  return {...scope,contract:"project-leads-native-tender-document-v1",attachmentId:attachment,...metadata};
 }};
 const fetchImpl=async(url,options)=>{
  const parsed=new URL(url);
  assert.equal(parsed.origin,"https://storage.example.test");
  assert.equal(options.headers.Authorization,"Bearer test-token");
  assert.equal(options.credentials,"omit");
  assert.equal(options.redirect,"error");
  const path=parsed.pathname.split("/"+TENDER_BUCKET+"/")[1];
  assert.ok(path.startsWith("native_pre_bid/"+workspaceId+"/"+tender+"/"));
  calls.push({path,method:options.method});
  if(options.method==="POST"){
   assert.equal(options.headers["x-upsert"],"false");
   const bytes=new Uint8Array(await options.body.arrayBuffer());
   if(corruptUpload)bytes[bytes.length-1]^=1;
   objects.set(path,bytes);
   if(lostUpload)throw Error("Connection interrupted after upload");
   return new Response(null,{status:201});
  }
  assert.match(parsed.pathname,/\/object\/authenticated\//);
  if(!objects.has(path))return new Response(null,{status:404});
  const bytes=objects.get(path).slice();
  if(corruptDownload&&metadata)bytes[bytes.length-1]^=1;
  return new Response(bytes);
 };
 const transport=createNativeTenderDocuments({auth,api,workspaceId,baseUrl:"https://storage.example.test",apiKey:"test-publishable",fetchImpl,
  createUrl:blob=>{const url="blob:test-"+(++created);urls.set(url,blob);return url;},
  revokeUrl:url=>revoked.push(url)});
 return {transport,auth,objects,calls,rpcCalls,urls,revoked};
}

for(const [name,type] of [["bid.pdf",pdf],["bid.docx",docx],["bid.xlsx",xlsx]]){
 test("native tender round trip: "+name,async()=>{
  const h=harness(),file=source(name,type);
  const receipt=await h.transport.uploadTender(tender,4,file);
  assert.equal(receipt.version,5);
  assert.equal(receipt.documents[0].scannedAt,null);
  assert.deepEqual(h.calls.map(c=>c.method),["POST","GET"]);
  const {url}=await h.transport.downloadTender(tender,attachment);
  assert.deepEqual(Buffer.from(await h.urls.get(url).arrayBuffer()),Buffer.from(await file.arrayBuffer()));
  h.transport.close();
  assert.deepEqual(h.revoked,[url]);
 });
}
test("lost upload response verifies existing original bytes before commit",async()=>{
 const h=harness({lostUpload:true});
 await h.transport.uploadTender(tender,2,source("bid.pdf",pdf));
 assert.equal(h.objects.size,1);
 assert.equal(h.rpcCalls.length,1);
});
test("changed uploaded bytes never commit metadata",async()=>{
 const h=harness({corruptUpload:true});
 await assert.rejects(h.transport.uploadTender(tender,2,source("bid.pdf",pdf)),/byte verification/);
 assert.equal(h.rpcCalls.length,0);
});
test("stale version is rejected and immutable pending bytes are retained",async()=>{
 const h=harness({stale:true});
 await assert.rejects(h.transport.uploadTender(tender,2,source("bid.pdf",pdf)),{status:409});
 assert.equal(h.objects.size,1);
 assert.equal(h.rpcCalls.length,1);
});
test("mismatched signed response is rejected",async()=>{
 const h=harness({wrongScope:true});
 await assert.rejects(h.transport.uploadTender(tender,2,source("bid.pdf",pdf)),/Unexpected signed/);
});
test("corrupt downloaded bytes never produce a download URL",async()=>{
 const h=harness({corruptDownload:true});
 await h.transport.uploadTender(tender,2,source("bid.pdf",pdf));
 await assert.rejects(h.transport.downloadTender(tender,attachment),/byte verification/);
 assert.equal(h.urls.size,0);
});
test("invalid filename, MIME and signature are rejected before transfer",async()=>{
 const h=harness();
 await assert.rejects(h.transport.uploadTender(tender,2,source("bid.exe",pdf)),/Select PDF/);
 await assert.rejects(h.transport.uploadTender(tender,2,new File(["invalid document bytes"],"bid.pdf",{type:pdf})),/matching file signature/);
 assert.equal(h.calls.length,0);
});
test("session changes and closed transport prevent transfer",async()=>{
 const h=harness();
 h.auth.userId=other;
 await assert.rejects(h.transport.uploadTender(tender,2,source("bid.pdf",pdf)),/session changed/);
 h.auth.userId=actor;
 h.transport.close();
 await assert.rejects(h.transport.uploadTender(tender,2,source("bid.pdf",pdf)),/session changed/);
 assert.equal(h.calls.length,0);
});
