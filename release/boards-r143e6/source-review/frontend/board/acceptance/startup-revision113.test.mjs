import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as menu from '../presentation/column-header-menu.js';
import {boardTable} from '../presentation/presentation.js';
test('board presentation links with all column header exports',()=>{
 for(const name of ['headerSortIcon','renderColumnHeaderSort','renderColumnHeaderMenu','installColumnHeaderMenu']) assert.equal(typeof menu[name],'function',name);
 assert.equal(typeof boardTable,'function');
 assert.match(menu.renderColumnHeaderSort('record','asc'),/data-mb109-sort="clear"/);
});
test('formula preview preserves permission gating and original menu action contract',()=>{
 const html=menu.renderColumnHeaderMenu({name:'Working hours',type:'formula',editableCustom:true});
 assert.match(html,/data-mb109-action="configure"><svg[^>]*><circle cx="12" cy="12" r="8.25"/);
 assert.match(menu.renderColumnHeaderMenu({type:'formula',editableCustom:false}),/data-mb109-action="configure" aria-disabled="true"/);
 const board=readFileSync(new URL('../presentation/board-options.js',import.meta.url),'utf8');
 const gear=board.match(/settings:'([^']+)'/)[1];
 assert.ok(html.includes(gear));
});
