import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyBulkInvitePreview,bulkInviteSelection,renderBulkInvitePanel,BulkBoardInviteClient} from '../board/collaboration/bulk-invite.js';
import {renderBoardInviteDialog} from '../board/collaboration/invite.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={workspaceId:id(10),boardId:id(11),actorId:id(1)};
const raw={contract:'wm-board-bulk-invite-preview-v1',...scope,rows:[
 {userId:id(1),department:'Finance',state:'existing'},
 {userId:id(2),department:'Finance',state:'eligible'},
 {userId:id(3),department:'HR',state:'eligible'},
 {userId:id(4),department:null,state:'eligible'},
 {userId:id(5),department:'Finance',state:'protected'},
 {userId:id(6),department:'HR',state:'existing'}
]};
const preview=verifyBulkInvitePreview(raw,scope);
test('department review is unique and exact, current members and protected are skipped',()=>{
 const x=bulkInviteSelection(preview,{departments:['Finance','Finance','HR']});
 assert.deepEqual(x.users,[id(2),id(3)]);
 assert.deepEqual(x.departments,['Finance','HR']);
 assert.equal(x.selectedCount,5);assert.equal(x.existingCount,2);assert.equal(x.protectedCount,1);
 assert.equal(bulkInviteSelection(preview,{departments:['Unknown']}),null);
});
test('all workspace members includes the unassigned and deduplicates department overlap',()=>{
 const x=bulkInviteSelection(preview,{all:true,departments:['Finance']});
 assert.deepEqual(x.departments,[]);assert.deepEqual(x.users,[id(2),id(3),id(4)]);
 assert.equal(x.selectedCount,6);assert.equal(x.existingCount,2);assert.equal(x.protectedCount,1);
});
test('untrusted or mismatched roster fails closed',()=>{
 for(const r of [{...raw,actorId:id(7)},{...raw,workspaceId:id(7)},{...raw,boardId:id(7)},
  {...raw,rows:[...raw.rows,raw.rows[0]]},{...raw,rows:[{userId:id(1),department:'Finance',state:'bad'}]}])
  assert.throws(()=>verifyBulkInvitePreview(r,scope));
});
test('panel requires explicit submit, communicates protected/previous and current membership semantics',()=>{
 const html=renderBulkInvitePanel(preview,{all:true,departments:[]});
 assert.match(html,/All Members in Work Management Workspace/);
 assert.match(html,/6 active members/);assert.match(html,/3 new Viewer invitation/);
 assert.match(html,/2 already invited · 1 protected\/self skipped/);
 assert.match(html,/Future department or workspace members are not automatically invited/);
 assert.match(html,/Invite 3 as Viewers/);assert.match(html,/data-aps-bulk-department="Finance" disabled/);
 assert.match(renderBulkInvitePanel(preview,{}),/data-aps-bulk-submit disabled/);
 const escaped=verifyBulkInvitePreview({...raw,rows:[{userId:id(1),department:'<img>',state:'eligible'}]},scope);
 assert.match(renderBulkInvitePanel(escaped,{}),/&lt;img&gt;/);
 assert.doesNotMatch(renderBulkInvitePanel(escaped,{}),/<img>/);
});
test('Teams tab is gated on existing manager with signed bulk callback',()=>{
 assert.match(renderBoardInviteDialog({manage:true,bulkInviteEnabled:true,tab:'teams'}),/data-aps-bulk-panel/);
 assert.doesNotMatch(renderBoardInviteDialog({manage:false,bulkInviteEnabled:true}),/data-aps-invite-tab="teams"/);
 assert.doesNotMatch(renderBoardInviteDialog({manage:true,bulkInviteEnabled:false}),/data-aps-invite-tab="teams"/);
});
test('one signed commit sends reviewed exact recipients and verifies exact receipt',async()=>{
 const calls=[];
 const api={rpc:async(name,args,opts)=>{
  calls.push({name,args,opts});
  if(name==='wm_board_invite_bulk_preview')return raw;
  return {contract:'wm-board-bulk-invite-commit-v1',...scope,role:'viewer',
   addedUsers:[id(2)],addedCount:1,selectedCount:3,existingCount:1,protectedCount:1};
 }};
 const client=new BulkBoardInviteClient(api,scope);
 const x=bulkInviteSelection(await client.preview(),{departments:['Finance']});
 assert.equal((await client.commit(x)).addedCount,1);
 assert.equal(calls.length,2);
 assert.deepEqual(calls[0].opts,{freshRead:true});
 assert.deepEqual(calls[1].args,{p_workspace_id:scope.workspaceId,p_board_id:scope.boardId,p_all:false,p_departments:['Finance'],p_expected_users:[id(2)]});
 api.rpc=async()=>({contract:'wm-board-bulk-invite-commit-v1',...scope,role:'editor'});
 await assert.rejects(client.commit(x),/receipt unavailable/);
});
