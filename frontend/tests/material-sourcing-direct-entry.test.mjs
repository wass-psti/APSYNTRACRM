import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceApplicationsForNavigation,workspaceApplicationRouteAccess} from '../workspace-application-routing.js';
import {sidebarActiveRoute} from '../sidebar-active-route.js';
import {WORK_MANAGEMENT_BOARD_IDS} from '../workspace-application-ownership.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';
import {renderNativeMaterialSourcing} from '../apps/MaterialSourcing/native-screen.js';
import {projectMaterialSourcingFeatures} from '../apps/MaterialSourcing/feature-capabilities.js';
import {fixture,workspaceId} from '../../scripts/fixtures/cp-ms-crm-03-fixture.mjs';

const boardId=WORK_MANAGEMENT_BOARD_IDS.materials;
const app=readFileSync('frontend/app.js','utf8');
const route='#/material-sourcing';
const otherWorkspace='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const render=(detail=fixture(),options={})=>renderNativeMaterialSourcing(detail,{},new Date(),{workspaceId,canCreate:true,...options});

test('Material Sourcing is a direct application with the same signed catalog dependency',()=>{
 const nav=workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,[{id:boardId}]).find(row=>row.id==='materials');
 assert.equal(nav.href,route);
 assert.equal(nav.label,'Material Sourcing');
 assert.equal(nav.navigationKey,'material-sourcing');
 assert.equal(workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,[]).some(row=>row.id==='materials'),false);
 for(const hash of [route,'#/boards/'+boardId,'#/boards/'+boardId+'/sourcing','#/boards/'+boardId+'/native/materials/record']){
  assert.equal(workspaceApplicationRouteAccess(hash,WORK_MANAGEMENT_WORKSPACE_ID).allowed,true);
  assert.equal(workspaceApplicationRouteAccess(hash,otherWorkspace).allowed,false);
  assert.equal(sidebarActiveRoute(hash,{materialSourcingBoardId:boardId}),'material-sourcing');
 }
});
test('host renders only the native screen and preserves the realtime boundary and signed loader',()=>{
 const direct=app.slice(app.indexOf('// Direct native presentation;'),app.indexOf(' const b=state.board.board;',app.indexOf('// Direct native presentation;')));
 assert.match(direct,/data-board-live-content/);
 assert.match(direct,/renderMaterialSourcingTracker\(state.board,state.mrhTrackerFilters/);
 assert.doesNotMatch(direct,/board-draggable-tabs|board-actions-menu|mrh-new-part/);
 const entry=app.slice(app.indexOf("if(parts[0]==='material-sourcing')"),app.indexOf("const legacyTalkBox",app.indexOf("if(parts[0]==='material-sourcing')")));
 assert.match(entry,/await loadBoard\(MATERIAL_SOURCING_BOARD_ID,'sourcing'\)/);
 assert.match(entry,/openPendingGlobalSearchItem/);
 assert.match(entry,/openPendingNativeSearchRecord/);
 assert.match(entry,/history.replaceState/);
 assert.match(entry,/return onRoute\(\)/);
 assert.match(app,/isStandaloneApplicationBoard=board=>board\?\.id===MATERIAL_SOURCING_BOARD_ID/);
});
test('production list retains all operational actions without setup or disabled placeholders',()=>{
 const html=render();
 for(const action of ['refresh-board','mrh-add-view','mrh-native-import','mrh-native-batch','mrh-native-procurement-references','mrh-native-procurement','mrh-native-commercial','mrh-native-pricing','mrh-export-csv','board-item-detail','mrh-native-archive'])
  assert.ok(html.includes('data-action="'+action+'"'),action);
 assert.doesNotMatch(html,/CRM · Signed board data|Full reports remain pending|board-draggable-tabs|mrh-activate-public|data-action="mrh-new-part"/);
 assert.doesNotMatch(render(fixture(),{canCreate:false}),/disabled title="Use the active signed material list to import"/);
});
test('native Add Material hides setup activation but keeps form and recovery',()=>{
 const detail=fixture();detail.columns=[];
 const html=render(detail,{view:'add'});
 assert.match(html,/id="mrh-add-material-form"/);
 assert.match(html,/data-mrh-add-submit/);
 assert.match(html,/data-action="mrh-show-items"/);
 assert.doesNotMatch(html,/data-action="mrh-activate-public"|Enable missing fields/);
 assert.match(html,/Some material fields are unavailable/);
});

test('role-aware toolbar exposes discoverable actions without crossing existing operation contracts',()=>{
 const addStart=app.indexOf("case 'mrh-add-view':");
 const addEnd=app.indexOf("case 'mrh-new-part':",addStart+1);
 const addAction=app.slice(addStart,addEnd<0?undefined:addEnd);
 assert.match(addAction,/state\.mrhAddView=name==='mrh-add-view'/);
 assert.doesNotMatch(addAction,/ordinaryMaterialEntry/);
 assert.match(app,/materialSourcingFeatureProjection\(\)\.canBatchOperations===true/);
 assert.match(app,/materialSourcingFeatureProjection\(\)\.canImportMaterials===true/);
 assert.match(app,/materialSourcingFeatureProjection\(\)\.canArchiveRestore===true/);
 assert.match(app,/materialSourcingFeatureProjection\(\)\.canViewProcurement===true/);
 assert.match(app,/materialSourcingFeatureProjection\(\)\.canViewSupplierReferences===true/);
 assert.match(app,/materialSourcingFeatureProjection\(\)\.canViewCommercial===true/);

 const caps={
  ADMIN:['view','create','edit','approve','reject','release','comment','attach','admin'],
  REQUESTOR:['view','create','edit','comment','attach'],
  APPROVER:['view','approve','reject','comment','attach'],
  WAREHOUSE:['view','release','comment','attach'],
  VIEWER:['view']
 };
 const admin=projectMaterialSourcingFeatures({role:'ADMIN',capabilities:caps.ADMIN,boardView:true,boardEdit:true});
 const adminHtml=render(fixture(),{featureCapabilities:admin});
 for(const action of ['mrh-add-view','mrh-native-import','mrh-native-batch','mrh-native-procurement-references','mrh-native-commercial','mrh-native-pricing','mrh-native-archive'])
  assert.ok(adminHtml.includes('data-action="'+action+'"'),action);
 const requestor=projectMaterialSourcingFeatures({role:'REQUESTOR',capabilities:caps.REQUESTOR,boardView:true,boardEdit:true});
 const requestorHtml=render(fixture(),{featureCapabilities:requestor});
 assert.match(requestorHtml,/data-action="mrh-add-view"/);
 assert.match(requestorHtml,/data-action="mrh-native-archive"/);
 assert.doesNotMatch(requestorHtml,/data-action="mrh-native-import"|data-action="mrh-native-batch"/);
 const requestorAdd=render(fixture(),{featureCapabilities:requestor,view:'add'});
 assert.match(requestorAdd,/mrh-add-unavailable/);
 assert.doesNotMatch(requestorAdd,/id="mrh-add-material-form"|data-mrh-add-submit/);
 const ordinary=projectMaterialSourcingFeatures({role:'REQUESTOR',capabilities:caps.REQUESTOR,boardView:false,boardEdit:false});
 const ordinaryHtml=render(fixture(),{ordinaryOnly:true,featureCapabilities:ordinary});
 assert.match(ordinaryHtml,/data-action="mrh-add-view"/);
 assert.doesNotMatch(ordinaryHtml,/data-action="mrh-native-import"|data-action="mrh-native-batch"|data-action="mrh-native-archive"|data-action="mrh-native-procurement-references"/);
});
