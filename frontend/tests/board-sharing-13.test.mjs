/** CP-BOARD-SHARING-13: editors, Admins, crowns, shared widths, seen-by, Edited and steady counts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderBoardInviteDialog,renderInviteProfile} from '../board/collaboration/invite.js';
import {adminBoardChangeTarget} from '../workspace-board-groups.js';
import {SharedBoardWidths,changedWidths,readWidths} from '../board/presentation/shared-widths.js';
import {keepUpdateCounts,recallUpdateCounts} from '../board/presentation/update-count-cache.js';
import {loadBoardUpdateSeenBy,markBoardUpdatesSeen,seenDevice} from '../board/collaboration/board-updates-social.js';
import {normalizeEdited} from '../board/collaboration/board-update-management.js';
import {syncEssentialColumnsTheme} from '../board/presentation/team-board-theme.js';
import {setWorkspaceDirectory} from '../organization/workspace-directory.js?v=cp-ws-dir-07';
const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0'),board=id(1),workspace=id(2),creator=id(3),owner=id(4),admin=id(5),member=id(6);
const missing=Object.assign(new Error('missing'),{code:'PGRST202',status:404});
const people={status:'SIGNED_MEMBERSHIP',boardId:board,workspaceId:workspace,people:[{id:creator,name:'Cara Maker',role:'owner'},{id:owner,name:'Owen Lee',role:'owner'},{id:admin,name:'Ada Min',role:'editor'},{id:member,name:'Mel Ber',role:'editor'}]};
const directory={status:'VERIFIED_SIGNED_CANDIDATES',boardId:board,workspaceId:workspace,source:'SIGNED_MANAGER_BOARD_DIRECTORY',members:people.people.map(p=>({...p,email:p.name.split(' ')[0]+'@example.invalid',boardRole:p.role,protected:false}))};
const dialog=(facts,extra={})=>renderBoardInviteDialog({people,directory,manage:true,accessEnabled:true,ownerEnabled:true,currentUserId:owner,facts:{creatorId:creator,adminIds:[admin],admin:false,...facts},...extra});
const row=(html,who)=>html.split('<div class="aps-invite-person').find(part=>part.includes('data-r99-profile="'+who+'"'));

test('the invite list shows job titles and crowns instead of role names',()=>{
 setWorkspaceDirectory({workspaceId:workspace,people:[{id:creator,jobTitle:'Site Engineer',department:'Engineering'},{id:member,jobTitle:null,department:'Finance'}]});
 const html=dialog();
 assert.match(row(html,creator),/<small>Site Engineer<\/small>/);assert.match(row(html,member),/<small>Finance<\/small>/,'the department until a title is entered');
 assert.doesNotMatch(row(html,owner),/<small>/);
 assert.doesNotMatch(html,/>(?:Board owner|Viewer|Editor|Board viewer|Board editor)</);
 assert.equal((html.match(/aps-invite-crown is-owner/g)||[]).length,2);
 assert.match(row(html,admin),/is-candidate/,'an Admin is not an owner by default');
 setWorkspaceDirectory(null);
});
test('only an Admin can take the creator\'s crown, and Admins stay on every board',()=>{
 const asOwner=dialog();
 assert.doesNotMatch(row(asOwner,creator),/data-aps-invite-owner/);assert.match(row(asOwner,creator),/Only an Admin can take the crown/);
 assert.match(row(dialog({admin:true}),creator),/data-aps-invite-owner="[^"]+" data-owner="false"/);
 assert.doesNotMatch(row(asOwner,admin),/data-aps-invite-revoke/);assert.match(row(asOwner,admin),/Admins are on every board/);
 assert.match(row(asOwner,member),/data-aps-invite-revoke/);
 assert.match(renderInviteProfile(people.people[2],people,directory,{adminIds:[admin]}),/>Admin</);
});
test('people invited from the Admin directory become editors where asked',()=>{
 const signed={status:'VERIFIED_SIGNED_CANDIDATES',source:'SIGNED_ADMIN_BOARD_DIRECTORY',members:[{id:member,boardRole:null,updatedAt:null}]};
 assert.equal(adminBoardChangeTarget(signed,{memberId:member,action:'grant',actorId:owner,role:'editor'}).role,'editor');
 assert.equal(adminBoardChangeTarget(signed,{memberId:member,action:'grant',actorId:owner}).role,'viewer');
 assert.equal(adminBoardChangeTarget(signed,{memberId:member,action:'grant',actorId:owner,role:'owner'}),null);
});
test('column widths are read, saved and rolled back for the whole board',async()=>{
 const key='col:'+id(9);let fail=false,server={record:300};
 const api={rpc:async(name,args)=>{if(name==='wm_board_widths_read_v1')return {boardId:board,canSet:true,widths:server};if(fail)throw new Error('no');server={...server,...args.p_widths};return {boardId:board,canSet:true,widths:server};}};
 const shared=new SharedBoardWidths(api);assert.equal(shared.get(board),null);await shared.read(board);assert.deepEqual(shared.get(board),{record:300});
 await shared.save(board,{[key]:210});assert.deepEqual(server,{record:300,[key]:210});
 fail=true;await assert.rejects(shared.save(board,{record:500}));assert.equal(shared.get(board).record,300);
 assert.deepEqual(changedWidths({record:300,status:1},{record:320,status:1,'bad key':9}),{record:320});
 for(const widths of [{record:20},{record:5000},{other:100},[],null])assert.throws(()=>readWidths({boardId:board,canSet:true,widths},board));
 const old=new SharedBoardWidths({rpc:async()=>{throw missing;}});assert.equal(await old.read(board),null);assert.equal(old.known(board),false);
});
test('confirmed update counts survive a reload; zero and strangers do not',()=>{
 const saved=new Map();globalThis.localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)};
 try{
  const scope={userId:owner,workspaceId:workspace,boardId:board};assert.equal(recallUpdateCounts(scope),null);
  keepUpdateCounts(scope,{counts:new Map([[id(20),'3'],[id(21),'0']])});
  assert.deepEqual(JSON.parse([...saved.values()][0]),{[id(20)]:'3'});assert.equal(recallUpdateCounts(scope).counts.get(id(20)),'3');
  keepUpdateCounts(scope,{counts:new Map([[id(20),'0']])});assert.deepEqual(JSON.parse([...saved.values()][0]),{});
  assert.equal(recallUpdateCounts({...scope,userId:member}),null);
 }finally{delete globalThis.localStorage;}
});
test('seen marks carry the kind of device and still work with an older server',async()=>{
 const view=(coarse,fine,width)=>({matchMedia:q=>({matches:q.includes('any-pointer')?fine:coarse}),screen:{width,height:900}});
 assert.equal(seenDevice(view(false,true,1440)),'desktop');assert.equal(seenDevice(view(true,true,1440)),'desktop');assert.equal(seenDevice(view(true,false,390)),'mobile');assert.equal(seenDevice(view(true,false,820)),'tablet');
 const social={replyCount:0,reactions:{},myReaction:null,seenCount:1,seenByMe:true},names=[];
 await markBoardUpdatesSeen({rpc:async name=>{names.push(name);if(name.endsWith('v2'))throw missing;return {boardId:board,itemId:id(7),updates:[{id:'5',social}]};}},board,id(7),['5']);
 assert.deepEqual(names,['wm_board_update_seen_batch_v2','wm_board_update_seen_batch_v1']);
 const seen={id:member,name:'Mel Ber',avatarPath:null,device:'mobile',seenAt:'2026-12-31T01:00:00Z'},reply=people=>({rpc:async()=>({boardId:board,itemId:id(7),updateId:'5',total:1,people})});
 assert.equal((await loadBoardUpdateSeenBy(reply([seen]),board,id(7),'5')).people[0].device,'mobile');
 for(const bad of [{...seen,device:'fridge'},{...seen,name:' '},{...seen,id:'x'}])await assert.rejects(loadBoardUpdateSeenBy(reply([bad]),board,id(7),'5'));
});
test('Edited names who and when, and is absent for an untouched update',()=>{
 assert.deepEqual(normalizeEdited({at:'2026-12-31T01:00:00Z',by:owner,name:'Owen Lee'}),{at:'2026-12-31T01:00:00Z',name:'Owen Lee'});
 assert.equal(normalizeEdited(null),null);assert.equal(normalizeEdited(undefined),undefined);assert.throws(()=>normalizeEdited({at:'later',name:'x'}));
});
test('the board skin always loads before the updates panel\'s own styles',()=>{
 const links=[{rich:true}],doc={head:{querySelector:q=>q.includes('data-board-rich-style')?links.find(l=>l.rich):links.find(l=>l.dataset&&q.includes('"'+l.dataset.apsBoardEssentials+'"'))||null,append:l=>links.push(l),insertBefore:(l,at)=>links.splice(links.indexOf(at),0,l)},createElement:()=>({dataset:{},remove(){links.splice(links.indexOf(this),1);}})};
 syncEssentialColumnsTheme(true,doc);assert.equal(links.at(-1).rich,true);syncEssentialColumnsTheme(false,doc);syncEssentialColumnsTheme(true,doc);assert.equal(links.at(-1).rich,true);
});
test('the migration keeps app boards as they are and closes every new function to anonymous callers',()=>{
 const sql=readFileSync('supabase/migrations/20261231090000_cp_board_sharing_13.sql','utf8');
 for(const fn of ['wm_board_people_v1(uuid)','wm_board_member_set_v1(uuid,uuid,boolean)','wm_board_widths_read_v1(uuid)','wm_board_widths_set_v1(uuid,jsonb,boolean)','wm_board_update_seen_by_v1(uuid,uuid,bigint)'])assert.equal(sql.split('public.'+fn).length>=3,true,fn+' is revoked and granted');
 assert.match(sql,/private\.wm_board_shared_rules_v1/);assert.match(sql,/A board needs at least one owner/);assert.match(sql,/Only an Admin can remove/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/wm_board_sharing_13_done/,'existing viewers are converted once');
 assert.doesNotMatch(sql,/GRANT [^;]* TO (?:anon|PUBLIC)/);
});
