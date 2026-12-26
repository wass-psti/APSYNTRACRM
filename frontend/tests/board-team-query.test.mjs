import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createTeamBoardQuery,teamBoardQueryFields} from '../board/presentation/team-board-query.js';

const fixture={
 columns:[
  {id:'amount',data_type:'number'},
  {id:'hidden',data_type:'text'},
  {id:'attachment',data_type:'file'},
  {id:'owner2',data_type:'people'}
 ],
 members:[{user_id:'signed-member',display_name:'Fixture member'}],
 items:[
  {id:'a',title:'Alpha',status:'Queued',assignee_id:'signed-member',due_date:'2026-12-08'},
  {id:'b',title:'Bravo',status:'Done'},
  {id:'c',title:'Charlie',status:'Done'},
  {id:'d',title:'Delta',status:'Done'}
 ],
 values:[
  {item_id:'a',column_id:'amount',value:10},
  {item_id:'b',column_id:'amount',value:2},
  {item_id:'d',column_id:'amount',value:10},
  {item_id:'a',column_id:'hidden',value:'hidden-value'},
  {item_id:'a',column_id:'attachment',value:'private/opaque/object.pdf'},
  {item_id:'a',column_id:'owner2',value:'signed-member'},
  {item_id:'a',column_id:'unrendered',value:'unrendered-value'}
 ]
};
const columns=['record','status','due','owner','col:amount','col:hidden','col:attachment','col:owner2','actions']
 .map(key=>({key,title:key}));
const fields=teamBoardQueryFields(fixture,columns,{hidden:['col:hidden']});

test('team board search uses displayed loaded fields, not hidden fields or object paths',()=>{
 assert.deepEqual(fields.map(field=>field.key),['record','status','due','owner','col:amount','col:owner2']);
 const query=createTeamBoardQuery(fixture,fields);
 const text=query.searchText(fixture.items[0]);
 for(const value of ['Alpha','Queued','2026-12-08','Fixture member','10'])assert.ok(text.includes(value));
 assert.doesNotMatch(text,/hidden-value|unrendered-value|object\.pdf|signed-member/);
 assert.equal(query.searchText(fixture.items[0],'col:amount'),'10');
 assert.equal(query.searchText(fixture.items[1],'col:amount'),'2');
 assert.equal(query.searchText(fixture.items[2],'col:amount'),'');
});

test('field sort is numeric, stable for ties, non-mutating and leaves blanks last',()=>{
 const query=createTeamBoardQuery(fixture,fields);
 const ids=rows=>rows.map(row=>row.id);
 assert.deepEqual(ids(query.sort(fixture.items,'col:amount','asc')),['b','a','d','c']);
 assert.deepEqual(ids(query.sort(fixture.items,'col:amount','desc')),['a','d','b','c']);
 assert.equal(query.sort(fixture.items,'col:hidden','desc'),fixture.items);
 assert.deepEqual(ids(fixture.items),['a','b','c','d']);
});

test('ordinary-board query options are reset when signed board scope changes',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/boardViewFilterScope=viewFilterScope;\s*state\.boardItemSearch='';\s*Object.assign\(teamBoardQueryView,\{searchField:'',sortField:'',sortDirection:'asc',groupField:'',searchSecond:''[^}]*\}\)/);
 assert.match(app,/boardSearchKeys=null;boardSortKey='';boardSortDirection='asc';boardSortRules=\[\]/);
 assert.match(app,/const searchable=enhancedSearch\?searchColumns\(state.board,columns\):\[\]/);
});

test('Group by creates only a temporary projection of loaded data',()=>{
 const rows=fixture.items.map((row,i)=>({...row,group_id:i%2?'saved-B':'saved-A'}));
 const original=rows.map(row=>row.group_id);
 const query=createTeamBoardQuery({...fixture,items:rows},fields);
 const groups=query.group(rows,'status');
 assert.deepEqual(groups.map(group=>[group.title,group.rows.map(row=>row.id)]),[
  ['Done',['b','c','d']],['Queued',['a']]
 ]);
 assert.deepEqual(rows.map(row=>row.group_id),original);
 assert.equal(query.group(rows,'col:hidden'),null);
});

test('search limits temporary group headings and counts before rendering',()=>{
 const query=createTeamBoardQuery(fixture,fields);
 const filtered=query.filter(fixture.items,'col:amount',' 10 ');
 assert.deepEqual(query.group(filtered,'status').map(g=>[g.title,g.rows.map(r=>r.id)]),[
  ['Done',['d']],['Queued',['a']]
 ]);
 assert.deepEqual(query.group(query.filter(fixture.items,'record','no matching item'),'status'),[]);
 assert.equal(query.filter(fixture.items,'record',' '),fixture.items);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/rows:\[\.\.\.groupedItems.values\(\)\].flat\(\).concat\(ungroupedItems\)/);
 assert.match(app,/if\(enhancedBoardSearch\(\)\)\{scheduleBoardSearchProjection\(event.target/);
 assert.match(app,/const caret=input.selectionStart;\s*render\(\);restoreBoardSearch\(\{caret\}\)/);
});

test('ordinary Board uses the ZIP toolbar renderers and delegates interactive controls',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 for(const name of ['renderColumnSearch','renderSortPanel','renderFilterPanel','renderGroupPanel','ordinaryBoardColumnMenu','installFilterMenu','installGroupingPanel','installSortDropdowns']){
  assert.match(app,new RegExp(name+'\\('));
 }
 assert.match(app,/teamDesign\?searchColumns|enhancedSearch\?searchColumns/);
});

test('multi-field search, two-rule AND/OR and secondary stable sorting are limited to visible fields',()=>{
 const query=createTeamBoardQuery(fixture,fields);
 const ids=rows=>rows.map(row=>row.id);
 assert.match(query.searchText(fixture.items[0],['record','status']),/Alpha.*Queued/);
 assert.doesNotMatch(query.searchText(fixture.items[0],['record','col:hidden']),/hidden-value/);
 const rules=[{field:'status',operator:'equals',value:'Done'},{field:'col:amount',operator:'empty',value:''}];
 assert.deepEqual(ids(query.rules(fixture.items,rules)),['c']);
 assert.deepEqual(ids(query.rules(fixture.items,rules,'any')),['b','c','d']);
 assert.equal(query.rules(fixture.items,[{field:'col:hidden',operator:'equals',value:'hidden-value'}]),fixture.items);
 assert.deepEqual(ids(query.sort(fixture.items,'col:amount','asc','record','desc')),['b','d','a','c']);
});
