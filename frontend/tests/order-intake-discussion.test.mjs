import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrderIntakeDiscussionState,OrderIntakeDiscussionClient} from '../order-intake-discussion.js';
const row={id:'po1',workspace_id:'ws',record_kind:'native'};
const receipt={id:'id1',workspace_id:'ws',order_id:'po1',record_kind:'native',author_id:'u',author_name:'Member',body:'hello',created_at:'2026-12-30T02:00:00Z'};
test('signed discussion validates scoped receipts and does not use Board mutation paths',async()=>{
 const calls=[];
 const auth={isSignedIn:true,userId:'u',authorized:async(path,options)=>{
  calls.push([path,options]);return path.endsWith('_read')?{rows:[receipt],hasMore:false}:receipt;
 }};
 const client=new OrderIntakeDiscussionClient({auth,api:{},workspaceId:'ws'},row);
 assert.deepEqual(await client.read(),{rows:[receipt],hasMore:false});
 assert.deepEqual(await client.post('id1','hello'),receipt);
 assert.equal(calls.length,2);assert.equal(calls[0][1].requestKind,'read');assert.equal(calls[1][1].retryableRead,false);
 auth.authorized=async()=>({rows:[{...receipt,order_id:'foreign'}],hasMore:false});
 await assert.rejects(client.read(),/Invalid discussion receipt/);
 auth.isSignedIn=false;await assert.rejects(client.read(),/Signed session required/);
});
test('failed receipt preserves draft and idempotent retry; duplicate clicks blocked',async()=>{
 const ids=[];let attempts=0,resolve;
 const client={read:async()=>({rows:[],hasMore:false}),post:async(id,body)=>{
  ids.push(id);attempts++;
  if(attempts===1)throw Error('response lost');
  return new Promise(ok=>{resolve=()=>ok({...receipt,id,body})});
 }};
 const state=createOrderIntakeDiscussionState({client,isCurrent:()=>true,onChange:()=>{},idFactory:()=>String(ids.length+1)});
 await state.read();state.setDraft('hello');await state.post();
 assert.equal(state.snapshot().draft,'hello');assert.equal(state.snapshot().retry,true);
 const sending=state.post();await state.post();resolve();await sending;
 assert.deepEqual(ids,['1','1']);assert.equal(state.snapshot().draft,'');assert.equal(state.snapshot().rows.length,1);
});
test('pagination deduplicates and ignored stale responses do not surface a foreign PO',async()=>{
 let current=true,resolve;
 const client={read:async before=>before?{rows:[receipt,{...receipt,id:'older'}],hasMore:false}:{rows:[receipt],hasMore:true},
 post:()=>new Promise(ok=>{resolve=ok})};
 const state=createOrderIntakeDiscussionState({client,isCurrent:()=>current,onChange:()=>{},idFactory:()=>receipt.id});
 await state.read();await state.read(true);assert.deepEqual(state.snapshot().rows.map(r=>r.id),['id1','older']);
 state.setDraft('hello');const sending=state.post();current=false;resolve(receipt);await sending;
 assert.equal(state.snapshot().draft,'hello');assert.equal(state.snapshot().rows.length,2);state.dispose();
});
