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


test('request detail uses scoped update-inclusive RPC, paginates attachments and uses existing versioned mutations', async () => {
  const calls=[];
  const auth={isSignedIn:true,userId:'u1'};
  const row={id:'r1',version:2,requestStatus:'Borrowed',loggedBy:[{id:'u1'}],updates:[]};
  const api={async rpc(name,args,options){
    calls.push({name,args,options});
    if(name.endsWith('get_item')) return row;
    if(name.endsWith('bootstrap')) return {capabilities:['view','return','manage_tools']};
    if(name.endsWith('attachment_page_v2')) return args.p_offset===0?{items:[{id:'a1'}],total:2,cursor:'1'}:{items:[{id:'a2'}],total:2,cursor:null};
    if(name.endsWith('return_request')) return {...row,requestStatus:'Returned'};
    if(name.endsWith('release_inspected_v1')) return {id:'t1',availability:'Available',version:3};
    throw Error(name);
  }};
  const repo=createToolTraceabilityRepository({auth,api,workspaceId:'w1'});
  const result=await repo.detail('r1');
  assert.equal(result.own,true);
  assert.equal(result.attachments.length,2);
  assert.equal(calls[0].args.p_include_updates,true);
  assert.equal(await repo.inspectionAccess(),true);
  await repo.transition(row,'return');
  const transition=calls.find(c=>c.name.endsWith('return_request'));
  assert.equal(transition.args.p_expected_version,2);
  assert.equal(transition.args.p_full_return,true);
  assert.equal(transition.options.retryUnauthorized,false);
  await repo.releaseInspection({id:'t1',availability:'Returned',version:2});
  assert.equal(calls.at(-1).args.p_expected_tool_version,2);
  await assert.rejects(repo.releaseInspection({id:'t1',availability:'In Use',version:2}),/Refresh/);
  auth.userId='u2';
  await assert.rejects(repo.detail('r1'),/session changed/);
});


test('catalog and personnel management reuse native mutation contracts and role labels preserve USER', async () => {
  const calls=[];
  const auth={isSignedIn:true,userId:'u1'};
  const api={async rpc(name,args,options){
    calls.push({name,args,options});
    if(name.endsWith('personnel_manage_v2'))return {id:args.p_person_id??'p1',name:args.p_name,role:args.p_person_role,team:args.p_team,active:args.p_active,version:2};
    if(name.endsWith('create_tool'))return {id:'t1',...args.p_fields,version:1};
    if(name.endsWith('roles_page_v2'))return {items:[],total:0,cursor:null,capability_matrix:{USER:['view']}};
    if(name.endsWith('roles_update_v2'))return {user_id:args.p_user_id,role:args.p_role,enabled:args.p_enabled};
    if(name.endsWith('bootstrap'))return {role:'ADMIN',capabilities:['manage_personnel','manage_tools','admin']};
    throw Error(name);
  }};
  const repo=createToolTraceabilityRepository({auth,api,workspaceId:'w1'});
  assert.equal((await repo.access()).role,'ADMIN');
  const p=await repo.savePersonnel({name:' Test Person ',role:'Team Member',team:'Test Team'});
  assert.equal(calls.at(-1).args.p_expected_version,null);
  assert.equal(calls.at(-1).args.p_person_id,null);
  await repo.savePersonnel({name:'Test Person',role:'Team Leader',team:'Test Team'},p);
  assert.equal(calls.at(-1).args.p_expected_version,2);
  assert.equal(calls.at(-1).options.retryUnauthorized,false);
  await repo.createCatalog({name:'Fixture',itemType:'Equipment',category:'Safety'});
  assert.equal(calls.at(-1).args.p_fields.availability,'Available');
  await assert.rejects(repo.createCatalog({name:'',itemType:'Tool'}),/valid catalog/);
  await repo.rolePage('a',20);
  assert.equal(calls.at(-1).args.p_offset,20);
  await repo.saveRole({user_id:'u2',role:'LOGISTICS',enabled:true,updated_at:'v1'},'USER');
  assert.equal(calls.at(-1).args.p_role,'USER');
  assert.equal(calls.at(-1).args.p_expected_updated_at,'v1');
  await assert.rejects(repo.saveRole({user_id:'u2',protected_bootstrap:true},'USER'),/Protected/);
  auth.userId='u3';
  await assert.rejects(repo.createCatalog({name:'Fixture',itemType:'Tool'}),/session changed/);
});


test('role policy reads and writes exact workspace and role version, rejects mismatched receipt', async () => {
  const calls=[];
  const auth={isSignedIn:true,userId:'fixture'};
  const row={role:'USER',version:2,sections:{dashboard:true},actions:{create_request:true},actionLimits:{create_request:true}};
  let wrong=false;
  const api={async rpc(name,args,opts){
    calls.push({name,args,opts});
    if(name.endsWith('bootstrap'))return {role:'USER',capabilities:['view','create_request'],rolePolicy:row};
    if(name.endsWith('role_policy_get_v1'))return row;
    if(name.endsWith('role_policy_save_v1'))return {...row,version:wrong?2:3,sections:args.p_sections,actions:args.p_actions};
    throw Error(name);
  }};
  const repo=createToolTraceabilityRepository({auth,api,workspaceId:'w1'});
  assert.deepEqual((await repo.access()).rolePolicy,row);
  const current=await repo.rolePolicy('USER');
  const update={...current,sections:{dashboard:false}};
  assert.equal((await repo.saveRolePolicy(update)).version,3);
  assert.equal(calls.at(-1).args.p_expected_version,2);
  assert.equal(calls.at(-1).args.p_workspace_id,'w1');
  assert.equal(calls.at(-1).opts.retryUnauthorized,false);
  wrong=true;
  await assert.rejects(repo.saveRolePolicy(update),/unconfirmed/);
  auth.userId='different';
  await assert.rejects(repo.rolePolicy('USER'),/session changed/);
});


test('native Tool Traceability role editor never creates access or re-enables a disabled membership',async()=>{
 const calls=[];
 const repo=createToolTraceabilityRepository({auth:{isSignedIn:true,userId:'u1'},workspaceId:'w1',api:{async rpc(name,args){calls.push(args);return {user_id:args.p_user_id,role:args.p_role,enabled:args.p_enabled};}}});
 await assert.rejects(repo.saveRole({user_id:'u2',role:null,enabled:true},'USER'),/Refresh/);
 assert.equal(calls.length,0);
 await repo.saveRole({user_id:'u2',role:null,enabled:false,updated_at:null},'LOGISTICS');
 assert.equal(calls[0].p_enabled,false);
 assert.equal(calls[0].p_expected_updated_at,null);
 await repo.saveRole({user_id:'u2',role:'LOGISTICS',enabled:false,updated_at:'v1'},'USER');
 assert.equal(calls[1].p_enabled,false);
 assert.equal(calls[1].p_expected_updated_at,'v1');
});
