import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyMondayHierarchy as classify,detectMondayHierarchy as detect,inspectMondayHierarchy as inspect} from '../board/import/monday-export-hierarchy.js';
const header=['Name','Subitems','Owner','Files','Expiry Date','Item ID (auto generated)'];
const subHeader=['Subitems','Name','Owner','Status','Date','Item ID (auto generated)'];
const make=(rows)=>({worksheet:'Sheet',entries:rows.map(([number,...values])=>({number,values})),formulaWarnings:[]});
const base=()=>[[1,'Board name'],[2,'First group'],[3,...header],
 [4,'Parent A','Other child, Child, comma','','','','99999999999999999999'],
 [5,...subHeader],[6,'','Child, comma','Person','Done','','00123'],
 [7,'','Other child','','','','124'],[8,'Parent B','','','','',125],
 [10,'Second group'],[11,...header],[12,'Parent B','','','','','126']];
const exact=()=>make(base());
test('exact multi-group hierarchy, unordered summary with embedded comma, physical numbers and ID strings',()=>{
 const r=classify(exact());assert.equal(r.canProceed,true);assert.deepEqual(r.counts,{sourceRows:11,groups:2,parents:3,subitems:2,uniqueSourceIds:5,metadata:6,unknown:0});
 assert.deepEqual(r.groups.map(g=>[g.row,g.parents.length]),[[2,2],[10,1]]);
 assert.equal(r.children[0].parentSourceId,'99999999999999999999');
 assert.equal(r.children[0].sourceId,'00123');assert.equal(r.parents[1].sourceId,'125');
 assert.deepEqual(r.separators,[{from:9,to:9,kind:'absent-blank-row-span'}]);
 assert.equal(r.parents.filter(p=>p.title==='Parent B').length,2);
});
test('normal spreadsheet and unrelated worksheet do not detect',()=>{
 assert.equal(detect(make([[1,'Name','Status'],[2,'A','Done']])),null);
 assert.equal(detect(make([[1,'Board'],[2,'Group'],[3,'Name','Subitems','Unexpected ID']])),null);
 assert.throws(()=>classify(make([[1,'Name','Status'],[2,'A','Done']])),/recognized/);
});
test('standalone data row retained and blocks',()=>{
 const r=classify(make([...base().slice(0,-3),[9,'','','','','unresolved'],[11,'Second group'],[12,...header],[13,'Last','','','','','126']]));
 assert.equal(r.canProceed,false);assert.ok(r.unknown.some(x=>x.row===9&&x.values[4]==='unresolved'));
});
test('numeric ID alias collision blocked without changing raw text',()=>{
 const rows=base();rows[10]=[12,'Parent B','','','','','000125'];
 const r=classify(make(rows));assert.equal(r.canProceed,false);
 assert.ok(r.unknown.some(x=>x.code==='duplicate-source-id'&&x.values[5]==='000125'));
});
test('unsafe numeric and scientific ID rejected',()=>{
 for(const bad of [9007199254740992,'1e10','12.5','0',' 123 ','abc']){
  const rows=base();rows[10]=[12,'Last','','','','',bad];
  const r=classify(make(rows));assert.ok(r.unknown.some(x=>x.code==='missing-or-invalid-source-id'));
 }
});
test('child without explicit header not attached',()=>{
 const rows=base().filter(x=>x[0]!==5);const r=classify(make(rows));
 assert.equal(r.children.length,0);assert.ok(r.unknown.some(x=>x.row===6));assert.ok(r.issues.some(x=>x.code==='subitem-summary-unreconciled'));
});
test('missing child and extra headers block',()=>{
 const rows=base().filter(x=>x[0]!==7);const r=classify(make(rows));assert.equal(r.canProceed,false);assert.ok(r.issues.some(x=>x.code==='subitem-summary-unreconciled'));
 const rows2=base();rows2[6]=[7,...subHeader];assert.equal(classify(make(rows2)).canProceed,false);
});
test('changed header and header without group not silently skipped',()=>{
 const rows=base();rows[9]=[11,'Name','Subitems','Different','Files','Expiry Date','Item ID (auto generated)'];
 const r=classify(make(rows));assert.equal(r.canProceed,false);assert.ok(r.unknown.some(x=>x.code==='changed-main-header'));
 const r2=classify(make(base().filter(x=>x[0]!==10)));assert.ok(r2.unknown.some(x=>x.code==='main-header-without-group'));
});
test('group title ambiguity, duplicate group and group/item collision block',()=>{
 const adjacent=base().map(x=>x[0]>=10?[x[0]-1,...x.slice(1)]:x);
 assert.ok(classify(make(adjacent)).issues.some(x=>x.code==='ambiguous-group-title-without-separator'));
 const duplicate=base();duplicate[8]=[10,'First group'];assert.ok(classify(make(duplicate)).issues.some(x=>x.code==='ambiguous-group-title'));
 const collision=base();collision[7]=[8,'First group','','','','',125];assert.ok(classify(make(collision)).issues.some(x=>x.code==='group-item-title-collision'));
});
test('no silently dropped values beyond active header',()=>{
 const rows=base();rows[7]=[8,'Parent B','','','','',125,'Unexpected'];
 const r=classify(make(rows));assert.ok(r.unknown.some(x=>x.code==='outside-active-header'&&x.values[6]==='Unexpected'));
});
test('structural cached-absent formula warning blocks; scalar warning preserved',()=>{
 const raw=exact();raw.formulaWarnings=[{row:6,cell:'F6'},{row:8,cell:'C8'}];
 const r=classify(raw);assert.equal(r.canProceed,false);assert.deepEqual(r.formulaWarnings,raw.formulaWarnings);
 assert.ok(r.issues.some(x=>x.row===6&&x.code==='structural-formula-without-cache'));
 assert.ok(!r.issues.some(x=>x.row===8));
});
test('row gaps in child section block and all source rows accounted',()=>{
 const rows=base().map(x=>x[0]===7?[7.5,...x.slice(1)]:x);
 assert.throws(()=>classify(make(rows)),/unordered/);
 const duplicate=base();duplicate[6]=[6,...duplicate[6].slice(1)];assert.throws(()=>classify(make(duplicate)),/unordered/);
});
test('only explicit reasoned exclusion of a nonstructural unresolved row unlocks hierarchy review',async()=>{
 const {reviewMondayHierarchy}=await import('../board/import/monday-export-hierarchy.js');
 const raw=make([...base(),[13,'','','','','ambiguous data']]);
 const original=reviewMondayHierarchy(raw);assert.equal(original.canProceed,false);
 const reviewed=reviewMondayHierarchy(raw,{excludeUnknownRows:[{row:13,reason:'Reviewed as non-item footer'}]});
 assert.equal(reviewed.canProceed,true);assert.equal(reviewed.unknown[0].row,13);
 assert.deepEqual(reviewed.explicitExclusions,[{row:13,reason:'Reviewed as non-item footer'}]);
 assert.throws(()=>reviewMondayHierarchy(raw,{excludeUnknownRows:[{row:13,reason:''}]}),/explicit reason/);
 assert.throws(()=>reviewMondayHierarchy(raw,{excludeUnknownRows:[{row:12,reason:'wrong row'}]}),/explicit reason/);
 const dup=base();dup[10]=[12,'Other','','','','','125'];
 assert.throws(()=>reviewMondayHierarchy(make(dup),{excludeUnknownRows:[{row:12,reason:'attempt to waive duplicate'}]}),/explicit reason/);
});

test('recognized export routes to hierarchy with physical subitem rows, never flat by default',()=>{
 const sheet=make([[1,'Synthetic board'],[2,'Synthetic group'],[3,...header],
  [31,'Synthetic parent','Synthetic child','','','','101'],[32,...subHeader],[33,'','Synthetic child','','','','102']]);
 assert.deepEqual(inspect(sheet),{recognized:true,headerRow:3,subitemRows:[32,33]});
 const reviewed=classify(sheet);assert.equal(reviewed.canProceed,true);assert.equal(reviewed.counts.parents,1);assert.equal(reviewed.counts.subitems,1);
 assert.deepEqual(reviewed.children.map(x=>[x.row,x.parentSourceId]),[[33,'101']]);
});
test('incomplete Name/Subitems export gives repair guidance without inventing hierarchy',()=>{
 const sheet=make([[30,...header],[31,'Parent','Child','','','','101'],[32,...subHeader],[33,'','Child','','','','102']]);
 assert.equal(detect(sheet),null);
 assert.deepEqual(inspect(sheet),{recognized:false,headerRow:30,subitemRows:[32,33]});
 assert.equal(inspect(make([[1,'Name','Subitems'],[2,'Ordinary item','Literal text'],[3,'','An ordinary value']])),null);
 assert.deepEqual(inspect(make([[1,'Name','Subitems'],[2,'Parent','Child'],[3,'Subitems','Name'],[4,'','Child']])),{recognized:false,headerRow:1,subitemRows:[3,4]});
 assert.equal(inspect(make([[1,'Name','Status'],[2,'Ordinary item','Ready']])),null);
});
