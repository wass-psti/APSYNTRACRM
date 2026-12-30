// Loopback-only PostgREST with signed synthetic users and production CP08 SQL.
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {OrderIntakeOperationalClient} from '../frontend/order-intake-operational-client.js';
import {prepareOrderIntakePdf} from '../frontend/order-intake-document-files.js';
const port=Number(process.argv[2]),key=process.env.OI_FIXTURE_JWT_SECRET;
assert.ok(Number.isInteger(port)&&port>1024&&port<=65535);
assert.match(key??'',/^[a-f0-9]{96}$/);
assert.match(process.env.OI_OVERVIEW_FIXTURE??'',/^oi-history-\d+$/);
const workspace='00000000-0000-4000-8000-000000000001';
const foreign='00000000-0000-4000-8000-000000000002';
const actor='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
const denied='10000000-0000-4000-8000-000000000003';
function fixtureClient(user,scope){
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const payload=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user,role:'authenticated',exp:Math.floor(Date.now()/1000)+300});
 const token=payload+'.'+createHmac('sha256',key).update(payload).digest('base64url');
 const auth={userId:user,isSignedIn:true,authorized:async(path,options={})=>{
  const response=await fetch('http://127.0.0.1:'+port+path.replace('/rest/v1',''),{
   method:options.method||'GET',body:options.body===undefined?undefined:JSON.stringify(options.body),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
  const data=await response.json();
  if(!response.ok)throw Error(data.message||response.status);
  return data;
 }};
 const api={rpc:(name,args)=>auth.authorized('/rest/v1/rpc/'+name,{method:'POST',body:args})};
 return new OrderIntakeOperationalClient({auth,api,workspaceId:scope});
}
const client=fixtureClient(actor,workspace);
const native=(await client.read(new URLSearchParams({record_kind:'eq.native',limit:'1'})))[0];
const legacy=await client.detail('20000000-0000-4000-8000-000000000001');
const before=await Promise.all([client.detail(native.id),client.detail(legacy.id)]);
const blob=new Blob(['%PDF-1.4\nfixture exact bytes é\n%%EOF'],{type:'application/pdf'});
for(const row of [native,legacy]){
 const prepared=await prepareOrderIntakePdf(blob,'confirmation.pdf');
 const po=await prepareOrderIntakePdf(blob,'original-client-po.pdf');
 const doc={orderId:row.id,workspaceId:workspace,recordKind:row.record_kind,revision:row.revision,
  entity:{id:'fixture'},items:[],poNumber:row.po_number,currency:'PHP',total:'1'};
 const stored=await client.saveConfirmationDocument(doc,prepared);
 assert.deepEqual(await client.saveConfirmationDocument(doc,prepared),stored);
 await client.saveClientPo(row,po);
 const reopened=fixtureClient(actor,workspace);
 const trace=await reopened.documentTrace(row);
 assert.equal(trace.rows.length,2);
 for(const file of trace.rows){
  const retrieved=await reopened.readDocument(row,file);
  assert.deepEqual(await retrieved.blob.arrayBuffer(),await blob.arrayBuffer());
 }
 await assert.rejects(client.saveClientPo({...row,revision:row.revision+1},await prepareOrderIntakePdf(blob,'stale.pdf')),/row-level security/);
 await assert.rejects(client.saveClientPo(row,{...po,sha256:'0'.repeat(64)}),/DIGEST/);
 const outsider=fixtureClient(other,foreign),noAccess=fixtureClient(denied,workspace);
 assert.equal(await outsider.api.rpc('order_intake_read_document',{p_id:po.id}),null);
 assert.equal(await noAccess.api.rpc('order_intake_read_document',{p_id:po.id}),null);
 await assert.rejects(outsider.api.rpc('order_intake_save_document',{p_id:randomUUID(),p_order_id:row.id,p_kind:row.record_kind,
  p_revision:row.revision,p_category:'client_po',p_filename:po.filename,p_mime:'application/pdf',p_base64:po.base64,p_sha256:po.sha256}),/row-level security/);
}
assert.deepEqual(await Promise.all([client.detail(native.id),client.detail(legacy.id)]),before);
const coverage=await client.api.rpc('order_intake_document_coverage',{});
assert.equal(coverage.storedFiles,4);
assert.equal(coverage.withClientPO,2);
assert.equal(coverage.withConfirmation,2);
assert.equal(coverage.auditOnly,0);
console.log('PASS: CP08 PostgreSQL signed native+legacy exact bytes; idempotent retry, separate client PO, persisted readback, stale/foreign/denied writes, unchanged orders.');
