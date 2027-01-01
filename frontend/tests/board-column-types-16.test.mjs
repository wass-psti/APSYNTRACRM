/** CP-BOARD-COLUMN-TYPES-16: Checkbox, Doc, Connect boards and Formula columns. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FUNCTIONS,evaluateFormula,formulaTree,parseFormula,resolveColumn,showFormula,storeFormula} from '../board/columns/formula.js';
import {boardValues,clearConnected,derivedValue,formulaValue,linkedRows,setConnected} from '../board/columns/derived-values.js';
import {BoardDocImages,listConnectRows,loadBoardDoc,normalizeConnected,removeBoardDoc,saveBoardDoc} from '../board/collaboration/board-docs.js';
import {checkboxCellMarkup,connectCellMarkup,docCellMarkup,formulaCellMarkup} from '../board/presentation/column-types.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const NOW=Date.UTC(2027,0,1,9,30);
const run=(text,cells={})=>{const {tree,error}=formulaTree(text);if(error)return {error};return evaluateFormula(tree,name=>cells[name]??null,NOW);};

test('formulas: numbers, text, conditions and dates',()=>{
 const cases=[['2+3*4',14],['(2+3)*4',20],['-2^2',-4],['10/4',2.5],['0.1+0.2',0.3],['SUM(1,2,3)',6],['multiply(3,4)',12],['ROUND(2.345,2)',2.35],['ROUND(-2.5)',-3],['MOD(-1,3)',2],['MAX(4,9,1)',9],['AVERAGE(2,4)',3],
  ['"a"&"b"','ab'],['CONCATENATE("No. ",5)','No. 5'],['UPPER("ab")','AB'],['LEFT("roof",2)','ro'],['LEN("four")',4],['TEXT(1234.5,"#,##0.00")','1,234.50'],
  ['IF(3>2,"Yes","No")','Yes'],['IF(AND(1=1,2=3),"a","b")','b'],['SWITCH("B","A",1,"B",2,3)',2],
  ['YEAR(TODAY())',2027],['DAYS("2027-01-31","2027-01-01")',30],['WORKDAYS("2027-01-08","2027-01-01")',6],['FORMAT_DATE(ADD_DAYS("2027-01-30",3),"YYYY-MM-DD")','2027-02-02'],['FORMAT_DATE(ADD_MONTHS("2027-01-31",1),"YYYY-MM-DD")','2027-02-28']];
 for(const [text,want] of cases)assert.deepEqual(run(text),want,text);
 assert.equal(run('{price}*{qty}',{price:200,qty:3}),600);
 assert.equal(run('{price}*{qty}',{price:200}),0,'an empty number counts as 0');
 for(const [name,entry] of Object.entries(FUNCTIONS))assert.ok(entry.group&&entry.help!=='',name);
});
test('formulas: a mistake is explained, and nothing else runs',()=>{
 for(const text of ['1/0','SUM(','NOPE(1)','constructor(1)','__proto__','IF(1)','1 2','"open','{a','alert(1)'])assert.match(String(run(text).error),/\S/,text);
 assert.match(run('1/0').error,/divided by zero/);
 assert.ok(run('('.repeat(3000)+'1').error,'deep nesting stops');assert.ok(run('REPT("x",9999999)')?.error!==undefined||run('REPT("x",9999999)').length<100000,'a text cannot grow without end');
 assert.doesNotMatch(read('frontend/board/columns/formula.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm,''),/\beval\(|new Function|innerHTML/);
});
test('formulas keep working when a column is renamed',()=>{
 const columns=[{ref:id(1),name:'Price',type:'number'},{ref:id(2),name:'Plan',type:'timeline'}],stored=storeFormula('{price} * DAYS({Plan#End},{Plan#Start}) & "{Price}"',columns);
 assert.ok(stored.formula.includes('{'+id(1)+'}')&&stored.formula.includes('{'+id(2)+'#'));assert.equal(stored.refs[id(1)],'Price');
 assert.match(showFormula(stored,[{...columns[0],name:'Unit price'},columns[1]]),/\{Unit price\} \* DAYS\(\{Plan#End\}/);
 assert.throws(()=>storeFormula('{Gone}',columns),/Gone/);
 assert.equal(resolveColumn(id(1),stored,[{ref:id(9),name:'Price'}])?.ref,id(9),'a copied board finds its own column by name');
});

const detail=(rest={})=>({board:{id:id(50)},members:[{user_id:id(60),display_name:'Ann Cruz'}],items:[{id:id(1),title:'Roof',status:'todo'},{id:id(2),title:'Wall',status:'done'}],
 columns:[{id:id(10),name:'Price',data_type:'number',config:{}},{id:id(11),name:'Total',data_type:'formula',config:{formula:'{'+id(10)+'}*2',refs:{[id(10)]:'Price'}}},{id:id(12),name:'Loop',data_type:'formula',config:{formula:'{'+id(12)+'}+1',refs:{}}},{id:id(13),name:'Other board',data_type:'connect',config:{}}],
 values:[{item_id:id(1),column_id:id(10),value:150}],...rest});
test('results and linked rows are values like any other',()=>{
 clearConnected();const d=detail(),value=(row,column)=>boardValues(d).find(v=>v.item_id===row&&v.column_id===column)?.value;
 assert.equal(value(id(1),id(11)),300);assert.equal(value(id(2),id(11)),0);assert.match(value(id(1),id(12)).error,/own result/);
 assert.equal(boardValues(d),boardValues(d),'the same board is worked out once');assert.equal(value(id(1),id(13)),undefined);
 const links=normalizeConnected({boardId:id(50),columns:[{columnId:id(13),boardId:id(51),boardName:'Crew'}],links:[[id(13),id(1),id(70),id(51),'Ben'],[id(13),id(1),id(71),id(51),null]]},id(50));
 setConnected(id(50),links);assert.deepEqual(value(id(1),id(13)).map(r=>r.name),['Ben',null]);assert.equal(linkedRows(d,id(2),id(13)),null);
 assert.equal(derivedValue(d,d.items[0],id(11)),300);assert.equal(derivedValue(d,d.items[0],id(10)),undefined);
 assert.equal(formulaValue(d,d.items[1],{id:id(99),config:{formula:'{record}&" "&{status}'}}),'Wall done');
 const plain=detail({columns:[detail().columns[0]]});assert.equal(boardValues(plain),plain.values,'boards without these columns are untouched');clearConnected();
});

test('answers of the server are checked before use',async()=>{
 const api=answer=>({rpc:async()=>answer}),doc={id:id(5),title:'Plan',content:{type:'doc',content:[]},images:{},revision:2,updatedAt:'2027-01-01T00:00:00Z',updatedBy:'Ann'},base={boardId:id(1),itemId:id(2),columnId:id(3),canEdit:true};
 assert.equal((await loadBoardDoc(api({...base,doc}),id(1),id(2),id(3))).doc.revision,2);assert.equal((await loadBoardDoc(api({...base,doc:null}),id(1),id(2),id(3))).doc,null);
 for(const wrong of [{...base,boardId:id(9),doc},{...base,doc:{...doc,revision:0}},{...base,doc:{...doc,images:{[id(7)]:'https://evil.example/x'}}},{...base,canEdit:'yes',doc}])await assert.rejects(loadBoardDoc(api(wrong),id(1),id(2),id(3)),/verified/);
 const save={id:id(5),revision:2,title:'Plan',content:doc.content,images:{}};assert.equal((await saveBoardDoc(api({docId:id(5),revision:3,title:'Plan'}),id(1),id(2),id(3),save)).revision,3);await assert.rejects(saveBoardDoc(api({docId:id(5),revision:5,title:'Plan'}),id(1),id(2),id(3),save));
 assert.deepEqual(await removeBoardDoc(api({docId:id(5),removed:true,paths:[id(1)+'/a',id(9)+'/b']}),id(1),id(2),id(3),id(5)),[id(1)+'/a'],'only files of this board');
 const missing=Object.assign(new Error('Could not find the function'),{code:'PGRST202'});
 await assert.rejects(listConnectRows({rpc:async()=>{throw missing;}},id(1),id(3)),/database update first/);await assert.rejects(listConnectRows({rpc:async()=>{throw new Error('offline');}},id(1),id(3)),/offline/);
 assert.throws(()=>normalizeConnected({boardId:id(1),columns:[],links:[[id(3),id(2),id(4),id(5),'x']]},id(1)));
 await assert.rejects(BoardDocImages.prototype.upload.call({boardId:id(1),itemId:id(2)},id(3),id(4),{type:'image/svg+xml',size:9}),/PNG/);
});

test('cells: a green check without a box, and names stay text',()=>{
 assert.match(checkboxCellMarkup(true),/is-checked.*aria-label="Checked".*<svg/s);assert.doesNotMatch(checkboxCellMarkup(false),/<svg/);assert.doesNotMatch(checkboxCellMarkup(true),/input|Yes/);
 for(const html of [docCellMarkup({doc:id(1),title:'<b>x'},id(2)),connectCellMarkup([{id:id(1),boardId:id(2),name:'<b>x'}],id(3)),formulaCellMarkup('<b>x',{},id(4)),formulaCellMarkup({error:'<b>x'},{},id(4))])assert.ok(!html.includes('<b>')&&html.includes('&lt;b&gt;')&&!/style=/.test(html));
 assert.match(connectCellMarkup([{id:id(1),boardId:id(2),name:null}],id(3)),/No access/);assert.match(formulaCellMarkup(1234.5,{unit:{symbol:'₱',position:'left'},decimals:'2'},id(4)),/₱1,234\.50/);
});
test('the picker lists the types as agreed',()=>{
 const app=read('frontend/app.js'),list=name=>[...app.match(new RegExp('const '+name+'=\\[([^\\]]*)\\]'))[1].matchAll(/'([a-z_]+)'/g)].map(m=>m[1]);
 assert.deepEqual(list('BOARD_PICKER_ESSENTIALS'),['status','dropdown','text','date','people','number']);
 assert.deepEqual(list('BOARD_PICKER_SUPER_USEFUL'),['files','timeline','doc','checkbox','connect','formula']);
 assert.deepEqual(list('BOARD_PICKER_MORE').slice(0,3),['long_text','email','url']);
});
test('a settings panel keeps its place while the board is drawn again',()=>{
 const app=read('frontend/app.js'),panel=read('frontend/board/presentation/number-settings.js');
 assert.match(app,/closeEssentialPicker\(\);holdNumberSettings\(\);/);assert.match(app,/column\.config=cellColumn\(state\.board,key\)\?\.config\|\|config;/);assert.doesNotMatch(app,/anchor=boardColumnMenuTrigger[;,]/);
 assert.match(panel,/if \(!error && !timer\) void commit\(\);/);
});
test('the database update is registered and its calls are known to the app',()=>{
 const name='20270101120000_cp_board_column_types_16.sql',sql=read('supabase/migrations/'+name),data=read('frontend/data.js');
 assert.ok(read('supabase/migration-source-manifest.json').includes(name));assert.ok(read('scripts/run-stage-g-m45-migration-replay.mjs').includes('20270101120000'));
 const calls=[...new Set([...sql.matchAll(/create or replace function public\.(wm_board_(?:doc|connect)_\w+)/gi)].map(m=>m[1]))].filter(n=>data.includes(n));
 assert.deepEqual(calls.sort(),['wm_board_connect_boards_v1','wm_board_connect_items_v1','wm_board_connect_read_v1','wm_board_connect_set_v1','wm_board_connect_setup_v1','wm_board_doc_read_v1','wm_board_doc_remove_v1','wm_board_doc_save_v1']);
 for(const table of ['wm_board_docs_v1','wm_board_connections_v1','wm_board_connected_items_v1'])assert.match(sql,new RegExp('revoke all on[^;]*'+table,'i'));
});
