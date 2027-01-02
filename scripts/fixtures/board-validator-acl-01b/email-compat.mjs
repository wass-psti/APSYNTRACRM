// Synthetic trigger compatibility only. The certified primary enforces localhost
// 54321/55432 and generated @example.invalid accounts. Never call a worker,
// scheduler, vault-secret reader, or external provider; ready=true is a disposable fixture.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
const sources=[
 ['sql/cp-board-profile-notifications-20/apply.sql','1c56672f3edfe7fb03affd9747367ce13a3d2be65929fbf53e5d6d86065fae54'],
 ['sql/cp-board-profile-notifications-21/apply.sql','2ea4329a9869a4a5f14f25fd2f91321bd64d71bf5de65c793b737e53de9f84b7']
];
export async function verifyEmailSources(){
 for(const [path,expected] of sources)assert.equal(createHash('sha256').update(await readFile(path)).digest('hex'),expected,path);
}
export function extendReplayManifest(original71){
 const entries=Object.entries(original71);
 assert.equal(entries.length,71);
 assert.equal(entries.at(-1)[0],'sql/cp-board-profile-notifications-19/apply.sql');
 assert.ok(sources.every(([p])=>!Object.hasOwn(original71,p)));
 return Object.fromEntries([...entries,...sources]);
}
const triggers=[
 ['public.work_board_items','apsyntra_board_email_assignment_v1','fc021e30bcd36f3a95ad32edeb50ffcd'],
 ['private.wm_board_discussion_mentions_v1','apsyntra_board_email_discussion_mention_v1','65170231e59d5c89e23a3183069233a6'],
 ['private.wm_board_update_mentions_v1','apsyntra_board_email_mention_v1','65170231e59d5c89e23a3183069233a6'],
 ['private.wm_board_update_schedules_v1','apsyntra_board_email_reminder_v1','42890aa3e8d12210d532172f962f51bb'],
 ['private.wm_board_update_replies_v1','apsyntra_board_email_reply_v1','b68affdc86a244b8b17e21366f0981c8'],
 ['public.work_board_item_updates','apsyntra_board_email_update_v1','3b2a9eb462f62f801a032e41984e88be']
];
export async function verifyEmailCatalog({first,sql}){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 // A schedule must never be installed or invoked, even in synthetic tests.
 assert.equal((await first("select to_regprocedure('private.apsyntra_board_email_tick_v1()') is null absent")).absent,true);
 if((await first("select to_regclass('cron.job') is not null present")).present)
  assert.equal(Number((await first("select count(*) n from cron.job where jobname='apsyntra-board-email-worker-v1'")).n),0);
 for(const [relation,name,body] of triggers){
  const row=await first(`select t.tgenabled enabled,md5(p.prosrc) body,p.proowner::regrole::text owner,
   p.proacl::text acl,p.prosecdef secdef,p.proconfig config from pg_trigger t join pg_proc p on p.oid=t.tgfoid
   where not t.tgisinternal and t.tgrelid=$1::regclass and t.tgname=$2`,[relation,name]);
  assert.deepEqual(row,{enabled:'O',body,owner:'postgres',acl:'{postgres=X/postgres}',secdef:true,config:['search_path=""']},name);
 }
 const tables=(await sql(`select relname,relrowsecurity rls,
 has_table_privilege('authenticated',c.oid,'SELECT') auth_read,
 has_table_privilege('anon',c.oid,'SELECT') anon_read,
 has_table_privilege('service_role',c.oid,'SELECT') service_read
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='private' and relname in ('apsyntra_board_email_preferences_v1','apsyntra_board_email_worker_state_v1','apsyntra_board_email_queue_v1') order by relname`)).rows;
 assert.equal(tables.length,3);assert.ok(tables.every(r=>r.rls&&!r.auth_read&&!r.anon_read&&!r.service_read));
 const mute=(await first("select proowner::regrole::text owner,prosecdef secdef,proconfig config,has_function_privilege('authenticated',oid,'execute') auth_exec from pg_proc where oid=to_regprocedure('private.apsyntra_board_mention_preferences_snapshot_v1(uuid,uuid,uuid,uuid)')"));
 assert.deepEqual(mute,{owner:'postgres',secdef:false,config:['search_path=""'],auth_exec:false});
}
export async function emailSnapshot({first}){
 return first(`select
 (select md5(coalesce(jsonb_agg(to_jsonb(q) order by id)::text,'[]')) from private.apsyntra_board_email_queue_v1 q) queue,
 (select md5(coalesce(jsonb_agg(to_jsonb(p) order by workspace_id,user_id)::text,'[]')) from private.apsyntra_board_email_preferences_v1 p) prefs,
 (select ready from private.apsyntra_board_email_worker_state_v1 where singleton) ready`);
}
export async function checkEmailArm(ctx,arm){
 const {first,sql,actor,rpc,expect,request,ws}=ctx;
 await verifyEmailCatalog(ctx);
 assert.equal((await first("select ready from private.apsyntra_board_email_worker_state_v1 where singleton")).ready,false);
 const owner=await actor('email-owner-'+arm,{role:'admin'});
 const editor=await actor('email-editor-'+arm,{role:'employee'});
 const follower=await actor('email-follower-'+arm,{role:'employee'});
 const mentionOnly=await actor('email-mention-'+arm,{role:'viewer'});
 const foreign=await actor('email-foreign-'+arm,{member:false});
 const revoked=await actor('email-revoked-'+arm,{role:'employee'});
 const board=expect(await rpc(owner,'wm_create_board_configured',{p_name:'Email fixture '+arm+' '+randomUUID(),p_description:'Synthetic disposable queue test',p_columns:[{name:'Custom People email fixture',data_type:'people',config:{}}]}));
 const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
 for(const [person,role] of [[editor,'editor'],[follower,'viewer'],[mentionOnly,'viewer'],[revoked,'editor']])await sql('insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,$3,$4)',[board,person.id,role,owner.id]);
 const item=expect(await rpc(owner,'wm_add_board_item',{p_board_id:board,p_group_id:group,p_title:'Email scope fixture'}));
 const column=(await first("select id from public.work_board_columns where board_id=$1 and name='Custom People email fixture' and system_key is null",[board])).id;
 const pref=async person=>expect(await rpc(person,'apsyntra_own_board_email_preferences_v1',{p_workspace_id:ws}));
 const zero={mention:false,owned:false,subscribed:false,own_reply:false,thread_reply:false,assigned:false,reminder:false};
 for(const p of [owner,editor,follower,mentionOnly]){
  const r=await pref(p);assert.equal(r.actorId,p.id);assert.equal(r.workspaceId,ws);assert.equal(r.deliveryReady,false);assert.equal(Number(r.revision),0);assert.deepEqual(r.events,zero);
 }
 const set=async(person,changes)=>{
  const prev=await pref(person),next={...prev.events,...changes};
  const out=expect(await rpc(person,'apsyntra_own_board_email_preferences_set_v1',{p_workspace_id:ws,p_expected_revision:prev.revision,p_events:next}));
  assert.deepEqual(out.events,next);assert.equal(Number(out.revision),Number(prev.revision)+1);assert.deepEqual(await pref(person),out);
 };
 await set(owner,{assigned:true,owned:true,mention:true});
 await set(follower,{subscribed:true});
 await set(mentionOnly,{mention:true});
 const queue=async()=> (await sql(`select id,workspace_id,recipient_id,board_id,item_id,update_id::text,reply_id,discussion_id::text,schedule_id,kind,event_key,status,attempts,lease_id,lease_until,finished_at
 from private.apsyntra_board_email_queue_v1 where board_id=$1 order by event_key,recipient_id`,[board])).rows;
 const expectQueue=async n=>{
  const rows=await queue();assert.equal(rows.length,n);
  assert.equal(new Set(rows.map(r=>r.recipient_id+'/'+r.event_key)).size,n);
  assert.ok(rows.every(r=>r.workspace_id===ws&&r.board_id===board&&r.item_id===item&&r.status==='pending'&&r.attempts===0&&r.lease_id===null&&r.lease_until===null&&r.finished_at===null&&r.reply_id===null&&r.discussion_id===null&&r.schedule_id===null));
  return rows;
 };
 const assign=async(person,value)=>{
  const current=await first('select title,status,due_date::text,notes from public.work_board_items where id=$1',[item]);
  return rpc(person,'wm_update_board_item',{p_item_id:item,p_title:current.title,p_status:current.status,p_assignee_id:value,p_due_date:current.due_date,p_notes:current.notes});
 };
 expect(await assign(editor,owner.id),204);expect(await assign(editor,null),204);await expectQueue(0);
 const stale=await rpc(owner,'apsyntra_own_board_email_preferences_set_v1',{p_workspace_id:ws,p_expected_revision:0,p_events:zero});
 assert.equal(stale.status,409);assert.equal(stale.body?.code,'PT409');assert.equal((await pref(owner)).events.assigned,true);
 const muteList=async (person,after=null,b=null)=>expect(await rpc(person,'apsyntra_own_board_mention_preferences_v1',{p_workspace_id:ws,p_board_id:b,p_after_board_id:after}));
 assert.deepEqual((await muteList(owner)).mutedBoards,[]);assert.equal(Number((await muteList(owner)).mutedTotal),0);
 const mute=async (enabled)=>{
  const before=await muteList(owner,null,board);
  assert.equal(before.mutedTotal,null);
  const out=expect(await rpc(owner,'apsyntra_own_board_mention_preferences_set_v1',{p_workspace_id:ws,p_expected_revision:before.revision,p_enabled:enabled,p_board_id:board}));
  assert.equal(out.boardMuted,!enabled);assert.equal(out.mutedTotal,null);
 };
 // ONLY direct synthetic readiness fixture, no real worker credential or RPC.
 await sql("update private.apsyntra_board_email_worker_state_v1 set ready=true,checked_at=clock_timestamp() where singleton");
 try{
  assert.equal((await pref(owner)).deliveryReady,true);
  // No historical events are enqueued on readiness transition.
  await expectQueue(0);
  expect(await assign(editor,owner.id),204);
  const assignment=(await expectQueue(1))[0];
  assert.equal(assignment.recipient_id,owner.id);assert.equal(assignment.kind,'assigned');assert.equal(assignment.update_id,null);
  assert.ok(assignment.event_key.startsWith('assignment:'+item+':'));assert.match(assignment.event_key.split(':').at(-1),/^[0-9a-f-]{36}$/);
  expect(await assign(editor,owner.id),204);expect(await assign(editor,null),204);expect(await assign(editor,editor.id),204);expect(await assign(editor,null),204);
  assert.deepEqual(await expectQueue(1),[assignment]);
  await mute(false);
  const list=await muteList(owner);assert.equal(Number(list.mutedTotal),1);assert.deepEqual(list.mutedBoards.map(x=>x.id),[board]);assert.equal(list.hasMore,false);
  const after=await muteList(owner,board);assert.equal(Number(after.mutedTotal),1);assert.deepEqual(after.mutedBoards,[]);
  assert.equal(Number((await muteList(follower)).mutedTotal),0);
  expect(await assign(editor,owner.id),204);expect(await assign(editor,null),204);assert.deepEqual(await expectQueue(1),[assignment]);
  await mute(true);assert.equal(Number((await muteList(owner)).mutedTotal),0);
  // Leave in-app assignment off: email opt-in is independent.
  assert.equal((await pref(owner)).events.assigned,true);
  expect(await assign(editor,owner.id),204);expect(await assign(editor,null),204);
  let rows=await expectQueue(2);assert.ok(rows.every(r=>r.recipient_id===owner.id&&r.kind==='assigned'));
  const native=async(useCAS,value,expected=null)=>rpc(editor,useCAS?'wm_set_board_cell_if_current':'wm_set_board_cell',{p_item_id:item,p_column_id:column,p_value:value,...(useCAS?{p_expected_value:expected}:{})});
  expect(await native(false,[owner.id]),204);expect(await native(true,[follower.id],[owner.id]),204);
  assert.deepEqual((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,column])).value,[follower.id]);
  const bad=await native(true,[owner.id],[owner.id]);assert.equal(bad.status,409);assert.equal(bad.body?.code,'PT409');assert.deepEqual(await expectQueue(2),rows);
  // Private child edits and posts must not produce parent queue events.
  const a={p_board_id:board,p_parent_id:item,p_action:'create',p_id:null,p_expected_updated_at:null,p_patch:{title:'Email child fixture',owner_id:owner.id}};
  expect(await rpc(editor,'wm_board_subitems_mutate_v2',a));
  const sub=await first("select id,updated_at::text rev from private.wm_board_subitems_v1 where parent_id=$1 and title='Email child fixture'",[item]);
  assert.ok(sub?.id);
  expect(await rpc(editor,'wm_board_subitems_mutate_v2',{...a,p_action:'update',p_id:sub.id,p_expected_updated_at:sub.rev,p_patch:{owner_id:follower.id}}));
  expect(await rpc(editor,'wm_board_subitem_update_mutate_v1',{p_board_id:board,p_parent_id:item,p_subitem_id:sub.id,p_action:'post',p_update_id:null,p_body:'Synthetic email child update'}));
  assert.deepEqual(await expectQueue(2),rows);
  const subscribe=async flag=>assert.equal(expect(await rpc(follower,'wm_board_item_feed_subscription_v1',{p_workspace_id:ws,p_board_id:board,p_item_id:item,p_subscribed:flag})).subscribed,flag);
  await subscribe(true);
  const post=async()=>expect(await rpc(editor,'wm_r142_item_update_post_v1',{p_board_id:board,p_item_id:item,p_body:'Ordinary email '+randomUUID()}));
  const updateRows=async(id,expected)=>{
   const current=(await queue()).filter(r=>r.update_id===String(id));
   assert.ok(current.every(r=>r.event_key==='update:'+id));
   assert.deepEqual(current.map(r=>[r.recipient_id,r.kind]).sort(),expected.sort());
  };
  const ordinary=await post();await expectQueue(4);await updateRows(ordinary.id,[[owner.id,'owned'],[follower.id,'subscribed']]);
  const args={p_board_id:board,p_item_id:item,p_request_id:randomUUID(),p_body:'Synthetic mention email '+randomUUID(),p_rich_content:null,p_files:[],p_recipients:[owner.id,mentionOnly.id]};
  const beforeInvalid=await emailSnapshot(ctx);
  const empty=await rpc(editor,'wm_board_update_post_mentions_v1',{...args,p_recipients:[]});
  assert.equal(empty.status,400);assert.equal(empty.body?.code,'22023');assert.deepEqual(await emailSnapshot(ctx),beforeInvalid);
  const mentioned=expect(await rpc(editor,'wm_board_update_post_mentions_v1',args));
  // Owner's owned+mention collide on one recipient/event_key; distinct mention
  // recipient gets one actual mention row. No duplicate delivery on replay.
  await expectQueue(7);await updateRows(mentioned.id,[[owner.id,'owned'],[follower.id,'subscribed'],[mentionOnly.id,'mention']]);
  const exact=await emailSnapshot(ctx);
  assert.equal(expect(await rpc(editor,'wm_board_update_post_mentions_v1',args)).id,mentioned.id);
  assert.deepEqual(await emailSnapshot(ctx),exact);
  await subscribe(false);
  const last=await post();await expectQueue(8);await updateRows(last.id,[[owner.id,'owned']]);
  const beforeDenied=await emailSnapshot(ctx);
  for(const p of [null,foreign,mentionOnly]){
   const denied=await rpc(p,'wm_board_update_post_mentions_v1',{...args,p_request_id:randomUUID()});
   assert.ok([401,403,404].includes(denied.status),JSON.stringify({status:denied.status,code:denied.body?.code}));
  }
  for(const p of [null,foreign]){
   for(const req of [
    ()=>rpc(p,'apsyntra_own_board_email_preferences_v1',{p_workspace_id:ws}),
    ()=>rpc(p,'apsyntra_own_board_mention_preferences_v1',{p_workspace_id:ws,p_board_id:null,p_after_board_id:null})
   ]){const denied=await req();assert.ok([401,403,404].includes(denied.status));}
  }
  // Genuine revoked case uses the existing instrumented disposable synthetic actor only.
  expect(await request('/auth/v1/logout?scope=global',{token:revoked.token,method:'POST'}),[200,204]);
  const denied=await rpc(revoked,'wm_board_update_post_mentions_v1',{...args,p_request_id:randomUUID()});
  assert.ok([401,403,404].includes(denied.status));assert.deepEqual(await emailSnapshot(ctx),beforeDenied);
  await expectQueue(8);
  console.log('NOTIFICATIONS20_21_QUEUE_ARM_PASS',arm,JSON.stringify({assigned:2,owned:3,subscribed:2,mention:1,pending:8,noDelivery:true,duplicateReplay:0,mutedTotalExact:true,staleDenied:true,childIsolated:true}));
  return {assigned:2,owned:3,subscribed:2,mention:1,pending:8,noDelivery:true,duplicateReplay:0,mutedTotalExact:true,staleDenied:true,childIsolated:true};
 }finally{
  await sql("update private.apsyntra_board_email_worker_state_v1 set ready=false,checked_at='-infinity' where singleton");
 }
}
