// Diagnostic only: run after exact independent 01D3 core signed+advanced fixture has succeeded in the
// same disposable local stack. No mocked scope, no production endpoints.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable CI runner required');
assert.equal(process.env.GITHUB_REF_NAME,'kelly/board-import-typed-01d5-diagnostic');
assert.ok(process.env.RUNNER_TEMP && process.argv[2]===resolve(process.env.RUNNER_TEMP,'board-import-stack.json'));
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const local=v=>{const u=new URL(v);assert.ok(['127.0.0.1','localhost'].includes(u.hostname));return u;};
const api=local(status.API_URL).origin.replace('localhost','127.0.0.1'),dbUrl=local(status.DB_URL).toString(),anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service&&process.env.BOARD_IMPORT_TEST_DEPS);
assert.equal(local(status.API_URL).port,'54321');assert.equal(local(status.DB_URL).port,'55432');
assert.equal(local(status.API_URL).protocol,'http:');
assert.ok(['postgres:','postgresql:'].includes(local(status.DB_URL).protocol));
// Deny every non-loopback fetch, including any accidental imported adapter request.
// The existing local status file is the only source of generated credentials.
const localFetch=globalThis.fetch.bind(globalThis);
globalThis.fetch=(input,options)=>{const endpoint=new URL(input instanceof Request?input.url:String(input));assert.equal(endpoint.protocol,'http:');assert.equal(endpoint.hostname,'127.0.0.1');return localFetch(input,{...options,redirect:'error'});};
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

const {recipeForFormula}=await import('./formula-recipe.mjs');
const {parseFormula,evaluateFormula}=await import('./native-formula-exact.mjs');
const flat='wm_spreadsheet_review_flat_batch_once_v2',complete='wm_spreadsheet_review_complete_rows_v2',cellCheck='wm_spreadsheet_review_cell_check_v2';
const formulaConfig='wm_spreadsheet_review_formula_config_once_v2',connectSetup='wm_spreadsheet_review_connect_setup_once_v2';
const rev=async(board)=>(await one('select to_jsonb(updated_at) rev from public.work_boards where id=$1',[board])).rev;
const nativeCount=async(board)=>one('select (select count(*)::int from public.work_board_items where board_id=$1) items,(select count(*)::int from public.work_board_events where board_id=$1) events,(select count(*)::int from private.wm_spreadsheet_review_setup_receipts_v2 r join private.wm_spreadsheet_review_plans_v2 p on p.actor_id=r.actor_id and p.workspace_id=r.workspace_id and p.request_id=r.request_id where p.board_id=$1) receipts',[board]);
const deny=(r,status=409)=>expect(r,status);
const scopeArgs=(created,request)=>({p_workspace_id:ws,p_request_id:request,p_board_id:created.boardId});
const batch=(created,request,expected,ordinal,rows,mappings,sourceRows)=>({...scopeArgs(created,request),p_expected_updated_at:expected,
 p_payload:{contract:'m143-v2',attachmentRowStart:ordinal,rows,group:{action:'existing',groupId:created.groups[0].groupId},matches:{behavior:'add-new'},newColumns:[],mappings},
 p_sources:sourceRows.map((sourceRow,i)=>({ordinal:ordinal+i,sourceRow}))});
const makeColumns=(created)=>[{source:'Item',action:'item'},...created.columns.filter(c=>!['formula','connect','doc','files'].includes(c.type)).map(c=>({source:c.name,action:'existing',columnId:c.id}))];
async function installExact(name,expected){
 const sql=await readFile(resolve(draftDir,name));assert.equal(sha(sql),expected,name);
 await db.query(sql.toString());
 await db.query("notify pgrst,'reload schema'");
}
async function waitSurface(user,name,args,expected){
 for(let i=0;i<30;i++){
  const r=await rpc(user,name,args);
  if(r.body?.code!=='PGRST202')return expect(r,expected);
  await new Promise(ok=>setTimeout(ok,100));
 }
 throw Error('New isolated diagnostic endpoint not visible: '+name);
}
await db.connect();await held.connect();
try{
 const beforeSources=await sourceFingerprint(),beforeIndex=await indexFingerprint(),beforeStore=await storageFingerprint(),beforeData=await dataFingerprint();
 const prerequisites=(await db.query("select p.oid::regprocedure::text identity,md5(p.prosrc) raw_md5,md5(replace(p.prosrc,chr(13)||chr(10),chr(10))) lf_md5,p.proacl::text acl,p.prosecdef,pg_get_userbyid(p.proowner) owner from pg_proc p where p.oid=any(array(select to_regprocedure(s)::oid from unnest($1::text[]) s)) order by identity",[['public.wm_spreadsheet_review_create_once_v2(uuid,uuid,uuid,text,text,text,jsonb)','private.wm_spreadsheet_review_native_create_v2(uuid,uuid,uuid,text,text,text,jsonb,jsonb,text)','private.wm_spreadsheet_hierarchy_create_core_v2(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb,text)','private.wm_spreadsheet_attachment_scope(uuid,uuid,uuid)','public.wm_spreadsheet_attachment_rows_v1(uuid,uuid,uuid)','public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb)','private.wm_board_typed_cell_v1(uuid,uuid,uuid,text,text)','public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean)','public.wm_board_connect_setup_v1(uuid,uuid,uuid[])']])).rows;
 assert.equal(prerequisites.length,9);console.log('TYPED_PREREQUISITE_CATALOG',JSON.stringify(prerequisites));
 await installExact('shared-typed-scope.sql','de15b8e2a99bc336712d9aa6b7d7a31e1dbdccc90855cf6b1bd07cae1ea8b7ad');
 await installExact('formula-connect-setup.sql','217953dadfe2bd937d32ec7af0ddd9853ce9ae187ac6246664914179d16bd76f');
 const sameExisting=(after,before,key)=>assert.deepEqual(after.filter(x=>before.some(y=>y[key]===x[key])),before);
 sameExisting(await sourceFingerprint(),beforeSources,'identity');sameExisting(await indexFingerprint(),beforeIndex,'name');
 assert.deepEqual(await storageFingerprint(),beforeStore);assert.deepEqual(await dataFingerprint(),beforeData);
 // All accounts are newly generated by the already qualified local fixture helper.
 const owner=await actor('typed-owner','admin'),editor=await actor('typed-editor','employee'),viewer=await actor('typed-viewer','viewer'),foreign=await actor('typed-foreign',null),revoked=await actor('typed-revoked','employee');
 await db.query('update public.workspace_members set active=false where workspace_id=$1 and user_id=$2',[ws,revoked.id]);
 const name='Typed '+uuid(),request=uuid();
 const target=await createNative(owner,'Typed reciprocal '+uuid(),[col(name,'text')]);
 const targetPre=await targetSnapshot([target]);
 const preview=expect(await rpc(owner,previewName,{p_workspace_id:ws,p_request_id:request,p_board_name:name,p_source_position:3,p_targets:[target]}));
 const schema=[{position:0,name:'Quantity',type:'number'},{position:1,name:'Total',type:'formula'},{position:2,name:'Derived',type:'formula'},{position:3,name:'Link',type:'connect'},{position:4,name:'Doc',type:'doc'}];
 const preInvalid=await dataFingerprint();
 for(const invalid of ['{Missing}+1','{Total}+1','{Doc}+1','{Quantity}+','{Quantity#Start}','"literal {brace}"'])
  assert.throws(()=>recipeForFormula(invalid,schema,1,'Item'));
 assert.deepEqual(await dataFingerprint(),preInvalid);
 const recipe=recipeForFormula('{Quantity}*2',schema,1,'Item').recipe,dependent=recipeForFormula('{Total}+1',schema,2,'Item').recipe;
 const setup={action:'reviewed',payloadDigest:await hashValue(owner,recipe)},setup2={action:'reviewed',payloadDigest:await hashValue(owner,dependent)},linkSetup={action:'reviewed',preview};
 const columns=[col('Quantity','number'),col('Total','formula',{setup}),col('Derived','formula',{setup:setup2}),col('Link','connect',{setup:linkSetup}),col('Doc','doc')];
 const rows=[{title:'Duplicate title',values:{Quantity:21}},{title:'Duplicate title',values:{Quantity:10}}],sourceRows=[2,4];
 const docPayload={contract:'wm-spreadsheet-doc-source-v2',snapshotDigest:'b'.repeat(64)},blankDigest=await hashValue(owner,{action:'blank'}),docDigest=await hashValue(owner,docPayload);
 const listed=await Promise.all(rows.map(async(row,ordinal)=>({ordinal,sourceRow:sourceRows[ordinal],payloadDigest:await hashValue(owner,row)})));
 const review={contract:'wm-spreadsheet-review-v2',complete:true,workbookSha256:'a'.repeat(64),columns,rows:listed,
  cells:listed.flatMap(r=>[{ordinal:r.ordinal,sourceRow:r.sourceRow,position:3,action:'blank',payloadDigest:blankDigest},
   {ordinal:r.ordinal,sourceRow:r.sourceRow,position:4,action:r.ordinal===0?'explicit':'blank',payloadDigest:r.ordinal===0?docDigest:blankDigest}])};
 const created=expect(await rpc(owner,createName,args(name,review,request)));
 assert.deepEqual(await targetSnapshot([target]),targetPre);
 assert.deepEqual(created.columns.map(c=>c.type),schema.map(c=>c.type));
 const p=scopeArgs(created,request),maps=makeColumns(created),first=batch(created,request,created.updatedAt,0,[rows[0]],maps,[sourceRows[0]]);
 await waitSurface(owner,complete,p,409);
 const beforeBad=await nativeCount(created.boardId);
 const badMapping=structuredClone(first);badMapping.p_payload.mappings[1].columnId=created.columns[4].id;
 deny(await rpc(owner,flat,badMapping));const badSource=structuredClone(first);badSource.p_sources[0].sourceRow++;deny(await rpc(owner,flat,badSource));
 const badValue=structuredClone(first);badValue.p_payload.rows[0].values.Quantity=22;deny(await rpc(owner,flat,badValue));
 for(const who of [editor,viewer,foreign,revoked,null])deny(await rpc(who,flat,first),[401,403,404]);
 assert.deepEqual(await nativeCount(created.boardId),beforeBad);
 const b1=await lostTransport(owner,flat,first);assert.equal(b1.created,1);assert.equal(b1.createdItemIds.length,1);
 deny(await rpc(owner,complete,p));const second=batch(created,request,await rev(created.boardId),1,[rows[1]],maps,[sourceRows[1]]);
 const stale={...second,p_expected_updated_at:created.updatedAt};deny(await rpc(owner,flat,stale));
 const b2=expect(await rpc(owner,flat,second));assert.deepEqual(expect(await rpc(owner,flat,second)),b2);assert.equal(b2.createdItemIds.length,1);
 const items=[b1.createdItemIds[0],b2.createdItemIds[0]];assert.equal(new Set(items).size,2);
 const ready=expect(await rpc(owner,complete,p));assert.equal(ready.rowCount,2);assert.equal(ready.batchCount,2);assert.deepEqual(expect(await rpc(owner,complete,p)),ready);
 const [quantity,total,derived,link,doc]=created.columns.map(c=>c.id);
 const check={...p,p_ordinal:0,p_item_id:items[0],p_column_id:doc,p_expected_type:'doc',p_reviewed_payload:docPayload};
 const checked=expect(await rpc(owner,cellCheck,check));assert.equal(checked.sourceRow,2);assert.equal(checked.ordinal,0);assert.equal(checked.itemId,items[0]);assert.equal(checked.columnId,doc);
 for(const bad of [{...check,p_item_id:items[1]},{...check,p_ordinal:1},{...check,p_reviewed_payload:{changed:true}},{...check,p_column_id:link,p_expected_type:'connect'}])deny(await rpc(owner,cellCheck,bad),[401,403,404]);
 for(const who of [editor,viewer,foreign,revoked,null])deny(await rpc(who,cellCheck,check),[401,403,404]);
 console.log('GENUINE_TYPED_FLAT_AND_CELL_SCOPE_PASS',{rows:2,exactOrdinals:true,signedLostTransport:true,wrongSourceMappingDigestDenied:true,partialReadyDenied:true,viewerForeignRevokedAnonymousDenied:true});

 const f1={...p,p_column_id:total,p_expected_updated_at:await rev(created.boardId),p_reviewed_setup:setup,p_recipe:recipe};
 const f2={...p,p_column_id:derived,p_expected_updated_at:f1.p_expected_updated_at,p_reviewed_setup:setup2,p_recipe:dependent};
 deny(await rpc(owner,formulaConfig,f2));
 deny(await rpc(owner,formulaConfig,{...f1,p_recipe:{...recipe,segments:[{literal:'{fake}'}]}}));
 for(const who of [editor,viewer,foreign,revoked,null])deny(await rpc(who,formulaConfig,f1),[401,403,404]);
 await held.query('begin');try{
  await held.query('select pg_advisory_xact_lock(hashtextextended($1,0))',['wm_spreadsheet_board:'+owner.id+':'+ws+':'+request]);
  await boundedConflict(()=>rpc(owner,formulaConfig,f1),'held reviewed formula');
 }finally{await held.query('rollback')}
 const beforeFormula=await nativeCount(created.boardId),fReceipt=await lostTransport(owner,formulaConfig,f1);
 const afterFormula=await nativeCount(created.boardId);
 assert.equal(afterFormula.receipts,beforeFormula.receipts+1);assert.equal(afterFormula.events,beforeFormula.events+1);
 assert.equal(fReceipt.config.formula,'{'+quantity+'}*2');assert.deepEqual(fReceipt.config.refs,{[quantity]:'Quantity'});
 assert.deepEqual(expect(await rpc(owner,formulaConfig,f1)),fReceipt);assert.deepEqual(await nativeCount(created.boardId),afterFormula);
 const depReceipt=expect(await rpc(owner,formulaConfig,{...f2,p_expected_updated_at:await rev(created.boardId)}));
 assert.equal(depReceipt.config.formula,'{'+total+'}+1');
 const numeric=(await db.query('select item_id::text id,value from public.work_board_item_values where column_id=$1 and item_id=any($2::uuid[])',[quantity,items])).rows;
 assert.equal(numeric.length,2);
 for(const [index,id] of items.entries()){
  const value=numeric.find(v=>v.id===id).value;assert.equal(value,index===0?21:10);
  const result=evaluateFormula(parseFormula(fReceipt.config.formula),key=>key===quantity?value:undefined);
  assert.equal(result,index===0?42:20);assert.equal(evaluateFormula(parseFormula(depReceipt.config.formula),key=>key===total?result:undefined),result+1);
 }
 assert.equal((await one('select count(*)::int n from public.work_board_item_values where column_id=any($1::uuid[])',[[total,derived]])).n,0);
 console.log('GENUINE_TYPED_FORMULA_CONFIG_PASS',{nativeIds:true,results:[42,20,43,21],zeroDerivedWrites:true,heldIntent:true,actualLostTransport:true,oneAudit:true,dependencyOrdering:true,invalidNativeParserBeforePlan:true});

 const c={...p,p_column_id:link,p_expected_updated_at:await rev(created.boardId),p_reviewed_setup:linkSetup};
 for(const who of [editor,viewer,foreign,revoked,null])deny(await rpc(who,connectSetup,c),[401,403,404]);
 await held.query('begin');try{await held.query('select 1 from public.work_boards where id=$1 for update',[target]);await boundedConflict(()=>rpc(owner,connectSetup,c),'held reviewed Connect target');}finally{await held.query('rollback')}
 const beforeConnect=await nativeCount(created.boardId),cReceipt=await lostTransport(owner,connectSetup,c);
 const afterConnect=await nativeCount(created.boardId);assert.equal(afterConnect.receipts,beforeConnect.receipts+1);
 assert.equal(cReceipt.connections.length,1);assert.equal(cReceipt.connections[0].targetBoardId,target);assert.equal(cReceipt.connections[0].targetColumnName,preview.targets[0].reciprocalName);
 const reciprocal=await one('select x.column_b::text id,c.name from private.wm_board_connections_v1 x join public.work_board_columns c on c.id=x.column_b where x.board_a=$1 and x.column_a=$2 and x.board_b=$3',[created.boardId,link,target]);
 assert.equal(reciprocal.id,cReceipt.connections[0].targetColumnId);assert.equal(reciprocal.name,preview.targets[0].reciprocalName);
 assert.deepEqual(expect(await rpc(owner,connectSetup,c)),cReceipt);assert.deepEqual(await nativeCount(created.boardId),afterConnect);
 assert.equal((await one('select count(*)::int n from public.work_board_item_values where column_id=$1',[link])).n,0);
 // Native post-import edits are deliberately preserved; historical setup must fail closed.
 const edited=expect(await rpc(owner,'wm_board_schema_mutate',{p_board_id:created.boardId,p_expected_updated_at:await rev(created.boardId),p_action:'update',p_column_id:total,p_name:'Total',p_data_type:'formula',p_config:{formula:'99',refs:{}},p_visible:true,p_confirm_delete:false}));
 assert.equal(edited.column_id,total);deny(await rpc(owner,formulaConfig,f1));
 assert.equal((await actualColumns(created.boardId)).find(x=>x.id===total).config.formula,'99');
 const targetEdit=expect(await rpc(owner,'wm_board_schema_mutate',{p_board_id:target,p_expected_updated_at:await rev(target),p_action:'update',p_column_id:reciprocal.id,p_name:'Manual reciprocal edit',p_data_type:'connect',p_config:(await actualColumns(target)).find(x=>x.id===reciprocal.id).config,p_visible:true,p_confirm_delete:false}));
 assert.equal(targetEdit.column_id,reciprocal.id);deny(await rpc(owner,connectSetup,c));assert.equal((await actualColumns(target)).find(x=>x.id===reciprocal.id).name,'Manual reciprocal edit');
 assert.equal((await one('select count(*)::int n from private.wm_board_connections_v1 where board_a=$1 and column_a=$2',[created.boardId,link])).n,1);
 console.log('GENUINE_TYPED_CONNECT_SETUP_PASS',{reciprocalExact:true,oneSetupReceipt:true,heldTarget:true,lostTransport:true,noCellValues:true,nativeLaterEditPreserved:true});


 async function pendingConnect(user,t){
  const r=uuid(),nm='Pending Connect '+uuid(),p=expect(await rpc(user,previewName,{p_workspace_id:ws,p_request_id:r,p_board_name:nm,p_source_position:1,p_targets:[t]})),setup={action:'reviewed',preview:p};
  const pc=await plan(user,[col('Quantity','number'),col('Link','connect',{setup})],{rows:[{ordinal:0,sourceRow:2,payloadDigest:await hashValue(user,rows[0])}]});
  const b=expect(await rpc(user,createName,args(nm,pc,r)));expect(await rpc(user,flat,batch(b,r,b.updatedAt,0,[rows[0]],makeColumns(b),[2])));
  expect(await rpc(user,complete,scopeArgs(b,r)));
  return {b,setup,r,args:{...scopeArgs(b,r),p_column_id:b.columns[1].id,p_expected_updated_at:await rev(b.boardId),p_reviewed_setup:setup}};
 }
 // Exact target name preserved but a normal target schema edit changes its revision.
 const staleTarget=await createNative(owner,'Stale typed target '+uuid(),[col('Plain text','text')]);
 const staleConnectCase=await pendingConnect(owner,staleTarget),stalePreview=staleConnectCase.setup.preview;
 const extraName='Additional unrelated text '+uuid();
 const extra=expect(await rpc(owner,'wm_board_schema_mutate',{p_board_id:staleTarget,p_expected_updated_at:await rev(staleTarget),p_action:'create',p_column_id:null,p_name:extraName,p_data_type:'text',p_config:{},p_visible:true,p_confirm_delete:false}));
 assert.equal(extra.action,'create');assert.equal(extra.board_id,staleTarget);assert.ok(extra.column_id);assert.ok((await actualColumns(staleTarget)).some(x=>x.id===extra.column_id&&x.name===extraName&&x.type==='text'&&x.system_key===null&&x.columnKey.startsWith('custom:')));
 const refreshed=expect(await rpc(owner,previewName,{p_workspace_id:ws,p_request_id:staleConnectCase.r,p_board_name:stalePreview.prospectiveBoardName,p_source_position:stalePreview.sourcePosition,p_targets:[staleTarget]}));
 assert.notEqual(refreshed.targets[0].expectedRevision,stalePreview.targets[0].expectedRevision);
 assert.equal(refreshed.targets[0].expectedRevision,await rev(staleTarget));
 const sameExceptRevision=structuredClone(refreshed);sameExceptRevision.targets[0].expectedRevision=stalePreview.targets[0].expectedRevision;
 assert.deepEqual(sameExceptRevision,stalePreview);
 const staleBefore=await targetSnapshot([staleTarget,staleConnectCase.b.boardId]);
 const deniedStale=await rpc(owner,connectSetup,staleConnectCase.args);assert.equal(deniedStale.status,409);assert.equal(deniedStale.body.code,'PT409');
 assert.deepEqual(await targetSnapshot([staleTarget,staleConnectCase.b.boardId]),staleBefore);
 // Raw native topology exists before reviewed setup. The review cannot delete/replace it.
 const rawTarget=await createNative(owner,'Raw typed target '+uuid(),[]),rawCase=await pendingConnect(owner,rawTarget);
 expect(await rpc(owner,'wm_board_connect_setup_v1',{p_board_id:rawCase.b.boardId,p_column_id:rawCase.b.columns[1].id,p_board_ids:[rawTarget]}));
 const rawBefore=await targetSnapshot([rawTarget,rawCase.b.boardId]);
 deny(await rpc(owner,connectSetup,{...rawCase.args,p_expected_updated_at:await rev(rawCase.b.boardId)}));assert.deepEqual(await targetSnapshot([rawTarget,rawCase.b.boardId]),rawBefore);
 // Revoke only the generated disposable editor's target-board membership.
 const revokedTarget=await createNative(owner,'Revoked typed target '+uuid(),[]);
 await db.query("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'editor',$3) on conflict(board_id,user_id) do update set role='editor'",[revokedTarget,editor.id,owner.id]);
 const revokedCase=await pendingConnect(editor,revokedTarget);
 await db.query("update public.work_board_members set role='viewer' where board_id=$1 and user_id=$2",[revokedTarget,editor.id]);
 const revokedBefore=await targetSnapshot([revokedTarget,revokedCase.b.boardId]);deny(await rpc(editor,connectSetup,revokedCase.args),403);assert.deepEqual(await targetSnapshot([revokedTarget,revokedCase.b.boardId]),revokedBefore);
 console.log('GENUINE_TYPED_CONNECT_CAUSAL_DENIAL_PASS',{targetRevision409:true,preexistingRawTopology409:true,generatedTargetMembershipRevocation403:true,noTopologyChanges:true});
 // Each malformed structured recipe is itself sealed into a fresh reviewed plan,
 // so native bind validation is reached rather than merely a digest mismatch.
 for(const [badRecipe,statusLabel] of [
  [{contract:'wm-spreadsheet-formula-recipe-v2',segments:[{literal:'{bad}'}]},400],
  [{contract:'wm-spreadsheet-formula-recipe-v2',segments:[{position:29}]},403],
  [{contract:'wm-spreadsheet-formula-recipe-v2',segments:[{position:0,suffix:'start'}]},403],
  [{contract:'wm-spreadsheet-formula-recipe-v2',segments:[{position:1}]},403]]){
  const invalidSetup={action:'reviewed',payloadDigest:await hashValue(owner,badRecipe)},r=uuid();
  const badPlan=await plan(owner,[col('Quantity','number'),col('Invalid Formula','formula',{setup:invalidSetup})],{rows:[{ordinal:0,sourceRow:2,payloadDigest:await hashValue(owner,rows[0])}]});
  const badBoard=expect(await rpc(owner,createName,args('Invalid typed recipe '+uuid(),badPlan,r)));
  expect(await rpc(owner,flat,batch(badBoard,r,badBoard.updatedAt,0,[rows[0]],makeColumns(badBoard),[2])));
  const bp=scopeArgs(badBoard,r);expect(await rpc(owner,complete,bp));const before=await nativeCount(badBoard.boardId),columnsBefore=await actualColumns(badBoard.boardId);
  deny(await rpc(owner,formulaConfig,{...bp,p_column_id:badBoard.columns[1].id,p_expected_updated_at:await rev(badBoard.boardId),p_reviewed_setup:invalidSetup,p_recipe:badRecipe}),statusLabel);
  assert.deepEqual(await nativeCount(badBoard.boardId),before);assert.deepEqual(await actualColumns(badBoard.boardId),columnsBefore);
 }
 console.log('GENUINE_TYPED_STRUCTURED_RECIPE_DENIAL_PASS',{literalBraces400:true,unknownPosition403:true,invalidSuffix403:true,selfReference403:true,noNativeChanges:true});
 // A native direct batch bypass intentionally cannot authorize newly reviewed special data.
 const bypassRequest=uuid(),bypassReview=await plan(owner,[col('Quantity','number'),col('Doc','doc')],{rows:[{ordinal:0,sourceRow:2,payloadDigest:await hashValue(owner,rows[0])}]});
 const bypass=expect(await rpc(owner,createName,args('Direct bypass '+uuid(),bypassReview,bypassRequest)));
 const raw=batch(bypass,bypassRequest,bypass.updatedAt,0,[rows[0]],makeColumns(bypass),[2]);
 expect(await rpc(owner,'wm_spreadsheet_board_batch_once',{p_request_id:bypassRequest,p_workspace_id:ws,p_board_id:bypass.boardId,p_expected_updated_at:raw.p_expected_updated_at,p_payload:raw.p_payload}));
 deny(await rpc(owner,complete,scopeArgs(bypass,bypassRequest)));
 // Native hierarchy ready proof excludes incomplete child identity and uses the actual parent's receipt.
 const hpRow={title:'Hierarchy parent',values:{Quantity:7}},childPatch={title:'Hierarchy child'},pd=await hashValue(owner,hpRow),cd=await hashValue(owner,childPatch),hRows=[{ordinal:0,sourceRow:3,payloadDigest:pd}];
 const hierarchy={contract:'monday-hierarchy-v1',workbookSha256:'a'.repeat(64),typedReviewDigest:'b'.repeat(64),worksheet:'Synthetic',sourceRowCount:4,structuralRows:[1],review:{complete:true,decisions:[]},mappings:[{source:'Item',action:'item'},{source:'Quantity',action:'existing',columnName:'Quantity'}],groups:[{sourceRow:2,name:'Exact group',parents:[{sourceId:'1',ordinal:0,sourceRow:3,payloadDigest:pd,children:[{sourceId:'2',sourceRow:4,payloadDigest:cd}]}]}]};
 const hRequest=uuid(),hPlan=await plan(owner,[col('Quantity','number'),col('Doc','doc')],{h:hierarchy,rows:hRows});
 const hCreated=expect(await rpc(owner,createName,args('Typed hierarchy '+uuid(),hPlan,hRequest))),hp=scopeArgs(hCreated,hRequest);
 const hParent=expect(await rpc(owner,'wm_spreadsheet_hierarchy_parent_batch_once_v1',{...hp,p_expected_updated_at:hCreated.updatedAt,p_payload:{contract:'m143-v2',attachmentRowStart:0,rows:[hpRow],matches:{behavior:'add-new'},group:{action:'existing',groupId:hCreated.groups[0].groupId},newColumns:[],mappings:hCreated.hierarchy.mappings},p_sources:[{sourceRow:3,sourceId:'1'}]}));
 deny(await rpc(owner,complete,hp));
 expect(await rpc(owner,'wm_spreadsheet_hierarchy_subitems_once_v1',{...hp,p_parent_source_id:'1',p_parent_id:hParent.createdItemIds[0],p_expected_updated_at:await rev(hCreated.boardId),p_children:[{sourceRow:4,sourceId:'2',patch:childPatch}]}));
 assert.equal(expect(await rpc(owner,complete,hp)).rowCount,1);
 sameExisting(await sourceFingerprint(),beforeSources,'identity');sameExisting(await indexFingerprint(),beforeIndex,'name');assert.deepEqual(await storageFingerprint(),beforeStore);
 const allowed=(await db.query("select c.relname from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname='private' and c.relkind='r' and relname in ('wm_spreadsheet_review_flat_batches_v2','wm_spreadsheet_review_ready_v2','wm_spreadsheet_review_setup_receipts_v2') and relrowsecurity and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete') and not has_table_privilege('anon',c.oid,'select,insert,update,delete') and not has_table_privilege('service_role',c.oid,'select,insert,update,delete') order by relname")).rows;
 assert.equal(allowed.length,3);
 console.log('GENUINE_TYPED_SHARED_SIGNED_PASS',{flatAndHierarchy:true,nativeFunctionsIndexesAclAndStorageUntouched:true,noNativeBypass:true,syntheticMembershipRevocation:true});
 // Doc is installed and executed only after all shared tests pass.
 await installExact('doc-values.sql','0e02a0bc86463e5967d189cf7f9b185b3e6cbe3e753365e76e91af09293350fc');
 const {verifyDocValues}=await import('./verify-doc-values.mjs');
 await waitSurface(foreign,'wm_spreadsheet_doc_source_digest_v2',{p_workspace_id:ws,p_board_id:uuid(),p_item_id:uuid(),p_column_id:uuid(),p_doc_id:uuid(),p_revision:1},[401,403,404]);
 await verifyDocValues({db,held,apiOrigin:api,anon,workspaceId:ws,owner,foreign,viewer});
 sameExisting(await sourceFingerprint(),beforeSources,'identity');sameExisting(await indexFingerprint(),beforeIndex,'name');
 const afterStorage=await storageFingerprint();assert.deepEqual(afterStorage.policies,beforeStore.policies);assert.deepEqual(afterStorage.bucket,beforeStore.bucket);
 console.log('GENUINE_TYPED_FORMULA_CONNECT_DOC_SIGNED_PASS',{isolatedLoopback:true,noProductionEndpoints:true,sharedThenDoc:true});
}finally{await held.end();await db.end();}
