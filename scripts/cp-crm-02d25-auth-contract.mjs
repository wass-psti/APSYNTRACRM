import assert from 'node:assert/strict';
import {captureCompleteAuthEvidence as capture} from './cp-crm-02d25-auth-capture.mjs';
const origin=id=>({id,source:'context'}),call=qaRpcId=>({rpc:'wm_auth_access_context',qaRpcId}),response=id=>({id,completed:true,status:200});
function harness(frames,timeoutMs=40){
 let step=0,clock=0;
 const current=()=>frames[Math.min(step,frames.length-1)];
 return {args:{readOrigins:async()=>({origins:current().o,at:clock,mono:clock,route:'#/boards'}),readCalls:()=>current().c,readResponses:()=>current().r,now:()=>clock,wait:async ms=>{clock+=ms;step++;},timeoutMs},frames};
}
const one={o:[origin('ctx-1')],c:[call('ctx-1')],r:[response('ctx-1')]};
const both={o:[...one.o,origin('ctx-2')],c:[...one.c,call('ctx-2')],r:[...one.r,response('ctx-2')]};
for(const frames of [
 [one,one],
 [{...both,r:one.r},both,both], // observed request with late response
 [{...both,c:one.c,r:one.r},{...both,r:one.r},both,both], // observed origin then request/response
 [one,both,both] // new lifecycle begins after the first complete snapshot
]){
 const h=harness(frames),x=await capture(h.args);
 assert.equal(x.calls.length,x.origins.length);assert.equal(x.calls.length,x.responses.length);
 assert.ok(x.boundary.attempts>=2);
 const old=x.calls.length;h.frames.at(-1).c.push({rpc:'later'});assert.equal(x.calls.length,old);h.frames.at(-1).c.pop();
}
for(const frames of [
 [{...both,r:one.r}], // response absent throughout
 [{...both,c:one.c,r:one.r}], // request absent throughout
 [{...one,c:[call(null)]}], // missing exact request identity
 [{...one,o:[...one.o,...one.o]}], // duplicate origin
 [{...one,r:[...one.r,...one.r]}], // duplicate response
 [{...one,c:[...one.c,...one.c]}], // duplicate request
 [{...one,r:[response('ctx-9')]}] // unrelated response
])await assert.rejects(capture(harness(frames).args),/invalid\/duplicate|timed out/);
await assert.rejects(capture({readOrigins:()=>new Promise(()=>{}),readCalls:()=>[],readResponses:()=>[],timeoutMs:5}),/timed out/);
console.log('AUTH_CAPTURE_BOUNDARY_CONTRACTS_PASS 4 positive,8 negative');
