import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderColumnHeaderMenu} from '../presentation/column-header-menu.js';
import {itemIdCandidate,renderItemIdSettings} from '../columns/item-id.js';
const menu=opts=>renderColumnHeaderMenu({type:'number',editableCustom:true,groupable:true,hideable:true,...opts});
test('imported ID candidate has one customization entry, routed to explicit adoption',()=>{
 const html=menu({adoptItemId:true});
 assert.equal((html.match(/Customize Item ID column/g)||[]).length,1);
 assert.doesNotMatch(html,/Customize Number column|Activate as Item ID|Hide column summary|Show column summary/);
 assert.match(html,/data-mb109-action="adopt-item-id"><svg[^>]*><path fill="currentColor"/);
 assert.match(html,/data-mb109-action="group" aria-disabled="true"/);
 assert.match(renderItemIdSettings('Item ID',undefined,{adopt:true}),/Existing positive unique integer IDs will be preserved/);
});
test('activated IDs keep their settings route and deletion guard',()=>{
 const html=menu({type:'item_id'});
 assert.match(html,/data-mb109-action="configure"><svg[^>]*><path fill="currentColor"/);
 assert.match(html,/Customize Item ID column/);
 assert.doesNotMatch(html,/adopt-item-id|column summary/);
 assert.match(html,/data-mb109-action="delete" aria-disabled="true"/);
});
test('ordinary numeric and formula columns retain existing menus',()=>{
 const html=menu({});assert.match(html,/Customize Number column/);assert.match(html,/Hide column summary/);assert.match(html,/data-mb109-action="group">/);assert.doesNotMatch(html,/adopt-item-id|Customize Item ID/);
 assert.match(menu({type:'formula'}),/Customize Formula column/);
 assert.equal(itemIdCandidate({name:'Exchange Rate',data_type:'number'}),false);
 assert.equal(itemIdCandidate({name:'Item ID (auto generated)',data_type:'number'}),true);
});
test('permission guard and unsupported description remain explicit',()=>{
 const html=menu({adoptItemId:true,editableCustom:false});assert.match(html,/data-mb109-action="adopt-item-id" aria-disabled="true"/);
 assert.match(html,/data-mb109-action="" aria-disabled="true"[^>]*><svg[^>]*><path d="M3 5h18M3 10h14M3 15h9"/);
});
test('host dispatch preserves signed adoption and prevents menu grouping and summaries',()=>{
 const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
 assert.match(app,/action==='adopt-item-id'&&adoptItemId/);
 assert.match(app,/openBoardItemIdSettings\(key,trigger,action==='adopt-item-id'\)/);
 assert.match(app,/saveItemId\(db,fresh,\{action:adopt\?'adopt':'settings'/);
 assert.match(app,/action==='group'&&groupable&&!adoptItemId&&type!=='item_id'/);
 assert.match(app,/action==='summary'&&hideable&&!adoptItemId&&type!=='item_id'/);
});
