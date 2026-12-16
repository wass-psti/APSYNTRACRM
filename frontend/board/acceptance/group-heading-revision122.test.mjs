import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardGroupItemTerm,boardGroupCountLabel,boardGroupChevron} from '../presentation/group-counts.js';

test('group counts respect board terminology and common singular/plural forms',()=>{
 for(const [label,one,many] of [['Item','Item','Items'],['Activities','Activity','Activities'],['Activity','Activity','Activities'],['Work request ids','Work request id','Work request ids'],['Work Request ID','Work Request ID','Work Request IDs'],['Employees','Employee','Employees'],['People','Person','People'],['Status','Status','Statuses'],['Clients','Client','Clients']]){
  assert.equal(boardGroupItemTerm(label,1),one);assert.equal(boardGroupItemTerm(label,14),many);
 }
 assert.equal(boardGroupCountLabel({count:118,persistedCount:118}),'118 Items');
 assert.equal(boardGroupCountLabel({count:117,label:'Work request ids'}),'117 Work request ids');
});
test('subitem suffix appears only for an explicitly supplied positive integer count',()=>{
 const args={count:14,persistedCount:14,label:'Activities'};
 assert.equal(boardGroupCountLabel({...args,subitemCount:5}),'14 Activities / 5 Subitems');
 assert.equal(boardGroupCountLabel({...args,subitemCount:1}),'14 Activities / 1 Subitem');
 for(const subitemCount of [null,0,-1,1.5,'5',undefined])assert.equal(boardGroupCountLabel({...args,subitemCount}),'14 Activities');
});
test('partial and archived counts retain qualified existing presentation',()=>{
 assert.equal(boardGroupCountLabel({count:2,partial:true,label:'Tasks'}),'2 Tasks shown');
 assert.equal(boardGroupCountLabel({count:2,persistedCount:14,label:'Tasks',archiveSuffix:' · 12 active · 2 archived'}),'Showing 2 of 14 Tasks · 12 active · 2 archived');
 assert.equal(boardGroupCountLabel({count:1,persistedCount:1,label:'Tasks'}),'1 Task');
});
test('group chevron is outlined and both directions are available',()=>{
 assert.match(boardGroupChevron(),/fill="none" stroke="currentColor"/);
 assert.match(boardGroupChevron(),/m3.5 6 4.5 4.5L12.5 6/);
 assert.match(boardGroupChevron(true),/m6 3.5 4.5 4.5L6 12.5/);
});
test('ordinary heading uses verified terminology and escapes user-provided label; retains existing toggle and menu',()=>{
 const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
 const heading=app.slice(app.indexOf('function groupHeading('),app.indexOf('function row01AcceptancePanel('));
 assert.match(heading,/ordinaryHeading=enhancedBoardSearch\(\)/);
 assert.match(heading,/state\.boardUi\?\.status==='VERIFIED_READ'\?state\.boardUi\.primaryLabel:'Item'/);
 assert.match(heading,/boardGroupChevron\(collapsed\)/);
 assert.match(heading,/e\(groupCountLabel\)/);
 assert.match(heading,/data-action="board-group-toggle"/);
 assert.match(heading,/board-group-actions/);
 assert.match(heading,/renderBoardCollapsedRollup/);
});
test('group action visibility is scoped, keyboard and touch accessible',()=>{
 const css=readFileSync(new URL('../presentation/monday-board.css',import.meta.url),'utf8');
 const rev=css.slice(css.indexOf('/* Revision 122'));
 assert.match(rev,/\.mb122-group-heading:not\(:hover\):not\(:focus-within\).*opacity:0!important/);
 assert.match(rev,/\.mb122-group-heading:is\(:hover,:focus-within\)/);
 assert.match(rev,/@media\(hover:none\)/);
});
