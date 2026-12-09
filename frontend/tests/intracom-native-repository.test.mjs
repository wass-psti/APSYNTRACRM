import test from 'node:test';
import assert from 'node:assert/strict';
import {createIntracomRepository} from '../apps/Intracom/native-repository.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';
const userId='00000000-0000-4000-8000-000000000011';
const threadId='00000000-0000-4000-8000-000000000101';
const requestId='00000000-0000-4000-8000-000000000201';
function fixture(handler){
  const calls=[],auth={isSignedIn:true,userId};
  const api={async rpc(name,args){calls.push({name,args});return handler(name,args);}};
  return {auth,calls,repository:createIntracomRepository({auth,api,workspaceId})};
}
const envelope=(contract,fields={})=>({contract,workspaceId,...fields});
test('native directory and bounded list use the existing signed RPC client without caller-supplied authority',async()=>{
  const f=fixture((name)=>name==='intracom_directory_v1'?
    envelope('intracom-directory-v1',{actor:{id:userId},departments:[{id:'ENG'}],people:[],officeAvailable:false}):
    envelope('intracom-list-v1',{items:[{id:threadId}],nextCursor:null}));
  assert.equal((await f.repository.loadDirectory()).departments[0].id,'ENG');
  assert.equal((await f.repository.listThreads({query:'fixture'},{limit:10})).items[0].id,threadId);
  assert.deepEqual(f.calls,[{name:'intracom_directory_v1',args:{p_workspace_id:workspaceId}},
    {name:'intracom_list_v1',args:{p_workspace_id:workspaceId,p_filter:{query:'fixture'},p_limit:10,p_cursor:null}}]);
});
test('native mutations preserve request ID and expected version, validate acknowledgement and reject malformed create',async()=>{
  const f=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false}));
  const command={requestId,threadId,expectedVersion:4,action:'close',record:{outcome:'Resolved',summary:'Done'}};
  assert.equal((await f.repository.submit(command)).version,5);
  assert.deepEqual(f.calls[0],{name:'intracom_submit_v1',args:{p_workspace_id:workspaceId,p_request_id:requestId,
    p_thread_id:threadId,p_expected_version:4,p_action:'close',p_record:command.record}});
  await assert.rejects(f.repository.submit({...command,action:'create'}),/version/);
  const wrong=fixture(()=>envelope('intracom-command-v1',{requestId:'wrong',threadId,version:5,replayed:false}));
  await assert.rejects(wrong.repository.submit(command),/acknowledge/);
});
test('failed or stale signed response never falls back to synthetic records',async()=>{
  const broken=fixture(()=>{throw Error('RPC unavailable');});
  await assert.rejects(broken.repository.loadDirectory(),/RPC unavailable/);
  const wrong=fixture(()=>({contract:'demo',workspaceId,people:[]}));
  await assert.rejects(wrong.repository.loadDirectory(),/unexpected contract/);
  let resolve;
  const pending=fixture(()=>new Promise(r=>{resolve=r;}));
  const operation=pending.repository.loadDirectory();
  pending.auth.isSignedIn=false;
  resolve(envelope('intracom-directory-v1',{actor:{id:userId},departments:[],people:[],officeAvailable:false}));
  await assert.rejects(operation,/session changed/);
});
test('toolbox and participation validate actual server result shapes',async()=>{
  const f=fixture(name=>name==='intracom_toolbox_v1'?
    envelope('intracom-toolbox-v1',{counts:{Open:3,'In Progress':2,'Waiting for Input':1,Closed:4}}):
    envelope('intracom-participation-v1',{people:[],departments:[],weekly:[],contributors:0}));
  assert.equal((await f.repository.loadToolbox()).counts.Open,3);
  assert.equal((await f.repository.loadParticipation({start:'2026-12-01',end:'2026-12-03'})).contributors,0);
  await assert.rejects(f.repository.loadParticipation({start:'2026-12-03',end:'2026-12-01'}),/date range/);
});

test('receipt recovery returns only the current actor\'s signed command acknowledgement',async()=>{
  const response=envelope('intracom-command-receipt-v1',{
    requestId,
    found:true,
    response:{contract:'intracom-command-v1',workspaceId,requestId,threadId,version:1,replayed:true}
  });
  const f=fixture((name)=>response);
  const receipt=await f.repository.loadReceipt(requestId);
  assert.equal(receipt.found,true);
  assert.equal(receipt.response.threadId,threadId);
  assert.deepEqual(f.calls,[{name:'intracom_receipt_v1',args:{p_workspace_id:workspaceId,p_request_id:requestId}}]);
  const missing=fixture(()=>envelope('intracom-command-receipt-v1',{requestId,found:false,response:null}));
  assert.equal((await missing.repository.loadReceipt(requestId)).found,false);
  const wrong=fixture(()=>envelope('intracom-command-receipt-v1',{
    requestId:'00000000-0000-4000-8000-000000000202',found:false,response:null
  }));
  await assert.rejects(wrong.repository.loadReceipt(requestId),/receipt response/);
});


test('follow, mark-read and per-user state use the additive signed INTRACOM RPCs',async()=>{
  const state={
    threadId,
    following:true,
    unread:false,
    threadVersion:5,
    lastReadVersion:5,
    lastReadAt:'2026-12-09T09:00:00Z'
  };
  const f=fixture((name,args)=>{
    if(name==='intracom_follow_v1')return envelope('intracom-follow-v1',{
      threadId,following:args.p_following,updatedAt:'2026-12-09T09:00:00Z'
    });
    if(name==='intracom_mark_read_v1')return envelope('intracom-read-state-v1',{
      threadId,threadVersion:5,lastReadVersion:5,lastReadAt:'2026-12-09T09:00:00Z',unread:false
    });
    return envelope('intracom-user-state-v1',{unreadCount:2,items:[state]});
  });
  assert.equal((await f.repository.setThreadFollowing(threadId,true)).following,true);
  assert.equal((await f.repository.markThreadRead(threadId)).unread,false);
  const snapshot=await f.repository.loadUserState([threadId]);
  assert.equal(snapshot.unreadCount,2);
  assert.equal(snapshot.items[0].following,true);
  assert.deepEqual(f.calls,[
    {name:'intracom_follow_v1',args:{p_workspace_id:workspaceId,p_thread_id:threadId,p_following:true}},
    {name:'intracom_mark_read_v1',args:{p_workspace_id:workspaceId,p_thread_id:threadId}},
    {name:'intracom_user_state_v1',args:{p_workspace_id:workspaceId,p_thread_ids:[threadId]}}
  ]);
  await assert.rejects(f.repository.setThreadFollowing(threadId,'yes'),/follow request/);
  await assert.rejects(f.repository.markThreadRead('not-a-uuid'),/discussion identifier/);
  await assert.rejects(f.repository.loadUserState(Array(101).fill(threadId)),/state request/);
});

test('malformed follow and read-state responses are rejected instead of becoming synthetic UI state',async()=>{
  const badFollow=fixture(()=>envelope('intracom-follow-v1',{threadId,following:false,updatedAt:'now'}));
  await assert.rejects(badFollow.repository.setThreadFollowing(threadId,true),/follow response/);
  const badRead=fixture(()=>envelope('intracom-read-state-v1',{
    threadId,threadVersion:5,lastReadVersion:4,lastReadAt:'now',unread:false
  }));
  await assert.rejects(badRead.repository.markThreadRead(threadId),/read-state response/);
  const badState=fixture(()=>envelope('intracom-user-state-v1',{
    unreadCount:-1,items:[{threadId,following:false,unread:true,threadVersion:1,lastReadVersion:0,lastReadAt:null}]
  }));
  await assert.rejects(badState.repository.loadUserState([threadId]),/user-state response/);
  const duplicate=fixture(()=>envelope('intracom-user-state-v1',{
    unreadCount:1,items:[
      {threadId,following:false,unread:true,threadVersion:1,lastReadVersion:0,lastReadAt:null},
      {threadId,following:true,unread:false,threadVersion:1,lastReadVersion:1,lastReadAt:'now'}
    ]
  }));
  await assert.rejects(duplicate.repository.loadUserState([threadId]),/state item/);
});
