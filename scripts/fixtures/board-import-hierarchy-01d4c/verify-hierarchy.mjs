// Diagnostic only: run after exact independent 01D3 core signed+advanced fixture has succeeded in the
// same disposable local stack. No mocked scope, no production endpoints.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable CI runner required');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const local=v=>{const u=new URL(v);assert.ok(['127.0.0.1','localhost'].includes(u.hostname));return u;};
const api=local(status.API_URL).origin,dbUrl=local(status.DB_URL).toString(),anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service&&process.env.BOARD_IMPORT_TEST_DEPS);
assert.equal(local(status.API_URL).port,'54321');assert.equal(local(status.DB_URL).port,'55432');
const {Client}=createRequire(resolve(process.env.BOARD_IMPORT_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl}),held=new Client({connectionString:dbUrl});
const {WORK_MANAGEMENT_WORKSPACE_ID:ws}=await import(resolve('frontend/workspace-identity.js'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function request(path,{token=anon,key=anon,body}={}){
 const r=await fetch(api+path,{signal:AbortSignal.timeout(12000),redirect:'error',method:body===undefined?'GET':'POST',
  headers:{apikey:key,authorization:'Bearer '+token,...(body===undefined?{}:{'content-type':'application/json'})},
  body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,body:await r.json().catch(()=>null)};
}
const rpc=(user,name,body={})=>request('/rest/v1/rpc/'+name,{token:user?.token||anon,body});
const expect=(r,status=200)=>{assert.ok([status].flat().includes(r.status),JSON.stringify({status:r.status,code:r.body?.code,message:r.body?.message}));return r.body;};
const one=async(text,values=[])=> (await db.query(text,values)).rows[0];
async function actor(label,role){
 const email='hierarchy-'+label+'-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const {id}=expect(await request('/auth/v1/admin/users',{token:service,key:service,body:{email,password,email_confirm:true}}),[200,201]);
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set platform_role='employee',status='active'",[id,email,label]);
 if(role){
  await db.query('insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true',[ws,id]);
  await db.query('insert into public.apsyntra_crm_platform_roles(workspace_id,user_id,role,assigned_by) values($1,$2,$3,$2) on conflict(workspace_id,user_id) do update set role=excluded.role',[ws,id,role]);
 }else await db.query('update public.workspace_members set active=false where workspace_id=$1 and user_id=$2',[ws,id]);
 const session=expect(await request('/auth/v1/token?grant_type=password',{body:{email,password}})),user={id,token:session.access_token};
 assert.equal(expect(await request('/auth/v1/user',{token:user.token})).id,id);
 if(role){
  const before=expect(await rpc(user,'wm_auth_access_context'));assert.equal(before.user_id,id);
  if(before.workspace_id!==ws)expect(await rpc(user,'wm_ws01_select',{p_workspace_id:ws,p_expected_workspace_id:before.workspace_id}));
  const after=expect(await rpc(user,'wm_auth_access_context'));assert.equal(after.workspace_id,ws);assert.equal(after.user_id,id);
 }
 return user;
}
async function heldSigned(user,operation,test){
 const claims=JSON.parse(Buffer.from(user.token.split('.')[1],'base64url'));
 await held.query('begin');
 try{
  await held.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)]);
  await held.query('set local role authenticated');
  await held.query("set local statement_timeout='5s'");
  await operation();
  await test();
 }finally{await held.query('rollback');}
}
async function boundedConflict(call,label){
 const start=performance.now(),r=await call(),elapsed=performance.now()-start;
 assert.equal(r.status,409,label);assert.equal(r.body.code,'PT409',label);
 assert.ok(elapsed<2000,label+' exceeded 2s bounded-conflict threshold: '+elapsed);
}
async function lostTransport(user,name,args){
 const path='/rest/v1/rpc/'+name;
 let committed,error;
 const proxy=createServer(async(req,res)=>{
  try{
   assert.equal(req.url,path);assert.equal(req.method,'POST');
   const chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks);
   assert.deepEqual(JSON.parse(body.toString('utf8')),args);
   const upstream=await fetch(api+path,{method:'POST',signal:AbortSignal.timeout(12000),redirect:'error',headers:{apikey:anon,authorization:'Bearer '+user.token,'content-type':'application/json'},body});
   committed={status:upstream.status,body:await upstream.json()};res.socket.destroy();
  }catch(e){error=e;res.socket?.destroy();}
 });
 await new Promise((ok,fail)=>{proxy.once('error',fail);proxy.listen(0,'127.0.0.1',ok)});
 try{
  await assert.rejects(fetch('http://127.0.0.1:'+proxy.address().port+path,{method:'POST',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/json'},body:JSON.stringify(args)}),e=>e instanceof TypeError&&e.cause?.code==='UND_ERR_SOCKET');
  assert.ifError(error);const result=expect(committed);assert.deepEqual(expect(await rpc(user,name,args)),result);return result;
 }finally{proxy.closeAllConnections();await new Promise(ok=>proxy.close(ok));}
}
const sourceFingerprint=async()=> (await db.query(`select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' identity,md5(p.prosrc) body,p.prosecdef,pg_get_userbyid(p.proowner) owner,p.proacl::text acl,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and (p.proname like 'wm_%board%' or p.proname like 'wm_spreadsheet_%' or p.proname like 'work_board_%' or p.proname like 'wm_subitem_%' or p.proname like 'wm_r14%') and p.proname not like 'wm_spreadsheet_hierarchy_%' order by identity`)).rows;
const indexFingerprint=async()=> (await db.query(`select i.indexrelid::regclass::text name,pg_get_indexdef(i.indexrelid) definition,i.indisvalid,i.indisready from pg_index i join pg_class t on t.oid=i.indrelid join pg_namespace n on n.oid=t.relnamespace where n.nspname in ('public','private','storage') and (t.relname like 'work_board_%' or t.relname like 'wm_board_%' or t.relname like 'wm_spreadsheet_%' or n.nspname='storage') and t.relname not like 'wm_spreadsheet_hierarchy_%' order by name`)).rows;
const storageFingerprint=async()=>({
 objects:await one("select count(*)::text n,md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) hash from storage.objects x"),
 policies:(await db.query("select policyname,permissive,roles,cmd,qual,with_check from pg_policies where schemaname='storage' order by tablename,policyname")).rows,
 bucket:(await db.query("select id,public,file_size_limit,allowed_mime_types from storage.buckets order by id")).rows
});
const dataFingerprint=()=>one(`select
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_boards x) boards,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_items x) items,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_groups x) groups,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by item_id,column_id)::text,'[]')) from public.work_board_item_values x) cells,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from private.wm_board_subitems_v1 x) children,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_events x) events`);
await db.connect();await held.connect();
try{
 const migration=await readFile(resolve('supabase/migrations/20270102044617_cp_board_import_hierarchy_receipts_01d4c.sql'));
 assert.equal(sha(migration),'32a6a6c0c7c964327c079cb66e6bcff1afd85b847953b481742835463ee4e306','Exact reviewed SQL hash required');
 assert.equal((await one("select to_regprocedure('public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)') is not null ok")).ok,true);
 assert.equal((await one("select to_regclass('private.wm_spreadsheet_hierarchy_plans_v1') is null ok")).ok,true);
 const beforeSource=await sourceFingerprint(),beforeIndex=await indexFingerprint(),beforeStorage=await storageFingerprint(),beforeData=await dataFingerprint();
 assert.equal((await one("select to_regclass('private.wm_spreadsheet_attachment_receipts_v1') is null absent")).absent,true);
 // Exact actual disposable metadata before candidate mutation. No user data,
 // no function replacement or ACL changes; actual guard remains authoritative.
 const guardCatalog=(await db.query("select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' identity,md5(p.prosrc) raw_md5,md5(replace(p.prosrc,chr(13)||chr(10),chr(10))) lf_md5,p.prosecdef,pg_get_userbyid(p.proowner) owner,p.proacl::text acl,has_function_privilege('authenticated',p.oid,'execute') authenticated,has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('service_role',p.oid,'execute') service from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.proname=any($1::text[]) order by identity",[
 ['wm_create_board_configured','wm_status_assert_copy_safe_v1','wm_spreadsheet_board_create_once','wm_spreadsheet_board_batch_once','wm_import_board_wizard_atomic','wm_import_board_wizard_extended_atomic','wm_spreadsheet_attachment_rows_v1','wm_spreadsheet_attachment_scope','wm_add_board_group','wm_update_board_group','wm_board_subitems_mutate_v1','wm_board_subitems_mutate_v2','wm_board_subitems_read_v2','wm_subitem_scope_v1','wm_board_config_session_active','wm_r142_ordinary_board_v1','wm_r143c_hidden_v1','work_board_normalize_column_config','work_board_normalize_column_shape']])).rows;
 assert.equal(guardCatalog.length,19);
 console.log('HIERARCHY_EXACT_PREREQUISITE_CATALOG',JSON.stringify(guardCatalog));
 // Exact candidate's own production function+ACL guard is NOT skipped here.
 await db.query(migration.toString('utf8'));await db.query("notify pgrst,'reload schema'");
 assert.deepEqual(await sourceFingerprint(),beforeSource);
 assert.deepEqual(await indexFingerprint(),beforeIndex);
 assert.deepEqual(await storageFingerprint(),beforeStorage);
 assert.deepEqual(await dataFingerprint(),beforeData);
 const functions=(await db.query(`select n.nspname,p.proname,p.prosecdef,pg_get_userbyid(p.proowner) owner,has_function_privilege('authenticated',p.oid,'execute') au,has_function_privilege('anon',p.oid,'execute') an,has_function_privilege('service_role',p.oid,'execute') service from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname like 'wm_spreadsheet_hierarchy_%' order by n.nspname,p.proname`)).rows;
 assert.equal(functions.length,9);for(const f of functions){assert.equal(f.owner,'postgres');assert.equal(f.au,f.nspname==='public');assert.equal(f.an,false);assert.equal(f.service,false);assert.equal(f.prosecdef,f.nspname==='public');}
 const tables=(await db.query(`select c.relname,c.relrowsecurity,pg_get_userbyid(c.relowner) owner,has_table_privilege('authenticated',c.oid,'select,insert,update,delete') au,has_table_privilege('anon',c.oid,'select,insert,update,delete') an,has_table_privilege('service_role',c.oid,'select,insert,update,delete') service from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relkind='r' and c.relname like 'wm_spreadsheet_hierarchy_%' order by c.relname`)).rows;
 assert.equal(tables.length,3);for(const t of tables){assert.equal(t.owner,'postgres');assert.equal(t.relrowsecurity,true);assert.equal(t.au,false);assert.equal(t.an,false);assert.equal(t.service,false);}
 assert.equal((await one("select indisvalid and indisready ok from pg_index where indexrelid='private.wm_spreadsheet_hierarchy_children_v1'::regclass")).ok,true);

 const owner=await actor('owner','admin'),viewer=await actor('viewer','viewer'),foreign=await actor('foreign',null);
 const digestName='wm_spreadsheet_hierarchy_digests_v1',createName='wm_spreadsheet_hierarchy_create_once_v1',parentName='wm_spreadsheet_hierarchy_parent_batch_once_v1',
 childName='wm_spreadsheet_hierarchy_subitems_once_v1',progressName='wm_spreadsheet_hierarchy_progress_v1';
 const parentRow={title:'Identical parent',values:{Note:'Identical typed value'}},childPatch={title:'Identical child'};
 let digestResult;
 // Only read-only schema readiness probe retries on exact missing RPC error.
 for(let attempt=0;attempt<20;attempt++){
  digestResult=await rpc(owner,digestName,{p_workspace_id:ws,p_values:[parentRow,childPatch]});
  if(digestResult.status===200)break;
  assert.equal(digestResult.body?.code,'PGRST202');await new Promise(r=>setTimeout(r,100));
 }
 const [rowDigest,childDigest]=expect(digestResult);
 const manifest={contract:'monday-hierarchy-v1',workbookSha256:'a'.repeat(64),typedReviewDigest:'b'.repeat(64),worksheet:'Synthetic',
  sourceRowCount:14,structuralRows:[1,3,5,11,13],review:{complete:true,decisions:[{row:8,action:'retain',reason:'Explicit synthetic value review',mappings:[{sourceRow:8,sourceColumn:2,targetSourceId:'99999',targetRow:4,targetColumn:2,targetColumnName:'Note',value:'Identical typed value',reviewedKey:'Note',reviewedValue:'Identical typed value'}]},{row:9,action:'exclude',reason:'Explicit synthetic footer review'}]},
  mappings:[{source:'Item',action:'item'},{source:'Note',action:'existing',columnName:'Note'}],
  groups:[{sourceRow:2,name:'First group',parents:[{sourceRow:4,sourceId:'99999',ordinal:0,payloadDigest:rowDigest,children:[{sourceRow:6,sourceId:'12',payloadDigest:childDigest},{sourceRow:7,sourceId:'11',payloadDigest:childDigest}]}]},
   {sourceRow:10,name:'Second group',parents:[{sourceRow:12,sourceId:'100',ordinal:1,payloadDigest:rowDigest,children:[{sourceRow:14,sourceId:'13',payloadDigest:childDigest}]}]}]};
 const requestId=randomUUID(),boardName='Disposable hierarchy '+randomUUID();
 const createArgs={p_request_id:requestId,p_workspace_id:ws,p_folder_id:null,p_name:boardName,p_description:'Disposable hierarchy signed acceptance',p_primary_label:'Item',p_columns:[{name:'Note',data_type:'text',config:{}}],p_manifest:manifest};
 const invalid=structuredClone(manifest);invalid.groups[1].parents[0].sourceId='00012';
 expect(await rpc(owner,createName,{...createArgs,p_request_id:randomUUID(),p_manifest:invalid}),400);
 assert.equal(Number((await one('select count(*) from public.work_boards where name=$1',[boardName])).count),0);
 for(const type of ['files','formula','doc','connect']){
  expect(await rpc(owner,createName,{...createArgs,p_request_id:randomUUID(),p_columns:[...createArgs.p_columns,{name:'Unsupported special',data_type:type,config:{}}]}),400);
 }
 assert.equal(Number((await one('select count(*) from public.work_boards where name=$1',[boardName])).count),0);
 const lostCreateArgs={...createArgs,p_request_id:randomUUID(),p_name:'Disposable hierarchy lost create '+randomUUID()};
 const lostCreated=await lostTransport(owner,createName,lostCreateArgs);
 assert.equal(Number((await one('select count(*) from public.work_boards where name=$1',[lostCreateArgs.p_name])).count),1);
 assert.equal(Number((await one('select count(*) from private.wm_spreadsheet_hierarchy_plans_v1 where board_id=$1',[lostCreated.boardId])).count),1);
 // A deliberate exact per-intent holder ensures this is a genuinely contended
 // request, not merely two HTTP calls that might run sequentially.
 await held.query('begin');
 try{
  await held.query("select pg_advisory_xact_lock(hashtextextended($1,0))",['wm_spreadsheet_board:'+owner.id+':'+ws+':'+requestId]);
  await boundedConflict(()=>rpc(owner,createName,createArgs),'actual hierarchy intent holder vs create');
  assert.equal(Number((await one('select count(*) from public.work_boards where name=$1',[boardName])).count),0);
 }finally{await held.query('rollback');}
 // Two exact creates contend; only one physical Board/receipt. Replay identical.
 const creates=await Promise.all([rpc(owner,createName,createArgs),rpc(owner,createName,createArgs)]);
 assert.ok(creates.some(r=>r.status===200));assert.ok(creates.every(r=>[200,409].includes(r.status)));
 const created=expect(await rpc(owner,createName,createArgs)),board=created.boardId;
 for(const result of creates.filter(r=>r.status===200))assert.deepEqual(result.body,created);
 assert.equal(Number((await one('select count(*) from public.work_boards where name=$1',[boardName])).count),1);
 assert.deepEqual((await db.query('select id,title,position from public.work_board_groups where board_id=$1 order by position',[board])).rows.map(g=>[g.id,g.title]),created.groups.map(g=>[g.groupId,g.name]));
 const changedManifest=structuredClone(manifest);changedManifest.groups[0].name='Changed';
 expect(await rpc(owner,createName,{...createArgs,p_manifest:changedManifest}),409);
 const scope={p_request_id:requestId,p_workspace_id:ws,p_board_id:board};
 const revision=async()=> (await one('select updated_at::text t from public.work_boards where id=$1',[board])).t;
 const parentArgs=async(ordinal,contract)=>({...scope,p_expected_updated_at:await revision(),p_payload:{contract,mappings:created.mappings,
  rows:[parentRow],newColumns:[],group:{action:'existing',groupId:created.groups[ordinal].groupId},matches:{behavior:'add-new',scope:'board'},attachmentRowStart:ordinal},
  p_sources:[{sourceRow:ordinal===0?4:12,sourceId:ordinal===0?'99999':'100'}]});
 const firstArgs=await parentArgs(0,'m143-v1');
 expect(await rpc(owner,parentName,{...firstArgs,p_sources:[{sourceRow:12,sourceId:'100'}]}),409);
 const first=await lostTransport(owner,parentName,firstArgs);
 assert.deepEqual(expect(await rpc(owner,parentName,firstArgs)),first);
 const id0=first.createdItemIds[0],secondArgs=await parentArgs(1,'m143-v2');
 const deadlocksBefore=Number((await one('select deadlocks from pg_stat_database where datname=current_database()')).deadlocks);
 // Real signed CAS held in separate PG transaction. It owns item and Board;
 // new hierarchy parent writer must issue one PT409, never wait or overwrite.
 await heldSigned(owner,()=>held.query("select public.wm_set_board_cell_if_current($1,null,to_jsonb('Temporary edit'::text),to_jsonb('Identical parent'::text))",[id0]),
  ()=>boundedConflict(()=>rpc(owner,parentName,secondArgs),'ordinary CAS vs parent import'));
 assert.equal((await one('select title from public.work_board_items where id=$1',[id0])).title,parentRow.title);
 // Actual registered archive workflow owns status/Board/group/item while held.
 const groupRevision=(await one('select updated_at::text t from public.work_board_groups where id=$1',[created.groups[0].groupId])).t;
 await heldSigned(owner,()=>held.query("select public.wm_r143_group_lifecycle_v2($1,$2,$3,$4,'archive',1)",[ws,board,created.groups[0].groupId,groupRevision]),
  ()=>boundedConflict(()=>rpc(owner,parentName,secondArgs),'group lifecycle vs parent import'));
 const second=expect(await rpc(owner,parentName,secondArgs));
 assert.deepEqual(expect(await rpc(owner,parentName,secondArgs)),second);
 const id1=second.createdItemIds[0];assert.notEqual(id0,id1);
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope)).rows.map(r=>r.itemId),[id0,id1]);
 assert.equal(Number((await one("select count(*) from public.work_board_item_values v join public.work_board_items i on i.id=v.item_id where i.board_id=$1 and v.value=to_jsonb('Identical typed value'::text)",[board])).count),2);
 // A changed payload digest matching the missing retained cell must not
 // bypass its separate frozen retained-value digest.
 const missing={title:parentRow.title,values:{}};
 const [missingDigest]=expect(await rpc(owner,digestName,{p_workspace_id:ws,p_values:[missing]}));
 const retainedPlan=structuredClone(manifest);retainedPlan.groups[0].parents[0].payloadDigest=missingDigest;
 const retainedId=randomUUID(), retainedBoard=expect(await rpc(owner,createName,{...createArgs,p_request_id:retainedId,p_name:'Disposable retained omission '+randomUUID(),p_manifest:retainedPlan}));
 const beforeRetained=await dataFingerprint();
 const omitted={p_request_id:retainedId,p_workspace_id:ws,p_board_id:retainedBoard.boardId,p_expected_updated_at:(await one('select updated_at::text t from public.work_boards where id=$1',[retainedBoard.boardId])).t,p_payload:{contract:'m143-v1',mappings:retainedBoard.mappings,rows:[missing],newColumns:[],group:{action:'existing',groupId:retainedBoard.groups[0].groupId},matches:{behavior:'add-new',scope:'board'},attachmentRowStart:0},p_sources:[{sourceRow:4,sourceId:'99999'}]};
 expect(await rpc(owner,parentName,omitted),409);assert.deepEqual(await dataFingerprint(),beforeRetained);
 const children=[{sourceRow:6,sourceId:'12',patch:childPatch},{sourceRow:7,sourceId:'11',patch:childPatch}];
 const childArgs={...scope,p_parent_source_id:'99999',p_parent_id:id0,p_expected_updated_at:await revision(),p_children:children};
 expect(await rpc(owner,childName,{...childArgs,p_parent_id:id1}),403);
 expect(await rpc(owner,childName,{...childArgs,p_children:[...children].reverse()}),409);
 await heldSigned(owner,()=>held.query("select public.wm_set_board_cell_if_current($1,null,to_jsonb('Temporary edit'::text),to_jsonb('Identical parent'::text))",[id0]),
  ()=>boundedConflict(()=>rpc(owner,childName,childArgs),'ordinary CAS vs child import'));
 await heldSigned(owner,()=>held.query("select public.wm_board_subitems_mutate_v2($1,$2,'create',null,null,$3)",[board,id0,JSON.stringify({title:'Temporary ordinary child'})]),
  ()=>boundedConflict(()=>rpc(owner,childName,childArgs),'ordinary subitem vs child import'));
 const childGroupRevision=(await one('select updated_at::text t from public.work_board_groups where id=$1',[created.groups[0].groupId])).t;
 await heldSigned(owner,()=>held.query("select public.wm_r143_group_lifecycle_v2($1,$2,$3,$4,'archive',1)",[ws,board,created.groups[0].groupId,childGroupRevision]),
  ()=>boundedConflict(()=>rpc(owner,childName,childArgs),'group lifecycle vs child import'));
 const attempts=await Promise.all([rpc(owner,childName,childArgs),rpc(owner,childName,childArgs)]);
 assert.ok(attempts.some(r=>r.status===200));assert.ok(attempts.every(r=>[200,409].includes(r.status)));
 const saved=expect(await rpc(owner,childName,childArgs));assert.deepEqual(saved.children.map(x=>x.sourceId),['12','11']);
 for(const r of attempts.filter(r=>r.status===200))assert.deepEqual(r.body,saved);
 assert.equal(new Set(saved.children.map(x=>x.subitemId)).size,2);
 // Later ordinary signed child edit must not be overwritten by historical replay.
 const view=expect(await rpc(owner,'wm_board_subitems_read_v2',{p_board_id:board,p_parent_id:id0}));
 const existing=view.items.find(x=>x.id===saved.children[0].subitemId);assert.ok(existing);
 expect(await rpc(owner,'wm_board_subitems_mutate_v2',{p_board_id:board,p_parent_id:id0,p_action:'update',p_id:existing.id,p_expected_updated_at:existing.updated_at,p_patch:{title:'Newer child'}}));
 assert.deepEqual(expect(await rpc(owner,childName,childArgs)),saved);
 const after=expect(await rpc(owner,'wm_board_subitems_read_v2',{p_board_id:board,p_parent_id:id0}));
 assert.equal(after.items.find(x=>x.id===existing.id).title,'Newer child');
 const thirdArgs={...scope,p_parent_source_id:'100',p_parent_id:id1,p_expected_updated_at:await revision(),p_children:[{sourceRow:14,sourceId:'13',patch:childPatch}]};
 const third=await lostTransport(owner,childName,thirdArgs);assert.equal(third.children.length,1);assert.deepEqual(expect(await rpc(owner,childName,thirdArgs)),third);
 const progress=expect(await rpc(owner,progressName,scope));assert.equal(progress.parents.length,2);assert.equal(progress.children.length,3);
 assert.deepEqual(progress.parents,[
  {sourceRow:4,sourceId:'99999',ordinal:0,itemId:id0,groupId:created.groups[0].groupId},
  {sourceRow:12,sourceId:'100',ordinal:1,itemId:id1,groupId:created.groups[1].groupId}
 ]);
 assert.deepEqual(progress.children,[
  {sourceRow:6,sourceId:'12',subitemId:saved.children[0].subitemId,parentId:id0},
  {sourceRow:7,sourceId:'11',subitemId:saved.children[1].subitemId,parentId:id0},
  {sourceRow:14,sourceId:'13',subitemId:third.children[0].subitemId,parentId:id1}
 ]);
 const actualChildren=(await db.query('select s.id,s.parent_id from private.wm_board_subitems_v1 s join public.work_board_items i on i.id=s.parent_id where i.board_id=$1 order by s.id',[board])).rows;
 assert.deepEqual(actualChildren,progress.children.map(c=>({id:c.subitemId,parent_id:c.parentId})).sort((a,b)=>a.id.localeCompare(b.id)));

 assert.equal(Number((await one("select count(*) from public.work_board_events where board_id=$1 and event_type='subitem.create'",[board])).count),3);
 assert.equal(Number((await one('select count(*) from public.work_board_items where board_id=$1',[board])).count),2);
 assert.equal(Number((await one('select count(*) from private.wm_board_subitems_v1 s join public.work_board_items i on i.id=s.parent_id where i.board_id=$1',[board])).count),3);
 assert.equal(Number((await one("select count(*) from public.work_board_events where board_id=$1 and event_type='group.created'",[board])).count),1);
 await db.query("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'viewer',$3) on conflict(board_id,user_id) do update set role='viewer'",[board,viewer.id,owner.id]);
 for(const user of [viewer,foreign,null]){
  expect(await rpc(user,progressName,scope),[401,403]);expect(await rpc(user,childName,childArgs),[401,403]);
 }
 const sid=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id;
 await db.query('delete from auth.sessions where id=$1',[sid]);expect(await rpc(owner,progressName,scope),[401,403]);expect(await rpc(owner,childName,childArgs),[401,403]);
 await db.query('select pg_stat_clear_snapshot()');
 assert.equal(Number((await one('select deadlocks from pg_stat_database where datname=current_database()')).deadlocks),deadlocksBefore);
 assert.deepEqual(await sourceFingerprint(),beforeSource);assert.deepEqual(await indexFingerprint(),beforeIndex);assert.deepEqual(await storageFingerprint(),beforeStorage);
 console.log('GENUINE_HIERARCHY_CORE_SIGNED_PASS',JSON.stringify({groups:2,parents:2,children:3,exactIds:true,typedValues:true,replay:true,actualLostTransportCreateParentChild:true,scopeDenials:true,standaloneSpecialDenied:true,retainedValueOmissionDenied:true,existingAclAndBodiesUnchanged:true,existingIndexesUnchanged:true,storageUntouched:true,ordinaryCASConflict:true,groupLifecycleConflict:true,nativeSubitemConflict:true,deadlockDelta:0}));
}finally{await held.end();await db.end();}
