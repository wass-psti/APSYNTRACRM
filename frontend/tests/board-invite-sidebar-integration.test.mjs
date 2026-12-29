import test from 'node:test';
import assert from 'node:assert/strict';
import {DomainApi} from '../data.js';
import {BulkBoardInviteClient,bulkInviteSelection} from '../board/collaboration/bulk-invite.js';
import {buildContentView} from '../sidebar-content-tree.js';

const workspace='00000000-0000-4000-8000-000000000001';
const board='00000000-0000-4000-8000-000000000002';
const admin='00000000-0000-4000-8000-000000000003';
const invited='00000000-0000-4000-8000-000000000004';
const other='00000000-0000-4000-8000-000000000005';
const folder='00000000-0000-4000-8000-000000000006';
const inner='00000000-0000-4000-8000-000000000007';
const tree=[{k:'folder',id:folder,name:'Department',color:null,children:[
 {k:'folder',id:inner,name:'Projects',color:null,children:[{k:'board',id:board}]}]}];
const scope={workspaceId:workspace,boardId:board,actorId:admin};

test('bulk invite invalidates only after commit and the signed catalog determines nested visibility',async()=>{
 const granted=new Set([admin]);const calls=[];const events=[];let deny=false;
 const ownerApi=new DomainApi({userId:admin,accessToken:'owner-token',authorized:async(path,options)=>{
  const name=path.split('/').at(-1);calls.push({name,kind:options.requestKind});
  if(name==='wm_board_invite_bulk_preview')return {contract:'wm-board-bulk-invite-preview-v1',...scope,
    rows:[{userId:admin,department:'Finance',state:'existing'},
     {userId:invited,department:'Finance',state:granted.has(invited)?'existing':'eligible'},
     {userId:other,department:'HR',state:'eligible'}]};
  if(name==='wm_board_invite_bulk_commit'){
   if(deny)throw Error('stale invitation');
   granted.add(invited);
   return {contract:'wm-board-bulk-invite-commit-v1',...scope,role:'viewer',addedUsers:[invited],
    addedCount:1,selectedCount:2,existingCount:1,protectedCount:0};
  }
  throw Error('Unexpected operation '+name);
 }});
 ownerApi.onBoardMutation=hint=>events.push(hint);
 const signedProjection=async user=>{
  const api=new DomainApi({userId:user,accessToken:'signed-'+user,authorized:async path=>{
   if(path.endsWith('/wm_list_boards'))return granted.has(user)?[{id:board,name:'Project',member_role:'viewer'}]:[];
   throw Error('Unexpected catalog request');
  }});
  return buildContentView(tree,{apps:[],boards:await api.boards('active')});
 };
 assert.deepEqual(await signedProjection(invited),[]);
 const client=new BulkBoardInviteClient(ownerApi,scope);
 const preview=await client.preview();
 const selection=bulkInviteSelection(preview,{departments:['Finance','Finance']});
 assert.deepEqual(selection.users,[invited]);assert.equal(events.length,0);
 deny=true;await assert.rejects(()=>client.commit(selection),/stale invitation/);assert.equal(events.length,0);
 deny=false;await client.commit(selection);assert.deepEqual(events,[{boardId:board,revision:null}]);
 assert.deepEqual(calls.map(x=>x.kind),['read','mutation','mutation']);
 const view=await signedProjection(invited);
 assert.equal(view[0].id,folder);assert.equal(view[0].children[0].id,inner);
 assert.equal(view[0].children[0].children[0].id,board);
 assert.deepEqual(await signedProjection(other),[]);
 assert.deepEqual(bulkInviteSelection(await client.preview(),{departments:['Finance']}).users,[]);
});
