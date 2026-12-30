// Used only by canonical disposable GoTrue profile acceptance. The frozen
// Stage G replay excludes the later Board releases; replay the exact relevant
// table/routine definitions (not unrelated write/scheduler migrations).
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

export async function verifyBoardMentionPreferences({db,rpc,user,workspaceId,owner,peer,outsider,anon}){
 const load=async(file,sha)=>{
  const bytes=await readFile('supabase/migrations/'+file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
  return bytes.toString();
 };
 const slice=(source,a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start+a.length);assert.ok(start>=0&&end>start,a);return source.slice(start,end);};
 const func=(source,name)=>{const match=source.match(new RegExp('CREATE (?:OR REPLACE )?FUNCTION '+name.replaceAll('.','\\.')+'\\('));assert.ok(match,name);const end=source.indexOf('$$;',match.index+match[0].length);assert.ok(end>match.index);return source.slice(match.index,end+3);};
 const r143=await load('20261216010000_cp_wm_r143d1_group_recovery.sql','f1d283b1e57f56b81972ed8d57762b00a5304dd6b2b884ec81122bf565212a3e');
 const social=await load('20261223203107_cp_board_updates_03a.sql','46b0f65db846f3bb506414b1b83e3da10442cf44d53904074a3fd848132d1232');
 const mentions=await load('20261223203151_cp_board_updates_03b.sql','f342bc365248bee70c9cf0133a591fe381015a5dd9fc8a031f4660ff916af1b7');
 const schedules=await load('20261224004543_cp_board_updates_05.sql','2fd4ff6ca6e9cef0b04be96677cf6271422508dc9cfa15b708dcf6b382f925d0');
 const feed=await load('20261224083054_cp_board_updates_08.sql','7c1d0b03d27ce61f584ee0b7a005ef21d76319c71f9120e96786fa9544bee1fb');
 const subscriptions=await load('20261224091450_cp_board_updates_09.sql','3b4c453ba52e9324d46fb3174539fe5e9eea360c68a59a09fc578dfb97d68ff7');
 const badge=await load('20261226014546_cp_board_feed_badge_perf_01.sql','e6b6a96cd102cd056e3aed2cb30e3f6a756c761ddf2be40ecdd3728bdc8f4a48');
 await db.query([
  slice(r143,'CREATE OR REPLACE FUNCTION private.wm_r142_ordinary_board_v1','CREATE OR REPLACE FUNCTION public.wm_r142_group_appearance_v1'),
  slice(r143,'CREATE TABLE private.wm_r143_group_recovery_v2','CREATE FUNCTION private.wm_r143c_board_has_recovery_v1'),
  slice(social,'CREATE TABLE private.wm_board_update_replies_v1','-- Shared check for every read/write'),
  func(social,'private.wm_board_update_social_scope_v1'),
  slice(mentions,'CREATE TABLE private.wm_board_update_mentions_v1','CREATE FUNCTION private.wm_board_update_mention_people_v1'),
  func(mentions,'public.wm_board_update_mentions_inbox_v1'),
  slice(schedules,'CREATE TABLE private.wm_board_update_schedules_v1','-- Durable worker authority'),
  func(schedules,'public.wm_board_update_reminders_inbox_v1'),
  slice(feed,'CREATE TABLE private.wm_board_feed_preferences_v1','-- Membership is the default subscription'),
  slice(subscriptions,'CREATE TABLE private.wm_board_item_feed_preferences_v1','CREATE FUNCTION private.wm_board_item_feed_followed_v1'),
  // This exact optimized badge does not depend on the preceding Feed listing
  // or bookmarks, and is the production projection used by v2 and v3.
  badge.slice(badge.indexOf('CREATE OR REPLACE FUNCTION private.wm_board_feed_badge_v1')),
  func(subscriptions,'public.wm_board_update_inbox_v2'),
  'REVOKE ALL ON FUNCTION public.wm_board_update_inbox_v2(uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.wm_board_update_inbox_v2(uuid) TO authenticated;',
 ].join('\n'));
 await db.query(await readFile('sql/candidates/cp-crm-profile-settings-01d.sql','utf8'));
 await db.query("notify pgrst, 'reload schema'");
 const read=(who,b=null,after=null)=>rpc(who.token,'apsyntra_own_board_mention_preferences_v1',{p_workspace_id:workspaceId,p_board_id:b,p_after_board_id:after});
 const write=(who,r,e,b=null)=>rpc(who.token,'apsyntra_own_board_mention_preferences_set_v1',{p_workspace_id:workspaceId,p_expected_revision:r,p_enabled:e,p_board_id:b});
 const inbox=(who,v=3,w=workspaceId)=>rpc(who.token,'wm_board_update_inbox_v'+v,{p_workspace_id:w});
 const ok=(r,status=200)=>{assert.equal(r.status,status,JSON.stringify(r.body));return r.body;};
 const stable=r=>{const copy=structuredClone(r);delete copy.feedBadge.asOf;return copy;};
 const admin=await user('board-admin',true);
 await db.query("update public.profiles set platform_role='admin_general_manager' where id=$1",[admin.id]);
 // A genuine owner/manager of each fixture Board, and a genuine viewer.
 const boards=[];
 for(let j=0;j<3;j++){
  const board=randomUUID(),group=randomUUID(),item=randomUUID();
  await db.query('insert into public.work_boards(id,workspace_id,name) values($1,$2,$3)',[board,workspaceId,'Notification QA '+j]);
  await db.query('insert into public.work_board_groups(id,board_id,title) values($1,$2,$3)',[group,board,'Synthetic group']);
  await db.query('insert into public.work_board_items(id,board_id,group_id,title) values($1,$2,$3,$4)',[item,board,group,'Synthetic item']);
  await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'owner'),($1,$3,'viewer'),($1,$4,'owner')",[board,admin.id,peer.id,owner.id]);
  boards.push({board,item});
 }
 const [noisy,quiet,denied]=boards;
 await db.query('delete from public.work_board_members where board_id=$1 and user_id=$2',[denied.board,peer.id]);
 const before=async()=> (await db.query('select (select count(*) from public.work_board_members) memberships,(select count(*) from private.wm_board_update_mentions_v1) mentions,(select count(*) from private.wm_board_update_schedules_v1) reminders,(select count(*) from private.wm_board_update_feed_reads_v1) reads')).rows[0];
 // Seed realistic persisted mentions: 55 newer from the muted board, 12 older
 // from another Board, with a mixture of read and unread rows. No real dispatch.
 for(const [b,n,offset] of [[noisy,55,100],[quiet,12,0]])for(let i=0;i<n;i++){
  const at=new Date(Date.UTC(2026,0,1,0,offset+i)).toISOString();
  const update=(await db.query('insert into public.work_board_item_updates(board_id,item_id,body,created_by,created_at) values($1,$2,$3,$4,$5) returning id',[b.board,b.item,'Synthetic notification',admin.id,at])).rows[0].id;
  await db.query('insert into private.wm_board_update_mentions_v1(update_id,recipient_id,label,author_id,created_at,read_at) values($1,$2,$3,$4,$5,$6)',[update,peer.id,'Viewer',admin.id,at,i%3===0?at:null]);
  if(i===0&&b===noisy)await db.query("insert into private.wm_board_update_schedules_v1(id,workspace_id,board_id,item_id,actor_id,kind,target_update_id,due_at,next_attempt_at,status,delivered_at) values($1,$2,$3,$4,$5,'reminder',$6,$7,$7,'delivered',$7)",[randomUUID(),workspaceId,b.board,b.item,peer.id,update,at]);
 }
 const original=await before();
 for(const who of [owner,peer,admin]){
  assert.deepEqual(stable(ok(await inbox(who))),stable(ok(await inbox(who,2))));
  assert.equal(ok(await read(who)).mentionsEnabled,true);
 }
 const initial=ok(await inbox(peer));assert.equal(initial.mentions.items.length,50);assert.equal(initial.mentions.items.every(m=>m.boardId===noisy.board),true);assert.equal(initial.reminders.items.length,1);
 assert.equal(ok(await write(peer,0,true)).revision,0);
 assert.equal(ok(await write(peer,0,false,noisy.board)).boardMuted,true);
 const row=async()=> (await db.query('select revision,updated_at,xmin::text from private.apsyntra_board_mention_preferences where workspace_id=$1 and user_id=$2',[workspaceId,peer.id])).rows[0];
 const saved=await row();
 assert.equal(ok(await write(peer,0,false,noisy.board)).revision,1);assert.deepEqual(await row(),saved);
 assert.equal(ok(await write(peer,0,false),409).code,'PT409');assert.deepEqual(await row(),saved);
 const filtered=ok(await inbox(peer));assert.equal(filtered.mentions.items.length,12);assert.equal(filtered.mentions.unread,8);assert.equal(filtered.mentions.items.every(m=>m.boardId===quiet.board),true);
 assert.deepEqual(filtered.reminders,initial.reminders);assert.deepEqual(stable(filtered).feedBadge,stable(initial).feedBadge);
 assert.equal(ok(await write(peer,1,false)).mentionsEnabled,false);assert.equal(ok(await inbox(peer)).mentions.unread,0);
 assert.equal(ok(await write(peer,2,true)).mentionsEnabled,true);assert.equal(ok(await read(peer,noisy.board)).boardMuted,true);
 assert.equal(ok(await read(peer)).mutedBoards[0].id,noisy.board);
 assert.equal(ok(await write(peer,3,true,noisy.board)).boardMuted,false);
 assert.deepEqual(stable(ok(await inbox(peer))),stable(initial));
 for(const token of [anon,outsider.token])assert.ok((await rpc(token,'apsyntra_own_board_mention_preferences_v1',{p_workspace_id:workspaceId})).status>=400);
 assert.ok((await read(peer,denied.board)).status>=400);
 assert.ok((await write(peer,4,false,denied.board)).status>=400);
 for(const version of [2,3])assert.ok((await inbox(peer,version,randomUUID())).status>=400);
 assert.deepEqual(await before(),original,'Preference writes changed notification delivery or membership records');
 assert.equal(ok(await read(owner)).revision,0);assert.equal(ok(await read(admin)).revision,0);
 assert.equal((await db.query("select has_table_privilege('authenticated','private.apsyntra_board_mention_preferences','SELECT,INSERT,UPDATE,DELETE') allowed")).rows[0].allowed,false);
 // Page a real list of independently muted, accessible Board IDs. The
 // server receipt revision changes after another tab updates a preference.
 const paged=[];
 for(let i=0;i<51;i++){
  const id=randomUUID();await db.query('insert into public.work_boards(id,workspace_id,name) values($1,$2,$3)',[id,workspaceId,'Mute pagination QA '+i]);
  await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'viewer')",[id,peer.id]);
  paged.push(id);
  assert.equal(ok(await write(peer,4+i,false,id)).revision,5+i);
 }
 const page1=ok(await read(peer));assert.equal(page1.mutedBoards.length,50);assert.equal(page1.hasMore,true);
 const page2=ok(await read(peer,null,page1.mutedBoards.at(-1).id));assert.equal(page2.mutedBoards.length,1);assert.equal(page2.hasMore,false);
 assert.deepEqual([...page1.mutedBoards,...page2.mutedBoards].map(b=>b.id),paged.sort());
 assert.equal(ok(await write(peer,55,true,page1.mutedBoards[0].id)).revision,56);
 assert.equal(ok(await read(peer,null,page1.mutedBoards.at(-1).id)).revision,56);
 const sessionId=JSON.parse(Buffer.from(peer.token.split('.')[1],'base64url').toString()).session_id;
 await db.query('delete from auth.sessions where id=$1 and user_id=$2',[sessionId,peer.id]);
 assert.ok((await read(peer)).status>=400);assert.ok((await write(peer,4,false)).status>=400);
 console.log('PROFILE_NOTIFICATION_PREFERENCES_SIGNED_PASS exact registered Board projection, owner/viewer/manager parity, filtering before limit/count, mandatory reminder and Feed parity, no-op/replay/CAS/restore, scoped denials');
}
