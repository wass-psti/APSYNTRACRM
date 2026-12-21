import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isCurrentApplicationRouteRead} from '../application-loading.js';
import {parseOrderIntakeRoute} from '../order-intake-route.js';
import {canPageOrderIntake} from '../order-intake-list-page.js';
import {canReadOrderIntakeOverview} from '../order-intake-overview-read.js';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=source.indexOf(" if(parts[0]==='order-intake'){");
const end=source.indexOf(" if(parts[0]==='fueltrans'){",start);
assert.ok(start>=0&&end>start);
const branch=source.slice(start,end);
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const run=new AsyncFunction('ctx','with(ctx){'+branch+'}');

function fixture({result=true,error=null,hash='#/order-intake',stale=false}={}){
 const events=[];
 const state={view:'overview',context:{user_id:'employee',workspace_id:'work'},boardId:'old',board:{},boardUi:{},edit:true};
 const ctx={parts:['order-intake'],hash,state,orderIntakeRoute:null,modal:null,
  orderIntakeActionRun:0,
  canReadOrderIntakeOverview,orderIntakeOverviewRead:{clear(){}},
  canPageOrderIntake,orderIntakeListRead:{resetPage(){}},clearOrderIntakeSelection(){},
  routeSerial:0,orderIntakeTable:{page:0,selected:new Set()},
  location:{hash,pathname:'/',search:''},history:{replaceState(){}},
  parseOrderIntakeRoute,
  beginApplicationRouteRead:label=>{events.push('check');return {label,hash,userId:'employee',workspaceId:'work'};},
  finishApplicationRouteRead:token=>isCurrentApplicationRouteRead(token,stale?{}:token,{currentHash:hash,isSignedIn:true,userId:'employee',workspaceId:'work'}),
  db:{rpc:async(name,args)=>{assert.equal(name,'has_module_access');assert.deepEqual(args,{p_module_id:'order-intake'});events.push('rpc');if(error)throw error;return result;}},
  errorMessage:e=>e.message,clearOrderIntake(){events.push('clear');ctx.orderIntakeRoute=null;},stopTimeTrackerClock(){},
  readOrderIntakePreference:()=>null,hideModal(){},orderIntakeScope:()=> 'employee|work',
  resetOrderIntakeDrag(){},orderIntakeCurrent:()=>true,saveOrderIntakePreference(){},
  currentOrderIntakeRead:()=>({open:()=>{events.push('registry');}}),completeOrderIntakeView:()=>true,
  loadOrderIntakeRecord:(_route,_scope,options)=>{events.push(options?.prioritizeRecord?'saved-record':'record');},render:()=>events.push('render')};
 return {ctx,events,state};
}
test('signed allowed root and deep routes check access before any registry or record read',async()=>{
 for(const hash of ['#/order-intake','#/order-intake/all-orders','#/order-intake/archived','#/order-intake/all-orders/record/00000000-0000-4000-8000-000000000002']){
  const {ctx,events,state}=fixture({hash});await run(ctx);
  assert.equal(state.view,'order-intake');
  assert.deepEqual(events.slice(0,2),['check','rpc']);
  assert.ok(events.indexOf('registry')>events.indexOf('rpc'));
  if(parseOrderIntakeRoute(hash).recordId)assert.ok(events.indexOf('saved-record')>events.indexOf('rpc')&&events.indexOf('registry')>events.indexOf('saved-record'));
  else assert.ok(events.indexOf('record')>events.indexOf('registry'));
  assert.equal(ctx.orderIntakeActionRun,1,'navigation invalidates any outstanding row action');
 }
});
test('false and malformed authority responses clear the old view without data reads',async()=>{
 for(const result of [false,null,undefined,{},'true']){
  const {ctx,events,state}=fixture({result});if(result===undefined)ctx.db.rpc=async()=>undefined;
  await run(ctx);assert.equal(state.view,'order-intake-unavailable');
  assert.match(state.error,/Access denied/);assert.equal(state.board,null);
  assert.ok(events.includes('clear'));assert.ok(!events.includes('registry'));assert.ok(!events.includes('record'));assert.ok(!events.includes('saved-record'));assert.equal(ctx.orderIntakeActionRun,0);
 }
});
test('transport error does not masquerade as an empty authorized registry',async()=>{
 const {ctx,events,state}=fixture({error:new Error('network unavailable')});await run(ctx);
 assert.equal(state.view,'order-intake-unavailable');assert.match(state.error,/could not be verified/);
 assert.ok(!events.includes('registry'));assert.ok(!events.includes('record'));assert.ok(!events.includes('saved-record'));
});
test('stale response cannot render or read for a changed route or signed scope',async()=>{
 for(const result of [true,false]){
  const {ctx,events,state}=fixture({result,stale:true});await run(ctx);
  assert.equal(state.view,'overview');assert.deepEqual(events,['check','rpc']);
 }
});
test('a revoked session can re-enter through a new affirmative signed check',async()=>{
 const {ctx,state,events}=fixture({result:false});await run(ctx);
 assert.equal(state.view,'order-intake-unavailable');
 ctx.db.rpc=async()=>true;await run(ctx);
 assert.equal(state.view,'order-intake');assert.ok(events.includes('registry'));
});
test('unavailable route renders explicit alert instead of the order dashboard',()=>{
 assert.match(source,/state\.view==='order-intake-unavailable'\)shell\('[^']*role="alert"[^']*Order Intake unavailable/);
});


test('cold saved record defers the registry while a warm record keeps the existing path',async()=>{
 const hash='#/order-intake/all-orders/record/00000000-0000-4000-8000-000000000002';
 const cold=fixture({hash});
 let finish;
 const deferred=new Promise(resolve=>{finish=resolve;});
 cold.ctx.loadOrderIntakeRecord=()=>deferred;
 const loading=run(cold.ctx);
 await Promise.resolve();
 assert.ok(!cold.events.includes('registry'));
 finish();
 await loading;
 assert.ok(cold.events.includes('registry'));

 const warm=fixture({hash});
 warm.state.view='order-intake';
 await run(warm.ctx);
 assert.ok(warm.events.indexOf('registry')<warm.events.indexOf('record'));
 assert.ok(!warm.events.includes('saved-record'));
});

test('leaving a cold saved record does not start its old registry after late completion',async()=>{
 const hash='#/order-intake/all-orders/record/00000000-0000-4000-8000-000000000002';
 const {ctx,events}=fixture({hash});
 ctx.loadOrderIntakeRecord=async()=>{ctx.location.hash='#/boards';};
 await run(ctx);
 assert.ok(!events.includes('registry'));
});
