import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BOARD_MODULES} from '../board/services/manifest.js';
import {WORK_MANAGEMENT_BOARD_APPLICATIONS} from '../workspace-application-ownership.js';
import {workspaceApplicationsForNavigation} from '../workspace-application-routing.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';

const app=readFileSync('frontend/app.js','utf8');
const presentation=readFileSync('frontend/monday-inspired-ui.js','utf8');
const sidebar=app.slice(app.indexOf('function sidebar(){'),
 app.indexOf('/** Signed session-local basemap opt-in.'));

test('Monday presentation must preserve host-authorized applications and admin controls',()=>{
 const start=presentation.indexOf('// The signed host owns navigation and capabilities.');
 const end=presentation.indexOf('// Keep existing host navigation and board catalog intact',start);
 assert.ok(start>0&&end>start);
 assert.doesNotMatch(presentation.slice(start,end),/\.remove\(|\.hidden\s*=\s*true/);
 assert.match(presentation.slice(start,end),/a\[href="#\/overview"\]/);
 assert.doesNotMatch(app,/account-access-recovery|href="#\/native-application-access"/);
 assert.doesNotMatch(sidebar,/sidebarNav\('#\/role-configuration'/);
 assert.match(sidebar,/user-role-management/);
});

test('native application section is generated from the canonical manifest for Work Management only',()=>{
 assert.equal(BOARD_MODULES.length,12);
 assert.equal(WORK_MANAGEMENT_BOARD_APPLICATIONS.length,12);
 assert.match(sidebar,/workspaceApplicationsForNavigation\(state\.context\?\.workspace_id,state\.boards,\{/);
 assert.match(sidebar,/materialAccess:state\.crmRoleSnapshot\?\.userId===state\.context\?\.user_id/);
 // CP-SHELL-06: the permitted applications feed the Content tree; each keeps its signed entry markup.
 assert.match(sidebar,/const applications=navigationApplications\(\);/);
 assert.match(sidebar,/renderApp:\(route,item\)=>sidebarApplicationEntry\(item\.app,selectedNav,pilot\)/);
 assert.match(app,/function sidebarApplicationEntry\(application,selectedNav,pilot\)\{\n const key=application\.navigationKey;\n const active=selectedNav===key;/);
 assert.match(sidebar,/!isStandaloneApplicationBoard\(board\)/);
 const boards=WORK_MANAGEMENT_BOARD_APPLICATIONS.map(application=>({id:application.boardId,name:application.name}));
 const navigation=workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,boards);
 assert.equal(navigation.length,16);
 assert.equal(navigation.filter(application=>application.href==='#/intracom').length,1);
 assert.ok(!navigation.some(application=>application.id==='toolbox'));
 for(const route of ['#/time-tracker','#/fund-tracker','#/fueltrack','#/tradelink','#/paseo','#/chatroom','#/daily-department-activity'])
  assert.ok(navigation.some(application=>application.href===route),route);
 assert.deepEqual(workspaceApplicationsForNavigation('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',boards),[]);
});

test('CRM tier change revalidates signed administrator capability without profile mutation',()=>{
 const start=app.indexOf('async function refreshSignedCrmRole(');
 const end=app.indexOf('async function refreshWorkspace()',start);
 const scope=app.slice(start,end);
 assert.ok(start>0&&end>start);
 assert.match(scope,/previousRole=currentSignedCrmRole\(state\.crmRoleSnapshot,ctx\)\?\.effectiveRole/);
 assert.match(scope,/previousRole!==undefined&&previousRole!==role\.effectiveRole/);
 assert.match(scope,/await roleConfig\.adminVerified\(\)/);
 assert.match(scope,/state\.adminVerified=admin/);
 assert.match(scope,/generation!==crmRoleReadGeneration/);
 assert.match(scope,/auth\.accessToken!==token/);
 assert.ok(app.includes('if(!(roleAdmin?state.adminVerified:state.roleVerified))'));
 assert.ok(app.includes('location.hash=routeHome'));
 assert.doesNotMatch(scope,/\.mutate\(|role_set|UPDATE public/);
});

test('focus, visibility and cross-tab reconciliation detect workspace role reassignment without polling storms',()=>{
 const start=app.indexOf('async function reconcilePlatformSync(');
 const end=app.indexOf('async function refreshSignedWorkspaceRelation()',start);
 const scope=app.slice(start,end);
 assert.ok(start>0&&end>start);
 assert.match(scope,/shouldRecheckWorkspaceRoles\(\{reason,roleChanged,/);
 assert.match(scope,/lastReadAt:crmRoleLastReadAt/);
 assert.match(scope,/if\(roleRecheck\)\{/);
 assert.match(scope,/refreshSignedCrmRole\(\{force:roleRecheck\}\)/);
 assert.doesNotMatch(scope,/if\(roleChanged\|\|sensitive\)/);
 assert.doesNotMatch(scope,/role_set|\.mutate\(/);
});
