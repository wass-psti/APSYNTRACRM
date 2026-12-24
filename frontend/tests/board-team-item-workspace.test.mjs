import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeItemWorkspace,loadItemWorkspace,validWorkspaceFilePath,registerItemWorkspaceFiles} from '../board/collaboration/board-item-workspace.js';
const board='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333',date='2026-12-23T00:00:00Z';
const file={id,storage_path:board+'/'+item+'/proof.txt',file_name:'proof.txt',size_bytes:4,mime_type:'text/plain',author_name:'Owner',author_email:'private@example.com',created_at:date};
const event={id:1,event_type:'item.change',message:'Updated item',actor_name:'Owner',actor_email:'private@example.com',created_at:date,payload:{private:'ignored'}};
test('Signed item workspace reads only requested item and projects files / audit presentation',async()=>{
 let calls=0;
 const raw={files:[file],activity:[event],updates:[{body:'Ignore this unpaginated history'}]};
 const result=await loadItemWorkspace({rpc:async(name,args,opts)=>{calls++;assert.equal(name,'wm_board_item_workspace_v2');assert.deepEqual(args,{p_board_id:board,p_item_id:item});assert.equal(opts.freshRead,true);return {...raw,boardId:board,itemId:item,canAttach:true};}},board,item);
 assert.equal(calls,1);assert.equal(result.files[0].fileName,'proof.txt');assert.equal(result.activity[0].message,'Updated item');
 assert.ok(!JSON.stringify(result).includes('private@example.com'));assert.ok(!JSON.stringify(result).includes('Ignore this'));assert.ok(!JSON.stringify(result).includes('payload'));
});
test('File scope, duplicates, path traversal and corrupted receipts fail closed',()=>{
 for(const path of [board+'/'+id+'/proof.txt',board+'/'+item+'/../proof.txt',board+'/'+item+'/..',board+'/'+item+'/x\\y',board+'/'+item+'//proof.txt'])assert.equal(validWorkspaceFilePath(path,board,item),false);
 assert.throws(()=>normalizeItemWorkspace({files:[file,file],activity:[]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[{...file,storage_path:board+'/'+id+'/proof.txt'}],activity:[]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[{...file,size_bytes:-1}],activity:[]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[file],activity:[event,event]},board,item));
 assert.throws(()=>normalizeItemWorkspace({files:[file]},board,item));
});
test('Empty signed item has honest empty tabs',()=>assert.deepEqual(normalizeItemWorkspace({files:[],activity:[]},board,item),{files:[],activity:[]}));

test('V2 projects authoritative hashes, explicit actor identity and column labels without payload or email',()=>{
 const result=normalizeItemWorkspace({boardId:board,itemId:item,canAttach:true,files:[{...file,sha256:'a'.repeat(64),update_id:'123'}],activity:[{...event,id:'9223372036854775807',actor_id:id,column_name:'Status'}]},board,item);
 assert.equal(result.canAttach,true);assert.equal(result.files[0].sha256,'a'.repeat(64));assert.equal(result.files[0].updateId,'123');assert.equal(result.activity[0].actorId,id);assert.equal(result.activity[0].columnName,'Status');
 assert.ok(!JSON.stringify(result).includes('private@example.com'));assert.ok(!JSON.stringify(result).includes('payload'));
 assert.throws(()=>normalizeItemWorkspace({boardId:id,itemId:item,canAttach:true,files:[],activity:[]},board,item));
});
test('Only missing v2 can use the legacy read; signed authorization denial never falls through',async()=>{
 let calls=[];const api={rpc:async name=>{calls.push(name);if(calls.length===1)throw Object.assign(Error('missing'),{code:'PGRST202'});return {files:[],activity:[]};}};
 assert.deepEqual(await loadItemWorkspace(api,board,item),{files:[],activity:[]});assert.deepEqual(calls,['wm_board_item_workspace_v2','wm_get_board_item_workspace']);
 calls=[];await assert.rejects(loadItemWorkspace({rpc:async name=>{calls.push(name);throw Object.assign(Error('denied'),{code:'42501'});}},board,item));assert.deepEqual(calls,['wm_board_item_workspace_v2']);
});
test('Standalone upload validates signed receipt and sends one batched request with retry unchanged',async()=>{
 const request='44444444-4444-4444-8444-444444444444',record={storagePath:board+'/'+item+'/update-'+request+'-'+id,fileName:'proof.txt',mimeType:'text/plain',sizeBytes:4,sha256:'a'.repeat(64)};
 let writes=0;const api={rpc:async(name,args,opts)=>{writes++;assert.equal(name,'wm_board_item_upload_files_v1');assert.deepEqual(args,{p_board_id:board,p_item_id:item,p_request_id:request,p_files:[record]});assert.equal(opts.retryUnauthorized,false);return {boardId:board,itemId:item,files:[{...record,id}]};}};
 assert.deepEqual(await registerItemWorkspaceFiles(api,board,item,request,[record]),[{...record,id}]);assert.equal(writes,1);
 await assert.rejects(registerItemWorkspaceFiles(api,board,item,request,[record,record]));assert.equal(writes,1);
 await assert.rejects(registerItemWorkspaceFiles({rpc:async()=>({boardId:board,itemId:item,files:[{...record,id,sha256:'b'.repeat(64)}]})},board,item,request,[record]));
});
