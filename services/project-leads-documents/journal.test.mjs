import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createDocumentJournal,inspectDocumentJournal} from "./journal.mjs";
import {createClientDocumentGateway} from "./gateway.mjs";
import {createDocumentListener,documentRoute} from "./listener.mjs";
const owner="50000000-0000-4000-8000-000000000001";
const key="library_client/"+owner+"/12345678-1234-4234-8234-123456789012";
const bytes=Buffer.from("%PDF-1.4\nfixture");
const file={originalname:"fixture.pdf",mimetype:"application/pdf",buffer:bytes,size:bytes.length};
async function fixture(t,overrides={}){
 const path=await mkdtemp(join(tmpdir(),"pl-doc-journal-"));
 t.after(()=>rm(path,{recursive:true,force:true}));
 const journal=await createDocumentJournal(path);
 const objects=new Set(),refs=new Set(),calls=[];
 const gateway=createClientDocumentGateway({journal:overrides.journal?.(journal)??journal,
  database:{scope:async()=>{},commit:async p=>{calls.push("commit");refs.add(p.storageKey);return {ok:true};},...overrides.database},
  scanner:{scan:async()=>{}},extractText:async()=>null,
  storage:{
   async put(k){assert.equal((await journal.pending()).some(x=>x.key===k),true);objects.add(k);calls.push("put");},
   async remove(k){objects.delete(k);calls.push("remove");},
   ...overrides.storage
  }});
 return {path,journal,gateway,objects,refs,calls};
}
test("intent persists across reopening; unknown and unreferenced outcomes never delete objects",async t=>{
 const f=await fixture(t);await f.journal.begin(key);
 const reopened=await createDocumentJournal(f.path);
 assert.equal((await reopened.pending())[0].reason,"upload-pending");
 await reopened.report({key,reason:"commit-outcome-unknown"});
 assert.equal((await inspectDocumentJournal(reopened,async()=>true))[0].disposition,"referenced-retain");
 assert.equal((await inspectDocumentJournal(reopened,async()=>false))[0].disposition,"unreferenced-review-required");
 assert.equal((await reopened.pending()).length,1);
});
test("successful upload records before PUT and settles after committed metadata",async t=>{
 const f=await fixture(t);
 assert.deepEqual(await f.gateway.upload(owner,"OTHER",0,file),{ok:true});
 assert.deepEqual(f.calls,["put","commit"]);assert.equal(f.objects.size,1);
 assert.equal(f.refs.size,1);assert.deepEqual(await f.journal.pending(),[]);
});
test("definite rollback removes object and settles journal",async t=>{
 const f=await fixture(t,{database:{commit:async()=>{throw Object.assign(Error("conflict"),{definitelyRolledBack:true});}}});
 await assert.rejects(f.gateway.upload(owner,"OTHER",0,file),/conflict/);
 assert.equal(f.objects.size,0);assert.deepEqual(await f.journal.pending(),[]);
});
test("cleanup failure remains durable after restart",async t=>{
 const f=await fixture(t,{database:{commit:async()=>{throw Object.assign(Error("conflict"),{definitelyRolledBack:true});}},storage:{remove:async()=>{throw Error("storage unavailable");}}});
 await assert.rejects(f.gateway.upload(owner,"OTHER",0,file),/conflict/);
 const records=await (await createDocumentJournal(f.path)).pending();
 assert.equal(records.length,1);assert.equal(records[0].reason,"storage-cleanup-failed");assert.equal(f.objects.has(records[0].key),true);
});
test("ambiguous commit preserves object and records recovery even after restart",async t=>{
 const f=await fixture(t,{database:{commit:async()=>{throw Error("connection lost");}}});
 await assert.rejects(f.gateway.upload(owner,"OTHER",0,file),/connection lost/);
 const records=await (await createDocumentJournal(f.path)).pending();
 assert.equal(records.length,1);assert.equal(records[0].reason,"commit-outcome-unknown");assert.equal(f.objects.has(records[0].key),true);
});
test("journal unavailable before upload prevents storage side effects",async t=>{
 const f=await fixture(t,{journal:j=>({...j,begin:async()=>{throw Error("journal unavailable");}})});
 await assert.rejects(f.gateway.upload(owner,"OTHER",0,file),/journal unavailable/);
 assert.equal(f.objects.size,0);assert.deepEqual(f.calls,[]);
});
test("journal completion failure after commit cannot delete committed object",async t=>{
 const f=await fixture(t,{journal:j=>({...j,complete:async()=>{throw Error("journal unavailable");}})});
 await assert.rejects(f.gateway.upload(owner,"OTHER",0,file),/journal unavailable/);
 assert.equal(f.objects.size,1);assert.equal(f.refs.size,1);
 assert.equal((await f.journal.pending())[0].reason,"upload-pending");
 assert.equal((await inspectDocumentJournal(f.journal,async k=>f.refs.has(k)))[0].disposition,"referenced-retain");
});
test("private listener handles only exact POST route with original bearer and body",async t=>{
 const received=[];
 const listener=createDocumentListener(async request=>{
  received.push({authorization:request.headers.get("authorization"),url:request.url,body:Buffer.from(await request.arrayBuffer())});
  return new Response('{"ok":true}',{headers:{"content-type":"application/json","cache-control":"no-store"}});
 });
 await new Promise(resolve=>listener.listen(0,"127.0.0.1",resolve));
 t.after(()=>new Promise(resolve=>listener.close(resolve)));
 const base="http://127.0.0.1:"+listener.address().port;
 assert.equal((await fetch(base+"/unrelated")).status,404);
 assert.equal((await fetch(base+documentRoute)).status,405);
 const reply=await fetch(base+documentRoute+"?operation=upload",{method:"POST",headers:{authorization:"Bearer disposable"},body:bytes});
 assert.equal(reply.status,200);assert.equal(reply.headers.get("cache-control"),"no-store");
 assert.equal(received.length,1);assert.equal(received[0].authorization,"Bearer disposable");assert.deepEqual(received[0].body,bytes);
});

test("timed-out PUT remains reviewable even when the immediate cleanup succeeds",async t=>{
 const f=await fixture(t,{storage:{put:async()=>{throw Error("PUT outcome unknown");}}});
 await assert.rejects(f.gateway.upload(owner,"OTHER",0,file),/PUT outcome unknown/);
 assert.deepEqual(f.calls,["remove"]);
 const records=await (await createDocumentJournal(f.path)).pending();
 assert.equal(records.length,1);assert.equal(records[0].reason,"put-outcome-unknown");
});
