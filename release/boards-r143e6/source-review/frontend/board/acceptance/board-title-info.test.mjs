import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderBoardTitleInfo,boardInfoMetadata} from '../presentation/board-title-info.js';
const id='10000000-0000-4000-8000-000000000001', ws='10000000-0000-4000-8000-000000000002', actor='10000000-0000-4000-8000-000000000003';
const detail={board:{id,workspace_id:ws,name:'<Board>',description:'<description>',created_by:actor,created_at:'2024-12-17T12:00:00Z',board_type:'main'}};
const people={status:'SIGNED_MEMBERSHIP',boardId:id,workspaceId:ws,people:[{id:actor,name:'<Owner>',role:'owner'}]};
const context={user_id:actor,workspace_id:ws};
test('real board title, owner and date; HTML escaped; inline editing uses guarded callback',()=>{
 const html=renderBoardTitleInfo(detail,{people,context,canEdit:true,onSave:async()=>{}});
 assert.match(html,/&lt;Board&gt;/);assert.match(html,/&lt;Owner&gt;/);assert.match(html,/&lt;description&gt;/);assert.match(html,/Dec 17, 2024/);assert.match(html,/data-mb-inline-name/);assert.match(html,/data-mb-inline-description/);assert.match(html,/data-mb-inline-save disabled/);assert.doesNotMatch(html,/data-action="board-card-edit"/);assert.match(html,/popover="auto"/);assert.doesNotMatch(html,/<Owner>/);
});
test('unknown data is not fabricated and mismatched membership is not exposed',()=>{
 const html=renderBoardTitleInfo({board:{id,workspace_id:ws,name:'Board'}},{people:{...people,boardId:ws},context});
 assert.match(html,/Not available/);assert.match(html,/Everything/);assert.doesNotMatch(html,/&lt;Owner&gt;|data-action="board-card-edit"|Dec 17, 2024/);
});
test('known board type and owner derived from signed data, invalid dates ignored',()=>{
 assert.equal(boardInfoMetadata(detail,people).type,'Main');assert.equal(boardInfoMetadata(detail,people).owners.length,1);
 assert.equal(boardInfoMetadata({board:{...detail.board,created_at:'invalid'}},people).created,'');
});

test('favorite tooltip initially describes adding, without a duplicate native title',()=>{
 const html=renderBoardTitleInfo(detail,{people,context});
 assert.match(html,/aria-label="Add to favorites" aria-pressed="false" aria-describedby="mb-info-star-tooltip"/);
 assert.match(html,/role="tooltip">Add to favorites<\/span>/);
 assert.doesNotMatch(html,/title="Personal favorite for this session"/);
});
test('unscoped favorites remain disabled and explain unavailability',()=>{
 const html=renderBoardTitleInfo(detail,{people,context:{}});
 assert.match(html,/aria-describedby="mb-info-star-tooltip" disabled/);
 assert.match(html,/role="tooltip">Favorites unavailable<\/span>/);
});

test('edit requires both management permission and supplied writer',()=>{
 for(const options of [{canEdit:true},{canEdit:false,onSave:async()=>{}},{canEdit:true,onSave:async()=>{},context:{}}]){
  assert.doesNotMatch(renderBoardTitleInfo(detail,{people,context,...options}),/data-mb-inline-name|data-mb-inline-save/);
 }
});

const ownPath=actor+'/10000000-0000-4000-8000-000000000004.webp';
test('signed self profile supplies missing owner and creator avatars',()=>{
 const opts={people,context:{...context,profile:{avatar_path:ownPath}}};
 const html=renderBoardTitleInfo(detail,opts);
 assert.equal(html.split('data-avatar-path="'+ownPath+'"').length-1,2);
 assert.equal(boardInfoMetadata(detail,people,opts.context).creator.avatarPath,ownPath);
});
test('self avatar is never applied to another person, mismatched workspace or unverified membership',()=>{
 const other='10000000-0000-4000-8000-000000000009';
 const another={...people,people:[{id:other,name:'Other',role:'owner'}]};
 const ctx={...context,profile:{avatar_path:ownPath}};
 assert.doesNotMatch(renderBoardTitleInfo(detail,{people:another,context:ctx}),/data-avatar-path=/);
 assert.doesNotMatch(renderBoardTitleInfo(detail,{people,context:{...ctx,workspace_id:id}}),/data-avatar-path=/);
 assert.doesNotMatch(renderBoardTitleInfo(detail,{people:{...people,status:'UNVERIFIED'},context:ctx}),/data-avatar-path=/);
 assert.doesNotMatch(renderBoardTitleInfo(detail,{people,context:{...ctx,profile:{avatar_path:'https://example.com/a.webp'}}}),/data-avatar-path=/);
});
test('current signed profile removal supersedes a stale member image',()=>{
 const old={...people,people:[{...people.people[0],avatarPath:ownPath}]};
 assert.doesNotMatch(renderBoardTitleInfo(detail,{people:old,context:{...context,profile:{avatar_path:null}}}),/data-avatar-path=/);
});


test('notification labels and icons match monday-style muted/custom states',()=>{
 const base=renderBoardTitleInfo(detail,{people,context});
 assert.match(base,/mb-info-notification-label">Everything<\/span>/);
 const muted=renderBoardTitleInfo(detail,{people,context});
 // SVG markup, not internal icon names, is rendered into the option cards.
 assert.match(muted,/Mute all/);
 assert.match(muted,/Custom/);
 assert.match(muted,/d="M2 22 22 2"/);
 assert.match(muted,/d="M4 7h16M4 17h16/);
});

test('discussion preview identity comes from scoped signed-in profile, not owner label',()=>{
 const profile={display_name:'Signed account',department:'Engineering',avatar_path:ownPath};
 const extract=html=>JSON.parse(html.match(/data-mb-discussion-actor="([^"]*)"/)[1].replaceAll('&quot;','"').replaceAll('&amp;','&'));
 const data=extract(renderBoardTitleInfo(detail,{people,context:{...context,profile}}));
 assert.deepEqual(data,{id:actor,name:'Signed account',department:'Engineering',avatarPath:ownPath});
 assert.equal(extract(renderBoardTitleInfo(detail,{people,context:{...context,workspace_id:id,profile}})),null);
 const stale={...people,people:[{...people.people[0],avatarPath:ownPath}]};
 assert.equal(extract(renderBoardTitleInfo(detail,{people:stale,context:{...context,profile:{...profile,avatar_path:null}}})).avatarPath,null);
});

 test('notification help uses reference wording and accessible custom tooltip',()=>{
 const html=renderBoardTitleInfo(detail,{people,context});
 assert.match(html,/aria-describedby="mb-board-notifications-help-tooltip"/);
 assert.match(html,/role="tooltip">When enabling notifications, only those allowed in both general and board settings will be received<\/span>/);
 assert.doesNotMatch(html,/title="Choose how often board updates notify you."/);
 });

test('signed owner is an interactive shortcut to the existing board invite action',()=>{const html=renderBoardTitleInfo(detail,{people,context});assert.match(html,/class="mb-info-owner-trigger" data-action="board-share-preview"/);assert.doesNotMatch(renderBoardTitleInfo(detail,{people:{...people,boardId:ws},context}),/mb-info-owner-trigger/);});
