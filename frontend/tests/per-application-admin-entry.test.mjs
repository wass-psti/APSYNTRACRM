import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {renderNativeLocalRoleEditor} from '../native-application-role-editor.js';
import {renderUserRoleManagement} from '../user-role-management.js';

const app = readFileSync('frontend/app.js', 'utf8');
const sidebar = app.slice(app.indexOf('function sidebar(){'), app.indexOf('// One permission-checked application list'));
const settings = app.slice(app.indexOf('function settingsPage(){'), app.indexOf('function preserveTimeTrackerLogExpansion(){'));
const access = app.slice(app.indexOf("case 'native-local-access':{"), app.indexOf("case 'native-local-roles':{"));

test('global native application access is retired and per-application configuration remains the management entry point', () => {
  assert.match(sidebar, /\{label:'Teams',icon:'users',href:'#\/user-role-management'\}/);
  assert.doesNotMatch(sidebar, /native-application-access/);
  assert.doesNotMatch(settings, /account-access-recovery|native-application-access/);
  assert.match(app, /if\(parts\[0\]==='native-application-access'\|\|parts\[0\]==='role-configuration'\)/);
  assert.match(app, /Application roles and access are managed inside each native application/);
  assert.match(renderUserRoleManagement({verified:true}), /Manage APSYNTRA CRM platform, application and board roles/);
});

test('local role dialog hands off to the same app’s existing signed access action', () => {
  const html = renderNativeLocalRoleEditor({users:[],moduleAssignments:[]}, 'fund-released-tracker', 'actor');
  assert.match(html, /type="button" data-action="native-local-access" data-module-id="fund-released-tracker"/);
  assert.doesNotMatch(html, /Native Application Access/);
  assert.match(access, /!state\.adminVerified\|\|!moduleId\|\|moduleId!==button\.dataset\.moduleId/);
  assert.match(access, /ctx\.workspace_id!==workspaceId/);
  assert.match(access, /modal\?\.contains\(roleDialog\)&&modal\.querySelector\('button\[type="submit"\]:not\(\[disabled\]\)'\)/);
  assert.equal(access.match(/if\(!canSwitchDialog\(\)\)break;/g)?.length, 2);
  assert.match(access, /operation:'access'/);
  assert.match(access, /nativeApplicationRoleAssignmentPersisted\(persisted/);
});

test('portal-mounted role dialog installs integrated role and access tabs without a second launcher', () => {
  const roles = app.slice(app.indexOf("case 'native-local-roles':{"), app.indexOf("case 'role-tab':{"));
  assert.match(roles, /renderUnifiedNativeRoleAccessWorkspace/);
  assert.match(roles, /unified\.installUnifiedNativeRoleAccessTabs\(view\)/);
  assert.match(roles, /data-role-access-mode/);
  assert.doesNotMatch(roles, /action\('native-local-access',event\.currentTarget\)/);
});
