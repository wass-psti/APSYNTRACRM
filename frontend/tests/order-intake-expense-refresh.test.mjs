import test from 'node:test';
import assert from 'node:assert/strict';
import {createLinkedExpenseRefresh} from '../order-intake-expense-refresh.js';
import {OrderIntakeOperationalClient} from '../order-intake-operational-client.js';
test('open-order refresh is bounded, foreground only and rejects stale results',async()=>{
 let visible=true,current=true,reads=0,next=null,applied=[],resolve;
 const controller=createLinkedExpenseRefresh({read:()=>{reads++;return new Promise(r=>{resolve=r;});},
  apply:value=>applied.push(value),isCurrent:()=>current,isVisible:()=>visible,
  schedule:fn=>{next=fn;return 1;},cancel:()=>{next=null;}});
 controller.start();assert.equal(reads,0);assert.ok(next);
 next();assert.equal(reads,1);controller.wake();assert.equal(reads,1);
 resolve({total:'2.00'});await Promise.resolve();await Promise.resolve();
 assert.deepEqual(applied,[{summary:{total:'2.00'}}]);
 visible=false;controller.wake();assert.equal(next,null);
 visible=true;controller.wake();assert.equal(reads,2);current=false;controller.stop();
 resolve({total:'999.00'});await Promise.resolve();await Promise.resolve();
 assert.equal(applied.length,1);assert.equal(next,null);
});
test('empty registry supports classified VAT without requiring a sample order',async()=>{
 const auth={isSignedIn:true,userId:'user',authorized:async(path)=>{assert.match(path,/select=vat_classification/);return [];}};
 const client=new OrderIntakeOperationalClient({auth,api:{},workspaceId:'workspace'});
 assert.equal(await client.supportsVatClassification(),true);
 auth.authorized=async()=>{throw Object.assign(Error('column absent'),{code:'42703'});};
 assert.equal(await client.supportsVatClassification(),false);
 auth.authorized=async()=>{throw Error('network unavailable');};
 await assert.rejects(client.supportsVatClassification(),/network unavailable/);
});
