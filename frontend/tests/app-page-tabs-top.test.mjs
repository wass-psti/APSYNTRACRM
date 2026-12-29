import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {STYLE_SOURCES} from '../../scripts/priority5-style-manifest.mjs';

const app = readFileSync('frontend/app.js', 'utf8');
const css = readFileSync('frontend/app-page-tabs.css', 'utf8');

test('top-tab apps have plain sidebar links while local-sidebar apps retain their existing groups', () => {
  const start = app.indexOf('function sidebarApplicationEntry(');
  const end = app.indexOf('\nfunction syncCoordinatedSidebar(', start);
  assert.ok(start >= 0 && end > start);
  const source = app.slice(start, end);
  assert.match(source, /const SIDEBAR_APP_PAGE_LISTS=false;/);
  const render = runInNewContext(source + '\nsidebarApplicationEntry', {
    sidebarNav: (href, label, icon, active, options) => {
      assert.equal(options.application, true);
      return href + ':' + active;
    },
    sidebarGroupForApplication: (key, group) => group,
    renderSidebarPilotGroup: ({key, parent}) => 'group:' + key + ':' + parent,
    state: {view: 'overview'},
    e: String,
    sidebarIcon: String
  });
  for (const key of ['order-intake', 'time-tracker', 'fund-tracker', 'fueltrack', 'tradelink', 'employee-evaluation', 'daily-department-activity', 'material-sourcing']) {
    const application = {navigationKey: key, href: '#/' + key};
    assert.equal(render(application, key, {[key]: {items: []}}), '#/' + key + ':true', key);
    assert.equal(render(application, 'overview', {[key]: {items: []}}), '#/' + key + ':false', key);
  }
  for (const key of ['intracom', 'inventory', 'project-leads']) {
    const application = {navigationKey: key, href: '#/' + key};
    assert.equal(render(application, key, {[key]: {items: []}}), 'group:' + key + ':#/' + key + ':true', key);
  }
  assert.equal(render({navigationKey: 'fueltrans', href: '#/fueltrans'}, 'fueltrans', {}), '#/fueltrans:true');
});

test("each app's own page bar is centred at the top", () => {
  for (const selector of ['.oi-tabs', '.tt-navigation-scroll', '.frt-ref-nav', '.ft3-app-tabs', '.tl-reference-portal-links', '[data-ee-tabs]', '.dda-view-nav', '.mrh-tracker-viewtabs']) {
    assert.ok(css.includes(selector), selector);
  }
  assert.match(css, /justify-content: safe center/, 'wide bars scroll sideways with the first tab reachable');
  assert.match(css, /grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\);/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /@media \(max-width: 650px\)/);
});

test('apps with their own sidebar keep it (FuelTrans Support, Intracom, Project Leads, Inventory)', () => {
  assert.match(css, /FuelTrans Support, Intracom, Project Leads\n   and Inventory/);
  for (const selector of ['.ic-portal__sidebar', '.pl-original-sidebar', 'inventory-local-nav', 'ft-']) {
    assert.ok(!css.includes(selector), selector + ' is left alone');
  }
});

test('the stylesheet is in the bundle, next to the sidebar stylesheets', () => {
  const list = [...STYLE_SOURCES];
  assert.equal(list.indexOf('frontend/app-page-tabs.css'), list.indexOf('frontend/manage-workspace.css') + 1);
  assert.ok(readFileSync('frontend/apsyntra-styles.bundle.css', 'utf8').includes('App pages in one centred bar'));
  assert.doesNotMatch(css, /style=/);
});
