import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderColumnHeaderMenu} from '../presentation/column-header-menu.js';
import {readFileSync} from 'node:fs';
const render=(opts={})=>renderColumnHeaderMenu({name:'Work Request ID',type:'item_id',editableCustom:true,...opts});
test('Item ID conversion submenu appears after Add column to the right and before extensions',()=>{
 const html=render();assert.match(html,/Add column to the right[\s\S]*?data-mb109-sub="change-type"[\s\S]*?Change column type[\s\S]*?Column extensions/);
 assert.match(html,/data-mb109-menu="change-type" hidden/);
 assert.match(html,/Change <strong>Work Request ID<\/strong> column to:/);
 const options=[...html.matchAll(/data-mb116-type="([^"]+)" aria-disabled="true"/g)].map(m=>m[1]);assert.deepEqual(options,['text','long_text','number']);
 assert.equal((html.match(/class="mb116-type-icon"/g)||[]).length,3);
});
test('pending imported Item ID gets same submenu; ordinary column types stay unchanged',()=>{
 assert.match(render({type:'number',adoptItemId:true}),/data-mb109-sub="change-type"/);
 for(const type of ['number','formula','text'])assert.doesNotMatch(render({type}),/data-mb109-sub="change-type"|data-mb116-type/);
});
test('conversion is fail closed with permission and preservation tooltips, not a mutation action',()=>{
 for(const editableCustom of [true,false]){
 const html=render({editableCustom});const sub=html.split('data-mb109-menu="change-type"')[1];
 assert.doesNotMatch(sub,/data-mb109-action|data-board-quick-type/);
 assert.equal((sub.match(/aria-disabled="true"/g)||[]).length,3);
 assert.match(sub,editableCustom?/Conversion is unavailable until Item ID preservation is supported\./:/You do not have permission/);
 }
 const sql=readFileSync(new URL('../../../supabase/migration-candidates/20261130150000_cp_board_item_id_v1.sql',import.meta.url),'utf8');assert.match(sql,/Item ID type cannot be converted/);
});
test('column name in heading is escaped',()=>{assert.match(render({name:'<img src=x>'}),/Change <strong>&lt;img src=x&gt;<\/strong> column to:/);assert.doesNotMatch(render({name:'<img src=x>'}),/<img src=x>/);});
