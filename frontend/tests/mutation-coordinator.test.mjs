import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {createMutationCoordinator} from '../react/mutations/mutation-coordinator.ts';

const intent=(kind='keyed',overrides={})=>({actorId:'actor-1',workspaceId:'workspace-1',application:'fixture',operation:'create',resource:'draft-1',kind,...overrides});
const digest=payload=>createHash('sha256').update(JSON.stringify(payload)).digest('hex');
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
function fixture(){
 let sequence=0,actor='actor-1',workspace='workspace-1',calls=0,writes=0,readCalls=0,mode='ok',readUnavailable=false,gate=null;
 const saved=new Map(),attempts=[];
 const adapter={
  scopeCurrent:i=>i.actorId===actor&&i.workspaceId===workspace,
  authorize:async i=>i.actorId===actor&&i.workspaceId===workspace,
  fingerprint:digest,
  dispatch:async(meta,payload)=>{
   calls++;attempts.push({id:meta.requestId,payload});
   if(mode==='reject') throw Object.assign(Error('invalid'),{definite:true});
   if(!saved.has(meta.requestId)){writes++;saved.set(meta.requestId,{...payload,id:meta.requestId});}
   const response=saved.get(meta.requestId);
   if(gate)await gate.promise;
   if(mode==='lost')throw Error('transport unavailable');
   return response;
  },
  readback:async(meta,payload,receipt)=>{
   readCalls++;
   if(readUnavailable)return {status:'unknown'};
   const row=saved.get(meta.requestId);
   if(!row||Object.keys(payload).some(key=>row[key]!==payload[key])||(receipt&&receipt.id!==row.id))
    return {status:'unknown'};
   return {status:'confirmed',value:row};
  },
  rejected:error=>error?.definite===true?'Invalid payload':null
 };
 return {adapter,attempts,saved,newId:()=>String(++sequence),stats:()=>({calls,writes,readCalls}),
  setMode:value=>mode=value,setUnavailable:value=>readUnavailable=value,
  setActor:value=>actor=value,setWorkspace:value=>workspace=value,setGate:value=>gate=value};
}
function journal(){
 let failSave=false,failLoad=false,failClear=false;
 const rows=new Map(),history=[];
 return {rows,history,setFailSave:v=>failSave=v,setFailLoad:v=>failLoad=v,setFailClear:v=>failClear=v,
  adapter:{
   async load(slot){if(failLoad)throw Error('unavailable');return rows.get(slot)??null;},
   async save(slot,metadata){if(failSave)throw Error('unavailable');history.push(structuredClone(metadata));rows.set(slot,structuredClone(metadata));},
   async clear(slot,id){if(failClear)throw Error('unavailable');assert.equal(rows.get(slot)?.requestId,id);rows.delete(slot);}
  }};
}
test('double click and duplicate begin single-flight, immutable payload, new identical confirmed request gets a new key',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId}),input={name:'one'};
 const [a,b]=await Promise.all([c.begin(intent(),input,f.adapter),c.begin(intent(),input,f.adapter)]);
 assert.equal(a,b);input.name='mutated outside';
 const results=await Promise.all([a.execute(),b.execute()]);
 assert.equal(results[0].status,'confirmed');assert.deepEqual(results[0],results[1]);
 assert.deepEqual(f.stats(),{calls:1,writes:1,readCalls:1});assert.deepEqual(f.attempts[0].payload,{name:'one'});
 const second=await c.begin(intent(),{name:'one'},f.adapter);
 assert.notEqual(second.metadata.requestId,a.metadata.requestId);assert.equal((await second.execute()).status,'confirmed');assert.equal(f.stats().writes,2);
});
test('cancel before dispatch and reopen a changed draft invalidates old handle',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId});
 const a=await c.begin(intent(),{name:'old'},f.adapter);
 assert.equal(a.discard(),true);
 const b=await c.begin(intent(),{name:'new'},f.adapter);
 assert.equal((await a.execute()).status,'blocked');assert.equal((await b.execute()).status,'confirmed');assert.notEqual(a.metadata.requestId,b.metadata.requestId);
 assert.equal(f.stats().writes,1);
});
test('unmount cannot cancel dispatched work; old callback suppressed, new view attaches to same intent',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId}),gate=deferred();f.setGate(gate);
 let oldCurrent=true,old=0,latest=0;
 const a=await c.begin(intent(),{name:'one'},f.adapter);
 const first=a.execute({current:()=>oldCurrent,report:()=>old++});
 assert.equal(a.discard(),false);
 oldCurrent=false;
 const b=await c.begin(intent(),{name:'one'},f.adapter);
 const second=b.execute({current:()=>true,report:()=>latest++});
 gate.resolve();assert.equal((await first).status,'confirmed');assert.equal((await second).status,'confirmed');
 assert.equal(old,0);assert.equal(latest,1);assert.equal(f.stats().writes,1);
});
test('real actor and workspace changes block dispatch or readback, same authorized principal remains independent of view',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId});
 const a=await c.begin(intent(),{name:'one'},f.adapter);f.setActor('other');
 assert.equal((await a.execute()).status,'blocked');assert.equal(f.stats().calls,0);
 await assert.rejects(c.begin(intent(),{name:'one'},f.adapter),/scope changed/);
 f.setActor('actor-1');f.setWorkspace('other');assert.equal((await a.execute()).status,'blocked');
 f.setWorkspace('workspace-1');const gate=deferred();f.setGate(gate);
 const write=a.execute();while(f.stats().calls===0)await Promise.resolve();
 f.setWorkspace('other');gate.resolve();assert.equal((await write).status,'unknown');assert.equal(f.stats().readCalls,0);
 f.setWorkspace('workspace-1');assert.equal((await a.reconcile()).status,'confirmed');assert.equal(f.stats().writes,1);
 f.setActor('other');assert.equal((await a.execute()).status,'blocked');
});
test('ambiguous keyed write blocks changed payload, changed operation class, and ordinary execute; explicit same key retry',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId});f.setMode('lost');
 const a=await c.begin(intent(),{name:'one'},f.adapter);assert.equal((await a.execute()).status,'unknown');
 await assert.rejects(c.begin(intent(),{name:'different'},f.adapter),/unresolved/);
 await assert.rejects(c.begin(intent('hold'),{name:'one'},f.adapter),/unresolved/);
 assert.equal(a.discard(),false);assert.equal((await a.execute()).status,'blocked');assert.equal(f.stats().calls,1);
 f.setMode('ok');assert.equal((await a.retry()).status,'confirmed');
 assert.deepEqual(f.attempts[0],f.attempts[1]);assert.equal(f.stats().writes,1);
});
test('known receipt with missing readback never resends even on explicit keyed retry',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId});f.setUnavailable(true);
 const a=await c.begin(intent(),{name:'one'},f.adapter);assert.equal((await a.execute()).status,'unknown');
 f.setUnavailable(false);assert.equal((await a.retry()).status,'confirmed');assert.deepEqual(f.stats(),{calls:1,writes:1,readCalls:2});
});
test('CAS and non-replayable hold never resend ambiguous writes; exact readback only',async()=>{
 for(const kind of ['cas','hold']){
  const f=fixture(),c=createMutationCoordinator({newId:f.newId});f.setMode('lost');
  const a=await c.begin(intent(kind),{name:'one'},f.adapter);assert.equal((await a.execute()).status,'unknown');
  assert.equal((await a.retry()).status,'blocked');assert.equal((await a.execute()).status,'blocked');
  f.setUnavailable(true);assert.equal((await a.reconcile()).status,'unknown');assert.equal(f.stats().calls,1);
  f.setUnavailable(false);assert.equal((await a.reconcile()).status,'confirmed');assert.equal(f.stats().writes,1);
 }
});
test('definite initial rejection is terminal; ambiguous retry rejection cannot erase prior outcome',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId});f.setMode('reject');
 const a=await c.begin(intent(),{name:'one'},f.adapter);assert.equal((await a.execute()).status,'rejected');
 const b=await c.begin(intent(),{name:'one'},f.adapter);assert.notEqual(a.metadata.requestId,b.metadata.requestId);
 f.setMode('lost');assert.equal((await b.execute()).status,'unknown');
 f.setMode('reject');assert.equal((await b.retry()).status,'unknown');assert.equal((await b.reconcile()).status,'confirmed');
});
test('durable journal is metadata only, required load/save failure blocks dispatch, reload reconciles same intent',async()=>{
 const f=fixture(),j=journal(),options={newId:f.newId,journal:j.adapter,durable:true};
 assert.throws(()=>createMutationCoordinator({newId:f.newId,durable:true}),/journal required/);
 const c=createMutationCoordinator(options);
 j.setFailLoad(true);await assert.rejects(c.begin(intent(),{name:'one'},f.adapter),/journal could not be read/);
 j.setFailLoad(false);const a=await c.begin(intent(),{name:'one'},f.adapter);j.setFailSave(true);
 assert.equal((await a.execute()).status,'blocked');assert.equal(f.stats().calls,0);
 j.setFailSave(false);f.setMode('lost');assert.equal((await a.execute()).status,'unknown');
 const metadata=j.history[0];assert.deepEqual(Object.keys(metadata).sort(),['fingerprint','intent','requestId']);
 assert.equal(metadata.fingerprint,digest({name:'one'}));assert.equal(JSON.stringify(metadata).includes('"name"'),false);
 const restored=createMutationCoordinator(options);
 await assert.rejects(restored.begin(intent(),{name:'different'},f.adapter),/metadata does not match/);
 const b=await restored.begin(intent(),{name:'one'},f.adapter);assert.equal(b.metadata.requestId,a.metadata.requestId);
 assert.equal((await b.execute()).status,'blocked');assert.equal((await b.reconcile()).status,'confirmed');assert.equal(j.rows.size,0);assert.equal(f.stats().calls,1);
});
test('invalid digest, colliding generated identity, and optional stale journal cleanup are safely rejected or flagged',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:()=> 'duplicate'});
 const bad={...f.adapter,fingerprint:()=> 'raw sensitive draft'};
 await assert.rejects(c.begin(intent(),{name:'one'},bad),/Invalid mutation digest/);
 const a=await c.begin(intent(),{name:'one'},f.adapter);assert.equal((await a.execute()).status,'confirmed');
 await assert.rejects(c.begin(intent('keyed',{resource:'draft-2'}),{name:'two'},f.adapter),/collision/);
 const j=journal(),d=createMutationCoordinator({newId:f.newId,journal:j.adapter,durable:true});
 const b=await d.begin(intent(),{name:'one'},f.adapter);j.setFailClear(true);
 const result=await b.execute();assert.equal(result.status,'confirmed');assert.equal(result.journalWarning,true);assert.equal(j.rows.size,1);
 const recovered=createMutationCoordinator({newId:f.newId,journal:j.adapter,durable:true});
 const retry=await recovered.begin(intent(),{name:'one'},f.adapter);assert.equal(retry.status(),'unknown');
 j.setFailClear(false);assert.equal((await retry.reconcile()).status,'confirmed');assert.equal(j.rows.size,0);
});

test('same principal token rotation is valid, authorization occurs only at dispatch/readback, observer failure cannot undo receipt',async()=>{
 const f=fixture();let token='token-1',checks=0,observed=0;
 const adapter={...f.adapter,authorize:async i=>{checks++;assert.ok(token);return f.adapter.authorize(i);}};
 const c=createMutationCoordinator({newId:f.newId});
 const a=await c.begin(intent(),{name:'one'},adapter);
 assert.equal(checks,0);token='token-2';
 const result=await a.execute({current:()=>true,report:()=>{observed++;throw Error('observer disposed');}});
 assert.equal(result.status,'confirmed');assert.equal(observed,1);assert.equal(a.status(),'confirmed');
 assert.equal(checks,2);assert.equal(f.stats().writes,1);
});
test('CAS readback mismatch is unknown, never manufactured confirmation or duplicate write',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId});f.setMode('lost');
 const a=await c.begin(intent('cas'),{name:'one'},f.adapter);
 assert.equal((await a.execute()).status,'unknown');
 f.saved.set(a.metadata.requestId,{name:'concurrent change',id:a.metadata.requestId});
 assert.equal((await a.reconcile()).status,'unknown');assert.equal((await a.retry()).status,'blocked');
 assert.equal(f.stats().calls,1);assert.equal(a.status(),'unknown');
});
test('journal write interrupted by scope change never dispatches; original scope can safely resume',async()=>{
 const f=fixture(),gate=deferred();let saveStarted=false;
 const j=journal(),wrapped={...j.adapter,save:async (...args)=>{saveStarted=true;await gate.promise;await j.adapter.save(...args);}};
 const c=createMutationCoordinator({newId:f.newId,journal:wrapped,durable:true});
 const a=await c.begin(intent(),{name:'one'},f.adapter);
 const pending=a.execute();while(!saveStarted)await Promise.resolve();
 f.setActor('other');gate.resolve();assert.equal((await pending).status,'blocked');
 assert.equal(f.stats().calls,0);f.setActor('actor-1');assert.equal((await a.execute()).status,'confirmed');assert.equal(f.stats().writes,1);
});
