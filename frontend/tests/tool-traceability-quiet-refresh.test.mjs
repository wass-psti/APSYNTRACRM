import test from 'node:test';
import assert from 'node:assert/strict';
import {createToolTraceabilityRepository} from '../apps/ToolTraceability/repository.js';
import {createToolTraceabilityHostSync} from '../tool-traceability-host.js';
import {completeQuietPage,sameProjection} from '../apps/ToolTraceability/quiet-refresh.js';

const policy={role:'USER',version:0,sections:{catalog:true},actions:{create_request:true},actionLimits:{create_request:true}};
function setup(){
 const calls=[],rows={tools:[{id:'t'}],requests:[{id:'r'}],myRequests:[{id:'r'}],personnel:[{id:'p'}]};
 let effective=policy,override={},pending=null;
 const auth={isSignedIn:true,userId:'u'};
 const api={rpc:async(name,args,options)=>{
  calls.push({name,args,options});
  if(name.endsWith('role_policy_get_v1'))return effective;
  const key=({tool_traceability_list_tools:'tools',tool_traceability_list_requests:'requests',tool_traceability_list_my_requests_v1:'myRequests',tool_traceability_personnel_list_v2:'personnel'})[name];
  assert.ok(key,'Unexpected RPC '+name);
  if(override[key] instanceof Error)throw override[key];
  return override[key]??{items:rows[key],total:rows[key].length,cursor:null};
 }};
 const repo=createToolTraceabilityRepository({auth,api,workspaceId:'w',storage:{getItem:()=>pending,setItem(){throw Error('No storage write allowed')},removeItem(){throw Error('No storage remove allowed')}}});
 return {repo,rows,calls,auth,setPolicy:p=>effective=p,override:o=>override=o,pending:p=>pending=p};
}
test('one policy plus four complete read-only projections, no cursor continuation or bootstrap',async()=>{
 const f=setup();
 assert.deepEqual(await f.repo.readQuiet(f.rows,policy),{snapshot:f.rows,policy});
 assert.deepEqual(f.calls.map(c=>[c.name,c.args.p_limit??null]),[
  ['tool_traceability_role_policy_get_v1',null],['tool_traceability_list_tools',200],['tool_traceability_list_requests',200],
  ['tool_traceability_list_my_requests_v1',50],['tool_traceability_personnel_list_v2',null]]);
 assert.equal(f.calls[0].args.p_role,null);
 assert.ok(f.calls.every(c=>c.args.p_workspace_id==='w'&&c.options.requestKind!=='mutation'&&c.args.p_cursor==null));
});
test('capacity, pending receipt and stale scope stop without fanout',async()=>{
 const f=setup();
 f.pending('uncertain');assert.equal(await f.repo.readQuiet(f.rows,policy),null);assert.equal(f.calls.length,0);f.pending(null);
 assert.equal(await f.repo.readQuiet({...f.rows,tools:Array(201).fill({id:'x'})},policy),null);assert.equal(f.calls.length,0);
 f.override({tools:{items:Array(200).fill({id:'x'}),total:201,cursor:'200'}});
 assert.deepEqual(await f.repo.readQuiet(f.rows,policy),{capacityExceeded:true});assert.equal(f.calls.length,2);
 f.override({});let checks=0;
 assert.equal(await f.repo.readQuiet(f.rows,policy,()=>++checks<3),null);assert.equal(f.calls.length,3);
});
test('exact cap validates complete rows; malformed page is rejected and no partial result commits',()=>{
 const items=Array.from({length:50},(_,i)=>({id:String(i)}));
 assert.deepEqual(completeQuietPage({items,total:50,cursor:null},50),items);
 assert.throws(()=>completeQuietPage({items,total:50,cursor:'50'},50),/Incomplete/);
 assert.throws(()=>completeQuietPage({items:[{id:'1'},{id:'1'}],total:2},50),/Incomplete/);
 assert.equal(sameProjection({x:1,y:[2]},{y:[2],x:1}),true);
});
test('role mismatch halts before data reads; transient errors and explicit denial propagate',async()=>{
 const f=setup();f.setPolicy({...policy,role:'VIEWER'});
 assert.deepEqual(await f.repo.readQuiet(f.rows,policy),{roleChanged:true});assert.equal(f.calls.length,1);
 f.setPolicy(policy);f.override({tools:Object.assign(Error('Busy'),{status:503})});
 await assert.rejects(f.repo.readQuiet(f.rows,policy),/Busy/);assert.equal(f.calls.length,3);
 f.override({tools:Object.assign(Error('denied'),{code:'42501'})});
 await assert.rejects(f.repo.readQuiet(f.rows,policy),/denied/);
 f.override({personnel:Object.assign(Error('capacity'),{code:'54000'})});
 assert.deepEqual(await f.repo.readQuiet(f.rows,policy),{capacityExceeded:true});
});
test('outer host refresh verifies signed mount and canApply',async()=>{
 const auth={isSignedIn:true,userId:'u'},container={isConnected:true,textContent:''};let calls=0;
 const sync=createToolTraceabilityHostSync({load:async()=>({mountToolTraceabilityApplication:()=>({ready:Promise.resolve(),dispose(){},refreshQuiet:async valid=>{calls++;return valid()}})})});
 const target={userId:'u',workspaceId:'w'};
 assert.equal(await sync.refreshQuiet(target),false);
 await sync({...target,container,auth,api:{}});
 assert.equal(await sync.refreshQuiet({...target,workspaceId:'other'}),false);
 assert.equal(await sync.refreshQuiet({...target,canApply:()=>false}),false);
 assert.equal(await sync.refreshQuiet(target),true);assert.equal(calls,1);
 auth.isSignedIn=false;assert.equal(await sync.refreshQuiet(target),false);
});

test('actual DomainApi quiet cycle preserves Board and signed context caches',async()=>{
 const {DomainApi}=await import('../data.js');
 const rows={tools:[{id:'t'}],requests:[{id:'r'}],myRequests:[{id:'r'}],personnel:[{id:'p'}]};
 const calls=[];
 const auth={isSignedIn:true,userId:'u',accessToken:'signed-fixture',authorized:async(path,options)=>{
  const name=path.split('/').at(-1);calls.push({name,options});
  if(name==='tool_traceability_role_policy_get_v1')return policy;
  const key=({tool_traceability_list_tools:'tools',tool_traceability_list_requests:'requests',tool_traceability_list_my_requests_v1:'myRequests',tool_traceability_personnel_list_v2:'personnel'})[name];
  assert.ok(key);return {items:rows[key],total:rows[key].length,cursor:null};
 }};
 const api=new DomainApi(auth),board='11111111-1111-4111-8111-111111111111';
 api.boardReadCache.set(board,{value:{board:{id:board}}});
 const before=[api.boardReadGeneration,api.contextReadGeneration];const events=[];api.onBoardMutation=hint=>events.push(hint);
 const repo=createToolTraceabilityRepository({auth,api,workspaceId:'w',storage:{getItem:()=>null}});
 for(let i=0;i<20;i++)assert.deepEqual(await repo.readQuiet(rows,policy),{snapshot:rows,policy});
 assert.equal(calls.length,100);assert.equal(api.boardReadCache.has(board),true);
 assert.deepEqual([api.boardReadGeneration,api.contextReadGeneration],before);assert.deepEqual(events,[]);
 assert.equal(api.uncategorizedPending.size,0);
 assert.equal(calls[0].options.requestKind,'read');assert.equal(calls[0].options.retryableRead,false);
});
