import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
const sources=[
  [
    "supabase/migrations/20261230060916_cp_crm_profile_settings_01b.sql",
    "e83fc29a4867e1d1f2f0899b4105840584b60ed92362dbcfc748ccd74eaf2591",
    "20261230060916",
    "1.sql"
  ],
  [
    "supabase/migrations/20261230092231_cp_crm_profile_settings_01d.sql",
    "a0e30b77bf42688632c5062f9f7acaf8d3674acb1ba7f0be67bfe05ab98dae9d",
    "20261230092231",
    "2.sql"
  ],
  [
    "sql/cp-board-profile-notifications-18/apply.sql",
    "73c51f4052140f46e18b211c263c60fd96a88fbb0aa633ad0a3e256fb69d241e",
    "20270101142102",
    "3.sql"
  ],
  [
    "sql/cp-board-profile-notifications-19/apply.sql",
    "c3a043851c0e7126c69ce4b6d3f61f4e86e922dadcdf95df367741ff8623195b",
    "20270101162158",
    "4.sql"
  ],
  [
    "sql/cp-board-profile-notifications-20/apply.sql",
    "1c56672f3edfe7fb03affd9747367ce13a3d2be65929fbf53e5d6d86065fae54",
    "20270101193304",
    "5.sql"
  ],
  [
    "sql/cp-board-profile-notifications-21/apply.sql",
    "2ea4329a9869a4a5f14f25fd2f91321bd64d71bf5de65c793b737e53de9f84b7",
    "20270101202840",
    "6.sql"
  ]
];
function sourceFile(file){const p=resolve(process.env.ROW_CORE_NOTIFICATION_SOURCE);assert.ok(p.endsWith('/row-core-notifications21-sources'));return join(p,file);}
export function mergeProfileSources(original){
 const entries=Object.entries(original);
 assert.equal(entries.length,66);
 const version=p=>{const m=p.match(/\/(\d{14})_/);assert.ok(m,p);return m[1];};
 const profiles=sources.slice(0,2).map(([,hash,v,file])=>[sourceFile(file),hash,v]);
 const merged=[...entries.map(([p,h])=>[p,h,version(p)]),...profiles].sort((a,b)=>a[2].localeCompare(b[2]));
 assert.equal(merged.length,68);
 assert.equal(new Set(merged.map(e=>e[2])).size,68);
 const extra=new Set(profiles.map(e=>e[0]));
 assert.deepEqual(merged.filter(e=>!extra.has(e[0])).map(e=>e.slice(0,2)),entries);
 return Object.fromEntries(merged.map(e=>e.slice(0,2)));
}
function assertLoopback(api,dbUrl){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 const a=new URL(api),d=new URL(dbUrl);
 assert.ok(['127.0.0.1','localhost'].includes(a.hostname)&&['127.0.0.1','localhost'].includes(d.hostname));
 assert.equal(a.port,'54321');assert.equal(d.port,'55432');
}
const emailTriggerBodies={
 apsyntra_board_email_assignment_v1:'fc021e30bcd36f3a95ad32edeb50ffcd',
 apsyntra_board_email_discussion_mention_v1:'65170231e59d5c89e23a3183069233a6',
 apsyntra_board_email_mention_v1:'65170231e59d5c89e23a3183069233a6',
 apsyntra_board_email_reminder_v1:'42890aa3e8d12210d532172f962f51bb',
 apsyntra_board_email_reply_v1:'b68affdc86a244b8b17e21366f0981c8',
 apsyntra_board_email_update_v1:'3b2a9eb462f62f801a032e41984e88be'
};
async function verifyCatalog({sql,first}){
 const triggerRows=(await sql("select t.tgname name,t.tgenabled enabled,md5(p.prosrc) body,p.prosecdef secdef,p.proowner::regrole::text owner,p.proacl::text acl,p.proconfig config from pg_trigger t join pg_proc p on p.oid=t.tgfoid where not t.tgisinternal and t.tgname like 'apsyntra_board_email_%' order by t.tgname")).rows;
 assert.deepEqual(Object.fromEntries(triggerRows.map(r=>[r.name,r.body])),emailTriggerBodies);
 assert.ok(triggerRows.every(r=>r.enabled==='O'&&r.secdef&&r.owner==='postgres'&&r.acl==='{postgres=X/postgres}'&&Array.isArray(r.config)&&r.config.length===1&&r.config[0]==='search_path=""'));
 const privateTables=(await sql("select c.relname,relrowsecurity rls,has_table_privilege('authenticated',c.oid,'SELECT') auth_read,has_table_privilege('anon',c.oid,'SELECT') anon_read from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and relname in ('apsyntra_board_email_preferences_v1','apsyntra_board_email_worker_state_v1','apsyntra_board_email_queue_v1') order by relname")).rows;
 assert.equal(privateTables.length,3);assert.ok(privateTables.every(r=>r.rls&&!r.auth_read&&!r.anon_read));
 assert.equal((await first("select to_regprocedure('private.apsyntra_board_email_tick_v1()') is null absent")).absent,true,'External scheduler must be absent');
 return triggerRows;
}
export async function installNotificationSources({ctx,api,dbUrl,sha,readFile}){
 assertLoopback(api,dbUrl);
 const {sql,first}=ctx;
 for(const [path,hash,,file] of sources.slice(2)){
  const bytes=await readFile(sourceFile(file));assert.equal(sha(bytes),hash,path);
  assert.ok(!path.includes('schedule.sql')&&!path.includes('worker_hardening'));
  await sql(bytes.toString('utf8'));
 }
 const catalog=await verifyCatalog(ctx);
 assert.equal((await first('select ready from private.apsyntra_board_email_worker_state_v1 where singleton')).ready,false);
 console.log('EXACT_NOTIFICATION_18_19_20_21_APPLY_INSTALLED',catalog.length);
}
export async function verifyNotificationArm({ctx,ws,api,anon,dbUrl,request,sha,identified}){
 assertLoopback(api,dbUrl);
 const {sql,first,actor,rpc,expect}=ctx;
 const beforeCatalog=await verifyCatalog(ctx);
 const ready=()=>first('select ready from private.apsyntra_board_email_worker_state_v1 where singleton');
 assert.deepEqual(await ready(),{ready:false});
 const owner=await actor('row-notification-owner-'+identified,{role:'admin'});
 const recipient=await actor('row-notification-recipient-'+identified,{role:'employee'});
 const viewer=await actor('row-notification-viewer-'+identified,{role:'viewer'});
 const requestId=randomUUID();
 const board=expect(await rpc(owner,'wm_spreadsheet_board_create_once',{p_request_id:requestId,p_workspace_id:ws,p_folder_id:null,p_name:'Disposable import notification '+requestId,p_description:'Synthetic no email delivery',p_primary_label:'Item',p_columns:[{name:'Reference',data_type:'text',config:{}}],p_source_digest:sha(Buffer.from(requestId))}));
 const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
 for(const person of [recipient,viewer])await sql("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'viewer',$3)",[board,person.id,owner.id]);
 const prefArgs={p_workspace_id:ws};
 const defaultPref=expect(await rpc(recipient,'apsyntra_own_board_email_preferences_v1',prefArgs));
 assert.equal(defaultPref.deliveryReady,false);assert.ok(Object.values(defaultPref.events).every(v=>v===false));
 const optIn={...defaultPref.events,assigned:true};
 const set=expect(await rpc(recipient,'apsyntra_own_board_email_preferences_set_v1',{...prefArgs,p_expected_revision:defaultPref.revision,p_events:optIn}));
 assert.deepEqual(set.events,optIn);assert.equal(Number(set.revision),Number(defaultPref.revision)+1);assert.deepEqual(expect(await rpc(recipient,'apsyntra_own_board_email_preferences_v1',prefArgs)),set);
 const q=async()=> (await sql("select id::text,recipient_id,board_id,item_id,kind,event_key,status,attempts from private.apsyntra_board_email_queue_v1 where board_id=$1 order by id",[board])).rows;
 const itemSnapshot=async(item)=>first('select title,status,assignee_id,due_date::text,notes from public.work_board_items where id=$1',[item]);
 const assign=async(item,value)=>{
  const prev=await itemSnapshot(item);
  assert.equal(expect(await rpc(owner,'wm_update_board_item',{p_item_id:item,p_title:prev.title,p_status:prev.status,p_assignee_id:value,p_due_date:prev.due_date,p_notes:prev.notes}),204),null);
  assert.deepEqual(await itemSnapshot(item),{...prev,assignee_id:value});
 };
 // Positive opt-in under default-ready=false: real native assignment never queues.
 const early=expect(await rpc(owner,'wm_add_board_item',{p_board_id:board,p_group_id:group,p_title:'Before readiness'}));
 await assign(early,recipient.id);assert.deepEqual(await q(),[]);await assign(early,null);
 // Test setup only: set fixture-local flag after exact disposable endpoint checks.
 // No worker heartbeat, scheduler, external requests, claim or finish APIs.
 try{
  await sql("update private.apsyntra_board_email_worker_state_v1 set ready=true,checked_at=clock_timestamp() where singleton");
  assert.equal(expect(await rpc(recipient,'apsyntra_own_board_email_preferences_v1',prefArgs)).deliveryReady,true);
  const scope={p_request_id:requestId,p_workspace_id:ws,p_board_id:board};
  const args={...scope,p_expected_updated_at:(await first('select updated_at::text rev from public.work_boards where id=$1',[board])).rev,p_payload:{contract:'m143-v2',mappings:[{source:'Item',action:'item'}],newColumns:[],group:{action:'existing',groupId:group},matches:{behavior:'add-new',scope:'board'},rows:[{title:'Imported assignment target',values:{}}],...(identified?{attachmentRowStart:0}:{})}};
  const endpoint='/rest/v1/rpc/wm_spreadsheet_board_batch_once';
  let upstream,proxyError;
  const proxy=createServer(async(req,res)=>{
   try{
    assert.equal(req.url,endpoint);assert.equal(req.method,'POST');
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const incoming=Buffer.concat(chunks);assert.deepEqual(JSON.parse(incoming.toString('utf8')),args);
    const response=await fetch(api+endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{apikey:anon,authorization:'Bearer '+owner.token,'content-type':'application/json'},body:incoming});
    upstream={status:response.status,body:await response.json()};
    res.socket.destroy();
   }catch(e){proxyError=e;res.socket?.destroy();}
  });
  await new Promise((resolve,reject)=>{proxy.once('error',reject);proxy.listen(0,'127.0.0.1',resolve);});
  let committed;
  try{
   const url='http://127.0.0.1:'+proxy.address().port+endpoint;
   await assert.rejects(fetch(url,{method:'POST',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/json'},body:JSON.stringify(args)}),e=>e instanceof TypeError&&e.cause?.code==='UND_ERR_SOCKET');
   assert.ifError(proxyError);committed=expect(upstream);assert.equal(committed.created,1);
  }finally{proxy.closeAllConnections();await new Promise(resolve=>proxy.close(resolve));}
  const items=(await sql("select id from public.work_board_items where board_id=$1 and title='Imported assignment target'",[board])).rows;
  assert.equal(items.length,1);const item=items[0].id;
  if(identified){
   assert.deepEqual(committed.createdItemIds,[item]);
   assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_attachment_rows_v1',scope)).rows,[{itemId:item,ordinal:0}]);
  }else assert.equal('createdItemIds' in committed,false);
  // Import creates unassigned rows; no fabricated assignment event. Canonical
  // assignment after upstream commit and before receipt retry creates exactly one.
  assert.deepEqual(await q(),[]);
  await assign(item,recipient.id);
  const queue=await q();assert.equal(queue.length,1);
  assert.deepEqual({...queue[0],id:undefined,event_key:undefined},{id:undefined,event_key:undefined,recipient_id:recipient.id,board_id:board,item_id:item,kind:'assigned',status:'pending',attempts:0});
  assert.match(queue[0].event_key,new RegExp('^assignment:'+item+':[0-9a-f-]{36}$'));
  const snapshot=async()=>({queue:await q(),item:await itemSnapshot(item),rows:(await first('select count(*)::integer n from public.work_board_items where board_id=$1',[board])).n,batches:(await first('select count(*)::integer n from private.wm_spreadsheet_board_batches where actor_id=$1 and workspace_id=$2 and request_id=$3',[owner.id,ws,requestId])).n,audits:(await first("select count(*)::integer n from public.work_board_events where board_id=$1 and event_type='items.imported.wizard'",[board])).n});
  const afterAssign=await snapshot();assert.equal(afterAssign.batches,1);assert.equal(afterAssign.audits,1);assert.equal(afterAssign.rows,2);
  assert.deepEqual(expect(await rpc(owner,'wm_spreadsheet_board_batch_once',args)),committed);
  assert.deepEqual(await snapshot(),afterAssign,'lost acknowledgment retry duplicated item, receipt or queue');
  const different={...args,p_payload:{...args.p_payload,rows:[{title:'Changed request',values:{}}]}};
  const changed=await rpc(owner,'wm_spreadsheet_board_batch_once',different);
  const denied=await rpc(viewer,'wm_spreadsheet_board_batch_once',args);
  assert.equal(changed.status,409);assert.equal(changed.body?.code,'PT409');assert.ok([401,403,404].includes(denied.status));assert.deepEqual(await snapshot(),afterAssign);
  await assign(item,recipient.id);assert.deepEqual(await q(),queue,'assignment no-op duplicated queue');
  const mention=async boardId=>expect(await rpc(recipient,'apsyntra_own_board_mention_preferences_v1',{p_workspace_id:ws,p_board_id:boardId,p_after_board_id:null}));
  const initial=await mention(board);
  expect(await rpc(recipient,'apsyntra_own_board_mention_preferences_set_v1',{p_workspace_id:ws,p_expected_revision:initial.revision,p_enabled:false,p_board_id:board}));
  const muted=await mention(null);assert.equal(Number(muted.mutedTotal),1);assert.deepEqual(muted.mutedBoards.map(b=>b.id),[board]);
  await assign(item,null);await assign(item,recipient.id);assert.deepEqual(await q(),queue);
  const current=await mention(board);
  expect(await rpc(recipient,'apsyntra_own_board_mention_preferences_set_v1',{p_workspace_id:ws,p_expected_revision:current.revision,p_enabled:true,p_board_id:board}));
  assert.equal(Number((await mention(null)).mutedTotal),0);
  expect(await rpc(owner,'wm_board_subitems_mutate_v2',{p_board_id:board,p_parent_id:item,p_action:'create',p_id:null,p_expected_updated_at:null,p_patch:{title:'Separate synthetic child',owner_id:recipient.id}}));
  assert.deepEqual(await q(),queue,'private native child unexpectedly queued a parent email');
  assert.equal((await first('select count(*)::integer n from private.wm_board_subitems_v1 where parent_id=$1 and owner_id=$2',[item,recipient.id])).n,1);
  assert.deepEqual(await verifyCatalog(ctx),beforeCatalog);
  return {signedOptIn:true,defaultNotReadyNoQueue:true,canonicalAssignmentPending:1,realLostResponse:true,oneExactReceipt:true,changedAndViewerDeniedZeroMutation:true,assignmentNoopNoDuplicate:true,muteCount:1,unmuteCount:0,mutedAssignmentNoQueue:true,childIsolated:true,noDelivery:true};
 }finally{
  await sql("update private.apsyntra_board_email_worker_state_v1 set ready=false,checked_at='-infinity' where singleton");
  assert.deepEqual(await ready(),{ready:false});
 }
}

export async function assertValidatorAcl({first},activated){
 const r=await first("select md5(prosrc) body,md5(pg_get_functiondef(oid)) definition,proowner::regrole::text owner,proacl::text acl,prosecdef secdef,provolatile volatility,has_function_privilege('anon',oid,'execute') anon,has_function_privilege('authenticated',oid,'execute') authenticated,has_function_privilege('service_role',oid,'execute') service,has_function_privilege('postgres',oid,'execute') postgres from pg_proc where oid=to_regprocedure('public.work_board_validate_column_type(uuid,uuid,jsonb)')");
 assert.ok(r);
 assert.deepEqual({...r,acl:undefined},{body:'3024971c9dbea2787a5afe4a4633650f',definition:'2549a671a6e2780f633064ad058b4b75',owner:'postgres',acl:undefined,secdef:true,volatility:'s',anon:!activated,authenticated:!activated,service:true,postgres:true});
 if(activated)assert.deepEqual(r.acl.split(',').map(v=>v.replace(/^[{]|[}]$/g,'')).sort(),['postgres=X/postgres','service_role=X/postgres']);
 else assert.equal(r.acl,null);
}
export async function installRegisteredValidatorAcl({ctx,api,dbUrl,sha,readFile}){
 assertLoopback(api,dbUrl);
 await assertValidatorAcl(ctx,false);
 const bytes=await readFile('supabase/migrations/20270102011712_cp_crm_repo_audit_board_validator_acl_01b.sql');
 assert.equal(sha(bytes),'b48b394de846f2c62e9ada6a724457a7d71ef43f999b01577dfb1100816ede65');
 assert.equal(bytes.length,2459);
 await ctx.sql(bytes.toString('utf8'));
 await assertValidatorAcl(ctx,true);
 console.log('EXACT_REGISTERED_VALIDATOR_ACL_BEFORE_ROW_CORE_PASS');
}
