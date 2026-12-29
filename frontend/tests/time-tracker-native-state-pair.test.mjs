import test from 'node:test';
import assert from 'node:assert/strict';
import {readTimeTrackerNativeStatePair} from '../time-tracker-native.js';
const board='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
const name='timetracker_native_state_pair_v1';
const attendance={state_key:'timetracker.attendance.v1',value:'{"version":1,"records":[]}',scope:'shared',revision:9,updated_at:'2026-12-29T00:00:00Z'};
const overtime={state_key:'timetracker.ot.v1',value:'{"requests":[]}',scope:'shared',revision:4,updated_at:'2026-12-28T00:00:00Z'};
const pair=[attendance,overtime];
const missing=Object.assign(new Error('Could not find the function public.timetracker_native_state_pair_v1(p_board_id) in the schema cache'),{status:404,code:'PGRST202'});
function fixture({error,reply=pair}={}){
 const calls=[];
 return {calls,api:{rpc:async(n,args)=>{
  calls.push({n,args});
  if(n===name){if(error)throw error;return reply;}
  if(n==='list_module_state')return [...pair,{state_key:'timetracker.audit.v1',scope:'shared',value:'[]'}];
  throw Error('Unexpected operation '+n);
 }}};
}
test('deployed signed pair preserves exact rows, revisions and strings with one call',async()=>{
 const {api,calls}=fixture();
 assert.deepEqual(await readTimeTrackerNativeStatePair(api,board),pair);
 assert.deepEqual(calls,[{n:name,args:{p_board_id:board}}]);
});
test('empty pair is valid and does not retry or invent records',async()=>{
 const {api,calls}=fixture({reply:[]});
 assert.deepEqual(await readTimeTrackerNativeStatePair(api,board),[]);
 assert.equal(calls.length,1);
});
test('only confirmed missing RPC falls back once to the existing full state contract',async()=>{
 for(const error of [missing,Object.assign(new Error('function public.timetracker_native_state_pair_v1(uuid) does not exist'),{code:'42883'})]){
  const {api,calls}=fixture({error});
  const returned=await readTimeTrackerNativeStatePair(api,board);
  assert.deepEqual(returned.slice(0,2),pair);
  assert.deepEqual(calls,[{n:name,args:{p_board_id:board}},{n:'list_module_state',args:{p_module_id:'time-tracker'}}]);
 }
});
test('denials, unrelated missing functions, timeouts and schema errors never fall back',async()=>{
 for(const error of [
  Object.assign(new Error('Access denied'),{status:403,code:'42501'}),
  Object.assign(new Error('Expired session'),{status:401,code:'PGRST202'}),
  Object.assign(new Error('function private.module_state_visible_value(...) does not exist'),{code:'42883'}),
  Object.assign(new Error('Statement timed out'),{code:'57014'}),
  new Error('Could not find the function'),
  Object.assign(new Error('Access denied'),{status:403,code:'PGRST202'}),
 ]){
  const {api,calls}=fixture({error});
  await assert.rejects(()=>readTimeTrackerNativeStatePair(api,board),candidate=>candidate===error);
  assert.equal(calls.length,1);
 }
});
test('a malformed or unexpected state-pair envelope fails closed with no legacy retry',async()=>{
 for(const reply of [null,{},[null],[{...attendance,scope:'user'}],[{...attendance,state_key:'timetracker.audit.v1'}]]){
  const {api,calls}=fixture({reply});
  await assert.rejects(()=>readTimeTrackerNativeStatePair(api,board),/state pair API contract invalid/);
  assert.equal(calls.length,1);
 }
});

test('new signed pair is classified as the same read-only request kind as legacy state, preserving unrelated Board scope',async()=>{
 const {DomainApi}=await import('../data.js');
 const calls=[];
 const auth={accessToken:'fixture-session',userId:'00000000-0000-4000-8000-000000000001',
  authorized:async(path,options)=>{calls.push({path,options});return pair;}};
 const api=new DomainApi(auth);
 await readTimeTrackerNativeStatePair(api,board);
 assert.equal(api.boardReadGeneration,0);
 assert.equal(api.contextReadGeneration,0);
 assert.equal(calls.length,1);
 assert.equal(calls[0].path,'/rest/v1/rpc/'+name);
 assert.equal(calls[0].options.requestKind,'read');
 assert.equal(calls[0].options.preflightCacheEligible,true);
 assert.equal(calls[0].options.retryableRead,true);
});
