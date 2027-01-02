import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewFormulaImport,bindFormulaImport,previewFormulaImport} from '../board/import/import-formula-review.js';
import {formulaValue} from '../board/columns/derived-values.js';
import {showFormula} from '../board/columns/formula.js';

const uuid=n=>'aaaaaaaa-bbbb-4ccc-8ddd-'+String(n).padStart(12,'0');
const headers=['Item','Price','Quantity','Result','Note','Follow up'];
const types=['item','number','number','formula','skip','formula'];
const authoring=[
 {sourceIndex:3,action:'configure',expression:'MULTIPLY({Price}, {Quantity})'},
 {sourceIndex:5,action:'configure',expression:'{Result}+1'},
];
const review=()=>reviewFormulaImport({headers,types,authoring});
const actual=plan=>plan.physical.map((c,i)=>({id:uuid(i+100),name:c.name,
 data_type:c.type,position:c.position,config:{},visible:true,system_key:null}));
const recipes=(plan,columns=actual(plan))=>bindFormulaImport(plan,columns);

test('Formula is an explicit column recipe, never mapped into row writes',()=>{
 const plan=review();
 assert.deepEqual(plan.scalarTypes,['item','number','number','skip','skip','skip']);
 assert.deepEqual(plan.physical.map(c=>[c.sourceIndex,c.position,c.type]),
  [[1,0,'number'],[2,1,'number'],[3,2,'formula'],[5,3,'formula']]);
 assert.equal(plan.recipes[0].symbolic,'MULTIPLY({source-position-0}, {source-position-1})');
 assert.deepEqual(plan.recipes[0].references,['source-position-0','source-position-1']);
 assert.equal(plan.recipes[1].symbolic,'{source-position-2}+1');
 assert.doesNotMatch(JSON.stringify(plan),/00000000-0000-4000-8000/);
});

test('Native IDs bind by exact ordered source identity, not array order or spreadsheet position',()=>{
 const plan=review(),columns=actual(plan),result=recipes(plan,[...columns].reverse());
 assert.equal(result[0].columnId,columns[2].id);
 assert.equal(result[0].config.formula,'MULTIPLY({'+columns[0].id+'}, {'+columns[1].id+'})');
 assert.deepEqual(result[0].config.refs,{[columns[0].id]:'Price',[columns[1].id]:'Quantity'});
 assert.equal(result[1].config.formula,'{'+columns[2].id+'}+1');
 assert.deepEqual(result[1].config.refs,{[columns[2].id]:'Result'});
 assert.doesNotMatch(JSON.stringify(result),/00000000-0000-4000-8000/);
});

test('Exact preview reuses native derived values and ignores workbook calculated values',()=>{
 const plan=review(),cols=actual(plan),rows=[
  {title:'A',values:{Price:6,Quantity:7,Result:900,'Follow up':900}},
  {title:'B',values:{Price:4,Quantity:5,Result:-99}},
  {title:'C',values:{Price:1,Quantity:2}},
  {title:'Not sampled',values:{Price:50,Quantity:10}},
 ];
 const original=structuredClone(rows);
 const preview=previewFormulaImport(plan,cols,rows);
 assert.deepEqual(preview,[{sourceIndex:3,name:'Result',rows:[
  {title:'A',value:42},{title:'B',value:20},{title:'C',value:2}]},
  {sourceIndex:5,name:'Follow up',rows:[
   {title:'A',value:43},{title:'B',value:21},{title:'C',value:3}]}]);
 assert.deepEqual(rows,original);
 assert.deepEqual(cols.map(c=>c.config),[{},{},{},{}]);
 assert.doesNotMatch(JSON.stringify(preview),/00000000-0000-4000-8000/);
});

test('A bound formula keeps computing after the actual source column is renamed',()=>{
 const plan=review(),cols=actual(plan),bound=recipes(plan,cols);
 cols[2].config=bound[0].config;
 cols[0].name='Unit price';
 const item={id:uuid(1),title:'A'},detail={columns:cols,items:[item],values:[
  {item_id:item.id,column_id:cols[0].id,value:6},
  {item_id:item.id,column_id:cols[1].id,value:7},
 ]};
 assert.equal(formulaValue(detail,item,cols[2]),42);
 assert.equal(showFormula(cols[2].config,cols.map(c=>({ref:c.id,name:c.name}))),
  'MULTIPLY({Unit price}, {Quantity})');
 detail.values[0].value=3;
 assert.equal(formulaValue(detail,item,cols[2]),21);
});

test('Native grammar preserves optional equals, native timeline suffix and quoted literal braces',()=>{
 const plan=reviewFormulaImport({headers:['Record','Plan','Label'],
  types:['item','timeline','formula'],authoring:[{sourceIndex:2,action:'configure',
   expression:'= {Record} & " {Plan} " & DAYS({Plan#End}; {Plan#Start})'}]});
 const cols=actual(plan),result=recipes(plan,cols)[0];
 assert.equal(result.config.formula,'= {record} & " {Plan} " & DAYS({'+cols[0].id+'#end}; {'+cols[0].id+'#start})');
 assert.deepEqual(result.config.refs,{[cols[0].id]:'Plan'});
 const preview=previewFormulaImport(plan,cols,[{title:'Job',values:{
  Plan:{start:'2027-01-01',end:'2027-01-06'},Label:'Cached'}}]);
 assert.equal(preview[0].rows[0].value,'Job {Plan} 5');
});

test('Author-defined grammar errors and unreviewed references are reported before creation',()=>{
 for(const expression of ['=A2*B2','UNKNOWN(2)','{Unknown}+1','{Note}+1','{Result}+1','{Price#Bad}']){
  assert.throws(()=>reviewFormulaImport({headers,types,authoring:[
   {...authoring[0],expression},authoring[1]]}));
 }
 assert.throws(()=>reviewFormulaImport({headers:['Item','Price',' price ','Result'],
  types:['item','number','number','formula'],authoring:[{sourceIndex:3,action:'configure',expression:'{Price}'}]}),/unique/);
 assert.throws(()=>reviewFormulaImport({headers,types,authoring:[]}),/every Formula/);
 assert.throws(()=>reviewFormulaImport({headers,types,authoring:[authoring[0],authoring[0]]}),/every Formula/);
});

test('Literal alternatives remain scalar mappings, and blank Formula creation requires review',()=>{
 const literal=reviewFormulaImport({headers:['Item','Cached'],types:['item','number']});
 assert.deepEqual(literal.scalarTypes,['item','number']);assert.deepEqual(literal.recipes,[]);
 const text=reviewFormulaImport({headers:['Item','Cached'],types:['item','text']});
 assert.deepEqual(text.scalarTypes,['item','text']);
 const blank=reviewFormulaImport({headers:['Item','Cached'],types:['item','formula'],
  authoring:[{sourceIndex:1,action:'blank',reason:'No author-defined native recipe'}]});
 const cols=actual(blank);assert.equal(recipes(blank,cols)[0].config,null);
 assert.deepEqual(previewFormulaImport(blank,cols,[{title:'A',values:{Cached:99}}]),
  [{sourceIndex:1,name:'Cached',rows:[{title:'A',value:null}]}]);
 assert.throws(()=>reviewFormulaImport({headers:['Item','Cached'],types:['item','formula'],
  authoring:[{sourceIndex:1,action:'blank',reason:''}]}),/reason/);
});

test('Formula binding rejects a mismatched created column or stale reviewed expression',()=>{
 const plan=review(),cols=actual(plan);
 for(const changed of [
  cols.slice(1),
  cols.map((c,i)=>i===0?{...c,name:'Changed'}:c),
  cols.map((c,i)=>i===0?{...c,data_type:'text'}:c),
  cols.map((c,i)=>i===0?{...c,position:1}:c),
  cols.map((c,i)=>i===0?{...c,id:cols[1].id}:c),
  cols.map((c,i)=>i===0?{...c,id:'source-position-0'}:c),
 ]){
  assert.throws(()=>bindFormulaImport(plan,changed),/differ/);
 }
 const edited=structuredClone(plan);edited.recipes[0].expression='{Price}+1';
 assert.throws(()=>recipes(edited,cols),/changed after review/);
 const changedMapping=structuredClone(plan);changedMapping.scalarTypes[3]='number';
 assert.throws(()=>recipes(changedMapping,cols),/mapping changed after review/);
});

test('Real-ID expansion length is checked before any placeholder creation',()=>{
 const long=Array.from({length:120},()=>'{X}').join('+');
 assert.ok(long.length<4000);
 assert.throws(()=>reviewFormulaImport({headers:['Item','X','Formula'],
  types:['item','number','formula'],authoring:[{sourceIndex:2,action:'configure',expression:long}]}),/4,000/);
});

test('Native row runtime errors are shown rather than silently inventing calculated results',()=>{
 const plan=reviewFormulaImport({headers:['Item','Amount','Formula'],
  types:['item','number','formula'],authoring:[{sourceIndex:2,action:'configure',expression:'{Amount}/0'}]});
 const result=previewFormulaImport(plan,actual(plan),[{title:'A',values:{Amount:1,Formula:99}}]);
 assert.match(result[0].rows[0].value.error,/divided by zero/);
});
