import test from 'node:test';import assert from 'node:assert/strict';
import {buildMondayHierarchyReviewModel as build,availableHierarchyReviewTargets as choices} from '../board/import/monday-hierarchy-review-model.js';
const h=['Name','Subitems','Owner','Files','Expiry Date','Item ID (auto generated)'];
const s=['Subitems','Name','Owner','Status','Date','Item ID (auto generated)'];
const raw=()=>({worksheet:'Export',entries:[[1,'Board'],[2,'Group'],[3,...h],[4,'Parent','Child','Owner','','','123'],[5,...s],[6,'','Child','','Done','','124'],[7,'','','','','Unclassified range'],[8,'Another','','','','','125']].map(([number,...values])=>({number,values})),formulaWarnings:[]});
const retain=(mapping={sourceColumn:4,targetSourceId:'123',targetColumn:4})=>({row:7,action:'retain',reason:'Reviewed source value belongs to selected record',mappings:[mapping]});
test('unresolved row visible, no automatic association, typed review remains necessary',()=>{
 const m=build(raw());assert.equal(m.hierarchyReviewComplete,false);assert.equal(m.requiresTypedReview,true);
 assert.deepEqual(m.pendingRows.map(r=>[r.row,r.allowedActions]),[[7,['retain','exclude']]]);
 assert.equal(m.parents[0].cells[4],'');assert.equal(m.pendingRows[0].sourceCells[0].value,'Unclassified range');
});
test('explicit retention into selected empty parent cell preserves original/source provenance',()=>{
 const r=raw(),m=build(r,{decisions:[retain()]});
 assert.equal(m.hierarchyReviewComplete,true);assert.equal(m.requiresTypedReview,true);
 assert.equal(m.original.parents[0].cells[4],'');assert.equal(m.parents[0].cells[4],'Unclassified range');
 assert.deepEqual(m.reviewedDecisions[0].mappings,[{sourceRow:7,sourceColumn:4,targetSourceId:'123',targetRow:4,targetColumn:4,targetColumnName:'Expiry Date',value:'Unclassified range'}]);
 assert.equal(m.groups[0].parents[0].cells[4],'Unclassified range');assert.deepEqual(r.entries[6].values,['','','','','Unclassified range']);
});
test('explicit child target updates both hierarchy and child review models',()=>{
 const m=build(raw(),{decisions:[retain({sourceColumn:4,targetSourceId:'124',targetColumn:4})]});
 assert.equal(m.children[0].cells[4],'Unclassified range');
 assert.equal(m.groups[0].parents[0].children[0].cells[4],'Unclassified range');
 assert.equal(m.original.children[0].cells[4],'');
});
test('exclusion retains source data and reason, not partial discard',()=>{
 const m=build(raw(),{decisions:[{row:7,action:'exclude',reason:'Reviewed footer'}]});
 assert.equal(m.hierarchyReviewComplete,true);assert.equal(m.original.unknown[0].values[4],'Unclassified range');
 assert.deepEqual(m.reviewedDecisions,[{row:7,action:'exclude',reason:'Reviewed footer'}]);
 assert.equal(m.parents[0].cells[4],'');
});
test('reject structural, populated, nonexistent and duplicate targets',()=>{
 for(const targetColumn of [0,1,2,5,7])assert.throws(()=>build(raw(),{decisions:[retain({sourceColumn:4,targetSourceId:'123',targetColumn})]}),/empty nonstructural/);
 assert.throws(()=>build(raw(),{decisions:[retain({sourceColumn:4,targetSourceId:'wrong',targetColumn:4})]}),/empty nonstructural/);
 assert.throws(()=>build(raw(),{decisions:[retain(),retain()]}),/unresolved nonstructural/);
 assert.throws(()=>build(raw(),{decisions:[{row:7,action:'exclude',reason:''}]}),/explain/);
});
test('every populated origin must be mapped; no two origins can overwrite same target',()=>{
 const r=raw();r.entries[6].values[3]='Second value';
 assert.throws(()=>build(r,{decisions:[retain()]}),/Every populated/);
 const d=retain();d.mappings.push({sourceColumn:3,targetSourceId:'123',targetColumn:4});
 assert.throws(()=>build(r,{decisions:[d]}),/same destination/);
 d.mappings[1].targetColumn=3;const m=build(r,{decisions:[d]});assert.equal(m.parents[0].cells[3],'Second value');
});
test('structural conflict cannot be waived; available options exclude data and metadata',()=>{
 const r=raw();r.entries[7].values[5]='123';
 assert.throws(()=>build(r,{decisions:[{row:8,action:'exclude',reason:'Cannot waive'}]}),/nonstructural/);
 const m=build(raw());assert.deepEqual(choices(m,'123'),[{index:3,name:'Files'},{index:4,name:'Expiry Date'}]);
 const retained=build(raw(),{decisions:[retain()]});assert.deepEqual(choices(retained,'123'),[{index:3,name:'Files'}]);
});
