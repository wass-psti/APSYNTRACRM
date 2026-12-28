import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {APPLICATION_ROLE_TAB_MODULES} from '../application-role-tabs.js';

const app=readFileSync('frontend/app.js','utf8');
const sidebar=readFileSync('frontend/sidebar-active-route.js','utf8');
const page=readFileSync('index.html','utf8');

test('retired global Role Configuration redirects while the native access route remains registered',()=>{
 assert.match(app,/if\(parts\[0\]==='native-application-access'\|\|parts\[0\]==='role-configuration'\)[\s\S]*?const destination='#\/overview'/);
 assert.match(app,/toast\('Application roles and access are managed inside each native application\.'/);
 assert.doesNotMatch(app,/else if\(state\.view==='role-configuration'\)shell\(renderRoleConfiguration/);
 assert.doesNotMatch(sidebar,/'role-configuration'/);
 assert.match(sidebar,/'native-application-access'/);
 assert.match(app,/parts\[0\]==='native-application-access'\?'native-application-access'/);
 assert.match(page,/app\.js\?v=[^"]*cp-crm-role-config-consolidation-02a/);
});

test('retired central assignment handlers are absent while native application configuration remains',()=>{
 assert.doesNotMatch(app,/account-access-recovery|href="#\/native-application-access"/);
 
 assert.doesNotMatch(app,/else if\(state\.view==='native-application-access'\)shell\(renderUserRoleManagement\(/);
 assert.doesNotMatch(app,/applicationAccessOnly:true/);
 assert.doesNotMatch(app,/if\(state\.view==='native-application-access'\)[\s\S]*?await loadUserRoleManagement\(\)/);
 assert.doesNotMatch(app,/case 'user-role-native-batch-review':|case 'user-role-batch-review':|case 'user-role-native-select-all':|case 'user-role-native-clear-all':/);
 assert.match(app,/case 'native-local-access':/);
 assert.match(app,/case 'native-local-roles':/);
 assert.match(app,/writeNativeApplicationRoleAssignment/);
 assert.match(app,/nativeApplicationRoleAssignmentPersisted/);
 assert.match(app,/case 'native-local-access'/);
});

test('application-specific Role Configuration tabs remain mapped and unchanged',()=>{
 assert.ok(APPLICATION_ROLE_TAB_MODULES.some(row=>row.moduleId==='time-tracker'));
 assert.ok(APPLICATION_ROLE_TAB_MODULES.some(row=>row.moduleId==='fund-released-tracker'));
 assert.match(app,/function syncApplicationRoleTabs/);
 assert.match(app,/data-application-role-tab/);
 assert.match(app,/syncNativeRoleConfigurationPage\(rolePanel,moduleId,active\)/);
 assert.doesNotMatch(app,/accessLaunch\.dataset\.action='native-local-access'/);
 assert.match(app,/case 'native-local-roles'/);
 assert.match(app,/case 'native-local-access'/);
});
