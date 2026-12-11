import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNativeSearchAdapter,createNativeSearchRegistry,NATIVE_SEARCH_ADAPTER_LIMIT} from '../global-search-adapters.js';
import {createRemainingNativeSearchAdapters,createAuxiliaryNativeSearchAdapters} from '../global-search-native-apps.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';

const user='60000000-0000-4000-8000-000000000001';
function fixture(){
 const calls=[];
 const auth={isSignedIn:true,userId:user,async getVerifiedUser(){return {id:user};},
  async token(){return 'signed-token';}};
 const api={async context(){calls.push('context');return {user_id:user,workspace_id:WORK_MANAGEMENT_WORKSPACE_ID};},
  async rpc(name){calls.push(name);return {};}};
 return {auth,api,calls};
}

test('six auxiliary applications fill the 21-adapter registry without truncation',()=>{
 const {auth,api}=fixture();
 const fixed=Array.from({length:6},(_,index)=>createNativeSearchAdapter({
  id:'fixed-'+String(index+1).padStart(2,'0'),applicationId:'fixed-'+String(index+1).padStart(2,'0'),
  name:'Existing CRM adapter',recordType:'Existing record',read:async()=>[],
  getId:row=>row.id,getTitle:row=>row.title,getHref:()=> '#/boards'
 }));
 const remaining=createRemainingNativeSearchAdapters({auth,api,getBoards:()=>[]});
 const auxiliary=createAuxiliaryNativeSearchAdapters({auth,api});
 assert.equal(remaining.length,9);
 assert.deepEqual(auxiliary.map(adapter=>adapter.id),[
  'worktracer-activities','project-leads-registry','inventory-items',
  'paseo-reservations','chatroom-conversations','intracom-discussions'
 ]);
 const all=[...fixed,...remaining,...auxiliary];
 assert.equal(all.length,21);
 assert.equal(new Set(all.map(adapter=>adapter.id)).size,21);
 const registry=createNativeSearchRegistry(all);
 assert.equal(NATIVE_SEARCH_ADAPTER_LIMIT,21);
 assert.equal(registry.adapters.length,21);
});

test('auxiliary search sources stay within the existing Work Management workspace surface',async()=>{
 const {auth,api,calls}=fixture();
 const adapters=createAuxiliaryNativeSearchAdapters({auth,api});
 const results=await Promise.all(adapters.map(adapter=>adapter.read('pump',{
  userId:user,workspaceId:'60000000-0000-4000-8000-000000000099',limit:20
 })));
 assert.deepEqual(results,[[],[],[],[],[],[]]);
 assert.deepEqual(calls,[]);
});

test('the main CRM routes each auxiliary result to its exact read-only detail drawer',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const nativeApps=readFileSync(new URL('../global-search-native-apps.js',import.meta.url),'utf8');
 for(const module of ['createAuxiliaryNativeSearchAdapters','AUXILIARY_NATIVE_SEARCH_APPLICATIONS'])
  assert.ok(app.includes(module),module+' is not wired into the CRM shell');
 assert.match(app,/\.\.\.remainingNativeSearchAdapters,\.\.\.auxiliaryNativeSearchAdapters/);
 assert.match(app,/state\.view===auxiliary\.view&&state\.boardId===null/);
 for(const applicationId of [
  'daily-department-activity','project-leads','inventory','paseo','chatroom','intracom'
 ])assert.ok(app.includes("'"+applicationId+"'"),applicationId+' route is missing');
 const detailRoutes=app.match(/await openPendingNativeSearchRecord\(null\);return;/g)||[];
 assert.equal(detailRoutes.length,6,'every auxiliary route must open the selected record detail');
 for(const helper of [
  'readWorkProjectSearchRecordDetail','readOperationalSearchRecordDetail','readChatroomSearchRecordDetail',
  'readIntracomSearchRecordDetail'
 ])assert.ok(nativeApps.includes(helper),helper+' is not connected to native detail dispatch');
 assert.ok(nativeApps.includes('context.workspaceId===WORK_MANAGEMENT_WORKSPACE_ID'));
});

test('IntraCom is registered as the 21st adapter without changing the global result cap',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const nativeApps=readFileSync(new URL('../global-search-native-apps.js',import.meta.url),'utf8');
 assert.equal(NATIVE_SEARCH_ADAPTER_LIMIT,21);
 assert.ok(app.includes("'intracom':Object.freeze({name:'IntraCom Portal',view:INTRACOM_SECTION,route:INTRACOM_ROUTE})"));
 assert.ok(nativeApps.includes("id:'intracom-discussions',applicationId:'intracom'"));
});
