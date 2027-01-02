import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function verifyCore({ctx,ws,request,sha,readFile,verifyMatchModes,fixed,pair,rows,aclSnapshot,indexes,dbDeadlocks,verifyBoardStorageDependencyCatalog,unchangedBodies}) {
 const {sql,first,actor,rpc,expect}=ctx;
 const record=await readFile('supabase/migrations/20270102012029_cp_board_import_identified_row_receipt_core_01d3.sql');
 assert.equal(sha(record),'b946b5f955789db3fe47f989d1473fd442816406eb3689a0fab0f9ae0004a226');
 const aclBefore=await aclSnapshot(), beforeRows=await rows(), beforeIndex=await indexes(), beforeDeadlocks=await dbDeadlocks();
 const signatureBefore=await unchangedBodies();
 const storage=async()=>await first("select count(*)::text n,md5(coalesce(jsonb_agg(to_jsonb(o) order by id)::text,'[]')) hash from storage.objects o");
 const stored=await storage();
 assert.equal((await first("select md5(prosrc) body from pg_proc where oid='public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb)'::regprocedure")).body,'b2942a873de5b721ed92dd4fd529df2b');
 assert.deepEqual(await pair(),['bf41271e7874c5e0e4b4e3d5366c45ee','f9341dac934b53d09b45576ac3bee54a']);
 await sql(record.toString('utf8'));
 assert.deepEqual(await pair(),['a329831abda92f8ac1974ea433f25088','ea03c64737bf6f3d57c6d9513c724e3b']);
 assert.deepEqual(await rows(),beforeRows,'core migration modified data');
 assert.deepEqual(await indexes(),beforeIndex);
 assert.deepEqual(await aclSnapshot(),aclBefore);
 const intended={
 'public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb)':['3d097286b1bb836b4205a3d0ef9e5ad7',true],
 'private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid)':['56204b3195e62c0ad5d40317d3341b58',false],
 'public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)':['42aaba0e36faec4b46ef94c03896a22a',true]};
 for(const [sig,[body,auth]] of Object.entries(intended)){
   const x=await first("select md5(prosrc) body,has_function_privilege('authenticated',oid,'execute') au,has_function_privilege('anon',oid,'execute') an,has_function_privilege('service_role',oid,'execute') service,pg_get_userbyid(proowner) owner from pg_proc where oid=to_regprocedure($1)",[sig]);
   assert.deepEqual(x,{body,au:auth,an:false,service:false,owner:'postgres'});
 }
 assert.equal((await first("select to_regclass('private.wm_spreadsheet_attachment_receipts_v1') is null absent")).absent,true);
 const actualOther=await unchangedBodies();
 assert.deepEqual(actualOther.filter(x=>x.identity!=='public.wm_spreadsheet_board_batch_once'),signatureBefore.filter(x=>x.identity!=='public.wm_spreadsheet_board_batch_once'));
 const afterModes=await verifyMatchModes(ctx,'position-row-receipt-core');
 assert.deepEqual(afterModes.summaries,fixed.summaries,'old native matching shape/semantics changed');
 const owner=await actor('row-core-owner',{role:'admin'}), viewer=await actor('row-core-viewer',{role:'viewer'}), outsider=await actor('row-core-foreign',{member:false});
 const create=async(label)=>{
  const id=randomUUID(), args={p_request_id:id,p_workspace_id:ws,p_folder_id:null,p_name:'Disposable identified core '+label+' '+id,p_description:'Synthetic signed receipt-only proof',p_primary_label:'Item',p_columns:[{name:'Reference',data_type:'text',config:{}}],p_source_digest:sha(Buffer.from(id))};
  const board=expect(await rpc(owner,'wm_spreadsheet_board_create_once',args));
  assert.equal(expect(await rpc(owner,'wm_spreadsheet_board_create_once',args)),board);
  const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
  return {id,board,group};
 };
 const scope=x=>({p_request_id:x.id,p_workspace_id:ws,p_board_id:x.board});
 const batch=async(x,contract,start,group=x.group)=>({...scope(x),p_expected_updated_at:(await first('select updated_at::text rev from public.work_boards where id=$1',[x.board])).rev,p_payload:{contract,mappings:[{source:'Item',action:'item'}],newColumns:[],group:{action:'existing',groupId:group},matches:{behavior:'add-new',scope:'board'},rows:[{title:'Duplicate',values:{}},{title:'Duplicate',values:{}}],...(start===null?{}:{attachmentRowStart:start})}});
 const read=async(person,x)=>rpc(person,'wm_spreadsheet_attachment_rows_v1',scope(x));
 const run=(person,p)=>rpc(person,'wm_spreadsheet_board_batch_once',p);
 const x=await create('cross-group');
 const g2=expect(await rpc(owner,'wm_add_board_group',{p_board_id:x.board,p_title:'Other group'}));
 const p1=await batch(x,'m143-v1',0), result1=expect(await run(owner,p1)); // successful ACK deliberately discarded from subsequent logic
 assert.equal(result1.created,2);
 const p1Retry=expect(await run(owner,p1)); assert.deepEqual(p1Retry,result1);
 const p2=await batch(x,'m143-v2',2,g2), result2=expect(await run(owner,p2)); assert.deepEqual(expect(await run(owner,p2)),result2);
 const ids=[...result1.createdItemIds,...result2.createdItemIds];assert.equal(ids.length,4);assert.equal(new Set(ids).size,4);
 const map=expect(await read(owner,x));assert.deepEqual(map.rows,ids.map((itemId,ordinal)=>({itemId,ordinal})));
 const persisted=(await sql("select id,group_id,title,position from public.work_board_items where board_id=$1 order by group_id,position,id",[x.board])).rows;
 assert.equal(persisted.length,4);for(const [i,id] of ids.entries()){const item=persisted.find(p=>p.id===id);assert.equal(item.group_id,i<2?x.group:g2);assert.equal(item.title,'Duplicate');}
 assert.equal(Number((await first("select count(*) n from private.wm_spreadsheet_board_batches where actor_id=$1 and workspace_id=$2 and request_id=$3",[owner.id,ws,x.id])).n),2);
 // Receipt immutability after an ordinary position change: real seeded database
 // fixture deliberately mutates only disposable synthetic rows through SQL.
 await sql('update public.work_board_items set position=99-position where board_id=$1',[x.board]);
 assert.deepEqual(expect(await read(owner,x)),map);
 const stale=await batch(x,'m143-v2',1,g2);expect(await run(owner,stale),409);
 const unmarked=await batch(x,'m143-v1',null);expect(await run(owner,unmarked),409);
 assert.deepEqual(expect(await read(owner,x)),map);
 for(const p of [viewer,outsider,null]){const r=await read(p,x);assert.ok([401,403,404].includes(r.status),JSON.stringify(r));const w=await run(p,await batch(x,'m143-v2',4,g2));assert.ok([401,403,404].includes(w.status),JSON.stringify(w));}
 const legacy=await create('legacy');
 const ordinary=expect(await run(owner,await batch(legacy,'m143-v2',null)));
 assert.equal('createdItemIds' in ordinary,false);assert.equal('attachmentRowStart' in ordinary,false);
 expect(await run(owner,await batch(legacy,'m143-v1',2)),409);expect(await read(owner,legacy),409);
 expect(await request('/auth/v1/logout',{token:owner.token,method:'POST'}),[200,204]);
 const revoked=await read(owner,x);assert.ok([401,403].includes(revoked.status),JSON.stringify(revoked));
 const revokedWrite=await run(owner,await batch(x,'m143-v1',4));assert.ok([401,403].includes(revokedWrite.status),JSON.stringify(revokedWrite));
 assert.deepEqual(await storage(),stored);assert.deepEqual(await indexes(),beforeIndex);
 assert.deepEqual(await aclSnapshot(),aclBefore);assert.equal(await dbDeadlocks(),beforeDeadlocks);
 await verifyBoardStorageDependencyCatalog();
 console.log('GENUINE_ROW_RECEIPT_CORE_PASS',{sourceSha:sha(record),priorModeParity:true,positionFixed:true,identifiedRows:4,actualSignedReplay:true,existingAclUnchanged:true,storageUntouched:true,indexUntouched:true});
}
