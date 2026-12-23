import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {selectBoardUpdateFiles,boardUpdateFilePath,BoardUpdateAttachmentStorage,normalizeBoardUpdateAttachment,BOARD_UPDATE_FILE_LIMIT} from '../board/collaboration/board-update-attachments.js';
const board='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333',request='44444444-4444-4444-8444-444444444444';
const auth={isSignedIn:true,userId:actor,token:async()=> 'fixture-token'};
const bytes=Uint8Array.from([3,1,4,1,5,9]);
const file=new File([bytes],'proof.pdf',{type:'application/pdf'});
function fixture({different=false,conflict=false,denied=false}={}){
 let uploads=0,reads=0;
 const storage=new BoardUpdateAttachmentStorage(auth,board,item,{baseUrl:'https://example.test',apiKey:'fixture-key',fetchImpl:async(url,options)=>{
  assert.equal(options.credentials,'omit');assert.equal(options.headers.Authorization,'Bearer fixture-token');
  assert.match(url,/storage\/v1\/object\//);
  if(options.method==='POST'){
   uploads++;assert.equal(options.headers['x-upsert'],'false');assert.deepEqual(new Uint8Array(await options.body.arrayBuffer()),bytes);
   if(denied)return Response.json({message:'No edit'},{status:403});
   if(conflict)return Response.json({message:'Resource already exists'},{status:409});
   return Response.json({success:true});
  }
  reads++;return new Response(different?Uint8Array.from([0,1,4,1,5,9]):bytes,{headers:{'content-length':'6'}});
 }});
 return {storage,stats:()=>({uploads,reads})};
}
test('private upload and readback match exact bytes, retry retains immutable path',async()=>{
 const selected=selectBoardUpdateFiles([file]);
 const f=fixture();const [receipt]=await f.storage.stage(request,selected);
 assert.equal(receipt.storagePath,boardUpdateFilePath(board,item,request,selected[0].id));
 assert.equal(receipt.sha256,createHash('sha256').update(bytes).digest('hex'));
 assert.deepEqual(f.stats(),{uploads:1,reads:1});
 const retry=fixture({conflict:true});const again=await retry.storage.stage(request,selected);
 assert.deepEqual(again,[receipt]);assert.deepEqual(retry.stats(),{uploads:1,reads:1});
 const downloaded=await f.storage.download({id:selected[0].id,...receipt});
 assert.equal(downloaded.fileName,'proof.pdf');assert.deepEqual(new Uint8Array(await downloaded.blob.arrayBuffer()),bytes);
 await assert.rejects(f.storage.download({id:selected[0].id,...receipt,sha256:'a'.repeat(64)}),/fingerprint differs/);
});
test('different bytes or denied write never return a metadata receipt',async()=>{
 const selected=selectBoardUpdateFiles([file]);const f=fixture({different:true});
 await assert.rejects(f.storage.stage(request,selected),/differs/);
 const d=fixture({denied:true});await assert.rejects(d.storage.stage(request,selected),/No edit/);
 assert.deepEqual(d.stats(),{uploads:1,reads:0});
});
test('scope/path and existing 20 MB limit are enforced before network access',()=>{
 assert.throws(()=>selectBoardUpdateFiles([{name:'too large',type:'application/pdf',size:BOARD_UPDATE_FILE_LIMIT+1,arrayBuffer(){}}]));
 assert.throws(()=>selectBoardUpdateFiles(Array.from({length:21},()=>file)));
 assert.throws(()=>normalizeBoardUpdateAttachment({id:actor,storagePath:boardUpdateFilePath(board,item,request,actor),fileName:'proof.pdf',mimeType:'application/pdf',sizeBytes:6,sha256:'a'.repeat(64)},item,board));
});
