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
   if(mode==='reject'||mode==='conflict') throw Object.assign(Error('invalid'),{definite:true,conflict:mode==='conflict'});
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
  rejected:error=>error?.definite===true?{status:error.conflict?'conflict':'rejected',reason:error.conflict?'Revision conflict':'Invalid payload'}:null
 };
 return {adapter,attempts,saved,newId:()=>String(++sequence),stats:()=>({calls,writes,readCalls}),
  setMode:value=>mode=value,setUnavailable:value=>readUnavailable=value,
  setActor:value=>actor=value,setWorkspace:value=>workspace=value,setGate:value=>gate=value};
}
function journal(){
 let failSave=false,failAfterReserve=false,failLoad=false,failClear=false;
 let nonce=0;
 const rows=new Map(),owners=new Map(),generations=new Map(),history=[];
 const generation=slot=>String(generations.get(slot)??0);
 const advance=slot=>generations.set(slot,(generations.get(slot)??0)+1);
 const read=slot=>({generation:generation(slot),metadata:structuredClone(rows.get(slot)??null),reservationId:owners.get(slot)??null});
 const same=(left,right)=>left&&JSON.stringify(left)===JSON.stringify(right);
 return {rows,history,newReservationId:()=>String(++nonce),setFailSave:v=>failSave=v,setFailAfterReserve:v=>failAfterReserve=v,setFailLoad:v=>failLoad=v,setFailClear:v=>failClear=v,
  adapter:{
   async load(slot){if(failLoad)throw Error('unavailable');return read(slot);},
   async reserve(slot,expected,metadata,reservationId){
    if(failSave)throw Error('unavailable');
    const existing=rows.get(slot);
    if(same(existing,metadata))return {acquired:false,snapshot:read(slot)};
    if(existing||expected!==generation(slot))return {acquired:false,snapshot:read(slot)};
    history.push(structuredClone(metadata));rows.set(slot,structuredClone(metadata));owners.set(slot,reservationId);advance(slot);
    if(failAfterReserve)throw Error('reservation response lost');
    return {acquired:true,snapshot:read(slot)};
   },
   async clear(slot,metadata,reservationId){
    if(failClear)throw Error('unavailable');
    if(same(rows.get(slot),metadata)&&(reservationId===undefined||owners.get(slot)===reservationId)){rows.delete(slot);owners.delete(slot);advance(slot);}
    return read(slot);
   }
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
 assert.equal(await a.discard(),true);
 const b=await c.begin(intent(),{name:'new'},f.adapter);
 assert.equal((await a.execute()).status,'blocked');assert.equal((await b.execute()).status,'confirmed');assert.notEqual(a.metadata.requestId,b.metadata.requestId);
 assert.equal(f.stats().writes,1);
});
test('unmount cannot cancel dispatched work; old callback suppressed, new view attaches to same intent',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId}),gate=deferred();f.setGate(gate);
 let oldCurrent=true,old=0,latest=0;
 const a=await c.begin(intent(),{name:'one'},f.adapter);
 const first=a.execute({current:()=>oldCurrent,report:()=>old++});
 assert.equal(await a.discard(),false);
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
 assert.equal(await a.discard(),false);assert.equal((await a.execute()).status,'blocked');assert.equal(f.stats().calls,1);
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
 const f=fixture(),j=journal(),options={newId:f.newId,journal:j.adapter,newReservationId:j.newReservationId,durable:true};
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
 const j=journal(),d=createMutationCoordinator({newId:f.newId,journal:j.adapter,newReservationId:j.newReservationId,durable:true});
 const b=await d.begin(intent(),{name:'one'},f.adapter);j.setFailClear(true);
 const result=await b.execute();assert.equal(result.status,'confirmed');assert.equal(result.journalWarning,true);assert.equal(j.rows.size,1);
 const recovered=createMutationCoordinator({newId:f.newId,journal:j.adapter,newReservationId:j.newReservationId,durable:true});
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
 const j=journal(),wrapped={...j.adapter,reserve:async (...args)=>{saveStarted=true;await gate.promise;return j.adapter.reserve(...args);}};
 const c=createMutationCoordinator({newId:f.newId,journal:wrapped,newReservationId:j.newReservationId,durable:true});
 const a=await c.begin(intent(),{name:'one'},f.adapter);
 const pending=a.execute();while(!saveStarted)await Promise.resolve();
 f.setActor('other');gate.resolve();assert.equal((await pending).status,'blocked');
 assert.equal(f.stats().calls,0);f.setActor('actor-1');assert.equal((await a.execute()).status,'confirmed');assert.equal(f.stats().writes,1);
});

test('atomic cross-coordinator reservation prevents different key and stale generation dispatch; existing stable key can reopen',async()=>{
 const f=fixture(),j=journal();
 const c1=createMutationCoordinator({newId:()=> 'first',journal:j.adapter,newReservationId:j.newReservationId,durable:true});
 const c2=createMutationCoordinator({newId:()=> 'second',journal:j.adapter,newReservationId:j.newReservationId,durable:true});
 const a=await c1.begin(intent(),{name:'one'},f.adapter),b=await c2.begin(intent(),{name:'one'},f.adapter);
 const gate=deferred();f.setGate(gate);
 const inFlight=a.execute();while(f.stats().calls===0)await Promise.resolve();
 assert.equal((await b.execute()).status,'blocked');assert.equal(f.stats().calls,1);
 assert.equal(await b.discard(),true);
 const resumed=await c2.begin(intent(),{name:'one'},f.adapter);assert.equal(resumed.metadata.requestId,a.metadata.requestId);
 assert.equal(resumed.status(),'unknown');assert.equal((await resumed.reconcile()).status,'confirmed');assert.equal(f.stats().calls,1);
 gate.resolve();assert.equal((await inFlight).status,'confirmed');assert.equal(f.stats().writes,1);
 const c3=createMutationCoordinator({newId:()=> 'third',journal:j.adapter,newReservationId:j.newReservationId,durable:true});
 const c4=createMutationCoordinator({newId:()=> 'fourth',journal:j.adapter,newReservationId:j.newReservationId,durable:true});
 const third=await c3.begin(intent(),{name:'one'},f.adapter),fourth=await c4.begin(intent(),{name:'one'},f.adapter);
 assert.equal((await third.execute()).status,'confirmed');
 assert.equal((await fourth.execute()).status,'blocked');assert.equal((await fourth.execute()).status,'blocked');
 assert.equal(f.stats().calls,2);assert.equal(await fourth.discard(),true);
});
test('lost reservation response and failed compare-key cleanup retain original undispatched handle; changed draft blocked',async()=>{
 const f=fixture(),j=journal(),c=createMutationCoordinator({newId:f.newId,journal:j.adapter,newReservationId:j.newReservationId,durable:true});
 const a=await c.begin(intent(),{name:'one'},f.adapter);
 j.setFailAfterReserve(true);j.setFailClear(true);
 assert.equal((await a.execute()).status,'blocked');assert.equal(f.stats().calls,0);assert.equal(j.rows.size,1);
 assert.equal(await a.discard(),false);
 await assert.rejects(c.begin(intent(),{name:'different'},f.adapter),/unresolved/);
 const existing=await c.begin(intent(),{name:'one'},f.adapter);assert.equal(existing.metadata.requestId,a.metadata.requestId);
 j.setFailClear(false);j.setFailAfterReserve(false);
 assert.equal(await existing.discard(),true);assert.equal(j.rows.size,0);
 const fresh=await c.begin(intent(),{name:'different'},f.adapter);assert.notEqual(fresh.metadata.requestId,a.metadata.requestId);
 assert.equal((await fresh.execute()).status,'confirmed');assert.equal(f.stats().writes,1);
});
test('scope switch after reservation disallows discard until original scope returns; exact cleanup never dispatches',async()=>{
 const f=fixture(),j=journal(),gate=deferred();let reserved=false;
 const adapter={...j.adapter,reserve:async (...args)=>{
  const result=await j.adapter.reserve(...args);reserved=true;await gate.promise;return result;
 }};
 const c=createMutationCoordinator({newId:f.newId,journal:adapter,newReservationId:j.newReservationId,durable:true});
 const a=await c.begin(intent(),{name:'one'},f.adapter),pending=a.execute();
 while(!reserved)await Promise.resolve();f.setActor('other');gate.resolve();
 assert.equal((await pending).status,'blocked');assert.equal(await a.discard(),false);assert.equal(j.rows.size,1);assert.equal(f.stats().calls,0);
 f.setActor('actor-1');j.setFailClear(true);assert.equal(await a.discard(),false);
 await assert.rejects(c.begin(intent(),{name:'different'},f.adapter),/unresolved/);
 j.setFailClear(false);assert.equal(await a.discard(),true);assert.equal(j.rows.size,0);
});
test('initial proven CAS conflict is distinct, but retry conflict does not erase prior ambiguity',async()=>{
 const f=fixture(),c=createMutationCoordinator({newId:f.newId});
 f.setMode('conflict');const a=await c.begin(intent('cas'),{name:'one'},f.adapter);
 assert.deepEqual(await a.execute(),{status:'conflict',reason:'Revision conflict'});
 assert.equal(a.status(),'conflict');assert.equal(f.stats().writes,0);
 const next=await c.begin(intent('keyed'),{name:'one'},f.adapter);assert.notEqual(next.metadata.requestId,a.metadata.requestId);
 f.setMode('lost');assert.equal((await next.execute()).status,'unknown');
 f.setMode('conflict');assert.equal((await next.retry()).status,'unknown');assert.equal((await next.reconcile()).status,'confirmed');
});

test('same generated key collision across coordinators cannot dispatch a second non-replayable operation',async()=>{
 const f=fixture(),j=journal();
 const a=await createMutationCoordinator({newId:()=> 'collision',journal:j.adapter,newReservationId:j.newReservationId,durable:true}).begin(intent('hold'),{name:'one'},f.adapter);
 const b=await createMutationCoordinator({newId:()=> 'collision',journal:j.adapter,newReservationId:j.newReservationId,durable:true}).begin(intent('hold'),{name:'one'},f.adapter);
 const gate=deferred();f.setGate(gate);
 const pending=a.execute();while(f.stats().calls===0)await Promise.resolve();
 assert.equal((await b.execute()).status,'blocked');assert.equal(b.status(),'unknown');assert.equal((await b.retry()).status,'blocked');assert.equal(await b.discard(),false);
 gate.resolve();assert.equal((await pending).status,'confirmed');assert.equal((await b.reconcile()).status,'confirmed');
 assert.equal(f.stats().calls,1);assert.equal(f.stats().writes,1);
});
