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

test('splash is the animated one-line A (CP-CRM-SPLASH-01), not the WebGL neural scene',()=>{
 const html=read('index.html');
 assert.match(html,/class="aps-init-stroke aps-init-mint"/,'one-line A splash missing'+hint);
 assert.doesNotMatch(html,/aps-init-ring|aps-init-logo/,'previous ring splash restored'+hint);
 assert.doesNotMatch(html,/NEURAL CORE|aps-init-orb-fallback/,'old neural splash restored'+hint);
 assert.equal(existsSync('frontend/initialization-neural-scene.js'),false,'neural scene file restored'+hint);
});

test('dashboard lists the sidebar applications and searches apps and boards, with account-menu layering',()=>{
 const app=read('frontend/app.js'),bundle=read('frontend/apsyntra-styles.bundle.css'),nav=read('frontend/shell-navigation.js');
 const sidebar=app.slice(app.indexOf('function sidebar(){'),app.indexOf('// One permission-checked application list for the sidebar'));
 const overview=app.slice(app.indexOf('function overview(){'),app.indexOf('function boardsPage(){'));
 assert.match(sidebar,/const applications=navigationApplications\(\)/,'sidebar application list missing'+hint);
 assert.match(sidebar,/contentSidebarMarkup\(selectedNav\)/,'Content section missing'+hint);
 assert.match(app,/const parent=sidebarNav\(application\.href/,'sidebar application links missing'+hint);
 assert.match(overview,/dashboardApps\(\)/,'dashboard applications grid missing'+hint);
 assert.match(app,/function dashboardApplications\(\)\{\n const applications=navigationApplications\(\);/,'dashboard apps must use the same permission-checked list as the sidebar'+hint);
 assert.match(app,/orderApplications\(applications\.map\(app=>app\.href\),shared\)/,'dashboard apps must follow the sidebar order'+hint);
 assert.match(overview,/dashboardSearch\(\)/,'overview search missing'+hint);
 assert.match(overview,/dashboardBoardResults\(visibleBoards\)/,'all-board search results missing'+hint);
 assert.ok(bundle.includes('.dash-app-grid'),'dashboard application CSS missing from the bundle'+hint);
 assert.ok(bundle.includes('.aps-account-menu[popover]'),'account menu top-layer CSS missing from the bundle'+hint);
 assert.match(nav,/showPopover\(\{source: trigger\}\)/,'account menu no longer opens in the top layer'+hint);
 assert.match(nav,/showForegroundPopover\(menu, trigger/,'account menu no longer uses shared measured placement'+hint);
 assert.match(nav,/export function mountDashboardSearch/,'dashboard search behaviour missing'+hint);
 assert.match(nav,/Live search over the dashboard's applications and every board/,'apps-and-boards search contract missing'+hint);
 assert.match(nav,/\[data-dashboard-section="apps"\]/,'search must filter the applications'+hint);
});
test('sidebar apps are reordered by dragging, without arrow buttons or a panel',()=>{
 const nav=read('frontend/shell-navigation.js'),css=read('frontend/monday-inspired-ui.css');
 assert.match(nav,/host\.addEventListener\('pointerdown'/,'drag-to-reorder missing'+hint);
 assert.match(nav,/aps:app-order-change/,'workspace-wide order event missing'+hint);
 assert.doesNotMatch(nav,/data-app-order-move|data-app-order-panel|data-app-order-edit/,'arrow reorder panel restored'+hint);
 assert.ok(css.includes('.aps-app-dragging'),'drag styles missing'+hint);
});
