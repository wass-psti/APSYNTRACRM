import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from '../board/import/vendor/sheetjs/xlsx.mjs';
import {parseImportFile} from '../board/import/import-parse.js';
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
