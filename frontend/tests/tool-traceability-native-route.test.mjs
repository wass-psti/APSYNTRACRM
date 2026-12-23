import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceApplicationsForNavigation,workspaceApplicationRouteAccess} from '../workspace-application-routing.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';
import {WORK_MANAGEMENT_BOARD_IDS} from '../workspace-application-ownership.js';
import {sidebarActiveRoute} from '../sidebar-active-route.js';
import {parseToolTraceabilityRecordHash,toolTraceabilityRecordHref} from "../tool-traceability-route.js";
import {createToolTraceabilityRepository} from '../apps/ToolTraceability/repository.js';
import {createToolTraceabilityHostSync} from '../tool-traceability-host.js';

test('one native sidebar entry preserves catalog visibility and workspace ownership',()=>{
 const board={id:WORK_MANAGEMENT_BOARD_IDS.tools};
 const nav=workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,[board]);
 assert.equal(nav.filter(row=>row.id==='tools').length,1);
 assert.equal(nav.find(row=>row.id==='tools').href,'#/tool-traceability');
 assert.equal(workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,[]).some(row=>row.id==='tools'),false);
 assert.equal(sidebarActiveRoute('#/tool-traceability'),'tool-traceability');
 assert.equal(workspaceApplicationRouteAccess('#/tool-traceability',WORK_MANAGEMENT_WORKSPACE_ID).allowed,true);
 assert.equal(workspaceApplicationRouteAccess('#/tool-traceability','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa').allowed,false);
 assert.equal(workspaceApplicationRouteAccess('#/boards/'+board.id+'/items',WORK_MANAGEMENT_WORKSPACE_ID).allowed,true);
});

test('signed My Requests uses server scope and 50-record page limit',async()=>{
 const calls=[];
 const auth={isSignedIn:true,userId:'u1'};
 const api={async rpc(name,args){
  calls.push({name,args});
  if(name.endsWith('list_my_requests_v1'))return args.p_cursor===null?{items:[{id:'mine'}],total:2,cursor:'1'}:{items:[{id:'mine2'}],total:2,cursor:null};
  if(name.endsWith('list_requests'))return {items:[{id:'mine'},{id:'other'}],total:2,cursor:null};
  return {items:[],total:0,cursor:null};
 }};
 const repository=createToolTraceabilityRepository({auth,api,workspaceId:'w'});
 const result=await repository.load();
 assert.deepEqual(result.myRequests.map(row=>row.id),['mine','mine2']);
 assert.ok(calls.filter(call=>call.name.endsWith('list_my_requests_v1')).every(call=>call.args.p_limit===50&&call.args.p_workspace_id==='w'));
 assert.equal(typeof repository.submit,'function');
});

test('host disposes on session change and discards delayed imports',async()=>{
 let resolve;
 const loading=new Promise(done=>{resolve=done;});
 let mounts=0,disposals=0;
 const sync=createToolTraceabilityHostSync({load:()=>loading});
 const auth={isSignedIn:true,userId:'u'};
 const api={};
 const container={isConnected:true,textContent:''};
 const context={container,auth,api,userId:'u',workspaceId:'w'};
 const pending=sync(context);
 await sync();
 resolve({mountToolTraceabilityApplication(){mounts++;return {ready:Promise.resolve(),dispose(){disposals++;}};}});
 assert.equal(await pending,false);
 assert.equal(mounts,0);
 assert.equal(await sync(context),true);
 assert.equal(await sync(context),true);
 assert.equal(mounts,1);
 auth.userId='different';
 assert.equal(await sync(context),false);
 assert.equal(disposals,1);
});

test('Tools and Requests normalize legacy bookmarks to independent native URLs',()=>{
 const board=WORK_MANAGEMENT_BOARD_IDS.tools;
 for(const scope of ['tools','requests']){
  const recordId='abc /def?#';
  const href=toolTraceabilityRecordHref(scope,recordId);
  assert.equal(href,'#/tool-traceability/record/'+scope+'/abc%20%2Fdef%3F%23');
  assert.deepEqual(parseToolTraceabilityRecordHash(href),{scope,recordId,href});
  assert.deepEqual(parseToolTraceabilityRecordHash(
   '#/boards/'+board+'/native/tools/'+encodeURIComponent(recordId)+'/'+scope,board),{scope,recordId,href});
 }
 const noScope='#/boards/'+board+'/native/tools/tool-01';
 assert.equal(parseToolTraceabilityRecordHash(noScope,board).scope,'tools');
 assert.equal(parseToolTraceabilityRecordHash(noScope,'another-board'),null);
 assert.equal(parseToolTraceabilityRecordHash('#/tool-traceability/record/other/tool-01'),null);
 assert.equal(parseToolTraceabilityRecordHash('#/tool-traceability/record/tools/%zz'),null);
 assert.equal(parseToolTraceabilityRecordHash('#/tool-traceability/record/tools/'),null);
 assert.equal(toolTraceabilityRecordHref('tools','x'.repeat(181)),null);
});
