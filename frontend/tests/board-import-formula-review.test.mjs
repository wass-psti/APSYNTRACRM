import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewImportFormulas,createImportFormulaManifest,bindImportFormulas} from '../board/import/import-formula-review.js';
const columns=[
 {id:'00000000-0000-4000-8000-000000000001',name:'Cost',data_type:'number'},
 {id:'00000000-0000-4000-8000-000000000002',name:'Total',data_type:'formula'},
 {id:'00000000-0000-4000-8000-000000000003',name:'Tax',data_type:'formula'}
];
test('binds native formulas to destination IDs',()=>{
 const configs=reviewImportFormulas(columns,{Total:'{Cost} * 2',Tax:'{Total} * 0.12'});
 assert.equal(configs.get(columns[1].id).formula,'{'+columns[0].id+'} * 2');
 const persisted=columns.map((c,i)=>({...c,id:c.id.replace(/.$/,String(i+5))}));
 assert.equal(reviewImportFormulas(persisted,{Total:'{Cost} * 2',Tax:'{Total} * 0.12'}).get(persisted[1].id).formula,'{'+persisted[0].id+'} * 2');
});
test('rejects missing, unknown and cyclic formulas',()=>{
 assert.throws(()=>reviewImportFormulas(columns,{}),/Enter a formula/);
 assert.throws(()=>reviewImportFormulas(columns,{Total:'{Missing}',Tax:'1'}),/Missing/);
 assert.throws(()=>reviewImportFormulas(columns,{Total:'{Tax}',Tax:'{Total}'}),/Circular/);
 assert.throws(()=>reviewImportFormulas(columns,{Total:'{Total}',Tax:'1'}),/Circular/);
});

test('forward dependencies order, quoted brace text and primary title survive position manifest',()=>{
 const config=createImportFormulaManifest(columns,{Total:'{Tax}+1',Tax:'"{literal}"&{Name}&{Cost}'},'Name');
 assert.deepEqual(config,[
  {position:2,parts:['"{literal}"&',{record:true},'&',{position:0}]},
  {position:1,parts:[{position:2},'+1']}
 ]);
 const actual=columns.map((c,i)=>({...c,position:i,id:c.id.replace(/.$/,String(i+5))}));
 assert.equal(bindImportFormulas(columns,actual,{Total:'{Tax}+1',Tax:'{Cost}*2'},'Name').get(actual[1].id).formula,'{'+actual[2].id+'}+1');
});
test('Timeline endpoint manifest and destination drift validated against native columns',()=>{
 const source=[{...columns[0],name:'Period',data_type:'timeline'},columns[1]];
 assert.deepEqual(createImportFormulaManifest(source,{Total:'{Period#End}'},'Name'),[{position:1,parts:[{position:0,suffix:'end'}]}]);
 const actual=source.map((c,i)=>({...c,position:i,id:c.id.replace(/.$/,String(i+5))}));
 assert.equal(bindImportFormulas(source,actual,{Total:'{Period#End}'},'Name').get(actual[1].id).formula,'{'+actual[0].id+'#end}');
 assert.throws(()=>bindImportFormulas(source,[{...actual[0],name:'Other'},actual[1]],{Total:'{Period#End}'},'Name'),/Destination column differs/);
 assert.throws(()=>reviewImportFormulas(columns,{Total:'{Cost#End}',Tax:'1'}),/Timeline endpoints/);
});
