import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groupRowsWithinTable,projectGroups,renderGroupPanel} from '../presentation/toolbar-group-by.js';
import {boardTable} from '../presentation/presentation.js';
const col={key:'col:days',title:'No. of Days',type:'number',groupType:'number'};
const rows=[['a','g1',null],['b','g1',2],['c','g1',1],['d','g2',2],['e','g1',1],['f','g2',1],['g','g1',0]].map(([id,group_id,days])=>({id,group_id,days,title:'Item '+id}));
const index=new Map(rows.map(r=>[r.id,new Map([[col.key,{raw:r.days,display:r.days==null?'':String(r.days)}],['record',{raw:r.title,display:r.title}]])]));
const args={detail:{},index,column:col};
const within=(id,direction='asc')=>groupRowsWithinTable({...args,rows:rows.filter(r=>r.group_id===id),direction});
test('column grouping clusters equal values, retains zero and puts blanks last, with stable ties',()=>{
 assert.deepEqual(within('g1').map(r=>r.id),['g','c','e','b','a']);
 assert.deepEqual(within('g1','desc').map(r=>r.id),['b','c','e','g','a']);
});
test('original group membership and cell identity are preserved without mutating source records',()=>{
 const before=JSON.stringify(rows);assert.deepEqual(within('g2').map(r=>r.id),['f','d']);
 for(const id of ['g1','g2'])for(const r of within(id)){assert.equal(r.group_id,id);assert.equal(r,rows.find(x=>x.id===r.id));}
 assert.equal(JSON.stringify(rows),before);
});
test('only filtered and loaded rows are clustered, no empty synthetic buckets',()=>{
 const input=[rows[0],rows[2]];assert.deepEqual(groupRowsWithinTable({...args,rows:input}).map(r=>r.id),['c','a']);
 assert.deepEqual(groupRowsWithinTable({...args,rows:[]}),[]);
});
test('normal table retains original group ID, complete row cells, columns, info icon and controls',()=>{
 const html=boardTable({columns:[{key:'record',title:'Item'},{...col,description:'Duration in days'}],rows:within('g1').map(r=>({itemId:r.id,cells:{record:r.title,[col.key]:r.days==null?'':String(r.days)}})),groupId:'g1',selection:{enabled:true,selected:new Set()},footer:'Add item',virtualize:false});
 assert.match(html,/data-group-id="g1"/);assert.match(html,/data-board-select-item="c"/);assert.match(html,/data-action="board-column-context"/);assert.match(html,/Duration in days/);assert.match(html,/Add item/);assert.ok(html.indexOf('Item c')<html.indexOf('Item b'));assert.doesNotMatch(html,/mb80-bucket|Temporary grouped view/);
});
test('toolbar-wide grouping still creates value buckets across original groups',()=>{
 const groups=projectGroups({...args,allRows:rows,rows});assert.deepEqual(groups.find(g=>g.label==='1').rows.map(r=>r.id),['c','e','f']);
});
test('column scope disables empty synthetic groups and keeps clear and direction controls',()=>{
 const html=renderGroupPanel([col],{key:col.key,direction:'asc',scope:'column',showEmpty:false});assert.match(html,/data-mb80-empty\s+disabled/);assert.match(html,/Lowest to highest/);assert.match(html,/data-mb80-clear\s*>/);assert.match(html,/within their original tables/);
});
test('host separates the header action from toolbar projection and restores normal rendering',()=>{
 const src=readFileSync(new URL('../../app.js',import.meta.url),'utf8');assert.match(src,/action==='group'.*scope:'column'/);assert.match(src,/Object\.hasOwn\(patch,'key'\)\?\{scope:'board'\}/);assert.match(src,/const projectedGroups=boardWideGrouping\?projectGroups/);assert.match(src,/\$\{boardWideGrouping\?renderGroupedProjection/);assert.match(src,/if\(groupingWithinTables\)\{[\s\S]*?groupRowsWithinTable[\s\S]*?groupedItems\.set\(id,cluster\(rows\)\)/);assert.match(src,/if\(enhancedSearch&&!boardWideGrouping\)\{layout\.pinThrough/);
});
