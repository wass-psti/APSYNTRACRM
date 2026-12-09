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

test('native repository create/read/update round-trip stays on the signed RPC contract', async () => {
  const state = { thread: null };
  const f = fixture((name, args) => {
    if (name === 'intracom_submit_v1') {
      if (args.p_action === 'create') {
        state.thread = {
          id: threadId,
          version: 1,
          title: args.p_record.title,
          body: args.p_record.body,
        };
        return envelope('intracom-command-v1', {
          requestId: args.p_request_id,
          threadId,
          version: 1,
          replayed: false,
        });
      }

      assert.equal(args.p_action, 'edit');
      assert.equal(args.p_expected_version, 1);
      state.thread = {
        ...state.thread,
        version: 2,
        body: args.p_record.body,
      };
      return envelope('intracom-command-v1', {
        requestId: args.p_request_id,
        threadId,
        version: 2,
        replayed: false,
      });
    }

    if (name === 'intracom_detail_v1') {
      return envelope('intracom-detail-v1', {
        thread: { ...state.thread },
        replies: [],
        events: [],
        resolutions: [],
      });
    }

    throw new Error('Unexpected INTRACOM RPC: ' + name);
  });

  const create = {
    requestId,
    action: 'create',
    record: {
      departmentId: 'SALES',
      type: 'Issue',
      title: 'Native persistence fixture',
      body: 'Original body',
    },
  };
  const created = await f.repository.submit(create);
  assert.equal(created.threadId, threadId);
  assert.equal((await f.repository.loadThread(threadId)).thread.body, 'Original body');

  const updateRequestId = '00000000-0000-4000-8000-000000000202';
  const updated = await f.repository.submit({
    requestId: updateRequestId,
    threadId,
    expectedVersion: 1,
    action: 'edit',
    record: { body: 'Updated body' },
  });
  assert.equal(updated.version, 2);
  assert.equal((await f.repository.loadThread(threadId)).thread.body, 'Updated body');
  assert.deepEqual(f.calls.map((call) => call.name), [
    'intracom_submit_v1',
    'intracom_detail_v1',
    'intracom_submit_v1',
    'intracom_detail_v1',
  ]);
});
