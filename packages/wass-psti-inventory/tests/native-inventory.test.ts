import test from "node:test";
import assert from "node:assert/strict";
import {createNativeInventoryRepository,inventoryErrorMessage,referencePath,type ItemInput} from "../lib/native-inventory.ts";
const workspaceId="00000000-0000-4000-8000-000000000001",userId="20000000-0000-4000-8000-000000000001";
const itemId="20000000-0000-4000-8000-000000000101",refId="20000000-0000-4000-8000-000000000021";
const input:ItemInput={company_code:"WASS",sku:"QA",name:"Item",description:"",category_id:refId,unit_id:refId,supplier_id:null,default_location_id:null,minimum_quantity:0,unit_cost:null,selling_price:null,barcode:null,qr:null};
const item={...input,id:itemId,workspace_id:workspaceId,version:1,archived_at:null,identifiers:[]};
const envelope={workspaceId,actorId:userId};
const snapshot={...envelope,contract:"inventory-snapshot-v1",companies:[{id:refId,code:"WASS",name:"WASS"},{id:itemId,code:"PSTI",name:"PSTI"}],categories:[],units:[],suppliers:[],locations:[],items:[item],nextCursor:null,activeItemCount:1,transactionMetricsAvailable:false};
test("signed native repository uses exact RPC names and scope; no synthetic fallback",async()=>{
 const controller=new AbortController(),calls:{name:string;args:Record<string,unknown>;options:unknown}[]=[];
 const repo=createNativeInventoryRepository({userId,workspaceId,signal:controller.signal,api:{async rpc(name,args,options){calls.push({name,args,options});return name==="inventory_snapshot_v1"?snapshot:{...envelope,contract:"inventory-item-v1",record:item};}}});
 assert.equal((await repo.snapshot("WASS")).items[0].sku,"QA");
 assert.deepEqual(calls[0].args,{p_workspace_id:workspaceId,p_company_code:"WASS",p_after_id:null,p_limit:50,p_include_archived:false});
 assert.equal((await repo.saveItem(itemId,null,input)).version,1);
 assert.equal(calls[1].name,"inventory_save_item_v1");
 assert.equal((calls[1].options as {retryUnauthorized:boolean}).retryUnauthorized,false);
 controller.abort();await assert.rejects(repo.snapshot());assert.equal(calls.length,2);
});
test("reject mismatched identity, company, and unavailable backend instead of inventing records",async()=>{
 const controller=new AbortController();
 let response:unknown={...snapshot,actorId:"foreign"};
 const repo=createNativeInventoryRepository({userId,workspaceId,signal:controller.signal,api:{async rpc(){if(response instanceof Error)throw response;return response;}}});
 await assert.rejects(repo.snapshot(),/signed workspace/);
 response=snapshot;await assert.rejects(repo.snapshot("PSTI"),/requested scope/);
 response=new Error("network down");await assert.rejects(repo.snapshot(),/network down/);
});
test("version conflict, missing reference, and hierarchy handling",()=>{
 assert.match(inventoryErrorMessage({code:"PT409"}),/another session/);
 assert.match(inventoryErrorMessage({code:"23505",status:409}),/already uses/);
 assert.equal(referencePath([{id:refId,workspace_id:workspaceId,name:"Warehouse",version:1},{id:itemId,workspace_id:workspaceId,name:"Bin",parent_id:refId,version:1}],itemId),"Warehouse / Bin");
});
