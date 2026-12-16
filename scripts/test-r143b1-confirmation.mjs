import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {test} from 'node:test';
import {acceptR143RestoreConfirmation} from './r143b1-signed-browser.mjs';
const title='R143B empty test';
const msg=`Restore ${title} to its active location?`;
function fake(type='confirm',message=msg){const page=new EventEmitter();let accepted=0,dismissed=0;const click=async()=>{page.emit('dialog',{type:()=>type,message:()=>message,accept:async()=>{accepted++},dismiss:async()=>{dismissed++}})};return {page,click,counts:()=>[accepted,dismissed]};}
test('accepts only intended restore confirmation; cleans up listener',async()=>{const x=fake();assert.equal(await acceptR143RestoreConfirmation(x.page,title,x.click),true);assert.deepEqual(x.counts(),[1,0]);assert.equal(x.page.listenerCount('dialog'),0);});
test('rejects incorrect group confirmation without accepting',async()=>{const x=fake('confirm','Restore another group?');await assert.rejects(()=>acceptR143RestoreConfirmation(x.page,title,x.click),/Unexpected restore confirmation/);assert.deepEqual(x.counts(),[0,1]);assert.equal(x.page.listenerCount('dialog'),0);});
test('rejects unexpected dialog type',async()=>{const x=fake('alert');await assert.rejects(()=>acceptR143RestoreConfirmation(x.page,title,x.click),/Unexpected restore confirmation/);assert.deepEqual(x.counts(),[0,1]);});
test('missing confirmation is failure',async()=>{const page=new EventEmitter();await assert.rejects(()=>acceptR143RestoreConfirmation(page,title,async()=>{}),/did not appear/);assert.equal(page.listenerCount('dialog'),0);});
test('failed click cleans listener',async()=>{const page=new EventEmitter();await assert.rejects(()=>acceptR143RestoreConfirmation(page,title,async()=>{throw Error('click failed')}),/click failed/);assert.equal(page.listenerCount('dialog'),0);});
test('accept failure remains failure',async()=>{const page=new EventEmitter();await assert.rejects(()=>acceptR143RestoreConfirmation(page,title,async()=>{page.emit('dialog',{type:()=> 'confirm',message:()=>msg,accept:async()=>{throw Error('accept failed')}})}),/handling failed/);assert.equal(page.listenerCount('dialog'),0);});
