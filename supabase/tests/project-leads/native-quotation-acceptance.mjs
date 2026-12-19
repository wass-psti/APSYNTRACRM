import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {mkdtemp,readFile,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {unzipSync,strFromU8} from "fflate";
import {createNativeQuotation} from "../../../frontend/apps/ProjectLeads/native-quotation.js";

const sha=bytes=>createHash("sha256").update(bytes).digest("hex");

// Explicit integration test helper for the existing disposable Supabase runner.
// The caller must prepare an approved DRAFT through the real signed quote RPC,
// and supply independent read-only DB/Storage evidence readers. This is not
// invoked by the old procurement test that seeds an ACCEPTED quotation.
export async function certifyNativeQuotation({admin,seller,viewer,workspaceId,leadId,quoteId,baseUrl,apiKey,readPersisted,readDeliveryAudit}){
 assert.equal(process.env.CI,"true");
 assert.equal(process.env.GITHUB_ACTIONS,"true");
 assert.equal(baseUrl,"http://127.0.0.1:55431");
 assert.match(process.env.PL_NATIVE_DB??"",/^supabase_db_pl-native-tender-\d+-\d+$/);
 assert.equal(typeof readPersisted,"function");
 assert.equal(typeof readDeliveryAudit,"function");
 const transport=account=>createNativeQuotation({auth:account.auth,workspaceId,baseUrl,apiKey});
 const signedRead=async()=>{
  const snapshot=await admin.api.rpc("project_leads_quotes_v1",{p_workspace_id:workspaceId,p_lead_id:leadId,p_quote_id:quoteId});
  assert.equal(snapshot.items.length,1);
  assert.equal(snapshot.items[0].id,quoteId);
  return {lead:snapshot.lead,quote:snapshot.items[0]};
 };
 const initial=await signedRead();
 assert.equal(initial.quote.status,"DRAFT");
 assert.equal(initial.quote.sentAt,null);
 const leadVersion=initial.lead.version,quoteVersion=initial.quote.version;
 const issuer=transport(admin);
 assert.equal(await issuer.current(leadId,quoteId),null);
 await assert.rejects(transport(viewer).generate(leadId,quoteId,leadVersion,quoteVersion),e=>e.status===403);
 if(leadVersion>1)await assert.rejects(issuer.generate(leadId,quoteId,leadVersion-1,quoteVersion),e=>e.status===409);

 // Independent signed callers exercise the actual registration lock.
 const concurrent=await Promise.allSettled([admin,seller].map(account=>transport(account).generate(leadId,quoteId,leadVersion,quoteVersion)));
 assert.equal(concurrent.filter(r=>r.status==="fulfilled").length,1);
 assert.equal(concurrent.find(r=>r.status==="rejected").reason.status,409);
 const generation=concurrent.find(r=>r.status==="fulfilled").value;
 assert.deepEqual(await issuer.current(leadId,quoteId),generation);
 assert.deepEqual(await signedRead(),initial);
 await assert.rejects(issuer.generate(leadId,quoteId,leadVersion,quoteVersion),e=>e.status===409);

 const originals=new Map();
 for(const artifact of generation.artifacts){
  const downloaded=await issuer.download(leadId,quoteId,generation,artifact.format);
  const bytes=Buffer.from(await downloaded.blob.arrayBuffer());
  assert.equal(downloaded.filename,artifact.filename);
  assert.equal(bytes.length,artifact.sizeBytes);
  assert.equal(sha(bytes),artifact.checksum);
  const persisted=await readPersisted(artifact.fileId);
  assert.equal(persisted.fileId,artifact.fileId);
  assert.equal(persisted.quoteId,quoteId);
  assert.equal(persisted.checksum,artifact.checksum);
  assert.equal(persisted.scannedAt,null);
  assert.deepEqual(Buffer.from(persisted.bytes),bytes);
  const viewerCopy=await transport(viewer).download(leadId,quoteId,generation,artifact.format);
  assert.deepEqual(Buffer.from(await viewerCopy.blob.arrayBuffer()),bytes);
  if(artifact.format==="pdf"){
   assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
   assert.match(bytes.toString("latin1"),/%%EOF\s*$/);
  }else{
   const parts=unzipSync(bytes);
   assert.ok(parts["[Content_Types].xml"]);
   const xml=strFromU8(parts["word/document.xml"]);
   assert.match(xml,/ORIGINAL/);
   assert.doesNotMatch(xml,/· SENT/);
  }
  originals.set(artifact.filename,bytes);
 }
 assert.equal(originals.size,2);

 // Actual handoff to a disposable test recipient directory, not a claim of
 // email delivery or live customer delivery. Both copied bytes are reread.
 const recipient=await mkdtemp(join(tmpdir(),"native-quote-fixture-recipient-"));
 try{
  for(const [filename,bytes] of originals){
   assert.match(filename,/^[A-Za-z0-9_-]+-R[1-9]\d*\.(pdf|docx)$/);
   const target=join(recipient,filename);
   await writeFile(target,bytes,{flag:"wx"});
   assert.deepEqual(await readFile(target),bytes);
  }
  const evidence={method:"other",deliveredAt:new Date().toISOString(),reference:"Disposable fixture recipient handoff "+randomUUID(),confirmed:true};
  assert.ok(Date.parse(evidence.deliveredAt)>=Date.parse(generation.generatedAt));
  await assert.rejects(issuer.recordDelivery(leadId,quoteId,leadVersion,quoteVersion,generation.id,{...evidence,confirmed:false}));
  assert.deepEqual(await signedRead(),initial);
  const delivered=await issuer.recordDelivery(leadId,quoteId,leadVersion,quoteVersion,generation.id,evidence);
  assert.equal(delivered.quote.status,"SENT");
  assert.equal(delivered.lead.version,leadVersion+1);
  assert.equal(delivered.quote.version,quoteVersion+1);
  assert.equal(Date.parse(delivered.quote.sentAt),Date.parse(evidence.deliveredAt));
  const stored=await signedRead();
  assert.equal(stored.quote.status,"SENT");
  assert.equal(stored.lead.version,delivered.lead.version);
  assert.equal(stored.quote.version,delivered.quote.version);
  assert.deepEqual(await issuer.current(leadId,quoteId),generation);
  const audit=await readDeliveryAudit(quoteId);
  assert.equal(audit.delivery,"MANUAL_EXTERNAL_RECORD");
  assert.equal(audit.generationId,generation.id);
  assert.equal(audit.reference,evidence.reference);
  assert.equal(audit.malwareScanPerformed,false);
  await assert.rejects(issuer.recordDelivery(leadId,quoteId,leadVersion,quoteVersion,generation.id,evidence),e=>e.status===409);
  const accepted=await admin.api.rpc("project_leads_quote_write_v1",{p_workspace_id:workspaceId,p_lead_id:leadId,p_expected_version:stored.lead.version,p_operation:"decide",p_quote_id:quoteId,p_quote_version:stored.quote.version,p_fields:{status:"ACCEPTED"}});
  assert.equal(accepted.quote.status,"ACCEPTED");
  assert.equal(accepted.lead.stage.key,"po_received");
  assert.deepEqual(await issuer.current(leadId,quoteId),generation);
  return {accepted,generation,originals};
 }finally{await rm(recipient,{recursive:true,force:true});}
}
