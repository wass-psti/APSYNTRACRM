import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {APPLICATION_ROLE_TAB_MODULES} from '../application-role-tabs.js';

const app=readFileSync('frontend/app.js','utf8');
const sidebar=readFileSync('frontend/sidebar-active-route.js','utf8');
const page=readFileSync('index.html','utf8');

test('the retired global Role Configuration bookmark redirects to the separate Native Application Access route',()=>{
 assert.match(app,/if\(parts\[0\]==='role-configuration'\)[\s\S]*?const destination='#\/native-application-access'/);
 assert.match(app,/parts\[0\]==='native-application-access'\?'native-application-access'/);
 assert.doesNotMatch(app,/else if\(state\.view==='role-configuration'\)shell\(renderRoleConfiguration/);
 assert.doesNotMatch(sidebar,/'role-configuration'/);
 assert.match(sidebar,/'native-application-access'/);
 assert.match(page,/app\.js\?v=[^"]*cp-crm-role-config-consolidation-02a/);
});

test('Native Application Access preserves existing individual and batch assignment services',()=>{
 assert.match(app,/state\.adminVerified===true\?\x60<section[^>]+id="account-access-recovery"/);
 assert.match(app,/href="#\/native-application-access"/);
 assert.match(app,/else if\(state\.view==='native-application-access'\)shell\(renderUserRoleManagement\(/);
 assert.match(app,/applicationAccessOnly:true/);
 assert.match(app,/if\(state\.view==='native-application-access'\)[\s\S]*?await loadUserRoleManagement\(\)/);
 assert.match(app,/case 'user-role-native-batch-review':/);
 assert.match(app,/writeNativeApplicationRoleAssignment/);
 assert.match(app,/nativeApplicationRoleAssignmentPersisted/);
 assert.match(app,/state\.view==='native-application-access'&&hasSeparatedNativeAccess/);
});

test('application-specific Role Configuration tabs remain mapped and unchanged',()=>{
 assert.ok(APPLICATION_ROLE_TAB_MODULES.some(row=>row.moduleId==='time-tracker'));
 assert.ok(APPLICATION_ROLE_TAB_MODULES.some(row=>row.moduleId==='fund-released-tracker'));
 assert.match(app,/function syncApplicationRoleTabs/);
 assert.match(app,/data-application-role-tab/);
 assert.match(app,/launch\.dataset\.action='native-local-roles'/);
 assert.match(app,/accessLaunch\.dataset\.action='native-local-access'/);
 assert.match(app,/case 'native-local-roles'/);
 assert.match(app,/case 'native-local-access'/);
});
