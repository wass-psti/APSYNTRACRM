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
const draftDir=resolve('scripts/fixtures/board-import-unified-01d5');
const previewName='wm_spreadsheet_connect_prospective_v2',createName='wm_spreadsheet_review_create_once_v2';
const uuid=()=>randomUUID();
const hashValue=async(user,value)=>expect(await rpc(user,'wm_spreadsheet_hierarchy_digests_v1',{p_workspace_id:ws,p_values:[value]}))[0];
async function createNative(u,name,columns){return expect(await rpc(u,'wm_create_board_configured',{p_name:name,p_description:'Disposable typed import target',p_columns:columns}));}
const col=(name,type,extra={})=>({name,data_type:type,config:{},...extra});
const targetSnapshot=async(ids)=>one(`select
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_boards x where x.id=any($1::uuid[])) boards,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_columns x where x.board_id=any($1::uuid[])) columns,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_events x where x.board_id=any($1::uuid[])) events,
 (select count(*)::integer from private.wm_board_connections_v1 x where x.board_a=any($1::uuid[]) or x.board_b=any($1::uuid[])) links`,[ids]);
const actualColumns=async(board)=>(await db.query('select id::text,name,data_type type,position,column_key as "columnKey",config,system_key from public.work_board_columns where board_id=$1 order by position',[board])).rows;
const scopeData=async(name,r)=>one(`select (select count(*)::integer from public.work_boards where name=$1) boards,
 (select count(*)::integer from private.wm_spreadsheet_board_intents where request_id=$2) intents,
 (select count(*)::integer from private.wm_spreadsheet_review_plans_v2 where request_id=$2) plans`,[name,r]);
const noCreation=async(args)=>assert.deepEqual(await scopeData(args.p_name,args.p_request_id),{boards:0,intents:0,plans:0});
const cols15=['text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','files','doc','connect','formula'];
const blankSetup={action:'excluded',reason:'Explicit synthetic exclusion'};
const allSpecialForDeny=()=>[col('Document','doc')];
async function plan(user,cols,{h=null,rows=null}={}){
 const scalarDigest=await hashValue(user,{title:'Exact source parent',values:{}});
 const blankDigest=await hashValue(user,{action:'blank'});
 const listed=rows??[{ordinal:0,sourceRow:2,payloadDigest:scalarDigest}];
 return {contract:'wm-spreadsheet-review-v2',complete:true,workbookSha256:'a'.repeat(64),columns:cols,rows:listed,
 cells:listed.flatMap(row=>cols.flatMap((c,position)=>['files','doc','connect'].includes(c.data_type)?[{ordinal:row.ordinal,sourceRow:row.sourceRow,position,action:'blank',payloadDigest:blankDigest}]:[])),...(h?{hierarchy:h}:{})};
}
const args=(name,p,r=uuid())=>({p_request_id:r,p_workspace_id:ws,p_folder_id:null,p_name:name,p_description:'Disposable unified create',p_primary_label:'Item',p_plan:p});
await db.connect();await held.connect();
try{
 const prospective=await readFile(resolve(draftDir,'prospective-connect-review.sql'));
 const unified=await readFile(resolve(draftDir,'unified-creator.sql'));
 assert.equal(sha(prospective),'c27fcc1358d36c210988e95dcf4175a0daaf25db107379d454dc15104661d6a1');
 assert.equal(sha(unified),'227b440ae95ac643a97bcf2c555c520fc194c7780d91fe0d2703bde2b43bc3ee');
 const hierarchyCatalog=async()=> (await db.query("select p.oid::regprocedure::text identity,md5(p.prosrc) body,p.proacl::text acl,p.prosecdef,pg_get_userbyid(p.proowner) owner from pg_proc p where p.proname like 'wm_spreadsheet_hierarchy_%' order by identity")).rows;
 const hierarchyBefore=await hierarchyCatalog();
 const source=await sourceFingerprint(),storage=await storageFingerprint(),data=await dataFingerprint();
 const existingIndexes=await indexFingerprint();
 const prereqs=(await db.query("select p.oid::regprocedure::text identity,md5(p.prosrc) raw_md5,md5(replace(p.prosrc,chr(13)||chr(10),chr(10))) lf_md5,p.proacl::text acl,p.prosecdef,pg_get_userbyid(p.proowner) owner from pg_proc p where p.proname=any($1::text[]) order by identity",[['wm_board_config_session_active','wm_r142_ordinary_board_v1','current_workspace_id','wm_board_connect_setup_v1','wm_add_board_column','wm_add_board_column_at','wm_spreadsheet_board_create_once','wm_create_board_configured','wm_spreadsheet_attachment_scope','wm_spreadsheet_attachment_rows_v1','wm_spreadsheet_hierarchy_create_once_v1']])).rows;
 console.log('UNIFIED_PREREQUISITE_CATALOG',JSON.stringify(prereqs));
 // Existing signed hierarchy and row core ran successfully in this same stack.
 await db.query(prospective.toString());await db.query(unified.toString());await db.query("notify pgrst,'reload schema'");
 const sameExisting=(after,before)=>assert.deepEqual(after.filter(x=>before.some(y=>y.identity===x.identity)),before);
 sameExisting(await sourceFingerprint(),source);
 assert.deepEqual((await indexFingerprint()).filter(x=>existingIndexes.some(y=>y.name===x.name)),existingIndexes);
 assert.deepEqual(await storageFingerprint(),storage);assert.deepEqual(await dataFingerprint(),data);
 const hierarchyAfter=await hierarchyCatalog();
 const previousHierarchy=hierarchyAfter.filter(x=>hierarchyBefore.some(y=>y.identity===x.identity));
 assert.equal(previousHierarchy.length,hierarchyBefore.length);
 for(const x of hierarchyBefore){const y=previousHierarchy.find(f=>f.identity===x.identity);
  if(x.identity.startsWith('wm_spreadsheet_hierarchy_create_once_v1')){assert.notEqual(y.body,x.body);assert.deepEqual({...y,body:x.body},x);}else assert.deepEqual(y,x);}
 const owner=await actor('unified-owner','admin'),editor=await actor('unified-editor','employee'),viewer=await actor('unified-viewer','viewer'),foreign=await actor('unified-foreign',null),revoked=await actor('unified-revoked','admin');
 const name='Import '+uuid(),r=uuid();
 const target=await createNative(owner,'Target '+uuid(),[col(name,'text'),col(name+' 1','status')]);
 const full=await createNative(owner,'Full '+uuid(),Array.from({length:30},(_,i)=>col('Slot '+i,'text')));
 const target2=await createNative(owner,'Other '+uuid(),[]);
 await db.query("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'editor',$3) on conflict(board_id,user_id) do update set role='editor'",[target,editor.id,owner.id]);
 await db.query("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'viewer',$3) on conflict(board_id,user_id) do update set role='viewer'",[target,viewer.id,owner.id]);
 const hc=(await actualColumns(target)).find(c=>c.type==='status');assert.ok(hc);
 // Disposable synthetic hidden Status trap, not production permission mutation.
 await db.query('insert into private.wm_status_view_acl_v1(column_id,board_id,allowed_user_ids,changed_by) values($1,$2,$3,$4)',[hc.id,target,[owner.id],owner.id]);
 await db.query('begin');try{
  const claims=JSON.parse(Buffer.from(editor.token.split('.')[1],'base64url'));
  await db.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)]);
  assert.equal((await one('select private.wm_status_can_view_v1($1) visible,public.work_board_access($2,\'edit\') edit',[hc.id,target])).visible,false);
  assert.equal((await one('select public.work_board_access($1,\'edit\') ok',[target])).ok,true);
 }finally{await db.query('rollback')}
 const previewArgs={p_workspace_id:ws,p_request_id:r,p_board_name:name,p_source_position:1,p_targets:[target]};
 const boundaryTargets=[target,target2];
 for(let i=0;i<8;i++)boundaryTargets.push(await createNative(owner,'Boundary '+i+' '+uuid(),[]));
 const beforeTargets=await targetSnapshot([...boundaryTargets,full]);
 let response;
 for(let i=0;i<20;i++){response=await rpc(owner,previewName,previewArgs);if(response.status===200)break;assert.equal(response.body?.code,'PGRST202');await new Promise(ok=>setTimeout(ok,100));}
 const p=expect(response),editorPreview=expect(await rpc(editor,previewName,previewArgs));
 assert.deepEqual(editorPreview,p);assert.equal(p.targets[0].reciprocalName,name+' 2');
 assert.deepEqual(Object.keys(p.targets[0]).sort(),['boardId','expectedRevision','name','oneAvailableSlot','reciprocalName'].sort());
 for(const who of [viewer,foreign,null])expect(await rpc(who,previewName,previewArgs),[401,403,404]);
 const sid=JSON.parse(Buffer.from(revoked.token.split('.')[1],'base64url')).session_id;
 await db.query('delete from auth.sessions where id=$1 and user_id=$2',[sid,revoked.id]);
 expect(await rpc(revoked,previewName,previewArgs),[401,403]);
 expect(await rpc(owner,previewName,{...previewArgs,p_targets:[full]}),409);
 expect(await rpc(editor,previewName,{...previewArgs,p_targets:[full,target]}),403);
 expect(await rpc(owner,previewName,{...previewArgs,p_targets:[target,target]}),400);
 expect(await rpc(owner,previewName,{...previewArgs,p_targets:[]}),400);
 expect(await rpc(owner,previewName,{...previewArgs,p_targets:[...boundaryTargets,full]}),400);
 const ten=expect(await rpc(owner,previewName,{...previewArgs,p_targets:[...boundaryTargets].reverse()}));
 assert.deepEqual(ten.targets.map(x=>x.boardId),[...boundaryTargets].sort());
 for(const t of ten.targets){
  const actual=await one('select name,to_jsonb(updated_at) as revision from public.work_boards where id=$1',[t.boardId]);
  assert.equal(t.name,actual.name);assert.equal(t.expectedRevision,actual.revision);
  assert.equal(t.oneAvailableSlot,true);
  assert.deepEqual(Object.keys(t).sort(),['boardId','expectedRevision','name','oneAvailableSlot','reciprocalName'].sort());
  assert.equal(t.reciprocalName,t.boardId===target?name+' 2':name);
 }
 assert.deepEqual(await targetSnapshot([...boundaryTargets,full]),beforeTargets);
 console.log('GENUINE_PROSPECTIVE_CONNECT_SIGNED_PASS',{actualHiddenCollision:true,editor:true,owner:true,noHiddenCount:true,staleCapacityDenied:true,viewerForeignRevokedAnonymousDenied:true,targetBoundary0Denied:true,targetBoundary10Exact:true,targetBoundary11Denied:true,targetWrites:0});
 const mixed=[col('Note','text'),col('Link','connect',{setup:{action:'reviewed',preview:p}}),col('Document','doc'),col('Receipt','files'),col('Formula','formula',{setup:blankSetup}),col('Quantity','number')];
 const first=args(name,await plan(owner,mixed),r);
 for(const who of [viewer,foreign,revoked,null]){
  const forbiddenArgs={...first,p_request_id:uuid(),p_name:'Denied '+uuid()};
  forbiddenArgs.p_plan=await plan(owner,allSpecialForDeny());
  expect(await rpc(who,createName,forbiddenArgs),[401,403,404]);await noCreation(forbiddenArgs);
 }
 const created=await lostTransport(owner,createName,first);
 const current=await actualColumns(created.boardId);
 assert.deepEqual(current.map(c=>c.type),mixed.map(c=>c.data_type));
 assert.deepEqual(current.map(c=>c.position),[0,1,2,3,4,5]);
 assert.deepEqual(created.columns,current.map(({system_key,...rest})=>rest));
 assert.ok(current.every(c=>c.system_key===null && (['files','doc','connect','formula'].includes(c.type)?c.columnKey.startsWith('custom_'):c.columnKey.startsWith('col_'))));
 assert.deepEqual(await scopeData(name,r),{boards:1,intents:1,plans:1});
 assert.deepEqual(await targetSnapshot([...boundaryTargets,full]),beforeTargets);
 const changed=structuredClone(first);changed.p_plan.rows[0].sourceRow++;
 expect(await rpc(owner,createName,changed),409);
 assert.deepEqual(expect(await rpc(owner,createName,first)),created);
 assert.equal((await one('select count(*)::integer n from private.wm_spreadsheet_review_columns_v2 where request_id=$1',[r])).n,6);
 assert.equal((await one('select count(*)::integer n from private.wm_spreadsheet_review_cells_v2 where request_id=$1',[r])).n,3);
 // Obtain a genuinely valid distinct future request/name preview BEFORE the native
 // target mutation, and keep every input exact thereafter.
 const staleRequest=uuid(),staleName='Stale '+uuid();
 const stalePreviewArgs={p_workspace_id:ws,p_request_id:staleRequest,p_board_name:staleName,p_source_position:1,p_targets:[target]};
 const stalePreview=expect(await rpc(owner,previewName,stalePreviewArgs));
 const staleColumns=structuredClone(mixed);staleColumns[1].setup.preview=stalePreview;
 const stale=args(staleName,await plan(owner,staleColumns),staleRequest);
 // Native Connect setup from the ordinary editor proves exact collision name parity
 // separately AFTER initial creation and target fingerprint assertion.
 const editorBoard=await createNative(editor,name,[col('Manual connect','connect')]);
 const manual=(await actualColumns(editorBoard))[0];
 // Native setup uses its existing owner-only reciprocal creator, with real editor authorization.
 const manualSetup=expect(await rpc(editor,'wm_board_connect_setup_v1',{p_board_id:editorBoard,p_column_id:manual.id,p_board_ids:[target]}));
 assert.ok(manualSetup);const reciprocal=(await one('select x.column_b::text id,c.name from private.wm_board_connections_v1 x join public.work_board_columns c on c.id=x.column_b where x.board_a=$1 and x.column_a=$2 and x.board_b=$3',[editorBoard,manual.id,target]));
 assert.equal(reciprocal.name,p.targets[0].reciprocalName);assert.ok(reciprocal.id);
 // Stale preview cannot create an additional source Board; old exact create receipt survives.
 const freshAfterTargetWrite=expect(await rpc(owner,previewName,stalePreviewArgs));
 assert.equal(freshAfterTargetWrite.requestId,stalePreview.requestId);
 assert.equal(freshAfterTargetWrite.prospectiveBoardName,stalePreview.prospectiveBoardName);
 assert.notEqual(freshAfterTargetWrite.targets[0].expectedRevision,stalePreview.targets[0].expectedRevision);
 // The sole projection difference must be the actual target revision, proving
 // the create guard is rejecting causally stale state, not a forged name/key.
 const restored=structuredClone(freshAfterTargetWrite);
 restored.targets[0].expectedRevision=stalePreview.targets[0].expectedRevision;
 assert.deepEqual(restored,stalePreview);
 const deniedStale=await rpc(owner,createName,stale);assert.equal(deniedStale.status,409);assert.equal(deniedStale.body.code,'PT409');await noCreation(stale);
 assert.deepEqual(expect(await rpc(owner,createName,first)),created);
 const all15=cols15.map(type=>col('Type '+type,type,['formula','connect'].includes(type)?{setup:blankSetup}:{}));
 const all15Args=args('All15 '+uuid(),await plan(owner,all15));const all15Receipt=expect(await rpc(owner,createName,all15Args));
 const all15Actual=await actualColumns(all15Receipt.boardId);
 assert.equal(all15Actual.length,15);assert.equal(new Set(all15Actual.map(c=>c.id)).size,15);
 assert.deepEqual(all15Actual.map(c=>c.type),cols15);
 assert.deepEqual(all15Actual.map(c=>c.name),all15.map(c=>c.name));
 assert.deepEqual(all15Actual.map(c=>c.position),Array.from({length:15},(_,i)=>i));
 for(const c of all15Actual){assert.equal(c.system_key,null);assert.match(c.id,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.match(c.columnKey,['files','doc','connect','formula'].includes(c.type)?/^custom_[a-f0-9]{32}$/:/^col_[a-f0-9]{32}$/);}
 assert.deepEqual(all15Receipt.columns,all15Actual.map(({system_key,...rest})=>rest));
 assert.deepEqual(expect(await rpc(owner,createName,all15Args)),all15Receipt);
 assert.deepEqual(await scopeData(all15Args.p_name,all15Args.p_request_id),{boards:1,intents:1,plans:1});
 const allSpecial=all15.filter(c=>['files','doc','connect','formula'].includes(c.data_type));
 const allSpecialArgs=args('Only special '+uuid(),await plan(owner,allSpecial));const only=expect(await rpc(owner,createName,allSpecialArgs));assert.ok((await actualColumns(only.boardId)).every(c=>c.columnKey.startsWith('custom_')));
 const max=Array.from({length:30},(_,i)=>col('Column '+i,i===0?'doc':i===29?'formula':'text',i===29?{setup:blankSetup}:{}));
 const maxArgs=args('Max '+uuid(),await plan(owner,max));const maxResult=expect(await rpc(owner,createName,maxArgs));assert.equal((await actualColumns(maxResult.boardId)).length,30);
 const overflow=args('Overflow '+uuid(),await plan(owner,[...max,col('Overflow','text')]));expect(await rpc(owner,createName,overflow),400);await noCreation(overflow);
 const omitted=structuredClone(all15Args);omitted.p_name='Omitted '+uuid();omitted.p_request_id=uuid();omitted.p_plan.cells.pop();expect(await rpc(owner,createName,omitted),400);await noCreation(omitted);
 // For an exact actual same-key held lock, enforce bounded conflict before native write.
 const concurrentArgs=args('Concurrent '+uuid(),await plan(owner,allSpecial));
 await held.query('begin');try{
  await held.query("select pg_advisory_xact_lock(hashtextextended($1,0))",['wm_spreadsheet_board:'+owner.id+':'+ws+':'+concurrentArgs.p_request_id]);
  await boundedConflict(()=>rpc(owner,createName,concurrentArgs),'held unified intent');await noCreation(concurrentArgs);
 }finally{await held.query('rollback')}
 const concurrent=await Promise.all([rpc(owner,createName,concurrentArgs),rpc(owner,createName,concurrentArgs)]);
 assert.ok(concurrent.some(x=>x.status===200));assert.ok(concurrent.every(x=>[200,409].includes(x.status)));
 const cr=expect(await rpc(owner,createName,concurrentArgs));
 for(const result of concurrent){if(result.status===200)assert.deepEqual(result.body,cr);else assert.equal(result.body.code,'PT409');}
 assert.equal(cr.columns.length,4);assert.deepEqual(await scopeData(concurrentArgs.p_name,concurrentArgs.p_request_id),{boards:1,intents:1,plans:1});
 // Exact transaction failure after native base creation: disposable-only trigger
 // rejects one uniquely named special slot. No native Board/intent/audit survives.
 const faultName='Fault '+uuid(),faultColumn='Synthetic fault '+uuid(),fault=args(faultName,await plan(owner,[col('Scalar','text'),col(faultColumn,'doc')]));
 const faultFingerprint=async()=>({
  business:await dataFingerprint(),
  native:await one(`select
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_columns x) columns,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by board_id,user_id)::text,'[]')) from public.work_board_members x) memberships,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id)::text,'[]')) from private.wm_spreadsheet_board_intents x) intents,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id)::text,'[]')) from private.wm_spreadsheet_review_plans_v2 x) plans,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id,position)::text,'[]')) from private.wm_spreadsheet_review_columns_v2 x) reviewed_columns,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id,ordinal)::text,'[]')) from private.wm_spreadsheet_review_rows_v2 x) reviewed_rows,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id,ordinal,position)::text,'[]')) from private.wm_spreadsheet_review_cells_v2 x) reviewed_cells,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id)::text,'[]')) from private.wm_spreadsheet_hierarchy_plans_v1 x) hierarchy_plans,
   (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,workspace_id,request_id,source_row)::text,'[]')) from private.wm_spreadsheet_hierarchy_rows_v1 x) hierarchy_rows`),
  storage:await storageFingerprint()
 });
 const beforeFault=await faultFingerprint();
 await db.query(`create function private.wm_unified_test_fault() returns trigger language plpgsql as $$begin if new.name=${"'" + faultColumn.replaceAll("'","''") + "'"} then raise exception 'synthetic post-create fault' using errcode='22023'; end if; return new; end$$; create trigger wm_unified_test_fault before insert on public.work_board_columns for each row execute function private.wm_unified_test_fault()`);
 try{
  const failed=await rpc(owner,createName,fault);assert.equal(failed.status,400);assert.equal(failed.body.code,'22023');assert.equal(failed.body.message,'synthetic post-create fault');
  await noCreation(fault);assert.deepEqual(await faultFingerprint(),beforeFault);
 }finally{await db.query('drop trigger wm_unified_test_fault on public.work_board_columns;drop function private.wm_unified_test_fault()')}
 assert.deepEqual(await faultFingerprint(),beforeFault);
 const retry=expect(await rpc(owner,createName,fault));assert.equal(retry.columns.length,2);
 // Genuine hierarchy integration: scalar mappings preserved while native special
 // placeholders exist in same Board; parent IDs resolved by existing row core.
 const parentRow={title:'Exact source parent',values:{Note:'Synthetic'}},childPatch={title:'Exact child'};
 const pd=await hashValue(owner,parentRow),cd=await hashValue(owner,childPatch),rows=[{ordinal:0,sourceRow:3,payloadDigest:pd}];
 const h={contract:'monday-hierarchy-v1',workbookSha256:'a'.repeat(64),typedReviewDigest:'b'.repeat(64),worksheet:'Synthetic',sourceRowCount:4,structuralRows:[1],review:{complete:true,decisions:[]},mappings:[{source:'Item',action:'item'},{source:'Note',action:'existing',columnName:'Note'}],groups:[{sourceRow:2,name:'Exact group',parents:[{sourceId:'1',ordinal:0,sourceRow:3,payloadDigest:pd,children:[{sourceId:'2',sourceRow:4,payloadDigest:cd}]}]}]};
 const hp=await plan(owner,[col('Doc','doc'),col('Note','text'),col('Formula','formula',{setup:blankSetup})],{h,rows});
 const hArgs=args('Unified hierarchy '+uuid(),hp),hr=expect(await rpc(owner,createName,hArgs));
 assert.equal(hr.hierarchy.parentCount,1);assert.equal(hr.hierarchy.childCount,1);assert.equal(hr.groups[0].name,'Exact group');
 assert.deepEqual(hr.columns.map(c=>c.type),['doc','text','formula']);
 const payload={contract:'m143-v2',attachmentRowStart:0,rows:[parentRow],matches:{behavior:'add-new'},group:{action:'existing',groupId:hr.groups[0].groupId},newColumns:[],mappings:hr.hierarchy.mappings};
 const batch={p_request_id:hArgs.p_request_id,p_workspace_id:ws,p_board_id:hr.boardId,p_expected_updated_at:hr.updatedAt,p_payload:payload,p_sources:[{sourceRow:3,sourceId:'1'}]};
 const signedParent=expect(await rpc(owner,'wm_spreadsheet_hierarchy_parent_batch_once_v1',batch));
 assert.equal(signedParent.createdItemIds.length,1);assert.equal(signedParent.hierarchyRows[0].itemId,signedParent.createdItemIds[0]);
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_hierarchy_parent_batch_once_v1',batch)),signedParent);
 const childArgs={p_workspace_id:ws,p_request_id:hArgs.p_request_id,p_board_id:hr.boardId,p_parent_source_id:'1',p_parent_id:signedParent.createdItemIds[0],p_expected_updated_at:(await one('select updated_at::text rev from public.work_boards where id=$1',[hr.boardId])).rev,p_children:[{sourceRow:4,sourceId:'2',patch:childPatch}]};
 // PostgREST takes an ISO timestamp; read exact current persisted revision from the
 // signed parent receipt or DB test observation, never derive from wall clock.
 const child=expect(await rpc(owner,'wm_spreadsheet_hierarchy_subitems_once_v1',childArgs));assert.equal(child.children.length,1);assert.equal(child.children[0].sourceId,'2');
 assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_hierarchy_subitems_once_v1',childArgs)),child);

 const legacy={p_request_id:uuid(),p_workspace_id:ws,p_folder_id:null,p_name:'Legacy hierarchy '+uuid(),p_description:'Scalar regression',p_primary_label:'Item',p_columns:[col('Note','text')],p_manifest:h};
 const old=expect(await rpc(owner,'wm_spreadsheet_hierarchy_create_once_v1',legacy));assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_hierarchy_create_once_v1',legacy)),old);
 expect(await rpc(owner,'wm_spreadsheet_hierarchy_create_once_v1',{...legacy,p_request_id:hArgs.p_request_id,p_name:hArgs.p_name,p_description:hArgs.p_description}),409);
 const after=await sourceFingerprint();sameExisting(after,source);
 assert.deepEqual((await indexFingerprint()).filter(x=>existingIndexes.some(y=>y.name===x.name)),existingIndexes);
 assert.deepEqual(await storageFingerprint(),storage);
 const acl=(await db.query("select count(*)::integer n from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname='private' and c.relkind='r' and relname like 'wm_spreadsheet_review_%_v2' and relrowsecurity and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete') and not has_table_privilege('anon',c.oid,'select,insert,update,delete') and not has_table_privilege('service_role',c.oid,'select,insert,update,delete')")).rows[0];assert.equal(acl.n,4);
 console.log('GENUINE_UNIFIED_CREATOR_SIGNED_PASS',{all15:true,max30:true,overflow31Denied:true,allSpecial:true,interleaving:true,actualLostTransport:true,actualNativeTargetNameParity:true,noCreateTargetWrites:true,heldIntent:true,concurrentReplay:true,rollbackInjected:true,exactRollbackBusinessAuditIntentReview:true,causalStaleTargetRevision:true,all15ExactIdsNamesTypesKeys:true,legacyHierarchy:true,unifiedHierarchyParentChild:true,storageUntouched:true,nativeFunctionsAndIndexesUnchanged:true,onlyLegacyHierarchyWrapperRefactored:true});
}finally{await held.end();await db.end();}
