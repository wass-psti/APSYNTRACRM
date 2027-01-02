import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createOrderIntakeReadState} from '../order-intake-read-state.js';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const scope='fixture-actor|fixture-workspace';
const row={id:'fixture-order',po_number:'PO-FIXTURE'};
function deferred(){
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}
test('complete Order Intake readers clear stale rows only on explicit access denial',async()=>{
 for(const optimized of [false,true]){
  for(const [detail,expected] of [[{status:401},0],[{status:403},0],[{status:'403'},0],[{code:'42501'},0],[{status:503},1],[{},1]]){
   let error=null;
   const read=async()=>{if(error)throw error;return [row];};
   const reader=createOrderIntakeReadState({
    clientFor:()=>({list:async()=>({items:await read(),hasMore:false})}),
    isCurrent:()=>true,onChange:()=>{},
    ...(optimized?{completeRead:read}:{})
   });
   await reader.open(scope,true);
   assert.deepEqual(reader.read(scope).rows,[row]);
   error=Object.assign(Error('Synthetic read outcome'),detail);
   await reader.refresh(scope,true);
   const snapshot=reader.read(scope);
   assert.equal(snapshot.rows.length,expected,JSON.stringify({optimized,detail}));
   assert.equal(snapshot.busy,false);
   assert.equal(snapshot.refreshing,false);
   assert.equal(snapshot.error,error.message);
   if(expected===1)assert.deepEqual(snapshot.rows,[row]);
   else assert.equal(snapshot.hasMore,false);
   error=null;
   await reader.open(scope,true);
   assert.deepEqual(reader.read(scope).rows,[row]);
   assert.equal(reader.read(scope).error,'');
  }
 }
});
test('a superseded denied refresh cannot clear a newer successful snapshot',async()=>{
 const pending=[];
 const reader=createOrderIntakeReadState({
  clientFor:()=>({list:()=>{const request=deferred();pending.push(request);return request.promise;}}),
  isCurrent:()=>true,onChange:()=>{}
 });
 const first=reader.open(scope,true);
 await Promise.resolve();pending[0].resolve({items:[row],hasMore:false});await first;
 const late=reader.refresh(scope,true);await Promise.resolve();
 const newest=reader.refresh(scope,true);await Promise.resolve();
 const replacement={...row,po_number:'PO-UPDATED'};
 pending[2].resolve({items:[replacement],hasMore:false});await newest;
 pending[1].reject(Object.assign(Error('Synthetic late denial'),{status:403}));await late;
 assert.deepEqual(reader.read(scope).rows,[replacement]);
 assert.equal(reader.read(scope).error,'');
});
function recipientHarness(){
 const start=app.indexOf('async function openOrderIntakeRecipient(');
 const end=app.indexOf('async function openOrderIntakeInbox(',start);
 assert.ok(start>=0&&end>start);
 const source=app.slice(start,end);
 // Evaluate the exact host function with a deferred, synthetic directory and
 // an in-memory UI state. No real users, requests, or modal DOM required.
 return Function(`
 let modal=null,orderIntakeEditorGeneration=0,orderIntakeActionRun=1;
 let orderIntakeRecord={row:{id:'fixture-order'}},orderIntakeRoute={recordId:'fixture-order'};
 const location={hash:'#/order-intake/all-orders/record/fixture-order'};
 const auth={},db={};let resolve,reject,requests=0;
 const pending=new Promise((yes,no)=>{resolve=yes;reject=no;});
 const orderIntakeScope=()=> 'fixture-actor|fixture-workspace';
 const orderIntakeCurrent=()=>true;
 class OrderIntakeRegistryClient{recipientOptions(){requests++;return pending;}}
 const recipientFields=()=>'';
 const openModal=title=>{modal={title,dataset:{}};};
 const notices=[];const notice=error=>notices.push(error.message);const toast=()=>{};
 ${source}
 return {open:()=>openOrderIntakeRecipient('fixture-order'),resolve:()=>resolve({}),reject:()=>reject(Error('Synthetic directory failure')),
  openEdit(){orderIntakeActionRun++;openModal('Edit purchase order');},
  openOther(){openModal('Other modal');},
  navigate(){location.hash+='?year=2027';},
  getModal:()=>modal?.title??null,getRequests:()=>requests,notices};
 `)();
}
test('late recipient directory never replaces a newer Order Intake editor or route',async()=>{
 const normal=recipientHarness();
 const normalOpen=normal.open();normal.resolve();await normalOpen;
 assert.equal(normal.getModal(),'Notification recipient');
 for(const [change,expected] of [
  [h=>h.openEdit(),'Edit purchase order'],
  [h=>h.openOther(),'Other modal'],
  [h=>h.navigate(),null]
 ]){
  const harness=recipientHarness(),opening=harness.open();
  change(harness);harness.resolve();await opening;
  assert.equal(harness.getModal(),expected);
  assert.deepEqual(harness.notices,[]);
 }
 const existing=recipientHarness();existing.openEdit();await existing.open();
 assert.equal(existing.getRequests(),0);assert.equal(existing.getModal(),'Edit purchase order');
 const rejected=recipientHarness(),opening=rejected.open();
 rejected.openOther();rejected.reject();await opening;
 assert.equal(rejected.getModal(),'Other modal');assert.deepEqual(rejected.notices,[]);
});
