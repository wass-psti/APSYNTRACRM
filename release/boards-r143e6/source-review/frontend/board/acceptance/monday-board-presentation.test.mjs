import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { boardTable } from '../presentation/presentation.js';
import { BOARD_WINDOW_ROW_HEIGHT, resetBoardWindows } from '../presentation/window.js';
const root = new URL('../presentation/', import.meta.url);
const columns=[{key:'record',title:'Type of log'},{key:'status',title:'Working Status'},
  {key:'col:date',title:'Date & Time'}, {key:'col:department',title:'Department'}];
const selected=new Set(['row-a']);
const rows=[
 {itemId:'row-a',search:'regular row',cells:{record:'<button>System Time Log</button>',status:'<span class="status done">Completed</span>','col:date':'Jan 2, 2025','col:department':'Accounting'}},
 {itemId:'row-b',search:'regular two',cells:{record:'Regular log',status:'Active','col:date':'Jan 3, 2025','col:department':'Engineering'}},
];
const render=()=>boardTable({columns,rows,groupId:'group-abc',selection:{enabled:true,selected},
  addColumn:true,layout:{widths:{record:290,status:190,'col:date':210,'col:department':175}},
  footer:'<form data-inline-add-row="group-abc">Add item</form>',
  summaries:{record:'2 records',status:'', 'col:date':'', 'col:department':''}});
test('visual checkbox lane keeps first-column DOM contract and signed row IDs',()=>{
  resetBoardWindows();
  const html=render();
  assert.match(html,/data-mb-selection="true"/);
  assert.equal((html.match(/<th scope="col"/g)||[]).length,5);
  assert.match(html,/data-board-select-item="row-a"/);
  assert.match(html,/data-board-select-all="group-abc"/);
  assert.match(html,/class="board-row-selected" aria-selected="true"/);
  assert.match(html,/data-column-key="col:department"/);
  assert.match(html,/colspan="5"/);
  assert.match(html,/data-action="board-column-context"/);
  assert.match(html,/data-action="board-add-column"/);
});
test('virtual scroll spacers retain tested source row height and correct colspan',()=>{
  resetBoardWindows();
  assert.equal(BOARD_WINDOW_ROW_HEIGHT,36);
  const many=Array.from({length:200},(_,i)=>({itemId:`r${i}`,search:`r${i}`,
    cells:{record:`Row ${i}`,status:'Active','col:date':'2026-11-23','col:department':'HR'}}));
  const html=boardTable({columns,rows:many,groupId:'g-long',selection:{enabled:true,selected:new Set()},virtualize:true});
  assert.match(html,/data-board-virtual="true"/);
  assert.match(html,/class="board-virtual-spacer"[^>]*><td colspan="4"/);
});
test('same-origin stylesheet is bundled with presentation',()=>{
  const css=readFileSync(fileURLToPath(new URL('monday-board.css',root)),'utf8');
  assert.match(css,/\.board-customize-toolbar/);
  assert.match(css,/\.board-group-scroll/);
  assert.match(css,/\.board-draggable-tabs/);
  assert.match(css,/\.board-select-all/);
  assert.match(css,/data-aps-monday-theme="dark"/);
});
