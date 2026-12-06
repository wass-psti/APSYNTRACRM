import test from "node:test";
import assert from "node:assert/strict";
import {createNativeInventoryRepository,normalizeMovementQuantity,type MovementInput} from "../lib/native-inventory.ts";
const workspaceId="00000000-0000-4000-8000-000000000001",userId="20000000-0000-4000-8000-000000000001";
const itemId="20000000-0000-4000-8000-000000000102",locationId="20000000-0000-4000-8000-000000000034";
const commandId="30000000-0000-4000-8000-000000000001",documentId="40000000-0000-4000-8000-000000000001";
const envelope={workspaceId,actorId:userId};
const input:MovementInput={company:"WASS",itemId,locationId,kind:"receive",delta:"1.125",reason:"Count"};
const receipt={...envelope,contract:"inventory-movement-v1",commandId,movementId:"1",companyCode:"WASS",itemId,locationId,before:"0.000",delta:"1.125",after:"1.125",reserved:"0.000",version:"1"};
const req={id:documentId,workspace_id:workspaceId,company_code:"WASS",item_id:itemId,location_id:locationId,department:"IT",purpose:"Fixture",quantity:"1.125",issued:"0.000",returned:"0.000",status:"requested",version:"1"};
test("decimal quantities preserve precision without floating point arithmetic",()=>{
  assert.equal(normalizeMovementQuantity("0.1"),"0.100");
  assert.equal(normalizeMovementQuantity("-2"),"-2.000");
  assert.equal(normalizeMovementQuantity("999999999999999.999"),"999999999999999.999");
  for(const value of ["0","1.0001","1e3","NaN","1000000000000000"])assert.throws(()=>normalizeMovementQuantity(value));
});
test("movement retries retain caller command ID and reject corrupt receipts",async()=>{
  let response:unknown=receipt;
  const calls:{name:string;args:Record<string,unknown>;options:unknown}[]=[];
  const repo=createNativeInventoryRepository({workspaceId,userId,signal:new AbortController().signal,
    api:{async rpc(name,args,options){calls.push({name,args,options});return response;}}});
  assert.equal((await repo.postMovement(commandId,input)).after,"1.125");
  await repo.postMovement(commandId,input);
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(calls[0].args.p_command_id,commandId);
  assert.equal((calls[0].options as {retryUnauthorized:boolean}).retryUnauthorized,false);
  response={...receipt,after:"1.126"};await assert.rejects(repo.postMovement(commandId,input),/receipt/);
  response={...receipt,actorId:"other"};await assert.rejects(repo.postMovement(commandId,input),/signed workspace/);
});
test("stock detail rejects inconsistent available quantities and wrong company",async()=>{
  const balance={workspace_id:workspaceId,company_code:"WASS",item_id:itemId,location_id:locationId,on_hand:"5.125",reserved:"2.000",available:"3.125",version:"2"};
  let response:unknown={...envelope,contract:"inventory-stock-detail-v1",companyCode:"WASS",itemId,balances:[balance],movements:[],nextCursor:null};
  const repo=createNativeInventoryRepository({workspaceId,userId,signal:new AbortController().signal,api:{async rpc(){return response;}}});
  assert.equal((await repo.stockDetail("WASS",itemId)).balances[0].available,"3.125");
  response={...response as object,balances:[{...balance,available:"3.126"}]};await assert.rejects(repo.stockDetail("WASS",itemId),/balance/);
  await assert.rejects(repo.stockDetail("PSTI",itemId),/scope/);
});
test("requisition document contracts validate version, scope and quantity",async()=>{
  let response:unknown={...envelope,contract:"inventory-requisition-v1",commandId,record:req};
  const repo=createNativeInventoryRepository({workspaceId,userId,signal:new AbortController().signal,api:{async rpc(){return response;}}});
  assert.equal((await repo.requisitionCommand(commandId,documentId,"create",null,{company_code:"WASS",item_id:itemId,location_id:locationId,department:"IT",purpose:"Fixture",quantity:"1.125"})).status,"requested");
  response={...envelope,contract:"inventory-requisition-v1",commandId,record:{...req,version:"2",status:"approved"}};
  assert.equal((await repo.requisitionCommand(commandId,documentId,"approve","1")).version,"2");
  response={...envelope,contract:"inventory-documents-v1",kind:"requisition",records:[req],nextCursor:null};
  assert.equal((await repo.documents("requisition","WASS")).records.length,1);
  await assert.rejects(repo.documents("requisition","PSTI"),/scope/);
  response={...envelope,contract:"inventory-documents-v1",kind:"requisition",records:[{...req,returned:"1.000"}],nextCursor:null};
  await assert.rejects(repo.documents("requisition","WASS"),/requisition response/);
});
