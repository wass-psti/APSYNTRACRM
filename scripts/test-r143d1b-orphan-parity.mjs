import test from 'node:test';
import assert from 'node:assert/strict';
import {compareNativeOrphanCleanup} from './r143d1b-signed-browser.mjs';
const setup=(baseline,guarded,{throws=false}={})=>{
 const calls=[];let removed=false;
 const args={withoutGuard:async()=>{calls.push('drop');removed=true;},restoreGuard:async()=>{calls.push('restore');removed=false;},verifyPolicies:async()=>{calls.push('verify');assert.equal(removed,false);},ensureObject:async()=>{calls.push('ensure');assert.equal(removed,false);},attempt:async phase=>{calls.push(phase);assert.equal(removed,phase==='baseline');if(throws&&phase==='baseline')throw Error('baseline error');return phase==='baseline'?baseline:guarded;}};
 return {calls,args,isRemoved:()=>removed};
};
for(const remaining of [0,1])test('matching outcome '+remaining,async()=>{const s=setup({status:200,remaining},{status:200,remaining});const result=await compareNativeOrphanCleanup(s.args);assert.equal(result.parity_verified,true);assert.equal(result.policies_restored,true);assert.deepEqual(s.calls,['drop','baseline','restore','verify','ensure','guarded','ensure']);});
test('regression rejected',async()=>{const s=setup({status:200,remaining:0},{status:200,remaining:1});await assert.rejects(compareNativeOrphanCleanup(s.args),/changed native orphan cleanup outcome/);assert.equal(s.isRemoved(),false);});
test('permission broadening rejected',async()=>{const s=setup({status:200,remaining:1},{status:200,remaining:0});await assert.rejects(compareNativeOrphanCleanup(s.args),/changed native orphan cleanup outcome/);assert.equal(s.isRemoved(),false);});
test('status mismatch rejected',async()=>{const s=setup({status:403,remaining:1},{status:200,remaining:1});await assert.rejects(compareNativeOrphanCleanup(s.args),/HTTP status/);});
test('restores guard on baseline error',async()=>{const s=setup(null,null,{throws:true});await assert.rejects(compareNativeOrphanCleanup(s.args),/baseline error/);assert.equal(s.isRemoved(),false);assert.deepEqual(s.calls,['drop','baseline','restore']);});
