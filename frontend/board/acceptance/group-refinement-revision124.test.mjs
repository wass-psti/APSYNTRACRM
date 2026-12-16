import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateGroupMenuPlacement,calculateActionMenuPlacement} from '../../foreground-overlay.js';
const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../presentation/monday-board.css',import.meta.url),'utf8');
const action=readFileSync(new URL('../../action-menu-experience.js',import.meta.url),'utf8');
const viewport={width:1908,height:900};
const anchor={left:289,right:313,top:34,bottom:58};
const menu={width:264,height:580};
test('group menu opens directly at the right and can display all rows',()=>{
 const p=calculateGroupMenuPlacement(anchor,menu,viewport);assert.equal(p.left,313);assert.equal(p.top,34);assert.equal(p.maxHeight,880);assert.equal(p.placement,'group-side');
});
test('group menu flips horizontally and clamps vertically, scrolling only when needed',()=>{
 const p=calculateGroupMenuPlacement({left:950,right:974,top:610,bottom:634},menu,{width:1000,height:650});assert.equal(p.left,686);assert.equal(p.top,60);assert.equal(p.maxHeight,630);
 const short=calculateGroupMenuPlacement(anchor,menu,{width:390,height:400});assert.equal(short.left,25);assert.equal(short.top,10);assert.equal(short.maxHeight,380);
});
test('generic action menu placement remains bottom-end, special mode scoped to group menu',()=>{
 assert.equal(calculateActionMenuPlacement(anchor,menu,viewport).placement,'bottom-end');assert.match(action,/groupSide:details.classList.contains\('mb123-group-menu'\)/);
});
test('ordinary rename markup retains the chevron, color swatch and count, without visible action buttons',()=>{
 const markup=app.slice(app.indexOf(' if(editing&&ordinaryHeading)'),app.indexOf(' if(editing)return'));
 assert.match(markup,/boardGroupChevron\(collapsed\)/);assert.match(markup,/mb124-group-color/);assert.match(markup,/groupCountLabel/);assert.match(markup,/data-mb124-inline-rename/);assert.doesNotMatch(markup,/>Save<|>Cancel</);
});
test('rename commit routes through original authorized CAS and Escape retains cancellation',()=>{
 assert.match(app,/async function commitOrdinaryGroupTitle[\s\S]*?await saveGroupInline\(form\)/);assert.match(app,/focusout[\s\S]*?void commitOrdinaryGroupTitle\(form\)/);
 const writer=app.slice(app.indexOf('async function saveGroupInline'),app.indexOf('async function commitOrdinaryGroupTitle'));assert.match(writer,/db\.allowed\(boardId,'edit'\)/);assert.match(writer,/db\.updateGroupCas\(boardId,original,title\)/);assert.match(app,/if\(state.groupEditId&&!state.groupEditBusy\)\{state.groupEditId=null;render\(\);\}/);
});
test('group menu and editor styles target ordinary groups',()=>{
 assert.match(css,/mb124-group-form input\[name="title"\].*color:var\(--mb-group-current\)/);assert.match(css,/mb123-group-menu\[open\] > summary\{background:color-mix/);assert.match(css,/mb123-group-options\{display:flex!important;flex-direction:column!important/);
});
