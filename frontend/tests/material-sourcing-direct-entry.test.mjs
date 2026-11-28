import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceApplicationsForNavigation,workspaceApplicationRouteAccess} from '../workspace-application-routing.js';
import {sidebarActiveRoute} from '../sidebar-active-route.js';
import {WORK_MANAGEMENT_BOARD_IDS} from '../workspace-application-ownership.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';
import {renderNativeMaterialSourcing} from '../apps/MaterialSourcing/native-screen.js';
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
