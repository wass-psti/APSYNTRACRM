/**
 * CP-SHELL-03 release guard.
 * On 2026-12-04 commit 52e9b31 (built from a branch that predated PR #1113)
 * silently restored older copies of the splash, dashboard CSS and account-menu
 * code. If this test fails, rebase your branch on the latest main instead of
 * overwriting these files; do not "fix" it by editing the expectations.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const read=path=>readFileSync(path,'utf8');
const hint=' (owner-approved CP-SHELL change was overwritten; rebase on latest main)';

test('splash is the animated logo, not the WebGL neural scene',()=>{
 const html=read('index.html');
 assert.match(html,/class="aps-init-logo" src="\.\/frontend\/apsyntra-logo\.webp"/,'logo splash missing'+hint);
 assert.doesNotMatch(html,/NEURAL CORE|aps-init-orb-fallback/,'old neural splash restored'+hint);
 assert.equal(existsSync('frontend/initialization-neural-scene.js'),false,'neural scene file restored'+hint);
});

test('dashboard styles and account-menu layering ship together with the dashboard markup',()=>{
 const app=read('frontend/app.js'),bundle=read('frontend/apsyntra-styles.bundle.css'),nav=read('frontend/shell-navigation.js');
 assert.match(app,/function dashboardApps\(\)/);
 assert.ok(bundle.includes('.dash-app-grid'),'dashboard CSS missing from the bundle'+hint);
 assert.ok(bundle.includes('.aps-account-menu[popover]'),'account menu top-layer CSS missing'+hint);
 assert.match(nav,/showPopover\(\)/,'account menu no longer opens in the top layer'+hint);
 assert.match(nav,/export function mountDashboardSearch/,'dashboard search behaviour missing'+hint);
});

test('sidebar apps are reordered by dragging, without arrow buttons or a panel',()=>{
 const nav=read('frontend/shell-navigation.js'),css=read('frontend/monday-inspired-ui.css');
 assert.match(nav,/host\.addEventListener\('pointerdown'/,'drag-to-reorder missing'+hint);
 assert.match(nav,/aps:app-order-change/,'workspace-wide order event missing'+hint);
 assert.doesNotMatch(nav,/data-app-order-move|data-app-order-panel|data-app-order-edit/,'arrow reorder panel restored'+hint);
 assert.ok(css.includes('.aps-app-dragging'),'drag styles missing'+hint);
});
