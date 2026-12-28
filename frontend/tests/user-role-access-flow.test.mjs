import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync('frontend/app.js','utf8');
const teamsUi=readFileSync('frontend/teams/teams-ui.js','utf8');
const roleEditor=readFileSync('frontend/native-application-role-editor.js','utf8');
const accessEditor=readFileSync('frontend/native-application-access-editor.js','utf8');

test('Teams member workflows are separate from native application role and access configuration',()=>{
 assert.match(app,/teamsController\?\.mount\(root\.querySelector\('#teams-route-host'\)\)/);
 assert.match(teamsUi,/Teams manages platform users and team membership, never application or board access/);
 assert.doesNotMatch(teamsUi,/data-action="user-role-edit-module"|data-action="user-role-edit-board"/);
 assert.doesNotMatch(teamsUi,/data-action="user-role-native-batch-review"|data-action="user-role-batch-review"/);
 assert.match(app,/case 'native-local-access':/);
 assert.match(app,/case 'native-local-roles':/);
});

test('native role editor changes one application role without changing entry access',()=>{
 assert.match(roleEditor,/Change roles for this application only/);
 assert.match(roleEditor,/Saving a role does not change entry access/);
 assert.match(roleEditor,/planNativeLocalRoleChange/);
 assert.match(roleEditor,/name="member"/);
 assert.match(roleEditor,/name="role"/);
 assert.match(app,/case 'native-local-roles':/);
});

test('native access editor changes one application entry grant while retaining its stored role',()=>{
 assert.match(accessEditor,/Manage entry to this application only/);
 assert.match(accessEditor,/Existing operational roles are retained/);
 assert.match(accessEditor,/name="member"/);
 assert.match(accessEditor,/name="access"/);
 assert.match(accessEditor,/planLocalApplicationAccess/);
 assert.match(app,/case 'native-local-access':/);
 assert.match(app,/writeNativeApplicationRoleAssignment/);
 assert.match(app,/nativeApplicationRoleAssignmentPersisted/);
});

test('legacy central module and board assignment handlers are not registered',()=>{
 for(const action of [
  'user-role-edit-module','user-role-revoke-module','user-role-edit-board','user-role-revoke-board',
  'user-role-native-batch-review','user-role-batch-review','user-role-section'
 ])assert.equal(app.includes("case '"+action+"':"),false,action);
 assert.doesNotMatch(app,/applyUserRoleChange/);
 assert.doesNotMatch(app,/loadBoardAccessConfiguration/);
});
