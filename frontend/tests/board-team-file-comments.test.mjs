import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeFileComments,loadFileComments,mutateFileComment} from '../board/collaboration/board-file-comments.js';
const board='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222',file='33333333-3333-4333-8333-333333333333',actor='44444444-4444-4444-8444-444444444444',id='55555555-5555-4555-8555-555555555555',reply='66666666-6666-4666-8666-666666666666';
const comment={id,parentId:null,authorId:actor,authorName:'Owner',body:'Review',x:.25,y:.75,pin:1,resolved:false,revision:1,createdAt:'2026-12-24T00:00:00Z',likes:0,liked:false};
const raw={boardId:board,itemId:item,fileId:file,actorId:actor,canComment:true,comments:[comment]};
test('Signed file-specific read uses a single scoped request',async()=>{let count=0;const result=await loadFileComments({rpc:async(name,args,opts)=>{count++;assert.equal(name,'wm_board_file_comments_read_v1');assert.deepEqual(args,{p_board_id:board,p_item_id:item,p_file_id:file});assert.equal(opts.freshRead,true);return raw;}},board,item,file);assert.equal(count,1);assert.deepEqual(result,raw);});
test('Mutation is one signed RPC, no authorization retry and retains exact request',async()=>{let writes=0;const data={body:'Review',x:.25,y:.75};const result=await mutateFileComment({rpc:async(name,args,opts)=>{writes++;assert.equal(name,'wm_board_file_comment_mutate_v1');assert.deepEqual(args,{p_board_id:board,p_item_id:item,p_file_id:file,p_request_id:id,p_action:'post',p_data:data});assert.equal(opts.retryUnauthorized,false);return raw;}},board,item,file,id,'post',data);assert.equal(writes,1);assert.deepEqual(result,raw);});
test('Malformed, foreign, duplicate, orphan and invalid point receipts reject',()=>{for(const bad of [{...raw,fileId:item},{...raw,comments:[comment,comment]},{...raw,comments:[{...comment,x:1.01}]},{...raw,comments:[{...comment,x:null}]},{...raw,comments:[{...comment,id:reply,parentId:id,x:null,y:null,pin:null}]},{...raw,comments:[{...comment,pin:-1}]},{...raw,comments:[{...comment,liked:1}]}])assert.throws(()=>normalizeFileComments(bad,board,item,file));});
test('Unanchored comments and replies retain identities, omit unknown presentation payloads',()=>{const root={...comment,x:null,y:null,pin:null};const row={...root,id:reply,parentId:id,body:'Reply',privateEmail:'hidden@example.com'};const got=normalizeFileComments({...raw,comments:[root,row]},board,item,file);assert.equal(got.comments.length,2);assert.equal(got.comments[1].parentId,id);assert.ok(!JSON.stringify(got).includes('hidden@example.com'));});

test('Rich comments use one canonical signed projection and exact mutation request',async()=>{
 const {loadRichFileComments,mutateRichFileComment}=await import('../board/collaboration/board-file-comments.js');
 const content={version:1,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Review',marks:[{type:'bold'}]}]}]}};
 const root={...comment,updateId:'123',updatedAt:comment.createdAt,richContent:content,mentions:[{id:actor,label:'Owner'}],attachments:[]};
 const target={...raw,richEnabled:true,comments:[root]};let calls=0;
 assert.deepEqual(await loadRichFileComments({rpc:async(name)=>{calls++;assert.equal(name,'wm_board_file_comments_read_v2');return target;}},board,item,file),target);
 const data={body:'Review',richContent:content,mentions:[actor],files:[],x:.25,y:.75};await mutateRichFileComment({rpc:async(name,args,options)=>{calls++;assert.equal(name,'wm_board_file_comment_mutate_v2');assert.deepEqual(args.p_data,data);assert.equal(options.retryUnauthorized,false);return target;}},board,item,file,id,'post',data);
 assert.equal(calls,2);
 const foreign={...root,id:reply,parentId:id,updateId:'124',pin:null,x:null,y:null};assert.throws(()=>normalizeFileComments({...target,comments:[root,foreign]},board,item,file));
 assert.throws(()=>normalizeFileComments({...target,comments:[{...root,attachments:[{id:reply,storagePath:'unsafe'}]}]},board,item,file));
});
test('Only a genuinely missing rich endpoint falls back to legacy comments',async()=>{
 const {loadRichFileComments}=await import('../board/collaboration/board-file-comments.js');let reads=0;
 assert.deepEqual(await loadRichFileComments({rpc:async(name)=>{reads++;if(name.endsWith('_v2'))throw Object.assign(Error('Missing'),{code:'PGRST202'});return raw;}},board,item,file),raw);assert.equal(reads,2);
 await assert.rejects(loadRichFileComments({rpc:async()=>{throw Object.assign(Error('Denied'),{code:'42501'});}},board,item,file));
});

test('Timed video roots retain precise milliseconds; invalid receipts fail',()=>{
 const timed={...comment,timestampMs:4001};
 const result=normalizeFileComments({...raw,videoAnnotations:true,comments:[timed]},board,item,file);
 assert.equal(result.videoAnnotations,true);assert.equal(result.comments[0].timestampMs,4001);
 for(const row of [{...timed,timestampMs:-1},{...timed,timestampMs:1.5},{...timed,timestampMs:604800001},{...timed,timestampMs:'4001'},{...timed,x:null,y:null,pin:null}])assert.throws(()=>normalizeFileComments({...raw,comments:[row]},board,item,file));
});

test('PDF pins require a positive integer page and exclude video timestamp',()=>{
 const pinned={...comment,pageNumber:2};
 const result=normalizeFileComments({...raw,pdfAnnotations:true,comments:[pinned]},board,item,file);
 assert.equal(result.pdfAnnotations,true);assert.equal(result.comments[0].pageNumber,2);
 for(const row of [{...pinned,pageNumber:0},{...pinned,pageNumber:1.5},{...pinned,pageNumber:1000001},{...pinned,pageNumber:'2'},{...pinned,timestampMs:4000},{...pinned,x:null,y:null,pin:null}])assert.throws(()=>normalizeFileComments({...raw,comments:[row]},board,item,file));
});
