// The sidebar stays still while a person moves between pages of an app (as in
// Monday). Only real sidebar content changes may redraw it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const app = readFileSync('frontend/app.js', 'utf8');
const css = readFileSync('frontend/sidebar-content-tree.css', 'utf8');
const bundle = readFileSync('frontend/apsyntra-styles.bundle.css', 'utf8');
const ui = readFileSync('frontend/sidebar-content-ui.js', 'utf8');

const slice = (start, end) => {
  const a = app.indexOf(start);
  const b = app.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return app.slice(a, b);
};
const listsPagesSource = slice('function sidebarApplicationListsPages(', '\nfunction syncCoordinatedSidebar(');
const signatureSource = slice(' const sidebarSignature=JSON.stringify([', '\n const route=');

const TOP_TAB = ['order-intake', 'time-tracker', 'fund-tracker', 'fueltrack', 'tradelink',
  'employee-evaluation', 'daily-department-activity', 'material-sourcing'];

/** Evaluate the real shell() signature expression for one navigation state. */
function signature({nav, pilot}) {
  const tree = {revision: 3, canEdit: true};
  const context = {
    state: {
      workspaceTransitionPending: false, roleVerified: true, adminVerified: true, boardCatalogError: '',
      context: {profile: {platform_role: 'admin_general_manager'}, auxiliary_application_access: null},
      crmRoleSnapshot: {effectiveRole: 'admin', materialAccess: true},
      workspaceRelationSnapshot: {relation: 'member'}, view: 'board',
      boards: [{id: 'b1', name: 'HSE Board'}]
    },
    name: () => 'Ada', workspaceName: () => 'Work Management',
    currentProjectLeadsNavigation: () => ({allowed: false}),
    currentSidebarNavigation: () => nav,
    appSidebarPilotNavigation: () => pilot,
    coordinatedApplication: (key) => key === 'project-leads' || key === 'intracom',
    isStandaloneApplicationBoard: () => false,
    currentContentTree: () => tree,
    DDA_ROUTE_SECTION: 'daily-department-activity', INTRACOM_SECTION: 'intracom',
    INVENTORY_SECTION: 'inventory', PROJECT_LEADS_SECTION: 'project-leads'
  };
  return runInNewContext(listsPagesSource + '\n' + signatureSource + '\nsidebarSignature', context);
}

test('top-tab apps list no pages in the sidebar; local-sidebar apps still do', () => {
  const listsPages = runInNewContext(listsPagesSource + '\nsidebarApplicationListsPages');
  for (const key of TOP_TAB) assert.equal(listsPages(key), false, key);
  for (const key of ['fueltrans', 'inventory', 'intracom', 'project-leads', 'overview', 'recent:b1'])
    assert.equal(listsPages(key), true, key);
});

test('moving between pages of TimeTracker leaves the sidebar signature unchanged', () => {
  const log = signature({nav: 'time-tracker', pilot: {'time-tracker': {selected: 'log', busy: false}}});
  const ot = signature({nav: 'time-tracker', pilot: {'time-tracker': {selected: 'ot', busy: true}}});
  assert.equal(log, ot);
});

test('page changes in every top-tab app leave the sidebar signature unchanged', () => {
  for (const key of TOP_TAB) {
    const a = signature({nav: key, pilot: {[key]: {selected: 'first', items: [{id: 'first'}]}}});
    const b = signature({nav: key, pilot: {[key]: {selected: 'second', items: [{id: 'first'}, {id: 'second'}]}}});
    assert.equal(a, b, key);
  }
});

test('switching between top-tab apps updates only the highlight, not the sidebar', () => {
  assert.equal(signature({nav: 'time-tracker', pilot: {}}), signature({nav: 'fueltrack', pilot: {}}));
  assert.equal(signature({nav: 'time-tracker', pilot: {}}), signature({nav: 'overview', pilot: {}}));
});

test('apps that list their pages in the sidebar still redraw it when their page changes', () => {
  const a = signature({nav: 'fueltrans', pilot: {fueltrans: {selected: 'tickets'}}});
  const b = signature({nav: 'fueltrans', pilot: {fueltrans: {selected: 'stations'}}});
  assert.notEqual(a, b);
  const inventory = signature({nav: 'inventory', pilot: {}});
  assert.notEqual(inventory, signature({nav: 'overview', pilot: {}}));
});

test('open folders do not replay their slide-in when the sidebar is redrawn', () => {
  for (const source of [css, bundle]) {
    assert.match(source, /\.aps-content-children\.is-opening:not\(\[hidden\]\) \{ animation: aps-content-open 160ms ease-out; \}/);
    assert.doesNotMatch(source, /\.aps-content-children:not\(\[hidden\]\) \{ animation:/);
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n  #app \.aps-sidebar \.aps-content-caret svg \{ transition: none; \}\n  #app \.aps-sidebar \.aps-content-children\.is-opening:not\(\[hidden\]\) \{ animation: none; \}\n\}/);
  // Only a person opening a closed folder marks it as opening.
  assert.match(ui, /if \(open && list\.hidden\) \{\n\s+list\.classList\.add\('is-opening'\);/);
  assert.match(ui, /addEventListener\('animationend', done, \{once: true\}\)/);
});
