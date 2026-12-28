import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  APPLICATION_ROLE_TAB_MODULES,
  applicationRoleModuleForState,
  nativeRoleModuleForMountedRoute,
} from '../application-role-tabs.js';
import { WORK_MANAGEMENT_BOARD_APPLICATIONS } from '../workspace-application-ownership.js';
import { EMPLOYEE_EVALUATION_SECTION } from '../employee-evaluation-route.js';
import { TOOL_TRACEABILITY_SECTION } from '../tool-traceability-route.js';

const app = readFileSync('frontend/app.js', 'utf8');
const toolTraceability = readFileSync('frontend/apps/ToolTraceability/dashboard.js', 'utf8');
const helper = readFileSync('frontend/application-role-tabs.js', 'utf8');
const css = readFileSync('frontend/application-role-tabs.css', 'utf8');
const index = readFileSync('index.html', 'utf8');
const smoke = readFileSync('scripts/pages-smoke.mjs', 'utf8');

test('all eleven active applications have one unique role tab module', () => {
  assert.equal(WORK_MANAGEMENT_BOARD_APPLICATIONS.length, 12);
  assert.equal(APPLICATION_ROLE_TAB_MODULES.length, 11);

  const moduleIds = APPLICATION_ROLE_TAB_MODULES.map((entry) => entry.moduleId);
  assert.equal(new Set(moduleIds).size, 11);
  assert.ok(moduleIds.every(Boolean));

  for (const application of WORK_MANAGEMENT_BOARD_APPLICATIONS.filter(app => app.id !== 'toolbox')) {
    const expected = APPLICATION_ROLE_TAB_MODULES.find(
      (entry) => entry.applicationId === application.id,
    );
    assert.ok(expected, application.id);
    assert.equal(
      applicationRoleModuleForState({
        view: 'board',
        boardId: application.boardId,
      }),
      expected.moduleId,
      application.id,
    );
  }

  assert.deepEqual(new Set(moduleIds), new Set([
    'time-tracker',
    'fueltrack-plus',
    'tradelink',
    'fund-released-tracker',
    'fueltrans',
    'order-intake',
    'tool-traceability',
    'material-request-hub',
    'aps-aims',
    'employee-eval',
    'charter-navigator',
  ]));
});

test('standalone and auxiliary routes resolve only to their registered application module', () => {
  const cases = [
    [{ ttStandalone: true }, 'time-tracker'],
    [{ frtStandalone: true }, 'fund-released-tracker'],
    [{ tlStandalone: true }, 'tradelink'],
    [{ fuelTrackStandalone: true }, 'fueltrack-plus'],
    [{ fuelTransStandalone: true }, 'fueltrans'],
    [{ view: 'talkbox' }, null],
    [{ view: 'order-intake' }, 'order-intake'],
    [{ view: EMPLOYEE_EVALUATION_SECTION }, 'employee-eval'],
    [{ view: TOOL_TRACEABILITY_SECTION }, 'tool-traceability'],
  ];

  for (const [state, expected] of cases) {
    assert.equal(applicationRoleModuleForState(state), expected);
  }

  assert.equal(applicationRoleModuleForState({ view: 'overview' }), null);
  assert.equal(
    applicationRoleModuleForState({ view: 'board', boardId: 'not-registered' }),
    null,
  );
});

test('CRM shell replaces both global placement points with an application-local tab panel', () => {
  assert.match(app, /function currentNativeRoleTabModule\(\)/);
  assert.match(app, /function syncApplicationRoleTabs\(shellElement\)/);
  assert.match(app, /syncApplicationRoleTabs\(shellElement\)/);
  assert.match(app, /nav\.dataset\.applicationRoleTabs='true'/);
  assert.match(app, /rolePanel\.dataset\.applicationRolePanel='roles'/);
  assert.match(app, /data-application-role-tab/);
  assert.match(app, /aria-selected/);
  assert.match(app, /ArrowLeft.*ArrowRight.*Home.*End/);

  assert.doesNotMatch(app, /function syncNativeLocalRoleButton\(/);
  assert.doesNotMatch(app, /section\.dataset\.localRoleSection=roleModule/);
  assert.match(app, /querySelector\('\[data-local-role-section\]'\)\?\.remove/);
  assert.doesNotMatch(app, /syncNativeLocalRoleButton\(/);
});

test('existing application role assignment contracts and persistence readback remain in place', () => {
  assert.match(app, /case 'native-local-roles'/);
  assert.match(app, /planNativeLocalRoleChange/);
  assert.match(app, /writeNativeApplicationRoleAssignment/);
  assert.match(app, /expectedUpdatedAt/);
  assert.match(app, /persisted\.moduleAssignments/);
  assert.match(app, /Application role verified; access unchanged\./);
  assert.match(app, /roleConfig\.adminVerified\(\)/);
});

test('Tool Traceability uses its existing role editor from the application role tab', () => {
  assert.doesNotMatch(toolTraceability, /data-ttr-action="roles"/);
  assert.doesNotMatch(toolTraceability, /action\('roles'\)\.hidden/);
  assert.match(toolTraceability, /ttr-role-configuration-open/);
  assert.match(toolTraceability, /management\.roles\(\)/);
  assert.match(toolTraceability, /roleConfigurationAvailable/);
  assert.match(app, /tool-traceability-role-open/);
  assert.match(app, /ttr-role-configuration-availability/);
});

test('role tabs remain responsive, keyboard visible, and use a dedicated stylesheet', () => {
  const roleTabStyles = css;
  assert.ok(roleTabStyles.includes('min-height: 44px'));
  assert.ok(roleTabStyles.includes('overflow-x: auto'));
  assert.ok(roleTabStyles.includes('@media (max-width: 650px)'));
  assert.ok(roleTabStyles.includes(':focus-visible'));
  assert.ok(roleTabStyles.includes('prefers-reduced-motion'));
  assert.doesNotMatch(roleTabStyles, /gradient|animation:\s*[^;]*infinite/i);

  assert.match(index, /frontend\/application-role-tabs\.css/);
  assert.match(index, /frontend\/app\.js\?v=[^"]*cp-crm-role-ui-01/);
});

test('the new application-role module is cache-busted and included in hosted asset verification', () => {
  assert.ok(index.includes('apsyntra-styles.bundle.css?v='));
  assert.match(index, /frontend\/app\.js\?v=[^"]*cp-crm-role-ui-01/);
  assert.ok(smoke.includes("'frontend/application-role-tabs.js'"));
  assert.ok(smoke.includes("'frontend/application-role-tabs.css'"));
});

test('the new role-tab implementation adds no model-training or parameter-update path', () => {
  assert.doesNotMatch(helper, /gradient descent|backpropagation|fine[- ]tuning|retraining|training loop/i);
});

test('migrated role panels use matching native route and view, not a board ID',()=>{
 const byId=id=>WORK_MANAGEMENT_BOARD_APPLICATIONS.find(app=>app.id===id);
 const evaluation=byId('evaluation'),fund=byId('frt'),materials=byId('materials');
 assert.equal(nativeRoleModuleForMountedRoute({view:EMPLOYEE_EVALUATION_SECTION,boards:[]},evaluation,evaluation.route),'employee-eval');
 assert.equal(nativeRoleModuleForMountedRoute({view:EMPLOYEE_EVALUATION_SECTION},evaluation,'#/boards/'+evaluation.boardId),null);
 assert.equal(nativeRoleModuleForMountedRoute({view:'board',boardId:fund.boardId},fund,fund.route),null);
 assert.equal(nativeRoleModuleForMountedRoute({view:'board',frtStandalone:true},fund,'#/fund-tracker?company=WAO'),'fund-released-tracker');
 assert.equal(nativeRoleModuleForMountedRoute({view:'board',tab:'sourcing'},materials,materials.route),'material-request-hub');
 assert.equal(nativeRoleModuleForMountedRoute({view:'board',tab:'items'},materials,materials.route),null);
});

test('application role settings grid remains available when adding access configuration', () => {
  const start = app.indexOf('function syncApplicationRoleTabs(shellElement)');
  const end = app.indexOf('// The React scene is optional', start);
  const sync = app.slice(start, end);
  assert.match(sync, /const newSettingsGrid=document\.createElement\('div'\)/);
  assert.match(sync, /newSettingsGrid\.append\(roleCard\)/);
  assert.match(sync, /let settingsGrid=rolePanel\.querySelector\('\.application-role-settings-grid'\)/);
  assert.match(sync, /if\(!settingsGrid\)\{[\s\S]*?rolePanel\.append\(settingsGrid\)/);
  assert.match(sync, /settingsGrid\.append\(access\)/);
});
