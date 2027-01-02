import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';

const sources=[
 ['supabase/migrations/20261230060916_cp_crm_profile_settings_01b.sql','e83fc29a4867e1d1f2f0899b4105840584b60ed92362dbcfc748ccd74eaf2591'],
 ['supabase/migrations/20261230092231_cp_crm_profile_settings_01d.sql','a0e30b77bf42688632c5062f9f7acaf8d3674acb1ba7f0be67bfe05ab98dae9d'],
 ['sql/cp-board-profile-notifications-18/apply.sql','73c51f4052140f46e18b211c263c60fd96a88fbb0aa633ad0a3e256fb69d241e'],
 ['sql/cp-board-profile-notifications-19/apply.sql','c3a043851c0e7126c69ce4b6d3f61f4e86e922dadcdf95df367741ff8623195b']
];
const prerequisites={
 'private.wm_board_update_social_scope_v1(uuid,uuid,bigint,text)':'62a16b1981f4e7c2bd87b68bed699fa2',
 'private.wm_board_feed_badge_v1(uuid)':'acd30e2d82ec336f4fe4fe03d41dfe81',
 'public.wm_board_update_reminders_inbox_v1(uuid)':'278f1e2914364bd0e8ffd402f7781b66',
 'public.wm_set_board_cell(uuid,uuid,jsonb)':'3e5de0f2f70ed485269574b059ef3470',
 'public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb)':'86e57756ee28e512f6405b07182f5eda',
 'public.wm_update_board_item(uuid,text,text,uuid,date,text)':'a0529385cbbe3f098a07c75efa8a39a3',
 'public.wm_add_board_item(uuid,uuid,text)':'a508a3f9cf6ca125ea4a6dc1ff17864f',
 'public.wm_create_board_configured(text,text,jsonb)':'c48d2103879276db477c1fa0265e8097',
 'public.work_board_seed_default_columns(uuid,uuid)':'5f96adaca454efccbae77f89a40c5976',
 'public.wm_board_update_post_mentions_v1(uuid,uuid,uuid,text,jsonb,jsonb,uuid[])':'50bf4443ce0bf8b4020335278d718e34',
 'public.wm_r142_item_update_post_v1(uuid,uuid,text)':'1296d591c2dd6a062c12e74b18e826bf',
 'private.wm_board_update_mention_people_v1(uuid)':'ba6cac2f872306c8fb684534a37f0ee9',
 'private.wm_board_update_mentions_commit_v1(uuid,bigint,uuid,uuid[],boolean)':'b02b09ada441c0f9e622f8bc2100a9b3',
 'private.wm_board_update_mentions_rows_v1(bigint,uuid)':'18fa3edebc2677b7ff033aa0c8c35929',
 'public.wm_board_item_feed_subscription_v1(uuid,uuid,uuid,boolean)':'e1590139d9fb41acf3073a629f4358be',
 'public.wm_board_subitems_mutate_v2(uuid,uuid,text,uuid,timestamptz,jsonb)':'a6bba31ec72bfa1c385f96656427f927',
 'public.wm_board_subitem_update_mutate_v1(uuid,uuid,uuid,text,uuid,text)':'e1053f531a75a359219a61b9e002f269'
};
const notifications={
 'private.apsyntra_own_profile_details_actor_v1(uuid)':'27eb6406d1afe3e2a506418e92be0189',
 'public.apsyntra_own_board_mention_preferences_set_v1(uuid,bigint,boolean,uuid)':'dde79a16337587eb3cbe47789a78924b',
 'private.apsyntra_board_activity_enabled_v1(uuid,uuid,uuid,text)':'1ad5674f94060cc1fdf5299178e6bd38',
 'private.apsyntra_board_activity_inbox_v2(uuid,uuid)':'173b5a421126e5ed2e7bf93613ecd287',
 'public.apsyntra_own_board_activity_preferences_set_v2(uuid,bigint,boolean,boolean,boolean,boolean,boolean,boolean)':'4beecd9b447beeff2d6242016a1b3fbd',
 'public.wm_board_update_inbox_v4(uuid)':'6c39ff73c632a650fc7a84f61b09e5cb',
 'public.wm_board_update_inbox_v3(uuid)':'3f3283774174785f83fad838e68b436d',
 'public.wm_board_activity_notification_read_v1(uuid,uuid)':'305bdb8e62f597f5e79ca65f16daa8d9',
 'private.apsyntra_board_activity_on_assignment_v2()':'6e5a78b0a0b3c7323e8232014f5dfd06',
 'private.apsyntra_board_activity_on_update_v2()':'e5c57231d58870e9f4b73eb3d07e6a39'
};
// Only these five exact registered source bodies use LF where the installed
// routine stores CRLF. Require the independently matched normalized LF digest;
// all other signatures continue to require exact raw body MD5.
const lfOnly={
 'private.wm_board_feed_badge_v1(uuid)':'84cf7dcd683c8f6b7649894284c2a86d',
 'public.wm_board_subitems_mutate_v2(uuid,uuid,text,uuid,timestamptz,jsonb)':'bea00ab7ecd1f47c20be9919c64c8f16',
 'public.wm_board_subitem_update_mutate_v1(uuid,uuid,uuid,text,uuid,text)':'e7d2c37cf7e05eef233c44964cc5eb7f',
 // Exact Updates11 source bodies verified independently against live LF digests.
 'private.wm_board_update_mention_people_v1(uuid)':'9d9bb8b16ea83880d2b226faa171b90a',
 'private.wm_board_update_mentions_commit_v1(uuid,bigint,uuid,uuid[],boolean)':'841aacb07940e3cc342beff0fffc7232'
};
// Exact current live catalog: public signed RPCs have direct authenticated
// EXECUTE; private helpers and historical seeder remain owner-only.
const publicPath=new Set([
 'public.wm_set_board_cell(uuid,uuid,jsonb)',
 'public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb)',
 'public.wm_update_board_item(uuid,text,text,uuid,date,text)',
 'public.wm_add_board_item(uuid,uuid,text)',
 'public.wm_create_board_configured(text,text,jsonb)',
 'public.work_board_seed_default_columns(uuid,uuid)'
]);
const invoker=new Set([
 'private.apsyntra_own_profile_details_actor_v1(uuid)',
 'private.apsyntra_board_activity_enabled_v1(uuid,uuid,uuid,text)',
 'private.apsyntra_board_activity_inbox_v2(uuid,uuid)'
]);
async function verifyBodies(first, expected){
 for(const [identity,body] of Object.entries(expected)){
  const r=await first(`select md5(prosrc) body,md5(replace(prosrc,E'\\r\\n',E'\\n')) lf,
   proowner::regrole::text owner,proacl::text acl,prosecdef secdef,proconfig config from pg_proc where oid=to_regprocedure($1)`,[identity]);
  assert.ok(r,'Missing exact installed prerequisite: '+identity);
  if(Object.hasOwn(lfOnly,identity))assert.equal(r.lf,lfOnly[identity],'Exact registered LF body: '+identity);
  else assert.equal(r.body,body,'Exact installed raw body: '+identity);
  const signed=identity.startsWith('public.')&&!identity.startsWith('public.work_board_seed_default_columns(');
  assert.equal(r.owner,'postgres',identity);
  assert.equal(r.acl,signed?'{postgres=X/postgres,authenticated=X/postgres}':'{postgres=X/postgres}',identity);
  assert.equal(r.secdef,!invoker.has(identity),identity);
  assert.deepEqual(r.config,publicPath.has(identity)?['search_path=public']:['search_path=""'],identity);
 }
}
export async function verifyNotificationCatalog({first,sql}){
 await verifyBodies(first,notifications);
 for(const [table,name,action,body,def] of [
  ['public.work_board_items','apsyntra_board_activity_on_assignment_v2','AFTER INSERT OR UPDATE OF assignee_id','6e5a78b0a0b3c7323e8232014f5dfd06','6368f1890757f24ba59bbf8bcbfb4d41'],
  ['public.work_board_item_updates','apsyntra_board_activity_on_update_v2','AFTER INSERT','e5c57231d58870e9f4b73eb3d07e6a39','5b852509773c7aef84e1ccf4b2c54c46']
 ]){
  const r=await first(`select pg_get_triggerdef(t.oid) trigger, t.tgenabled enabled,md5(p.prosrc) body,
  md5(pg_get_functiondef(p.oid)) def,p.proowner::regrole::text owner,p.proacl::text acl,p.prosecdef secdef,p.proconfig config
  from pg_trigger t join pg_proc p on p.oid=t.tgfoid where t.tgrelid=$1::regclass and t.tgname=$2 and not t.tgisinternal`,[table,name]);
  assert.deepEqual(r,{trigger:`CREATE TRIGGER ${name} ${action} ON ${table} FOR EACH ROW EXECUTE FUNCTION private.${name}()`,enabled:'O',body,def,owner:'postgres',acl:'{postgres=X/postgres}',secdef:true,config:['search_path=""']});
 }
 const privateTables=(await sql(`select relname,relrowsecurity rls,has_table_privilege('authenticated',c.oid,'SELECT') auth_read,
  has_table_privilege('anon',c.oid,'SELECT') anon_read from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='private' and relname in ('apsyntra_board_activity_notifications_v1','apsyntra_board_desktop_preferences_v1','apsyntra_board_mention_mutes','apsyntra_board_mention_preferences') order by relname`)).rows;
 assert.equal(privateTables.length,4);assert.ok(privateTables.every(r=>r.rls&&!r.auth_read&&!r.anon_read));
}
export async function verifySourceFiles(){
 for(const [path,hash] of sources){
  const bytes=await readFile(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),hash,path);
 }
}
// Four exact registered versions; source paths 18/19 are intentionally separate
// from the migration directory but their live ledger dates are verified.
const ledgerVersions=['20261230060916','20261230092231','20270101142102','20270101162158'];
const updates11='supabase/migrations/20261230180000_cp_board_updates_11_monday.sql';
const v3='public.wm_board_update_inbox_v3(uuid)';
function replayVersion(path){
 const index=sources.findIndex(([file])=>file===path);
 if(index>=0)return ledgerVersions[index];
 const m=path.match(/\/(\d{14})_/);
 assert.ok(m,path+' missing explicit registered version');
 return m[1];
}
export function mergeReplayManifest(original){
 const entries=Object.entries(original);
 assert.equal(entries.length,67);
 assert.equal(new Set(entries.map(([p])=>replayVersion(p))).size,67);
 assert.deepEqual(entries.map(([p])=>replayVersion(p)),entries.map(([p])=>replayVersion(p)).sort(),'Original67 chronology changed');
 assert.ok(sources.every(([p])=>!Object.hasOwn(original,p)));
 const merged=[...entries,...sources].sort((a,b)=>replayVersion(a[0]).localeCompare(replayVersion(b[0])));
 assert.equal(merged.length,71);assert.equal(new Set(merged.map(([p])=>replayVersion(p))).size,71);
 const extras=new Set(sources.map(([p])=>p));
 assert.deepEqual(merged.filter(([p])=>!extras.has(p)),entries,'Original67 order/bytes changed');
 assert.deepEqual(merged.slice(-3).map(([p])=>p),['supabase/migrations/20270101135046_cp_board_match_position_01.sql',sources[2][0],sources[3][0]]);
 const pos=Object.fromEntries(merged.map(([p],i)=>[p,i]));
 assert.ok(pos[sources[0][0]]<pos[sources[1][0]]&&pos[sources[1][0]]<pos[updates11]);
 return Object.fromEntries(merged);
}
async function requireRelations(first,relations){
 for(const relation of relations){
  assert.equal((await first('select to_regclass($1) is not null present',[relation])).present,true,'Missing real prerequisite '+relation);
 }
}
async function requireRoutine(first,identity,expected){
 const r=await first('select md5(prosrc) body,proowner::regrole::text owner from pg_proc where oid=to_regprocedure($1)',[identity]);
 assert.ok(r,'Missing staged prerequisite '+identity);
 assert.equal(r.owner,'postgres');
 if(expected)assert.equal(r.body,expected,'Source-order routine body '+identity);
}
// Verify chronology before/after real registered SQL, never change a function
// to bypass a dependency. Installer's original four SQL bodies remain intact.
export async function verifyNotificationReplayStep({first},file,stage){
 const idx=sources.findIndex(([p])=>p===file);
 if(stage==='before'){
  if(idx===0){
   await requireRelations(first,['public.profiles','public.workspace_members','private.apsyntra_employee_job_titles','private.tt_employee_departments','private.apsyntra_org_team_members','private.apsyntra_org_teams']);
   await requireRoutine(first,'private.ws01_signed_actor_session()','c9e969c34bc95d13e3cf4d5831958e3e');
   await requireRoutine(first,'public.current_workspace_id(uuid)','09728696993bcbafa966acf39fcc69e3');
  }else if(idx===1){
   await requireRoutine(first,'private.apsyntra_own_profile_details_actor_v1(uuid)',notifications['private.apsyntra_own_profile_details_actor_v1(uuid)']);
   await requireRelations(first,['public.workspace_members','public.work_boards','public.work_board_items','public.work_board_item_updates','private.wm_board_update_mentions_v1']);
   await requireRoutine(first,'private.wm_r142_ordinary_board_v1(uuid,text)');
   await requireRoutine(first,'private.wm_board_update_social_scope_v1(uuid,uuid,bigint,text)');
   await requireRoutine(first,'private.wm_board_feed_badge_v1(uuid)');
   await requireRoutine(first,'public.wm_board_update_reminders_inbox_v1(uuid)');
   assert.equal((await first('select to_regprocedure($1) is null absent',[v3])).absent,true,'Profile01D v3 must not already exist in registered chronology');
  }else if(file===updates11){
   await requireRoutine(first,v3,'c4e48aeae8f0ae3cec0b5158302f2e07');
   await requireRelations(first,['private.apsyntra_board_mention_preferences','private.apsyntra_board_mention_mutes']);
  }else if(idx===2){
   await requireRoutine(first,v3,'0409b76ce7190e8189b10545ec0ca6c7');
   await requireRelations(first,['private.wm_board_update_replies_v1','private.wm_board_update_reactions_v1','private.wm_board_update_mentions_v1','private.wm_board_discussion_mentions_v1','private.wm_board_discussion_posts_v1','private.wm_board_discussion_replies_v1']);
  }else if(idx===3){
   await requireRoutine(first,v3,notifications[v3]);
   await requireRelations(first,['private.apsyntra_board_desktop_preferences_v1','private.apsyntra_board_activity_notifications_v1','private.wm_board_item_feed_preferences_v1','private.wm_board_feed_preferences_v1','private.wm_board_main_grants']);
  }
 }else if(stage==='after'){
  if(idx===0)await requireRoutine(first,'private.apsyntra_own_profile_details_actor_v1(uuid)',notifications['private.apsyntra_own_profile_details_actor_v1(uuid)']);
  else if(idx===1)await requireRoutine(first,v3,'c4e48aeae8f0ae3cec0b5158302f2e07');
  else if(file===updates11)await requireRoutine(first,v3,'0409b76ce7190e8189b10545ec0ca6c7');
  else if(idx===2||idx===3)await requireRoutine(first,v3,notifications[v3]);
  if(idx>=0||file===updates11)console.log('NOTIFICATION_REGISTERED_REPLAY_ORDER_PASS',file);
 }
}
export async function verifyNotificationSourcesInstalled(ctx){
 const {first,sql}=ctx;
 await verifyBodies(first,prerequisites);
 for(const relation of ['public.profiles','public.workspace_members','public.work_boards','public.work_board_items','public.work_board_item_updates','private.wm_board_update_replies_v1','private.wm_board_update_reactions_v1','private.wm_board_update_mentions_v1','private.wm_board_discussion_mentions_v1','private.wm_board_discussion_posts_v1','private.wm_board_discussion_replies_v1','private.wm_board_item_feed_preferences_v1','private.wm_board_feed_preferences_v1','private.wm_board_main_grants','private.wm_board_subitems_v1','private.wm_board_subitem_updates_v1','private.apsyntra_employee_job_titles','private.tt_employee_departments','private.apsyntra_org_team_members','private.apsyntra_org_teams']){
  assert.equal((await first('select to_regclass($1) is not null present',[relation])).present,true,'Missing real prerequisite '+relation);
 }
 // The separate temporary 71-source replay already installed all four exact
 // source files in registered chronology. Recheck bytes and final catalog only.
 await verifySourceFiles();
 await sql("notify pgrst,'reload schema'");
 await verifyNotificationCatalog(ctx);
 console.log('NOTIFICATIONS19_EXACT_REGISTERED_SOURCE_PASS sources=4 native_prerequisites='+Object.keys(prerequisites).length);
}
export async function notificationSnapshot({first}){
 return first(`select
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from private.apsyntra_board_activity_notifications_v1 x) notifications,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by workspace_id,user_id)::text,'[]')) from private.apsyntra_board_desktop_preferences_v1 x) activity_preferences,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by workspace_id,user_id)::text,'[]')) from private.apsyntra_board_mention_preferences x) mention_preferences,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by workspace_id,user_id,board_id)::text,'[]')) from private.apsyntra_board_mention_mutes x) mutes,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by actor_id,item_id)::text,'[]')) from private.wm_board_item_feed_preferences_v1 x) subscriptions,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_item_updates x) updates,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from private.wm_board_update_mentions_v1 x) mentions,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_boards x) boards,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_groups x) groups,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_items x) items,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from public.work_board_events x) board_events,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by item_id,column_id)::text,'[]')) from public.work_board_item_values x) cells,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from private.wm_board_subitems_v1 x) subitems,
 (select md5(coalesce(jsonb_agg(to_jsonb(x) order by id)::text,'[]')) from private.wm_board_subitem_updates_v1 x) subitem_updates`);
}
// Exact current signed inbox contracts emit these two request-time fields
// using statement_timestamp(). Validate them against real DB-clock bounds;
// compare all remaining nested business fields, including persisted timestamps.
function isoMillis(value){
 assert.equal(typeof value,'string');
 assert.match(value,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/);
 const ms=Date.parse(value);assert.ok(Number.isFinite(ms),'Invalid observed ISO timestamp');
 return ms;
}
export function compareInboxSemantics(v3,v4,bounds3,bounds4){
 function split(receipt,bounds){
  const {desktopObservedAt,activities,feedBadge,...remaining}=receipt;
  const {asOf,...badge}=feedBadge;
  const a=isoMillis(asOf),d=isoMillis(desktopObservedAt);
  const start=isoMillis(bounds.start),end=isoMillis(bounds.end);
  assert.ok(start<=end,'DB clock observation bounds reversed');
  assert.ok(a>=start&&a<=end,'feedBadge.asOf outside signed request DB bounds');
  assert.ok(d>=start&&d<=end,'desktopObservedAt outside signed request DB bounds');
  return {at:a,desktop:d,semantic:{...remaining,feedBadge:badge}};
 }
 const old=split(v3,bounds3),next=split(v4,bounds4);
 assert.ok(next.at>=old.at,'feedBadge.asOf moved backwards');
 assert.ok(next.desktop>=old.desktop,'desktopObservedAt moved backwards');
 assert.deepEqual(next.semantic,old.semantic,'v4 changed preexisting non-activity projections');
}
export async function checkNotificationArm(ctx,arm){
 const {first,sql,actor,rpc,expect,request,ws}=ctx;
 await verifyNotificationCatalog(ctx);
 const owner=await actor('notification-owner-'+arm,{role:'admin'});
 const editor=await actor('notification-editor-'+arm,{role:'employee'});
 const follower=await actor('notification-follower-'+arm,{role:'employee'});
 const viewer=await actor('notification-viewer-'+arm,{role:'viewer'});
 const foreign=await actor('notification-foreign-'+arm,{member:false});
 const revoked=await actor('notification-revoked-'+arm,{role:'employee'});
 const board=expect(await rpc(owner,'wm_create_board_configured',{p_name:'Notification '+arm+' '+randomUUID(),p_description:'Disposable real signed test',p_columns:[{name:'Custom People fixture',data_type:'people',config:{}}]}));
 const group=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[board])).id;
 // Same private disposable membership fixture pattern as certified primary test.
 // Every exercised write/read uses the signed actor; no modified Auth/RLS function.
 for(const [person,role] of [[editor,'editor'],[follower,'viewer'],[viewer,'viewer'],[revoked,'editor']])await sql('insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,$3,$4)',[board,person.id,role,owner.id]);
 const item=expect(await rpc(owner,'wm_add_board_item',{p_board_id:board,p_group_id:group,p_title:'Owned notification item'}));
 const custom=(await first("select id from public.work_board_columns where board_id=$1 and name='Custom People fixture' and system_key is null",[board])).id;
 const getPref=async person=>expect(await rpc(person,'apsyntra_own_board_desktop_preferences_v1',{p_workspace_id:ws}));
 const setPref=async(person,changes)=>{
  const prev=await getPref(person),next={...prev.activity,...changes};
  const out=expect(await rpc(person,'apsyntra_own_board_activity_preferences_set_v2',{p_workspace_id:ws,p_expected_revision:prev.revision,p_own_reply:next.own_reply,p_thread_reply:next.thread_reply,p_reactions:next.reactions,p_owned:next.owned,p_subscribed:next.subscribed,p_assigned:next.assigned}));
  assert.deepEqual(out.activity,next);assert.equal(Number(out.revision),Number(prev.revision)+1);assert.deepEqual(await getPref(person),out);
 };
 for(const p of [owner,editor,follower]){const r=await getPref(p);assert.equal(r.activity.owned,false);assert.equal(r.activity.subscribed,false);assert.equal(r.activity.assigned,false);}
 const eventRows=async()=> (await sql('select id,recipient_id,actor_id,item_id,kind,update_id::text,reply_id,read_at::text,event_key from private.apsyntra_board_activity_notifications_v1 where board_id=$1 order by created_at,id',[board])).rows;
 const assertEvents=async n=>assert.equal((await eventRows()).length,n);
 const itemSnapshot=()=>first('select id,title,status,assignee_id,due_date::text,notes from public.work_board_items where id=$1',[item]);
 // Canonical native item assignment API takes UUID directly (distinct from legacy cell setter).
 const assign=async value=>{
  const prev=await itemSnapshot();
  const args={p_item_id:item,p_title:prev.title,p_status:prev.status,p_assignee_id:value,p_due_date:prev.due_date,p_notes:prev.notes};
  assert.equal(expect(await rpc(editor,'wm_update_board_item',args),204),null);
  assert.deepEqual(await itemSnapshot(),{...prev,assignee_id:value});
 };
 await assign(owner.id);await assertEvents(0);await assign(null);
 await setPref(owner,{owned:true,assigned:true});
 await setPref(editor,{assigned:true});
 await setPref(follower,{subscribed:true});
 await assign(owner.id);await assertEvents(1);
 const assigned=(await eventRows())[0];
 assert.equal(assigned.recipient_id,owner.id);assert.equal(assigned.actor_id,editor.id);assert.equal(assigned.item_id,item);
 assert.equal(assigned.kind,'assigned');assert.equal(assigned.update_id,null);assert.equal(assigned.reply_id,null);
 await assign(owner.id);await assertEvents(1);await assign(null);await assign(editor.id);await assign(null);await assertEvents(1);
 // Modern People cells remain independent of the canonical parent assignment.
 const writeCell=async(useCAS,value,expected=null)=>expect(await rpc(editor,useCAS?'wm_set_board_cell_if_current':'wm_set_board_cell',{p_item_id:item,p_column_id:custom,p_value:value,...(useCAS?{p_expected_value:expected}:{})}),204);
 await writeCell(false,[owner.id]);await writeCell(true,[follower.id],[owner.id]);
 assert.deepEqual((await first('select value from public.work_board_item_values where item_id=$1 and column_id=$2',[item,custom])).value,[follower.id]);
 const beforeStale=await notificationSnapshot(ctx);
 const beforeStaleItem=await itemSnapshot();
 const beforeStaleCell=await first('select to_jsonb(v) value from public.work_board_item_values v where item_id=$1 and column_id=$2',[item,custom]);
 const beforeStaleEvents=await first('select count(*)::text n from public.work_board_events where board_id=$1',[board]);
 const stale=await rpc(editor,'wm_set_board_cell_if_current',{p_item_id:item,p_column_id:custom,p_value:[owner.id],p_expected_value:[owner.id]});
 assert.equal(stale.status,409);assert.equal(stale.body?.code,'PT409');assert.deepEqual(await notificationSnapshot(ctx),beforeStale);
 assert.deepEqual(await itemSnapshot(),beforeStaleItem);
 assert.deepEqual(await first('select to_jsonb(v) value from public.work_board_item_values v where item_id=$1 and column_id=$2',[item,custom]),beforeStaleCell);
 assert.deepEqual(await first('select count(*)::text n from public.work_board_events where board_id=$1',[board]),beforeStaleEvents);
 await assertEvents(1);
 const mention=async (person)=>expect(await rpc(person,'apsyntra_own_board_mention_preferences_v1',{p_workspace_id:ws,p_board_id:board,p_after_board_id:null}));
 const mute=async enabled=>{
  const before=await mention(owner);
  const out=expect(await rpc(owner,'apsyntra_own_board_mention_preferences_set_v1',{p_workspace_id:ws,p_expected_revision:before.revision,p_enabled:enabled,p_board_id:board}));
  assert.equal(Number(out.revision),Number(before.revision)+1);assert.equal(out.boardMuted,!enabled);
 };
 const inbox=async (p,version='v4')=>expect(await rpc(p,'wm_board_update_inbox_'+version,{p_workspace_id:ws}));
 const visible=async (p,version='v4')=>(await inbox(p,version)).activities.items.filter(e=>e.boardId===board);
 await mute(false);assert.equal((await visible(owner)).length,0);
 await assign(owner.id);await assign(null);await assertEvents(1);
 await mute(true);assert.equal((await visible(owner)).length,1);
 await setPref(owner,{assigned:false});await assign(owner.id);await assign(null);await assertEvents(1);
 await setPref(owner,{assigned:true});
 // Subitems are deliberately separate native storage and must not generate parent notification rows.
 const subArgs={p_board_id:board,p_parent_id:item,p_action:'create',p_id:null,p_expected_updated_at:null,p_patch:{title:'Native subitem fixture',owner_id:owner.id}};
 expect(await rpc(editor,'wm_board_subitems_mutate_v2',subArgs));
 const sub=await first("select id,updated_at::text rev from private.wm_board_subitems_v1 where parent_id=$1 and title='Native subitem fixture'",[item]);
 assert.ok(sub?.id);
 expect(await rpc(editor,'wm_board_subitems_mutate_v2',{...subArgs,p_action:'update',p_id:sub.id,p_expected_updated_at:sub.rev,p_patch:{title:'Updated subitem fixture',owner_id:follower.id}}));
 expect(await rpc(editor,'wm_board_subitem_update_mutate_v1',{p_board_id:board,p_parent_id:item,p_subitem_id:sub.id,p_action:'post',p_update_id:null,p_body:'Subitem update fixture'}));
 assert.equal((await first('select owner_id from private.wm_board_subitems_v1 where id=$1',[sub.id])).owner_id,follower.id);
 assert.equal(Number((await first('select count(*) n from private.wm_board_subitem_updates_v1 where subitem_id=$1',[sub.id])).n),1);
 await assertEvents(1);
 const subscribe=async flag=>{
  const r=expect(await rpc(follower,'wm_board_item_feed_subscription_v1',{p_workspace_id:ws,p_board_id:board,p_item_id:item,p_subscribed:flag}));
  assert.equal(r.subscribed,flag);
 };
 // Existing ordinary post and mention-specific post are distinct contracts.
 const postArgs=()=>({p_board_id:board,p_item_id:item,p_request_id:randomUUID(),p_body:'Signed mentioned update '+randomUUID(),p_rich_content:null,p_files:[],p_recipients:[owner.id]});
 const ordinaryPost=async()=>{
  const body='Signed ordinary update '+randomUUID();
  const posted=expect(await rpc(editor,'wm_r142_item_update_post_v1',{p_board_id:board,p_item_id:item,p_body:body}));
  assert.deepEqual(await first('select body,created_by from public.work_board_item_updates where id=$1 and item_id=$2',[posted.id,item]),{body,created_by:editor.id});
  return posted;
 };
 const mentionsFor=async id=>(await sql('select id,recipient_id,author_id,reply_id,notified,read_at::text,label from private.wm_board_update_mentions_v1 where update_id=$1 order by recipient_id,id',[id])).rows;
 const optional=async id=>(await eventRows()).filter(e=>e.update_id===id).map(e=>[e.kind,e.recipient_id,e.actor_id]).sort();
 const ownerAndFollower=[['owned',owner.id,editor.id],['subscribed',follower.id,editor.id]];
 await subscribe(true);
 // Retain actual r3 failure as a precise negative-control: mention endpoint requires
 // a nonempty list, and its failed transaction must leave all business/mention/event rows unchanged.
 const empty={...postArgs(),p_recipients:[]},beforeEmpty=await notificationSnapshot(ctx);
 const rejected=await rpc(editor,'wm_board_update_post_mentions_v1',empty);
 assert.equal(rejected.status,400);assert.equal(rejected.body?.code,'22023');assert.match(rejected.body?.message||'',/Invalid mention recipients/);
 assert.deepEqual(await notificationSnapshot(ctx),beforeEmpty);
 assert.equal(Number((await first('select count(*) n from public.work_board_item_updates where board_id=$1 and client_request_id=$2',[board,empty.p_request_id])).n),0);
 console.log('NOTIFICATIONS19_EMPTY_MENTION_ATOMIC_DENIAL_PASS',arm);
 const ordinary=await ordinaryPost();
 await assertEvents(3);assert.deepEqual(await optional(ordinary.id),ownerAndFollower);assert.deepEqual(await mentionsFor(ordinary.id),[]);
 const a=postArgs(),posted=expect(await rpc(editor,'wm_board_update_post_mentions_v1',a));
 const mentionRows=await mentionsFor(posted.id);
 assert.equal(mentionRows.length,1);const mandatory=mentionRows[0];
 assert.deepEqual({...mandatory,id:undefined,label:undefined},{id:undefined,label:undefined,recipient_id:owner.id,author_id:editor.id,reply_id:null,notified:true,read_at:null});
 assert.equal(typeof mandatory.label,'string');assert.ok(mandatory.label.length>0);
 assert.deepEqual(posted.mentions,[{id:owner.id,label:mandatory.label}]);
 const beforeReplay=await notificationSnapshot(ctx);
 const again=expect(await rpc(editor,'wm_board_update_post_mentions_v1',a));
 assert.equal(posted.id,again.id);assert.deepEqual(again.mentions,posted.mentions);
 assert.equal(Number((await first('select count(*) n from public.work_board_item_updates where board_id=$1 and client_request_id=$2',[board,a.p_request_id])).n),1);
 assert.deepEqual(await mentionsFor(posted.id),mentionRows);assert.deepEqual(await notificationSnapshot(ctx),beforeReplay);
 await assertEvents(5);assert.deepEqual(await optional(posted.id),ownerAndFollower);
 await subscribe(false);
 const next=await ordinaryPost();
 await assertEvents(6);assert.deepEqual(await optional(next.id),[['owned',owner.id,editor.id]]);
 assert.deepEqual(await mentionsFor(next.id),[]);
 const own=await visible(owner),subscribed=await visible(follower);
 assert.deepEqual(own.map(e=>e.id).sort(),(await eventRows()).filter(e=>e.recipient_id===owner.id).map(e=>e.id).sort());
 assert.equal(subscribed.length,2);assert.ok(subscribed.every(e=>e.kind==='subscribed'));
 assert.deepEqual(subscribed.map(e=>e.updateId).sort(),[ordinary.id,posted.id].sort());
 // A mandatory mention is a separate existing inbox projection, not an optional activity row.
 for(const version of ['v3','v4']){
  const ownerInbox=await inbox(owner,version),followerInbox=await inbox(follower,version);
  const visibleMention=ownerInbox.mentions.items.filter(e=>e.boardId===board);
  assert.equal(visibleMention.length,1);assert.equal(visibleMention[0].id,mandatory.id);assert.equal(visibleMention[0].updateId,posted.id);
  assert.equal(visibleMention[0].itemId,item);assert.equal(Number(ownerInbox.mentions.unread),1);
  assert.deepEqual(followerInbox.mentions.items.filter(e=>e.boardId===board),[]);
 }
 assert.equal(own.find(e=>e.id===assigned.id).updateId,null);
 assert.deepEqual(await visible(owner,'v3'),[]);assert.deepEqual(await visible(follower,'v3'),[]);
 const dbClock=async()=> (await first("select to_jsonb(clock_timestamp())#>>'{}' ts")).ts;
 const observedInbox=async version=>{
  const start=await dbClock(),receipt=await inbox(owner,version),end=await dbClock();
  return {receipt,bounds:{start,end}};
 };
 const oldInbox=await observedInbox('v3'),newInbox=await observedInbox('v4');
 compareInboxSemantics(oldInbox.receipt,newInbox.receipt,oldInbox.bounds,newInbox.bounds);
 console.log('NOTIFICATIONS19_INBOX_SEMANTIC_PARITY_PASS',arm);
 assert.deepEqual(await visible(viewer),[]);assert.deepEqual(await visible(editor),[]);
 const beforeDenied=await notificationSnapshot(ctx);
 expect(await request('/auth/v1/logout?scope=global',{token:revoked.token,method:'POST'}),[200,204]);
 for(const p of [null,foreign,revoked]){
  const denied=await rpc(p,'wm_board_update_inbox_v4',{p_workspace_id:ws});
  assert.ok([401,403,404].includes(denied.status),JSON.stringify({status:denied.status,code:denied.body?.code}));
 }
 for(const p of [null,foreign,viewer,revoked]){
  const denied=await rpc(p,'wm_board_activity_notification_read_v1',{p_workspace_id:ws,p_id:assigned.id});
  assert.ok([401,403,404].includes(denied.status));
 }
 for(const p of [null,foreign,viewer,revoked]){
  const deniedPost=await rpc(p,'wm_board_update_post_mentions_v1',postArgs());assert.ok([401,403,404].includes(deniedPost.status));
  const deniedSub=await rpc(p,'wm_board_subitem_update_mutate_v1',{p_board_id:board,p_parent_id:item,p_subitem_id:sub.id,p_action:'post',p_update_id:null,p_body:'Unauthorized subitem update'});assert.ok([401,403,404].includes(deniedSub.status));
 }
 assert.deepEqual(await notificationSnapshot(ctx),beforeDenied);
 const read=expect(await rpc(owner,'wm_board_activity_notification_read_v1',{p_workspace_id:ws,p_id:assigned.id}));assert.equal(read,assigned.id);
 assert.ok((await visible(owner)).find(e=>e.id===assigned.id).readAt);
 // Expose the existing legacy system Assignee mismatch, separate from actual supported canonical item-assignment.
 // Existing owner-only historical seeding helper runs ONLY against this separate disposable signed-created Board.
 const legacyBoard=expect(await rpc(owner,'wm_create_board_configured',{p_name:'Legacy assignment '+arm+' '+randomUUID(),p_description:'Disposable legacy fixture',p_columns:[]}));
 const legacyGroup=(await first('select id from public.work_board_groups where board_id=$1 order by position limit 1',[legacyBoard])).id;
 await sql("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'editor',$3)",[legacyBoard,editor.id,owner.id]);
 const legacyItem=expect(await rpc(owner,'wm_add_board_item',{p_board_id:legacyBoard,p_group_id:legacyGroup,p_title:'Legacy system Assignee fixture'}));
 await sql('select public.work_board_seed_default_columns($1,$2)',[legacyBoard,owner.id]);
 const legacyColumn=await first("select id,data_type,system_key from public.work_board_columns where board_id=$1 and system_key='assignee'",[legacyBoard]);
 assert.equal(legacyColumn.data_type,'people');
 const legacyState=async()=>first("select md5(to_jsonb(i)::text) item,(select count(*)::text from public.work_board_events where board_id=$2) events,(select count(*)::text from private.apsyntra_board_activity_notifications_v1 where board_id=$2) notifications from public.work_board_items i where i.id=$1",[legacyItem,legacyBoard]);
 const initialLegacy=await legacyState();
 for(const cas of [false,true]){
  const r=await rpc(editor,cas?'wm_set_board_cell_if_current':'wm_set_board_cell',{p_item_id:legacyItem,p_column_id:legacyColumn.id,p_value:owner.id,...(cas?{p_expected_value:null}:{})});
  assert.equal(r.status,400,'Legacy system assignment expected existing baseline cast failure, investigate any difference');
  assert.equal(r.body?.code,'22P02','Legacy system assignment exact existing SQLSTATE, not access-policy denial');
  assert.match(r.body?.message||'',/invalid input syntax for type uuid/);
  assert.deepEqual(await legacyState(),initialLegacy);
 }
 console.log('NOTIFICATIONS19_ARM_PASS',arm,JSON.stringify({canonicalAssignment:1,ownerUpdates:3,subscriberUpdates:2,mandatoryMentions:1,emptyMentionAtomicDenial:true,ordinaryNoMention:true,duplicateEvents:0,customPeopleNativeAndCAS:true,staleCAS:'PT409',legacySystemAssignmentBaselineFailure:'22P02',subitemScopeIsolated:true,readAndDenied:true}));
 return {canonicalAssignment:1,ownerUpdates:3,subscriberUpdates:2,mandatoryMentions:1,emptyMentionAtomicDenial:true,ordinaryNoMention:true,customPeopleNativeAndCAS:true,legacySystemAssignmentBaselineFailure:'22P02'};
}
