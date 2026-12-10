import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNativeSearchAdapter,createNativeSearchRegistry,NATIVE_SEARCH_ADAPTER_LIMIT} from '../global-search-adapters.js';
import {createRemainingNativeSearchAdapters} from '../global-search-native-apps.js';
import {createWorkAndProjectSearchAdapters} from '../global-search-auxiliary-work.js';
import {createOperationalSearchAdapters} from '../global-search-auxiliary-operations.js';
import {createChatroomSearchAdapters} from '../global-search-auxiliary-chatroom.js';

const user='60000000-0000-4000-8000-000000000001';
const workspace='60000000-0000-4000-8000-000000000002';
function fixture(){
 const auth={isSignedIn:true,userId:user,async getVerifiedUser(){return {id:user};},
  async token(){return 'signed-token';}};
 const api={async context(){return {user_id:user,workspace_id:workspace};},
  async rpc(){return {}}};
 return {auth,api};
}

test('the three independent batches fill the existing 20-adapter registry without truncation',()=>{
 const {auth,api}=fixture();
 const fixed=Array.from({length:6},(_,index)=>createNativeSearchAdapter({
  id:'fixed-'+String(index+1).padStart(2,'0'),applicationId:'fixed-'+String(index+1).padStart(2,'0'),
  name:'Existing CRM adapter',recordType:'Existing record',read:async()=>[],
  getId:row=>row.id,getTitle:row=>row.title,getHref:()=> '#/boards'
 }));
 const remaining=createRemainingNativeSearchAdapters({auth,api,getBoards:()=>[]});
 const auxiliary=[
  ...createWorkAndProjectSearchAdapters({auth,api}),
  ...createOperationalSearchAdapters({auth,api}),
  ...createChatroomSearchAdapters({auth,api})
 ];
 assert.equal(remaining.length,9);
 assert.deepEqual(auxiliary.map(adapter=>adapter.id),[
  'worktracer-activities','project-leads-registry','inventory-items',
  'paseo-reservations','chatroom-conversations'
 ]);
 const all=[...fixed,...remaining,...auxiliary];
 assert.equal(all.length,20);
 assert.equal(new Set(all.map(adapter=>adapter.id)).size,20);
 const registry=createNativeSearchRegistry(all);
 assert.equal(NATIVE_SEARCH_ADAPTER_LIMIT,20);
 assert.equal(registry.adapters.length,20);
});

test('the main CRM wires each auxiliary adapter and exact detail reader',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const nativeApps=readFileSync(new URL('../global-search-native-apps.js',import.meta.url),'utf8');
 for(const module of [
  'createWorkAndProjectSearchAdapters','createOperationalSearchAdapters','createChatroomSearchAdapters'
 ])assert.ok(app.includes(module),module+' is not imported into the CRM shell');
 assert.match(app,/\.\.\.remainingNativeSearchAdapters,\.\.\.auxiliaryNativeSearchAdapters/);
 assert.match(app,/AUXILIARY_NATIVE_SEARCH_APPLICATIONS/);
 assert.match(app,/state\.view===auxiliary\.view/);
 for(const applicationId of [
  'daily-department-activity','project-leads','inventory','paseo','chatroom'
 ])assert.ok(app.includes("'"+applicationId+"'"),applicationId+' route is missing');
 assert.ok(nativeApps.includes('readWorkProjectSearchRecordDetail'));
 assert.ok(nativeApps.includes('readOperationalSearchRecordDetail'));
 assert.ok(nativeApps.includes('readChatroomSearchRecordDetail'));
 assert.equal(app.includes("intracom:Object.freeze"),false,
  'IntraCom must remain deferred until its native activation is confirmed.');
});
