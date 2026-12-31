/** CP-BOARD-FILE-VIEWER-15: files of a Files column, their versions, comments and descriptions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addColumnFileVersion,columnFilesFromCells,fileHomeItem,forgetColumnFile,loadColumnFiles,normalizeColumnFiles,setColumnFileNote} from '../board/collaboration/board-column-files.js';
import {filesCellMarkup} from '../board/presentation/files-column.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const [board,row,copy,column,ann]=[1,2,3,4,5].map(id);
const path=(n,item=row)=>board+'/'+item+'/file-'+column+'-'+id(n);
const stored=(n,name='memo.pdf')=>({id:id(n),path:path(n),name,size:10,mime:'application/pdf',uploaded_at:'2026-12-02T03:00:00Z',uploaded_by:ann});
const sent=(n,version,rest={})=>({id:id(n),path:path(n),name:'memo.pdf',size:10,mime:'application/pdf',uploadedAt:'2026-12-02T03:00:00Z',uploadedBy:ann,version,comments:0,...rest});
const raw=(rest={})=>({contract:'wm-board-column-files-v1',boardId:board,itemId:row,canEdit:true,people:[{id:ann,name:'Ann',avatarPath:id(9)+'/x.webp'}],
 files:[{...sent(21,2,{comments:3}),columnId:column,columnName:'Memo File',description:'Holidays',versions:[sent(20,1)]}],...rest});
const missing=Object.assign(new Error('Could not find the function'),{code:'PGRST202'});

test('versions, comments and descriptions are read for one row only',async()=>{
 const data=normalizeColumnFiles(raw(),board,row),[file]=data.files;
 assert.deepEqual([file.version,file.comments,file.description,file.columnName,file.versions.map(v=>v.version)],[2,3,'Holidays','Memo File',[1]]);
 assert.equal(data.people[0].avatarPath,null,'a picture of someone else is refused');
 for(const bad of [{itemId:copy},{boardId:row},{canEdit:'yes'},{files:[{...raw().files[0],path:'other/'+path(21)}]},{files:[{...raw().files[0],version:0}]}])assert.throws(()=>normalizeColumnFiles(raw(bad),board,row),/could not be verified/);
 assert.equal(await loadColumnFiles({rpc:async()=>{throw missing;}},board,row),null,'null before the database update');
 await assert.rejects(loadColumnFiles({rpc:async()=>{throw new Error('offline');}},board,row),/offline/);
});
test('before the database update the cells already give a gallery',()=>{
 const files=columnFilesFromCells([{column:{id:column,name:'Memo File'},value:[stored(20),stored(22,'photo.png')]},{column:{id:id(6),name:'Empty'},value:null}],board);
 assert.deepEqual(files.map(f=>[f.name,f.version,f.comments,f.columnId]),[['memo.pdf',1,0,column],['photo.png',1,0,column]]);
 assert.equal(fileHomeItem({path:path(20,copy)}),copy,'comments stay with the row the file was uploaded to');
});
test('changes send only what the server needs and check its answer',async()=>{
 const calls=[],api=answer=>({rpc:async(name,args,options)=>{calls.push([name,args,options]);return answer;}});
 const entry={...stored(21),extra:'no'},value=[stored(21)];
 assert.equal(await addColumnFileVersion(api({fileId:id(21),value}),board,row,column,id(20),entry),value);
 assert.deepEqual(calls[0][1].p_file,{id:id(21),path:path(21),name:'memo.pdf',size:10,mime:'application/pdf'});assert.equal(calls[0][2].retryUnauthorized,false);
 await assert.rejects(addColumnFileVersion(api({fileId:id(20),value}),board,row,column,id(20),entry));
 assert.equal(await setColumnFileNote(api({fileId:id(21),description:'New'}),board,{id:id(21),path:path(21,copy)},'New'),'New');assert.equal(calls.at(-1)[1].p_item_id,copy);
 assert.deepEqual(await forgetColumnFile(api({fileId:id(21),removed:true,paths:[path(20)]}),board,row,id(21)),[path(20)]);
 assert.deepEqual(await forgetColumnFile(api({fileId:id(21),removed:false,paths:[path(20)]}),board,row,id(21)),[],'another row still shows the file');
 assert.equal(await forgetColumnFile({rpc:async()=>{throw missing;}},board,row,id(21)),null);
});
test('a file in a cell can be opened, and names stay text',()=>{
 const html=filesCellMarkup([stored(20,'<b>.pdf')],{boardId:board});
 assert.match(html,new RegExp('data-file-id="'+id(20)+'"'));assert.doesNotMatch(html,/<b>/);
});
test('the app knows the calls, ships the Word renderer and replays the migration',()=>{
 const data=read('frontend/data.js'),app=read('frontend/app.js'),sql=read('supabase/migrations/20261231150000_cp_board_file_viewer_15.sql');
 const reads=data.indexOf("'wm_board_column_files_read_v1'");assert.ok(reads>0);
 for(const name of ['version_add','note_set','forget'])assert.ok(data.indexOf("'wm_board_column_file_"+name+"_v1'")>reads,name+' is a change, not a read');
 assert.match(read('scripts/package-cloudflare-assets.mjs'),/docx\/generated\/board-docx-host\.js/);assert.match(app,/docx\/generated\/board-docx-host\.js\?v=/);
 assert.match(read('scripts/run-stage-g-m45-migration-replay.mjs'),/'20261231150000'/);assert.match(read('supabase/migration-source-manifest.json'),/20261231150000_cp_board_file_viewer_15\.sql/);
 assert.match(sql,/REVOKE ALL ON private\.wm_board_column_file_versions_v1,private\.wm_board_column_file_notes_v1 FROM PUBLIC,anon,authenticated/);
 assert.ok(sql.match(/SECURITY DEFINER/g).length<=sql.match(/SET search_path/g).length);
 for(const name of ['Stage','Threads','Viewer','Composer'])assert.doesNotMatch(read('frontend/board/collaboration/ui/BoardFile'+name+'.tsx'),/dangerouslySetInnerHTML|innerHTML/);
});
