import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardMetrics, displayStatus, filterCatalog, isDate, newDraft, requestFields, selectPerson, selectTool, validateDraft } from '../apps/ToolTraceability/model.js';
import { createToolTraceabilityRepository } from '../apps/ToolTraceability/repository.js';
import { createFixtureRepository } from './fixtures/tool-traceability-preview.js';

test('reference metrics distinguish catalog and request counts', async () => {
  const snapshot = await createFixtureRepository().load();
  assert.deepEqual(dashboardMetrics(snapshot), {total:6,available:3,inUse:1,active:2,returned:1});
  assert.equal(displayStatus(snapshot.requests[0],'2026-11-29'),'Overdue');
  assert.equal(displayStatus(snapshot.requests[0],'2026-11-02'),'Borrowed');
});

test('duplicate names retain separate identities, repeated IDs and unavailable tools are rejected', async () => {
  const snapshot = await createFixtureRepository().load();
  const draft = newDraft('2026-11-29');
  assert.equal(filterCatalog(snapshot.tools,'wrench').length,2);
  assert.equal(selectTool(draft,snapshot.tools[0]),true);
  assert.equal(selectTool(draft,snapshot.tools[0]),false);
  assert.equal(selectTool(draft,snapshot.tools[1]),true);
  assert.equal(selectTool(draft,snapshot.tools[2]),false);
  assert.deepEqual(draft.toolIds,['t1','t2']);
});

test('request validates active roster, date ordering and exact native RPC field mapping', async () => {
  const snapshot = await createFixtureRepository().load();
  const draft = newDraft('2026-11-29');
  assert.ok(validateDraft(draft,snapshot).length);
  selectTool(draft,snapshot.tools[0]);
  selectPerson(draft,snapshot.personnel[0]);
  selectPerson(draft,snapshot.personnel[1]);
  assert.equal(selectPerson(draft,snapshot.personnel[1]),false);
  draft.end='2026-11-28';
  assert.ok(validateDraft(draft,snapshot).some(error=>error.includes('precede')));
  draft.end='2026-11-30';
  draft.purpose=' Repair ';
  assert.equal(validateDraft(draft,snapshot).length,0);
  assert.deepEqual(requestFields(draft,snapshot),{
    name:'Sample Leader',tools:{linkedItems:[{id:'t1'}]},_toolQuantities:{t1:1},
    teamLeader:[{id:'p1'}],teamMembers:[{id:'p2'}],
    borrowWindow:{from:'2026-11-29',to:'2026-11-30'},purpose:'Repair'
  });
  assert.equal(isDate('2026-02-30'),false);
  assert.equal(isDate('2028-02-29'),true);
  snapshot.personnel[0].active=false;
  assert.throws(()=>requestFields(draft,snapshot),/leader/);
});

test('isolated fixture submission persists within instance, not across instances', async () => {
  const repo=createFixtureRepository();
  const snapshot=await repo.load();
  const draft=newDraft('2026-11-29');
  selectTool(draft,snapshot.tools[0]); selectPerson(draft,snapshot.personnel[0]); draft.end='2026-11-30';
  await repo.submit(requestFields(draft,snapshot));
  const next=await repo.load();
  assert.equal(next.tools[0].availability,'Pending Approval');
  assert.equal(next.requests[0].isMine,true);
  assert.equal((await createFixtureRepository().load()).tools[0].availability,'Available');
});

test('signed repository uses only existing scoped read RPCs and follows pagination', async () => {
  const calls=[];
  const auth={isSignedIn:true,userId:'u1'};
  const api={async rpc(name,args) {
    calls.push({name,args});
    if(name.endsWith('list_tools')) return args.p_cursor===null ? {items:[{id:'t1'}],total:2,cursor:'1'} : {items:[{id:'t2'}],total:2,cursor:null};
    return {items:[],total:0,cursor:null};
  }};
  const repo=createToolTraceabilityRepository({auth,api,workspaceId:'w1'});
  assert.equal((await repo.load()).tools.length,2);
  assert.equal(typeof repo.submit,'function');
  assert.ok(calls.every(call=>call.args.p_workspace_id==='w1'));
  assert.deepEqual(new Set(calls.map(call=>call.name)),new Set(['tool_traceability_list_tools','tool_traceability_list_requests','tool_traceability_personnel_list_v2','tool_traceability_list_my_requests_v1']));
});

test('signed repository rejects repeated records and changed sessions without fixture fallback', async () => {
  const auth={isSignedIn:true,userId:'u1'};
  const api={async rpc(name,args) {
    if(name.endsWith('list_tools')) return {items:[{id:'t1'}],total:2,cursor:args.p_cursor===null?'1':null};
    return {items:[],total:0};
  }};
  const repo=createToolTraceabilityRepository({auth,api,workspaceId:'w1'});
  await assert.rejects(repo.load(),/repeated identifier/);
  auth.userId='u2';
  await assert.rejects(repo.load(),/session changed/);
});
