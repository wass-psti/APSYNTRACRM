import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createOrderIntakeReadState,shouldRenderOrderIntakeReadChange} from '../order-intake-read-state.js';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');

function deferred(){
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}
const scope='actor|workspace';
const row=(id,po_number)=>({id,po_number});

test('background refresh retains existing rows while loading and reconciles the latest page',async()=>{
 const pending=[];
 const reader=createOrderIntakeReadState({
  clientFor:()=>({list:()=>{const request=deferred();pending.push(request);return request.promise;}}),
  isCurrent:value=>value===scope,onChange:()=>{}
 });
 const initial=reader.open(scope,true);
 await Promise.resolve();
 pending[0].resolve({items:[row('one','PO-1')],hasMore:false});
 await initial;
 assert.deepEqual(reader.read(scope).rows,[row('one','PO-1')]);
 const refresh=reader.refresh(scope,true);
 await Promise.resolve();
 assert.equal(reader.read(scope).busy,true);
 assert.deepEqual(reader.read(scope).rows,[row('one','PO-1')]);
 pending[1].resolve({items:[row('one','PO-1 updated'),row('two','PO-2')],hasMore:false});
 await refresh;
 assert.equal(reader.read(scope).busy,false);
 assert.deepEqual(reader.read(scope).rows,[row('one','PO-1 updated'),row('two','PO-2')]);
});

test('superseded refresh responses cannot replace a newer reconciliation',async()=>{
 const pending=[];
 const reader=createOrderIntakeReadState({
  clientFor:()=>({list:()=>{const request=deferred();pending.push(request);return request.promise;}}),
  isCurrent:value=>value===scope,onChange:()=>{}
 });
 const initial=reader.open(scope,true);
 await Promise.resolve();
 pending[0].resolve({items:[row('one','PO-1')],hasMore:false});
 await initial;
 const stale=reader.refresh(scope,true);
 await Promise.resolve();
 const latest=reader.refresh(scope,true);
 await Promise.resolve();
 pending[2].resolve({items:[row('one','PO-1 latest')],hasMore:false});
 await latest;
 pending[1].resolve({items:[row('one','PO-1 stale')],hasMore:false});
 await stale;
 assert.deepEqual(reader.read(scope).rows,[row('one','PO-1 latest')]);
});

test('failed background refresh retains the last successful rows',async()=>{
 const pending=[];
 const reader=createOrderIntakeReadState({
  clientFor:()=>({list:()=>{const request=deferred();pending.push(request);return request.promise;}}),
  isCurrent:value=>value===scope,onChange:()=>{}
 });
 const initial=reader.open(scope,true);
 await Promise.resolve();
 pending[0].resolve({items:[row('one','PO-1')],hasMore:false});
 await initial;
 const refresh=reader.refresh(scope,true);
 await Promise.resolve();
 pending[1].reject(new Error('synthetic network failure'));
 await refresh;
 assert.equal(reader.read(scope).busy,false);
 assert.match(reader.read(scope).error,/synthetic network failure/);
 assert.deepEqual(reader.read(scope).rows,[row('one','PO-1')]);
});


test('Order Intake refresh keeps selections and refreshes record details without a foreground redraw',()=>{
 const start=app.indexOf("else if(orderAction.dataset.oiAction==='refresh'){");
 const end=app.indexOf("}else if(orderAction.dataset.oiAction==='more')",start);
 const refresh=app.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.doesNotMatch(refresh,/orderIntakeTable\.selected\.clear/);
 assert.match(refresh,/currentOrderIntakeRead\(\)\.refresh\(scope,completeOrderIntakeView\(\)\)/);
 assert.match(refresh,/loadOrderIntakeRecord\(orderIntakeRoute,scope,\{background:true\}\)/);
 const recordStart=app.indexOf('async function loadOrderIntakeRecord(');
 const recordEnd=app.indexOf('// A record action is not a navigation request.',recordStart);
 const loader=app.slice(recordStart,recordEnd);
 assert.match(loader,/if\(background\|\|prioritizeRecord\)renderBackground\(\);else render\(\)/);
});


test('background refresh does not publish an intermediate retained snapshot to the mounted UI',()=>{
  assert.equal(shouldRenderOrderIntakeReadChange({busy:true,refreshing:true,rows:[row('one','PO-1')]}),false);
  assert.equal(shouldRenderOrderIntakeReadChange({busy:true,refreshing:false,rows:[]}),true);
  assert.equal(shouldRenderOrderIntakeReadChange({busy:true,refreshing:false,rows:[row('one','PO-1')]}),true);
  assert.equal(shouldRenderOrderIntakeReadChange({busy:false,refreshing:false,rows:[row('one','PO-1')]}),true);
  assert.equal(shouldRenderOrderIntakeReadChange(null),true);
});
