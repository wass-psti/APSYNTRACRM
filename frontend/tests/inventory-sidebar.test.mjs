import assert from 'node:assert/strict';
import test from 'node:test';
import {INVENTORY_VIEWS,inventoryHref,parseInventoryView} from '../inventory-route.js';
import {sidebarPilotGroups} from '../app-sidebar-pilot.js';
import {workspaceApplicationRouteAccess} from '../workspace-application-routing.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';

test('all nine native sections have distinct, workspace-owned bookmark routes',()=>{
 assert.equal(INVENTORY_VIEWS.length,9);
 assert.equal(new Set(INVENTORY_VIEWS.map(({id})=>inventoryHref(id))).size,9);
 assert.equal(inventoryHref('dashboard'),'#/inventory');
 for(const {id} of INVENTORY_VIEWS){
  const href=inventoryHref(id);
  assert.equal(parseInventoryView(href),id);
  assert.equal(workspaceApplicationRouteAccess(href,WORK_MANAGEMENT_WORKSPACE_ID).applicationId,'inventory');
  assert.equal(workspaceApplicationRouteAccess(href,null).allowed,false);
 }
 for(const hash of ['#/inventory/unknown','#/inventory/reports/extra','#/inventory/reports?q=record','#/intracom'])assert.equal(parseInventoryView(hash),null);
});

test('sidebar uses the same labels and order without adding action shortcuts',()=>{
 assert.equal(sidebarPilotGroups().inventory,undefined);
 const group=sidebarPilotGroups({inventory:{selected:'purchasing'}}).inventory;
 assert.equal(group.selected,'purchasing');
 assert.deepEqual(group.items,INVENTORY_VIEWS.map(({id,label})=>({id,label,href:inventoryHref(id)})));
});

test('the CRM hash handler commits accepted views, restores cancelled views, and defers denied scopes',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../app.js',import.meta.url),'utf8');
 const a=source.indexOf('function handleInventoryHash(');
 const b=source.indexOf('function appSidebarPilotNavigation(',a);
 const run=new Function('ready','accepted','nextHash','workspaceApplicationRouteAccess','parseInventoryView','inventoryHref','workspaceId',`
   const INVENTORY_SECTION='inventory';
   let approvedRouteHash='#/inventory/items',sidebarMobileOpen=true,renders=0,requested=[];
   const auth={userId:'fixture'},state={context:{workspace_id:workspaceId}};
   const inventoryNavigationReady=()=>ready;
   const pendingGlobalSearchItem=null,pendingNativeSearchSelection=null;
   const location={hash:nextHash,pathname:'/APSYNTRACRM/',search:''};
   const history={replaceState(_a,_b,href){location.hash=href.slice(href.indexOf('#'));}};
   const syncInventory={select(scope){requested.push(scope.view);return accepted;}};
   const render=()=>{renders++;};
   ${source.slice(a,b)}
   const handled=handleInventoryHash(nextHash);
   return {handled,hash:location.hash,approvedRouteHash,sidebarMobileOpen,renders,requested};
 `);
 const check=(ready,accepted,hash)=>run(ready,accepted,hash,workspaceApplicationRouteAccess,
  parseInventoryView,inventoryHref,WORK_MANAGEMENT_WORKSPACE_ID);
 assert.deepEqual(check(true,true,'#/inventory/reports'),{
  handled:true,hash:'#/inventory/reports',approvedRouteHash:'#/inventory/reports',sidebarMobileOpen:false,renders:1,requested:['reports']
 });
 assert.deepEqual(check(true,false,'#/inventory/reports'),{
  handled:true,hash:'#/inventory/items',approvedRouteHash:'#/inventory/items',sidebarMobileOpen:true,renders:0,requested:['reports']
 });
 assert.equal(check(true,true,'#/inventory/unknown').hash,'#/inventory');
 assert.deepEqual(check(false,true,'#/inventory/reports').requested,[]);
 assert.deepEqual(check(true,true,'#/intracom').requested,[]);
 assert.equal(check(true,null,'#/inventory/reports').handled,false);
});
