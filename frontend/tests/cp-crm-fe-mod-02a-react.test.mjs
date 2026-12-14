import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {projectMaterialRegistry} from '../apps/MaterialSourcing/registry-model.js';
import {renderNativeMaterialSourcing} from '../apps/MaterialSourcing/native-screen.js';
import {fixture,workspaceId} from '../../scripts/fixtures/cp-ms-crm-03-fixture.mjs';

const now=new Date('2026-11-27T12:00:00Z');
const options={workspaceId,automatic:true,canCreate:true};
test('React presentation retains delegated actions, table hooks, role column count and escaped content',async t=>{
 const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false},appType:'custom'});
 t.after(()=>vite.close());
 const {MaterialRegistry}=await vite.ssrLoadModule('/frontend/apps/MaterialSourcing/ui/MaterialRegistry.js');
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
  for(const html of [native,react]){
   assert.match(html,/<details class="ms-native-metrics-panel">/);
   assert.match(html,/Sourcing overview/);
   assert.match(html,/Material register/);
  }
  const opened={...input,overviewOpen:true};
  assert.match(renderNativeMaterialSourcing(detail,{},now,opened),/<details class="ms-native-metrics-panel" open>/);
  assert.match(renderToStaticMarkup(h(MaterialRegistry,{model:projectMaterialRegistry(detail,{},now,opened),filters:{},onReady(){}})),/<details class="ms-native-metrics-panel" open="">/);

 }
});
