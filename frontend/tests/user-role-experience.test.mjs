import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync('frontend/app.js','utf8');
const teamsUi=readFileSync('frontend/teams/teams-ui.js','utf8');
const teamsController=readFileSync('frontend/teams/teams-controller.js','utf8');
const roleEditor=readFileSync('frontend/native-application-role-editor.js','utf8');
const accessEditor=readFileSync('frontend/native-application-access-editor.js','utf8');
const assignmentWriter=readFileSync('frontend/native-application-role-assignment.js','utf8');

test('Teams owns user and team workflows, not application or board assignment',()=>{
 assert.match(app,/if\(state\.view==='user-role-management'\)[\s\S]*?ensureTeamsController\(\)/);
 assert.match(app,/teamsController\?\.mount\(root\.querySelector\('#teams-route-host'\)\)/);
 assert.match(teamsUi,/Teams manages platform users and team membership, never application or board access/);
 assert.doesNotMatch(teamsUi,/user-role-edit-module|user-role-revoke-module|user-role-edit-board|user-role-revoke-board/);
 assert.match(teamsController,/teams-admin-grant/);
 assert.match(teamsController,/teams-member-remove/);
 assert.match(teamsController,/teams-member-move/);
});

test('native application role and access editors remain independently available',()=>{
 assert.match(app,/case 'native-local-access':/);
 assert.match(app,/case 'native-local-roles':/);
 assert.match(app,/currentNativeRoleTabModule\(\)!==moduleId/);
 assert.match(app,/currentNativeLocalRoleModule\(\)!==moduleId/);
 assert.match(app,/renderNativeLocalRoleEditor\(snapshot,moduleId,actorId,\{central\}\)/);
 assert.match(app,/renderLocalApplicationAccess\(snapshot,moduleId,actorId\)/);
 assert.match(roleEditor,/Change roles for this application only/);
 assert.match(roleEditor,/planNativeLocalRoleChange/);
 assert.match(accessEditor,/Manage entry to this application only/);
 assert.match(accessEditor,/planLocalApplicationAccess/);
 assert.match(assignmentWriter,/writeNativeApplicationRoleAssignment/);
 assert.match(assignmentWriter,/nativeApplicationRoleAssignmentPersisted/);
});

test('retired central application and board event handlers and batch listeners are absent',()=>{
 for(const action of [
  'user-role-edit-module','user-role-revoke-module','user-role-edit-board','user-role-revoke-board',
  'user-role-native-batch-review','user-role-batch-review','user-role-native-select-all',
  'user-role-native-clear-all','user-role-batch-select-eligible','user-role-application-search',
  'user-role-batch-member-search','user-role-board-filter'
 ])assert.equal(app.includes("case '"+action+"':"),false,action);
 assert.doesNotMatch(app,/userRoleBatchMode|userRoleBatchSelected|userRoleBatchMemberSearch|userRoleApplicationSearch|userRoleBatchScope/);
 assert.doesNotMatch(app,/async function applyUserRoleChange\(/);
 assert.doesNotMatch(app,/async function loadBoardAccessConfiguration\(/);
});
