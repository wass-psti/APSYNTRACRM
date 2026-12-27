import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {renderNativeLocalRoleEditor} from '../native-application-role-editor.js';
import {renderUserRoleManagement} from '../user-role-management.js';

const app = readFileSync('frontend/app.js', 'utf8');
const sidebar = app.slice(app.indexOf('function sidebar(){'), app.indexOf('// One permission-checked application list'));
const settings = app.slice(app.indexOf('function settingsPage(){'), app.indexOf('function preserveTimeTrackerLogExpansion(){'));
const access = app.slice(app.indexOf("case 'native-local-access':{"), app.indexOf("case 'native-local-roles':{"));

test('Teams stays in the sidebar but central access moves to verified admin recovery in Settings', () => {
  assert.match(sidebar, /\{label:'Teams',icon:'users',href:'#\/user-role-management'\}/);
  assert.doesNotMatch(sidebar, /sidebarNav\('#\/native-application-access'/);
  assert.match(settings, /state\.adminVerified===true\?\x60<section[^>]+id="account-access-recovery"/);
  assert.match(settings, /href="#\/native-application-access"/);
  assert.match(app, /if\(parts\[0\]==='role-configuration'\)\{\s*const destination='#\/native-application-access';/);
  assert.match(renderUserRoleManagement({verified:true,applicationAccessOnly:true}), /Use Role Configuration to manage roles and permissions within each application/);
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

test('portal-mounted role dialog forwards the access button to the existing action', () => {
  const roles = app.slice(app.indexOf("case 'native-local-roles':{"), app.indexOf("case 'role-tab':{"));
  assert.match(roles, /modal\.querySelector\('\.aps-native-local-role-editor \[data-action="native-local-access"\]'\)\?\.addEventListener\('click'/);
  assert.match(roles, /action\('native-local-access',event\.currentTarget\)/);
});
