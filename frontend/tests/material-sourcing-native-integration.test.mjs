import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderNativeMaterialSourcing,nativeColumns,loadRequestorAccountNames} from '../apps/MaterialSourcing/native-screen.js';
import {fixture,workspaceId,id} from '../../scripts/fixtures/cp-ms-crm-03-fixture.mjs';
const render=(detail=fixture(),filters={},options={})=>renderNativeMaterialSourcing(detail,filters,new Date('2026-11-27T12:00:00Z'),{workspaceId,canCreate:true,...options});
test('native route uses reconciled UUID records and approved wide-table field order',()=>{
 const html=render();
 assert.match(html,/ms-native-sourcing/);assert.equal(nativeColumns.length,24);
 assert.equal((html.match(/scope="col"/g)||[]).length,24);
 assert.match(html,/data-action="board-item-detail" data-id="33333333-3333-4333-8333-000000000200"/);
 assert.match(html,/Main group/);assert.match(html,/data-ms-col="quantity" data-ms-sort="0"/);
 assert.match(html,/Selling price \(VAT-ex, stored\)/);
 assert.match(html,/data-ms-financial-value="buying">—/);
 assert.match(html,/data-ms-financial-value="usd">—/);
 assert.match(html,/data-ms-financial-value="eur">—/);
 assert.match(html,/Financial data not loaded/);
 assert.match(html,/data-action="mrh-native-pricing"/);
 assert.match(html,/data-ms-derived="totalLanded"[^>]*>—/);
 assert.doesNotMatch(html,/64\.45|71\.00|demo-0|Engineering Services/);
});
test('existing filter and public CSV actions remain compatible',()=>{
 const html=render(fixture(),{source:'Import',search:'Synthetic Brand'});
 assert.match(html,/SYNTHETIC-A/);assert.doesNotMatch(html,/SYNTHETIC-B|SYNTHETIC-C/);
 assert.match(html,/1 of 3 loaded/);assert.match(html,/data-action="mrh-export-csv"/);
 assert.match(html,/id="mrh-tracker-search"/);assert.match(html,/id="mrh-tracker-source"/);
 assert.match(html,/id="mrh-tracker-overdue"/);
});
test('partial and wrong-scope projections never imply complete data',()=>{
 const detail=fixture();detail.pagination={has_more:true,total_count:100,next_cursor:'synthetic'};
 assert.match(render(detail),/Partial board page/);assert.match(render(detail),/Loaded items/);
 const html=render(detail,{}, {workspaceId:id(999)});assert.match(html,/data is unavailable/);assert.doesNotMatch(html,/SYNTHETIC/);
});
test('existing Add Material form and viewer behavior are reused',()=>{
 assert.match(render(fixture(),{}, {view:'add'}),/id="mrh-add-material-form"/);
 const viewer=render(fixture(),{}, {view:'add',canCreate:false});
 assert.match(viewer,/material creation is not enabled/);assert.doesNotMatch(viewer,/id="mrh-add-material-form"/);
});
test('ordinary markup never trusts injected protected cells or renders arbitrary HTML',()=>{
 const detail=fixture();detail.items[0].title='<img src=x onerror=alert(1)>';
 detail.values.push({item_id:detail.items[0].id,column_id:id(999),value:'PROTECTED_LEAK_TEST'});
 const html=render(detail);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img|PROTECTED_LEAK_TEST/);
 assert.match(html,/data-ms-commercial="buyingPrice"[^>]*>—/);
});
test('production entry connects native screen and keeps existing route and handlers',()=>{
 const app=readFileSync('frontend/app.js','utf8'),index=readFileSync('index.html','utf8');
 assert.match(app,/function materialSourcingFeatureProjection\(/);
 assert.match(app,/const featureCapabilities=materialSourcingFeatureProjection\(detail,options\.canCreate===true\)/);
 assert.match(app,/renderNativeMaterialSourcing\(detail,filters,now,\{[\s\S]*?featureCapabilities,[\s\S]*?canCreate:featureCapabilities\.canCreateMaterial,[\s\S]*?canArchiveRestore:featureCapabilities\.canArchiveRestore/);
 assert.match(app,/mountSourcingOperationalReads\(/);
 assert.match(app,/loadOperationalBoardPricing\(host,\{\.\.\.scope,isCurrent:/);
 assert.match(app,/loadOperationalCommercial\(host,\{\.\.\.scope,isCurrent:/);
 assert.match(app,/case 'mrh-native-commercial':[\s\S]*?loadNativeCommercialRow\(button,\{api:db,auth,/);
 assert.match(app,/case 'mrh-native-sort'/);
 assert.match(app,/parts\[0\]==='material-sourcing'/);
 assert.match(app,/await loadBoard\(MATERIAL_SOURCING_BOARD_ID,'sourcing'\)/);
 assert.match(app,/createMaterialSourcingAtomic\(/);assert.match(app,/readMaterialBoardItemTasks\(/);
 assert.equal((index.match(/<link rel="stylesheet"/g)||[]).length,1);
 assert.match(app,/ensureNativeMaterialSourcingStyles\(document\)/);
 assert.match(index,/frontend\/app\.js\?v=[^"]*cp-ms-crm-11a1/);
});

test('native module graph stays within the shipped frontend tree; CP02 compatibility export remains identical',async()=>{
 const runtime=await import('../apps/MaterialSourcing/reconcile.js');
 const contract=await import('../../integrations/material-sourcing/crm-contract/reconcile.mjs');
 assert.equal(runtime.reconcileBoard,contract.reconcileBoard);
 for(const path of ['frontend/apps/MaterialSourcing/native-screen.js','frontend/apps/MaterialSourcing/reconcile.js']){
  const source=readFileSync(path,'utf8');
  assert.doesNotMatch(source,/from\s+['"][^'"]*integrations\//);
  assert.doesNotMatch(source,/127\.0\.0\.1|localhost|demoItems|localStorage/);
 }
});

test('reference source cards are actionable, unknown source filter is explicit, and dashboard remains in Add Material',()=>{
 const html=render(fixture(),{source:'Local'});
 assert.match(html,/data-action="mrh-native-source" data-source="Local" aria-pressed="true"/);
 assert.match(html,/Record count, not cost/);
 assert.match(html,/ms-native-ring-local/);
 const unknown=render(fixture(),{source:'Unknown'});
 assert.match(unknown,/SYNTHETIC-C/);assert.doesNotMatch(unknown,/SYNTHETIC-A|SYNTHETIC-B/);
 assert.match(unknown,/1 of 3 loaded/);
 const add=render(fixture(),{}, {view:'add'});
 assert.match(add,/ms-native-metrics/);assert.match(add,/id="mrh-add-material-form"/);
 assert.match(add,/data-action="mrh-show-items"/);
 assert.doesNotMatch(add,/data-action="mrh-native-source"/);
 assert.doesNotMatch(add,/data-action="refresh-board"/);
 assert.doesNotMatch(add,/class="ms-native-table /);
});
test('live Pages hash smoke covers all three native runtime assets',()=>{
 const smoke=readFileSync('scripts/pages-smoke.mjs','utf8');
 for(const name of ['native-screen.js','native-screen.css','reconcile.js'])
  assert.ok(smoke.includes('frontend/apps/MaterialSourcing/'+name));
});

test('commercial and procurement row actions follow their separate feature capabilities',()=>{
 const detail=fixture();
 const commercialOnly=render(detail,{}, {featureCapabilities:{
  canViewMaterials:true,canOpenAddMaterial:true,canCreateMaterial:false,canImportMaterials:false,
  canBatchOperations:false,canArchiveRestore:false,canViewCommercial:true,canViewProcurement:false,
  canViewSupplierReferences:false
 }});
 assert.match(commercialOnly,/data-action="mrh-native-commercial"/);
 assert.doesNotMatch(commercialOnly,/data-action="mrh-native-procurement"/);
 const procurementOnly=render(detail,{}, {featureCapabilities:{
  canViewMaterials:true,canOpenAddMaterial:true,canCreateMaterial:false,canImportMaterials:false,
  canBatchOperations:false,canArchiveRestore:false,canViewCommercial:false,canViewProcurement:true,
  canViewSupplierReferences:true
 }});
 assert.doesNotMatch(procurementOnly,/data-action="mrh-native-commercial"/);
 assert.match(procurementOnly,/data-action="mrh-native-procurement"/);
 assert.match(procurementOnly,/data-action="mrh-native-procurement-references"/);
 const automaticProcurement=render(detail,{}, {automatic:true,featureCapabilities:{
  canViewMaterials:true,canOpenAddMaterial:true,canCreateMaterial:false,canImportMaterials:false,
  canBatchOperations:false,canArchiveRestore:false,canViewCommercial:true,canViewProcurement:true,
  canViewSupplierReferences:true
 }});
 assert.match(automaticProcurement,/data-action="mrh-native-procurement"/);
});
test('operational columns expose saved selling and VAT totals without restoring the summary or legacy price',()=>{
 const html=render(fixture(),{}, {automatic:true});
 assert.match(html,/data-ms-col="selling"[^>]*data-ms-derived="selling"/);
 assert.match(html,/data-ms-col="vatIn"[^>]*data-ms-derived="vatIn"/);
 assert.doesNotMatch(html,/data-ms-col="legacySelling"|Authoritative financial totals/);
 assert.match(html,/Shipping\/unit/);
});

test('operational columns use original creator identity and shared FOREX references',()=>{
 const detail=fixture();const creator=id(901);detail.items[0].created_by=creator;detail.items[0].updated_by=id(902);
 detail.members=[{user_id:creator,display_name:'Original & Creator'},{user_id:id(902),display_name:'Latest Editor'}];
 const html=render(detail,{}, {automatic:true});
 const keys=[...html.matchAll(/<th scope="col" data-ms-col="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(keys.slice(0,4),['name','created','selling','requestor']);
 assert.match(html,/data-ms-col="requestor">Requestor Account Name<\/th>/);
 assert.match(html,/data-ms-col="requestor"[^>]*>Original &amp; Creator<\/td>/);
 assert.doesNotMatch(html,new RegExp(creator));
 assert.doesNotMatch(html,/Latest Editor/);
 assert.match(html,/data-ms-reference-rate="usd"/);assert.match(html,/data-ms-reference-rate="eur"/);
 assert.doesNotMatch(html,/data-ms-commercial="(?:requestor|usd|eur)"/);
 assert.match(html,/actual saved exchange rates remain in pricing history/);
 assert.doesNotMatch(render(detail),new RegExp(creator));
});

test('missing creator labels never show an account UUID or guess another user; existing directory resolves only exact IDs',async()=>{
 const detail=fixture(),creator=id(901),other=id(902);detail.items[0].created_by=creator;detail.members=[{user_id:other,display_name:'Other person'}];
 const html=render(detail,{}, {automatic:true});
 assert.match(html,/data-ms-col="requestor"[^>]*>Account name unavailable<\/td>/);
 assert.doesNotMatch(html,/Other person/);
 const cell={dataset:{msRequestorId:creator},isConnected:true,textContent:'Account name unavailable'};
 const host={isConnected:true,querySelectorAll:()=>[cell]};
 let calls=0,current=true;
 const api={rpc:async(name,args)=>{calls++;assert.equal(name,'material_request_hub_directory');assert.deepEqual(args,{p_workspace_id:workspaceId});return [{id:other,name:'Wrong account'},{id:creator,name:'Original <Creator>'}];}};
 await loadRequestorAccountNames(host,{api,workspaceId,isCurrent:()=>current});
 assert.equal(cell.textContent,'Original <Creator>');assert.equal(calls,1);
 cell.textContent='Account name unavailable';
 await loadRequestorAccountNames(host,{api:{rpc:async()=>{current=false;return [{id:creator,name:'Late account'}];}},workspaceId,isCurrent:()=>current});
 assert.equal(cell.textContent,'Account name unavailable');
 current=true;
 await loadRequestorAccountNames(host,{api:{rpc:async()=>{throw Error('unavailable');}},workspaceId,isCurrent:()=>current});
 assert.equal(cell.textContent,'Account name unavailable');
 await loadRequestorAccountNames(host,{api:{rpc:async()=>[{id:creator,name:'unknown@example.test',email:'unknown@example.test'}]},workspaceId,isCurrent:()=>true});
 assert.equal(cell.textContent,'Account name unavailable');
 await loadRequestorAccountNames({...host,querySelectorAll:()=>[]},{api,workspaceId,isCurrent:()=>true});assert.equal(calls,1);
});


test('CP-MS-CRM-10 All Items redesign preserves production columns, controls and responsive design contracts',()=>{
 const detail=fixture(),creator=id(901),editor=id(902);
 detail.items[0].created_by=creator;detail.items[0].updated_by=editor;
 detail.members=[{user_id:creator,display_name:'Fixture Requestor'},{user_id:editor,display_name:'Latest Editor'}];
 const html=render(detail,{}, {automatic:true});
 assert.match(html,/ms-native-sourcing--redesign/);
 assert.match(html,/ms-native-list-panel/);
 assert.match(html,/ms-native-list-header/);
 assert.match(html,/ms-native-list-toolbar/);
 assert.equal((html.match(/class="ms-native-tabs mrh-tracker-viewtabs"/g)||[]).length,1);
 assert.match(html,/ms-native-table-caption/);
 assert.match(html,/ms-native-archived/);
 const keys=[...html.matchAll(/<th scope="col" data-ms-col="([^"]+)"/g)].map(match=>match[1]);
 assert.equal(keys.length,25);
 assert.deepEqual(keys.slice(0,5),['name','created','selling','requestor','source']);
 for(const action of ['mrh-add-view','mrh-native-import','mrh-native-batch','mrh-native-procurement-references','mrh-export-csv','mrh-native-archive'])
  assert.match(html,new RegExp('data-action="'+action+'"'));
 for(const id of ['mrh-tracker-search','mrh-tracker-source','mrh-tracker-overdue'])
  assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/data-ms-reference-rate="usd"/);
 assert.match(html,/data-ms-reference-rate="eur"/);
 assert.match(html,/data-ms-col="requestor"[^>]*>Fixture Requestor<\/td>/);
 assert.doesNotMatch(html,/Latest Editor|aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99/);
 const css=readFileSync(new URL('../apps/MaterialSourcing/native-screen.css',import.meta.url),'utf8');
 assert.match(css,/ms-native-sourcing--redesign/);
 assert.match(css,/data-ms-col="created"\]\{\s*position:\s*sticky/);
 assert.match(css,/@container \(max-width:760px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/html\[data-aps-monday-theme="dark"\]/);
 assert.match(css,/CP-MS-CRM-10A — Replace boxed grids with a quiet, line-led register/);
 assert.match(css,/\.ms-native-metrics\{\s*display:flex;flex-flow:row nowrap/);
 assert.match(css,/border-bottom:1px solid color-mix\(in srgb,var\(--ms-line\)/);
 assert.match(css,/border-right:0!important;box-shadow:none!important/);
 assert.doesNotMatch(css,/style\s*=/i);
});
