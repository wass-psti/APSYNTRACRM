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
    envelope('intracom-list-v1',{items:[{id:threadId,isFollowing:false,isUnread:false,unreadCount:0,lastReadVersion:1}],nextCursor:null}));
  assert.equal((await f.repository.loadDirectory()).departments[0].id,'ENG');
  assert.equal((await f.repository.listThreads({query:'fixture'},{limit:10})).items[0].id,threadId);
  assert.deepEqual(f.calls,[{name:'intracom_directory_v1',args:{p_workspace_id:workspaceId}},
    {name:'intracom_list_v1',args:{p_workspace_id:workspaceId,p_filter:{query:'fixture'},p_limit:10,p_cursor:null}}]);
});
test('native repository remains compatible with production payloads during additive inbox activation',async()=>{
  const f=fixture(name=>name==='intracom_list_v1'
    ?envelope('intracom-list-v1',{items:[{id:threadId}],nextCursor:null})
    :envelope('intracom-detail-v1',{thread:{id:threadId,version:1},replies:[],events:[],resolutions:[]}));
  assert.equal((await f.repository.listThreads()).items[0].id,threadId);
  assert.equal((await f.repository.loadThread(threadId)).thread.version,1);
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
test('personal follow and read actions reuse the existing signed command RPC without changing thread version',async()=>{
  const f=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:4,replayed:false}));
  for(const action of ['follow','unfollow','mark-read','mark-unread']){
    const result=await f.repository.submit({requestId,threadId,expectedVersion:4,action,record:{}});
    assert.equal(result.version,4);
  }
  assert.deepEqual(f.calls.map(call=>call.name),[
    'intracom_submit_v1','intracom_submit_v1','intracom_submit_v1','intracom_submit_v1'
  ]);
  assert.ok(f.calls.every(call=>call.args.p_expected_version===4&&call.args.p_record!==undefined));
  await assert.rejects(
    f.repository.submit({requestId,threadId,expectedVersion:4,action:'follow',record:{unexpected:true}}),
    /record payload/
  );
  const wrong=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false}));
  await assert.rejects(
    wrong.repository.submit({requestId,threadId,expectedVersion:4,action:'mark-read',record:{}}),
    /acknowledge/
  );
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


test('notification inbox uses the existing signed list RPC and validates exact reply targets',async()=>{
  const notificationId='00000000-0000-4000-8000-000000000202';
  const replyId='00000000-0000-4000-8000-000000000203';
  const notification={
    id:notificationId,kind:'mention',eventKind:'reply',threadId,
    threadReference:'IC-0001',threadTitle:'Mention fixture',departmentId:'ENG',
    eventVersion:4,actorId:userId,actor:{id:userId,name:'Fixture Actor'},
    replyId,createdAt:'2026-12-10T03:00:00Z',readAt:null,isUnread:true
  };
  const f=fixture(()=>envelope('intracom-list-v1',{
    items:[],nextCursor:null,notifications:[notification],unreadCount:1,totalCount:1,hasMore:false
  }));
  const value=await f.repository.loadNotifications({kind:'mention',limit:10});
  assert.equal(value.notifications[0].replyId,replyId);
  assert.equal(value.unreadCount,1);
  assert.deepEqual(f.calls,[{
    name:'intracom_list_v1',
    args:{p_workspace_id:workspaceId,
      p_filter:{notificationInbox:true,notificationKind:'mention'},
      p_limit:10,p_cursor:null}
  }]);
  await assert.rejects(f.repository.loadNotifications({kind:'unknown'}),/filter.*page size/);
  const broken=fixture(()=>envelope('intracom-list-v1',{
    items:[],nextCursor:null,notifications:[{...notification,replyId:'invalid'}],
    unreadCount:1,totalCount:1,hasMore:false
  }));
  await assert.rejects(broken.repository.loadNotifications(),/notification inbox response/);
});

test('notification read and unread reuse the existing signed submit command without changing thread version',async()=>{
  const notificationId='00000000-0000-4000-8000-000000000202';
  const f=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:4,replayed:false}));
  for(const action of ['mark-read','mark-unread']){
    const result=await f.repository.submit({
      requestId,threadId,expectedVersion:4,action,record:{notificationId}
    });
    assert.equal(result.version,4);
  }
  assert.deepEqual(f.calls.map(call=>call.name),['intracom_submit_v1','intracom_submit_v1']);
  assert.ok(f.calls.every(call=>call.args.p_record.notificationId===notificationId));
  const wrong=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false}));
  await assert.rejects(wrong.repository.submit({
    requestId,threadId,expectedVersion:4,action:'mark-read',record:{notificationId}
  }),/acknowledge/);
  await assert.rejects(f.repository.submit({
    requestId,threadId,expectedVersion:4,action:'mark-read',
    record:{notificationId,extra:true}
  }),/notification ID/);
});

test('notification inbox accepts a complete empty projection and rejects a missing notifications payload',async()=>{
  const empty=fixture(()=>envelope('intracom-list-v1',{
    items:[],nextCursor:null,notifications:[],unreadCount:0,totalCount:0,hasMore:false
  }));
  const result=await empty.repository.loadNotifications();
  assert.deepEqual(result.notifications,[]);
  assert.equal(result.unreadCount,0);
  assert.equal(result.totalCount,0);

  const incomplete=fixture(()=>envelope('intracom-list-v1',{items:[],nextCursor:null}));
  await assert.rejects(incomplete.repository.loadNotifications(),/notification inbox response/i);
});


test('notification inbox supports unread filtering and validated keyset pagination',async()=>{
  const cursor={createdAt:'2026-12-10T03:00:00.000Z',id:'00000000-0000-4000-8000-000000000204'};
  const f=fixture(()=>envelope('intracom-list-v1',{
    items:[],nextCursor:cursor,notifications:[],unreadCount:4,totalCount:4,hasMore:true
  }));
  const value=await f.repository.loadNotifications({kind:'unread',limit:2,cursor});
  assert.equal(value.hasMore,true);
  assert.deepEqual(value.nextCursor,cursor);
  assert.deepEqual(f.calls[0],{
    name:'intracom_list_v1',
    args:{p_workspace_id:workspaceId,
      p_filter:{notificationInbox:true,notificationKind:'unread'},
      p_limit:2,p_cursor:cursor}
  });
  await assert.rejects(
    f.repository.loadNotifications({kind:'unread',limit:2,cursor:{createdAt:'bad',id:cursor.id}}),
    /cursor or page size/
  );
  await assert.rejects(
    f.repository.loadNotifications({kind:'unread',limit:2,cursor:{createdAt:cursor.createdAt,id:'invalid'}}),
    /cursor or page size/
  );
});


test('native thread detail exposes persisted attachment metadata and remains compatible with pre-attachment payloads',async()=>{
  const attachmentId='00000000-0000-4000-8000-000000000301';
  const attachment={
    id:attachmentId,
    uploaderId:userId,
    uploader:{id:userId,name:'Fixture Actor'},
    fileName:'proof.pdf',
    contentType:'application/pdf',
    sizeBytes:4,
    sha256:'a'.repeat(64),
    objectPath:[workspaceId,threadId,userId,attachmentId].join('/'),
    createdAt:'2026-12-10T03:00:00.000Z'
  };
  const f=fixture(()=>envelope('intracom-detail-v1',{
    thread:{id:threadId,version:2},replies:[],events:[],resolutions:[],attachments:[attachment]
  }));
  assert.deepEqual((await f.repository.loadThread(threadId)).attachments,[attachment]);
  const old=fixture(()=>envelope('intracom-detail-v1',{
    thread:{id:threadId,version:1},replies:[],events:[],resolutions:[]
  }));
  assert.deepEqual((await old.repository.loadThread(threadId)).attachments,[]);
  const malformed=fixture(()=>envelope('intracom-detail-v1',{
    thread:{id:threadId,version:2},replies:[],events:[],resolutions:[],
    attachments:[{...attachment,objectPath:'wrong/path'}]
  }));
  await assert.rejects(malformed.repository.loadThread(threadId),/discussion detail/);
});

test('attachment registration uses the existing signed idempotent command and validates the actor-scoped object path',async()=>{
  const attachmentId='00000000-0000-4000-8000-000000000302';
  const record={
    attachmentId,
    fileName:'proof.pdf',
    contentType:'application/pdf',
    sizeBytes:4,
    sha256:'b'.repeat(64),
    objectPath:[workspaceId,threadId,userId,attachmentId].join('/')
  };
  const f=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false}));
  const result=await f.repository.submit({
    requestId,threadId,expectedVersion:4,action:'attach',record
  });
  assert.equal(result.version,5);
  assert.deepEqual(f.calls[0],{
    name:'intracom_submit_v1',
    args:{
      p_workspace_id:workspaceId,p_request_id:requestId,p_thread_id:threadId,
      p_expected_version:4,p_action:'attach',p_record:record
    }
  });
  const invalid=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false}));
  await assert.rejects(invalid.repository.submit({
    requestId,threadId,expectedVersion:4,action:'attach',
    record:{...record,objectPath:'another/actor/path'}
  }),/attachment command/);
});

test('thread rename and atomic batch delete preserve the existing command contract',async()=>{
  const second='00000000-0000-4000-8000-000000000102';
  const base={requestId,threadId,expectedVersion:4};
  const targets=[{id:threadId,version:4},{id:second,version:2}];
  const rename=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false}));
  await rename.repository.submit({...base,action:'rename',record:{title:'Updated title'}});
  await assert.rejects(rename.repository.submit({...base,action:'rename',record:{title:'  '}}),/title/);
  const batch=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false,deletedThreadIds:[second,threadId]}));
  assert.deepEqual((await batch.repository.submit({...base,action:'delete-batch',record:{targets}})).deletedThreadIds,[second,threadId]);
  await assert.rejects(batch.repository.submit({...base,action:'delete-batch',record:{targets:[targets[0],targets[0]]}}),/targets/);
  const wrong=fixture(()=>envelope('intracom-command-v1',{requestId,threadId,version:5,replayed:false,deletedThreadIds:[threadId]}));
  await assert.rejects(wrong.repository.submit({...base,action:'delete-batch',record:{targets}}),/every deletion/);
  assert.equal((await wrong.repository.submit({...base,action:'delete',record:{}})).version,5);
});
