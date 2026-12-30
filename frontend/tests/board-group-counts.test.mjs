import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardGroupArchiveSuffix,boardGroupCountLabel} from '../board/presentation/group-counts.js';

test('group archive suffix formats authoritative active and archived counts',()=>{
 assert.equal(boardGroupArchiveSuffix(12,3),' · 12 active · 3 archived');
 assert.equal(boardGroupArchiveSuffix(0,2),' · 0 active · 2 archived');
});

test('group archive suffix preserves archived count when active count is unavailable',()=>{
 assert.equal(boardGroupArchiveSuffix(null,2),' · 2 archived');
 assert.equal(boardGroupArchiveSuffix(undefined,2),' · 2 archived');
 assert.equal(boardGroupArchiveSuffix(-1,2),' · 2 archived');
});

test('group archive suffix omits absent or invalid archive totals',()=>{
 assert.equal(boardGroupArchiveSuffix(12,0),'');
 assert.equal(boardGroupArchiveSuffix(12,null),'');
 assert.equal(boardGroupArchiveSuffix(12,1.5),'');
});

test('board heading delegates archive formatting to the null-safe formatter',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/boardGroupArchiveSuffix\(activeCount,archivedCount\)/);
 assert.doesNotMatch(source,/activeCount\.toLocaleString\('en-US'\)/);
});

test('ordinary group labels use verified terminology and signed totals',()=>{
 assert.equal(boardGroupCountLabel({count:1,persistedCount:1,label:'Purchase Orders'}),'1 Purchase Order');
 assert.equal(boardGroupCountLabel({count:42,persistedCount:1200,label:'Purchase Order'}),'Showing 42 of 1,200 Purchase Orders');
 assert.equal(boardGroupCountLabel({count:3,label:'Company',partial:true}),'3 Companies shown');
 assert.equal(boardGroupCountLabel({count:1,label:'People'}),'1 Person');
 // CP-BOARD-ROWS-01: an empty group reads like Monday's "No Board names".
 assert.equal(boardGroupCountLabel({count:0,label:'Status'}),'No Statuses');
 assert.equal(boardGroupCountLabel({count:0,label:'Board name'}),'No Board names');
 assert.equal(boardGroupCountLabel({count:0,label:'Item',partial:true}),'0 Items shown');
 assert.equal(boardGroupCountLabel({count:2,label:'Request',persistedCount:1}),'2 Requests shown');
 assert.equal(boardGroupCountLabel({count:2,archiveSuffix:' · 1 archived'}),'2 Items · 1 archived');
});

test('ordinary count rendering uses verified board labels and leaves managed views alone',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/showOrdinaryCounts=.*state\.tab==='items'&&!isStandaloneApplicationBoard\(board\)&&\s*!isProtectedBoard\(board\)&&!moduleByBoardName\(board\.name\)/);
 assert.match(source,/label:state\.boardUi\?\.status==='VERIFIED_READ'\?state\.boardUi\.primaryLabel:'Item'/);
 assert.match(source,/'<small>'\+e\(groupCountLabel\)\+'<\/small>'/);
});
