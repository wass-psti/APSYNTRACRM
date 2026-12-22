import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readMaterialSourcingEntry,ordinaryMaterialEntry} from '../apps/MaterialSourcing/native-entry.js';
import {renderNativeMaterialSourcing} from '../apps/MaterialSourcing/native-screen.js';
import {projectMaterialSourcingFeatures} from '../apps/MaterialSourcing/feature-capabilities.js';
import {materialTrackerRows,materialTrackerPublicCsv,filterMaterialTrackerRows} from '../material-sourcing-tracker.js';
import {MATERIAL_SOURCING_BOARD_ID as boardId,MATERIAL_SOURCING_GROUP as group} from '../material-sourcing-schema-plan.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';
import {workspaceApplicationsForNavigation} from '../workspace-application-routing.js';
const userId='11111111-1111-4111-8111-111111111111';
const id=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0');
const column={id:'915dea1d-1020-4145-b92b-2d3e6c9e8d9d',name:'Quantity',data_type:'number',column_key:'quantity',position:0,system_key:null,visible:true};
const row=(n,archived=false)=>({id:id(n),board_id:boardId,group_id:group.id,title:'Part '+n,position:1,archived_at:archived?'2026-11-30T01:00:00Z':null,created_at:'2026-11-01T01:00:00Z',updated_at:'2026-11-30T01:00:00Z'});
const page=(n,overrides={})=>({contract:'mrh-native-ordinary-v1',userId,workspaceId,role:'REQUESTOR',boardView:false,board:{id:boardId,workspace_id:workspaceId,name:'Material Request Hub',status:'active'},groups:[{id:group.id,board_id:boardId,title:group.title}],columns:[column],items:[row(n,n===2)],values:[{item_id:id(n),column_id:column.id,value:n}],counts:{total_count:2,active_count:1,archived_count:1},has_more:n===1,next_cursor:n===1?{id:id(n),position:1}:null,...overrides});
function setup(pages){
 const auth={isSignedIn:true,userId,accessToken:'signed-test-token'};
 const calls=[];let fullCalls=0;
 const capabilities={ADMIN:['view','create','edit','approve','reject','release','comment','attach','admin'],
  REQUESTOR:['view','create','edit','comment','attach'],APPROVER:['view','approve','reject','comment','attach'],
  WAREHOUSE:['view','release','comment','attach'],VIEWER:['view']};
 const opts={auth,userId,workspaceId,api:{rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==='material_request_hub_bootstrap'){
   const role=String(pages[0]?.role||'REQUESTOR').toUpperCase();
   return {workspaceId,role,capabilities:capabilities[role]};
  }
  const result=pages.shift();if(result instanceof Error)throw result;return result;
 }},readFullBoard:async()=>{fullCalls++;return {board:page(1).board,items:[row(1)],columns:[],groups:[],values:[]};}};
 return {opts,calls,auth,fullCalls:()=>fullCalls};
}
test('ordinary signed entry uses only dedicated pages and preserves archive, sorting inputs and public export',async()=>{
 const s=setup([page(1),page(2)]);
 const detail=await readMaterialSourcingEntry(s.opts);
 assert.equal(ordinaryMaterialEntry(detail),true);
 assert.equal(s.fullCalls(),0);
 assert.deepEqual(s.calls.map(c=>c.name),['mrh_native_ordinary_page','material_request_hub_bootstrap','mrh_native_ordinary_page']);
 assert.deepEqual(s.calls[2].args,{p_after_position:1,p_after_id:id(1),p_limit:200});
 assert.equal(detail.materialRole,'REQUESTOR');
 assert.deepEqual(detail.materialCapabilities,['view','create','edit','comment','attach']);
 assert.equal(detail.materialBoardView,false);
 assert.deepEqual(detail.items.map(i=>i.id),[id(1),id(2)]);
 const rows=materialTrackerRows(detail);assert.equal(rows.length,1);
 assert.equal(rows[0].quantity,'1');assert.equal(filterMaterialTrackerRows(rows,{search:'Part 1'}).length,1);
 const csv=materialTrackerPublicCsv(rows);assert.match(csv,/Part 1/);assert.doesNotMatch(csv,/Part 2|Buying price/);
 const features=projectMaterialSourcingFeatures({role:detail.materialRole,capabilities:detail.materialCapabilities,boardView:false,boardEdit:false});
 const html=renderNativeMaterialSourcing(detail,{},new Date(),{workspaceId,ordinaryOnly:true,automatic:true,featureCapabilities:features,view:'list'});
 assert.match(html,/Material Sourcing/);assert.match(html,/Part 1/);assert.match(html,/Archived materials \(1\)/);
 assert.match(html,/data-action="mrh-native-sort"/);assert.match(html,/data-action="mrh-export-csv"/);
 assert.match(html,/data-action="mrh-add-view"/);
 assert.doesNotMatch(html,/data-ms-auto-commercial|data-ms-commercial=|data-ms-derived=|data-action="mrh-native-(?:import|batch|restore|archive|procurement-references)"/);
 const add=renderNativeMaterialSourcing(detail,{},new Date(),{workspaceId,ordinaryOnly:true,automatic:true,featureCapabilities:features,view:'add'});
 assert.match(add,/mrh-add-unavailable/);assert.match(add,/Add Material/);
 assert.doesNotMatch(add,/id="mrh-add-material-form"|data-mrh-add-submit/);
});
test('ordinary native entry is not blocked by an absent optional MRH domain role',async()=>{
 const s=setup([page(1),page(2)]);
 const original=s.opts.api.rpc;
 s.opts.api.rpc=async(name,args)=>{
  if(name==='material_request_hub_bootstrap')throw Object.assign(new Error('domain role not assigned'),{status:403});
  return original(name,args);
 };
 const detail=await readMaterialSourcingEntry(s.opts);
 assert.equal(detail.materialEntryMode,'ordinary');
 assert.equal(detail.materialRole,null);
 assert.deepEqual(detail.materialCapabilities,[]);
 assert.equal(detail.materialBoardView,false);
 assert.equal(s.fullCalls(),0);
 const features=projectMaterialSourcingFeatures({role:detail.materialRole,capabilities:detail.materialCapabilities,boardView:false,boardEdit:false});
 assert.equal(features.canViewMaterials,false);
 assert.equal(features.canOpenAddMaterial,false);
 assert.equal(features.canCreateMaterial,false);
 assert.equal(features.canViewCommercial,false);
});
test('board-only viewers retain full-board access when no MRH domain role is assigned',async()=>{
 const s=setup([page(1,{boardView:true}),page(1,{boardView:true})]);
 const original=s.opts.api.rpc;
 s.opts.api.rpc=async(name,args)=>{
  if(name==='material_request_hub_bootstrap')throw Object.assign(new Error('domain role not assigned'),{status:403});
  return original(name,args);
 };
 const detail=await readMaterialSourcingEntry(s.opts);
 assert.equal(detail.materialEntryMode,'board');
 assert.equal(detail.materialRole,null);
 assert.deepEqual(detail.materialCapabilities,[]);
 assert.equal(detail.materialBoardView,true);
 assert.equal(s.fullCalls(),1);
 const features=projectMaterialSourcingFeatures({role:detail.materialRole,capabilities:detail.materialCapabilities,boardView:true,boardEdit:true});
 assert.equal(features.canOpenAddMaterial,true);
 assert.equal(features.canCreateMaterial,false);
 assert.equal(features.canImportMaterials,false);
 assert.equal(features.canBatchOperations,true);
 assert.equal(features.canArchiveRestore,true);
 assert.equal(features.canViewCommercial,true);
 assert.equal(features.canViewProcurement,true);
});
test('all five disposable MRH roles preserve their signed domain role and feature projection',async()=>{
 const expected={
  ADMIN:['view','create','edit','approve','reject','release','comment','attach','admin'],
  REQUESTOR:['view','create','edit','comment','attach'],
  APPROVER:['view','approve','reject','comment','attach'],
  WAREHOUSE:['view','release','comment','attach'],
  VIEWER:['view']
 };
 for(const [role,capabilities] of Object.entries(expected)){
  const s=setup([page(1,{role}),page(2,{role})]);
  const detail=await readMaterialSourcingEntry(s.opts);
  assert.equal(detail.materialRole,role);
  assert.deepEqual(detail.materialCapabilities,capabilities);
  assert.equal(detail.materialEntryMode,'ordinary');
  assert.equal(s.fullCalls(),0);
  const features=projectMaterialSourcingFeatures({role:detail.materialRole,capabilities:detail.materialCapabilities,boardView:false,boardEdit:false});
  assert.equal(features.canOpenAddMaterial,true);
  assert.equal(features.canCreateMaterial,false);
  assert.equal(features.canImportMaterials,false);
  assert.equal(features.canBatchOperations,false);
  assert.equal(features.canArchiveRestore,false);
  assert.equal(features.canViewCommercial,false);
  assert.equal(features.canViewProcurement,false);
 }
});
test('existing board viewers use full path only after native entitlement, with fresh receipt',async()=>{
 const s=setup([page(1,{boardView:true}),page(1,{boardView:true})]);
 const detail=await readMaterialSourcingEntry(s.opts);
 assert.equal(detail.materialEntryMode,'board');assert.equal(detail.materialRole,'REQUESTOR');
 assert.equal(detail.materialBoardView,true);assert.equal(s.fullCalls(),1);assert.equal(s.calls.length,3);
});
test('revocation never falls back to a generic board grant',async()=>{
 const failure=Object.assign(new Error('denied'),{status:403});
 const s=setup([failure]);await assert.rejects(readMaterialSourcingEntry(s.opts),/denied/);assert.equal(s.fullCalls(),0);
 const later=setup([page(1,{boardView:true}),failure]);await assert.rejects(readMaterialSourcingEntry(later.opts),/denied/);
});
test('identity, cursor, foreign cells, unknown columns and count drift fail closed',async()=>{
 for(const pages of [[page(1,{userId:id(3)})],[page(1),page(2,{next_cursor:{id:id(1),position:1}})],
  [page(1,{values:[{item_id:id(2),column_id:column.id,value:7}]})],
  [page(1,{columns:[{...column,id:id(5),name:'Buying Price'}]})],
  [page(1),page(2,{counts:{total_count:3,active_count:2,archived_count:1}})]]){
  const s=setup(pages);await assert.rejects(readMaterialSourcingEntry(s.opts));assert.equal(s.fullCalls(),0);
 }
});
test('navigation discovers entitled ordinary users, does not infer grants from board for explicit denial',()=>{
 const nav=(boards,materialAccess)=>workspaceApplicationsForNavigation(workspaceId,boards,{materialAccess}).some(x=>x.id==='materials');
 assert.equal(nav([],true),true);assert.equal(nav([{id:boardId}],false),false);
 assert.equal(nav([{id:boardId}],null),true);
});
test('application integration uses the independent entry contract for initial, explicit and background refresh',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const route=app.slice(app.indexOf('async function loadMaterialSourcingRoute()'),app.indexOf('async function loadBoard('));
 assert.match(route,/await readMaterialSourcingState\(materialCurrent\)/);
 assert.doesNotMatch(route,/\bloadBoard\(/);
 assert.match(app,/return refreshMaterialSourcingView\(\{background:true\}\)/);
 assert.match(app,/if\(boardId===MATERIAL_SOURCING_BOARD_ID&&tab==='sourcing'\)return refreshMaterialSourcingView\(\)/);
 assert.match(app,/ordinaryMaterialEntry\(state.board\)\|\|\(!force/);
});

test('deferred board refresh preserves an open Material Request lifecycle panel',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const start=app.indexOf('function flushVisibleBoardContent');
 const end=app.indexOf('/** Routine same-board updates',start);
 assert.ok(start>=0&&end>start,'visible board refresh function is present');
 const flush=app.slice(start,end);
 assert.match(flush,/const lifecyclePanel=root\.querySelector\('\.ms-native-sourcing \[data-ms-request-lifecycle\]'\)/);
 assert.match(flush,/if\(lifecyclePanel&&!lifecyclePanel\.hidden\)return false/);
});

test('same-user token rotation restarts the signed entry from page one',async()=>{
 const s=setup([page(1),page(2),page(1),page(2)]);
 const rpc=s.opts.api.rpc;
 s.opts.api.rpc=async (name,args)=>{
  const result=await rpc(name,args);
  if(name==='mrh_native_ordinary_page'&&args.p_after_id&&s.auth.accessToken==='signed-test-token'){
   s.auth.accessToken='renewed-same-user';
  }
  return result;
 };
 const result=await readMaterialSourcingEntry(s.opts);
 assert.deepEqual(result.items.map(item=>item.id),[id(1),id(2)]);
 assert.deepEqual(s.calls.filter(c=>c.name==='mrh_native_ordinary_page').map(c=>c.args.p_after_id),[null,id(1),null,id(1)]);
});

test('a real identity change still rejects signed entry and never retries old scope',async()=>{
 const s=setup([page(1),page(2)]);
 const rpc=s.opts.api.rpc;
 s.opts.api.rpc=async (name,args)=>{
  const result=await rpc(name,args);
  if(name==='mrh_native_ordinary_page')s.auth.userId=id(9);
  return result;
 };
 await assert.rejects(readMaterialSourcingEntry(s.opts),error=>error.status===403);
 assert.equal(s.calls.length,1);
});

test('signed Board entry prepares the fresh full snapshot while the independent role lookup runs',async()=>{
 const s=setup([page(1,{boardView:true}),page(1,{boardView:true})]);
 let finishRole,finishBoard;
 let roleStarted=false,boardStarted=false;
 const invalidations=[];
 const rpc=s.opts.api.rpc;
 s.opts.api.invalidateBoardCache=(id,options)=>invalidations.push([id,options]);
 s.opts.api.rpc=async(name,args)=>{
  if(name==='material_request_hub_bootstrap'){
   roleStarted=true;
   return new Promise(resolve=>{finishRole=()=>resolve({workspaceId,role:'ADMIN',capabilities:['view','admin']});});
  }
  return rpc(name,args);
 };
 s.opts.readFullBoard=()=>{
  boardStarted=true;
  return new Promise(resolve=>{finishBoard=()=>resolve({board:page(1).board,items:[row(1)],columns:[],groups:[],values:[]});});
 };
 const entry=readMaterialSourcingEntry(s.opts);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(roleStarted,true);
 assert.equal(boardStarted,true);
 assert.deepEqual(invalidations,[[boardId,{invalidateContext:false}]]);
 assert.equal(s.calls.length,1,'fresh final receipt must follow both signed reads');
 finishBoard();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.calls.length,1);
 finishRole();
 const detail=await entry;
 assert.equal(detail.materialRole,'ADMIN');
 assert.equal(detail.materialEntryMode,'board');
 assert.equal(s.calls.length,2);
 assert.equal(s.calls[1].args.p_limit,1);
});

test('overlapped full read cannot bypass a failed role receipt or changed session',async()=>{
 const failure=setup([page(1,{boardView:true}),page(1,{boardView:true})]);
 const rpc=failure.opts.api.rpc;
 failure.opts.api.rpc=(name,args)=>name==='material_request_hub_bootstrap'
  ?Promise.reject(Object.assign(Error('Role lookup unavailable'),{status:500})):rpc(name,args);
 await assert.rejects(readMaterialSourcingEntry(failure.opts),/Role lookup unavailable/);
 assert.equal(failure.calls.length,1,'no final receipt after failed bootstrap');
 const changed=setup([page(1,{boardView:true}),page(1,{boardView:true})]);
 const full=changed.opts.readFullBoard;
 changed.opts.readFullBoard=async()=>{const value=await full();changed.auth.userId=id(9);return value;};
 await assert.rejects(readMaterialSourcingEntry(changed.opts),error=>error.status===403);
 assert.equal(changed.calls.filter(call=>call.name==='mrh_native_ordinary_page').length,1);
});
