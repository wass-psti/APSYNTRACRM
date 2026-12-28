import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {renderNativeLocalRoleEditor} from '../native-application-role-editor.js';
import {renderUserRoleManagement} from '../user-role-management.js';

const app = readFileSync('frontend/app.js', 'utf8');
const sidebar = app.slice(app.indexOf('function sidebar(){'), app.indexOf('// One permission-checked application list'));
const settings = app.slice(app.indexOf('function settingsPage(){'), app.indexOf('function preserveTimeTrackerLogExpansion(){'));
const access = app.slice(app.indexOf("function syncNativeRoleConfigurationPage("), app.indexOf("function syncApplicationRoleTabs("));

test('global native application access is retired and per-application configuration remains the management entry point', () => {
  assert.match(sidebar, /\{label:'Teams',icon:'users',href:'#\/user-role-management'\}/);
  assert.doesNotMatch(sidebar, /native-application-access/);
  assert.doesNotMatch(settings, /account-access-recovery|native-application-access/);
  assert.match(app, /if\(parts\[0\]==='native-application-access'\|\|parts\[0\]==='role-configuration'\)/);
  assert.match(app, /Application roles and access are managed inside each native application/);
  assert.match(renderUserRoleManagement({verified:true}), /Manage APSYNTRA CRM platform, application and board roles/);
});

test('direct application page preserves independent role and access scopes and authoritative readback', () => {
  const html = renderNativeLocalRoleEditor({users:[],moduleAssignments:[]}, 'fund-released-tracker', 'actor');
  assert.doesNotMatch(html, /Native Application Access/);
  assert.match(access, /currentNativeRoleTabModule\(\)!==moduleId/);
  assert.match(access, /ctx\.workspace_id!==workspaceId/);
  assert.match(access, /actor\?\.id!==actorId/);
  assert.match(access, /operation:'access'/);
  assert.match(access, /operation:'role'/);
  assert.match(access, /nativeApplicationRoleAssignmentPersisted\(persisted/);
  assert.match(access, /persisted\.moduleAssignments/);
  assert.match(access, /roleConfig\.adminVerified\(\)/);
});

test('application tab mounts the command center directly, without a modal or second launcher', () => {
  const sync=app.slice(app.indexOf('function syncApplicationRoleTabs('),app.indexOf('// The React scene is optional:',app.indexOf('function syncApplicationRoleTabs(')));
  assert.match(sync,/syncNativeRoleConfigurationPage\(rolePanel,moduleId,active\)/);
  assert.match(access,/mountNativeRoleAccessPage/);
  assert.doesNotMatch(sync,/openModal|Manage application roles/);
  assert.doesNotMatch(access,/openModal/);
  assert.match(access,/save:async\(mode,fd,snapshot\)/);
});
