import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
