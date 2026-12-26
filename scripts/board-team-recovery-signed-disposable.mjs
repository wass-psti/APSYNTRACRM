/** Signed browser, PostgreSQL and Storage integration. Local disposable only. */
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {DomainApi} from '../frontend/data.js';
import {loadBoardUpdateCounts,loadBoardUpdateHistory} from '../frontend/board/collaboration/board-updates-history.js';
import {loadBoardUpdateRichHistory,postBoardUpdateRich,toggleBoardUpdateChecklist} from '../frontend/board/collaboration/board-updates-rich.js';
import {loadBoardUpdateFilesHistory,postBoardUpdateFiles,pendingBoardUpdateFiles} from '../frontend/board/collaboration/board-updates-files.js';
import {openSignedTeamBoard,verifyBoardPageRead,verifyBoardRecoveryRead} from './board-team-signed-page-browser.mjs';
import {changeBoardGroupRecovery,createGroupRestoreReconciler,readBoardGroupRecovery}
 from '../frontend/board/services/team-group-recovery.js';

const base=process.env.API_URL, dbUrl=process.env.DB_URL;
const anon=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY, admin=process.env.SERVICE_ROLE_KEY;
const apiUrl=new URL(base), sqlUrl=new URL(dbUrl);
assert.equal(apiUrl.origin,'http://127.0.0.1:54321','Use only the local Supabase API');
assert.equal(apiUrl.pathname,'/');
assert.equal(sqlUrl.hostname,'127.0.0.1','Use only the local PostgreSQL endpoint');
assert.equal(sqlUrl.port,'54322');
assert.ok(anon&&admin);
const workspaceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const boardId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const groupId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const keepId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const itemId='11111111-1111-4111-8111-111111111111';
const fileId='22222222-2222-4222-8222-222222222222';
const idColumn='55555555-5555-4555-8555-555555555555',subitemId='66666666-6666-4666-8666-666666666666',nativeBoard='77777777-7777-4777-8777-777777777777';
const path=boardId+'/'+itemId+'/proof.txt';
const file=Buffer.from('Synthetic Boards recovery fixture. Verify the original bytes.\n','utf8');
const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
const signs={owner:null,viewer:null};
const uuid=x=>{assert.match(x,/^[a-f0-9]{8}-[a-f0-9-]{27}$/i);return "'"+x+"'::uuid";};
async function request(resource,{key=anon,token=key,data,headers={},method=data===undefined?'GET':'POST',raw=false}={}){
 const response=await fetch(new URL(resource,apiUrl),{redirect:'error',method,headers:{apikey:key,
  Authorization:'Bearer '+token,...(data===undefined?{}:{'Content-Type':'application/json'}),...headers},
  body:data===undefined?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)});
 if(!response.ok){
  let code=null,serverMessage="";
  try{const failure=await response.json();code=failure?.code??null;serverMessage=String(failure?.message||"");}catch{}
  throw Object.assign(new Error('Disposable '+method+' '+resource+' returned '+response.status),{status:response.status,code,serverMessage});
 }
 if(raw)return Buffer.from(await response.arrayBuffer());
 return response.status===204?null:response.json();
}
for(const role of Object.keys(signs)){
 const email='boards-'+role+'-'+randomUUID()+'@example.com',password='Fixture!'+randomUUID();
 const user=await request('/auth/v1/admin/users',{key:admin,data:{email,password,email_confirm:true}});
 const auth=await request('/auth/v1/token?grant_type=password',{data:{email,password}});
 assert.equal(auth.user.id,user.id);
 signs[role]={id:user.id,token:auth.access_token,email,password};
}
const psql=(text)=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1',dbUrl],{input:text,stdio:['pipe','pipe','pipe']});
const quote=x=>"'"+x.replaceAll("'","''")+"'";
const sqlJson=text=>JSON.parse(execFileSync('psql',['-X','-A','-t','-v','ON_ERROR_STOP=1',dbUrl],{input:text,stdio:['pipe','pipe','pipe']}).toString().trim());
const countRoutine="'public.wm_board_item_update_counts_v1(uuid,uuid[])'::regprocedure";
const readCountDefinition=()=>sqlJson("SELECT to_json(pg_get_functiondef("+countRoutine+"));");
const hashCountDefinition=()=>createHash('md5').update(readCountDefinition()).digest('hex');

const updatesMigration=await readFile('supabase/migrations/20261216010000_cp_wm_r143d1_group_recovery.sql','utf8');
const start=updatesMigration.indexOf('CREATE OR REPLACE FUNCTION public.wm_r142_item_updates_read_v1(');
const end=updatesMigration.indexOf('REVOKE ALL ON FUNCTION public.wm_r142_group_appearance_v1',start);
assert.ok(start>=0&&end>start,'Locate the exact production update routines');
psql(updatesMigration.slice(start,end)+
 'REVOKE ALL ON FUNCTION public.wm_r142_item_updates_read_v1(uuid,uuid),public.wm_r142_item_update_post_v1(uuid,uuid,text) FROM PUBLIC,anon,authenticated;'+
 'GRANT EXECUTE ON FUNCTION public.wm_r142_item_updates_read_v1(uuid,uuid),public.wm_r142_item_update_post_v1(uuid,uuid,text) TO authenticated;'+
 "NOTIFY pgrst, 'reload schema';");
const pagedMigration=await readFile('supabase/migrations/20261223155457_cp_board_updates_01b.sql','utf8');
psql(pagedMigration+"\nNOTIFY pgrst, 'reload schema';");
const recencyMigration=await readFile('sql/candidates/cp-board-updates-10e-recency.sql','utf8');
const originalCountDefinition=readCountDefinition();
assert.equal(hashCountDefinition(),'fb205326d81bd8c220a10c84ba8c30a0');

psql(recencyMigration+"\nNOTIFY pgrst, 'reload schema';");
assert.equal(hashCountDefinition(),'f4cfe4668e09d17ce447c9681757aefe');
const recentCountDefinition=readCountDefinition();


psql([
 'BEGIN;',
 "INSERT INTO public.profiles(id) VALUES ("+uuid(signs.owner.id)+"),("+uuid(signs.viewer.id)+");",
 "INSERT INTO public.workspace_members(workspace_id,user_id) VALUES ("+uuid(workspaceId)+","+uuid(signs.owner.id)+"),("+uuid(workspaceId)+","+uuid(signs.viewer.id)+");",
 "INSERT INTO public.work_boards(id,workspace_id,name) VALUES ("+uuid(boardId)+","+uuid(workspaceId)+",'Disposable Board');",
 "INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(boardId)+","+uuid(signs.owner.id)+",'owner'),("+uuid(boardId)+","+uuid(signs.viewer.id)+",'viewer');",
 "INSERT INTO public.work_board_groups(id,board_id,title,accent_color) VALUES ("+uuid(groupId)+","+uuid(boardId)+",'Fixture Group','#5b7cfa'),("+uuid(keepId)+","+uuid(boardId)+",'Keep Group','#dc7a34');",
 "INSERT INTO public.work_board_items(id,board_id,group_id,title) VALUES ("+uuid(itemId)+","+uuid(boardId)+","+uuid(groupId)+",'Original Item');",
 "INSERT INTO public.work_board_item_files(id,board_id,item_id,storage_path) VALUES ("+uuid(fileId)+","+uuid(boardId)+","+uuid(itemId)+","+quote(path)+");",
 "INSERT INTO public.work_board_columns(id,board_id,name) VALUES ("+uuid(idColumn)+","+uuid(boardId)+",'Item ID');",
 "INSERT INTO public.work_board_item_values(item_id,column_id,value) VALUES ("+uuid(itemId)+","+uuid(idColumn)+",'42'::jsonb);",
 "INSERT INTO public.work_board_item_updates(item_id,board_id,body,created_by) VALUES ("+uuid(itemId)+","+uuid(boardId)+",'Original text update',"+uuid(signs.owner.id)+");",
 "INSERT INTO private.wm_board_subitems_v1(id,parent_id,title) VALUES ("+uuid(subitemId)+","+uuid(itemId)+",'Original child');",
 "INSERT INTO public.work_boards(id,workspace_id,name,description) VALUES ("+uuid(nativeBoard)+","+uuid(workspaceId)+",'TimeTracker Attendance','[APSYNTRA:MODULE:TIMETRACKER]');",
 "INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(nativeBoard)+","+uuid(signs.owner.id)+",'owner');",
 'COMMIT;'
].join('\n'));
function apiFor(user,onWrite=()=>{}){
 return new DomainApi({userId:user.id,accessToken:user.token,authorized:(resource,options)=>{
  if(resource.endsWith('/wm_r143_group_lifecycle_v2'))onWrite(options.body.p_action);
  return request(resource,{token:user.token,data:options.body});
 }});
}
const owner=apiFor(signs.owner),viewer=apiFor(signs.viewer);
const snapshot=api=>api.rpc('team_recovery_fixture_snapshot',{bid:boardId});
const storage='/storage/v1/object/work-board-files/'+path;
await request(storage,{token:signs.owner.token,data:file,headers:{'Content-Type':'text/plain','x-upsert':'false'}});
async function download(){
 return request('/storage/v1/object/authenticated/work-board-files/'+path,
  {token:signs.owner.token,raw:true});
}
assert.equal(digest(await download()),digest(file));

const related=api=>api.rpc('team_recovery_fixture_related',{bid:boardId});
const initial=await snapshot(owner);
const cfg={p_board_id:boardId,p_expected_updated_at:initial.board.updated_at,p_action:'adopt',p_column_id:idColumn,p_name:null,p_settings:{mode:'custom',prefix:'TST',zeros:2,copy:'id'}};
const configure=(api,args)=>api.rpc('wm_board_item_id_configure',args,{retryUnauthorized:false});
const readIds=(api,id=boardId,items=[itemId])=>api.rpc('wm_board_item_id_read',{p_board_id:id,p_item_ids:items},{freshRead:true});
await assert.rejects(configure(viewer,cfg),e=>e.code==='42501');
await assert.rejects(readIds(owner,nativeBoard),e=>e.code==='42501');
await assert.rejects(request('/rest/v1/rpc/wm_board_item_id_read',{data:{p_board_id:boardId,p_item_ids:[itemId]}}),e=>[401,403,404].includes(e.status));
const receipt=await configure(owner,cfg);
assert.equal(receipt.column_id,idColumn);
assert.equal(receipt.action,'adopt');
await assert.rejects(configure(owner,cfg),e=>e.code==='40001');
assert.deepEqual(await readIds(owner),[{item_id:itemId,column_id:idColumn,ordinal:1}]);
assert.deepEqual(await readIds(viewer),await readIds(owner));
const originalRelated=await related(owner);
assert.equal(originalRelated.values[0].value,42);
assert.equal(originalRelated.updates[0].body,'Original text update');
assert.equal(originalRelated.subitems[0].id,subitemId);
psql(`DO $test$ BEGIN
 BEGIN UPDATE public.work_board_item_values SET value='99'::jsonb WHERE item_id='${itemId}' AND column_id='${idColumn}'; RAISE EXCEPTION 'Write unexpectedly allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.work_board_columns WHERE id='${idColumn}'; RAISE EXCEPTION 'Delete unexpectedly allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END $test$;`);
assert.deepEqual(await related(owner),originalRelated);
console.log('PASS signed Item ID adoption: owner accepted, viewer/anonymous/native denied, stale write denied, existing 42 retained, direct overwrite and deletion denied.');
const before=await snapshot(owner);
assert.equal(before.items[0].id,itemId);
assert.equal(before.files[0].id,fileId);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
const origin='http://localhost/APSYNTRACRM/';
try{
 for(const role of Object.keys(signs)){
  for(const width of [1440,390]){
   const signed=await openSignedTeamBoard(browser,{apiUrl,anon,account:signs[role],boardId,width});
   try{await verifyBoardPageRead(signed,role==='owner',itemId);}
   finally{await signed.context.close();}
   console.log('PASS signed actual Board page: '+role+' '+width+'px, row/group/search and edit visibility.');
  }
 }
 for(const action of ['archive','trash']){
  const start=await snapshot(owner);
  const group=start.groups.find(row=>row.id===groupId);
  const cases=[];
  const client=apiFor(signs.owner,write=>cases.push(write));
  const moved=await changeBoardGroupRecovery(client,{workspaceId,boardId,groupId,
   revision:group.updated_at,action,expectedItemCount:1});
  assert.equal(moved.itemCount,1);
  const hidden=await snapshot(client);
  assert.equal(hidden.groups.some(row=>row.id===groupId),false);
  assert.equal(hidden.items.length,0);
  assert.equal(hidden.files.length,0);
  assert.deepEqual(await related(client),{values:[],updates:[],subitems:[]});
  assert.deepEqual(await readIds(client),[]);
  await assert.rejects(loadBoardUpdateCounts(client,boardId,[itemId]),e=>e.code==='42501');
  await assert.rejects(loadBoardUpdateHistory(viewer,boardId,itemId),e=>e.code==='42501');
  const now=new Date(),filter={tab:action,year:now.getFullYear(),month:now.getMonth()+1};
  const ownerHistory=await readBoardGroupRecovery(client,filter,workspaceId);
  const viewerHistory=await readBoardGroupRecovery(viewer,filter,workspaceId);
  const row=ownerHistory.find(record=>record.id===groupId);
  assert.ok(row?.can_restore);
  assert.equal(viewerHistory.find(record=>record.id===groupId)?.can_restore,false);
  {
   for(const role of Object.keys(signs)){
    const signed=await openSignedTeamBoard(browser,{apiUrl,anon,account:signs[role],boardId,
     width:role==='owner'?1440:390});
    try{await verifyBoardRecoveryRead(signed,role==='owner',action);}
    finally{await signed.context.close();}
    console.log('PASS signed full Board recovery view: '+role+'; no write from the page.');
   }
  }
  const page=await browser.newPage({viewport:{width:390,height:780}});
  let nav=0, historyReads=0, boardReads=0;
  const reconciler=createGroupRestoreReconciler({delays:[0]});
  await page.route('**/*',async route=>{
   const target=route.request().url();
   if(target===origin){
    nav++;
    return route.fulfill({contentType:'text/html',
     body:'<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="frontend/board/presentation/monday-board.css"><body></body>'});
   }
   const filename=target.slice(origin.length);
   if(target.startsWith(origin)&&['frontend/board/presentation/team-group-recovery-dialog.js',
    'frontend/board/presentation/monday-board.css'].includes(filename))
    return route.fulfill({body:await readFile(filename),contentType:filename.endsWith('.css')?'text/css':'text/javascript'});
   return route.abort();
  });
  const scope={row,userId:signs.owner.id,workspaceId};
  await page.exposeFunction('loadRecovery',f=>readBoardGroupRecovery(client,f,workspaceId));
  await page.exposeFunction('getRecoveryStatus',r=>reconciler.status({...scope,row:r}));
  await page.exposeFunction('restoreGroup',async(r,selectedFilter)=>{
   assert.equal(r.id,groupId);
   try{
    return {ok:true,result:await reconciler.restore({...scope,row:r,filter:selectedFilter,api:client,
     verify:async()=>{assert.equal((await request('/auth/v1/user',{token:signs.owner.token})).id,signs.owner.id);},
     readBoard:async()=>{
      boardReads++;
      // Trash exercises pending second proof, followed by read-only recheck.
      if(action==='trash'&&boardReads===2)return null;
      return snapshot(client);
     },
     loadHistory:async f=>{
      const fresh=await readBoardGroupRecovery(client,f,workspaceId);
      historyReads++;
      // Deliver one deliberately stale observation to exercise the read-only recheck.
      return historyReads===1?[...fresh,row]:fresh;
     }})};
   }catch(error){return {ok:false,code:error.code??null,message:error.message};}
  });
  await page.goto(origin);
  await page.evaluate(async()=>{
   const {openTeamGroupRecoveryDialog}=await import('./frontend/board/presentation/team-group-recovery-dialog.js');
   let accepted=false;
   openTeamGroupRecoveryDialog({doc:document,current:()=>true,load:window.loadRecovery,
    status:()=>accepted?'receipt':null,restore:async(row,filter)=>{
     const reply=await window.restoreGroup(row,filter);
     if(!reply.ok){
      accepted=reply.code==='GROUP_RESTORE_SYNC_PENDING';
      throw Object.assign(new Error(reply.message),{code:reply.code});
     }
     return reply.result;
    }});
  });
  const dialog=page.getByRole('dialog',{name:'Group recovery'});
  if(action==='trash')await dialog.getByRole('button',{name:'Trash',exact:true}).click();
  await dialog.getByText('Fixture Group (1 item)').waitFor();
  page.once('dialog',confirm=>confirm.accept());
  await dialog.getByRole('button',{name:'Restore',exact:true}).click();
  if(action==='trash'){
   await dialog.getByText(/Restore was accepted/).waitFor();
   await dialog.getByRole('button',{name:'Recheck restore',exact:true}).click();
  }
  await dialog.getByText(/Group restored\./).waitFor();
  assert.ok(boardReads>=2,'Contradictory history requires a second independent board read');
  assert.equal(nav,1);
  assert.deepEqual(cases,[action,'restore']);
  const after=await snapshot(client);
  assert.deepEqual(after.items,before.items);
  assert.deepEqual(after.files,before.files);
  assert.deepEqual(await related(client),originalRelated);
  assert.deepEqual(await readIds(client),[{item_id:itemId,column_id:idColumn,ordinal:1}]);
  assert.equal(after.groups.find(record=>record.id===groupId)?.id,groupId);
  assert.equal((await readBoardGroupRecovery(client,filter,workspaceId)).length,0);
  assert.deepEqual(await download(),file);
  console.log('PASS '+action+' → restore: signed dialog, one restore, no reload, matched records and attachment SHA-256 '+digest(file));
  await page.close();
 }
}finally{await browser.close();}

const newItem=randomUUID();
psql("INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by) VALUES ("+uuid(newItem)+","+uuid(boardId)+","+uuid(keepId)+",'Second fixture item',"+uuid(signs.owner.id)+");");
assert.deepEqual(await readIds(owner,boardId,[newItem]),[{item_id:newItem,column_id:idColumn,ordinal:2}]);
const finalRelated=await related(owner);
assert.equal(finalRelated.values.find(x=>x.item_id===newItem).value,43);
assert.equal(finalRelated.values.find(x=>x.item_id===itemId).value,42);
assert.deepEqual(finalRelated.updates,originalRelated.updates);
assert.deepEqual(finalRelated.subitems,originalRelated.subitems);
assert.deepEqual(await download(),file);
console.log('PASS Item ID allocation after archive/trash restoration, preserved original values, subitem, update and attachment.');

// Actual signed Board page, exact production R142 read/post routines, two real
// GoTrue actors. Run these mutations only after recovery fidelity is certified.
const updatesBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
// Equal timestamps deliberately force the bigint tie-breaker across two page
// boundaries. The existing update remains untouched and must appear exactly once.
psql("INSERT INTO public.work_board_item_updates(item_id,board_id,body,created_by,created_at) SELECT "+
 uuid(itemId)+","+uuid(boardId)+",'Historical update '||n,"+uuid(signs.owner.id)+
 ",clock_timestamp()::date-interval '1 day' FROM generate_series(1,101) AS n;");
let expectedUpdates=102;
const counts=await loadBoardUpdateCounts(viewer,boardId,[itemId,newItem]);
assert.equal(counts.get(itemId),'102');assert.equal(counts.get(newItem),'0');
const signedRecency=await viewer.rpc('wm_board_item_update_counts_v1',{p_board_id:boardId,p_item_ids:[itemId,newItem]});
assert.ok(Number.isFinite(Date.parse(signedRecency.counts.find(x=>x.itemId===itemId).latestCreatedAt)));
assert.equal(signedRecency.counts.find(x=>x.itemId===newItem).latestCreatedAt,null);
await assert.rejects(loadBoardUpdateCounts(owner,boardId,[itemId,randomUUID()]),e=>e.code==='42501');
await assert.rejects(request('/rest/v1/rpc/wm_board_item_update_counts_v1',{data:{p_board_id:boardId,p_item_ids:[itemId]}}),e=>[401,403,404].includes(e.status));
await assert.rejects(request('/rest/v1/rpc/wm_board_item_updates_page_v1',{data:{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:null}}),e=>[401,403,404].includes(e.status));
await assert.rejects(owner.rpc('wm_board_item_update_counts_v1',{p_board_id:boardId,p_item_ids:Array.from({length:501},()=>randomUUID())}),e=>e.code==='22023');
await assert.rejects(owner.rpc('wm_board_item_updates_page_v1',{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:'1'}),e=>e.code==='22023');
await assert.rejects(owner.rpc('wm_board_item_update_counts_v1',{p_board_id:boardId,p_item_ids:[itemId,itemId]}),e=>e.code==='22023');
psql("UPDATE public.work_board_items SET archived_at=now() WHERE id="+uuid(newItem)+";");
await assert.rejects(loadBoardUpdateCounts(viewer,boardId,[newItem]),e=>e.code==='42501');
await assert.rejects(loadBoardUpdateHistory(viewer,boardId,newItem),e=>e.code==='42501');
psql("UPDATE public.work_board_items SET archived_at=NULL WHERE id="+uuid(newItem)+";");
psql("DELETE FROM public.work_board_members WHERE board_id="+uuid(boardId)+" AND user_id="+uuid(signs.viewer.id)+";");
await assert.rejects(loadBoardUpdateCounts(viewer,boardId,[itemId]),e=>e.code==='42501');
await assert.rejects(loadBoardUpdateHistory(viewer,boardId,itemId),e=>e.code==='42501');
psql("INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(boardId)+","+uuid(signs.viewer.id)+",'viewer');");
// Real 200-row page-sized count projection, without loading any update bodies.
const countBoard=randomUUID(),countGroup=randomUUID();
const additionalItems=Array.from({length:500},()=>randomUUID());
psql("INSERT INTO public.work_boards(id,workspace_id,name) VALUES ("+uuid(countBoard)+","+uuid(workspaceId)+",'Count page fixture');"+
 "INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(countBoard)+","+uuid(signs.owner.id)+",'owner');"+
 "INSERT INTO public.work_board_groups(id,board_id,title,accent_color) VALUES ("+uuid(countGroup)+","+uuid(countBoard)+",'Count group','#5b7cfa');"+
 "INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by) VALUES "+
 additionalItems.map(id=>"("+uuid(id)+","+uuid(countBoard)+","+uuid(countGroup)+",'Count page fixture',"+uuid(signs.owner.id)+")").join(",")+";"+
 "INSERT INTO public.work_board_item_updates(item_id,board_id,body,created_by) VALUES ("+uuid(additionalItems[0])+","+uuid(countBoard)+",'Count proof',"+uuid(signs.owner.id)+");");
const pageCounts=await loadBoardUpdateCounts(owner,countBoard,additionalItems.slice(0,200));
assert.equal(pageCounts.size,200);assert.equal(pageCounts.get(additionalItems[0]),'1');
assert.equal([...pageCounts.values()].filter(n=>n==='0').length,199);
await assert.rejects(loadBoardUpdateCounts(owner,boardId,[itemId,additionalItems[0]]),e=>e.code==='42501');
await assert.rejects(loadBoardUpdateHistory(owner,boardId,additionalItems[0]),e=>e.code==='42501');
// The extra Board exists only in the disposable stack and is removed with it.
console.log('BOARD_COUNTS_BATCH_PASS '+JSON.stringify({items:200,zero:199,nonzero:1,archivedDenied:true,revokedDenied:true}));
// Compare the exact previous and candidate definitions against the same signed
// 500-item request, including populated, stale, fresh and empty histories.
// All swaps here are in the loopback disposable database only.
psql("INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(countBoard)+","+uuid(signs.viewer.id)+",'viewer');"+
 "INSERT INTO public.work_board_item_updates(item_id,board_id,body,created_by,created_at) SELECT i.id,"+uuid(countBoard)+
 ",'Benchmark proof',"+uuid(signs.owner.id)+",now()-CASE WHEN i.id=ANY(ARRAY["+additionalItems.slice(0,125).map(uuid).join(",")+"]) THEN interval '15 days' ELSE interval '1 day' END FROM public.work_board_items i CROSS JOIN generate_series(1,20) WHERE i.id=ANY(ARRAY["+additionalItems.slice(0,250).map(uuid).join(",")+"]);"+
 "CREATE INDEX IF NOT EXISTS work_board_item_updates_item_idx ON public.work_board_item_updates(item_id,created_at DESC,id DESC);"+
 "ANALYZE public.work_board_items; ANALYZE public.work_board_item_updates;");
function aggregatePlan(definition){
 const aggregate=definition.match(/SELECT jsonb_agg[\s\S]+?WHERE i.board_id=p_board_id AND i.id=ANY\(p_item_ids\);/)[0]
  .replace(' INTO rows','').replaceAll('p_board_id',uuid(countBoard)).replaceAll('p_item_ids','ARRAY['+additionalItems.map(uuid).join(',')+']');
 const tree=sqlJson("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) "+aggregate);
 const indexNodes=[];
 function inspect(node){
  if(node['Index Name'])indexNodes.push(node['Index Name']);
  for(const child of node.Plans||[])inspect(child);
 }
 inspect(tree[0].Plan);
 assert.ok(indexNodes.includes('work_board_item_updates_item_idx'),'Use the existing production-keyed update index');
 return {indexes:[...new Set(indexNodes)],milliseconds:tree[0]['Execution Time']};
}
const oldPlan=aggregatePlan(originalCountDefinition),recentPlan=aggregatePlan(recentCountDefinition);
const planSamples={old:[],recent:[]};
const rpcPayload={p_board_id:countBoard,p_item_ids:additionalItems};
const samples={old:[],recent:[]};
const compareCounts=result=>result.counts.map(({itemId,count})=>({itemId,count}));
let baselineCounts;
const median=values=>{const sorted=[...values].sort((a,b)=>a-b);return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;};
for(let pair=0;pair<6;pair++){
 for(const mode of pair%2===0?['old','recent']:['recent','old']){
  const definition=mode==='old'?originalCountDefinition:recentCountDefinition;
  psql(definition);
  planSamples[mode].push(aggregatePlan(definition).milliseconds);
  const token=pair%2===0?signs.owner.token:signs.viewer.token;
  const measure=()=>request('/rest/v1/rpc/wm_board_item_update_counts_v1',{token,data:rpcPayload});
  await measure(); // warm identical connection and plan
  const batch=[];
  for(let n=0;n<3;n++){
   const started=performance.now();
   const result=await measure();
   batch.push(performance.now()-started);
   assert.equal(result.counts.length,500);
   if(!baselineCounts)baselineCounts=compareCounts(result);
   assert.deepEqual(compareCounts(result),baselineCounts);
   if(mode==='recent'){
    const byId=new Map(result.counts.map(row=>[row.itemId,row]));
    assert.ok(Date.parse(byId.get(additionalItems[200]).latestCreatedAt)>Date.now()-7*86400000);
    assert.ok(Date.parse(byId.get(additionalItems[100]).latestCreatedAt)<Date.now()-7*86400000);
    assert.equal(byId.get(additionalItems[499]).latestCreatedAt,null);
   }
  }
  samples[mode].push(median(batch));
 }
}
psql(recentCountDefinition);
assert.equal(hashCountDefinition(),'f4cfe4668e09d17ce447c9681757aefe');
const oldMs=median(samples.old),recentMs=median(samples.recent);
const oldPlanMs=median(planSamples.old),recentPlanMs=median(planSamples.recent);
console.log('BOARD_COUNTS_RECENCY_BENCHMARK '+JSON.stringify({items:500,pairs:6,oldPlan,recentPlan,planSamples,oldPlanMs,recentPlanMs,samples,oldMs,recentMs}));
assert.ok(recentMs<=Math.max(oldMs*1.15,oldMs+10),'Signed 500-item count median must not meaningfully regress');
assert.ok(recentPlanMs<=Math.max(oldPlanMs*1.15,oldPlanMs+2),'Indexed aggregate execution median must not meaningfully regress');
// Restore the original 200-item fixture for the remaining Board scenarios.
psql("DELETE FROM public.work_board_item_updates WHERE board_id="+uuid(countBoard)+" AND body='Benchmark proof';"+
 "DELETE FROM public.work_board_items WHERE id=ANY(ARRAY["+additionalItems.slice(200).map(uuid).join(',')+"]);"+
 "DELETE FROM public.work_board_members WHERE board_id="+uuid(countBoard)+" AND user_id="+uuid(signs.viewer.id)+";");


// Verify a new post between pages cannot move already-seen older rows.
const firstPage=await loadBoardUpdateHistory(owner,boardId,itemId);
assert.equal(firstPage.updates.length,50);
const inserted=await owner.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'Concurrent fixture update'});
expectedUpdates++;
const secondPage=await loadBoardUpdateHistory(owner,boardId,itemId,firstPage.updates.at(-1));
const thirdPage=await loadBoardUpdateHistory(owner,boardId,itemId,secondPage.updates.at(-1));
const historical=[...firstPage.updates,...secondPage.updates,...thirdPage.updates];
assert.equal(historical.length,102);
assert.equal(new Set(historical.map(x=>x.id)).size,102);
assert.equal(historical.some(x=>x.id===inserted.id),false);
assert.equal(thirdPage.hasMore,false);
console.log('BOARD_HISTORY_CURSOR_PASS '+JSON.stringify({history:102,unique:102,concurrentInsertExcluded:true,zeroCount:true,batchLimit:true,anonymousDenied:true}));
try{
 for(const role of ['owner','viewer'])for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(updatesBrowser,{apiUrl,anon,account:signs[role],boardId,width,delayUpdateReadMs:180});
  try{
   const {page,updateRequests}=signed;
   await page.waitForFunction(({id,total})=>document.querySelector('[data-board-update-count="'+id+'"]').textContent===total,{id:itemId,total:String(expectedUpdates)});
   assert.equal(updateRequests.reads,0,'No eager per-item history reads on Board entry');
   assert.equal(updateRequests.writes,0);
   assert.equal(updateRequests.batches.length,1,'One count projection for visible signed Board items');
   assert.deepEqual([...updateRequests.batches[0]].sort(),[itemId,newItem].sort());
   const emptyBadge=page.locator('[data-board-update-count="'+newItem+'"]');
   assert.equal(await emptyBadge.isHidden(),true);
   assert.equal(await emptyBadge.getAttribute('aria-label'),'0 updates');
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const row=page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]');
   // Playwright scrolls an offscreen mobile row into view before clicking.
   // Compare the actual cell slot relative to its row, not viewport scroll position.
   await row.scrollIntoViewIfNeeded();
   const geometry=()=>row.evaluate(button=>{
    const box=button.getBoundingClientRect(),tr=button.closest('tr').getBoundingClientRect();
    return {x:box.x-tr.x,y:box.y-tr.y,width:box.width,height:box.height,rowHeight:tr.height};
   });
   const rowBounds=await geometry();
   let reads=0,writes=0;
   page.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(path.endsWith('/wm_board_item_updates_page_v1'))reads++;
    if(path.endsWith('/wm_r142_item_update_post_v1'))writes++;
   });
   await page.evaluate(()=>{
    let began=0;window.updatesActivation=[];
    document.addEventListener('click',event=>{
     if(event.target.closest('[data-action="board-item-detail"]'))began=performance.now();
    },true);
    document.addEventListener('focusin',event=>{
     if(began&&event.target.closest('.board-updates-drawer')){
      window.updatesActivation.push({ms:performance.now()-began,loading:!!event.target.closest('.board-updates-drawer').querySelector('[role="status"]')&&event.target.closest('.board-updates-drawer').textContent.includes('Checking signed item access')});began=0;
     }
    },true);
   });
   await row.click();
   const drawer=page.locator('.board-updates-drawer');
   // The authorized React host can replace the initial loading shell before Playwright's next poll.
   // Capture that first synchronous focus/loader in the actual click handler instead.
   try{await drawer.locator('.bu-card').first().waitFor({timeout:12000});}
   catch(error){throw new Error('Signed Updates did not load: '+JSON.stringify({role,width,theme,activation:await page.evaluate(()=>window.updatesActivation),text:(await page.locator('body').innerText()).slice(-700),reads,writes}),{cause:error});}
   assert.equal(await page.locator('[data-board-update-count="'+itemId+'"]').innerText(),String(expectedUpdates));
   const timing=await page.evaluate(()=>window.updatesActivation);
   assert.ok(timing.length===1&&timing[0].loading&&timing[0].ms<=50,'Signed drawer activation and initial loading feedback '+JSON.stringify(timing));
   assert.equal(reads,1);assert.equal(writes,0);
   assert.equal(await drawer.locator('.bu-card').count(),50);
   for(const size of [100,expectedUpdates]){
    await drawer.getByRole('button',{name:'Load earlier updates',exact:true}).click();
    await drawer.waitFor({state:'visible'});
    await page.waitForFunction(expected=>document.querySelectorAll('.board-updates-drawer .bu-card').length===expected,size);
   }
   assert.equal(reads,3);
   assert.equal(await drawer.getByText('Original text update',{exact:true}).count(),1);
   assert.equal(await drawer.getByRole('button',{name:'Load earlier updates',exact:true}).count(),0);
   const bodies=await drawer.locator('.bu-body').allTextContents();
   assert.equal(new Set(bodies).size,expectedUpdates);
   assert.equal(await drawer.getByRole('textbox',{name:'Write an update'}).count(),role==='owner'?1:0);
   if(role==='owner'){
    const body='Signed update '+width+' '+theme;
    await drawer.getByRole('textbox',{name:'Write an update'}).fill(body);
    await drawer.getByRole('button',{name:'Update',exact:true}).click();
    await drawer.locator('.bu-card .bu-body').filter({hasText:body}).waitFor();
    expectedUpdates++;
    assert.equal(writes,1);
    assert.equal(await drawer.locator('.bu-card').count(),expectedUpdates);
    await page.waitForFunction(({id,total})=>document.querySelector('[data-board-update-count="'+id+'"]').textContent===total,{id:itemId,total:String(expectedUpdates)});
    const persisted=await loadBoardUpdateHistory(owner,boardId,itemId);
    assert.equal(persisted.totalCount,String(expectedUpdates));
    assert.equal(persisted.updates[0].body,body);
    assert.equal(persisted.updates[0].authorId,signs.owner.id);
   }else{
    assert.equal(await drawer.locator('.bu-card').count(),expectedUpdates);
    assert.equal(writes,0);
   }
   await drawer.getByRole('button',{name:'Close item updates'}).click();
   await drawer.waitFor({state:'hidden'});
   assert.deepEqual(await geometry(),rowBounds,'Updates changed the message slot geometry relative to its row');
   console.log('BOARD_UPDATES_SIGNED_PASS '+JSON.stringify({role,width,theme,activationMs:timing[0].ms,reads,writes,count:expectedUpdates}));
  }finally{await signed.context.close();}
 }
 await assert.rejects(viewer.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'Denied'}),e=>e.code==='42501');
 assert.equal((await loadBoardUpdateHistory(owner,boardId,itemId)).totalCount,String(expectedUpdates));
 assert.equal(digest(await download()),digest(file));
 console.log('BOARD_UPDATES_SIGNED_PERSISTENCE_PASS '+JSON.stringify({count:expectedUpdates,posts:expectedUpdates-102,originalAttachmentPreserved:true}));
}finally{await updatesBrowser.close();}

// M2A runs only after proving the complete M1B rolling-upgrade behavior above.
const extension=await readFile('sql/tests/board-team-rich-updates-disposable.sql','utf8');
psql("SET apsyntra.fixture='team-board-recovery-local';"+extension);
const groupStart=updatesMigration.lastIndexOf('CREATE OR REPLACE FUNCTION public.wm_group_operation_v1(');
const groupEnd=updatesMigration.indexOf('CREATE OR REPLACE FUNCTION public.wm_board_group_view_read(',groupStart);
assert.ok(groupStart>=0&&groupEnd>groupStart);
psql(updatesMigration.slice(groupStart,groupEnd).replaceAll('\r\n','\n')+
 'REVOKE ALL ON FUNCTION public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) FROM PUBLIC,anon,authenticated;'+
 'GRANT EXECUTE ON FUNCTION public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) TO authenticated;');
const richMigration=await readFile('supabase/migrations/20261223171535_cp_board_updates_02a.sql','utf8');
psql(richMigration+"\nNOTIFY pgrst, 'reload schema';");
// NOTIFY schedules an asynchronous PostgREST schema reload. Wait only on
// the signed read-only endpoint; never retry or soften a denied write.
let richSchemaReady=false;
for(let attempt=0;attempt<40;attempt++){
 try {
  const page=await request('/rest/v1/rpc/wm_board_item_updates_page_v2',{token:signs.viewer.token,
   data:{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:null}});
  assert.equal(page.richEnabled,true);richSchemaReady=true;break;
 }catch(error){
  if(error.code!=='PGRST202')throw error;
  await new Promise(resolve=>setTimeout(resolve,250));
 }
}
assert.equal(richSchemaReady,true,'PostgREST did not load the new signed rich update schema');

const richDraft={version:1,document:{type:'doc',content:[
 {type:'paragraph',content:[{type:'text',text:'Rich lifecycle proof',marks:[{type:'bold'}]}]},
 {type:'taskList',content:[{type:'taskItem',attrs:{checked:false},content:[{type:'paragraph',content:[{type:'text',text:'Check me'}]}]}]}
]},plainText:'Rich lifecycle proof\nCheck me'};
await assert.rejects(postBoardUpdateRich(viewer,boardId,itemId,richDraft),e=>e.code==='42501');
await assert.rejects(owner.rpc('wm_board_item_rich_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'mismatched text',p_rich_content:{version:1,document:richDraft.document}}),e=>e.code==='22023');
await assert.rejects(owner.rpc('wm_board_item_rich_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'unsafe',p_rich_content:{version:1,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'unsafe',marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]}]}]}}}),e=>e.code==='22023');
const lifecycleBoard=randomUUID(),lifecycleTarget=randomUUID(),lifecycleGroup=randomUUID(),lifecycleKeep=randomUUID(),targetGroup=randomUUID(),lifecycleItem=randomUUID();
psql("INSERT INTO public.work_boards(id,workspace_id,name) VALUES ("+uuid(lifecycleBoard)+","+uuid(workspaceId)+",'Rich lifecycle fixture'),("+uuid(lifecycleTarget)+","+uuid(workspaceId)+",'Rich lifecycle target');"+
 "INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(lifecycleBoard)+","+uuid(signs.owner.id)+",'owner'),("+uuid(lifecycleTarget)+","+uuid(signs.owner.id)+",'owner'),("+uuid(lifecycleBoard)+","+uuid(signs.viewer.id)+",'viewer'),("+uuid(lifecycleTarget)+","+uuid(signs.viewer.id)+",'viewer');"+
 "INSERT INTO public.work_board_groups(id,board_id,title,accent_color,position) VALUES ("+uuid(lifecycleGroup)+","+uuid(lifecycleBoard)+",'Rich group','#5b7cfa',0),("+uuid(lifecycleKeep)+","+uuid(lifecycleBoard)+",'Keep group','#5b7cfa',1),("+uuid(targetGroup)+","+uuid(lifecycleTarget)+",'Target group','#5b7cfa',0);"+
 "INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by) VALUES ("+uuid(lifecycleItem)+","+uuid(lifecycleBoard)+","+uuid(lifecycleGroup)+",'Rich fixture item',"+uuid(signs.owner.id)+");");
const richPost=await postBoardUpdateRich(owner,lifecycleBoard,lifecycleItem,richDraft);
assert.deepEqual(richPost.richContent.document,richDraft.document);
await assert.rejects(toggleBoardUpdateChecklist(viewer,lifecycleBoard,lifecycleItem,richPost,[1,0],true),e=>e.code==='42501');
const richToggled=await toggleBoardUpdateChecklist(owner,lifecycleBoard,lifecycleItem,richPost,[1,0],true);
assert.equal(richToggled.richContent.document.content[1].content[0].attrs.checked,true);
await assert.rejects(toggleBoardUpdateChecklist(owner,lifecycleBoard,lifecycleItem,richPost,[1,0],false),e=>e.code==='40001');
const sqlValue=query=>execFileSync('psql',['-X','-At','-v','ON_ERROR_STOP=1',dbUrl],{input:query,encoding:'utf8'}).trim();
const groupRevision=id=>JSON.parse(sqlValue("SELECT json_build_object('revision',updated_at,'boardId',board_id) FROM public.work_board_groups WHERE id="+uuid(id)+";")).revision;
const copy=await owner.rpc('wm_group_operation_v1',{p_board_id:lifecycleBoard,p_group_id:lifecycleGroup,p_expected_updated_at:await groupRevision(lifecycleGroup),p_action:'updates',p_destination_id:null},{retryUnauthorized:false});
const copiedItems=JSON.parse(sqlValue("SELECT json_agg(id) FROM public.work_board_items WHERE group_id="+uuid(copy.groupId)+";"));
assert.equal(copiedItems.length,1);
const copiedHistory=await loadBoardUpdateRichHistory(viewer,lifecycleBoard,copiedItems[0]);
assert.deepEqual(copiedHistory.updates[0].richContent,richToggled.richContent);
assert.equal(copiedHistory.updates[0].body,richDraft.plainText);
await owner.rpc('wm_group_operation_v1',{p_board_id:lifecycleBoard,p_group_id:lifecycleGroup,p_expected_updated_at:await groupRevision(lifecycleGroup),p_action:'move',p_destination_id:lifecycleTarget},{retryUnauthorized:false});
const moved=await loadBoardUpdateRichHistory(viewer,lifecycleTarget,lifecycleItem);
assert.deepEqual(moved.updates[0].richContent,richToggled.richContent);
await assert.rejects(loadBoardUpdateRichHistory(viewer,lifecycleBoard,lifecycleItem),e=>e.code==='42501');
// Existing lifecycle implementation remains the authority for archive and trash.
for(const action of ['archive','trash']){
 await changeBoardGroupRecovery(owner,{workspaceId,boardId:lifecycleTarget,groupId:lifecycleGroup,revision:await groupRevision(lifecycleGroup),action,expectedItemCount:1});
 await assert.rejects(loadBoardUpdateRichHistory(viewer,lifecycleTarget,lifecycleItem),e=>e.code==='42501');
 await changeBoardGroupRecovery(owner,{workspaceId,boardId:lifecycleTarget,groupId:lifecycleGroup,revision:await groupRevision(lifecycleGroup),action:'restore'});
 const restored=await loadBoardUpdateRichHistory(viewer,lifecycleTarget,lifecycleItem);
 assert.deepEqual(restored.updates[0].richContent,richToggled.richContent);
}
const maxText='😀'.repeat(5000),maxDoc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:maxText}]}]};
const maxReceipt=await postBoardUpdateRich(owner,lifecycleTarget,lifecycleItem,{version:1,document:maxDoc,plainText:maxText});
assert.equal(Array.from(maxReceipt.body).length,5000);
await assert.rejects(owner.rpc('wm_board_item_rich_update_post_v1',{p_board_id:lifecycleTarget,p_item_id:lifecycleItem,p_body:maxText+'😀',p_rich_content:{version:1,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:maxText+'😀'}]}]}}}),e=>e.code==='22023');
console.log('BOARD_RICH_SQL_PASS '+JSON.stringify({copy:true,move:true,archiveRestore:true,trashRestore:true,staleCAS:true,viewerDenied:true,unsafeLinkDenied:true,maxUnicode:5000}));

const richBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
let latestBody='';
try{
 for(const role of ['owner','viewer'])for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(richBrowser,{apiUrl,anon,account:signs[role],boardId,width});
  try{
   const {page,updateRequests}=signed;
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const row=page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]');
   await page.waitForFunction(({id,total})=>document.querySelector('[data-board-update-count="'+id+'"]').textContent===total,{id:itemId,total:String(expectedUpdates)});
   assert.equal(updateRequests.reads,0);
   let posts=0,toggles=0,richLoads=0;
   page.on('request',req=>{const path=new URL(req.url()).pathname;if(path.endsWith('/wm_board_item_rich_update_post_v1'))posts++;if(path.endsWith('/wm_board_item_update_checklist_v1'))toggles++;if(path.endsWith('/board-update-rich-host.js'))richLoads++;});
   await row.click();
   const drawer=page.locator('.board-updates-drawer');
   await drawer.locator('.bu-card').first().waitFor();
   assert.equal(richLoads,0,'Tiptap loaded before formatting requested');
   if(role==='owner'){
    latestBody='Rich signed '+width+' '+theme;
    await drawer.getByRole('textbox',{name:'Write an update'}).fill(latestBody);
    await drawer.getByRole('button',{name:'Format update'}).click();
    const editor=drawer.getByRole('textbox',{name:'Write a formatted update'});
    await editor.waitFor();
    assert.equal(await editor.innerText(),latestBody);
    await editor.press('Control+a');
    await drawer.getByRole('button',{name:'Bold',exact:true}).click();
    await editor.press('End');await editor.press('Enter');
    await drawer.getByRole('button',{name:'Checklist',exact:true}).click();
    await editor.pressSequentially('Verify item');
    await drawer.getByRole('button',{name:'Update',exact:true}).click();
    const card=drawer.locator('.bu-card').first();
    await card.locator('.bu-rich-content strong').getByText(latestBody,{exact:true}).waitFor();
    expectedUpdates++;
    assert.equal(posts,1);assert.equal(richLoads,1);
    await card.getByRole('checkbox',{name:'Incomplete task'}).click();
    await card.getByRole('checkbox',{name:'Completed task'}).waitFor();
    await drawer.getByText('Checklist updated.',{exact:true}).waitFor();
    assert.equal(toggles,1);
    const persisted=await loadBoardUpdateRichHistory(owner,boardId,itemId);
    assert.equal(persisted.totalCount,String(expectedUpdates));
    assert.equal(persisted.updates[0].richContent.document.content[1].content[0].attrs.checked,true);
    await drawer.getByRole('button',{name:'Close item updates'}).click();
    await drawer.waitFor({state:'hidden'});
    await row.click();await drawer.locator('.bu-card').first().getByRole('checkbox',{name:'Completed task'}).waitFor();
   }else{
    const card=drawer.locator('.bu-card').first();
    await card.locator('.bu-rich-content strong').getByText(latestBody,{exact:true}).waitFor();
    assert.equal(await card.getByRole('checkbox',{name:'Completed task'}).isDisabled(),true);
    assert.equal(await drawer.getByRole('button',{name:'Format update'}).count(),0);assert.equal(richLoads,0);
    assert.equal(posts,0);assert.equal(toggles,0);
   }
   console.log('BOARD_RICH_SIGNED_PASS '+JSON.stringify({role,width,theme,posts,toggles,richLoads,count:expectedUpdates}));
  }finally{await signed.context.close();}
 }
 const final=await loadBoardUpdateRichHistory(owner,boardId,itemId);
 assert.equal(final.totalCount,String(expectedUpdates));assert.equal(digest(await download()),digest(file));
 console.log('BOARD_RICH_SIGNED_PERSISTENCE_PASS '+JSON.stringify({count:expectedUpdates,originalAttachmentPreserved:true}));
}finally{await richBrowser.close();}

// M2B: install exact legacy item-file registration, then additive attachment RPCs.
const fileExtension=await readFile('sql/tests/board-team-update-files-disposable.sql','utf8');
psql("SET apsyntra.fixture='team-board-recovery-local';"+fileExtension);
const registry=await readFile('supabase/migrations/20260922141400_stage_g_m50_rich_item_workspace_file_recovery.sql','utf8');
const registerStart=registry.indexOf('create or replace function public.wm_register_board_item_file(');
const registerEnd=registry.indexOf('-- Metadata finalization',registerStart);
assert.ok(registerStart>=0&&registerEnd>registerStart);
psql(registry.slice(registerStart,registerEnd)+'REVOKE ALL ON FUNCTION public.wm_register_board_item_file(uuid,text,text,text,bigint) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.wm_register_board_item_file(uuid,text,text,text,bigint) TO authenticated;');
const filesMigration=await readFile('supabase/migrations/20261223180958_cp_board_updates_02b.sql','utf8');
psql(filesMigration+"\nNOTIFY pgrst, 'reload schema';");
let filesReady=false;
for(let attempt=0;attempt<40;attempt++){
 try{
  const page=await request('/rest/v1/rpc/wm_board_item_updates_page_v3',{token:signs.viewer.token,data:{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:null}});
  assert.equal(page.attachmentsEnabled,true);filesReady=true;break;
 }catch(error){if(error.code!=='PGRST202')throw error;await new Promise(resolve=>setTimeout(resolve,250));}
}
assert.equal(filesReady,true,'PostgREST did not load the update attachments schema');
const fileRequest=randomUUID(),objectId=randomUUID(),attachPath=boardId+'/'+itemId+'/update-'+fileRequest+'-'+objectId;
const attachBytes=Buffer.from('Signed attachment acceptance: exact bytes.\n','utf8');
const receiptFile={storagePath:attachPath,fileName:'signed-proof.txt',mimeType:'text/plain',sizeBytes:attachBytes.length,sha256:digest(attachBytes)};
await request('/storage/v1/object/work-board-files/'+attachPath,{token:signs.owner.token,data:attachBytes,headers:{'Content-Type':'text/plain','x-upsert':'false'}});
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+attachPath,{token:signs.viewer.token,raw:true})),receiptFile.sha256);
assert.deepEqual(await pendingBoardUpdateFiles(owner,boardId,itemId,fileRequest),[attachPath]);
await assert.rejects(postBoardUpdateFiles(viewer,boardId,itemId,'Denied',null,fileRequest,[receiptFile]),e=>e.code==='42501');
await assert.rejects(postBoardUpdateFiles(owner,boardId,itemId,'Wrong metadata',null,fileRequest,[{...receiptFile,sizeBytes:receiptFile.sizeBytes+1}]),e=>e.code==='42501');
const beforeFileCount=(await loadBoardUpdateFilesHistory(owner,boardId,itemId)).totalCount;
assert.equal(beforeFileCount,String(expectedUpdates));
const attachedPost=await postBoardUpdateFiles(owner,boardId,itemId,'Signed file note',null,fileRequest,[receiptFile]);
expectedUpdates++;
assert.equal(attachedPost.attachments.length,1);
assert.equal(attachedPost.attachments[0].sha256,receiptFile.sha256);
const replay=await postBoardUpdateFiles(owner,boardId,itemId,'Signed file note',null,fileRequest,[receiptFile]);
assert.deepEqual(replay,attachedPost);
assert.equal((await loadBoardUpdateFilesHistory(owner,boardId,itemId)).totalCount,String(expectedUpdates));
assert.deepEqual(await pendingBoardUpdateFiles(owner,boardId,itemId,fileRequest),[]);
await assert.rejects(postBoardUpdateFiles(owner,boardId,itemId,'Different note',null,fileRequest,[receiptFile]),e=>e.code==='40001');
await assert.rejects(loadBoardUpdateFilesHistory(viewer,lifecycleBoard,itemId),e=>e.code==='42501');
// Verify a failed metadata write leaves only its owned pending object and no post.
const abandonedRequest=randomUUID(),abandonedPath=boardId+'/'+itemId+'/update-'+abandonedRequest+'-'+randomUUID();
await request('/storage/v1/object/work-board-files/'+abandonedPath,{token:signs.owner.token,data:attachBytes,headers:{'Content-Type':'text/plain','x-upsert':'false'}});
assert.deepEqual(await pendingBoardUpdateFiles(owner,boardId,itemId,abandonedRequest),[abandonedPath]);
await request('/storage/v1/object/work-board-files',{token:signs.owner.token,method:'DELETE',data:{prefixes:[abandonedPath]}});
assert.deepEqual(await pendingBoardUpdateFiles(owner,boardId,itemId,abandonedRequest),[]);
console.log('BOARD_FILE_SQL_PASS '+JSON.stringify({atomicLink:true,onePostOnReplay:true,viewerWriteDenied:true,wrongSizeDenied:true,cleanupVerified:true,sha256:receiptFile.sha256}));
const fileBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
let latestFileName='';
try{
 for(const role of ['owner','viewer'])for(const width of [1440,390])for(const theme of ['light','dark']){
  // One genuine committed response is intentionally lost; replay same request.
  const loseReceipt=role==='owner'&&width===1440&&theme==='light';
  const signed=await openSignedTeamBoard(fileBrowser,{apiUrl,anon,account:signs[role],boardId,width,dropAttachmentReceipt:loseReceipt});
  try{
   const {page,updateRequests}=signed;
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.waitForFunction(({id,total})=>document.querySelector('[data-board-update-count="'+id+'"]').textContent===total,{id:itemId,total:String(expectedUpdates)});
   assert.equal(updateRequests.reads,0);
   let writes=0,attemptIds=[];
   page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('/wm_board_item_update_post_files_v1')){writes++;attemptIds.push(req.postDataJSON().p_request_id);}});
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');await drawer.locator('.bu-card').first().waitFor();
   if(role==='owner'){
    latestFileName='Signed '+width+' '+theme+'.txt';
    await drawer.getByLabel('Choose update attachments').setInputFiles({name:latestFileName,mimeType:'text/plain',buffer:attachBytes});
    await drawer.getByRole('button',{name:'Remove '+latestFileName}).waitFor();
    if(theme==='light'){
     await drawer.getByRole('textbox',{name:'Write an update'}).fill('Signed attachment with rich note');
     await drawer.getByRole('button',{name:'Format update'}).click();
     const edit=drawer.getByRole('textbox',{name:'Write a formatted update'});await edit.waitFor();await edit.press('Control+a');
     await drawer.getByRole('button',{name:'Bold',exact:true}).click();
    }
    await drawer.getByRole('button',{name:'Update',exact:true}).click();
    if(loseReceipt){
     await drawer.getByText(/Update not confirmed/).waitFor();
     await drawer.getByRole('button',{name:'Retry same post'}).click();
    }
    await drawer.locator('.bu-card').first().getByRole('button',{name:'Download '+latestFileName}).waitFor({timeout:25000});
    expectedUpdates++;
    assert.equal(writes,loseReceipt?2:1);
    assert.equal(new Set(attemptIds).size,1);
    assert.equal((await loadBoardUpdateFilesHistory(owner,boardId,itemId)).totalCount,String(expectedUpdates));
   }else{
    assert.equal(await drawer.getByRole('button',{name:/^(Attach files|Add file)$/}).count(),0);
    assert.equal(writes,0);
   }
   const download=page.waitForEvent('download');
   await drawer.locator('.bu-card').first().getByRole('button',{name:'Download '+latestFileName}).click();
   const downloaded=await download;
   assert.equal(downloaded.suggestedFilename(),latestFileName);
   assert.equal(digest(await readFile(await downloaded.path())),receiptFile.sha256);
   console.log('BOARD_FILE_SIGNED_PASS '+JSON.stringify({role,width,theme,writes,loseReceipt,oneRequestIdentity:true,downloadSHA:receiptFile.sha256,count:expectedUpdates}));
  }finally{await signed.context.close();}
 }
 assert.equal((await loadBoardUpdateFilesHistory(owner,boardId,itemId)).totalCount,String(expectedUpdates));
 assert.equal(digest(await download()),digest(file));
 console.log('BOARD_FILE_SIGNED_PERSISTENCE_PASS '+JSON.stringify({count:expectedUpdates,originalAttachmentPreserved:true,exactDownload:true}));
}finally{await fileBrowser.close();}

// M3A: replace fixture-only group helpers with the exact current definitions.
// This reproduces the M2B global FK guard regression before the repair.
const dependencyStart=updatesMigration.indexOf('CREATE OR REPLACE FUNCTION private.wm_group_ops_dependencies_v1(');
const dependencyEnd=updatesMigration.indexOf('END $$;',dependencyStart)+'END $$;'.length;
const limitStart=updatesMigration.indexOf('CREATE OR REPLACE FUNCTION private.wm_r142_group_limit_reason_v1(');
const limitEnd=updatesMigration.indexOf('END $$;',limitStart)+'END $$;'.length;
assert.ok(dependencyStart>=0&&limitStart>=0);
psql("ALTER TABLE public.work_board_import_extended_refs ALTER COLUMN content TYPE text USING content::text;"+updatesMigration.slice(dependencyStart,dependencyEnd)+updatesMigration.slice(limitStart,limitEnd));
const socialCopyArgs={p_board_id:lifecycleTarget,p_group_id:lifecycleGroup,p_expected_updated_at:await groupRevision(lifecycleGroup),p_action:'updates',p_destination_id:null};
await assert.rejects(owner.rpc('wm_group_operation_v1',socialCopyArgs,{retryUnauthorized:false}),e=>e.code==='0A000'&&String(e.serverMessage).includes('Unreviewed collaboration dependency'));
const socialMigration=await readFile('supabase/migrations/20261223203107_cp_board_updates_03a.sql','utf8');
psql(socialMigration+"\nNOTIFY pgrst, 'reload schema';");
const {loadBoardUpdateSocialHistory,loadBoardUpdateThread,postBoardUpdateReply,setBoardUpdateReaction,markBoardUpdatesSeen}=await import('../frontend/board/collaboration/board-updates-social.js');
let socialReady=false;
for(let attempt=0;attempt<40;attempt++){
 try{const raw=await request('/rest/v1/rpc/wm_board_item_updates_page_v4',{token:signs.viewer.token,data:{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:null}});assert.equal(raw.socialEnabled,true);socialReady=true;break;}
 catch(error){if(error.code!=='PGRST202')throw error;await new Promise(r=>setTimeout(r,250));}
}
assert.equal(socialReady,true);
const socialPost=richToggled.id,replyRequest=randomUUID();
const firstReply=await postBoardUpdateReply(owner,lifecycleTarget,lifecycleItem,socialPost,replyRequest,'Reply lifecycle proof',signs.owner.id);
assert.deepEqual(await postBoardUpdateReply(owner,lifecycleTarget,lifecycleItem,socialPost,replyRequest,'Reply lifecycle proof',signs.owner.id),firstReply);
await assert.rejects(postBoardUpdateReply(owner,lifecycleTarget,lifecycleItem,socialPost,replyRequest,'Changed reply',signs.owner.id),e=>e.code==='40001');
await assert.rejects(postBoardUpdateReply(viewer,lifecycleTarget,lifecycleItem,socialPost,randomUUID(),'Denied',signs.viewer.id),e=>e.code==='42501');
await assert.rejects(setBoardUpdateReaction(viewer,lifecycleTarget,lifecycleItem,socialPost,'like'),e=>e.code==='42501');
assert.equal((await setBoardUpdateReaction(owner,lifecycleTarget,lifecycleItem,socialPost,'like')).reactions.like,1);
assert.equal((await setBoardUpdateReaction(owner,lifecycleTarget,lifecycleItem,socialPost,'like')).reactions.like,1);
assert.equal((await setBoardUpdateReaction(owner,lifecycleTarget,lifecycleItem,socialPost,'love')).reactions.like,undefined);
assert.equal((await setBoardUpdateReaction(owner,lifecycleTarget,lifecycleItem,socialPost,null)).myReaction,null);
assert.equal((await markBoardUpdatesSeen(viewer,lifecycleTarget,lifecycleItem,[socialPost]))[0].social.seenCount,1);
assert.equal((await markBoardUpdatesSeen(viewer,lifecycleTarget,lifecycleItem,[socialPost]))[0].social.seenCount,1);
await assert.rejects(markBoardUpdatesSeen(viewer,lifecycleTarget,lifecycleItem,[socialPost,attachedPost.id]),e=>e.code==='42501');
assert.equal((await loadBoardUpdateThread(viewer,lifecycleTarget,lifecycleItem,socialPost)).replies[0].body,'Reply lifecycle proof');
// Group copy must succeed despite the reviewed M2B FK. Replies copy, personal
// reactions/read receipts do not. Moves preserve original thread identity.
const socialCopy=await owner.rpc('wm_group_operation_v1',{...socialCopyArgs,p_expected_updated_at:await groupRevision(lifecycleGroup)},{retryUnauthorized:false});
const socialCopiedItems=JSON.parse(sqlValue("SELECT json_agg(id) FROM public.work_board_items WHERE group_id="+uuid(socialCopy.groupId)+";"));
const socialCopied=await loadBoardUpdateSocialHistory(viewer,lifecycleTarget,socialCopiedItems[0]);
const socialCopiedParent=socialCopied.updates.find(row=>row.body===richDraft.plainText);
assert.equal(socialCopiedParent.social.replyCount,1);assert.equal(socialCopiedParent.social.seenCount,0);assert.deepEqual(socialCopiedParent.social.reactions,{});
assert.equal((await loadBoardUpdateThread(viewer,lifecycleTarget,socialCopiedItems[0],socialCopiedParent.id)).replies[0].body,'Reply lifecycle proof');
await owner.rpc('wm_group_operation_v1',{p_board_id:lifecycleTarget,p_group_id:lifecycleGroup,p_expected_updated_at:await groupRevision(lifecycleGroup),p_action:'move',p_destination_id:lifecycleBoard},{retryUnauthorized:false});
assert.equal((await loadBoardUpdateThread(viewer,lifecycleBoard,lifecycleItem,socialPost)).replies[0].id,firstReply.reply.id);
await assert.rejects(loadBoardUpdateThread(viewer,lifecycleTarget,lifecycleItem,socialPost),e=>e.code==='42501');
for(const action of ['archive','trash']){
 await changeBoardGroupRecovery(owner,{workspaceId,boardId:lifecycleBoard,groupId:lifecycleGroup,revision:await groupRevision(lifecycleGroup),action,expectedItemCount:1});
 await assert.rejects(loadBoardUpdateThread(viewer,lifecycleBoard,lifecycleItem,socialPost),e=>e.code==='42501');
 await changeBoardGroupRecovery(owner,{workspaceId,boardId:lifecycleBoard,groupId:lifecycleGroup,revision:await groupRevision(lifecycleGroup),action:'restore'});
 assert.equal((await loadBoardUpdateThread(viewer,lifecycleBoard,lifecycleItem,socialPost)).replies[0].id,firstReply.reply.id);
}
console.log('BOARD_SOCIAL_SQL_PASS '+JSON.stringify({replyReplay:true,viewerDenied:true,visibleReceipt:true,foreignBatchDenied:true,copy:true,move:true,archiveRestore:true,trashRestore:true,rootCountUnchanged:true}));
const socialBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const role of ['owner','viewer'])for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(socialBrowser,{apiUrl,anon,account:signs[role],boardId,width});
  try{
   const {page,updateRequests}=signed;
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const row=page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]');
   await page.waitForFunction(({id,total})=>document.querySelector('[data-board-update-count="'+id+'"]').textContent===total,{id:itemId,total:String(expectedUpdates)});
   assert.equal(updateRequests.reads,0);
   let threads=0,replies=0,reactions=0,seenBatches=0;
   page.on('request',req=>{const path=new URL(req.url()).pathname;if(path.endsWith('/wm_board_update_thread_page_v1'))threads++;if(path.endsWith('/wm_board_update_reply_post_v1'))replies++;if(path.endsWith('/wm_board_update_reaction_set_v1'))reactions++;if(path.endsWith('/wm_board_update_seen_batch_v1'))seenBatches++;});
   await row.click();
   const drawer=page.locator('.board-updates-drawer'),card=drawer.locator('.bu-card').first();
   await card.getByLabel('Show replies').waitFor();
   assert.equal(threads,0);
   await card.getByLabel('Show replies').click();
   await card.getByLabel('Update replies').waitFor();
   await page.waitForFunction(()=>!document.querySelector('.bu-thread [role="status"]')||document.querySelector('.bu-thread .bu-reply-list'));
   if(role==='owner'){
    const body='M3 signed '+width+' '+theme;
    await card.getByRole('textbox',{name:'Write a reply'}).fill(body);
    await card.getByRole('button',{name:'Reply',exact:true}).click();
    await card.getByText(body,{exact:true}).waitFor();
    await card.getByLabel('Choose reaction').click();
    const celebrate=card.getByRole('button',{name:'Celebrate',exact:true});
    const desired=await celebrate.getAttribute('aria-pressed')==='true'?'love':'celebrate';
    await card.getByRole('button',{name:desired==='love'?'Love':'Celebrate',exact:true}).click();
    await card.getByRole('group',{name:'Choose an update reaction'}).waitFor({state:'hidden'});
    await card.locator('.bu-reaction-summary').waitFor();
    assert.equal((await loadBoardUpdateSocialHistory(owner,boardId,itemId)).updates[0].social.myReaction,desired);
    assert.equal(replies,1);assert.equal(reactions,1);
   }else{
    assert.equal(await card.getByRole('textbox',{name:'Write a reply'}).count(),0);
    assert.equal(await card.getByLabel('Choose reaction').count(),0);
    assert.equal(replies,0);assert.equal(reactions,0);
   }
   assert.equal(threads,1);
   assert.ok(await card.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
   console.log('BOARD_SOCIAL_SIGNED_PASS '+JSON.stringify({role,width,theme,threads,replies,reactions,seenBatches}));
  }finally{await signed.context.close();}
 }
 const final=await loadBoardUpdateSocialHistory(owner,boardId,itemId);
 assert.equal(final.totalCount,String(expectedUpdates));assert.equal(final.updates[0].social.replyCount,4);assert.equal(digest(await download()),digest(file));
 console.log('BOARD_SOCIAL_PERSISTENCE_PASS '+JSON.stringify({count:expectedUpdates,replies:4,legacyBytes:true}));
}finally{await socialBrowser.close();}

// M3B recipient-directed mentions, staged after the M3A module.
psql("ALTER TABLE public.profiles ADD COLUMN display_name text; UPDATE public.profiles SET display_name=CASE WHEN id="+uuid(signs.owner.id)+" THEN 'Fixture Owner' ELSE 'Fixture Viewer' END;");
const mentionsMigration=await readFile('supabase/migrations/20261223203151_cp_board_updates_03b.sql','utf8');
psql(mentionsMigration+"\nNOTIFY pgrst, 'reload schema';");
const {findBoardMentionPeople,postBoardMentionUpdate,postBoardMentionReply,loadBoardMentionHistory,loadBoardMentionThread,loadBoardMentionTarget}=await import('../frontend/board/collaboration/board-update-mentions.js');
let mentionsReady=false;
for(let attempt=0;attempt<40;attempt++){
 try{const raw=await request('/rest/v1/rpc/wm_board_item_updates_page_v5',{token:signs.viewer.token,data:{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:null}});assert.equal(raw.mentionsEnabled,true);mentionsReady=true;break;}
 catch(error){if(error.code!=='PGRST202')throw error;await new Promise(r=>setTimeout(r,250));}
}
assert.equal(mentionsReady,true);
const directory=await findBoardMentionPeople(owner,boardId,itemId,'Fixture');
assert.deepEqual(directory,[{id:signs.viewer.id,label:'Fixture Viewer'}]);
await assert.rejects(findBoardMentionPeople(viewer,boardId,itemId,''),e=>e.code==='42501');
const getInbox=api=>api.rpc('wm_board_update_mentions_inbox_v1',{p_workspace_id:workspaceId});
const rootRequest=randomUUID();
const mentioned=await postBoardMentionUpdate(owner,lifecycleBoard,lifecycleItem,rootRequest,'Mention root',null,[],[signs.viewer.id],signs.owner.id);
assert.deepEqual(await postBoardMentionUpdate(owner,lifecycleBoard,lifecycleItem,rootRequest,'Mention root',null,[],[signs.viewer.id],signs.owner.id),mentioned);
await assert.rejects(postBoardMentionUpdate(owner,lifecycleBoard,lifecycleItem,rootRequest,'Mention root',null,[],[randomUUID()],signs.owner.id),e=>e.code==='40001');
await assert.rejects(postBoardMentionUpdate(owner,lifecycleBoard,lifecycleItem,randomUUID(),'Denied recipient',null,[],[randomUUID()],signs.owner.id),e=>e.code==='42501');
const mr=await postBoardMentionReply(owner,lifecycleBoard,lifecycleItem,mentioned.id,randomUUID(),'Mention reply',[signs.viewer.id],signs.owner.id);
assert.deepEqual(mr.reply.mentions,[{id:signs.viewer.id,label:'Fixture Viewer'}]);
assert.equal((await loadBoardMentionThread(viewer,lifecycleBoard,lifecycleItem,mentioned.id)).replies[0].mentions[0].id,signs.viewer.id);
const inbox=await getInbox(viewer);assert.equal(inbox.unread,2);assert.equal((await getInbox(owner)).unread,0);
const replyNotification=inbox.items.find(x=>x.replyId===mr.reply.id);
const target=await loadBoardMentionTarget(viewer,lifecycleBoard,lifecycleItem,mentioned.id,replyNotification.id);
assert.equal(target.focusReply.id,mr.reply.id);
await assert.rejects(loadBoardMentionTarget(owner,lifecycleBoard,lifecycleItem,mentioned.id,replyNotification.id),e=>e.code==='42501');
await assert.rejects(owner.rpc('wm_board_update_mention_read_v1',{p_workspace_id:workspaceId,p_id:replyNotification.id},{retryUnauthorized:false}),e=>e.code==='42501');
assert.equal(await viewer.rpc('wm_board_update_mention_read_v1',{p_workspace_id:workspaceId,p_id:replyNotification.id},{retryUnauthorized:false}),replyNotification.id);
assert.equal((await getInbox(viewer)).unread,1);
const mc=await owner.rpc('wm_group_operation_v1',{p_board_id:lifecycleBoard,p_group_id:lifecycleGroup,p_expected_updated_at:await groupRevision(lifecycleGroup),p_action:'updates',p_destination_id:null},{retryUnauthorized:false});
const mcItems=JSON.parse(sqlValue("SELECT json_agg(id) FROM public.work_board_items WHERE group_id="+uuid(mc.groupId)+";"));
const mcUpdate=(await loadBoardMentionHistory(viewer,lifecycleBoard,mcItems[0])).updates.find(x=>x.body==='Mention root');
assert.equal(mcUpdate.mentions[0].id,signs.viewer.id);
assert.equal((await loadBoardMentionThread(viewer,lifecycleBoard,mcItems[0],mcUpdate.id)).replies[0].mentions[0].id,signs.viewer.id);
assert.equal((await getInbox(viewer)).items.length,2,'Copy must not send mention notifications');
// Revocation and restoration are disposable-only; no stale inbox leakage.
psql("DELETE FROM public.work_board_members WHERE board_id="+uuid(lifecycleBoard)+" AND user_id="+uuid(signs.viewer.id)+";");
assert.equal((await getInbox(viewer)).items.length,0);
psql("INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(lifecycleBoard)+","+uuid(signs.viewer.id)+",'viewer');");
assert.equal((await getInbox(viewer)).items.length,2);
// Real rich and attachment mention paths reuse M2 validation and one atomic receipt.
const richMentionRequest=randomUUID();
const richMention=await postBoardMentionUpdate(owner,lifecycleBoard,lifecycleItem,richMentionRequest,richDraft.plainText,richDraft,[],[signs.viewer.id],signs.owner.id);
assert.deepEqual(richMention.richContent.document,richDraft.document);
assert.deepEqual(await postBoardMentionUpdate(owner,lifecycleBoard,lifecycleItem,richMentionRequest,richDraft.plainText,richDraft,[],[signs.viewer.id],signs.owner.id),richMention);
const mentionFileRequest=randomUUID(),mentionFilePath=boardId+'/'+itemId+'/update-'+mentionFileRequest+'-'+randomUUID();
const mentionFile={...receiptFile,storagePath:mentionFilePath,fileName:'mention-proof.txt'};
await request('/storage/v1/object/work-board-files/'+mentionFilePath,{token:signs.owner.token,data:attachBytes,headers:{'Content-Type':'text/plain','x-upsert':'false'}});
const mentionedFile=await postBoardMentionUpdate(owner,boardId,itemId,mentionFileRequest,'',null,[mentionFile],[signs.viewer.id],signs.owner.id);
expectedUpdates++;
assert.equal(mentionedFile.attachments[0].sha256,receiptFile.sha256);
assert.deepEqual(await postBoardMentionUpdate(owner,boardId,itemId,mentionFileRequest,'',null,[mentionFile],[signs.viewer.id],signs.owner.id),mentionedFile);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+mentionFilePath,{token:signs.viewer.token,raw:true})),receiptFile.sha256);
assert.equal((await getInbox(viewer)).items.length,4);
assert.equal((await loadBoardMentionHistory(viewer,boardId,itemId)).totalCount,String(expectedUpdates));
console.log('BOARD_MENTIONS_SQL_PASS '+JSON.stringify({directory:true,oneRootReplay:true,reply:true,recipientOnly:true,read:true,copyNoNotification:true,revocation:true,rich:true,attachmentBytes:true}));
const mentionBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(mentionBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   let directories=0,posts=0;
   page.on('request',req=>{const path=new URL(req.url()).pathname;if(path.endsWith('/wm_board_update_mention_directory_v1'))directories++;if(path.endsWith('/wm_board_update_post_mentions_v1'))posts++;});
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer'),composer=drawer.getByRole('form',{name:'New update'});
   await composer.getByRole('button',{name:'Mention',exact:true}).waitFor();assert.equal(directories,0);
   await composer.getByRole('textbox',{name:'Write an update'}).fill('Mention '+width+' '+theme+' @');
   await composer.getByRole('group',{name:'Mention people',exact:true}).waitFor({state:'visible'});
   await composer.getByRole('button',{name:'@Fixture Viewer',exact:true}).click();
   await composer.getByRole('group',{name:'Mention people',exact:true}).waitFor({state:'hidden'});
   await composer.getByRole('button',{name:'Update',exact:true}).click();
   const confirmed=drawer.locator('.bu-card').first();
   await confirmed.locator('.bu-body').getByText('Mention '+width+' '+theme,{exact:true}).waitFor();
   await confirmed.getByLabel('Mentioned people').getByText('@Fixture Viewer').waitFor();
   expectedUpdates++;assert.equal(posts,1);assert.equal(directories,1);
   assert.equal((await loadBoardMentionHistory(viewer,boardId,itemId)).totalCount,String(expectedUpdates));
   console.log('BOARD_MENTIONS_SIGNED_PASS '+JSON.stringify({width,theme,posts,directories}));
  }finally{await signed.context.close();}
 }
 const latestNotifications=(await getInbox(viewer)).items.slice(0,2);
 for(const [index,width] of [1440,390].entries()){
  const newest=latestNotifications[index];
  const recipientSession=await openSignedTeamBoard(mentionBrowser,{apiUrl,anon,account:signs.viewer,boardId,width});
  try{
   const {page}=recipientSession;
   const bell=page.locator(width===390?'.apsm-app-header [data-aps-monday-notifications]':'.topbar [data-aps-monday-notifications]');
   await bell.click();
   const notification=page.locator('[data-notification-open="boards:'+newest.id+'"]');
   await notification.waitFor({timeout:15000});await notification.click();
   const drawer=page.locator('.board-updates-drawer');
   await drawer.locator('.bu-mention-focus').getByLabel('Mentioned people').getByText('@Fixture Viewer').waitFor({timeout:15000});
   const exact=await loadBoardMentionTarget(viewer,boardId,itemId,newest.updateId,newest.id);
   await drawer.locator('.bu-mention-focus .bu-body').getByText(exact.body,{exact:true}).waitFor();
   console.log('BOARD_MENTION_NOTIFICATION_TARGET_PASS '+JSON.stringify({width,exactUpdate:true}));
  }finally{await recipientSession.context.close();}
 }
 assert.equal((await getInbox(viewer)).items.length,8);
 assert.equal(digest(await download()),digest(file));
 console.log('BOARD_MENTIONS_PERSISTENCE_PASS '+JSON.stringify({visibleNotifications:8,rootCount:expectedUpdates,legacyBytes:true}));
}finally{await mentionBrowser.close();}

// M4 management, on the same disposable signed database after the M3 gates.
const deleteSource=await readFile('supabase/migrations/20260922141400_stage_g_m50_rich_item_workspace_file_recovery.sql','utf8');
const deleteStart=deleteSource.indexOf('create or replace function public.wm_delete_board_item_update(');
const deleteEnd=deleteSource.indexOf('create or replace function public.wm_register_board_item_file(',deleteStart);
assert.ok(deleteStart>=0&&deleteEnd>deleteStart);
psql(deleteSource.slice(deleteStart,deleteEnd));
const manageMigration=await readFile('supabase/migrations/20261223214134_cp_board_updates_04.sql','utf8');
psql(manageMigration+"\nNOTIFY pgrst, 'reload schema';");
const {loadManagedUpdateHistory,loadManagedUpdateTarget,manageBoardUpdate,boardUpdateLinkHash}=await import('../frontend/board/collaboration/board-update-management.js');
let managementReady=false;
for(let attempt=0;attempt<40;attempt++){
 try{
  const raw=await request('/rest/v1/rpc/wm_board_item_updates_page_v6',{token:signs.viewer.token,data:{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:null,p_saved_only:false}});
  assert.equal(raw.managementEnabled,true);managementReady=true;break;
 }catch(error){if(error.code!=='PGRST202')throw error;await new Promise(r=>setTimeout(r,250));}
}
assert.equal(managementReady,true);
// A genuine third signed editor may edit/delete their own update only;
// the established Board manager may delete it but not rewrite its author.
const editorEmail='boards-editor-'+randomUUID()+'@example.com',editorPassword='Fixture!'+randomUUID();
const editorAccount=await request('/auth/v1/admin/users',{key:admin,data:{email:editorEmail,password:editorPassword,email_confirm:true}});
const editorAuth=await request('/auth/v1/token?grant_type=password',{data:{email:editorEmail,password:editorPassword}});
const editorSigner={id:editorAccount.id,token:editorAuth.access_token,email:editorEmail,password:editorPassword};
psql("INSERT INTO public.profiles(id,display_name) VALUES ("+uuid(editorSigner.id)+",'Fixture Editor'); INSERT INTO public.workspace_members(workspace_id,user_id) VALUES ("+uuid(workspaceId)+","+uuid(editorSigner.id)+"); INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(boardId)+","+uuid(editorSigner.id)+",'editor');");
const editorApi=apiFor(editorSigner);
const editorRoot=await editorApi.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'Editor ownership proof'},{retryUnauthorized:false});
const ownEditor=await loadManagedUpdateTarget(editorApi,boardId,itemId,editorRoot.id);
const editorEdited=await manageBoardUpdate(editorApi,boardId,itemId,ownEditor,'edit',{body:'Editor corrected proof'});
const managerTarget=await loadManagedUpdateTarget(owner,boardId,itemId,editorRoot.id);
assert.equal(managerTarget.management.canEdit,false);assert.equal(managerTarget.management.canDelete,true);
await assert.rejects(manageBoardUpdate(owner,boardId,itemId,managerTarget,'edit',{body:'Unauthorized rewrite'}),e=>e.code==='42501');
await manageBoardUpdate(owner,boardId,itemId,managerTarget,'delete');
assert.equal(editorEdited.body,'Editor corrected proof');

const oldestId=sqlValue("SELECT id::text FROM public.work_board_item_updates WHERE board_id="+uuid(boardId)+" AND item_id="+uuid(itemId)+" ORDER BY created_at,id LIMIT 1;");
const old=await loadManagedUpdateTarget(owner,boardId,itemId,oldestId);
assert.ok(!(await loadManagedUpdateHistory(owner,boardId,itemId)).updates.some(row=>row.id===old.id),'Old update must be outside first page');
const editCount=()=>Number(sqlValue("SELECT count(*) FROM private.fixture_events WHERE action='item.update_edited';"));
const editBefore=editCount();
const editedRoot=await manageBoardUpdate(owner,boardId,itemId,old,'edit',{body:'Old update edited'});
assert.equal(editedRoot.body,'Old update edited');
assert.equal((await manageBoardUpdate(owner,boardId,itemId,old,'edit',{body:'Old update edited'})).body,editedRoot.body);
assert.equal(editCount(),editBefore+1);
await assert.rejects(manageBoardUpdate(owner,boardId,itemId,old,'edit',{body:'Stale overwrite'}),e=>e.code==='40001');
await assert.rejects(manageBoardUpdate(viewer,boardId,itemId,editedRoot,'edit',{body:'Denied'}),e=>e.code==='42501');
await assert.rejects(manageBoardUpdate(viewer,boardId,itemId,editedRoot,'pin',{desired:true}),e=>e.code==='42501');
await assert.rejects(manageBoardUpdate(viewer,boardId,itemId,editedRoot,'delete'),e=>e.code==='42501');
await assert.rejects(manageBoardUpdate(editorApi,boardId,itemId,editedRoot,'delete'),e=>e.code==='42501');
const pinCount=()=>Number(sqlValue("SELECT count(*) FROM private.fixture_events WHERE action='item.update_pin_changed';"));
const pinBefore=pinCount();
const pinned=await manageBoardUpdate(owner,boardId,itemId,editedRoot,'pin',{desired:true});
await manageBoardUpdate(owner,boardId,itemId,pinned,'pin',{desired:true});
assert.equal(pinCount(),pinBefore+1);
assert.equal((await loadManagedUpdateHistory(viewer,boardId,itemId)).pinnedUpdate.id,old.id);
const other=(await loadManagedUpdateHistory(owner,boardId,itemId)).updates[0];
await manageBoardUpdate(owner,boardId,itemId,other,'pin',{desired:true});
assert.equal((await loadManagedUpdateTarget(owner,boardId,itemId,old.id)).management.pinned,false);
await manageBoardUpdate(owner,boardId,itemId,other,'pin',{desired:false});
assert.equal((await loadManagedUpdateHistory(viewer,boardId,itemId)).pinnedUpdate,null);
await manageBoardUpdate(viewer,boardId,itemId,editedRoot,'bookmark',{desired:true});
await manageBoardUpdate(viewer,boardId,itemId,editedRoot,'bookmark',{desired:true});
assert.equal((await loadManagedUpdateHistory(viewer,boardId,itemId,null,true)).updates[0].id,old.id);
assert.equal((await loadManagedUpdateHistory(owner,boardId,itemId,null,true)).updates.length,0);
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_bookmarks_v1 WHERE update_id="+old.id+";")),1);
await manageBoardUpdate(viewer,boardId,itemId,editedRoot,'bookmark',{desired:false});
assert.equal((await loadManagedUpdateHistory(viewer,boardId,itemId,null,true)).updates.length,0);
// Rich edit must retain its document, recipients, replies and exact file bytes.
const oldRich=await loadManagedUpdateTarget(owner,lifecycleBoard,lifecycleItem,richMention.id);
const revisedRich={version:1,plainText:'Reformatted proof',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Reformatted proof',marks:[{type:'bold'}]}]}]}};
const revised=await manageBoardUpdate(owner,lifecycleBoard,lifecycleItem,oldRich,'edit',{draft:revisedRich});
assert.deepEqual(revised.richContent.document,revisedRich.document);assert.deepEqual(revised.mentions,oldRich.mentions);
const oldFile=await loadManagedUpdateTarget(owner,boardId,itemId,mentionedFile.id);
const editedFile=await manageBoardUpdate(owner,boardId,itemId,oldFile,'edit',{body:'Attachment proof edited'});
assert.deepEqual(editedFile.attachments,oldFile.attachments);assert.deepEqual(editedFile.mentions,oldFile.mentions);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+mentionFilePath,{token:signs.viewer.token,raw:true})),receiptFile.sha256);
const deleteCount=()=>Number(sqlValue("SELECT count(*) FROM private.fixture_events WHERE action='item.update_deleted';"));
const deleteBefore=deleteCount();
await manageBoardUpdate(owner,boardId,itemId,editedFile,'delete');
await manageBoardUpdate(owner,boardId,itemId,editedFile,'delete');
assert.equal(deleteCount(),deleteBefore+1);
expectedUpdates--;
assert.equal((await loadManagedUpdateHistory(viewer,boardId,itemId)).totalCount,String(expectedUpdates));
await assert.rejects(loadManagedUpdateTarget(viewer,boardId,itemId,editedFile.id),e=>e.code==='42501');
await assert.rejects(postBoardMentionUpdate(owner,boardId,itemId,mentionFileRequest,'',null,[mentionFile],[signs.viewer.id],signs.owner.id),e=>['40001','23505'].includes(e.code));
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+mentionFilePath,{token:signs.viewer.token,raw:true})),receiptFile.sha256);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE storage_path="+quote(mentionFilePath)+" AND update_id IS NULL;")),1);
const deletedRequest=randomUUID();
const deletedRoot=await postBoardMentionUpdate(owner,boardId,itemId,deletedRequest,'Plain replay proof',null,[],[signs.viewer.id],signs.owner.id);
const deletedManaged=await loadManagedUpdateTarget(owner,boardId,itemId,deletedRoot.id);
await manageBoardUpdate(owner,boardId,itemId,deletedManaged,'delete');
await assert.rejects(postBoardMentionUpdate(owner,boardId,itemId,deletedRequest,'Plain replay proof',null,[],[signs.viewer.id],signs.owner.id),e=>e.code==='40001');
assert.equal((await loadManagedUpdateHistory(viewer,boardId,itemId)).totalCount,String(expectedUpdates));

// Bookmarks must not make ordinary group copy or move fail.
const bookmarkRoot=await loadManagedUpdateTarget(viewer,lifecycleBoard,lifecycleItem,mentioned.id);
await manageBoardUpdate(viewer,lifecycleBoard,lifecycleItem,bookmarkRoot,'bookmark',{desired:true});
const m4Copy=await owner.rpc('wm_group_operation_v1',{p_board_id:lifecycleBoard,p_group_id:lifecycleGroup,p_expected_updated_at:await groupRevision(lifecycleGroup),p_action:'updates',p_destination_id:null},{retryUnauthorized:false});
const m4CopyItems=JSON.parse(sqlValue("SELECT json_agg(id) FROM public.work_board_items WHERE group_id="+uuid(m4Copy.groupId)+";"));
assert.equal((await loadManagedUpdateHistory(viewer,lifecycleBoard,m4CopyItems[0],null,true)).updates.length,0);
psql("DELETE FROM public.work_board_members WHERE board_id="+uuid(lifecycleBoard)+" AND user_id="+uuid(signs.viewer.id)+";");
await assert.rejects(loadManagedUpdateTarget(viewer,lifecycleBoard,lifecycleItem,mentioned.id),e=>e.code==='42501');
await assert.rejects(manageBoardUpdate(viewer,lifecycleBoard,lifecycleItem,bookmarkRoot,'bookmark',{desired:false}),e=>e.code==='42501');
psql("INSERT INTO public.work_board_members(board_id,user_id,role) VALUES ("+uuid(lifecycleBoard)+","+uuid(signs.viewer.id)+",'viewer');");
assert.equal((await loadManagedUpdateHistory(viewer,lifecycleBoard,lifecycleItem,null,true)).updates[0].id,mentioned.id);
console.log('BOARD_MANAGEMENT_SQL_PASS '+JSON.stringify({editorOwnership:true,managerDeletion:true,editReplay:true,staleDenied:true,viewerDenied:true,singlePin:true,privateBookmarks:true,rich:true,exactAttachmentBytes:true,deleteReplay:true,deletedPostReplayDenied:true,copyNoBookmark:true,revocation:true}));
// Use the exact installed legacy item-workspace read; fixture tables only.
const workspaceSource=await readFile('supabase/migrations/20260922141400_stage_g_m50_rich_item_workspace_file_recovery.sql','utf8');
const workspaceStart=workspaceSource.indexOf('create or replace function public.wm_get_board_item_workspace(');
const workspaceEnd=workspaceSource.indexOf('create or replace function public.wm_add_board_item_update(',workspaceStart);
assert.ok(workspaceStart>=0&&workspaceEnd>workspaceStart);
psql("ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text; "+
 "CREATE TABLE IF NOT EXISTS public.work_board_events(id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,board_id uuid,actor_id uuid,event_type text,message text,entity_type text,entity_id text,payload jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now()); "+
 "UPDATE public.work_board_item_files SET file_name='proof.txt',mime_type='text/plain',size_bytes="+file.length+",created_by="+uuid(signs.owner.id)+" WHERE id="+uuid(fileId)+"; "+
 "INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id) VALUES ("+uuid(boardId)+","+uuid(signs.owner.id)+",'item.change','Workspace fixture activity','item',"+quote(itemId)+"); "+
 workspaceSource.slice(workspaceStart,workspaceEnd)+
 "REVOKE ALL ON FUNCTION public.wm_get_board_item_workspace(uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.wm_get_board_item_workspace(uuid) TO authenticated; NOTIFY pgrst, 'reload schema';");
const managementBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(managementBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const body='Management '+width+' '+theme;
   // Share links resolve the exact old update outside the newest 50.
   await page.evaluate(hash=>{location.hash=hash;},boardUpdateLinkHash(boardId,itemId,old.id));
   const drawer=page.locator('.board-updates-drawer'),card=drawer.locator('.bu-mention-focus');
   await card.getByLabel('Update actions',{exact:true}).waitFor({timeout:15000});
   let writes=0;page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('/wm_board_update_manage_v1'))writes++;});
   await card.getByLabel('Update actions',{exact:true}).click();await card.getByRole('button',{name:'Edit update',exact:true}).click();
   await card.getByRole('textbox',{name:'Edit update text'}).fill(body);
   await card.getByRole('button',{name:'Save update'}).click();await card.getByText(body,{exact:true}).waitFor();
   await card.getByLabel('Update actions',{exact:true}).click();await card.getByRole('button',{name:'Pin update',exact:true}).click();await card.getByText('Update pinned.').waitFor();
   await card.getByLabel('Update actions',{exact:true}).click();await card.getByRole('button',{name:'Bookmark update',exact:true}).click();await card.getByText('Update bookmarked.').waitFor();
   await card.getByLabel('Update actions',{exact:true}).click();await card.getByRole('button',{name:'Copy update link',exact:true}).click();
   await card.getByText(/Update link copied|Select and copy the link/).waitFor();
   assert.equal(writes,3);
   await drawer.getByRole('button',{name:'Close item updates'}).click();
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   await drawer.getByRole('button',{name:'Updates view options',exact:true}).click();
   await drawer.getByRole('menuitemradio',{name:'Bookmarked updates',exact:true}).click();
   const current=drawer.locator('.bu-card').filter({has:page.getByText(body,{exact:true})});
   await current.getByLabel('Update actions',{exact:true}).click();await current.getByRole('button',{name:'Remove bookmark',exact:true}).click();
   await drawer.getByText('No bookmarked updates').waitFor();
   await drawer.getByRole('button',{name:'Updates view options',exact:true}).click();
   await drawer.getByRole('menuitemradio',{name:'All updates',exact:true}).click();
   const pinCard=drawer.locator('.bu-card').first();await pinCard.getByText(body,{exact:true}).waitFor();
   await pinCard.getByLabel('Update actions',{exact:true}).click();await pinCard.getByRole('button',{name:'Unpin update',exact:true}).click();
   // Posting/deleting one new root demonstrates the actual UI and exact count.
   await drawer.getByRole('textbox',{name:'Write an update'}).fill('Disposable deletion '+body);
   await drawer.getByRole('button',{name:'Update',exact:true}).click();
   const removable=drawer.locator('.bu-card').filter({has:page.getByText('Disposable deletion '+body,{exact:true})});
   await removable.getByLabel('Update actions',{exact:true}).click();await removable.getByRole('button',{name:'Delete update',exact:true}).click();
   await removable.getByRole('button',{name:'Delete permanently',exact:true}).click();await removable.waitFor({state:'hidden'});
   assert.equal((await loadManagedUpdateHistory(owner,boardId,itemId)).totalCount,String(expectedUpdates));
   assert.equal((await loadManagedUpdateTarget(owner,boardId,itemId,old.id)).body,body);
   assert.equal(writes,6);assert.ok(await drawer.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   // New tabs are signed, lazy, and do not change the existing write count.
   let workspaceReads=0;page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('/wm_get_board_item_workspace'))workspaceReads++;});
   await drawer.getByRole('textbox',{name:'Write an update'}).fill('Draft retained through workspace tabs');
   await drawer.getByRole('button',{name:'Files',exact:true}).click();
   await drawer.getByText('proof.txt',{exact:true}).waitFor();
   assert.equal(workspaceReads,1);
   const task=page.waitForEvent('download');await drawer.getByRole('button',{name:'Download proof.txt',exact:true}).click();
   const saved=await task;assert.equal(saved.suggestedFilename(),'proof.txt');assert.equal(digest(await readFile(await saved.path())),digest(file));
   await drawer.getByRole('button',{name:'Activity Log',exact:true}).click();
   await drawer.getByText('Workspace fixture activity',{exact:true}).waitFor();
   assert.equal(workspaceReads,2);
   await drawer.getByRole('button',{name:/^Updates(?! view options)/}).click();
   assert.equal(await drawer.getByRole('textbox',{name:'Write an update'}).inputValue(),'Draft retained through workspace tabs');
   assert.equal(writes,6);
   console.log('BOARD_WORKSPACE_SIGNED_PASS '+JSON.stringify({width,theme,workspaceReads,exactFileBytes:true,draftPreserved:true}));
   console.log('BOARD_MANAGEMENT_SIGNED_PASS '+JSON.stringify({width,theme,exactDeepLink:true,writes,delete:true}));
  }finally{await signed.context.close();}
 }
 for(const width of [1440,390]){
  const signed=await openSignedTeamBoard(managementBrowser,{apiUrl,anon,account:signs.viewer,boardId,width,initialUpdateHash:boardUpdateLinkHash(boardId,itemId,old.id)});
  try{
   const {page}=signed;
   const drawer=page.locator('.board-updates-drawer'),card=drawer.locator('.bu-mention-focus');
   await card.getByLabel('Update actions',{exact:true}).click();
   assert.equal(await card.getByRole('button',{name:'Edit update',exact:true}).count(),0);
   assert.equal(await card.getByRole('button',{name:'Delete update',exact:true}).count(),0);
   assert.equal(await card.getByRole('button',{name:'Pin update',exact:true}).count(),0);
   await card.getByRole('button',{name:'Bookmark update',exact:true}).click();await card.getByText('Update bookmarked.').waitFor();
   await card.getByLabel('Update actions',{exact:true}).click();await card.getByRole('button',{name:'Remove bookmark',exact:true}).click();await card.getByText('Bookmark removed.').waitFor();
   await drawer.getByRole('button',{name:'Files',exact:true}).click();
   await drawer.getByText('proof.txt',{exact:true}).waitFor();
   await drawer.getByRole('button',{name:'Activity Log',exact:true}).click();
   await drawer.getByText('Workspace fixture activity',{exact:true}).waitFor();
   assert.equal(await drawer.getByRole('button',{name:'Update',exact:true}).count(),0);
   console.log('BOARD_MANAGEMENT_VIEWER_PASS '+JSON.stringify({width,readOnly:true,privateBookmark:true}));
  }finally{await signed.context.close();}
 }
 assert.equal(digest(await download()),digest(file));
 console.log('BOARD_MANAGEMENT_PERSISTENCE_PASS '+JSON.stringify({rootCount:expectedUpdates,legacyBytes:true}));
}finally{await managementBrowser.close();}

// M5: extend the isolated Postgres fixture with the existing durable access
// inputs; never point the worker or these controlled due times at production.
const {loadBoardSchedules,changeBoardSchedule,loadBoardUpdateFeed,markBoardFeedRead,manilaScheduleInput}=await import('../frontend/board/collaboration/board-update-scheduling.js');
const {readdir}=await import('node:fs/promises');
const m5Ledger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_05.sql'));
const m5SQL=await readFile(m5Ledger?'supabase/migrations/'+m5Ledger:'sql/candidates/cp-board-updates-05.sql','utf8');
psql(`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS platform_role text;
ALTER TABLE public.work_boards ADD COLUMN IF NOT EXISTS archived_at timestamptz, ADD COLUMN IF NOT EXISTS trashed_at timestamptz;
CREATE TABLE IF NOT EXISTS public.apsyntra_crm_platform_roles(workspace_id uuid,user_id uuid,role text,PRIMARY KEY(workspace_id,user_id));
CREATE OR REPLACE FUNCTION public.apsyntra_crm_explicit_role(p_user uuid,p_workspace uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT role FROM public.apsyntra_crm_platform_roles WHERE user_id=p_user AND workspace_id=p_workspace $$;
CREATE OR REPLACE FUNCTION public.is_platform_admin(check_user uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=check_user AND platform_role='admin_general_manager' AND status='active') $$;
CREATE OR REPLACE FUNCTION private.wm_board_is_protected(p_board_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.work_boards WHERE id=p_board_id AND description LIKE '[APSYNTRA:MODULE:%') $$;
`+m5SQL+"\nNOTIFY pgrst, 'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const schedule=(api,actor,action,entry)=>changeBoardSchedule(api,workspaceId,actor,action,entry);
const future=new Date(Date.now()+3600000).toISOString(),later=new Date(Date.now()+7200000).toISOString();
const scheduled={id:randomUUID(),boardId,itemId,kind:'post',targetUpdateId:null,body:'Scheduled signed proof',richContent:null,recipients:[signs.viewer.id],dueAt:future};
const scheduledReceipt=await schedule(owner,signs.owner.id,'create',scheduled);
assert.equal(scheduledReceipt.status,'pending');
assert.equal((await schedule(owner,signs.owner.id,'create',scheduled)).revision,scheduledReceipt.revision);
const stale={...scheduledReceipt,body:'Stale content',dueAt:later};
const changed=await schedule(owner,signs.owner.id,'edit',{...scheduledReceipt,body:'Edited schedule proof',dueAt:later});
assert.equal(changed.revision,'2');
await assert.rejects(schedule(owner,signs.owner.id,'edit',stale),e=>e.code==='40001');
await assert.rejects(schedule(viewer,signs.viewer.id,'create',{...scheduled,id:randomUUID(),recipients:[]}),e=>e.code==='42501');
await assert.rejects(schedule(viewer,signs.viewer.id,'cancel',changed),e=>e.code==='42501');
assert.ok(!(await loadBoardSchedules(viewer,workspaceId,signs.viewer.id)).items.some(row=>row.id===scheduled.id));
assert.ok((await loadBoardSchedules(owner,workspaceId,signs.owner.id,boardId,itemId)).items.some(row=>row.id===scheduled.id));
const cancelRequest={...scheduled,id:randomUUID(),body:'Cancelled schedule proof',recipients:[]};
const cancelled=await schedule(owner,signs.owner.id,'create',cancelRequest);
const cancelReceipt=await schedule(owner,signs.owner.id,'cancel',cancelled);
assert.equal((await schedule(owner,signs.owner.id,'cancel',cancelled)).status,'cancelled');
assert.equal(cancelReceipt.status,'cancelled');
const reminder={id:randomUUID(),boardId,itemId,kind:'reminder',targetUpdateId:old.id,body:null,richContent:null,recipients:[],dueAt:future};
const reminderReceipt=await schedule(viewer,signs.viewer.id,'create',reminder);
assert.equal(reminderReceipt.kind,'reminder');
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(scheduled.id)+";")),0);
const revoked={...scheduled,id:randomUUID(),body:'Revoked schedule proof',recipients:[]};
const revokedReceipt=await schedule(editorApi,editorSigner.id,'create',revoked);
psql("DELETE FROM public.work_board_members WHERE board_id="+uuid(boardId)+" AND user_id="+uuid(editorSigner.id)+";");
psql("BEGIN; UPDATE private.wm_board_update_schedules_v1 SET due_at=clock_timestamp()-interval '1 minute',next_attempt_at=clock_timestamp()-interval '1 minute' WHERE id IN ("+[scheduled.id,reminder.id,revoked.id].map(uuid).join(',')+"); SELECT private.wm_board_updates_dispatch_due_v1(); SELECT private.wm_board_updates_dispatch_due_v1(); COMMIT;");
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(scheduled.id)+" AND created_by="+uuid(signs.owner.id)+" AND body='Edited schedule proof';")),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE payload->>'schedule_id'="+quote(scheduled.id)+";")),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id IN ("+[cancelRequest.id,revoked.id].map(uuid).join(',')+");")),0);
assert.equal(sqlValue("SELECT status FROM private.wm_board_update_schedules_v1 WHERE id="+uuid(revoked.id)+";"),'failed');
const posted=(await loadBoardSchedules(owner,workspaceId,signs.owner.id)).items.find(row=>row.id===scheduled.id);
assert.ok(posted.postedUpdateId);assert.equal(posted.status,'delivered');
const signedInboxes=api=>api.rpc('wm_board_update_inbox_v2',{p_workspace_id:workspaceId});
const inboxM5=await signedInboxes(viewer);assert.equal(inboxM5.reminders.items.filter(row=>row.id===reminder.id).length,1);
assert.equal((await signedInboxes(owner)).reminders.items.filter(row=>row.id===reminder.id).length,0);
assert.equal(await viewer.rpc('wm_board_update_reminder_read_v1',{p_workspace_id:workspaceId,p_id:reminder.id}),reminder.id);
assert.equal((await signedInboxes(viewer)).reminders.items.find(row=>row.id===reminder.id).readAt!==null,true);
await assert.rejects(owner.rpc('wm_board_update_reminder_read_v1',{p_workspace_id:workspaceId,p_id:reminder.id}),e=>e.code==='42501');
const feedM5=await loadBoardUpdateFeed(viewer,workspaceId,signs.viewer.id,'all'),feedRow=feedM5.items.find(row=>row.id===posted.postedUpdateId);
assert.ok(feedRow);assert.equal(feedRow.mentioned,true);assert.equal(feedRow.read,false);
await markBoardFeedRead(viewer,workspaceId,signs.viewer.id,feedRow,true);
await markBoardFeedRead(viewer,workspaceId,signs.viewer.id,feedRow,true);
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_feed_reads_v1 WHERE actor_id="+uuid(signs.viewer.id)+" AND update_id="+posted.postedUpdateId+";")),1);
assert.ok(!(await loadBoardUpdateFeed(viewer,workspaceId,signs.viewer.id,'unread')).items.some(row=>row.id===posted.postedUpdateId));
assert.ok((await loadBoardUpdateFeed(owner,workspaceId,signs.owner.id,'unread')).items.some(row=>row.id===posted.postedUpdateId));
await markBoardFeedRead(viewer,workspaceId,signs.viewer.id,feedRow,false);
assert.ok((await loadBoardUpdateFeed(viewer,workspaceId,signs.viewer.id,'unread')).items.some(row=>row.id===posted.postedUpdateId));
assert.equal(sqlValue("SELECT has_function_privilege('authenticated','private.wm_board_updates_dispatch_due_v1()','execute');"),'f');
await assert.rejects(request('/rest/v1/rpc/wm_board_update_schedule_list_v1',{data:{p_workspace_id:workspaceId}}),e=>[401,403,404].includes(e.status));
console.log('BOARD_SCHEDULE_SQL_PASS '+JSON.stringify({signedCreate:true,createReplay:true,editCAS:true,cancelReplay:true,exactlyOnePost:true,exactlyOneAudit:true,revocation:true,privateReminders:true,privateFeedRead:true,workerPrivate:true,postedUpdate:posted.postedUpdateId}));

const m5Browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m5Browser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');
   const body='Scheduled browser '+width+' '+theme;
   await drawer.getByRole('textbox',{name:'Write an update'}).fill(body);
   await drawer.getByRole('button',{name:'Schedule update',exact:true}).click();
   const form=drawer.getByRole('group',{name:'Schedule update',exact:true});
   await form.getByLabel('Manila date and time (PHT)').fill(manilaScheduleInput(future));
   await form.getByRole('button',{name:'Schedule update',exact:true}).click();
   await drawer.getByText('Update scheduled.',{exact:true}).first().waitFor();
   await drawer.getByRole('button',{name:'Scheduled & reminders',exact:true}).click();
   const row=drawer.locator('.bu-schedule-list li').filter({hasText:body});await row.waitFor();
   await row.getByRole('button',{name:'Edit schedule'}).click();
   await row.getByLabel('Scheduled update').fill(body+' edited');
   await row.getByLabel('Manila date and time (PHT)').fill(manilaScheduleInput(later));
   await row.getByRole('button',{name:'Save schedule'}).click();
   const edited=drawer.locator('.bu-schedule-list li').filter({hasText:body+' edited'});
   await edited.getByRole('button',{name:'Cancel schedule'}).click();
   await edited.getByText('cancelled',{exact:true}).waitFor();
   await drawer.getByRole('button',{name:'Close item updates'}).click();
   if(width===1440)await page.locator('.aps-monday-top-tools [data-aps-board-update-feed]').click();
   else {await page.locator('[data-aps-monday-notifications]:visible').first().click();await page.locator('.aps-monday-notifications .aps-notify-more summary').click();await page.locator('.aps-monday-notifications [data-aps-board-update-feed]').click();}
   const feedPanel=page.locator('.bu-feed-overlay');await feedPanel.getByRole('heading',{name:'Update Feed'}).waitFor();
   const card=feedPanel.locator('.bu-workspace-feed-card').filter({hasText:'Edited schedule proof'});await card.waitFor();
   await card.getByRole('button',{name:'Mark read',exact:true}).click();await card.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
   await card.getByRole('button',{name:'Mark unread',exact:true}).click();await card.getByRole('button',{name:'Mark read',exact:true}).waitFor();
   await card.getByRole('button',{name:'Open update',exact:true}).click();
   await page.locator('.bu-mention-focus').getByText('Edited schedule proof',{exact:true}).waitFor();
   assert.ok((await page.locator('.board-updates-drawer').evaluate(n=>n.scrollWidth<=n.clientWidth+1)));
   console.log('BOARD_SCHEDULE_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,scheduled:true,edited:true,cancelled:true,feed:true,deepLink:true,privateRead:true}));
  }finally{await signed.context.close();}
 }
}finally{await m5Browser.close();}

// M6: use only isolated fixture teams; production already owns their schema.
const m6Ledger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_06.sql'));
const m6SQL=await readFile(m6Ledger?'supabase/migrations/'+m6Ledger:'sql/candidates/cp-board-updates-06.sql','utf8');
psql(`CREATE TABLE IF NOT EXISTS private.apsyntra_org_teams(id uuid PRIMARY KEY,workspace_id uuid NOT NULL,name text NOT NULL);
CREATE TABLE IF NOT EXISTS private.apsyntra_org_team_members(workspace_id uuid NOT NULL,team_id uuid NOT NULL,user_id uuid NOT NULL,PRIMARY KEY(team_id,user_id));
-- The earlier fixture logger captured only action/entity_id in private.fixture_events.
-- For M6 use the already-created production-shaped audit table to assert the exact reply identity.
CREATE OR REPLACE FUNCTION public.work_board_log(bid uuid,event text,label text,kind text,entity_id text,details jsonb) RETURNS void
 LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $m6_fixture_audit$
 INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
 VALUES(bid,auth.uid(),event,left(coalesce(label,''),500),kind,entity_id,coalesce(details,'{}'::jsonb))
$m6_fixture_audit$;
`+m6SQL+"\nNOTIFY pgrst, 'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const {postRichReply,loadRichReplyThread,findReplyMentionChoices}=await import('../frontend/board/collaboration/board-update-replies.js');
const replyTeam=randomUUID();
psql("INSERT INTO private.apsyntra_org_teams(id,workspace_id,name) VALUES("+uuid(replyTeam)+","+uuid(workspaceId)+",'Reply test team'); INSERT INTO private.apsyntra_org_team_members(workspace_id,team_id,user_id) VALUES("+uuid(workspaceId)+","+uuid(replyTeam)+","+uuid(signs.viewer.id)+"),("+uuid(workspaceId)+","+uuid(replyTeam)+","+uuid(editorSigner.id)+");");
assert.ok((await findReplyMentionChoices(owner,boardId,itemId,'Reply test team')).some(row=>row.id===replyTeam&&row.kind==='team'));
const m6Request=randomUUID(),m6Path=boardId+'/'+itemId+'/update-'+m6Request+'-'+randomUUID();
const m6Bytes=Buffer.from('Disposable rich reply exact bytes.','utf8');
const m6File={storagePath:m6Path,fileName:'reply-proof.txt',mimeType:'text/plain',sizeBytes:m6Bytes.length,sha256:digest(m6Bytes)};
await request('/storage/v1/object/work-board-files/'+m6Path,{token:signs.owner.token,data:m6Bytes,headers:{'Content-Type':'text/plain','x-upsert':'false'}});
const m6Draft={version:1,plainText:'Formatted signed reply',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Formatted signed reply',marks:[{type:'bold'}]}]}]}};
await assert.rejects(postRichReply(viewer,boardId,itemId,posted.postedUpdateId,m6Request,'',m6Draft,[m6File],[],[replyTeam],signs.viewer.id),e=>e.code==='42501');
await assert.rejects(postRichReply(owner,boardId,itemId,posted.postedUpdateId,m6Request,'',m6Draft,[{...m6File,sizeBytes:m6File.sizeBytes+1}],[],[replyTeam],signs.owner.id),e=>e.code==='42501');
const m6Receipt=await postRichReply(owner,boardId,itemId,posted.postedUpdateId,m6Request,'',m6Draft,[m6File],[signs.viewer.id],[replyTeam],signs.owner.id);
assert.equal(m6Receipt.reply.mentions.length,1,'Overlapping direct/team mention deduplicated, revoked member excluded');
assert.equal(m6Receipt.reply.mentions[0].id,signs.viewer.id);
assert.equal(m6Receipt.reply.teams[0].id,replyTeam);
psql("DELETE FROM private.apsyntra_org_team_members WHERE team_id="+uuid(replyTeam)+" AND user_id="+uuid(signs.viewer.id)+";");
assert.deepEqual(await postRichReply(owner,boardId,itemId,posted.postedUpdateId,m6Request,'',m6Draft,[m6File],[signs.viewer.id],[replyTeam],signs.owner.id),m6Receipt);
psql("INSERT INTO private.apsyntra_org_team_members(workspace_id,team_id,user_id) VALUES("+uuid(workspaceId)+","+uuid(replyTeam)+","+uuid(signs.viewer.id)+");");

assert.deepEqual(await postRichReply(owner,boardId,itemId,posted.postedUpdateId,m6Request,'',m6Draft,[m6File],[signs.viewer.id],[replyTeam],signs.owner.id),m6Receipt);
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE request_id="+uuid(m6Request)+";")),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE payload->>'reply_id'="+quote(m6Receipt.reply.id)+" AND event_type='item.update_reply_added';")),1);
assert.deepEqual(await pendingBoardUpdateFiles(owner,boardId,itemId,m6Request),[]);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+m6Path,{token:signs.viewer.token,raw:true})),m6File.sha256);
const m6Thread=await loadRichReplyThread(viewer,boardId,itemId,posted.postedUpdateId);
assert.deepEqual(m6Thread.replies.find(row=>row.id===m6Receipt.reply.id),m6Receipt.reply);
await assert.rejects(postRichReply(owner,boardId,itemId,posted.postedUpdateId,m6Request,'Different reply',null,[m6File],[],[],signs.owner.id),e=>e.code==='40001');
assert.equal((await loadManagedUpdateTarget(owner,boardId,itemId,posted.postedUpdateId)).attachments.length,0,'Reply attachments do not leak into parent update');
const m6Mention=(await signedInboxes(viewer)).mentions.items.find(row=>row.replyId===m6Receipt.reply.id);
assert.ok(m6Mention);
assert.deepEqual((await loadBoardMentionTarget(viewer,boardId,itemId,posted.postedUpdateId,m6Mention.id)).focusReply,m6Receipt.reply);
// A file-free group copy must carry formatted replies without new notification delivery.
const m6CopyReply=await postRichReply(owner,lifecycleBoard,lifecycleItem,mentioned.id,randomUUID(),'',m6Draft,[],[],[replyTeam],signs.owner.id);
const beforeCopyInbox=(await signedInboxes(viewer)).mentions.items.length;
const m6Copy=await owner.rpc('wm_group_operation_v1',{p_board_id:lifecycleBoard,p_group_id:lifecycleGroup,p_expected_updated_at:await groupRevision(lifecycleGroup),p_action:'updates',p_destination_id:null},{retryUnauthorized:false});
const m6CopyItems=JSON.parse(sqlValue("SELECT json_agg(id) FROM public.work_board_items WHERE group_id="+uuid(m6Copy.groupId)+";"));
const m6CopyRoot=(await loadManagedUpdateHistory(viewer,lifecycleBoard,m6CopyItems[0])).updates.find(row=>row.body==='Mention root');
const m6CopiedReply=(await loadRichReplyThread(viewer,lifecycleBoard,m6CopyItems[0],m6CopyRoot.id)).replies.find(row=>row.body===m6Draft.plainText);
assert.deepEqual(m6CopiedReply.richContent,m6CopyReply.reply.richContent);
assert.deepEqual(m6CopiedReply.teams,m6CopyReply.reply.teams);
assert.equal((await signedInboxes(viewer)).mentions.items.length,beforeCopyInbox);
console.log('BOARD_RICH_REPLY_SQL_PASS '+JSON.stringify({exactlyOneReply:true,exactlyOneAudit:true,teamIntersection:true,deduplicated:true,viewerDenied:true,fileBytes:true,deepLink:true,copyRich:true,stableRosterReplay:true}));
const m6Browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m6Browser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');
   const card=drawer.locator('.bu-card').filter({hasText:'Edited schedule proof'}).first();
   await card.getByLabel('Show replies').click();
   await card.getByRole('button',{name:'Format reply'}).waitFor();
   await card.getByRole('textbox',{name:'Write a reply'}).fill('Rich reply '+width+' '+theme);
   await card.getByRole('button',{name:'Format reply'}).click();
   const editor=card.getByRole('textbox',{name:'Write a formatted reply'});
   await editor.waitFor();await editor.press('End');
   await card.getByRole('button',{name:'Bold',exact:true}).click();await editor.pressSequentially(' bold');
   await card.getByLabel('Choose update attachments').setInputFiles({name:'browser-reply.txt',mimeType:'text/plain',buffer:m6Bytes});
   await card.getByRole('button',{name:'Reply',exact:true}).click();
   await card.getByText('Reply posted.',{exact:true}).waitFor();
   const attachment=card.getByRole('button',{name:'Download browser-reply.txt'}).last();
   const downloadEvent=page.waitForEvent('download');await attachment.click();
   const downloaded=await downloadEvent;assert.equal(digest(await readFile(await downloaded.path())),digest(m6Bytes));
   assert.match(await card.locator('.bu-reply-list .bu-rich-content strong').last().innerText(),/bold/);
   console.log('BOARD_RICH_REPLY_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,format:true,attachmentBytes:true}));
  }finally{await signed.context.close();}
 }
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m6Browser,{apiUrl,anon,account:signs.viewer,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const card=page.locator('.board-updates-drawer .bu-card').filter({hasText:'Edited schedule proof'}).first();
   await card.getByLabel('Show replies').click();
   await card.getByText('Formatted signed reply',{exact:true}).waitFor();
   assert.equal(await card.getByRole('button',{name:'Format reply'}).count(),0);
   assert.equal(await card.getByRole('textbox',{name:'Write a reply'}).count(),0);
   const event=page.waitForEvent('download');await card.getByRole('button',{name:'Download reply-proof.txt'}).click();
   assert.equal(digest(await readFile(await (await event).path())),digest(m6Bytes));
   console.log('BOARD_RICH_REPLY_VIEWER_PASS '+JSON.stringify({width,theme,readOnly:true,attachmentBytes:true}));
  }finally{await signed.context.close();}
 }
}finally{await m6Browser.close();}

// M6B: prove private attachment bytes and the exact rich document in the
// existing disposable signed environment, not the production workspace.
const m6bLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_06b.sql'));
psql(await readFile(m6bLedger?'supabase/migrations/'+m6bLedger:'sql/candidates/cp-board-updates-06b.sql','utf8')+"\nNOTIFY pgrst, 'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const m6bBytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM9sAAAAASUVORK5CYII=','base64');
const imageDraft=(key,width=65)=>({version:1,plainText:'Before[Image]After',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Before'},{type:'attachmentImage',attrs:{fileKey:key,width,alt:'proof.png'}},{type:'text',text:'After'}]}]}});
async function stageM6b(){
 const id=randomUUID(),key=randomUUID(),path=boardId+'/'+itemId+'/update-'+id+'-'+key;
 const file={storagePath:path,fileName:'proof.png',mimeType:'image/png',sizeBytes:m6bBytes.length,sha256:digest(m6bBytes)};
 await request('/storage/v1/object/work-board-files/'+path,{token:signs.owner.token,data:m6bBytes,headers:{'Content-Type':'image/png','x-upsert':'false'}});
 return {id,key,path,file,draft:imageDraft(key)};
}
const m6bRoot=await stageM6b();
const m6bRootReceipt=await postBoardUpdateFiles(owner,boardId,itemId,'',m6bRoot.draft,m6bRoot.id,[m6bRoot.file]);
assert.deepEqual(await postBoardUpdateFiles(owner,boardId,itemId,'',m6bRoot.draft,m6bRoot.id,[m6bRoot.file]),m6bRootReceipt);
const m6bReadRoot=await loadManagedUpdateTarget(viewer,boardId,itemId,m6bRootReceipt.id);
assert.deepEqual(m6bReadRoot.richContent.document,m6bRoot.draft.document);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+m6bRoot.path,{token:signs.viewer.token,raw:true})),m6bRoot.file.sha256);
await assert.rejects(postBoardUpdateRich(owner,boardId,itemId,m6bRoot.draft),e=>e.code==='42501');
const m6bReply=await stageM6b();
await assert.rejects(postRichReply(viewer,boardId,itemId,m6bRootReceipt.id,m6bReply.id,'',m6bReply.draft,[m6bReply.file],[],[],signs.viewer.id),e=>e.code==='42501');
const m6bReplyReceipt=await postRichReply(owner,boardId,itemId,m6bRootReceipt.id,m6bReply.id,'',m6bReply.draft,[m6bReply.file],[],[],signs.owner.id);
assert.deepEqual(await postRichReply(owner,boardId,itemId,m6bRootReceipt.id,m6bReply.id,'',m6bReply.draft,[m6bReply.file],[],[],signs.owner.id),m6bReplyReceipt);
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE request_id="+uuid(m6bReply.id)+";")),1);
for(const staged of [m6bRoot,m6bReply])assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE storage_path="+quote(staged.path)+";")),1);
assert.deepEqual((await loadRichReplyThread(viewer,boardId,itemId,m6bRootReceipt.id)).replies.find(row=>row.id===m6bReplyReceipt.reply.id).richContent.document,m6bReply.draft.document);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+m6bReply.path,{token:signs.viewer.token,raw:true})),m6bReply.file.sha256);
console.log('BOARD_INLINE_MEDIA_SIGNED_SQL_PASS '+JSON.stringify({root:true,reply:true,exactBytes:true,oneFileEach:true,replay:true,foreignKeyDenied:true,viewerDenied:true}));

// A successful mutation refreshes the signed list and can replace a media node
// while Playwright is waiting for scroll stability. Re-resolve only that read
// target; never retry the mutation or relax the persistence assertions.
async function revealSignedMedia(locator){
 for(let attempt=0;attempt<3;attempt++){
  try{await locator.scrollIntoViewIfNeeded();return;}
  catch(error){if(attempt===2||!String(error.message).includes('not attached to the DOM'))throw error;}
 }
}
const m6bBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m6bBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');
   await drawer.getByRole('button',{name:'Format update'}).click();
   const rootEditor=drawer.getByRole('textbox',{name:'Write a formatted update'});
   await rootEditor.waitFor();await rootEditor.fill('BeforeAfter '+width+' '+theme);
   const cursor=await rootEditor.evaluate(el=>{const text=el.querySelector('p').firstChild,range=document.createRange();range.setStart(text,6);range.collapse(true);const rect=range.getBoundingClientRect();return {x:rect.x,y:rect.y+rect.height/2};});
   await page.mouse.click(cursor.x,cursor.y);
   await page.waitForFunction(()=>window.getSelection()?.anchorOffset===6);
   const rootName='root-inline-'+width+'-'+theme+'.png';
   await rootEditor.evaluate((element,{bytes,name})=>{
    const transfer=new DataTransfer();transfer.items.add(new File([Uint8Array.from(bytes)],name,{type:'image/png'}));
    element.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true,cancelable:true}));
   },{bytes:Array.from(m6bBytes),name:rootName});
   await drawer.locator('.bu-inline-image-editor img').waitFor();
   await drawer.getByRole('button',{name:'Enlarge inline image'}).click();
   await drawer.getByRole('button',{name:'Update',exact:true}).click();
   await drawer.getByRole('button',{name:'Update',exact:true}).waitFor();
    const rootCard=drawer.locator('.bu-card').filter({hasText:rootName}).first();await rootCard.waitFor();
   await revealSignedMedia(rootCard.locator('.bu-rich-content .bu-inline-image'));
   const rootImage=rootCard.locator('.bu-rich-content img[alt="'+rootName+'"]');await rootImage.waitFor();
   assert.equal(await rootImage.locator('..').evaluate(el=>el.style.width),'85%');
   assert.equal(await rootImage.locator('..').evaluate(el=>el.previousSibling?.textContent),'Before');
   const rootDownload=page.waitForEvent('download');await rootCard.getByRole('button',{name:'Download '+rootName}).click();
   assert.equal(digest(await readFile(await (await rootDownload).path())),digest(m6bBytes));
   const card=drawer.locator('.bu-card').filter({hasText:'Edited schedule proof'}).first();
   await card.getByLabel('Show replies').click();
   await card.getByRole('button',{name:'Format reply'}).click();
   const editor=card.getByRole('textbox',{name:'Write a formatted reply'});
   await editor.waitFor();await editor.fill('Inline '+width+' '+theme);
   await editor.press('End');
   const name='inline-'+width+'-'+theme+'.png';
   await card.getByLabel('Choose inline images').setInputFiles({name,mimeType:'image/png',buffer:m6bBytes});
   await card.locator('.bu-inline-image-editor img').waitFor();
   const replyKey=await card.locator('.bu-inline-image-editor').getAttribute('data-inline-image');
   await card.getByRole('button',{name:'Shrink inline image'}).click();
   await card.getByRole('button',{name:'Move image earlier'}).click();
   await card.getByRole('button',{name:'Reply',exact:true}).click();
   await card.getByText('Reply posted.',{exact:true}).waitFor();
   const image=card.locator('.bu-rich-content .bu-inline-image img[alt="'+name+'"]');await revealSignedMedia(card.locator('.bu-rich-content [data-inline-image="'+replyKey+'"]'));await image.waitFor();await image.evaluate(img=>img.decode());
   assert.equal(await image.locator('..').evaluate(el=>el.style.width),'65%');
   const downloadEvent=page.waitForEvent('download');await card.getByRole('button',{name:'Download '+name}).click();
   assert.equal(digest(await readFile(await (await downloadEvent).path())),digest(m6bBytes));
   await drawer.getByRole('button',{name:'Close item updates'}).click();
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const reopened=drawer.locator('.bu-card').filter({hasText:'Edited schedule proof'}).first();
   await reopened.getByLabel('Show replies').click();
   const persisted=reopened.locator('.bu-rich-content .bu-inline-image img[alt="'+name+'"]');await revealSignedMedia(reopened.locator('.bu-rich-content [data-inline-image="'+replyKey+'"]'));await persisted.waitFor();
   assert.equal(await persisted.locator('..').evaluate(el=>el.style.width),'65%');
   console.log('BOARD_INLINE_MEDIA_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,inline:true,resize:true,reposition:true,byteExact:true,reopen:true}));
  }finally{await signed.context.close();}
 }
}finally{await m6bBrowser.close();}

// M7: the existing M5 worker publishes the scheduled media atomically; the
// schedule namespace is owner-only until its file rows are actually posted.
const m7Ledger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_07.sql'));
psql(await readFile(m7Ledger?'supabase/migrations/'+m7Ledger:'sql/candidates/cp-board-updates-07.sql','utf8')+"\nNOTIFY pgrst, 'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const {pendingBoardScheduleFiles}=await import('../frontend/board/collaboration/board-update-scheduling.js');
const m7Text=Buffer.from('Scheduled attachment exact bytes.','utf8');
async function stageM7(scheduleId,bytes,name,mimeType){
 const id=randomUUID(),storagePath=boardId+'/'+itemId+'/schedule-'+scheduleId+'-'+id;
 const file={id,storagePath,fileName:name,mimeType,sizeBytes:bytes.length,sha256:digest(bytes)};
 await request('/storage/v1/object/work-board-files/'+storagePath,{token:signs.owner.token,data:bytes,headers:{'Content-Type':mimeType,'x-upsert':'false'}});
 assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+storagePath,{token:signs.owner.token,raw:true})),file.sha256);
 await assert.rejects(request('/storage/v1/object/authenticated/work-board-files/'+storagePath,{token:signs.viewer.token,raw:true}),e=>[400,401,403,404].includes(e.status));
 return file;
}
const m7Id=randomUUID(),m7Img=await stageM7(m7Id,m6bBytes,'scheduled-proof.png','image/png'),m7File=await stageM7(m7Id,m7Text,'scheduled-proof.txt','text/plain');
const m7Draft=imageDraft(m7Img.id,75);
const m7Request={id:m7Id,boardId,itemId,kind:'post',targetUpdateId:null,body:m7Draft.plainText,richContent:{version:1,document:m7Draft.document},recipients:[],dueAt:future,attachments:[m7Img,m7File]};
await assert.rejects(schedule(viewer,signs.viewer.id,'create',m7Request),e=>e.code==='42501');
const m7Receipt=await schedule(owner,signs.owner.id,'create',m7Request);
assert.deepEqual(await schedule(owner,signs.owner.id,'create',m7Request),m7Receipt);
assert.equal(m7Receipt.attachments.length,2);
assert.deepEqual(await pendingBoardScheduleFiles(owner,boardId,itemId,m7Id),[]);
assert.ok(!(await loadBoardSchedules(viewer,workspaceId,signs.viewer.id)).items.some(row=>row.id===m7Id));
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(m7Id)+";")),0);
const m7EditedDraft=imageDraft(m7Img.id,55);
const m7Edit=await schedule(owner,signs.owner.id,'edit',{...m7Receipt,dueAt:later,richContent:{version:1,document:m7EditedDraft.document}});
assert.deepEqual(m7Edit.richContent.document,m7EditedDraft.document);
await assert.rejects(schedule(owner,signs.owner.id,'edit',{...m7Receipt,dueAt:future}),e=>e.code==='40001');
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE storage_path IN ("+[m7Img.storagePath,m7File.storagePath].map(quote).join(',')+");")),0);
const m7CancelId=randomUUID(),cancelFile=await stageM7(m7CancelId,m7Text,'cancel-proof.txt','text/plain');
const m7Cancel=await schedule(owner,signs.owner.id,'create',{...m7Request,id:m7CancelId,body:'Cancel schedule',richContent:null,attachments:[cancelFile]});
const m7Cancelled=await schedule(owner,signs.owner.id,'cancel',m7Cancel);assert.equal(m7Cancelled.status,'cancelled');
assert.deepEqual(await pendingBoardScheduleFiles(owner,boardId,itemId,m7CancelId),[cancelFile.storagePath]);
await request('/storage/v1/object/work-board-files',{token:signs.owner.token,method:'DELETE',data:{prefixes:[cancelFile.storagePath]}});
assert.deepEqual(await pendingBoardScheduleFiles(owner,boardId,itemId,m7CancelId),[]);
psql("BEGIN; UPDATE private.wm_board_update_schedules_v1 SET due_at=clock_timestamp()-interval '1 minute',next_attempt_at=clock_timestamp()-interval '1 minute' WHERE id="+uuid(m7Id)+"; SELECT private.wm_board_updates_dispatch_due_v1(); SELECT private.wm_board_updates_dispatch_due_v1(); COMMIT;");
const m7Posted=(await loadBoardSchedules(owner,workspaceId,signs.owner.id)).items.find(row=>row.id===m7Id);
assert.equal(m7Posted.status,'delivered');
const m7Target=await loadManagedUpdateTarget(viewer,boardId,itemId,m7Posted.postedUpdateId);
assert.deepEqual(m7Target.richContent.document,m7EditedDraft.document);
assert.equal(m7Target.attachments.length,2);
for(const file of [m7Img,m7File]){
 assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE storage_path="+quote(file.storagePath)+";")),1);
 assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+file.storagePath,{token:signs.viewer.token,raw:true})),file.sha256);
}
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(m7Id)+";")),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE event_type='item.update_added' AND payload->>'schedule_id'="+quote(m7Id)+";")),1);
console.log('BOARD_SCHEDULE_MEDIA_SIGNED_SQL_PASS '+JSON.stringify({exactBytes:true,privateBeforeDelivery:true,oneUpdate:true,twoFiles:true,replay:true,editLayout:true,cancelCleanup:true,viewerAfterDelivery:true}));

const m7Browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m7Browser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');
   await drawer.getByRole('button',{name:'Format update'}).click();
   const editor=drawer.getByRole('textbox',{name:'Write a formatted update'});await editor.waitFor();
   const label='Scheduled media '+width+' '+theme;await editor.fill(label);
   const filename='schedule-'+width+'-'+theme+'.png';
   await drawer.getByLabel('Choose inline images').setInputFiles({name:filename,mimeType:'image/png',buffer:m6bBytes});
   await drawer.locator('.bu-inline-image-editor img').waitFor();
   await drawer.getByRole('button',{name:'Shrink inline image'}).click();
   await drawer.getByRole('button',{name:'Schedule update',exact:true}).click();
   const form=drawer.getByRole('group',{name:'Schedule update',exact:true});
   await form.getByLabel('Manila date and time (PHT)').fill(manilaScheduleInput(future));
   await form.getByRole('button',{name:'Schedule update',exact:true}).click();
   await drawer.getByText('Update scheduled.',{exact:true}).first().waitFor();
   await drawer.getByRole('button',{name:'Scheduled & reminders',exact:true}).click();
   const row=drawer.locator('.bu-schedule-list li').filter({hasText:label}).first();
   await row.waitFor();
   await revealSignedMedia(row.locator('.bu-inline-image'));
   const image=row.locator('img[alt="'+filename+'"]');await image.waitFor();
   assert.equal(await image.locator('..').evaluate(el=>el.style.width),'65%');
   const event=page.waitForEvent('download');await row.getByRole('button',{name:'Download '+filename}).click();
   assert.equal(digest(await readFile(await (await event).path())),digest(m6bBytes));
   await row.getByRole('button',{name:'Edit schedule'}).click();
   await row.getByRole('textbox',{name:'Write a formatted update'}).waitFor();
   await row.getByRole('button',{name:'Enlarge inline image'}).click();
   await row.getByLabel('Manila date and time (PHT)').fill(manilaScheduleInput(later));
   await row.getByRole('button',{name:'Save schedule'}).click();
   await row.getByRole('button',{name:'Edit schedule'}).waitFor();
   await revealSignedMedia(row.locator('.bu-inline-image'));
   assert.equal(await row.locator('.bu-inline-image').evaluate(el=>el.style.width),'75%');
   await drawer.getByRole('button',{name:'Close item updates'}).click();
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   await drawer.getByRole('button',{name:'Scheduled & reminders',exact:true}).click();
   await row.waitFor();
   await revealSignedMedia(row.locator('.bu-inline-image'));
   assert.equal(await row.locator('.bu-inline-image').evaluate(el=>el.style.width),'75%');
   await row.getByRole('button',{name:'Cancel schedule'}).click();
   await row.getByText('cancelled',{exact:true}).waitFor();
   console.log('BOARD_SCHEDULE_MEDIA_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,scheduled:true,byteExact:true,reopen:true,resize:true,rescheduled:true,cancelled:true}));
  }finally{await signed.context.close();}
 }
}finally{await m7Browser.close();}

// M8: the new feed is the original signed collaboration data, projected once
// across visible boards. Preferences are personal, never Board membership.
const m8Ledger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_08.sql'));
psql(await readFile(m8Ledger?'supabase/migrations/'+m8Ledger:'sql/candidates/cp-board-updates-08.sql','utf8')+"\nNOTIFY pgrst, 'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const {loadInteractiveFeed,setFeedSubscription,markFeedAllRead}=await import('../frontend/board/collaboration/board-update-feed.js');
const m8Owner=()=>loadInteractiveFeed(owner,workspaceId,signs.owner.id,'all',null,boardId),m8Viewer=()=>loadInteractiveFeed(viewer,workspaceId,signs.viewer.id,'all',null,boardId);
const m8Initial=await m8Owner(),m8ViewerBefore=await m8Viewer();
assert.equal(m8Initial.interactive,true);assert.equal(m8Initial.items.length,50);assert.equal(m8Initial.hasMore,true);
assert.equal(m8Initial.items.find(row=>row.id===m7Posted.postedUpdateId).attachments.length,2);
assert.ok(m8Initial.items.every(row=>row.boardId===boardId&&row.canPost===true));
assert.ok(m8ViewerBefore.items.every(row=>row.boardId===boardId&&row.canPost===false));
assert.equal(m8Initial.boards.reduce((n,b)=>n+BigInt(b.unreadCount),0n),BigInt(m8Initial.unreadCount));
await assert.rejects(loadInteractiveFeed(owner,workspaceId,signs.owner.id,'all',null,nativeBoard),e=>e.code==='42501');
await assert.rejects(setFeedSubscription(owner,workspaceId,signs.owner.id,nativeBoard,true),e=>e.code==='42501');
await assert.rejects(markFeedAllRead(owner,workspaceId,signs.owner.id,'all',nativeBoard,m8Initial),e=>e.code==='42501');

const initialPreference=m8Initial.boards.find(b=>b.id===boardId).subscribed;
await setFeedSubscription(owner,workspaceId,signs.owner.id,boardId,false);
assert.equal((await loadInteractiveFeed(owner,workspaceId,signs.owner.id,'subscribed',null,boardId)).items.length,0);
assert.equal((await m8Owner()).items.length,50);
assert.equal((await m8Viewer()).boards.find(b=>b.id===boardId).subscribed,m8ViewerBefore.boards.find(b=>b.id===boardId).subscribed);
await setFeedSubscription(owner,workspaceId,signs.owner.id,boardId,initialPreference);
const cutoff=await m8Owner();
const m8New=await owner.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'New after Feed snapshot'},{retryUnauthorized:false});
const m8Marked=await markFeedAllRead(owner,workspaceId,signs.owner.id,'all',boardId,cutoff);
assert.equal(m8Marked,cutoff.filterUnreadCount);assert.equal(await markFeedAllRead(owner,workspaceId,signs.owner.id,'all',boardId,cutoff),'0');
const m8Unread=await loadInteractiveFeed(owner,workspaceId,signs.owner.id,'unread',null,boardId);
assert.equal(m8Unread.filterUnreadCount,'1');assert.equal(m8Unread.items[0].id,m8New.id);
assert.equal(BigInt((await m8Viewer()).filterUnreadCount),BigInt(m8ViewerBefore.filterUnreadCount)+1n);
await assert.rejects(request('/rest/v1/rpc/wm_board_update_feed_v2',{data:{p_workspace_id:workspaceId,p_filter:'all',p_board_id:null,p_before_at:null,p_before_id:null}}),e=>[401,403,404].includes(e.status));
console.log('BOARD_INTERACTIVE_FEED_SQL_PASS '+JSON.stringify({page:50,unreadAllPages:true,personalSubscription:true,cutoff:true,replay:true,viewerReadOnly:true,exactFiles:true}));

const m8Browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const label='Interactive Feed '+width+' '+theme;
  const root=await owner.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:label},{retryUnauthorized:false});
  const signed=await openSignedTeamBoard(m8Browser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
   if(width===1440)await page.locator('.aps-monday-top-tools [data-aps-board-update-feed]').click();
   else {await page.locator('[data-aps-monday-notifications]:visible').first().click();await page.locator('.aps-monday-notifications .aps-notify-more summary').click();await page.locator('.aps-monday-notifications [data-aps-board-update-feed]').click();}
   const feed=page.locator('.bu-feed-overlay'),card=feed.locator('[data-feed-update="'+root.id+'"]');
   await card.waitFor();
   assert.equal(calls.filter(name=>name==='wm_board_update_feed_v2').length,1);
   assert.equal(calls.filter(name=>name.includes('thread_page')).length,0);
   await card.getByRole('button',{name:'Like update',exact:true}).click();
   await card.getByRole('button',{name:'Remove like',exact:true}).waitFor();
   await card.getByRole('button',{name:'Show replies'}).click();
   await card.getByRole('button',{name:'Format reply'}).click();
   const reply=card.getByRole('textbox',{name:'Write a formatted reply'});await reply.waitFor();await reply.fill('Signed feed reply '+width+' '+theme);
   const replyBytes=Buffer.from('Exact file from Feed '+width+' '+theme),name='feed-proof-'+width+'-'+theme+'.txt';
   await card.getByLabel('Choose update attachments').setInputFiles({name,mimeType:'text/plain',buffer:replyBytes});
   await card.getByRole('button',{name:'Reply',exact:true}).click();
   await card.getByText('Reply posted.',{exact:true}).waitFor();
   assert.equal(calls.filter(name=>name==='wm_board_update_reply_rich_v1').length,1);
   assert.equal(calls.filter(name=>name==='wm_board_update_reaction_set_v1').length,1);
   const thread=await loadRichReplyThread(owner,boardId,itemId,root.id),saved=thread.replies.find(r=>r.body==='Signed feed reply '+width+' '+theme);
   assert.equal(saved.attachments.length,1);
   assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+saved.attachments[0].storagePath,{token:signs.viewer.token,raw:true})),digest(replyBytes));
   await card.getByRole('button',{name:'Mark read',exact:true}).click();
   await card.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
   await feed.getByRole('button',{name:'Undo last read'}).click();
   await card.getByRole('button',{name:'Mark read',exact:true}).waitFor();
   assert.equal(calls.filter(name=>name==='wm_board_update_feed_mark_v1').length,2);
   await feed.getByLabel('Filter by Board').selectOption(boardId);
   await card.waitFor();
   await feed.getByRole('button',{name:'Feed settings'}).click();
   const caption=await card.locator('.bu-feed-location').innerText();
   const boardName=caption.split(' / ')[0];
   const boardPref=feed.getByRole('checkbox',{name:boardName,exact:true});
   const subscribed=await boardPref.isChecked();
   await feed.getByRole('button',{name:'Board actions for '+boardName,exact:true}).click();
   await feed.getByRole('button',{name:'Mark all as read for '+boardName,exact:true}).click();
   await card.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
   assert.equal(calls.filter(name=>name==='wm_board_feed_mark_all_v1').length,1);
   assert.equal(await boardPref.isChecked(),subscribed);
   assert.equal(calls.filter(name=>name==='wm_board_feed_subscription_v1').length,0);
   await card.getByRole('button',{name:'Mark unread',exact:true}).click();
   await card.getByRole('button',{name:'Mark read',exact:true}).waitFor();
   await feed.getByRole('button',{name:'Mark all as read',exact:true}).click();
   await card.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
   assert.equal(calls.filter(name=>name==='wm_board_feed_mark_all_v1').length,2);
   await card.getByRole('button',{name:'Open update',exact:true}).click();
   await page.locator('.bu-mention-focus').getByText(label,{exact:true}).waitFor();
   assert.ok(await page.locator('.board-updates-drawer').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   console.log('BOARD_INTERACTIVE_FEED_SIGNED_PASS '+JSON.stringify({width,theme,onePageRead:true,oneReply:true,oneReaction:true,batchRead:true,deepLink:true,fileBytes:true}));
  }finally{await signed.context.close();}
 }
 for(const width of [1440,390]){
  const signed=await openSignedTeamBoard(m8Browser,{apiUrl,anon,account:signs.viewer,boardId,width});
  try{
   const {page}=signed;
   if(width===1440)await page.locator('.aps-monday-top-tools [data-aps-board-update-feed]').click();
   else {await page.locator('[data-aps-monday-notifications]:visible').first().click();await page.locator('.aps-monday-notifications .aps-notify-more summary').click();await page.locator('.aps-monday-notifications [data-aps-board-update-feed]').click();}
   const feed=page.locator('.bu-feed-overlay'),card=feed.locator('.bu-workspace-feed-card').filter({hasText:'Interactive Feed 390 dark'});
   await card.waitFor();assert.equal(await card.getByRole('button',{name:'Like update',exact:true}).count(),0);assert.equal(await card.getByRole('button',{name:'Choose reaction'}).count(),0);
   await card.getByRole('button',{name:'Show replies'}).click();
   await card.getByText('Signed feed reply 390 dark',{exact:true}).waitFor();
   assert.equal(await card.getByRole('textbox',{name:'Write a reply'}).count(),0);
   console.log('BOARD_INTERACTIVE_FEED_VIEWER_PASS '+JSON.stringify({width,readOnly:true,threadVisible:true}));
  }finally{await signed.context.close();}
 }
}finally{await m8Browser.close();}

// M9: same signed workspace and existing read receipts, personal item
// following and independent badge count piggyback on the combined inbox.
const m9Ledger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_09.sql'));
psql(await readFile(m9Ledger?'supabase/migrations/'+m9Ledger:'sql/candidates/cp-board-updates-09.sql','utf8')+"\nNOTIFY pgrst, 'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
// CP-BOARD-FEED-BADGE-PERF-01: reproduce the CPU-heavy empty-board fan-out
// against the signed M9 baseline and the exact candidate in this disposable stack.
const badgePerfBaseline=sqlValue("SELECT pg_get_functiondef('private.wm_board_feed_badge_v1(uuid)'::regprocedure);");
assert.equal(sqlValue("SELECT md5(pg_get_functiondef('private.wm_board_feed_badge_v1(uuid)'::regprocedure));"),'0a01abc2ecfe5de06f18d1edbe632056');
const badgePerfAcl=sqlValue("SELECT proacl::text FROM pg_proc WHERE oid='private.wm_board_feed_badge_v1(uuid)'::regprocedure;");
psql(badgePerfBaseline.replace('private.wm_board_feed_badge_v1(', 'private.fixture_badge_perf_original(')+';');
const badgePerfCandidatePath='sql/candidates/cp-board-feed-badge-perf-01.sql';
psql(await readFile(badgePerfCandidatePath,'utf8'));
assert.equal(sqlValue("SELECT proacl::text FROM pg_proc WHERE oid='private.wm_board_feed_badge_v1(uuid)'::regprocedure;"),badgePerfAcl);
psql(`
CREATE FUNCTION public.fixture_badge_perf_compare(p_workspace_id uuid,p_candidate_first boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $badge_perf$
DECLARE prior jsonb; candidate jsonb; started timestamptz; prior_ms numeric; candidate_ms numeric;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Signed QA only' USING ERRCODE='42501'; END IF;
 IF p_candidate_first THEN
  started:=clock_timestamp(); candidate:=private.wm_board_feed_badge_v1(p_workspace_id);
  candidate_ms:=extract(epoch from clock_timestamp()-started)*1000;
  started:=clock_timestamp(); prior:=private.fixture_badge_perf_original(p_workspace_id);
  prior_ms:=extract(epoch from clock_timestamp()-started)*1000;
 ELSE
  started:=clock_timestamp(); prior:=private.fixture_badge_perf_original(p_workspace_id);
  prior_ms:=extract(epoch from clock_timestamp()-started)*1000;
  started:=clock_timestamp(); candidate:=private.wm_board_feed_badge_v1(p_workspace_id);
  candidate_ms:=extract(epoch from clock_timestamp()-started)*1000;
 END IF;
 RETURN jsonb_build_object('before',prior,'after',candidate,'baselineMs',prior_ms,'candidateMs',candidate_ms);
END $badge_perf$;
REVOKE ALL ON FUNCTION public.fixture_badge_perf_compare(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fixture_badge_perf_compare(uuid,boolean) TO authenticated;
NOTIFY pgrst, 'reload schema';
`);
const badgePerfPrefix='CP Board Feed Badge CPU QA '+randomUUID();
psql("WITH inserted AS (INSERT INTO public.work_boards(id,workspace_id,name) SELECT gen_random_uuid(),"+uuid(workspaceId)+","+quote(badgePerfPrefix+" ")+ "||g FROM generate_series(1,334) g RETURNING id) "+
 "INSERT INTO public.work_board_members(board_id,user_id,role) SELECT id,"+uuid(signs.owner.id)+",'owner' FROM inserted UNION ALL SELECT id,"+uuid(signs.viewer.id)+",'viewer' FROM inserted;");
await new Promise(resolve=>setTimeout(resolve,500));
const badgePerfCompare=async(actor,space,first)=>request('/rest/v1/rpc/fixture_badge_perf_compare',{token:actor.token,data:{p_workspace_id:space,p_candidate_first:first}});
const badgePerfMedian=values=>{const sorted=[...values].sort((a,b)=>a-b);return (sorted[2]+sorted[3])/2;};
for(const [actorName,actor] of Object.entries(signs)){
 const baselineMs=[],candidateMs=[];
 const warm=await badgePerfCompare(actor,workspaceId,false);
 assert.deepEqual(warm.before,warm.after);
 for(let pair=0;pair<6;pair++){
  const result=await badgePerfCompare(actor,workspaceId,pair%2===1);
  assert.deepEqual(result.before,result.after,'Exact signed badge JSON including count, identity and timestamp');
  assert.equal(result.after.userId,actor.id);assert.equal(result.after.workspaceId,workspaceId);
  baselineMs.push(result.baselineMs);candidateMs.push(result.candidateMs);
 }
 const baselineMedian=badgePerfMedian(baselineMs),candidateMedian=badgePerfMedian(candidateMs);
 assert.ok(candidateMedian<=baselineMedian*0.7,'Expected at least 30% lower median signed database work for '+actorName+': '+baselineMedian+' -> '+candidateMedian);
 const foreign=await badgePerfCompare(actor,randomUUID(),true);
 assert.deepEqual(foreign.before,foreign.after);assert.equal(foreign.after.unreadCount,'0');
 console.log('BOARD_FEED_BADGE_CPU_PARITY '+JSON.stringify({actor:actorName,pairedRuns:6,emptyBoards:334,baselineMs,candidateMs,baselineMedian,candidateMedian,foreignDeniedCount:true,exactJson:true}));
}
await assert.rejects(request('/rest/v1/rpc/fixture_badge_perf_compare',{data:{p_workspace_id:workspaceId,p_candidate_first:true}}),e=>e.status===401||e.status===403||e.status===404);
psql("DELETE FROM public.work_board_members WHERE board_id IN (SELECT id FROM public.work_boards WHERE name LIKE "+quote(badgePerfPrefix+" %")+"); DELETE FROM public.work_boards WHERE name LIKE "+quote(badgePerfPrefix+" %")+";");
psql("DROP FUNCTION public.fixture_badge_perf_compare(uuid,boolean); DROP FUNCTION private.fixture_badge_perf_original(uuid); NOTIFY pgrst, 'reload schema';");
console.log('BOARD_FEED_BADGE_CPU_HASH '+sqlValue("SELECT md5(pg_get_functiondef('private.wm_board_feed_badge_v1(uuid)'::regprocedure));"));

const {setItemFeedSubscription}=await import('../frontend/board/collaboration/board-update-feed.js');
const feedBadge=async(api)=>(await api.rpc('wm_board_update_inbox_v2',{p_workspace_id:workspaceId})).feedBadge;
psql("UPDATE public.work_board_items SET created_by="+uuid(signs.owner.id)+",assignee_id="+uuid(signs.viewer.id)+" WHERE id="+uuid(itemId)+";");
await setFeedSubscription(owner,workspaceId,signs.owner.id,boardId,false);
await setFeedSubscription(viewer,workspaceId,signs.viewer.id,boardId,false);
const m9Root=await owner.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'M9 new unread proof'},{retryUnauthorized:false});
const m9OwnerPage=()=>loadInteractiveFeed(owner,workspaceId,signs.owner.id,'subscribed',null,boardId);
const m9ViewerPage=()=>loadInteractiveFeed(viewer,workspaceId,signs.viewer.id,'subscribed',null,boardId);
const m9Before=await m9OwnerPage(),m9ViewerBefore=await m9ViewerPage();
assert.equal(m9Before.boards.find(b=>b.id===boardId).subscribed,false);
assert.equal(m9Before.items.find(r=>r.id===m9Root.id).itemSubscription,true);
assert.equal(m9ViewerBefore.items.find(r=>r.id===m9Root.id).itemSubscription,true);
assert.equal((await feedBadge(owner)).unreadCount,m9Before.feedBadge.unreadCount);
const m9Off=await setItemFeedSubscription(owner,workspaceId,signs.owner.id,boardId,itemId,false);
assert.equal(m9Off.subscribed,false);
assert.ok(BigInt(m9Off.feedBadge.unreadCount)<BigInt(m9Before.feedBadge.unreadCount));
assert.equal((await m9OwnerPage()).items.some(r=>r.itemId===itemId),false);
assert.ok((await loadInteractiveFeed(owner,workspaceId,signs.owner.id,'all',null,boardId)).items.some(r=>r.id===m9Root.id&&!r.itemSubscription));
assert.equal((await m9ViewerPage()).feedBadge.unreadCount,m9ViewerBefore.feedBadge.unreadCount);
await setItemFeedSubscription(owner,workspaceId,signs.owner.id,boardId,itemId,false);
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_item_feed_preferences_v1 WHERE actor_id="+uuid(signs.owner.id)+" AND item_id="+uuid(itemId)+";")),1);
await assert.rejects(setItemFeedSubscription(owner,workspaceId,signs.owner.id,nativeBoard,itemId,true),e=>e.code==='42501');
await assert.rejects(setItemFeedSubscription(owner,workspaceId,signs.owner.id,boardId,randomUUID(),true),e=>e.code==='42501');
const m9On=await setItemFeedSubscription(owner,workspaceId,signs.owner.id,boardId,itemId,true);
assert.equal(m9On.feedBadge.unreadCount,m9Before.feedBadge.unreadCount);
assert.equal((await loadManagedUpdateHistory(owner,boardId,itemId)).itemSubscription,true);
assert.equal((await loadManagedUpdateHistory(viewer,boardId,itemId)).itemSubscription,true);
console.log('BOARD_ITEM_SUBSCRIPTIONS_SQL_PASS '+JSON.stringify({creator:true,assignee:true,override:true,personal:true,replay:true,scopeDenial:true,oneInboxCount:true}));
const m9Browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
async function assertFeedBadge(page,selector,expected){
 const label='Update Feed'+(expected==='0'?'':', '+expected+' unread updates');
 const trigger=page.locator(selector);
 await trigger.waitFor({state:'visible'});
 await page.waitForFunction(({selector,label})=>document.querySelector(selector)?.getAttribute('aria-label')===label,{selector,label},{timeout:30000});
 if(expected==='0')assert.equal(await trigger.locator('.aps-feed-unread-badge').count(),0);
 else assert.equal(await trigger.locator('.aps-feed-unread-badge').textContent(),BigInt(expected)>99n?'99+':expected);
}
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const label='M9 signed '+width+' '+theme;
  const created=await owner.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:label},{retryUnauthorized:false});
  const signed=await openSignedTeamBoard(m9Browser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const trigger=width===1440?'.aps-monday-top-tools [data-aps-board-update-feed]':'.apsm-app-header [data-aps-board-update-feed]';
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
   await assertFeedBadge(page,trigger,(await feedBadge(owner)).unreadCount);
   assert.ok(await page.locator(trigger).evaluate(el=>el.getBoundingClientRect().width>=36));
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');
   await drawer.getByRole('button',{name:'Unfollow item',exact:true}).click();
   await drawer.getByText('Item unfollowed.',{exact:true}).waitFor();
   await assertFeedBadge(page,trigger,(await feedBadge(owner)).unreadCount);
   await drawer.getByRole('button',{name:'Close item updates'}).click();
   await page.locator(trigger).click();
   const feed=page.locator('.bu-feed-overlay'),card=feed.locator('[data-feed-update="'+created.id+'"]');
   await card.getByRole('button',{name:'Follow item',exact:true}).click();
   await card.getByRole('button',{name:'Unfollow item',exact:true}).waitFor();
   await assertFeedBadge(page,trigger,(await feedBadge(owner)).unreadCount);
   assert.equal(calls.filter(x=>x==='wm_board_item_feed_subscription_v1').length,2);
   await card.getByRole('button',{name:'Mark read',exact:true}).click();
   await card.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
   await assertFeedBadge(page,trigger,(await feedBadge(owner)).unreadCount);
   await feed.getByRole('button',{name:'Close Update Feed'}).click();
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   await drawer.getByRole('button',{name:'Unfollow item',exact:true}).waitFor();
   assert.ok(await drawer.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   console.log('BOARD_ITEM_SUBSCRIPTIONS_SIGNED_PASS '+JSON.stringify({width,theme,initialBadge:true,twoWrites:true,reopened:true,readBadge:true,mobileEntry:true}));
  }finally{await signed.context.close();}
 }
 const signed=await openSignedTeamBoard(m9Browser,{apiUrl,anon,account:signs.viewer,boardId,width:390});
 try{
  const {page}=signed;await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
  const drawer=page.locator('.board-updates-drawer');
  await drawer.getByRole('button',{name:'Unfollow item',exact:true}).click();await drawer.getByRole('button',{name:'Follow item',exact:true}).waitFor();
  await drawer.getByRole('button',{name:'Follow item',exact:true}).click();await drawer.getByRole('button',{name:'Unfollow item',exact:true}).waitFor();
  assert.equal(await drawer.getByRole('textbox',{name:'Write an update'}).count(),0);
  console.log('BOARD_ITEM_SUBSCRIPTIONS_VIEWER_PASS '+JSON.stringify({readOnly:true,personalFollowing:true}));
 }finally{await signed.context.close();}
}finally{await m9Browser.close();}

// M10A extends the one existing dispatcher; real signed queue/Storage/reply
// receipts, including an existing parent, actor and exact team selection.
const m10aLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10a.sql'));
psql(await readFile(m10aLedger?'supabase/migrations/'+m10aLedger:'sql/candidates/cp-board-updates-10a.sql','utf8')+"\nNOTIFY pgrst, 'reload schema';");
const m10aComposerLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10a_composer.sql'));
psql(await readFile(m10aComposerLedger?'supabase/migrations/'+m10aComposerLedger:'sql/candidates/cp-board-updates-10a-composer.sql','utf8')+"\nNOTIFY pgrst, 'reload schema';");
psql(await readFile('sql/tests/board-team-composer-parity-disposable.sql','utf8'));
await new Promise(resolve=>setTimeout(resolve,500));
const m10aParent=await owner.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'M10A scheduled reply parent'},{retryUnauthorized:false});
const m10aId=randomUUID(),m10aImg=await stageM7(m10aId,m6bBytes,'scheduled-reply.png','image/png'),m10aFile=await stageM7(m10aId,m7Text,'scheduled-reply.txt','text/plain');
const m10aDraft=imageDraft(m10aImg.id,75);
const m10aRequest={id:m10aId,boardId,itemId,kind:'reply',targetUpdateId:m10aParent.id,body:m10aDraft.plainText,richContent:{version:1,document:m10aDraft.document},recipients:[signs.viewer.id],teamIds:[replyTeam],dueAt:future,attachments:[m10aImg,m10aFile]};
await assert.rejects(schedule(viewer,signs.viewer.id,'create',m10aRequest),e=>e.code==='42501');
await assert.rejects(schedule(owner,signs.owner.id,'create',{...m10aRequest,id:randomUUID(),attachments:[],richContent:null,body:'Invalid parent',targetUpdateId:'9223372036854775807'}),e=>e.code==='42501');
const m10aReceipt=await schedule(owner,signs.owner.id,'create',m10aRequest);
assert.equal(m10aReceipt.status,'pending');
assert.deepEqual(await schedule(owner,signs.owner.id,'create',m10aRequest),m10aReceipt);
assert.deepEqual(m10aReceipt.teamIds,[replyTeam]);
assert.deepEqual(await pendingBoardScheduleFiles(owner,boardId,itemId,m10aId),[]);
assert.ok(!(await loadBoardSchedules(viewer,workspaceId,signs.viewer.id)).items.some(row=>row.id===m10aId));
assert.ok(!(await owner.rpc('wm_board_update_schedule_list_v1',{p_workspace_id:workspaceId})).items.some(row=>row.id===m10aId));
const m10aEdited=imageDraft(m10aImg.id,55);
const m10aEdit=await schedule(owner,signs.owner.id,'edit',{...m10aReceipt,dueAt:later,richContent:{version:1,document:m10aEdited.document}});
assert.deepEqual(m10aEdit.richContent.document,m10aEdited.document);
await assert.rejects(schedule(owner,signs.owner.id,'edit',{...m10aReceipt,dueAt:future}),e=>e.code==='40001');
await assert.rejects(schedule(viewer,signs.viewer.id,'cancel',m10aEdit),e=>e.code==='42501');
const m10aCancelId=randomUUID(),m10aCancelFile=await stageM7(m10aCancelId,m7Text,'cancel-scheduled-reply.txt','text/plain');
const m10aCancel=await schedule(owner,signs.owner.id,'create',{...m10aRequest,id:m10aCancelId,body:'Cancel scheduled reply',richContent:null,attachments:[m10aCancelFile]});
assert.equal((await schedule(owner,signs.owner.id,'cancel',m10aCancel)).status,'cancelled');
assert.equal((await schedule(owner,signs.owner.id,'cancel',m10aCancel)).status,'cancelled');
assert.deepEqual(await pendingBoardScheduleFiles(owner,boardId,itemId,m10aCancelId),[m10aCancelFile.storagePath]);
await request('/storage/v1/object/work-board-files',{token:signs.owner.token,method:'DELETE',data:{prefixes:[m10aCancelFile.storagePath]}});
assert.deepEqual(await pendingBoardScheduleFiles(owner,boardId,itemId,m10aCancelId),[]);
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE request_id="+uuid(m10aId)+";")),0);
psql("BEGIN; UPDATE private.wm_board_update_schedules_v1 SET due_at=clock_timestamp()-interval '1 minute',next_attempt_at=clock_timestamp()-interval '1 minute' WHERE id="+uuid(m10aId)+"; SELECT private.wm_board_updates_dispatch_due_v1(); SELECT private.wm_board_updates_dispatch_due_v1(); COMMIT;");
const m10aPosted=(await loadBoardSchedules(owner,workspaceId,signs.owner.id)).items.find(row=>row.id===m10aId);
assert.equal(m10aPosted.status,'delivered');
assert.equal(m10aPosted.postedUpdateId,m10aParent.id);
assert.ok(m10aPosted.postedReplyId);
const m10aThread=await loadRichReplyThread(viewer,boardId,itemId,m10aParent.id);
assert.equal(m10aThread.scheduledRepliesEnabled,true);
const m10aReply=m10aThread.replies.find(row=>row.id===m10aPosted.postedReplyId);
assert.deepEqual(m10aReply.richContent.document,m10aEdited.document);
assert.deepEqual(m10aReply.teams.map(x=>x.id),[replyTeam]);
assert.equal(m10aReply.mentions.filter(x=>x.id===signs.viewer.id).length,1);
assert.equal(m10aReply.attachments.length,2);
for(const file of [m10aImg,m10aFile]){
 assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE storage_path="+quote(file.storagePath)+" AND reply_id="+uuid(m10aPosted.postedReplyId)+" AND update_id IS NULL;")),1);
 assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+file.storagePath,{token:signs.viewer.token,raw:true})),file.sha256);
}
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE request_id="+uuid(m10aId)+";")),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE request_id="+uuid(m10aCancelId)+";")),0);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(m10aId)+";")),0);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE event_type='item.update_reply_added' AND payload->>'schedule_id'="+quote(m10aId)+";")),1);
const m10aRemovedParent=await owner.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:'M10A disposable removed parent'},{retryUnauthorized:false});
const m10aRemoved=await schedule(owner,signs.owner.id,'create',{...m10aRequest,id:randomUUID(),targetUpdateId:m10aRemovedParent.id,body:'Parent removed before delivery',richContent:null,attachments:[],teamIds:[],recipients:[]});
psql("DELETE FROM public.work_board_item_updates WHERE id="+m10aRemovedParent.id+"; UPDATE private.wm_board_update_schedules_v1 SET due_at=clock_timestamp()-interval '1 minute',next_attempt_at=clock_timestamp()-interval '1 minute' WHERE id="+uuid(m10aRemoved.id)+"; SELECT private.wm_board_updates_dispatch_due_v1();");
const m10aFailed=(await loadBoardSchedules(owner,workspaceId,signs.owner.id)).items.find(row=>row.id===m10aRemoved.id);
assert.equal(m10aFailed.status,'failed');
assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE request_id="+uuid(m10aRemoved.id)+";")),0);
assert.equal((await schedule(owner,signs.owner.id,'cancel',m10aFailed)).status,'cancelled');
console.log('BOARD_SCHEDULED_REPLY_SQL_PASS '+JSON.stringify({exactBytes:true,oneReply:true,oneAudit:true,twoFiles:true,teamDedup:true,viewerDenied:true,privateBeforeDelivery:true,editLayout:true,cancelCleanup:true,legacyListing:true,removedParentFailed:true}));

const m10aBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m10aBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');
   const card=drawer.locator('.bu-card').filter({hasText:'M10A scheduled reply parent'}).first();
   await card.getByLabel('Show replies').click();
   const label='M10A queued '+width+' '+theme;
   await card.getByRole('textbox',{name:'Write a reply'}).fill(label);
   const filename='reply-'+width+'-'+theme+'.txt';
   await card.getByLabel('Choose update attachments').setInputFiles({name:filename,mimeType:'text/plain',buffer:m7Text});
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
   await card.getByRole('button',{name:'Schedule reply',exact:true}).click();
   await card.getByRole('group',{name:'Schedule reply'}).getByRole('button',{name:'Schedule reply',exact:true}).click();
   await card.getByText('Reply scheduled.',{exact:true}).waitFor();
   assert.equal(calls.filter(x=>x==='wm_board_update_reply_schedule_v1').length,1);
   await drawer.getByRole('button',{name:'Scheduled & reminders'}).click();
   const row=drawer.locator('.bu-schedule-list > ul > li').filter({hasText:label}).first();
   await row.waitFor();assert.match(await row.innerText(),/Scheduled reply/);
   const downloadEvent=page.waitForEvent('download');await row.getByRole('button',{name:'Download '+filename}).click();
   assert.equal(digest(await readFile(await (await downloadEvent).path())),digest(m7Text));
   await row.getByRole('button',{name:'Edit schedule'}).click();
   // This reply was scheduled from the plain composer, so the persisted
   // schedule initially uses a textarea. Explicitly exercise conversion to
   // the rich reply editor before editing; retain its uploaded attachment.
   const form=row.getByRole('form',{name:'Edit scheduled action'});
   try {
    await form.waitFor({timeout:5000});
    await form.locator('textarea').waitFor({timeout:5000});
    assert.equal(await form.locator('textarea').inputValue(),label);
    await form.getByRole('button',{name:'Format scheduled reply',exact:true}).click();
    const richReply=form.getByRole('textbox',{name:'Write a formatted reply',exact:true});
    await richReply.waitFor({timeout:5000});
    assert.equal((await richReply.innerText()).trim(),label);
    await richReply.fill(label+' edited');
   } catch(error) {
    console.log('BOARD_SCHEDULED_REPLY_EDIT_DIAGNOSTIC '+JSON.stringify(await drawer.evaluate(el=>[...el.querySelectorAll('.bu-schedule-form')].map(form=>({text:form.innerText,fields:[...form.querySelectorAll('textarea,[contenteditable=true],input')].map(field=>({tag:field.tagName,label:field.getAttribute('aria-label'),value:field.value??field.textContent}))})))));
    throw error;
   }
   await row.getByRole('button',{name:'Save schedule'}).click();
   const edited=drawer.locator('.bu-schedule-list > ul > li').filter({hasText:label+' edited'}).first();
   await edited.getByRole('button',{name:'Edit schedule'}).waitFor();
   const editedDownload=page.waitForEvent('download');
   await edited.getByRole('button',{name:'Download '+filename}).click();
   assert.equal(digest(await readFile(await (await editedDownload).path())),digest(m7Text));
   await edited.getByRole('button',{name:'Cancel schedule'}).click();
   await drawer.getByText('Schedule cancelled.',{exact:true}).waitFor();
   assert.equal(calls.filter(x=>x==='wm_board_update_reply_schedule_v1').length,3);
   assert.equal(Number(sqlValue("SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE body="+quote(label+' edited')+";")),0);
   assert.ok(await drawer.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   console.log('BOARD_SCHEDULED_REPLY_BROWSER_PASS '+JSON.stringify({width,theme,oneCreate:true,oneEdit:true,oneCancel:true,byteExact:true,notDelivered:true}));
  }finally{await signed.context.close();}
 }
 const signed=await openSignedTeamBoard(m10aBrowser,{apiUrl,anon,account:signs.owner,boardId,width:390});
 try{
  const {page}=signed;
  await page.locator('.apsm-app-header [data-aps-board-update-feed]').click();
  const feed=page.locator('.bu-feed-overlay'),card=feed.locator('[data-feed-update="'+m10aParent.id+'"]');
  await card.getByRole('button',{name:'Show replies'}).click();
  await card.getByRole('textbox',{name:'Write a reply'}).fill('M10A Feed scheduled reply');
  const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
  await card.getByRole('button',{name:'Schedule reply',exact:true}).click();
  await card.getByRole('group',{name:'Schedule reply'}).getByRole('button',{name:'Schedule reply',exact:true}).click();
  await card.getByText('Reply scheduled.',{exact:true}).waitFor();
  assert.equal(calls.filter(x=>x==='wm_board_update_reply_schedule_v1').length,1);
  await feed.getByRole('button',{name:'Scheduled & reminders'}).click();
  const row=feed.locator('.bu-schedule-list li').filter({hasText:'M10A Feed scheduled reply'}).first();
  await row.getByRole('button',{name:'Cancel schedule'}).click();
  await feed.getByText('Schedule cancelled.',{exact:true}).waitFor();
  assert.equal(calls.filter(x=>x==='wm_board_update_reply_schedule_v1').length,2);
  console.log('BOARD_SCHEDULED_REPLY_FEED_PASS '+JSON.stringify({oneCreate:true,oneCancel:true,parent:true}));
 }finally{await signed.context.close();}
}finally{await m10aBrowser.close();}

// M10B: actual signed standalone attachments, minimal item-only workspace read,
// exact replay and byte integrity, and filter/Excel/ZIP browser acceptance.
const m10bLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10b.sql'));
psql(await readFile(m10bLedger?'supabase/migrations/'+m10bLedger:'sql/candidates/cp-board-updates-10b.sql','utf8')+"\nNOTIFY pgrst, 'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const {loadItemWorkspace,registerItemWorkspaceFiles}=await import('../frontend/board/collaboration/board-item-workspace.js');
const {unzipSync,strFromU8}=await import('fflate');
const m10bRequest=randomUUID(),m10bBytes=Buffer.from('Standalone file exact bytes — M10B','utf8');
const m10bPath=boardId+'/'+itemId+'/update-'+m10bRequest+'-'+randomUUID();
const m10bFile={storagePath:m10bPath,fileName:'m10b-standalone-proof.txt',mimeType:'text/plain',sizeBytes:m10bBytes.length,sha256:digest(m10bBytes)};
await request('/storage/v1/object/work-board-files/'+m10bPath,{token:signs.owner.token,data:m10bBytes,headers:{'Content-Type':'text/plain','x-upsert':'false'}});
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+m10bPath,{token:signs.owner.token,raw:true})),m10bFile.sha256);
const m10bUpdatesBefore=Number(sqlValue('SELECT count(*) FROM public.work_board_item_updates;'));
await assert.rejects(registerItemWorkspaceFiles(viewer,boardId,itemId,m10bRequest,[m10bFile]),e=>e.code==='42501');
const m10bReceipt=await registerItemWorkspaceFiles(owner,boardId,itemId,m10bRequest,[m10bFile]);
assert.deepEqual(await registerItemWorkspaceFiles(owner,boardId,itemId,m10bRequest,[m10bFile]),m10bReceipt);
await assert.rejects(registerItemWorkspaceFiles(owner,boardId,itemId,m10bRequest,[{...m10bFile,fileName:'changed.txt'}]),e=>e.code==='40001');
assert.equal(Number(sqlValue('SELECT count(*) FROM public.work_board_item_updates;')),m10bUpdatesBefore);
assert.equal(Number(sqlValue('SELECT count(*) FROM public.work_board_item_files WHERE storage_path='+quote(m10bPath)+' AND update_id IS NULL AND reply_id IS NULL;')),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE event_type='item.file_added' AND payload->>'file_id'="+quote(m10bReceipt[0].id)+';')),1);
assert.deepEqual(await pendingBoardUpdateFiles(owner,boardId,itemId,m10bRequest),[]);
const ownerWorkspace=await loadItemWorkspace(owner,boardId,itemId),viewerWorkspace=await loadItemWorkspace(viewer,boardId,itemId);
assert.equal(ownerWorkspace.canAttach,true);assert.equal(viewerWorkspace.canAttach,false);
assert.equal(viewerWorkspace.files.find(row=>row.id===m10bReceipt[0].id).sha256,m10bFile.sha256);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+m10bPath,{token:signs.viewer.token,raw:true})),m10bFile.sha256);
await assert.rejects(loadItemWorkspace(viewer,nativeBoard,itemId),e=>e.code==='42501');
psql("INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload) VALUES ("+uuid(boardId)+","+uuid(signs.owner.id)+",'item.cell_updated','M10B audited cell change','item',"+quote(itemId)+",'{\"column_name\":\"Status\"}');");
const m10bActivity=(await loadItemWorkspace(viewer,boardId,itemId)).activity.find(event=>event.message==='M10B audited cell change');
assert.equal(m10bActivity.columnName,'Status');assert.equal(m10bActivity.actorId,signs.owner.id);
assert.ok(!JSON.stringify(viewerWorkspace).includes(signs.owner.email));
console.log('BOARD_FILES_ACTIVITY_M10B_SQL_PASS '+JSON.stringify({directItemFile:true,exactBytes:true,oneAudit:true,replay:true,noUpdateCreated:true,viewerReadOnly:true,scopeDenied:true,registeredHash:true}));
const m10bBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m10bBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer');await drawer.getByRole('button',{name:'Files',exact:true}).click();
   const search=drawer.getByRole('searchbox',{name:'Search files'});
   await drawer.getByRole('button',{name:/^(Attach files|Add file)$/}).waitFor();
   const filename='m10b-'+width+'-'+theme+'.txt',body=Buffer.from('M10B '+width+' '+theme);
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
   await drawer.getByLabel('Choose item files',{exact:true}).setInputFiles({name:filename,mimeType:'text/plain',buffer:body});
   await drawer.getByRole('button',{name:'Upload files',exact:true}).click();
   await drawer.getByText('Files uploaded and verified.',{exact:true}).waitFor();
   await search.fill(filename);
   await drawer.getByRole('button',{name:'Preview '+filename,exact:true}).click();
   await drawer.getByText(body.toString(),{exact:true}).waitFor();
   await drawer.getByRole('button',{name:'Close preview'}).click();
   await drawer.getByRole('button',{name:'List view',exact:true}).click();
   await drawer.getByRole('button',{name:'Grid view',exact:true}).click();
   const zipDownload=page.waitForEvent('download');await drawer.getByRole('button',{name:'Download all as ZIP'}).click();
   const zip=unzipSync(new Uint8Array(await readFile(await (await zipDownload).path())));
   assert.deepEqual(Buffer.from(zip[filename]),body);
   await drawer.getByRole('button',{name:'Activity Log',exact:true}).click();
   await drawer.getByLabel('Event',{exact:true}).selectOption('item.cell_updated');
   await drawer.getByRole('searchbox',{name:'Search activity'}).fill('M10B audited cell change');
   await drawer.getByText('M10B audited cell change',{exact:true}).waitFor();
   const xlsxDownload=page.waitForEvent('download');await drawer.getByRole('button',{name:'Export to Excel'}).click();
   const workbook=unzipSync(new Uint8Array(await readFile(await (await xlsxDownload).path())));
   assert.match(strFromU8(workbook['xl/worksheets/sheet1.xml']),/M10B audited cell change/);
   assert.doesNotMatch(strFromU8(workbook['xl/worksheets/sheet1.xml']),/File attached/);
   assert.equal(calls.filter(x=>x==='wm_board_item_upload_files_v1').length,1);
   assert.equal(calls.filter(x=>x==='wm_board_item_workspace_v2').length,3,'Upload refresh, preview and ZIP each require one fresh item metadata read');
   assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE file_name="+quote(filename)+" AND update_id IS NULL AND reply_id IS NULL;")),1);
   assert.ok(await drawer.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
   console.log('BOARD_FILES_ACTIVITY_M10B_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,oneWrite:true,byteExact:true,excel:true,noFanout:true}));
  }finally{await signed.context.close();}
 }
 const signed=await openSignedTeamBoard(m10bBrowser,{apiUrl,anon,account:signs.viewer,boardId,width:390});
 try{const {page}=signed;await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();const drawer=page.locator('.board-updates-drawer');
  await drawer.getByRole('button',{name:'Files',exact:true}).click();await drawer.getByRole('searchbox',{name:'Search files'}).fill(m10bFile.fileName);
  await drawer.getByRole('button',{name:'Download '+m10bFile.fileName,exact:true}).waitFor();
  assert.equal(await drawer.getByRole('button',{name:/^(Attach files|Add file)$/}).count(),0);
  const download=page.waitForEvent('download');await drawer.getByRole('button',{name:'Download '+m10bFile.fileName}).click();
  assert.equal(digest(await readFile(await (await download).path())),m10bFile.sha256);
  console.log('BOARD_FILES_ACTIVITY_M10B_VIEWER_PASS '+JSON.stringify({readOnly:true,byteExact:true}));
 }finally{await signed.context.close();}
}finally{await m10bBrowser.close();}

// M10B.1: replay exact registered validators and the candidate audit-only
// writer adjustments in the same signed disposable schema. Existing events
// are untouched; direct, CAS, full-item and atomic bulk writes reuse their RPCs.
const m10b1Capture=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10b1_capture.sql'));
const m10b1Projection=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10b1_projection.sql'));
const typeSource=await readFile('supabase/migrations/20261224150000_board_people_all_employees.sql','utf8');
const ruleSource=await readFile('supabase/migrations/20261223230500_board_column_validation_enforcement.sql','utf8');
function definitionFrom(source,start,tag){const from=source.indexOf(start),to=source.indexOf(tag+';',from+start.length);assert.ok(from>=0&&to>from);return source.slice(from,to+tag.length+1);}
const typeDef=definitionFrom(typeSource,'CREATE OR REPLACE FUNCTION public.work_board_validate_column_type(','$function$');
const rulesDef=definitionFrom(ruleSource,'create or replace function public.work_board_validate_column_value(','$fn$');
const beforeHistory=sqlValue("SELECT md5(coalesce(string_agg(id::text||':'||payload::text,',' ORDER BY id),'')) FROM public.work_board_events;");
// Test-only schema support for the registered bulk function's already-existing
// active-session check and status-column ordering. No change to fixture roles.
psql("ALTER TABLE public.work_board_columns ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0;\n"+
 "CREATE OR REPLACE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$ SELECT auth.uid() IS NOT NULL AND public.current_workspace_id(auth.uid()) IS NOT NULL $$;\n"+
 typeDef+'\n'+rulesDef+'\n'+
 await readFile(m10b1Capture?'supabase/migrations/'+m10b1Capture:'sql/candidates/cp-board-updates-10b1-capture.sql','utf8')+'\n'+
 await readFile(m10b1Projection?'supabase/migrations/'+m10b1Projection:'sql/candidates/cp-board-updates-10b1-projection.sql','utf8')+'\n'+
 "REVOKE ALL ON FUNCTION public.wm_set_board_cell(uuid,uuid,jsonb),public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb),public.wm_update_board_item(uuid,text,text,uuid,date,text),public.wm_board_bulk_mutate(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;\n"+
 "GRANT EXECUTE ON FUNCTION public.wm_set_board_cell(uuid,uuid,jsonb),public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb),public.wm_update_board_item(uuid,text,text,uuid,date,text),public.wm_board_bulk_mutate(uuid,text,jsonb) TO authenticated; NOTIFY pgrst,'reload schema';");
assert.equal(sqlValue("SELECT md5(coalesce(string_agg(id::text||':'||payload::text,',' ORDER BY id),'')) FROM public.work_board_events;"),beforeHistory);
await new Promise(resolve=>setTimeout(resolve,500));
const expectedHistoryGroup=sqlValue('SELECT title FROM public.work_board_groups WHERE id='+uuid(groupId)+';');
const historyItem=randomUUID(),otherHistoryItem=randomUUID(),textCol=randomUUID(),checkCol=randomUUID(),numCol=randomUUID(),dropCol=randomUUID(),timeCol=randomUUID(),statusCol=randomUUID();
psql(["INSERT INTO public.work_board_items(id,board_id,group_id,title,status,notes) VALUES ("+uuid(historyItem)+","+uuid(boardId)+","+uuid(groupId)+",'Historical fixture','todo','original notes'),("+uuid(otherHistoryItem)+","+uuid(boardId)+","+uuid(groupId)+",'Other history fixture','done','other notes');",
 ...[[textCol,'text','Notes test','{}'],[checkCol,'checkbox','Flag test','{}'],[numCol,'number','Precision test','{}'],[dropCol,'dropdown','Labels test','{"options":[{"id":"alpha","label":"Alpha"},{"id":"beta","label":"Beta"}]}'],[timeCol,'timeline','Timeline test','{}'],[statusCol,'status','Status','{"labels":[{"id":"todo","name":"To do","active":true},{"id":"done","name":"Done","active":true}]}']].map(([id,type,label,config])=>"INSERT INTO public.work_board_columns(id,board_id,name,data_type,system_key,column_key,config) VALUES ("+uuid(id)+","+uuid(boardId)+","+quote(label)+","+quote(type)+","+(id===statusCol?"'status'":"NULL")+","+quote('m10b1:'+id)+","+quote(config)+"::jsonb);"),
 ...[[textCol,'"Original value"'],[checkCol,'false'],[numCol,'9007199254740993'],[dropCol,'["alpha"]'],[timeCol,'{"start":"2026-12-01","end":"2026-12-02"}']].map(([id,value])=>"INSERT INTO public.work_board_item_values(item_id,column_id,value) VALUES("+uuid(historyItem)+","+uuid(id)+","+quote(value)+"::jsonb);"),
 "INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload) VALUES ("+uuid(boardId)+","+uuid(signs.owner.id)+",'item.cell_updated','Historical metadata only','item',"+quote(historyItem)+",'{\"column_name\":\"Notes test\"}'),("+uuid(boardId)+","+uuid(signs.owner.id)+",'item.cell_updated','Previously recorded pair','item',"+quote(historyItem)+",'{\"column_name\":\"Precision test\",\"activity_change\":{\"before\":null,\"after\":1.12345678901234567890123456789}}'),("+uuid(boardId)+","+uuid(signs.owner.id)+",'item.cell_updated','Partial historical payload','item',"+quote(historyItem)+",'{\"column_name\":\"Notes test\",\"activity_change\":{\"after\":\"one side only\"}}'),("+uuid(boardId)+","+uuid(signs.owner.id)+",'items.bulk_status','Legacy bulk action','board',"+quote(boardId)+",jsonb_build_object('item_ids',jsonb_build_array("+quote(historyItem)+")));"
].join('\n'));
const historyStart=Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE board_id="+uuid(boardId)+";"));
const casCell=(actor,column,value,expected)=>actor.rpc('wm_set_board_cell_if_current',{p_item_id:historyItem,p_column_id:column,p_value:value,p_expected_value:expected},{retryUnauthorized:false});
await casCell(owner,null,'  Changed title  ','Historical fixture');
await assert.rejects(casCell(owner,null,'stale','Historical fixture'),e=>e.code==='PT409');
await assert.rejects(casCell(viewer,null,'Forbidden','Changed title'),e=>e.code==='42501');
await casCell(owner,textCol,'  Normalized text  ','Original value');
await casCell(owner,checkCol,null,false);
await casCell(owner,dropCol,['Beta','Beta'],['alpha']);
await casCell(owner,timeCol,{start:'2026-12-03',end:'2026-12-05'},{start:'2026-12-01',end:'2026-12-02'});
await owner.rpc('wm_set_board_cell',{p_item_id:historyItem,p_column_id:numCol,p_value:3.25},{retryUnauthorized:false});
await owner.rpc('wm_update_board_item',{p_item_id:historyItem,p_title:'Changed title',p_status:'todo',p_assignee_id:signs.viewer.id,p_due_date:'2026-12-31',p_notes:'new notes'},{retryUnauthorized:false});
const statusRows=[historyItem,otherHistoryItem].map(id=>({id,expected_updated_at:sqlValue("SELECT updated_at::text FROM public.work_board_items WHERE id="+uuid(id)+";"),status:'done'}));
const bulkHistory=await owner.rpc('wm_board_bulk_mutate',{p_board_id:boardId,p_action:'status',p_rows:statusRows},{retryUnauthorized:false});
assert.equal(bulkHistory.applied,2);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE board_id="+uuid(boardId)+";"))-historyStart,8,'Six cell writes, one item edit, one atomic bulk audit only');
const history=await loadItemWorkspace(viewer,boardId,historyItem);
const changedTitle=history.activity.find(event=>event.change?.after==='Changed title');
assert.deepEqual({before:changedTitle.change.before,after:changedTitle.change.after},{before:'Historical fixture',after:'Changed title'});
assert.equal(changedTitle.groupName,expectedHistoryGroup);
assert.equal(history.activity.find(event=>event.change?.after==='Normalized text').change.before,'Original value');
const checkboxHistory=history.activity.find(event=>event.columnName==='Flag test');assert.equal(checkboxHistory.change.before,false);assert.equal(checkboxHistory.change.after,null);
const dropdownHistory=history.activity.find(event=>event.columnName==='Labels test');assert.deepEqual(dropdownHistory.change.after,['beta']);assert.deepEqual(dropdownHistory.change.before,['alpha']);
const timelineHistory=history.activity.find(event=>event.columnName==='Timeline test');assert.deepEqual(timelineHistory.change.after,{start:'2026-12-03',end:'2026-12-05'});
const precisionHistory=history.activity.find(event=>event.columnName==='Precision test'&&event.change?.after===3.25);assert.equal(precisionHistory.change.beforeJson,'9007199254740993');
const fullHistory=history.activity.find(event=>event.eventType==='item.updated');assert.equal(fullHistory.change.before.Notes,'original notes');assert.equal(fullHistory.change.after.Notes,'new notes');assert.equal(Object.hasOwn(fullHistory.change.after,'Item'),false);
const statusHistory=history.activity.find(event=>event.message==='Bulk status action recorded'&&event.change);assert.deepEqual({before:statusHistory.change.before,after:statusHistory.change.after},{before:'todo',after:'done'});
const otherHistory=await loadItemWorkspace(viewer,boardId,otherHistoryItem);const otherBulk=otherHistory.activity.find(event=>event.message==='Bulk status action recorded');assert.equal(otherBulk.id,statusHistory.id);assert.equal(otherBulk.change.before,'done');assert.equal(otherBulk.change.after,'done');
assert.equal(history.activity.find(event=>event.message==='Historical metadata only').change,undefined);
assert.equal(history.activity.find(event=>event.message==='Partial historical payload').change,undefined);
assert.equal(history.activity.find(event=>event.message==='Previously recorded pair').change.afterJson,'1.12345678901234567890123456789');
assert.equal(history.activity.filter(event=>event.message==='Bulk status action recorded'&&!event.change).length,1);
assert.ok(!JSON.stringify(history).includes(otherHistoryItem));
await assert.rejects(loadItemWorkspace(viewer,nativeBoard,historyItem),e=>e.code==='42501');
assert.equal(sqlValue("SELECT has_function_privilege('anon','public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb)','EXECUTE');"),'f');
console.log('BOARD_ACTIVITY_HISTORY_SQL_PASS '+JSON.stringify({historyUnchanged:true,normalizedValues:true,nullVsFalse:true,exactCanonicalNumber:true,legacyMissing:true,partialMissing:true,bulkOneAudit:true,fullItemChangedOnly:true,viewerReadOnly:true,conflictsNoAudit:true,scopeIsolated:true}));
const historyBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(historyBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
   await page.locator('[data-action="board-item-detail"][data-id="'+historyItem+'"]').click();
   const drawer=page.locator('.board-updates-drawer');await drawer.getByRole('button',{name:'Activity Log',exact:true}).click();
   const event=drawer.getByLabel('Event',{exact:true});await event.waitFor();
   await event.selectOption('item.cell_updated');await drawer.getByRole('searchbox',{name:'Search activity'}).fill('Precision test');
   const content=drawer.locator('.bu-activity-list li').filter({hasText:'Item column updated'});await content.getByRole('group',{name:'Recorded value change'}).waitFor();
   assert.match(await content.locator('code').first().textContent(),/9007199254740993/);
   await drawer.getByRole('searchbox',{name:'Search activity'}).fill('Historical metadata only');await drawer.getByText('Previous/new value not recorded',{exact:true}).waitFor();
   assert.match(await drawer.getByLabel('Event',{exact:true}).locator('option:checked').textContent(),/\(1\)/);
   const historyDownload=page.waitForEvent('download');await drawer.getByRole('button',{name:'Export to Excel'}).click();
   const xml=strFromU8(unzipSync(new Uint8Array(await readFile(await (await historyDownload).path())))['xl/worksheets/sheet1.xml']);
   assert.match(xml,/Not recorded/);assert.doesNotMatch(xml,/9007199254740993/);
   assert.equal(calls.filter(x=>x==='wm_board_item_workspace_v2').length,1,'No per-filter or per-event network requests');
   assert.ok(await drawer.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
   console.log('BOARD_ACTIVITY_HISTORY_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,exactCanonical:true,unrecorded:true,countedFilter:true,excelMissing:true,oneRead:true}));
  }finally{await signed.context.close();}
 }
}finally{await historyBrowser.close();}

// M10C core: file-only comments, exact immutable bytes, image points and
// ordinary signed Board access. Test users and Storage remain disposable.
const fileCommentsLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10c.sql'));
psql(await readFile(fileCommentsLedger?'supabase/migrations/'+fileCommentsLedger:'sql/candidates/cp-board-updates-10c.sql','utf8')+"\nNOTIFY pgrst,'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const {loadFileComments,mutateFileComment}=await import('../frontend/board/collaboration/board-file-comments.js');
const annotationImage=await readFile('frontend/tests/fixtures/board-file-comments/qa.png'),annotationRequest=randomUUID(),annotationPath=boardId+'/'+itemId+'/update-'+annotationRequest+'-'+randomUUID();
const annotationFile={storagePath:annotationPath,fileName:'m10c-qa-annotation.png',mimeType:'image/png',sizeBytes:annotationImage.length,sha256:digest(annotationImage)};
await request('/storage/v1/object/work-board-files/'+annotationPath,{token:signs.owner.token,data:annotationImage,headers:{'Content-Type':'image/png','x-upsert':'false'}});
const annotationId=(await registerItemWorkspaceFiles(owner,boardId,itemId,annotationRequest,[annotationFile]))[0].id;
const readAnnotation=(actor)=>loadFileComments(actor,boardId,itemId,annotationId);
const actAnnotation=(actor,id,action,data)=>mutateFileComment(actor,boardId,itemId,annotationId,id,action,data);
assert.equal((await readAnnotation(viewer)).canComment,false);assert.equal((await readAnnotation(owner)).comments.length,0);
const filePin=randomUUID(),pinData={body:'Reference pin QA',x:.735,y:.22};let annotationState=await actAnnotation(owner,filePin,'post',pinData);
assert.equal(annotationState.comments.length,1);assert.equal(annotationState.comments[0].pin,1);assert.equal(annotationState.comments[0].x,.735);
assert.deepEqual(await actAnnotation(owner,filePin,'post',pinData),annotationState);
await assert.rejects(actAnnotation(owner,filePin,'post',{...pinData,body:'changed content'}),e=>e.code==='40001');
await assert.rejects(actAnnotation(owner,randomUUID(),'post',{body:'Invalid point',x:1.2,y:.5}),e=>e.code==='22023');
await assert.rejects(mutateFileComment(owner,boardId,itemId,m10bReceipt[0].id,randomUUID(),'post',pinData),e=>e.code==='22023');
const fileReply=randomUUID();await actAnnotation(owner,fileReply,'reply',{id:filePin,body:'Signed reply QA'});
await actAnnotation(owner,randomUUID(),'like',{id:filePin,desired:true});
annotationState=await actAnnotation(owner,randomUUID(),'resolve',{id:filePin,desired:true});assert.equal(annotationState.comments.find(c=>c.id===filePin).resolved,true);
annotationState=await readAnnotation(viewer);assert.equal(annotationState.comments.find(c=>c.id===filePin).resolved,true);assert.equal(annotationState.comments.find(c=>c.id===filePin).likes,1);assert.equal(annotationState.comments.find(c=>c.id===fileReply).parentId,filePin);
await actAnnotation(owner,randomUUID(),'resolve',{id:filePin,desired:false});await actAnnotation(owner,randomUUID(),'edit',{id:filePin,body:'Edited reference pin',revision:1});
await assert.rejects(actAnnotation(owner,randomUUID(),'edit',{id:filePin,body:'stale',revision:1}),e=>e.code==='40001');
await assert.rejects(actAnnotation(viewer,randomUUID(),'post',pinData),e=>e.code==='42501');
await assert.rejects(loadFileComments(owner,boardId,otherHistoryItem,annotationId),e=>e.code==='42501');
assert.equal(sqlValue("SELECT has_table_privilege('authenticated','private.wm_board_file_comments_v1','SELECT');"),'f');
assert.equal(sqlValue("SELECT has_function_privilege('anon','public.wm_board_file_comments_read_v1(uuid,uuid,uuid)','EXECUTE');"),'f');
annotationState=await actAnnotation(owner,randomUUID(),'delete',{id:filePin,revision:2});assert.equal(annotationState.comments.length,0);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+annotationPath,{token:signs.viewer.token,raw:true})),annotationFile.sha256);
console.log('BOARD_FILE_COMMENTS_SIGNED_SQL_PASS '+JSON.stringify({exactBytes:true,pin:true,reply:true,like:true,resolve:true,reopen:true,edit:true,delete:true,replay:true,conflict:true,viewerReadOnly:true,scopeDenied:true,privateTableDenied:true}));
const fileCommentBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(fileCommentBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();const drawer=page.locator('.board-updates-drawer');await drawer.getByRole('button',{name:'Files',exact:true}).click();await drawer.getByRole('searchbox',{name:'Search files'}).fill(annotationFile.fileName);
   await drawer.getByRole('button',{name:'Preview '+annotationFile.fileName,exact:true}).click();const modal=drawer.getByRole('dialog',{name:'File preview'});const button=modal.getByRole('button',{name:'Comment',exact:true});await button.waitFor();
   await button.click();const newBody='M10C signed '+width+' '+theme;await modal.getByRole('textbox',{name:'Write image annotation'}).fill(newBody);const mutationResponse=page.waitForResponse(response=>response.url().includes('/rest/v1/rpc/wm_board_file_comment_mutate_v1')&&response.request().method()==='POST');
   await modal.getByRole('button',{name:'Update',exact:true}).click();assert.ok((await mutationResponse).ok(),'Signed file comment mutation must succeed');
   // Wait for the persisted comment card, not the controlled draft textarea, which can already contain the same text before the network request.
   const savedComment=modal.locator('.bu-file-comment-list .bu-file-comment-content p').filter({hasText:newBody});await savedComment.waitFor();assert.equal(await savedComment.count(),1);assert.equal(await savedComment.textContent(),newBody);
   assert.equal(calls.filter(n=>n==='wm_board_file_comment_mutate_v1').length,1,'Exactly one signed file comment mutation');assert.equal(calls.filter(n=>n==='wm_board_file_comments_read_v1').length,1,'Exactly one signed read on initial preview');
   assert.equal((await readAnnotation(owner)).comments.filter(c=>c.body===newBody&&c.parentId===null).length,1,'Signed backend must persist exactly one root comment');
   await modal.getByRole('button',{name:'Close preview'}).click();await drawer.getByRole('button',{name:'Preview '+annotationFile.fileName,exact:true}).click();await savedComment.waitFor();assert.equal(await savedComment.count(),1);
   assert.equal(calls.filter(n=>n==='wm_board_file_comments_read_v1').length,2);assert.ok(await modal.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;}));
   console.log('BOARD_FILE_COMMENTS_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,oneWrite:true,oneReadPerPreview:true,restored:true}));
  }finally{await signed.context.close();}
 }
 const signed=await openSignedTeamBoard(fileCommentBrowser,{apiUrl,anon,account:signs.viewer,boardId,width:390});
 try{const {page}=signed;await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();const drawer=page.locator('.board-updates-drawer');await drawer.getByRole('button',{name:'Files',exact:true}).click();await drawer.getByRole('searchbox',{name:'Search files'}).fill(annotationFile.fileName);await drawer.getByRole('button',{name:'Preview '+annotationFile.fileName,exact:true}).click();const modal=drawer.getByRole('dialog',{name:'File preview'});await modal.getByText('M10C signed 390 dark',{exact:true}).waitFor();assert.equal(await modal.getByRole('textbox',{name:'Write a file comment'}).count(),0);assert.equal(await modal.getByRole('button',{name:'Comment',exact:true}).isEnabled(),false);console.log('BOARD_FILE_COMMENTS_SIGNED_VIEWER_PASS');}finally{await signed.context.close();}
}finally{await fileCommentBrowser.close();}

// M10C.2: one canonical update/reply visible in both the file thread and the
// item timeline. Use only this disposable signed owner/viewer/Storage fixture.
const richFileCommentsLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10c2.sql'));
psql(await readFile(richFileCommentsLedger?'supabase/migrations/'+richFileCommentsLedger:'sql/candidates/cp-board-updates-10c2.sql','utf8')+"\nNOTIFY pgrst,'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const {loadRichFileComments,mutateRichFileComment}=await import('../frontend/board/collaboration/board-file-comments.js');
const richFileRead=actor=>loadRichFileComments(actor,boardId,itemId,annotationId);
const richFileAct=(actor,id,action,data)=>mutateRichFileComment(actor,boardId,itemId,annotationId,id,action,data);
const rootRequest10c2=randomUUID(),richText10c2='M10C2 canonical bold QA';
const richDoc10c2=(text,mark)=>({version:1,document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text,marks:[{type:mark}]}]}]}});
const attachBody10c2=Buffer.from('Synthetic signed M10C2 attachment bytes');
const attachPath10c2=boardId+'/'+itemId+'/update-'+rootRequest10c2+'-'+randomUUID();
const attach10c2={storagePath:attachPath10c2,fileName:'m10c2-rich-qa.txt',mimeType:'text/plain',sizeBytes:attachBody10c2.length,sha256:digest(attachBody10c2)};
await request('/storage/v1/object/work-board-files/'+attachPath10c2,{token:signs.owner.token,data:attachBody10c2,headers:{'Content-Type':'text/plain','x-upsert':'false'}});
const richData10c2={body:richText10c2,x:.2,y:.3,richContent:richDoc10c2(richText10c2,'bold'),files:[attach10c2],mentions:[signs.viewer.id]};
let rf=await richFileAct(owner,rootRequest10c2,'post',richData10c2);assert.equal(rf.richEnabled,true);
let rr=rf.comments.find(c=>c.id===rootRequest10c2);assert.ok(rr?.updateId);const canonical10c2=rr.updateId;
assert.deepEqual(rr.richContent,richData10c2.richContent);assert.equal(rr.mentions[0].id,signs.viewer.id);assert.equal(rr.attachments.length,1);
assert.deepEqual(await richFileAct(owner,rootRequest10c2,'post',richData10c2),rf);
await assert.rejects(richFileAct(owner,rootRequest10c2,'post',{...richData10c2,x:.22}),e=>e.code==='40001');
await assert.rejects(richFileAct(viewer,randomUUID(),'post',richData10c2),e=>e.code==='42501');
assert.equal(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(rootRequest10c2)+";"),'1');
assert.equal(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE storage_path="+quote(attachPath10c2)+";"),'1');
assert.equal(sqlValue("SELECT count(*) FROM private.wm_board_update_mentions_v1 WHERE update_id="+canonical10c2+" AND recipient_id="+uuid(signs.viewer.id)+";"),'1');
const notification10c2=sqlValue("SELECT id FROM private.wm_board_update_mentions_v1 WHERE update_id="+canonical10c2+" AND recipient_id="+uuid(signs.viewer.id)+";");
const notificationTarget10c2=await request('/rest/v1/rpc/wm_board_update_mention_target_v2',{token:signs.viewer.token,data:{p_board_id:boardId,p_item_id:itemId,p_update_id:canonical10c2,p_notification_id:notification10c2}});assert.deepEqual(notificationTarget10c2.fileAnnotation,{fileId:annotationId,commentId:rootRequest10c2,fileName:annotationFile.fileName});
const normalPage10c2=await request('/rest/v1/rpc/wm_board_item_updates_page_v6',{token:signs.viewer.token,data:{p_board_id:boardId,p_item_id:itemId,p_before_at:null,p_before_id:null,p_saved_only:false}});
assert.equal(normalPage10c2.updates.filter(u=>u.id===canonical10c2).length,1);assert.deepEqual(normalPage10c2.updates.find(u=>u.id===canonical10c2).richContent,richData10c2.richContent);assert.equal(normalPage10c2.updates.find(u=>u.id===canonical10c2).fileAnnotation.commentId,rootRequest10c2);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+attachPath10c2,{token:signs.viewer.token,raw:true})),attach10c2.sha256);
const replyRequest10c2=randomUUID(),replyText10c2='M10C2 italic QA reply';
const replyData10c2={id:rootRequest10c2,body:replyText10c2,richContent:richDoc10c2(replyText10c2,'italic'),files:[],mentions:[signs.viewer.id]};
rf=await richFileAct(owner,replyRequest10c2,'reply',replyData10c2);const linkedReply10c2=rf.comments.find(c=>c.body===replyText10c2);assert.equal(linkedReply10c2.parentId,rootRequest10c2);assert.deepEqual(linkedReply10c2.richContent,replyData10c2.richContent);
assert.deepEqual(await richFileAct(owner,replyRequest10c2,'reply',replyData10c2),rf);
const normalThread10c2=await request('/rest/v1/rpc/wm_board_update_thread_page_v3',{token:signs.viewer.token,data:{p_board_id:boardId,p_item_id:itemId,p_update_id:canonical10c2,p_after_at:null,p_after_id:null}});
assert.equal(normalThread10c2.replies.filter(r=>r.id===linkedReply10c2.id).length,1);
rf=await richFileAct(owner,randomUUID(),'like',{id:rootRequest10c2,desired:true});assert.equal(rf.comments.find(c=>c.id===rootRequest10c2).likes,1);
rf=await richFileAct(owner,randomUUID(),'resolve',{id:rootRequest10c2,desired:true});assert.equal(rf.comments.find(c=>c.id===rootRequest10c2).resolved,true);
await assert.rejects(actAnnotation(owner,randomUUID(),'edit',{id:rootRequest10c2,body:'Old client',revision:1}),e=>e.code==='40001');
const editText10c2='M10C2 edited canonical rich';rr=rf.comments.find(c=>c.id===rootRequest10c2);
rf=await richFileAct(owner,randomUUID(),'edit',{id:rr.id,revision:rr.revision,updatedAt:rr.updatedAt,body:editText10c2,richContent:richDoc10c2(editText10c2,'bold'),files:[],mentions:[]});
assert.equal(rf.comments.find(c=>c.id===rootRequest10c2).body,editText10c2);
await assert.rejects(richFileAct(owner,randomUUID(),'edit',{id:rr.id,revision:rr.revision,updatedAt:rr.updatedAt,body:'Stale edit',richContent:null,files:[],mentions:[]}),e=>e.code==='40001');
rf=await richFileAct(owner,randomUUID(),'edit',{id:linkedReply10c2.id,revision:linkedReply10c2.revision,body:'Edited rich reply',richContent:richDoc10c2('Edited rich reply','italic'),files:[],mentions:[]});assert.equal(rf.comments.find(c=>c.id===linkedReply10c2.id).body,'Edited rich reply');
assert.equal((await richFileRead(viewer)).comments.find(c=>c.id===rootRequest10c2).updateId,canonical10c2);
assert.equal((await richFileRead(viewer)).canComment,false);
await assert.rejects(loadRichFileComments(owner,boardId,otherHistoryItem,annotationId),e=>e.code==='42501');
assert.equal(sqlValue("SELECT has_table_privilege('authenticated','private.wm_board_file_comment_requests_v2','SELECT');"),'f');
assert.equal(sqlValue("SELECT has_function_privilege('anon','public.wm_board_file_comments_read_v2(uuid,uuid,uuid)','EXECUTE');"),'f');
console.log('BOARD_FILE_RICH_COMMENTS_SIGNED_SQL_PASS '+JSON.stringify({oneRoot:true,sharedUpdate:true,oneReply:true,exactBytes:true,mention:true,rich:true,revisionConflict:true,viewerReadOnly:true,legacyPreserved:true}));
const richFileBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(richFileBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/'))calls.push(req.url().split('/rest/v1/rpc/')[1].split('?')[0]);});
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();const drawer=page.locator('.board-updates-drawer');await drawer.getByRole('button',{name:'Files',exact:true}).click();await drawer.getByRole('searchbox',{name:'Search files'}).fill(annotationFile.fileName);
   await drawer.getByRole('button',{name:'Preview '+annotationFile.fileName,exact:true}).click();const modal=drawer.getByRole('dialog',{name:'File preview'});
   await modal.getByRole('button',{name:'Comment',exact:true}).click();await modal.getByRole('button',{name:'Format file comment'}).click();
   const editor=modal.getByRole('textbox',{name:'Write a formatted update'});await editor.waitFor();const title='M10C2 browser '+width+' '+theme;await editor.pressSequentially(title);await editor.press('Control+a');await modal.getByRole('button',{name:'Bold',exact:true}).click();
   const filename='m10c2-'+width+'-'+theme+'.txt',bytes=Buffer.from('M10C2 signed browser '+width+' '+theme);
   await modal.getByLabel('Choose file comment attachments',{exact:true}).setInputFiles({name:filename,mimeType:'text/plain',buffer:bytes});
   await modal.getByRole('button',{name:'Mention',exact:true}).click();await modal.getByRole('button',{name:'@Fixture Viewer',exact:true}).click();
   const response=page.waitForResponse(res=>res.url().includes('/rest/v1/rpc/wm_board_file_comment_mutate_v2')&&res.request().method()==='POST');
   await modal.getByRole('button',{name:'Update',exact:true}).click();assert.ok((await response).ok());
   const card=modal.locator('.bu-file-thread').filter({has:page.locator('.bu-rich-content strong').filter({hasText:title})});
   await card.waitFor();await card.getByLabel('Mentioned people').getByText('@Fixture Viewer',{exact:true}).waitFor();
   assert.ok(await card.evaluate(e=>e.scrollHeight<=e.clientHeight+1),'File comment card must not clip its attachment control');
   const [download]=await Promise.all([page.waitForEvent('download'),card.getByRole('button',{name:'Download '+filename}).click()]);assert.deepEqual(await readFile(await download.path()),bytes);
   assert.equal(calls.filter(n=>n==='wm_board_file_comment_mutate_v2').length,1);assert.equal(calls.filter(n=>n==='wm_board_file_comments_read_v2').length,1);
   assert.equal((await richFileRead(owner)).comments.filter(c=>c.body===title&&c.parentId===null).length,1);
   await modal.getByRole('button',{name:'Close preview'}).click();await drawer.getByRole('button',{name:/^Updates(?! view options)/}).click();await drawer.locator('.bu-card .bu-rich-content strong').filter({hasText:title}).waitFor();
   const itemCard=drawer.locator('.bu-card').filter({has:page.locator('.bu-rich-content strong').filter({hasText:title})});await itemCard.getByRole('button',{name:'Open annotated file: '+annotationFile.fileName,exact:true}).click();await modal.locator('.bu-file-thread.is-active .bu-rich-content strong').filter({hasText:title}).waitFor();
   await modal.getByRole('button',{name:'Close preview'}).click();assert.ok(await drawer.evaluate(e=>e.scrollWidth<=e.clientWidth+1));console.log('BOARD_FILE_RICH_COMMENTS_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,oneWrite:true,oneRead:true,exactBytes:true,sharedItemUpdate:true}));
  }finally{await signed.context.close();}
 }
 const linkViewer=await openSignedTeamBoard(richFileBrowser,{apiUrl,anon,account:signs.viewer,boardId,width:390,initialUpdateHash:'#/boards/'+boardId+'/items?updateItem='+itemId+'&update='+canonical10c2});
 try{const {page}=linkViewer;const modal=page.getByRole('dialog',{name:'File preview'});await modal.locator('.bu-file-thread.is-active .bu-rich-content strong').filter({hasText:editText10c2}).waitFor();assert.equal(await modal.getByRole('button',{name:'Comment',exact:true}).isEnabled(),false);console.log('BOARD_FILE_RICH_COMMENTS_DEEP_LINK_VIEWER_PASS');}finally{await linkViewer.context.close();}
}finally{await richFileBrowser.close();}

// M10D: existing canonical root carries precise frame time; video bytes remain untouched.
const videoLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10d_video.sql'));
psql(await readFile(videoLedger?'supabase/migrations/'+videoLedger:'sql/candidates/cp-board-updates-10d-video.sql','utf8')+"\nNOTIFY pgrst,'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const videoBytes=await readFile('frontend/tests/fixtures/board-file-comments/qa.webm'),videoRequest=randomUUID();
const videoPath=boardId+'/'+itemId+'/update-'+videoRequest+'-'+randomUUID();
const videoFile={storagePath:videoPath,fileName:'m10d-qa-video.webm',mimeType:'video/webm',sizeBytes:videoBytes.length,sha256:digest(videoBytes)};
await request('/storage/v1/object/work-board-files/'+videoPath,{token:signs.owner.token,data:videoBytes,headers:{'Content-Type':'video/webm','x-upsert':'false'}});
const videoId=(await registerItemWorkspaceFiles(owner,boardId,itemId,videoRequest,[videoFile]))[0].id;
const videoRead=actor=>loadRichFileComments(actor,boardId,itemId,videoId);
const videoAct=(actor,id,data,action='post')=>mutateRichFileComment(actor,boardId,itemId,videoId,id,action,data);
const videoPinId=randomUUID(),videoData={body:'Timed QA root',x:.31,y:.62,timestampMs:4000,richContent:richDoc10c2('Timed QA root','bold'),files:[],mentions:[]};
let vs=await videoAct(owner,videoPinId,videoData);assert.equal(vs.videoAnnotations,true);
const videoRoot=vs.comments.find(c=>c.id===videoPinId);assert.equal(videoRoot.timestampMs,4000);assert.equal(videoRoot.pin,1);assert.equal(videoRoot.x,.31);assert.ok(videoRoot.updateId);
assert.deepEqual(await videoAct(owner,videoPinId,videoData),vs);
await assert.rejects(videoAct(owner,videoPinId,{...videoData,timestampMs:4001}),e=>e.code==='40001');
for(const bad of [{...videoData,timestampMs:-1},{...videoData,timestampMs:4.5},{...videoData,timestampMs:604800001},{...videoData,x:2},{...videoData,timestampMs:null}])await assert.rejects(videoAct(owner,randomUUID(),bad),e=>e.code==='22023');
await assert.rejects(richFileAct(owner,randomUUID(),'post',videoData),e=>e.code==='22023');
await assert.rejects(videoAct(viewer,randomUUID(),videoData),e=>e.code==='42501');
const videoReply=randomUUID();vs=await videoAct(owner,videoReply,{id:videoPinId,body:'Timed rich reply',richContent:richDoc10c2('Timed rich reply','italic'),files:[],mentions:[]},'reply');
const savedVideoReply=vs.comments.find(c=>c.body==='Timed rich reply'&&c.parentId===videoPinId);assert.ok(savedVideoReply?.id);assert.equal(savedVideoReply.updateId,videoRoot.updateId);assert.deepEqual(savedVideoReply.richContent,richDoc10c2('Timed rich reply','italic'));
assert.deepEqual(await videoAct(owner,videoReply,{id:videoPinId,body:'Timed rich reply',richContent:richDoc10c2('Timed rich reply','italic'),files:[],mentions:[]},'reply'),vs);
assert.equal((await videoRead(viewer)).comments.filter(c=>c.id===savedVideoReply.id&&c.parentId===videoPinId).length,1);
assert.equal((await videoRead(viewer)).comments.find(c=>c.id===videoPinId).timestampMs,4000);
assert.equal(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(videoPinId)+";"),'1');
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+videoPath,{token:signs.viewer.token,raw:true})),videoFile.sha256);
console.log('BOARD_FILE_VIDEO_SIGNED_SQL_PASS '+JSON.stringify({oneRoot:true,exactBytes:true,exactTimestamp:true,replay:true,conflict:true,viewerDenied:true,richReply:true}));
const videoBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(videoBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();const drawer=page.locator('.board-updates-drawer');
   await drawer.getByRole('button',{name:'Files',exact:true}).click();await drawer.getByRole('searchbox',{name:'Search files'}).fill(videoFile.fileName);
   await drawer.getByRole('button',{name:'Preview '+videoFile.fileName,exact:true}).click();const modal=drawer.getByRole('dialog',{name:'File preview'}),seek=modal.getByRole('slider',{name:'Seek video'});
   await modal.getByRole('button',{name:'Comment',exact:true}).waitFor();
   await modal.getByRole('button',{name:'Seek to 00:04'}).first().click();await page.waitForFunction(()=>Math.abs(document.querySelector('.bu-file-annotation-video video').currentTime-4)<.1);
   await seek.fill('2000');await page.waitForFunction(()=>Math.abs(document.querySelector('.bu-file-annotation-video video').currentTime-2)<.1);
   await modal.getByRole('button',{name:'Comment',exact:true}).click();const body='M10D signed timed '+width+' '+theme;
   await modal.getByRole('textbox',{name:'Write video annotation'}).fill(body);const response=page.waitForResponse(res=>res.url().includes('/rest/v1/rpc/wm_board_file_comment_mutate_v2')&&res.request().method()==='POST');
   let writes=0;page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/wm_board_file_comment_mutate_v2'))writes++;});
   await modal.getByRole('button',{name:'Update',exact:true}).click();assert.ok((await response).ok());
   const row=modal.locator('.bu-file-thread').filter({hasText:body});await row.waitFor();assert.equal(writes,1);
   const data=(await videoRead(owner)).comments.find(c=>c.body===body);assert.equal(data.timestampMs,2000);assert.ok(data.updateId);
   await modal.getByRole('button',{name:'Close preview'}).click();await drawer.getByRole('button',{name:/^Updates(?! view options)/}).click();
   const itemCard=drawer.locator('.bu-card').filter({hasText:body});await itemCard.getByRole('button',{name:'Open annotated file: '+videoFile.fileName,exact:true}).click();
   await modal.locator('.bu-file-thread.is-active').filter({hasText:body}).waitFor();
   await page.waitForFunction(()=>Math.abs(document.querySelector('.bu-file-annotation-video video').currentTime-2)<.1);
   console.log('BOARD_FILE_VIDEO_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,oneWrite:true,exactFrame:true,canonicalLink:true}));
  }finally{await signed.context.close();}
 }
 const signed=await openSignedTeamBoard(videoBrowser,{apiUrl,anon,account:signs.viewer,boardId,width:390,initialUpdateHash:'#/boards/'+boardId+'/items?updateItem='+itemId+'&update='+videoRoot.updateId});
 try{const modal=signed.page.getByRole('dialog',{name:'File preview'});await modal.locator('.bu-file-thread.is-active').filter({hasText:'Timed QA root'}).waitFor();await signed.page.waitForFunction(()=>Math.abs(document.querySelector('.bu-file-annotation-video video').currentTime-4)<.1);assert.equal(await modal.getByRole('button',{name:'Comment',exact:true}).isEnabled(),false);console.log('BOARD_FILE_VIDEO_SIGNED_VIEWER_PASS');}finally{await signed.context.close();}
}finally{await videoBrowser.close();}

// M10D PDF: page-specific pins reuse the canonical update and signed original file.
const pdfLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10d_pdf.sql'));
psql(await readFile(pdfLedger?'supabase/migrations/'+pdfLedger:'sql/candidates/cp-board-updates-10d-pdf.sql','utf8')+"\nNOTIFY pgrst,'reload schema';");
await new Promise(resolve=>setTimeout(resolve,500));
const pdfBytes=await readFile('frontend/tests/fixtures/board-file-comments/qa.pdf'),pdfRequest=randomUUID();
const pdfPath=boardId+'/'+itemId+'/update-'+pdfRequest+'-'+randomUUID();
const pdfFile={storagePath:pdfPath,fileName:'m10d-qa-pdf.pdf',mimeType:'application/pdf',sizeBytes:pdfBytes.length,sha256:digest(pdfBytes)};
await request('/storage/v1/object/work-board-files/'+pdfPath,{token:signs.owner.token,data:pdfBytes,headers:{'Content-Type':'application/pdf','x-upsert':'false'}});
const pdfId=(await registerItemWorkspaceFiles(owner,boardId,itemId,pdfRequest,[pdfFile]))[0].id;
const pdfRead=actor=>loadRichFileComments(actor,boardId,itemId,pdfId);
const pdfAct=(actor,id,data,action='post')=>mutateRichFileComment(actor,boardId,itemId,pdfId,id,action,data);
const pdfPinId=randomUUID(),pdfData={body:'PDF QA root page two',x:.31,y:.20,pageNumber:2,richContent:richDoc10c2('PDF QA root page two','bold'),files:[],mentions:[]};
let ps=await pdfAct(owner,pdfPinId,pdfData);assert.equal(ps.pdfAnnotations,true);
const pdfRoot=ps.comments.find(c=>c.id===pdfPinId);assert.equal(pdfRoot.pageNumber,2);assert.equal(pdfRoot.pin,1);assert.equal(pdfRoot.x,.31);assert.ok(pdfRoot.updateId);
assert.deepEqual(await pdfAct(owner,pdfPinId,pdfData),ps);
await assert.rejects(pdfAct(owner,pdfPinId,{...pdfData,pageNumber:1}),e=>e.code==='40001');
for(const bad of [{...pdfData,pageNumber:0},{...pdfData,pageNumber:1.5},{...pdfData,pageNumber:1000001},{...pdfData,pageNumber:null},{...pdfData,x:2},{...pdfData,timestampMs:1}])await assert.rejects(pdfAct(owner,randomUUID(),bad),e=>e.code==='22023');
await assert.rejects(richFileAct(owner,randomUUID(),'post',pdfData),e=>e.code==='22023');
await assert.rejects(videoAct(owner,randomUUID(),pdfData),e=>e.code==='22023');
await assert.rejects(pdfAct(viewer,randomUUID(),pdfData),e=>e.code==='42501');
const pdfReply=randomUUID(),pdfReplyData={id:pdfPinId,body:'PDF rich reply',richContent:richDoc10c2('PDF rich reply','italic'),files:[],mentions:[]};
ps=await pdfAct(owner,pdfReply,pdfReplyData,'reply');
const savedPdfReply=ps.comments.find(c=>c.body==='PDF rich reply'&&c.parentId===pdfPinId);assert.ok(savedPdfReply?.id);assert.equal(savedPdfReply.updateId,pdfRoot.updateId);assert.deepEqual(savedPdfReply.richContent,pdfReplyData.richContent);
assert.deepEqual(await pdfAct(owner,pdfReply,pdfReplyData,'reply'),ps);
assert.equal((await pdfRead(viewer)).comments.find(c=>c.id===pdfPinId).pageNumber,2);
assert.equal((await pdfRead(viewer)).comments.filter(c=>c.id===savedPdfReply.id).length,1);
assert.equal((await videoRead(viewer)).comments.find(c=>c.id===videoPinId).timestampMs,4000);
assert.equal(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(pdfPinId)+";"),'1');
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+pdfPath,{token:signs.viewer.token,raw:true})),pdfFile.sha256);
console.log('BOARD_FILE_PDF_SIGNED_SQL_PASS '+JSON.stringify({oneRoot:true,exactBytes:true,exactPage:true,replay:true,conflict:true,viewerDenied:true,richReply:true,videoPreserved:true}));
const pdfBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(pdfBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();const drawer=page.locator('.board-updates-drawer');
   await drawer.getByRole('button',{name:'Files',exact:true}).click();await drawer.getByRole('searchbox',{name:'Search files'}).fill(pdfFile.fileName);
   await drawer.getByRole('button',{name:'Preview '+pdfFile.fileName,exact:true}).click();const modal=drawer.getByRole('dialog',{name:'File preview'});
   await modal.locator('canvas[data-rendered-page="1"]').waitFor({timeout:35000});
   await modal.getByRole('button',{name:'Go to PDF page 2'}).first().click();const pageTwo=modal.locator('canvas[data-rendered-page="2"]');await pageTwo.waitFor();
   const originalPin=modal.getByRole('button',{name:'Annotation 1',exact:true});await originalPin.waitFor();
   await modal.getByRole('button',{name:'Zoom in PDF'}).click();await originalPin.waitFor();
   await modal.getByRole('button',{name:'Previous PDF page'}).click();await modal.locator('canvas[data-rendered-page="1"]').waitFor();assert.equal(await originalPin.count(),0);
   await modal.getByRole('button',{name:'Comment',exact:true}).click();const body='M10D signed PDF '+width+' '+theme;
   await modal.getByRole('textbox',{name:'Write PDF annotation'}).fill(body);const response=page.waitForResponse(res=>res.url().includes('/rest/v1/rpc/wm_board_file_comment_mutate_v2')&&res.request().method()==='POST');
   let writes=0;page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/wm_board_file_comment_mutate_v2'))writes++;});
   await modal.getByRole('button',{name:'Update',exact:true}).click();assert.ok((await response).ok());
   const row=modal.locator('.bu-file-thread').filter({hasText:body});await row.waitFor();assert.equal(writes,1);
   const saved=(await pdfRead(owner)).comments.find(c=>c.body===body);assert.equal(saved.pageNumber,1);assert.ok(saved.updateId);
   await modal.getByRole('button',{name:'Close preview'}).click();await drawer.getByRole('button',{name:/^Updates(?! view options)/}).click();
   const itemCard=drawer.locator('.bu-card').filter({hasText:body});await itemCard.getByRole('button',{name:'Open annotated file: '+pdfFile.fileName,exact:true}).click();
   await modal.locator('.bu-file-thread.is-active').filter({hasText:body}).waitFor();await modal.locator('canvas[data-rendered-page="1"]').waitFor({timeout:35000});
   console.log('BOARD_FILE_PDF_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,oneWrite:true,exactPage:true,zoomStable:true,canonicalLink:true}));
  }finally{await signed.context.close();}
 }
 const signed=await openSignedTeamBoard(pdfBrowser,{apiUrl,anon,account:signs.viewer,boardId,width:390,initialUpdateHash:'#/boards/'+boardId+'/items?updateItem='+itemId+'&update='+pdfRoot.updateId});
 try{const modal=signed.page.getByRole('dialog',{name:'File preview'});await modal.locator('.bu-file-thread.is-active').filter({hasText:'PDF QA root page two'}).waitFor();await modal.locator('canvas[data-rendered-page="2"]').waitFor({timeout:35000});assert.equal(await modal.getByRole('button',{name:'Comment',exact:true}).isEnabled(),false);console.log('BOARD_FILE_PDF_SIGNED_VIEWER_PASS');}finally{await signed.context.close();}
}finally{await pdfBrowser.close();}

{

// M10E: verify the live-definition guarded migration in the disposable signed fixture.
const m10eLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10e_rich.sql'));
const m10eCandidate=await readFile(m10eLedger?'supabase/migrations/'+m10eLedger:'sql/candidates/cp-board-updates-10e-rich.sql','utf8');
psql("DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='public.work_board_item_updates'::regclass AND conname='work_board_item_updates_body_check') THEN ALTER TABLE public.work_board_item_updates ADD CONSTRAINT work_board_item_updates_body_check CHECK(char_length(btrim(body)) BETWEEN 1 AND 5000); END IF; END $$;");
psql(m10eCandidate);
await new Promise(resolve=>setTimeout(resolve,500));
const m10eText='😀'.repeat(46000);
const m10eDoc=text=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text,marks:[{type:'highlight',attrs:{color:'#ffcb00'}}]}]}]});
const m10eDraft=text=>({version:1,document:m10eDoc(text),plainText:text});
assert.equal(sqlValue('SELECT board_id FROM public.work_board_items WHERE id='+uuid(lifecycleItem)+';'),lifecycleBoard);
 const m10eRoot=await postBoardUpdateRich(owner,lifecycleBoard,lifecycleItem,m10eDraft(m10eText));
assert.equal(m10eRoot.body,m10eText);
assert.deepEqual(m10eRoot.richContent.document,m10eDoc(m10eText));
assert.deepEqual((await loadBoardUpdateRichHistory(viewer,lifecycleBoard,lifecycleItem)).updates.find(x=>x.id===m10eRoot.id).richContent,m10eRoot.richContent);
await assert.rejects(owner.rpc('wm_board_item_rich_update_post_v1',{p_board_id:lifecycleBoard,p_item_id:lifecycleItem,p_body:m10eText+'😀',p_rich_content:{version:1,document:m10eDoc(m10eText+'😀')}}),e=>e.code==='22023');
const invalidHighlight=m10eDoc('Unsafe highlight');
invalidHighlight.content[0].content[0].marks[0].attrs.color='url(https://invalid.example)';
await assert.rejects(owner.rpc('wm_board_item_rich_update_post_v1',{p_board_id:lifecycleBoard,p_item_id:lifecycleItem,p_body:'Unsafe highlight',p_rich_content:{version:1,document:invalidHighlight}}),e=>e.code==='22023');
await assert.rejects(postBoardUpdateRich(viewer,lifecycleBoard,lifecycleItem,m10eDraft('Denied')),e=>e.code==='42501');
const m10eReplyId=randomUUID(),m10eReply=await postRichReply(owner,lifecycleBoard,lifecycleItem,m10eRoot.id,m10eReplyId,'',m10eDraft(m10eText),[],[],[],signs.owner.id);
assert.equal(m10eReply.reply.body,m10eText);
assert.deepEqual((await loadRichReplyThread(viewer,lifecycleBoard,lifecycleItem,m10eRoot.id)).replies.find(x=>x.id===m10eReply.reply.id).richContent.document,m10eDoc(m10eText));
assert.deepEqual(await postRichReply(owner,lifecycleBoard,lifecycleItem,m10eRoot.id,m10eReplyId,'',m10eDraft(m10eText),[],[],[],signs.owner.id),m10eReply);
const m10eEdited=await manageBoardUpdate(owner,lifecycleBoard,lifecycleItem,m10eRoot,'edit',{draft:m10eDraft('B'.repeat(46000))});
assert.equal(m10eEdited.body,'B'.repeat(46000));
const m10eSchedule=await changeBoardSchedule(owner,workspaceId,signs.owner.id,'create',{id:randomUUID(),boardId:lifecycleBoard,itemId:lifecycleItem,kind:'post',targetUpdateId:null,body:m10eText,richContent:{version:1,document:m10eDoc(m10eText)},recipients:[],dueAt:new Date(Date.now()+3600000).toISOString()});
assert.equal(m10eSchedule.body,m10eText);
assert.deepEqual(m10eSchedule.richContent.document,m10eDoc(m10eText));
await changeBoardSchedule(owner,workspaceId,signs.owner.id,'cancel',m10eSchedule);
console.log('BOARD_M10E_RICH_SIGNED_SQL_PASS '+JSON.stringify({unicode46000:true,overLimitDenied:true,unsafeHighlightDenied:true,viewerDenied:true,oneReplyReplay:true,edit:true,schedule:true}));
const m10eBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const signed=await openSignedTeamBoard(m10eBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator('[data-action="board-item-detail"][data-id="'+itemId+'"]').click();
   const drawer=page.locator('.board-updates-drawer'),body='M10E highlight '+width+' '+theme;
   await drawer.getByRole('textbox',{name:'Write an update'}).fill(body);
   await drawer.getByRole('button',{name:'Format update'}).click();
   const editor=drawer.getByRole('textbox',{name:'Write a formatted update'});
   await editor.waitFor();await editor.press('Control+a');
   await drawer.getByRole('combobox',{name:'Text highlight'}).selectOption('#ffcb00');
   await editor.locator('[data-bu-highlight="#ffcb00"]').waitFor();
   let posts=0;page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('/wm_board_item_rich_update_post_v1'))posts++;});
   await drawer.getByRole('button',{name:'Update',exact:true}).click();
   await drawer.locator('.bu-card').filter({hasText:body}).locator('[data-bu-highlight="#ffcb00"]').waitFor();
   assert.equal(posts,1);
   const saved=(await loadBoardUpdateRichHistory(viewer,boardId,itemId)).updates.find(x=>x.body===body);
   assert.deepEqual(saved.richContent.document.content[0].content[0].marks,[{type:'highlight',attrs:{color:'#ffcb00'}}]);
   console.log('BOARD_M10E_RICH_SIGNED_BROWSER_PASS '+JSON.stringify({width,theme,oneWrite:true,highlightPersisted:true}));
  }finally{await signed.context.close();}
 }
}finally{await m10eBrowser.close();}

}

{

// M10E: immediate publication, scoped to exactly one future root schedule.
const m10ePublishLedger=(await readdir('supabase/migrations')).find(name=>name.endsWith('_cp_board_updates_10e_publish.sql'));
psql(await readFile(m10ePublishLedger?'supabase/migrations/'+m10ePublishLedger:'sql/candidates/cp-board-updates-10e-publish.sql','utf8'));
await new Promise(resolve=>setTimeout(resolve,500));
const {publishBoardSchedule}=await import('../frontend/board/collaboration/board-update-scheduling.js');
const publish=(api,actor,entry)=>publishBoardSchedule(api,workspaceId,actor,entry);
const m10eId=randomUUID(),m10eFile=await stageM7(m10eId,m7Text,'post-now-proof.txt','text/plain');
const m10eReq={...m7Request,id:m10eId,body:'M10E post now exact',richContent:null,attachments:[m10eFile],dueAt:new Date(Date.now()+86400000).toISOString()};
const m10eOriginal=await schedule(owner,signs.owner.id,'create',m10eReq);
const m10eEdited=await schedule(owner,signs.owner.id,'edit',{...m10eOriginal,body:'M10E post now edited'});
const m10eOther=await schedule(owner,signs.owner.id,'create',{...m10eReq,id:randomUUID(),attachments:[],body:'Unrelated due schedule'});
psql("UPDATE private.wm_board_update_schedules_v1 SET due_at=clock_timestamp()-interval '1 minute',next_attempt_at=clock_timestamp()-interval '1 minute' WHERE id="+uuid(m10eOther.id)+";");
await assert.rejects(publish(viewer,signs.viewer.id,m10eEdited),e=>e.code==='42501');
await assert.rejects(publish(owner,signs.owner.id,m10eOriginal),e=>e.code==='PT409'&&e.status===409);
await assert.rejects(publish(owner,signs.owner.id,{...m10eEdited,boardId:nativeBoard}),e=>e.code==='42501');
const m10ePosted=await publish(owner,signs.owner.id,m10eEdited);
assert.equal(m10ePosted.status,'delivered');assert.ok(Date.parse(m10ePosted.deliveredAt)<Date.parse(m10ePosted.dueAt));
assert.deepEqual(await publish(owner,signs.owner.id,m10eEdited),m10ePosted);
assert.equal(sqlValue("SELECT status FROM private.wm_board_update_schedules_v1 WHERE id="+uuid(m10eOther.id)+";"),'pending');
psql("SELECT private.wm_board_updates_dispatch_due_v1(); SELECT private.wm_board_updates_dispatch_due_v1();");
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(m10eId)+";")),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_events WHERE event_type='item.update_added' AND payload->>'schedule_id'="+quote(m10eId)+";")),1);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_files WHERE storage_path="+quote(m10eFile.storagePath)+";")),1);
assert.equal(digest(await request('/storage/v1/object/authenticated/work-board-files/'+m10eFile.storagePath,{token:signs.viewer.token,raw:true})),m10eFile.sha256);
assert.equal(sqlValue("SELECT has_function_privilege('anon','public.wm_board_update_schedule_publish_v1(uuid,uuid,uuid,uuid,bigint)','EXECUTE');"),'f');
assert.equal(sqlValue("SELECT has_function_privilege('authenticated','private.wm_board_updates_deliver_locked_v1(private.wm_board_update_schedules_v1)','EXECUTE');"),'f');
const m10eCancelled=await schedule(owner,signs.owner.id,'create',{...m10eReq,id:randomUUID(),attachments:[],body:'Cancelled before post'});
await schedule(owner,signs.owner.id,'cancel',m10eCancelled);
await assert.rejects(publish(owner,signs.owner.id,m10eCancelled),e=>e.code==='PT409');
const m10eFailedId=randomUUID(),m10eBadFile=await stageM7(m10eFailedId,m7Text,'failure-proof.txt','text/plain');
const m10eFailedRequest=await schedule(owner,signs.owner.id,'create',{...m10eReq,id:m10eFailedId,attachments:[m10eBadFile],body:'Recover failed immediate delivery'});
psql("UPDATE storage.objects SET metadata=jsonb_set(metadata,'{size}','0'::jsonb) WHERE bucket_id='work-board-files' AND name="+quote(m10eBadFile.storagePath)+";");
const m10eFailed=await publish(owner,signs.owner.id,m10eFailedRequest);
assert.equal(m10eFailed.status,'failed');
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(m10eFailedId)+";")),0);
const m10eRepaired=await schedule(owner,signs.owner.id,'edit',{...m10eFailed,attachments:[]});
assert.equal((await publish(owner,signs.owner.id,m10eRepaired)).status,'delivered');
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(m10eFailedId)+";")),1);
const m10eRaced=await schedule(owner,signs.owner.id,'create',{...m10eReq,id:randomUUID(),attachments:[],body:'Concurrent delivery'});
psql("UPDATE private.wm_board_update_schedules_v1 SET due_at=clock_timestamp()-interval '1 minute',next_attempt_at=clock_timestamp()-interval '1 minute' WHERE id="+uuid(m10eRaced.id)+";");
const raceEntry=(await loadBoardSchedules(owner,workspaceId,signs.owner.id)).items.find(x=>x.id===m10eRaced.id);
const {execFile}=await import('node:child_process');
const raceCron=new Promise((resolve,reject)=>execFile('psql',['-X','-v','ON_ERROR_STOP=1',dbUrl,'-c','SELECT private.wm_board_updates_dispatch_due_v1()'],error=>error?reject(error):resolve()));
const raceManual=publish(owner,signs.owner.id,raceEntry).catch(error=>{assert.equal(error.code,'PT409');});
await Promise.all([raceCron,raceManual]);
assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(m10eRaced.id)+";")),1);
assert.equal((await publish(owner,signs.owner.id,raceEntry)).status,'delivered');
console.log('BOARD_SCHEDULE_PUBLISH_SIGNED_PASS '+JSON.stringify({exactBytes:true,oneUpdate:true,oneAudit:true,replay:true,stale:true,unrelatedNotDispatched:true,cronIdempotent:true,viewerDenied:true}));
const m10ePublishBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light'],[390,'dark']]){
  const label='M10E post now '+width+' '+theme;
  const created=await schedule(owner,signs.owner.id,'create',{...m10eReq,id:randomUUID(),attachments:[],body:label});
  const signed=await openSignedTeamBoard(m10ePublishBrowser,{apiUrl,anon,account:signs.owner,boardId,width});
  try{
   const {page}=signed;await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await page.locator(width===1440 ? '.aps-monday-top-tools [data-aps-board-update-feed]' : '.apsm-app-header [data-aps-board-update-feed]').click();
   const feed=page.locator('.bu-feed-overlay');await feed.getByRole('button',{name:'Scheduled & reminders'}).click();
   const row=feed.locator('.bu-schedule-list li').filter({hasText:label}).first();
   const calls=[];page.on('request',req=>{if(req.url().includes('/rest/v1/rpc/wm_board_update_schedule_publish_v1'))calls.push(req.url());});
   await row.getByRole('button',{name:'Post update',exact:true}).click();
   await feed.getByText('Update posted.',{exact:true}).waitFor();
   assert.equal(calls.length,1);
   await row.getByRole('button',{name:'Open update',exact:true}).waitFor();
   assert.equal(Number(sqlValue("SELECT count(*) FROM public.work_board_item_updates WHERE client_request_id="+uuid(created.id)+";")),1);
   console.log('BOARD_SCHEDULE_PUBLISH_BROWSER_PASS '+JSON.stringify({width,theme,oneWrite:true,receipt:true}));
  }finally{await signed.context.close();}
 }
}finally{await m10ePublishBrowser.close();}

}
