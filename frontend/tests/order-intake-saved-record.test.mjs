import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseOrderIntakeRoute} from '../order-intake-route.js';
import {renderOrderIntakeSavedRecord} from '../order-intake-ui.js';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const readSource=app.slice(app.indexOf('async function loadOrderIntakeRecord('),app.indexOf('// A record action'));
const execute=new Function('ctx','options','with(ctx){'+readSource+'return loadOrderIntakeRecord(orderIntakeRoute,"scope",options);}');
const orderId='00000000-0000-4000-8000-000000000001';
const route=parseOrderIntakeRoute('#/order-intake/all-orders/record/'+orderId+'?year=2026');
const row={id:orderId,workspace_id:'work',po_number:'TEST-001',status:'Processed',currency:'PHP',revision:1};
function fixture({data=row,initialRoute=route}={}){
 const renders=[],calls=[];
 let finish;
 const pending=new Promise(resolve=>{finish=resolve;});
 const ctx={orderIntakeRoute:initialRoute,location:{hash:initialRoute.canonicalHash},
  orderIntakeRecordRun:0,orderIntakeExpenseRefresh:null,orderIntakeRecord:null,
  state:{context:{workspace_id:'work'}},orderIntakeCurrent:()=>true,auth:{},db:{},
  OrderIntakeRegistryClient:class {
   async detail(id,options){calls.push(['detail',id,options.includeArchived]);return data;}
   async operationalActivity(){calls.push(['activity']);await pending;return {rows:[],hasMore:false};}
   async linkedExpenses(){calls.push(['expenses']);throw Object.assign(Error('Fixture optional endpoint unavailable'),{status:404});}
   async documentTrace(){calls.push(['documents']);return {rows:[],hasMore:false};}
  },
  errorMessage:error=>error.message,render:()=>renders.push(ctx.orderIntakeRecord),
  renderBackground:()=>renders.push(ctx.orderIntakeRecord),
 };
 return {ctx,renders,calls,finish};
}
test('saved record paints authorized primary fields before related data, then preserves the final drawer',async()=>{
 const {ctx,renders,calls,finish}=fixture();
 const done=execute(ctx,{prioritizeRecord:true});
 await Promise.resolve();
 assert.deepEqual(calls,[['detail',orderId,false],['activity'],['expenses'],['documents']]);
 assert.equal(renders[1].supplementalPending,true);
 const early=renderOrderIntakeSavedRecord(route,renders[1]);
 assert.match(early,/TEST-001/);
 assert.match(early,/Loading linked expenses, documents, and activity/);
 assert.match(early,/PO confirmation PDF/);
 assert.match(early,/href="#\/order-intake\/all-orders\?year=2026"/);
 assert.doesNotMatch(early,/No file or audit entries/);
 finish();await done;
 assert.equal(renders[2].row,row);
 assert.match(renderOrderIntakeSavedRecord(route,renders[2]),/Document traceability/);
 assert.doesNotMatch(renderOrderIntakeSavedRecord(route,renders[2]),/Loading linked expenses/);
});
test('old-route responses and workspace mismatches never paint or start related reads',async()=>{
 const stale=fixture();
 const done=execute(stale.ctx,{prioritizeRecord:true});
 stale.ctx.location.hash='#/boards';
 await done;
 assert.equal(stale.renders.length,1);
 assert.equal(stale.calls.length,1);
 const foreign=fixture({data:{...row,workspace_id:'other'}});
 await execute(foreign.ctx,{prioritizeRecord:true});
 assert.match(foreign.renders.at(-1).error,/unavailable/);
 assert.equal(foreign.calls.length,1);
});
test('active record cannot render in an archived bookmark',async()=>{
 const archived=fixture({initialRoute:parseOrderIntakeRoute('#/order-intake/archived/record/'+orderId)});
 await execute(archived.ctx,{prioritizeRecord:true});
 assert.deepEqual(archived.calls,[['detail',orderId,true]]);
 assert.match(archived.renders.at(-1).error,/no longer archived/);
});
test('warm drawer does not adopt the progressive saved-link path',async()=>{
 const {ctx,renders,finish}=fixture();
 const done=execute(ctx,{});
 await Promise.resolve();
 assert.equal(renders.length,1);
 finish();await done;
 assert.equal(renders[1].row,row);
 assert.equal(renders[1].prioritized,false);
});
