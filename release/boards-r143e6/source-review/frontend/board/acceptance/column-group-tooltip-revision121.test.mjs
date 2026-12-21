import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderColumnHeaderMenu} from '../presentation/column-header-menu.js';
const groupButton=options=>renderColumnHeaderMenu(options).match(/<button[^>]*data-mb109-action="group"[^>]*>/)?.[0];
const disabledTip=/aria-disabled="true" data-mb109-tip="Column type not supported"/;
test('unsupported grouping shows the exact disabled tooltip',()=>{
 assert.match(groupButton({type:'text',groupable:false}),disabledTip);
 assert.match(groupButton({}),disabledTip);
});
test('activated and pending imported Item IDs show the disabled tooltip even if groupable',()=>{
 assert.match(groupButton({type:'item_id',groupable:true}),disabledTip);
 assert.match(groupButton({type:'number',adoptItemId:true,groupable:true}),disabledTip);
});
test('supported grouping remains enabled and has no unsupported tooltip',()=>{
 for(const type of ['number','date','status']){
  const button=groupButton({type,groupable:true});
  assert.ok(button);assert.doesNotMatch(button,/aria-disabled|data-mb109-tip/);
 }
});
