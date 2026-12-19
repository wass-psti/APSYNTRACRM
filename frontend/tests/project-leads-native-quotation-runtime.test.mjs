import test from "node:test";
import assert from "node:assert/strict";
import {createQuotationRuntimeAdapter} from "../../supabase/functions/project-leads-quotation/runtime-adapter.js";
import {createQuotationHandler} from "../../supabase/functions/project-leads-quotation/handler.js";

const id=n=>"87000000-0000-4000-8000-00000000000"+n;
const scope={workspaceId:id(1),leadId:id(2),quoteId:id(3)},claims={sub:id(4),role:"authenticated",session_id:id(5),exp:2000000000};
const request={...scope,leadVersion:7,quoteVersion:3};
const delivery={...request,generationId:id(6),method:"email",deliveredAt:"2026-12-10T09:30:00.000Z",reference:"External delivery evidence",confirmed:true};
function fixture(){
 const calls=[];let result=[{result:{ok:true}}];
 const tx=(strings,...values)=>{calls.push({sql:strings.join("?"),values});return Promise.resolve(result);};
 tx.json=value=>({encoded:value});
 const storage={writeArtifact:async()=>{},readArtifact:async()=>new Uint8Array()},render=async()=>{};
 const adapter=createQuotationRuntimeAdapter({claims,scope,storage,render,signedTransaction:async(identity,operation)=>{assert.equal(identity,claims);return operation(tx);}});
 return {adapter,calls,storage,render,setResult:value=>{result=value;}};
}
test("runtime binds all five operations to the exact signed private transaction interface",async()=>{
 const f=fixture(),receipt={sourceHash:"a".repeat(64),artifacts:[]},proof={delivery:"MANUAL_EXTERNAL_RECORD"};
 await f.adapter.current(scope);
 await f.adapter.loadSource(request);
 await f.adapter.registerGeneration(request,receipt);
 await f.adapter.loadGeneration(delivery);
 await f.adapter.registerDelivery(delivery,proof);
 assert.deepEqual(f.calls.map(c=>c.sql.match(/project_leads\.([a-z_]+)/)[1]),["native_quote_current","native_quote_prepare_new","native_quote_register_generation","native_quote_load_generation","native_quote_commit_delivery"]);
 for(const call of f.calls)assert.deepEqual(call.values.slice(0,3),Object.values(scope));
 assert.deepEqual(f.calls[1].values.slice(3),[7,3]);
 assert.deepEqual(f.calls[2].values.slice(3),[7,3,{encoded:receipt}]);
 assert.deepEqual(f.calls[3].values.slice(3),[7,3,id(6)]);
 assert.deepEqual(f.calls[4].values.slice(3),[7,3,id(6),"email",delivery.deliveredAt,delivery.reference,true,{encoded:proof}]);
 assert.equal(f.adapter.render,f.render);
 assert.equal(f.adapter.readArtifact,f.storage.readArtifact);
 assert.equal(f.adapter.writeArtifact,f.storage.writeArtifact);
});
test("runtime prevents scope substitution before invoking a transaction",()=>{
 const f=fixture();
 assert.throws(()=>f.adapter.current({...scope,workspaceId:id(9)}),/identity changed/);
 assert.throws(()=>f.adapter.loadSource({...request,quoteId:id(9)}),/identity changed/);
 assert.throws(()=>f.adapter.registerDelivery({...delivery,leadId:id(9)},{}),/identity changed/);
 assert.equal(f.calls.length,0);
});
test("runtime preserves legitimate null result and rejects malformed database envelopes",async()=>{
 const f=fixture();f.setResult([{result:null}]);assert.equal(await f.adapter.current(scope),null);
 for(const bad of [[],[{}],[{result:null},{result:null}],null]){
  f.setResult(bad);await assert.rejects(f.adapter.current(scope),/Invalid native quotation transaction response/);
 }
});
test("handler binds the adapter to the validated three-part identity, not arbitrary request fields",async()=>{
 let actual;
 const handler=createQuotationHandler({authenticate:async()=>claims,adapterFor:(actor,identity)=>{actual={actor,identity};return {current:async()=>null};}});
 const response=await handler(new Request("https://example.test",{method:"POST",body:JSON.stringify({operation:"current",...scope})}));
 assert.equal(response.status,200);
 assert.deepEqual(actual,{actor:claims,identity:scope});
});
