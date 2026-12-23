import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBoardUpdateFilesHistory,postBoardUpdateFiles,pendingBoardUpdateFiles} from '../board/collaboration/board-updates-files.js';
import {boardUpdateFilePath} from '../board/collaboration/board-update-attachments.js';
const boardId='11111111-1111-4111-8111-111111111111',itemId='22222222-2222-4222-8222-222222222222',authorId='33333333-3333-4333-8333-333333333333',request='44444444-4444-4444-8444-444444444444',fileId='55555555-5555-4555-8555-555555555555';
const file={storagePath:boardUpdateFilePath(boardId,itemId,request,fileId),fileName:'proof.txt',mimeType:'text/plain',sizeBytes:12,sha256:'a'.repeat(64)};
const row={boardId,itemId,id:'9007199254740993',body:'Attached files (1)',createdAt:'2026-12-23T00:00:00Z',updatedAt:'2026-12-23T00:00:00Z',authorId,richContent:null,attachments:[{id:fileId,...file}]};
test('one signed write attaches file-only update with immutable request and exact receipt',async()=>{
 let writes=0;
 const api={rpc:async(name,args,options)=>{
  writes++;assert.equal(name,'wm_board_item_update_post_files_v1');assert.equal(options.retryUnauthorized,false);assert.equal(args.p_body,'');assert.equal(args.p_request_id,request);assert.deepEqual(args.p_files,[file]);return row;
 }};
 const first=await postBoardUpdateFiles(api,boardId,itemId,'',null,request,[file]);
 assert.equal(writes,1);assert.equal(first.body,'Attached files (1)');
 await assert.rejects(postBoardUpdateFiles({rpc:async()=>({...row,attachments:[{...row.attachments[0],sha256:'b'.repeat(64)}]})},boardId,itemId,'',null,request,[file]));
});
test('paged metadata is signed, complete and never issues per-item file reads',async()=>{
 let calls=0;
 const result=await loadBoardUpdateFilesHistory({rpc:async(name)=>{calls++;assert.equal(name,'wm_board_item_updates_page_v3');return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,canPost:false,hasMore:false,totalCount:'1',updates:[row]};}},boardId,itemId);
 assert.equal(calls,1);assert.equal(result.updates[0].attachments[0].sha256,file.sha256);
});
test('pending path projection refuses another request and foreign scope',async()=>{
 const result=await pendingBoardUpdateFiles({rpc:async()=>[file.storagePath]},boardId,itemId,request);assert.deepEqual(result,[file.storagePath]);
 await assert.rejects(pendingBoardUpdateFiles({rpc:async()=>[boardUpdateFilePath(boardId,itemId,authorId,fileId)]},boardId,itemId,request));
});
