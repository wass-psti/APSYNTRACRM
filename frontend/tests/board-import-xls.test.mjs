import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from '../board/import/vendor/sheetjs/xlsx.mjs';
import {parseImportFile} from '../board/import/import-parse.js';
import {inferImportType,initialImportMappings,valueAsType} from '../board/import/import-core.js';
import {selectSpreadsheetHeader,suggestSpreadsheetTypes} from '../board/import/spreadsheet-board.js';
import {classifyMondayHierarchy} from '../board/import/monday-export-hierarchy.js';
function file(rows,configure=()=>{}){
 const wb=X.utils.book_new(),sheet=X.utils.aoa_to_sheet(rows);
 X.utils.book_append_sheet(wb,sheet,'Legacy');
 configure(sheet,wb);
 return new File([X.write(wb,{bookType:'biff8',type:'array'})],'sample.xls');
}
test('binary XLS preserves physical rows, Unicode, dates, booleans and identifiers',async()=>{
 const f=file([['Name','Amount','Date','Active'],['José',42,46023,true],[],['Second',0,46024,false]],(s,w)=>{
  s.C2.z='yyyy-mm-dd';s.C4.z='yyyy-mm-dd';
  X.utils.book_append_sheet(w,X.utils.aoa_to_sheet([['Name','ID'],['Other','001']]),'Other');
 });
 const raw=await parseImportFile(f,{rawRows:true});
 assert.equal(raw.sheets.length,2);
 assert.deepEqual(raw.sheets[0].entries.map(r=>r.number),[1,2,4]);
 assert.deepEqual(raw.sheets[0].entries[1].values,['José','42','2026-01-01','true']);
 assert.equal(raw.sheets[1].entries[1].values[1],'001');
 assert.equal((await parseImportFile(f)).sheets[0].rows.length,2);
});
test('rejects renamed, truncated and oversized files',async()=>{
 await assert.rejects(parseImportFile(new File(['Name,Value'],'fake.xls')),/genuine binary/);
 await assert.rejects(parseImportFile(new File([new Uint8Array([208,207,17,224,161,177,26,225])],'broken.xls')));
 await assert.rejects(parseImportFile(new File([new Uint8Array(8*1024*1024+1)],'large.xls')),/8 MB/);
});
test('Monday hierarchy retains exact parent and child IDs',async()=>{
 const f=file([['Board name'],['First group'],['Name','Subitems','Owner','Files','Expiry Date','Item ID (auto generated)'],['Parent A','Child','','','','99999999999999999999'],['Subitems','Name','Owner','Status','Date','Item ID (auto generated)'],['','Child','','Done','','00123']]);
 const raw=await parseImportFile(f,{rawRows:true});
 const result=classifyMondayHierarchy(raw.sheets[0]);
 assert.equal(result.canProceed,true);
 assert.equal(result.parents.length,1);
 assert.equal(result.children.length,1);
 assert.equal(result.children[0].parentSourceId,'99999999999999999999');
 assert.equal(result.children[0].sourceId,'00123');
});

test('independent xlwt BIFF8 fixture preserves values and warns about empty formula cache',async()=>{
 const bytes=readFileSync(new URL('./fixtures/board-import-xls/independent.xls',import.meta.url));
 const raw=await parseImportFile(new File([bytes],'independent.xls'),{rawRows:true});
 assert.deepEqual(raw.sheets[0].entries[1].values,['José','42','00123']);
 assert.equal(raw.sheets[0].entries[2].number,4);
 assert.deepEqual(raw.sheets[0].formulaWarnings,[{row:4,cell:'B4',column:''}]);
});

test('BIFF8 cached numeric, Boolean and text formula results do not produce missing-cache warnings',async()=>{
 const bytes=readFileSync(new URL('./fixtures/board-import-xls/independent.xls',import.meta.url));
 for(const value of [0,3,false,true,"abc"]){
  const container=X.CFB.read(bytes,{type:'buffer'});
  const workbook=X.CFB.find(container,'Workbook');
  const data=Buffer.from(workbook.content);
  let position=-1,recordEnd=-1;
  for(let offset=0;offset+4<=data.length;){
   const type=data.readUInt16LE(offset),length=data.readUInt16LE(offset+2);
   if(type===6&&data.readUInt16LE(offset+4)===3&&data.readUInt16LE(offset+6)===1){position=offset+10;recordEnd=offset+4+length;break;}
   if(!type&&!length)break;
   offset+=4+length;
  }
  assert.notEqual(position,-1);
  if(typeof value==='number')data.writeDoubleLE(value,position);
  else {
   data.fill(0,position,position+8);
   data[position]=typeof value==='string'?0:1;
   data[position+2]=Number(value);
   data[position+6]=255;
   data[position+7]=255;
  }
  workbook.content=typeof value==='string'?Buffer.concat([data.subarray(0,recordEnd),Buffer.from('07020600030000616263','hex'),data.subarray(recordEnd)]):data;
  const raw=await parseImportFile(new File([X.CFB.write(container,{type:'buffer'})],'cached.xls'),{rawRows:true});
  assert.equal(raw.sheets[0].entries[2].values[1],String(value));
  assert.deepEqual(raw.sheets[0].formulaWarnings,[]);
 }
});

test('padded integer identifiers are inferred as Text in CSV and binary XLS after row 100',async()=>{
 const headers=['Name','Identifier','Amount'];
 const rows=[headers,...Array.from({length:101},(_,i)=>['Row '+(i+1),String(i+10),i+0.5]),['Last','00123',12.5]];
 const files=[new File([rows.map(row=>row.join(',')).join('\n')],'identifiers.csv'),file(rows)];
 for(const source of files){
  const raw=(await parseImportFile(source,{rawRows:true})).sheets[0];
  const sheet=selectSpreadsheetHeader(raw,1);
  assert.equal(sheet.rows.at(-1)[1],'00123',source.name);
  assert.deepEqual(suggestSpreadsheetTypes(sheet,0),['item','text','number'],source.name);
  const mappings=initialImportMappings(sheet,{columns:[]},{canCreate:true});
  assert.equal(mappings[1].action,'create',source.name);
  assert.equal(mappings[1].columnType,'text',source.name);
  assert.equal(valueAsType(sheet.rows.at(-1)[1],'text'),'00123',source.name);
  const numberColumn={id:'10000000-0000-4000-8000-000000000001',name:'Identifier',
   data_type:'number',column_key:'col_0',config:{},visible:true,system_key:null};
  const existing=initialImportMappings(sheet,{columns:[numberColumn]},{canCreate:true});
  assert.equal(existing[1].action,'existing',source.name);
  assert.equal(existing[1].targetType,'number',source.name);
  assert.equal(valueAsType(sheet.rows.at(-1)[1],'number'),123,source.name);
 }
 assert.equal(inferImportType('Amount',['0.01','12.5']),'number');
 assert.equal(inferImportType('Amount',['0','2']),'number');
 assert.equal(inferImportType('Status',['00123']),'status');
 assert.equal(inferImportType('Phone',['00123']),'phone');
 assert.equal(inferImportType('Identifier',['00']),'text');
});
