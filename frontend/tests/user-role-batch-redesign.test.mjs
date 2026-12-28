import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync('frontend/app.js','utf8');
const teamsUi=readFileSync('frontend/teams/teams-ui.js','utf8');
const roleEditor=readFileSync('frontend/native-application-role-editor.js','utf8');
const accessEditor=readFileSync('frontend/native-application-access-editor.js','utf8');

test('retired central batch assignment interface is absent from Teams and app event handlers',()=>{
 assert.match(teamsUi,/Teams manages platform users and team membership, never application or board access/);
 assert.doesNotMatch(teamsUi,/user-role-batch|user-role-edit-module|user-role-edit-board/);
 for(const action of ['user-role-batch-review','user-role-batch-select-eligible','user-role-batch-clear',
  'user-role-native-batch-review','user-role-native-select-all','user-role-native-clear-all'])
  assert.equal(app.includes("case '"+action+"':"),false,action);
 assert.doesNotMatch(app,/userRoleBatchMode|userRoleBatchSelected|userRoleBatchMemberSearch|userRoleBatchScope/);
});

test('native role editor is scoped to one application and a single member selection',()=>{
 assert.match(roleEditor,/Change roles for this application only/);
 assert.match(roleEditor,/name="member"/);
 assert.match(roleEditor,/name="role"/);
 assert.match(roleEditor,/planNativeLocalRoleChange/);
 assert.doesNotMatch(roleEditor,/name="userRoleBatchMember"|user-role-batch-review/);
 assert.match(app,/case 'native-local-roles':/);
});

test('native access editor is scoped to one application and retains existing operational roles',()=>{
 assert.match(accessEditor,/Manage entry to this application only/);
 assert.match(accessEditor,/Existing operational roles are retained/);
 assert.match(accessEditor,/name="member"/);
 assert.match(accessEditor,/name="access"/);
 assert.match(accessEditor,/planLocalApplicationAccess/);
 assert.doesNotMatch(accessEditor,/user-role-batch-review|userRoleBatchMember/);
 assert.match(app,/case 'native-local-access':/);
});
