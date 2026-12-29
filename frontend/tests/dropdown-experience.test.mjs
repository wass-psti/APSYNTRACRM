import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  installForegroundDetailsMenus,startForegroundDropdownExperience
} from '../dropdown-experience.js';

const experience=readFileSync('frontend/dropdown-experience.js','utf8');
const manager=readFileSync('frontend/dropdown-manager.js','utf8');
const overlay=readFileSync('frontend/foreground-overlay.js','utf8');
const sidebar=readFileSync('frontend/board-navigation-sections.js','utf8');
const teams=readFileSync('frontend/teams/teams-controller.js','utf8');
const timeLog=readFileSync('frontend/time-tracker-log.js','utf8');
const fundTracker=readFileSync('frontend/frt-finance-ui.js','utf8');
const tradeLink=readFileSync('frontend/tradelink-draft-workspace.js','utf8');
const fuelTrans=readFileSync('frontend/fueltrans/app.js','utf8');

const actionMenus=readFileSync('frontend/action-menu-experience.js','utf8');
const account=readFileSync('frontend/shell-navigation.js','utf8');
const app=readFileSync('frontend/app.js','utf8');

test('shared details integration covers recursive sidebar, Teams and TimeTracker filters',()=>{
  for(const selector of [
    '.board-nav-section-menu',
    '.board-nav-section-parent-menu',
    '.board-nav-move-menu',
    '.teams-menu',
    '.tt-log-filter-popover',
    '.ft-date-range'
  ]) assert.ok(experience.includes(selector),selector);
  assert.match(experience,/\.board-nav-section-menu-items/);
  assert.match(experience,/\.board-nav-move-options/);
  assert.match(experience,/\.teams-popover/);
  assert.match(experience,/\.tt-log-filter-panel/);
  assert.match(experience,/\.ft-date-range-panel/);
  assert.match(experience,/\.ft-date-range/);
  assert.match(fundTracker,/frt-ref-more/);
  assert.match(sidebar,/board-nav-section-menu/);
  assert.match(timeLog,/tt-log-filter-popover/);
});

test('native disclosure menus use one top-layer placement path with a usable fallback',()=>{
  assert.match(experience,/showForegroundPopover\(panel,\s*trigger/);
  assert.match(experience,/registerOpenDropdown\(trigger,\s*panel/);
  assert.match(experience,/registerDropdownTrigger\(trigger\)/);
  assert.match(experience,/details\.addEventListener\('toggle',\s*onToggle\)/);
  assert.match(experience,/details\.removeEventListener\('toggle',\s*onToggle\)/);
  assert.match(experience,/detailsMaxHeight/);
  assert.match(overlay,/calculateMenuPlacement/);
});

test('TradeLink document menus use manual popovers and registered trigger delegation',()=>{
  assert.match(tradeLink,/data-aps-popover-target=/);
  assert.match(tradeLink,/popover="manual" data-tradelink-action-menu/);
  assert.doesNotMatch(tradeLink,/popover="auto"/);
  assert.match(experience,/\[data-aps-popover-target\]/);
  assert.match(experience,/event\.preventDefault\(\)/);
  assert.match(experience,/showForegroundPopover\(menu, trigger/);
  assert.match(experience,/const allowAnchorFallback = menu\.matches\?\.\(/);
  assert.match(experience,/'\[data-tradelink-action-menu\]\.tl-ref-actions-menu'/);
  assert.match(experience,/allowAnchorFallback,/);
  assert.match(overlay,/registerOpenDropdown\(trigger, menu, dismiss\)/);
  assert.match(overlay,/isMenuInsideViewport\(after, viewport\)/);
  assert.doesNotMatch(experience,/menu\.showPopover/);
});


test('FuelTrans date range and Fund Tracker request menus use the shared dropdown engine',()=>{
  assert.match(fuelTrans,/<details class="ft-date-range/);
  assert.match(fuelTrans,/ft-date-range-panel/);
  assert.match(fundTracker,/<details class="frt-ref-more"/);
  assert.match(fundTracker,/frt-ref-more-menu/);
  assert.match(actionMenus,/\.frt-ref-more/);
  assert.match(actionMenus,/\.frt-ref-more-menu/);
  assert.doesNotMatch(experience,/frt-ref-more/);
  assert.match(experience,/\.ft-date-range/);
  assert.match(experience,/\.ft-date-range-panel/);
});

test('account menus are independently registered and no longer close on unrelated host clicks',()=>{
  assert.match(account,/const openMenus = new Map\(\)/);
  assert.match(account,/registerDropdownTrigger\(node\)/);
  assert.match(account,/showForegroundPopover\(menu, trigger/);
  assert.match(account,/doc\.removeEventListener\('keydown', onKey\)/);
  assert.doesNotMatch(account,/document\.addEventListener\('click'/);
  assert.doesNotMatch(account,/close\(false\);\s*const data = trigger\.dataset/);
});

test('Teams menus no longer inject viewport coordinates or maintain a competing outside listener',()=>{
  assert.doesNotMatch(teams,/panel\.style\.(position|left|top)/);
  assert.doesNotMatch(teams,/document\.addEventListener\('pointerdown',this\.onOutside/);
  assert.doesNotMatch(teams,/onOutside\(event\)/);
});

test('application starts the shared dropdown experience before select, action and search enhancement',()=>{
  const start=app.indexOf('startForegroundDropdownExperience(document.body)');
  assert.ok(start>=0);
  assert.ok(start<app.indexOf('startSelectExperience(document.body)'));
  assert.ok(start<app.indexOf('startActionMenuExperience(document.body)'));
  assert.ok(start<app.indexOf('startSearchExperience(document.body)'));
  assert.ok(app.includes("import {startForegroundDropdownExperience} from './dropdown-experience.js?v=cp-crm-dropdown-02a2-20261205-cp-tl-row-actions-02-cp-tt-log-range-02-cp-tt-ot-row-menu-01-20261229';"));
  assert.match(experience,/new Observer\(/);
  assert.match(experience,/observer\.disconnect\(\)/);
});

test('all dropdown integrations share one canonical ES module identity',()=>{
  const canonical='cp-crm-dropdown-02a2-20261205';
  const sources=[
    experience,
    overlay,
    readFileSync('frontend/select-experience.js','utf8'),
    actionMenus,
    readFileSync('frontend/search-experience.js','utf8'),
    account,
    readFileSync('frontend/board/presentation/toolbar-popovers.js','utf8'),
    app,
    readFileSync('frontend/monday-inspired-ui.js','utf8'),
    readFileSync('frontend/tradelink-ui.js','utf8'),
    readFileSync('frontend/tradelink-application.js','utf8'),
    readFileSync('scripts/priority5-style-browser.mjs','utf8'),
    readFileSync('index.html','utf8')
  ];
  for(const source of sources){
    const imports=[...source.matchAll(/(?:dropdown-manager|foreground-overlay|dropdown-experience|select-experience|action-menu-experience|search-experience|toolbar-popovers|teams-controller|shell-navigation|monday-inspired-ui|tradelink-application|tradelink-draft-workspace)\.js\?v=([^'"\s]+)/g)];
    for(const match of imports){
      assert.ok(match[1].includes(canonical),
        'dropdown module import must include the canonical cache identity: '+match[0]);
    }
  }
  assert.match(overlay,/dropdown-manager\.js\?v=cp-crm-dropdown-02a2-20261205/);
  assert.ok(readFileSync('index.html','utf8').includes(canonical),
    'HTML entrypoint and stylesheet cache keys must use the canonical release identity');
  assert.match(experience,/foreground-overlay\.js\?v=cp-crm-dropdown-02a2-20261205/);
});

test('manager has no model-training path or external runtime dependency',()=>{
  for(const source of [manager,overlay,experience]){
    assert.doesNotMatch(source,/gradient descent|backpropagation|fine.?tun(?:e|ing)|training loop|weight update/i);
    assert.doesNotMatch(source,/fetch\(|XMLHttpRequest|sendBeacon|new Worker|WebAssembly/);
  }
  assert.match(manager,/pointerdown/);
  assert.match(manager,/keydown/);
  assert.match(manager,/focusin/);
  assert.match(manager,/closeChildren/);
  assert.equal(typeof installForegroundDetailsMenus(null),'function');
  assert.equal(typeof startForegroundDropdownExperience(null),'function');
});
