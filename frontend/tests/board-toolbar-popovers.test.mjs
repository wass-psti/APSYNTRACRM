import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {positionToolbarPanel} from '../board/presentation/toolbar-search-sort.js';
import {
  BOARD_TOOLBAR_POPOVER_SELECTOR,closeBoardToolbarPopovers,
  installBoardToolbarPopoverBehavior
} from '../board/presentation/toolbar-popovers.js';

function menu(){
  return {open:true};
}
test('toolbar menu selector covers only the ordinary Person/Filter/Sort/Hide/Group controls',()=>{
  assert.match(BOARD_TOOLBAR_POPOVER_SELECTOR,/\.aps-board-shell/);
  assert.match(BOARD_TOOLBAR_POPOVER_SELECTOR,/\.board-tool-menu/);
  assert.match(BOARD_TOOLBAR_POPOVER_SELECTOR,/\.board-column-menu/);
  assert.doesNotMatch(BOARD_TOOLBAR_POPOVER_SELECTOR,/board-actions-menu/);
});

test('opening and closing a toolbar menu does not implicitly close independent menus',()=>{
  const first=menu(),second=menu(),outside=menu();
  const root={querySelectorAll:()=>[first,second]};
  closeBoardToolbarPopovers(root,first);
  assert.equal(first.open,true);
  assert.equal(second.open,false);
  assert.equal(outside.open,true);
});

test('toolbar integration delegates positioning and lifecycle to the shared manager',()=>{
  const source=readFileSync('frontend/board/presentation/toolbar-popovers.js','utf8');
  assert.match(source,/installForegroundDetailsMenus/);
  assert.match(source,/selector:BOARD_TOOLBAR_POPOVER_SELECTOR/);
  assert.doesNotMatch(source,/doc\.addEventListener|doc\.removeEventListener/);
  assert.doesNotMatch(source,/closeBoardToolbarPopovers\(root,menu\)/);
  assert.equal(typeof installBoardToolbarPopoverBehavior(null),'function');
  assert.doesNotThrow(()=>installBoardToolbarPopoverBehavior(null)());
});

test('application still loads the board-only adapter lazily without exclusivity handlers',()=>{
  const app=readFileSync('frontend/app.js','utf8');
  assert.ok(app.includes("boardToolbarPopoverPromise=import('./board/presentation/toolbar-popovers.js?v=cp-crm-dropdown-02a2-20261205-r143e5-cp-board-toolbar-parity-01')"));
  assert.match(app,/installBoardToolbarPopoverBehavior\(root,document\)/);
  assert.doesNotMatch(app,/closeBoardCardMenus\(active\)/);
  assert.doesNotMatch(app,/if\(event\.target\.open\)closeBoardCardMenus/);
});

test('enhanced popup positioning clears later toolbar rows without changing single-row placement',()=>{
  const properties=new Map();
  const panel={getBoundingClientRect:()=>({width:350}),style:{setProperty:(key,value)=>properties.set(key,value)}};
  let bottom=240;
  const anchor={getBoundingClientRect:()=>({left:80,bottom:198}),
    ownerDocument:{defaultView:{innerWidth:390}},
    closest:()=>({getBoundingClientRect:()=>({bottom})})};
  positionToolbarPanel(panel,anchor);
  assert.equal(properties.get('--mb71-pop-row-clearance'),'42px');
  assert.equal(properties.get('--mb71-pop-left'),'-48px');
  bottom=198;
  positionToolbarPanel(panel,anchor);
  assert.equal(properties.get('--mb71-pop-row-clearance'),'0px');
  const css=readFileSync('frontend/board/presentation/monday-board.css','utf8');
  for(const selector of ['.mb71-search-panel','.mb71-sort-panel','.mb77-panel','.mb80-group-panel','.mb81-panel','.mb90-panel']){
    assert.ok(css.split('\n').some(line=>line.includes(selector+'{')&&line.includes('top:calc(')&&line.includes('--mb71-pop-row-clearance')),selector);
  }
});
