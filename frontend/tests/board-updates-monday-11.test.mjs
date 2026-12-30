import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadBoardMentionDirectory,setBoardItemMember,mentionRecipients} from '../board/collaboration/board-update-mentions.js';
import {loadBoardUpdateCountSnapshot} from '../board/collaboration/board-updates-history.js';
import {boardItemLinkHash,parseBoardItemLink,parseBoardUpdateLink} from '../board/collaboration/board-update-link.js';
import {ordinaryBoardItemTitle} from '../board/presentation/group-counts.js';
import {rowUpdatesTip,teamBoardChecklistRing,teamBoardRowDetailIcon} from '../board/presentation/team-board-controls.js';
import {renderBoardTitleInfo} from '../board/presentation/board-title-info.js';
import {createStarterBoard} from '../board/foundation/minimal-default.js';
import {normalizeBoardUpdateDocument,mentionTargets} from '../board/collaboration/ui/board-update-document.ts';
import {loadBoardDiscussion,postBoardDiscussion} from '../board/collaboration/board-discussion-client.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const app=read('../app.js'),sql=read('../../supabase/migrations/20261230180000_cp_board_updates_11_monday.sql');
const board='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222';
const me='33333333-3333-4333-8333-333333333333',ann='44444444-4444-4444-8444-444444444444',ben='55555555-5555-4555-8555-555555555555';
const paragraph=content=>({type:'doc',content:[{type:'paragraph',content}]});

test('an inline mention is stored by identity and reads as @Name in plain text',()=>{
 const doc=paragraph([{type:'mention',attrs:{id:ann,label:'Ann Cruz'}},{type:'text',text:' please check'}]);
 const value=normalizeBoardUpdateDocument(doc);
 assert.equal(value.plainText,'@Ann Cruz please check');
 assert.deepEqual(mentionTargets(value.document),[{id:ann,label:'Ann Cruz'}]);
 for(const attrs of [{id:'x',label:'A'},{id:ann,label:''},{id:ann,label:' A'},{id:ann,label:'A\nB'},{id:ann,label:'A',role:'owner'}])
  assert.throws(()=>normalizeBoardUpdateDocument(paragraph([{type:'mention',attrs}])));
});
test('the people list comes only from the board directory and falls back when it is not deployed',async()=>{
 const raw={boardId:board,itemId:item,canEdit:true,itemMembers:[ann,ben],people:[
  {id:me,label:'Me',title:'',avatarPath:null,self:true},{id:ann,label:'Ann',title:'Accountant',avatarPath:ann+'/a.webp',self:false}]};
 const directory=await loadBoardMentionDirectory({rpc:async(name,args)=>{assert.equal(name,'wm_board_mention_directory_v2');assert.deepEqual(args,{p_board_id:board,p_item_id:item});return raw;}},board,item);
 assert.deepEqual(directory.itemMembers,[ann]);
 assert.equal(directory.people[1].title,'Accountant');
 assert.equal((await loadBoardMentionDirectory({rpc:async()=>({...raw,people:[{id:ann,label:'Ann',avatarPath:'other/a.webp'}]})},board,item)).people[0].avatarPath,null);
 assert.equal(await loadBoardMentionDirectory({rpc:async()=>{throw Object.assign(Error(),{code:'PGRST202'});}},board,item),null);
 await assert.rejects(loadBoardMentionDirectory({rpc:async()=>{throw Object.assign(Error(),{status:403});}},board,item));
 await assert.rejects(loadBoardMentionDirectory({rpc:async()=>({...raw,boardId:item})},board,item));
});
test('"Everyone" resolves to people with access, once each and never the author',()=>{
 const directory={itemMembers:[ann,me],people:[{id:me,self:true},{id:ann},{id:ben}]};
 assert.deepEqual(mentionRecipients([{id:'board'},{id:ann}],directory),[ann,ben]);
 assert.deepEqual(mentionRecipients([{id:'item'}],directory),[ann]);
 assert.deepEqual(mentionRecipients([{id:me},{id:board}],directory),[]);
});
test('item member changes need an exact receipt',async()=>{
 const api={rpc:async(name,args,options)=>{assert.equal(name,'wm_board_item_member_set_v1');assert.equal(options.retryUnauthorized,false);return {boardId:board,itemId:item,userId:args.p_user_id,member:args.p_member,itemMembers:[ann]};}};
 assert.deepEqual(await setBoardItemMember(api,board,item,ann,true),[ann]);
 await assert.rejects(setBoardItemMember({rpc:async()=>({boardId:board,itemId:item,userId:ben,member:true,itemMembers:[]})},board,item,ann,true));
});
test('row badge: empty bubble, blue bubble with a count, and checklist ring',async()=>{
 assert.match(teamBoardRowDetailIcon(),/bu-row-empty[\s\S]*bu-row-filled/);
 assert.equal(rowUpdatesTip('0'),'Write a new update');assert.equal(rowUpdatesTip('1'),'1 update');assert.equal(rowUpdatesTip('3'),'3 updates');
 assert.equal(teamBoardChecklistRing({done:0,total:0}),'');
 assert.match(teamBoardChecklistRing({done:1,total:2}),/stroke-dasharray="25\.13 50\.27"/);
 assert.doesNotMatch(teamBoardChecklistRing({done:1,total:2}),/style=/);
 const snapshot=await loadBoardUpdateCountSnapshot({rpc:async()=>({boardId:board,counts:[{itemId:item,count:'2',latestCreatedAt:'2026-12-30T00:00:00Z',checklist:{done:1,total:3}}]})},board,[item]);
 assert.deepEqual(snapshot.checklists.get(item),{done:1,total:3});
 await assert.rejects(loadBoardUpdateCountSnapshot({rpc:async()=>({boardId:board,counts:[{itemId:item,count:'2',checklist:{done:4,total:3}}]})},board,[item]));
});
test('selecting a name renames it; the rest of the cell and the expand icon open updates',()=>{
 assert.match(app,/data-board-name="open"/);
 assert.match(app,/if\(boardNamePressedText\)await startBoardInlineEdit\(itemId,'record'\);\s*else await openBoardItemDetails\(itemId\)/);
 assert.match(app,/event\.key!=='F2'/);
 assert.match(app,/class="bu-row-expand" data-action="board-item-detail"/);
 assert.doesNotMatch(app,/bu-row-rename|board-empty-plus/);
});
test('ordinary boards call a row "Board name" until the first column is renamed',()=>{
 for(const stored of ['Item','Record','',null])assert.equal(ordinaryBoardItemTitle(stored),'Board name');
 for(const chosen of ['Items','Project','Board name'])assert.equal(ordinaryBoardItemTitle(chosen),chosen);
 const done=teamBoardChecklistRing({done:2,total:2});
 assert.match(done,/fill="currentColor"/);assert.doesNotMatch(done,/bu-ring-check/);
});
test('item links round-trip and never collide with update links',()=>{
 const hash=boardItemLinkHash(board,item);
 assert.deepEqual(parseBoardItemLink(hash),{boardId:board,itemId:item});
 assert.equal(parseBoardUpdateLink(hash),null);
 assert.equal(parseBoardItemLink(hash+'&x=1'),null);assert.equal(parseBoardItemLink('#/boards/x/items?item='+item),null);
});
test('board type: only owners get the switch, and an older server shows Private',()=>{
 const context={user_id:me,workspace_id:item,profile:{}},detail=type=>({board:{id:board,workspace_id:item,name:'B',...(type?{board_type:type}:{})}});
 const owner=renderBoardTitleInfo(detail('private'),{context,canChangeType:true});
 assert.match(owner,/data-action="board-type-change" data-type="main"/);
 assert.match(renderBoardTitleInfo(detail('main'),{context,canChangeType:true}),/Change to Private/);
 assert.doesNotMatch(renderBoardTitleInfo(detail('main'),{context}),/board-type-change/);
 const old=renderBoardTitleInfo(detail(),{context,canChangeType:true});
 assert.match(old,/Board type: Private/);assert.doesNotMatch(old,/board-type-change/);
});
test('a new board uses the starter contract once and falls back only when it is missing',async()=>{
 const calls=[];
 const auth={userId:me,getVerifiedUser:async()=>({id:me})};
 const detail={board:{id:board,workspace_id:item,name:'New',status:'active',member_role:'owner'},items:[{}],columns:[]};
 const api={context:async()=>({user_id:me,workspace_id:item,profile:{status:'active'}}),allowed:async()=>true,board:async()=>detail,
  createBoard:async()=>{calls.push('empty');return board;},rpc:async(name,args)=>{calls.push(name);assert.deepEqual(args,{p_name:'New',p_description:'',p_type:'main'});return board;}};
 const structure={read:async()=>({revision:0,tabs:[]}),save:async(_d,settings)=>settings};
 assert.equal(await createStarterBoard({api,structure,auth,name:' New ',type:'main'}),board);
 assert.deepEqual(calls,['wm_create_board_starter_v1']);
 await assert.rejects(createStarterBoard({api:{...api,rpc:async()=>{throw Object.assign(Error('denied'),{status:403});}},structure,auth,name:'New'}),/denied/);
 await assert.rejects(createStarterBoard({api,structure,auth,name:'New',type:'shareable'}));
});
test('migration: private by default, owner-only switch, no anonymous access, access-checked mentions',()=>{
 assert.match(sql,/board_type text NOT NULL DEFAULT 'private'/);
 assert.match(sql,/wm_r142_ordinary_board_v1\(p_board_id,'manage'\) IS DISTINCT FROM TRUE/);
 assert.match(sql,/REVOKE ALL ON private\.wm_board_main_grants FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/wm_board_mention_directory_v2\(uuid,uuid\)[\s\S]*FROM PUBLIC,anon/);
 assert.doesNotMatch(sql,/\bDROP TABLE\b|\bTRUNCATE\b/);
 assert.match(sql,/^BEGIN;[\s\S]*COMMIT;\s*$/m);
});
test('a deleted column can be undone for every group, empty or not',()=>{
 assert.match(app,/delete\(fresh,target,confirmation,\{allowEmpty:true\}\)/);
 assert.match(app,/undoColumnDelete\(snapshot,receipt,column\.name\)/);
});
test('Board Discussion: formatted posts are checked against the receipt and retried under one request',async()=>{
 const request='99999999-9999-4999-8999-999999999999',draft={version:1,plainText:'@Ann hi',document:{type:'doc',content:[{type:'paragraph',content:[{type:'mention',attrs:{id:me,label:'Ann'}},{type:'text',text:' hi'}]}]}};
 const row=(extra={})=>({boardId:board,itemId:board,id:'5',body:'@Ann hi',authorId:me,createdAt:'2026-12-30T01:00:00Z',updatedAt:'2026-12-30T01:00:00Z',richContent:{version:1,document:draft.document},attachments:[],mentions:[{id:me,label:'Ann'}],
  social:{replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false},management:{pinned:false,bookmarked:false,canEdit:true,canDelete:true,canPin:true},...extra});
 const api=answer=>({rpc:async(name,args,options)=>{assert.equal(options.retryUnauthorized,false);assert.equal(name,'wm_board_discussion_post_v1');assert.deepEqual(args,{p_board_id:board,p_post_id:null,p_request_id:request,p_body:'@Ann hi',p_rich_content:{version:1,document:draft.document}});return answer;}});
 assert.equal((await postBoardDiscussion(api(row()),board,request,'',draft,me)).id,'5');
 await assert.rejects(postBoardDiscussion(api(row({body:'other'})),board,request,'',draft,me));
 await assert.rejects(postBoardDiscussion(api(row({boardId:item})),board,request,'',draft,me));
 const page={boardId:board,itemId:board,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,canPost:false,hasMore:false,totalCount:'1',updates:[row()],pinnedUpdate:null,directory:{people:[{id:me,label:'Ann',title:'',avatarPath:null,self:true}]}};
 const read=await loadBoardDiscussion({rpc:async()=>page},board);
 assert.equal(read.attachmentsEnabled,false);assert.equal(read.directory.canEdit,false);assert.equal(read.updates[0].management.canPin,true);
});
test('migration: discussion tables are closed to clients and every function checks the board',()=>{
 for(const table of ['posts','replies','marks','mentions'])assert.match(sql,new RegExp('ALTER TABLE private\\.wm_board_discussion_'+table+'_v1 ENABLE ROW LEVEL SECURITY'));
 for(const name of ['read','thread','post','manage','mark']){
  const body=sql.split('CREATE OR REPLACE FUNCTION public.wm_board_discussion_'+name+'_v1')[1].split('$function$;')[0];
  assert.match(body,/wm_r142_ordinary_board_v1\(p_board_id,[^;]*IS DISTINCT FROM TRUE/,name);
 }
});
