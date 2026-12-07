import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createMaterialRegistryHost} from '../material-sourcing-react-host.js';
import {MaterialRegistry} from '../apps/MaterialSourcing/ui/MaterialRegistry.js';
import {projectMaterialRegistry} from '../apps/MaterialSourcing/registry-model.js';
import {renderNativeMaterialSourcing} from '../apps/MaterialSourcing/native-screen.js';
import {fixture,workspaceId,userId} from '../../scripts/fixtures/cp-ms-crm-03-fixture.mjs';

const now=new Date('2026-11-27T12:00:00Z');
const options={workspaceId,automatic:true,canCreate:true};
const model=()=>projectMaterialRegistry(fixture(),{},now,options);
const auth={isSignedIn:true,userId};
function fakeContainer(){
 const attributes=new Map();
 return {innerHTML:'<p>native fallback</p>',isConnected:true,querySelector:()=>null,
 setAttribute:(k,v)=>attributes.set(k,v),removeAttribute:k=>attributes.delete(k),attributes};
}
test('host prepares one lazy bundle, reuses active root, disposes once and rejects stale scope',async()=>{
 let loads=0,mounts=0,disposals=0;
 const controller=createMaterialRegistryHost({loadHost:async()=>{loads++;return {mountMaterialRegistryHost:()=>{mounts++;return {dispose:()=>disposals++}}}}});
 assert.deepEqual(await Promise.all([controller.prepare(),controller.prepare()]),[true,true]);
 assert.equal(loads,1);
 const container=fakeContainer();container.querySelector=()=>({});
 const input={container,model:model(),filters:{},auth,api:{},userId,workspaceId};
 assert.equal(controller.mount(input),true);
 assert.equal(controller.mount(input),true);
 assert.equal(mounts,1);
 assert.equal(controller.mount({...input,userId:'stale'}),false);
 controller.dispose();controller.dispose();
 assert.equal(disposals,1);
 assert.equal(container.attributes.has('data-ms-react-root'),false);
});
test('failed bundle preparation leaves the legacy registry usable',async()=>{
 const controller=createMaterialRegistryHost({loadHost:async()=>{throw Error('synthetic bundle unavailable')}});
 const container=fakeContainer();
 assert.equal(await controller.prepare(),false);
 assert.equal(controller.mount({container,model:model(),auth,api:{},userId,workspaceId}),false);
 assert.equal(container.innerHTML,'<p>native fallback</p>');
});
test('React presentation retains delegated actions, table hooks, role column count and escaped content',()=>{
 const detail=fixture();detail.items[0].title='<synthetic material>';
 for(const ordinaryOnly of [false,true]){
  const input={...options,ordinaryOnly};
  const native=renderNativeMaterialSourcing(detail,{},now,input);
  const react=renderToStaticMarkup(h(MaterialRegistry,{model:projectMaterialRegistry(detail,{},now,input),filters:{},onReady(){}}));
  const actions=html=>[...new Set([...html.matchAll(/data-action="([^"]+)"/g)].map(m=>m[1]))].sort();
  assert.deepEqual(actions(react),actions(native));
  assert.equal((react.match(/scope="col"/g)||[]).length,ordinaryOnly?9:25);
  assert.match(react,/&lt;synthetic material&gt;/);
  assert.doesNotMatch(react,/<synthetic material>/);
  assert.equal(react.includes('data-ms-auto-commercial'),!ordinaryOnly);
  assert.equal(react.includes('data-ms-derived'),!ordinaryOnly);
  assert.match(react,/data-ms-request-lifecycle/);
  assert.match(react,/id="mrh-tracker-search"/);
 }
});
