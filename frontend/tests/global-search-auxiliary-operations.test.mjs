import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationalSearchAdapters,readOperationalSearchRecordDetail} from '../global-search-auxiliary-operations.js';
import {createNativeSearchRegistry} from '../global-search-adapters.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';

const user='40000000-0000-4000-8000-000000000001';
const itemId='40000000-0000-4000-8000-000000000002';
const categoryId='40000000-0000-4000-8000-000000000003';
const unitId='40000000-0000-4000-8000-000000000004';
const companyWass='40000000-0000-4000-8000-000000000005';
const companyPsti='40000000-0000-4000-8000-000000000006';
const item={id:itemId,workspace_id:workspaceId,company_code:'WASS',sku:'PUMP-01',
 name:'Pump motor',description:'Replacement pump motor',category_id:categoryId,unit_id:unitId,
 supplier_id:null,default_location_id:null,minimum_quantity:0,unit_cost:null,selling_price:null,
 version:1,archived_at:null,identifiers:[{kind:'barcode',value:'PUMP-BAR-01'}]};
const snapshot={contract:'inventory-snapshot-v1',workspaceId,actorId:user,
 companies:[{id:companyWass,code:'WASS',name:'WASS'},{id:companyPsti,code:'PSTI',name:'PSTI'}],
 categories:[],units:[],suppliers:[],locations:[],items:[item],nextCursor:null,
 activeItemCount:1,transactionMetricsAvailable:false};
const label={id:itemId,company_code:'WASS',sku:'PUMP-01',name:'Pump motor'};
const reservation={id:'paseo-res-01',name:'Pump Operator',bookingStatus:'confirmed',paymentStatus:'verified'};
function fixture(){
 const calls=[];
 const auth={isSignedIn:true,userId:user,async getVerifiedUser(){return {id:user};},
  async token(){calls.push('token');return 'signed-token';}};
 const api={async context(){return {user_id:user,workspace_id:workspaceId};},
  async rpc(name,args){calls.push({name,args});
   if(name==='inventory_snapshot_v1')return structuredClone(snapshot);
   if(name==='inventory_item_labels_v1')return {contract:'inventory-item-labels-v1',
    workspaceId,actorId:user,records:[structuredClone(label)]};
   throw new Error('Unexpected RPC '+name);
  }};
 const readPaseoManagement=async(token,options)=>{calls.push({token,options});return {
  status:'VERIFIED',reservations:[structuredClone(reservation)]
 };};
 return {auth,api,calls,readPaseoManagement};
}

test('Inventory and Paseo adapters search existing signed records with bounded results',async()=>{
 const f=fixture();
 const adapters=createOperationalSearchAdapters(f);
 assert.deepEqual(adapters.map(adapter=>adapter.id),['inventory-items','paseo-reservations']);
 const registry=createNativeSearchRegistry(adapters,{limit:20});
 const result=await registry.search('pump',{userId:user,workspaceId});
 assert.equal(result.errors.length,0,JSON.stringify(result.errors));
 assert.equal(result.results.length,2);
 assert.ok(result.results.some(row=>row.applicationId==='inventory'&&row.recordId===itemId));
 assert.ok(result.results.some(row=>row.applicationId==='paseo'&&row.recordId===reservation.id));
 assert.ok(result.results.every(row=>row.href==='#/inventory'||row.href==='#/paseo'));
 assert.ok(f.calls.some(call=>call.name==='inventory_snapshot_v1'&&call.args.p_company_code==='ALL'));
 assert.ok(f.calls.some(call=>call.token==='signed-token'&&call.options.query==='pump'));
});

test('detail readers resolve the exact Inventory item and Paseo reservation',async()=>{
 const f=fixture();
 const inventory=await readOperationalSearchRecordDetail({
  applicationId:'inventory',recordId:itemId,auth:f.auth,api:f.api,workspaceId,
  readPaseoManagement:f.readPaseoManagement
 });
 assert.deepEqual(inventory,label);
 const paseo=await readOperationalSearchRecordDetail({
  applicationId:'paseo',recordId:reservation.id,auth:f.auth,api:f.api,workspaceId,
  readPaseoManagement:f.readPaseoManagement
 });
 assert.deepEqual(paseo,reservation);
 assert.ok(f.calls.some(call=>call.name==='inventory_item_labels_v1'));
 assert.ok(f.calls.some(call=>call.token==='signed-token'&&call.options.query===reservation.id));
});

test('a changed signed workspace is rejected before Inventory or Paseo data is returned',async()=>{
 const f=fixture();
 f.api.context=async()=>({user_id:user,workspace_id:'40000000-0000-4000-8000-000000000099'});
 const adapters=createOperationalSearchAdapters(f);
 const results=await Promise.allSettled(adapters.map(adapter=>adapter.read('pump',{userId:user,workspaceId})));
 assert.ok(results.every(result=>result.status==='rejected'));
});

test('Paseo search denial is an empty source result and does not fabricate reservations',async()=>{
 const f=fixture();
 f.readPaseoManagement=async()=>({status:'DENIED'});
 const adapters=createOperationalSearchAdapters(f);
 const result=await adapters[1].read('pump',{userId:user,workspaceId});
 assert.deepEqual(result,[]);
});

test('Paseo adapter bounds search terms to the existing 120-character query contract',async()=>{
 const f=fixture();
 const adapter=createOperationalSearchAdapters(f)[1];
 await adapter.read('p'.repeat(200),{userId:user,workspaceId});
 const call=f.calls.find(value=>value.token==='signed-token');
 assert.equal(call.options.query.length,120);
});
