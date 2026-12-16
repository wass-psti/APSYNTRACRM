import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderInlineCellEditor} from '../board/inline/inline-items.js';
const item={id:'33333333-3333-4333-8333-333333333333',title:'<Test & title>'};
const detail={columns:[],items:[item]};
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../board/presentation/monday-board.css',import.meta.url),'utf8');
test('ordinary title uses native flat single-field editor and escapes value',()=>{
 const html=renderInlineCellEditor({item,key:'record',detail,flatTitle:true});
 assert.match(html,/data-r137-title-edit data-aps-input-native/);
 assert.match(html,/data-column-key="record"/);
 assert.match(html,/maxlength="240" required/);
 assert.match(html,/value="&lt;Test &amp; title&gt;"/);
 assert.doesNotMatch(html,/board-inline-controls|<button|<Test/);
});
test('legacy editors remain unchanged outside the scoped title editor',()=>{
 assert.match(renderInlineCellEditor({item,key:'record',detail}),/board-inline-controls/);
 assert.doesNotMatch(renderInlineCellEditor({item,key:'status',detail,flatTitle:true}),/data-r137-title-edit/);
});
test('edit remains on existing signed CAS and keyboard/blur paths',()=>{
 assert.match(app,/flatTitle:enhancedBoardSearch\(\)/);
 assert.match(app,/titleForm\.requestSubmit\(\)/);
 assert.match(app,/event\.key==='Escape'[\s\S]{0,220}state\.inlineCell=null/);
 assert.match(app,/await db\.setBoardCellCas\(item\.id,col\.id,value,stateCell\.expected\)/);
 assert.match(app,/if\(flatHeader\)\{input\.setAttribute\('data-r137-header-edit'/);
});
test('editors fill cell and preserve checkbox and updates lanes',()=>{
 assert.match(css,/\.r137-title-form\{position:absolute!important;inset:0 56px 0 32px!important/);
 assert.match(css,/\[data-r137-header-edit\]\{position:absolute!important;inset:0!important/);
 assert.match(css,/\.board-frozen-column \[data-r137-header-edit\]\{left:32px!important;width:calc\(100% - 32px\)/);
});
