import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {showEngineeringDiagnostics} from '../engineering-diagnostics-visibility.js';
import {signedCrmRoleLabel,signedCrmIdentityLabel} from '../crm-role-context.js';
import {workspaceRelationLabel} from '../workspace-relation-context.js';
import {workspaceApplicationsForNavigation} from '../workspace-application-routing.js';
import {WORK_MANAGEMENT_BOARD_APPLICATIONS} from '../workspace-application-ownership.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';
import {boardIcon} from '../board-icons.js';
import {sidebarPilotGroups,renderSidebarPilotGroup,sidebarGroupForApplication} from '../app-sidebar-pilot.js';
import {buildContentView} from '../sidebar-content-tree.js';
import {renderContentSection,foldersForCurrent} from '../sidebar-content-ui.js';
import {orderApplications} from '../shell-navigation.js';

const app=readFileSync('frontend/app.js','utf8');
// CP-SHELL-06: apps and boards render under Content; engineering links live in
// the Manage workspace menu. Run the real sidebar source with its pure helpers.
const sidebarSource=app.slice(app.indexOf('function sidebarApplicationEntry('),app.indexOf('function syncCoordinatedSidebar('))+
 app.slice(app.indexOf('function sidebar(){'),app.indexOf('/** Signed session-local basemap opt-in.'));
const renderSidebar=new Function('state','TRADELINK_BOARD_ID','TRADELINK_APPLICATION_ROUTE','FUELTRACK_V3_APPLICATION_ROUTE','location','showEngineeringDiagnostics','sidebarNav','renderWorkspaceSwitcher',
 'renderWorkspaceInviteLaunch','workspaceName','name','initials','e','sidebarIcon',
 'signedCrmRoleLabel','signedCrmIdentityLabel','workspaceRelationLabel','currentSidebarNavigation',
 'BOARD_MODULES','STANDALONE_APPLICATION_MODULE_KEYS','moduleByBoardName','workspaceApplicationsForNavigation','isStandaloneApplicationBoard','boardIcon','appSidebarPilotNavigation','renderSidebarPilotGroup','sidebarGroupForApplication',
 'buildContentView','renderContentSection','foldersForCurrent','readOpenFolders','orderApplications','coordinatedApplication','currentWorkspaceDirectory','favoriteSidebarMarkup','favoriteButton',
 sidebarSource+'\nreturn {html:sidebar(),manage:manageWorkspaceItems()};');
const nav=(href,label)=>`<a class="nav-link" href="${href}" data-global-search-application="true"><span class="nav-label">${label}</span></a>`;
const render=({roleVerified,platform_role='employee',search='',workspaceId='test-workspace',boards=[],workspaceTransitionPending=false,withManage=false})=>{
 const out=renderSidebar(
 {roleVerified,boards,workspaceTransitionPending,view:'overview',boardId:null,
  context:{user_id:'test-user',workspace_id:workspaceId,profile:{platform_role}}},
 '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','#/tradelink','#/fueltrack',{search},showEngineeringDiagnostics,nav,()=>'',()=>'',()=> 'Test workspace',()=> 'Test user',()=> 'TU',String,()=>'',signedCrmRoleLabel,signedCrmIdentityLabel,workspaceRelationLabel,()=> 'overview',
 [],new Set(),()=>null,workspaceApplicationsForNavigation,()=>false,boardIcon,()=>({}),renderSidebarPilotGroup,sidebarGroupForApplication,
 buildContentView,renderContentSection,foldersForCurrent,()=>new Set(),orderApplications,()=>false,()=>null,()=>'',()=>'');
 return withManage?out:out.html;
};
const contentNav=html=>html.split('<nav class="nav-list aps-content-nav" aria-label="Content">')[1].split('</nav>')[0];
// Application entries only (the test stubs out the standalone-board filter, so boards may repeat app names).
const contentApps=html=>contentNav(html).replace(/<li class="aps-content-node aps-content-item" data-content-key="board:[\s\S]*?<\/li>/g,'');
const primaryNav=html=>html.split('<nav class="nav-list" aria-label="Primary">')[1].split('</nav>')[0];
const manageHrefs=out=>out.manage.filter(item=>item.href).map(item=>item.href);

test('Foundation and Pages Acceptance links require server-verified bootstrap status',()=>{
 for(const roleVerified of [false,undefined,null,0]){
  const out=render({roleVerified,platform_role:'admin_general_manager',withManage:true});
  assert.doesNotMatch(out.html,/#\/foundation|#\/acceptance|12-board foundation|Pages acceptance/);
  assert.match(out.html,/href="#\/overview" class="brand"/);
  assert.match(primaryNav(out.html),/data-manage-workspace/);
  assert.deepEqual(manageHrefs(out),['#/overview','#/user-role-management','#/settings']);
 }
 const regularBootstrap=render({roleVerified:true,withManage:true});
 assert.deepEqual(manageHrefs(regularBootstrap),['#/overview','#/user-role-management','#/settings']);
 const bootstrap=render({roleVerified:true,search:'?diagnostics=1',withManage:true});
 for(const href of ['#/foundation','#/acceptance','#/security'])assert.ok(manageHrefs(bootstrap).includes(href),href);
 const forged=render({roleVerified:false,search:'?diagnostics=1',withManage:true});
 assert.ok(!manageHrefs(forged).some(href=>/foundation|acceptance|security/.test(href)));
});

test('direct routes use the authoritative bootstrap verification RPC before rendering',()=>{
 const route=app.slice(app.indexOf('async function onRoute(){'),
  app.indexOf('function validateAndSubmitAccessRequest('));
 assert.match(route,/\['native-application-access','foundation','acceptance'\]\.includes\(state\.view\)/);
 assert.match(route,/await roleConfig\.bootstrapVerified\(\)/);
 assert.match(route,/if\(state\.view==='user-role-management'\)/);
 assert.match(route,/const controller=await ensureTeamsController\(\);[\s\S]*?if\(serial!==routeSerial\|\|state\.view!=='user-role-management'\|\|!auth\.isSignedIn\|\|[\s\S]*?state\.context\?\.workspace_id!==workspace\)return;/);
 assert.match(route,/controller\.bindGlobal\(\);render\(\);await controller\.load\(\)/);
 assert.match(route,/location\.hash=routeHome;return onRoute\(\)/);
 const renderSource=app.slice(app.indexOf('function render(){'),app.indexOf('function findBoardCard('));
 assert.match(renderSource,/state\.view==='foundation'&&state\.roleVerified===true/);
 assert.match(renderSource,/state\.view==='acceptance'&&state\.roleVerified===true/);
});

test('sensitive acceptance actions are not entered by non-bootstrap sessions',()=>{
 for(const action of ['foundation-refresh','foundation-provision','foundation-operational-test',
  'run-pages-acceptance','run-native-acceptance']){
  const pos=app.indexOf(`case '${action}':{`);
  assert.ok(pos>0,action);
  assert.match(app.slice(pos,pos+110),/if\(state\.roleVerified!==true\)return;/);
 }
 assert.match(app,/if\(!verified&&\['foundation','acceptance'\]\.includes\(view\)\)/);
});

test('application navigation is rendered only for the owning Work Management workspace',()=>{
 const boards=WORK_MANAGEMENT_BOARD_APPLICATIONS.map(application=>({id:application.boardId,name:application.name}));
 const workManagement=render({workspaceId:WORK_MANAGEMENT_WORKSPACE_ID,boards});
 const content=contentApps(workManagement);
 const applicationHrefs=workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,boards).map(application=>application.href);
 assert.equal(applicationHrefs.length,16);
 assert.doesNotMatch(content,/Toolbox Issues/);
 assert.equal((content.match(/>TalkBox<\/span>/g)||[]).length,0);
 for(const href of applicationHrefs)assert.ok(content.includes('href="'+href+'"'),href);
 for(const label of ['TimeTracker','Fund Tracker','FuelTrack+','TradeLink',
  'Paseo de Lomboy','Chatroom','FuelTrans Support Portal','Tool Traceability',
  'Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Sourcing','WorkTracer Portal','IntraCom Portal'])
  assert.ok(content.includes(label),label);
 assert.doesNotMatch(primaryNav(workManagement),/TimeTracker|Fund Tracker/);

 const otherWorkspace=render({workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  boards:[{id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',name:'Personal board'}]});
 const otherContent=contentNav(otherWorkspace);
 assert.doesNotMatch(contentApps(otherWorkspace),/WorkTracer Portal|IntraCom Portal|FM1 Ticketing|TimeTracker|Fund Tracker|FuelTrack\+|TradeLink|Paseo de Lomboy|TalkBox|Tool Traceability|Toolbox Issues|Material Sourcing|Task Traceability|Daily Department Activity/);
 assert.match(otherContent,/Personal board/);
 assert.match(otherContent,/href="#\/boards\/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"/);
});

test('the application section disappears immediately while a verified workspace transition is loading',()=>{
 const boards=WORK_MANAGEMENT_BOARD_APPLICATIONS.map(application=>({id:application.boardId,name:application.name}));
 const pending=render({workspaceId:WORK_MANAGEMENT_WORKSPACE_ID,boards,workspaceTransitionPending:true});
 assert.doesNotMatch(contentApps(pending),/WorkTracer Portal|IntraCom Portal|FM1 Ticketing|TimeTracker|Fund Tracker|FuelTrack\+|TradeLink|Paseo de Lomboy|TalkBox|Task Traceability|Daily Department Activity|INTRACOM/);
 assert.doesNotMatch(pending,/data-content-action="add-menu"/,'no new board while the workspace switches');
 assert.match(primaryNav(pending),/data-manage-workspace/);
});
