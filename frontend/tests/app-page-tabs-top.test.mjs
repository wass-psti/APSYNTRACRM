import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STYLE_SOURCES} from '../../scripts/priority5-style-manifest.mjs';

const app = readFileSync('frontend/app.js', 'utf8');
const css = readFileSync('frontend/app-page-tabs.css', 'utf8');

test('the sidebar no longer expands apps into lists of their pages', () => {
  assert.match(app, /const SIDEBAR_APP_PAGE_LISTS=false;/);
  assert.match(app, /if\(!SIDEBAR_APP_PAGE_LISTS\)return parent;/);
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
