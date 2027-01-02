import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewSpreadsheetFormulas,bindSpreadsheetFormulas} from '../board/import/spreadsheet-formula-review.js';
import {evaluateFormula,parseFormula} from '../board/columns/formula.js';

const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const headers=['Name','Quantity','Ignore','Total','Adjusted'];
const types=['item','number','skip','formula','formula'];
const actual=[{id:id(1),position:0,name:'Quantity',data_type:'number'},{id:id(2),position:1,name:'Total',data_type:'formula'},{id:id(3),position:2,name:'Adjusted',data_type:'formula'}];
const review=(entries=[[3,'{Quantity}*2'],[4,'{Total}+1']])=>reviewSpreadsheetFormulas(headers,types,new Map(entries));
test('review and bind exact source positions, skipping excluded source columns',()=>{
 const bound=bindSpreadsheetFormulas(review(),actual);
 assert.deepEqual(bound.map(x=>x.columnId),[id(2),id(3)]);
 assert.equal(evaluateFormula(parseFormula(bound[0].config.formula),ref=>ref===id(1)?21:null),42);
 assert.equal(evaluateFormula(parseFormula(bound[1].config.formula),ref=>ref===id(2)?42:null),43);
});
test('forward references are configured in dependency order',()=>{
 assert.deepEqual(review([[3,'{Adjusted}+1'],[4,'{Quantity}*2']]).formulas.map(x=>x.position),[4,3]);
});
test('reject missing expression, unknown columns, skips, malformed input and cycles',()=>{
 for(const expression of ['{Ignore}','{Unknown}','{Quantity}+','{Total}','{Adjusted}'])
  assert.throws(()=>review([[3,expression],[4,'{Total}+1']]));
 assert.throws(()=>review([[3,'1']]),/exactly one/);
});
test('quoted braces and primary record use the native parser without reinterpretation',()=>{
 const result=bindSpreadsheetFormulas(review([[3,'"{literal}"&{Name}'],[4,'1']]),actual);
 assert.equal(evaluateFormula(parseFormula(result[0].config.formula),ref=>ref==='record'?'Item':'bad'),'{literal}Item');
});
test('Timeline suffix only applies to a Timeline column',()=>{
 assert.throws(()=>review([[3,'{Quantity#Start}'],[4,'1']]),/Timeline/);
 const r=reviewSpreadsheetFormulas(['Name','Period','Start'],['item','timeline','formula'],new Map([[2,'{Period#Start}']]));
 const bound=bindSpreadsheetFormulas(r,[{id:id(1),position:0,name:'Period',data_type:'timeline'},{id:id(2),position:1,name:'Start',data_type:'formula'}]);
 assert.equal(bound[0].config.formula,'{'+id(1)+'#start}');
});
test('destination drift or duplicate IDs cannot bind',()=>{
 for(const change of [{name:'Other'},{data_type:'text'},{visible:false},{id:id(2)},{position:2}])
  assert.throws(()=>bindSpreadsheetFormulas(review(),[{...actual[0],...change},...actual.slice(1)]),/Destination/);
});
test('unsupported typed dependency and duplicate source labels refuse review',()=>{
 assert.throws(()=>reviewSpreadsheetFormulas(['Name','Doc','Formula'],['item','doc','formula'],new Map([[2,'{Doc}']])),/unsupported/);
 assert.throws(()=>reviewSpreadsheetFormulas(['Name','name'],['item','formula'],new Map([[1,'1']])),/unique/);
});

import {reviewSpreadsheetBoardWithFormulas,createSpreadsheetBoard} from '../board/import/spreadsheet-board.js';
test('staged wizard review omits cached Formula cells and legacy commit stops before any API call',async()=>{
 const data={sheet:{headers:['Name','Qty','Total'],rows:[['One','21','999']],rowNumbers:[2],formulaWarnings:[]},
  types:['item','number','formula'],name:'Formula QA',workspaceId:id(20),formulaExpressions:new Map([[2,'{Qty}*2']])};
 assert.throws(()=>reviewSpreadsheetBoardWithFormulas(data),/Confirm/);
 const result=reviewSpreadsheetBoardWithFormulas({...data,formulaResultsConfirmed:true});
 assert.equal(result.preview.newItems,1);
 assert.deepEqual(result.columns.map(c=>c.data_type),['number']);
 assert.equal(result.formulaReview.formulas[0].position,2);
 assert.equal(result.formulaSetupPending,true);
 await assert.rejects(createSpreadsheetBoard({review:result}),/No Board was created/);
});

import {spreadsheetFormulaCreationManifest} from '../board/import/spreadsheet-formula-review.js';
test('creation manifest preserves quoted expressions and maps physical positions',()=>{
 const r=review([[3,'"{p0}"&{Name}&{Quantity}'],[4,'{Total}+1']]);
 assert.deepEqual(spreadsheetFormulaCreationManifest(r),[
  {position:1,parts:['"{p0}"&',{record:true},'&',{position:0}]},
  {position:2,parts:[{position:1},'+1']}
 ]);
});
test('creation manifest retains timeline endpoints and forward dependency order',()=>{
 const r=reviewSpreadsheetFormulas(['Name','Period','First','Second'],['item','timeline','formula','formula'],new Map([[2,'{Second}+1'],[3,'{Period#End}']]));
 assert.deepEqual(spreadsheetFormulaCreationManifest(r),[
  {position:2,parts:[{position:0,suffix:'end'}]},
  {position:1,parts:[{position:2},'+1']}
 ]);
});
