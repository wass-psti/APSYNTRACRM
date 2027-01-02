// Diagnostic-only helper. Caller uses a disposable local GoTrue/PostgREST/Storage
// stack after the qualified unified creator and exact shared row/cell scope.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {BoardDocImages,loadBoardDoc,saveBoardDoc,removeBoardDoc} from '../../../frontend/board/collaboration/board-docs.js';
import {reviewDocCopy,reviewedDocPayload,copyReviewedDoc,remapDocImages} from '../../../frontend/board/import/spreadsheet-doc-copy.ts';
import {normalizeBoardDoc} from '../../../frontend/board/collaboration/ui/board-update-document.ts';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const uuid=()=>randomUUID();
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0q0AAAAASUVORK5CYII=','base64');

export async function verifyDocValues({db,held,apiOrigin,anon,workspaceId,owner,foreign,viewer}){
 assert.equal(process.env.GITHUB_ACTIONS,'true');const origin=new URL(apiOrigin);
 assert.equal(origin.hostname,'127.0.0.1');assert.equal(origin.port,'54321');
 assert.ok(owner.token&&anon&&foreign.token&&viewer.token);
 const request=async(user,path,body)=>{
  const r=await fetch(origin.origin+path,{method:body===undefined?'GET':'POST',redirect:'error',
   headers:{apikey:anon,Authorization:'Bearer '+(user?.token||anon),...(body===undefined?{}:{'Content-Type':'application/json'})},
   body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw Object.assign(Error(data?.message||'Signed request rejected'),{status:r.status,code:data?.code});
  return data;
 };
 const rpc=(u,n,a)=>request(u,'/rest/v1/rpc/'+n,a);
 const hashValue=async(value)=>(await rpc(owner,'wm_spreadsheet_hierarchy_digests_v1',{p_workspace_id:workspaceId,p_values:[value]}))[0];
 const api={rpc:(n,a)=>rpc(owner,n,a),context:()=>rpc(owner,'wm_auth_access_context',{}),board:id=>rpc(owner,'wm_get_board_shell',{p_board_id:id})};
 const auth={userId:owner.id,isSignedIn:true,getVerifiedUser:()=>request(owner,'/auth/v1/user'),token:async()=>owner.token};
 assert.equal((await auth.getVerifiedUser()).id,owner.id);
 const markers=new Map(),ownedLocks=new Set();let loseUpload=false,loseCopy=false,uploads=0;
 const env={api,auth,workspaceId,current:()=>true,storage:{getItem:k=>markers.get(k)??null,setItem:(k,v)=>markers.set(k,v),removeItem:k=>markers.delete(k)},
  locks:{request:async(k,_o,run)=>{if(ownedLocks.has(k))return run(null);ownedLocks.add(k);try{return await run({name:k})}finally{ownedLocks.delete(k)}}},
  mediaStore:(boardId,itemId)=>new BoardDocImages(auth,boardId,itemId,{baseUrl:origin.origin,apiKey:anon,current:()=>true,fetchImpl:async(url,opts)=>{
   assert.ok(url.startsWith(origin.origin+'/storage/v1/'));assert.notEqual(opts.method,'DELETE');
   if(opts.method==='POST'){assert.equal(opts.headers['x-upsert'],'false');uploads++;}
   const response=await fetch(url,opts);
   if(opts.method==='POST'&&response.ok&&loseUpload){loseUpload=false;await response.arrayBuffer();throw Error('lost actual image acknowledgement');}
   return response;
  }})};
 // Actual native ordinary source board, Doc column and signed native save.
 const sb=await rpc(owner,'wm_create_board_configured',{p_name:'Doc source '+uuid(),p_description:'Disposable source',p_columns:[{name:'Note',data_type:'text',config:{}}]});
 const sourceShell=await api.board(sb);
 const scResult=await rpc(owner,'wm_board_schema_mutate',{p_board_id:sb,p_expected_updated_at:sourceShell.board.updated_at,p_action:'create',p_column_id:null,p_name:'Document',p_data_type:'doc',p_config:{},p_visible:true,p_confirm_delete:false});
 const sc=scResult.column_id,si=await rpc(owner,'wm_add_board_item',{p_board_id:sb,p_group_id:sourceShell.groups[0].id,p_title:'Duplicate title'});
 const sd=uuid(),key=uuid(),sourcePath=await env.mediaStore(sb,si).upload(sc,key,new File([PNG],'sample.png',{type:'image/png'}));
 const content=normalizeBoardDoc({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Original '+key+'x'.repeat(960000),marks:[{type:'bold'}]},{type:'attachmentImage',attrs:{fileKey:key,width:75,alt:'Original image'}}]}]}).document;
 assert.ok(Buffer.byteLength(JSON.stringify(content))>262144&&Buffer.byteLength(JSON.stringify(content))<1000000);
 const title='Original Doc';
 await saveBoardDoc(api,sb,si,sc,{id:sd,revision:0,title,content,images:{[key]:sourcePath}});
 const before=await loadBoardDoc(api,sb,si,sc);
 assert.ok(before.doc?.revision===1);assert.deepEqual(Buffer.from(await (await env.mediaStore(sb,si).read(sourcePath)).arrayBuffer()),PNG);
 const digestArgs={p_workspace_id:workspaceId,p_board_id:sb,p_item_id:si,p_column_id:sc,p_doc_id:sd,p_revision:1};
 const signedSeal=await rpc(owner,'wm_spreadsheet_doc_source_digest_v2',digestArgs);
 assert.match(signedSeal.snapshotDigest,/^[0-9a-f]{64}$/);assert.equal(signedSeal.revision,1);
 assert.ok(!('content' in signedSeal)&&!('images' in signedSeal));
 await assert.rejects(rpc(owner,'wm_spreadsheet_doc_source_digest_v2',{...digestArgs,p_revision:2}),e=>e.status===409);
 for(const u of [foreign,null])await assert.rejects(rpc(u,'wm_spreadsheet_doc_source_digest_v2',digestArgs),e=>[401,403].includes(e.status));
 const review0=await reviewDocCopy(env,{boardId:sb,itemId:si,columnId:sc,docId:sd,title},0,2,0);
 const review1=await reviewDocCopy(env,{boardId:sb,itemId:si,columnId:sc,docId:sd,title},1,3,0);
 const requestId=uuid(),rows=Array.from({length:4},()=>({title:'Duplicate title',values:{}}));
 const plan={contract:'wm-spreadsheet-review-v2',complete:true,workbookSha256:'a'.repeat(64),
  columns:[{name:'Copied Doc',data_type:'doc',config:{}}],rows:await Promise.all(rows.map(async(row,ordinal)=>({ordinal,sourceRow:ordinal+2,payloadDigest:await hashValue(row)}))),
  cells:[...await Promise.all([review0,review1].map(async(r)=>({ordinal:r.ordinal,sourceRow:r.sourceRow,position:0,action:'explicit',payloadDigest:await hashValue(reviewedDocPayload(r))}))),
   {ordinal:2,sourceRow:4,position:0,action:'blank',payloadDigest:await hashValue({action:'blank'})},
   {ordinal:3,sourceRow:5,position:0,action:'excluded',reason:'Explicit fixture exclusion',payloadDigest:await hashValue({action:'excluded',reason:'Explicit fixture exclusion'})}]};
 const createArgs={p_request_id:requestId,p_workspace_id:workspaceId,p_folder_id:null,p_name:'Doc copied '+uuid(),p_description:'Disposable copy',p_primary_label:'Item',p_plan:plan};
 const create=await rpc(owner,'wm_spreadsheet_review_create_once_v2',createArgs);assert.deepEqual(await rpc(owner,'wm_spreadsheet_review_create_once_v2',createArgs),create);
 const tc=create.columns[0].id;assert.match(create.columns[0].columnKey,/^custom_[a-f0-9]{32}$/);
 // The shared flat reviewed core owns each immutable source ordinal and row.
 const batch={p_workspace_id:workspaceId,p_request_id:requestId,p_board_id:create.boardId,p_expected_updated_at:create.updatedAt,
  p_payload:{contract:'m143-v2',attachmentRowStart:0,rows,matches:{behavior:'add-new'},group:{action:'existing',groupId:create.groups[0].groupId},
   newColumns:[],mappings:[{source:'Item',action:'item'}]},p_sources:rows.map((_,ordinal)=>({ordinal,sourceRow:ordinal+2}))};
 const rowReceipt=await rpc(owner,'wm_spreadsheet_review_flat_batch_once_v2',batch);
 assert.equal(rowReceipt.createdItemIds.length,4);assert.equal(new Set(rowReceipt.createdItemIds).size,4);assert.notEqual(rowReceipt.createdItemIds[0],rowReceipt.createdItemIds[1]);
 assert.deepEqual(await rpc(owner,'wm_spreadsheet_review_flat_batch_once_v2',batch),rowReceipt);
 await rpc(owner,'wm_spreadsheet_review_complete_rows_v2',{p_workspace_id:workspaceId,p_request_id:requestId,p_board_id:create.boardId});
 const mapped=await Promise.all([review0,review1].map(async r=>await rpc(owner,'wm_spreadsheet_review_cell_check_v2',
  {p_workspace_id:workspaceId,p_request_id:requestId,p_board_id:create.boardId,p_ordinal:r.ordinal,p_item_id:rowReceipt.createdItemIds[r.ordinal],
   p_column_id:tc,p_expected_type:'doc',p_reviewed_payload:reviewedDocPayload(r)})));
 assert.deepEqual(mapped.map(r=>[r.ordinal,r.sourceRow]),[[0,2],[1,3]]);
 const target=async(ordinal)=>({workspaceId,requestId,boardId:create.boardId,itemId:mapped[ordinal].itemId,columnId:tc,sourceDigest:create.digest,
  expectedUpdatedAt:(await api.board(create.boardId)).board.updated_at});
 let lastArgs;const originalRpc=api.rpc;api.rpc=async(n,a)=>{const result=await originalRpc(n,a);if(n==='wm_spreadsheet_doc_copy_once_v2'){lastArgs=a;if(loseCopy){loseCopy=false;throw Error('lost actual native Doc acknowledgement');}}return result;};
 const initial=await target(0),priorUploads=uploads;
 // Record genuine private authenticated GET error before any upload. Do not
 // broaden missing-object classification based on an imagined response.
 const unusedPath=create.boardId+'/'+initial.itemId+'/doc-'+tc+'-'+uuid();
 await assert.rejects(env.mediaStore(create.boardId,initial.itemId).read(unusedPath),e=>{
  console.log('GENUINE_NATIVE_DOC_MISSING_OBJECT',{status:e.status,code:e.code});
  return e.status===404||(e.status===400&&['not_found','NoSuchKey'].includes(e.code));
 });
 // Fixture-only source lifecycle revocation (restore immediately). No new ACL
 // or source record rule is introduced; both seal and copy must fail closed.
 await db.query('update public.work_boards set archived_at=clock_timestamp() where id=$1',[sb]);
 try{
  await assert.rejects(rpc(owner,'wm_spreadsheet_doc_source_digest_v2',digestArgs),e=>e.status===403);
  await assert.rejects(copyReviewedDoc(env,initial,review0,{docCommitEnabled:true}));assert.equal(uploads,priorUploads);
 }finally{await db.query('update public.work_boards set archived_at=null where id=$1',[sb]);}
 await assert.rejects(copyReviewedDoc(env,{...initial,itemId:mapped[1].itemId},review0,{docCommitEnabled:true}));assert.equal(uploads,priorUploads);
 await assert.rejects(copyReviewedDoc(env,initial,{...review0,sourceRow:999},{docCommitEnabled:true}));assert.equal(uploads,priorUploads);
 for(const ordinal of [2,3]){
  const review={...review0,ordinal,sourceRow:ordinal+2};
  const attempt={...initial,itemId:rowReceipt.createdItemIds[ordinal]};
  await assert.rejects(copyReviewedDoc(env,attempt,review,{docCommitEnabled:true}));assert.equal(uploads,priorUploads);
  assert.equal((await loadBoardDoc(api,create.boardId,attempt.itemId,tc)).doc,null);
 }
 loseUpload=true;loseCopy=true;
 await assert.rejects(copyReviewedDoc(env,initial,review0,{docCommitEnabled:true}),/lost actual native Doc acknowledgement/);
 const first=await copyReviewedDoc(env,await target(0),review0,{docCommitEnabled:true});assert.equal(uploads,priorUploads+1);
 assert.deepEqual(await originalRpc('wm_spreadsheet_doc_copy_once_v2',lastArgs),first.receipt);
 // Reuse the verified unified runner's already-open independent PG client.
 assert.ok(held&&held!==db);await held.query('begin');try{
  await held.query('select pg_advisory_xact_lock(hashtextextended($1,0))',['wm_spreadsheet_board:'+owner.id+':'+workspaceId+':'+requestId]);
  await assert.rejects(originalRpc('wm_spreadsheet_doc_copy_once_v2',lastArgs),e=>e.status===409);
 }finally{await held.query('rollback');}
 assert.equal(uploads,priorUploads+1);
 for(const u of [viewer,foreign,null])await assert.rejects(rpc(u,'wm_spreadsheet_doc_copy_once_v2',lastArgs),e=>[401,403].includes(e.status));
 const second=await copyReviewedDoc(env,await target(1),review1,{docCommitEnabled:true});assert.equal(uploads,priorUploads+2);
 assert.notEqual(first.receipt.docId,second.receipt.docId);
 for(const [ordinal,r] of [[0,first.receipt],[1,second.receipt]]){
  const actual=(await loadBoardDoc(api,create.boardId,mapped[ordinal].itemId,tc)).doc;
  assert.equal(actual.id,r.docId);assert.equal(actual.revision,1);assert.notEqual(actual.id,sd);
  const destKey=Object.keys(actual.images)[0],proof={...review0.images[0],targetKey:destKey};
  assert.notEqual(destKey,key);assert.deepEqual(actual.content,remapDocImages(content,[proof]));
  const actualBytes=Buffer.from(await (await env.mediaStore(create.boardId,mapped[ordinal].itemId).read(actual.images[destKey])).arrayBuffer());
  assert.equal(sha(actualBytes),sha(PNG));assert.deepEqual(actualBytes,PNG);
 }
 assert.deepEqual(await loadBoardDoc(api,sb,si,sc),before);
 const receiptCount=await db.query('select count(*)::int n from private.wm_spreadsheet_doc_receipts_v1 where actor_id=$1 and workspace_id=$2 and request_id=$3',[owner.id,workspaceId,requestId]);
 assert.equal(receiptCount.rows[0].n,2);
 const firstDoc=(await loadBoardDoc(api,create.boardId,mapped[0].itemId,tc)).doc;
 await saveBoardDoc(api,create.boardId,mapped[0].itemId,tc,{...firstDoc,title:'Edited independently'});
 await assert.rejects(copyReviewedDoc(env,await target(0),review0,{docCommitEnabled:true}),/Destination Doc changed/);
 const paths=await removeBoardDoc(api,create.boardId,mapped[0].itemId,tc,firstDoc.id);assert.deepEqual(paths,Object.values(firstDoc.images));assert.deepEqual(await loadBoardDoc(api,sb,si,sc),before);
 assert.deepEqual(Buffer.from(await (await env.mediaStore(sb,si).read(sourcePath)).arrayBuffer()),PNG);
 console.log('GENUINE_UNIFIED_DOC_VALUES_PASS',{rows:4,explicitRows:2,blankExcludedDenied:true,heldIntentLock409:true,oneBoard:true,exactOriginal:true,nativeCustomColumn:true,sourceRevision:1,nativeCapacityBytes:Buffer.byteLength(JSON.stringify(content)),sourceLifecycleRevocationDenied:true,uniqueReceipts:2,uniqueUploads:2,byteIdentical:true,lostUpload:true,lostSave:true,wrongRowDenied:true,viewerForeignAnonDenied:true,sourceUnchanged:true,destEditDeleteIndependent:true});
}
