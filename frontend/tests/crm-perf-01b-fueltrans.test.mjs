import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyFuelTransRead,isFuelTransBadgeCountRead,createPresenceWriteGuard,isFuelTransPresenceWrite,isFuelTransOwnRoleRead,assertFuelTransMembershipReadBudget} from '../../scripts/cp-crm-perf-01b-fueltrans.mjs';
test('counts and lists are distinguished without retaining user-specific query values',()=>{
 const base='http://127.0.0.1:3000';
 assert.equal(classifyFuelTransRead(base+'/rest/v1/fueltrans_tickets?select=id&limit=1'),'ticket-count');
 assert.equal(classifyFuelTransRead(base+'/fueltrans_tickets?select=*&limit=6'),'ticket-list');
 assert.equal(classifyFuelTransRead(base+'/rest/v1/fueltrans_memberships?select=id'),'membership');
 assert.equal(classifyFuelTransRead(base+'/frontend/config.js'),null);
});

test('FuelTrans performance browser selector matches the current ticket queue markup',()=>{
 const browser=readFileSync('scripts/cp-crm-perf-01b-fueltrans.mjs','utf8');
 const app=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.match(browser,/\.ft-list-page\.ft-queue-page/);
 assert.match(app,/class="ft-list-page ft-queue-page"/);
 assert.doesNotMatch(browser,/\.ft-queue-panel/);
});

test('FuelTrans benchmark records the queue tab and sidebar badge count reads',()=>{
 const browser=readFileSync('scripts/cp-crm-perf-01b-fueltrans.mjs','utf8');
 assert.match(browser,/expectedCountRequests=destination==='dashboard'\?7:2/);
 assert.match(browser,/six KPI counts \+ sidebar badge total/);
 assert.match(browser,/inactive-tab total \+ sidebar badge total/);
});

test('FuelTrans active sidebar badge read is distinguished from KPI counts',()=>{
 const query=new URLSearchParams({select:'id',limit:'1',offset:'0',status:'in.("Open","Under L1 Review")'});
 const base='http://127.0.0.1:3000/rest/v1/fueltrans_tickets?';
 assert.equal(isFuelTransBadgeCountRead(base+query.toString()),true);
 assert.equal(isFuelTransBadgeCountRead(base+'select=id&limit=1&status=eq.Open'),false);
 assert.equal(isFuelTransBadgeCountRead(base+'select=*&limit=25&status=in.%28%22Open%22%29'),false);
});

test('FuelTrans benchmark waits for a fresh sidebar badge response before measuring navigation',()=>{
 const browser=readFileSync('scripts/cp-crm-perf-01b-fueltrans.mjs','utf8');
 assert.match(browser,/page\.waitForResponse\(response=>isFuelTransBadgeCountRead\(response\.url\(\)\)/);
 assert.match(browser,/const badgeResponse=await badgeRead/);
 assert.match(browser,/badgeResponse\.ok\(\)/);
});

test('benchmark permits only the tab-owned presence lifecycle',()=>{
 const workspaceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const userId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const sessionId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 const url='http://127.0.0.1:3000/rest/v1/fueltrans_sessions';
 const guard=createPresenceWriteGuard({workspaceId,userId});
 const body={workspace_id:workspaceId,user_id:userId,session_id:sessionId};
 const now='2026-12-16T02:00:00Z';
 const query=new URLSearchParams({workspace_id:'eq.'+workspaceId,user_id:'eq.'+userId,session_id:'eq.'+sessionId});
 const patch={url:url+'?'+query,method:'PATCH',body:{last_activity:now}};
 assert.equal(guard(patch),false);
 assert.equal(guard({url,method:'POST',body:{...body,user_id:sessionId}}),false);
 assert.equal(guard({url,method:'POST',body:{...body,workspace_id:sessionId}}),false);
 assert.equal(guard({url,method:'POST',body:{...body,terminated_at:now}}),false);
 assert.equal(guard({url,method:'POST',body}),true);
 assert.equal(guard({url,method:'POST',body}),false);
 assert.equal(guard(patch),true);
 assert.equal(guard({...patch,body:{last_activity:now,terminated_at:now}}),true);
 assert.equal(guard({...patch,url:url+'?workspace_id=eq.'+workspaceId}),false);
 assert.equal(guard({...patch,url:patch.url+'&user_id=eq.'+userId}),false);
 assert.equal(guard({...patch,url:patch.url.replace('session_id=eq.'+sessionId,'session_id=eq.'+userId)}),false);
 assert.equal(guard({...patch,body:{last_activity:now,user_id:sessionId}}),false);
 assert.equal(guard({...patch,body:{last_activity:now,terminated_at:'bad'}}),false);
 assert.equal(guard({...patch,method:'DELETE'}),false);
 for(const table of ['fueltrans_tickets','fueltrans_memberships','fueltrans_notifications','rpc/fueltrans_role_assign_v1']){
  assert.equal(guard({url:url.replace('fueltrans_sessions',table),method:'POST',body}),false);
 }
});

test('presence response matching accepts both proxy and rewritten PostgREST paths',()=>{
 const base='http://127.0.0.1:3000';
 for(const prefix of ['/rest/v1','']){
  assert.equal(isFuelTransPresenceWrite(base+prefix+'/fueltrans_sessions?','POST'),true);
  assert.equal(isFuelTransPresenceWrite(base+prefix+'/fueltrans_sessions?workspace_id=eq.x','PATCH'),true);
  assert.equal(isFuelTransPresenceWrite(base+prefix+'/fueltrans_sessions','GET'),false);
  assert.equal(isFuelTransPresenceWrite(base+prefix+'/fueltrans_sessions','DELETE'),false);
  assert.equal(isFuelTransPresenceWrite(base+prefix+'/fueltrans_tickets','POST'),false);
 }
});

test('mobile benchmark waits for the sidebar drawer to finish opening, not transient visibility',()=>{
 const browser=readFileSync('scripts/cp-ft-ui07-real-browser.mjs','utf8');
 assert.match(browser,/element\.hasAttribute\('data-nav-open'\)/);
 assert.match(browser,/getBoundingClientRect\(\)\.left>=-1/);
 assert.match(browser,/getComputedStyle\(sidebar\)\.visibility==='visible'/);
 assert.doesNotMatch(browser,/if\(!await navigation\.isVisible\(\)\)/);
});

test('role reconciliation allowance is exact to the signed actor and active workspace',()=>{
 const scope={workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',userId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};
 const query=new URLSearchParams({select:'workspace_id,user_id,role,client_code,enabled,status,display_name,email',workspace_id:'eq.'+scope.workspaceId,user_id:'eq.'+scope.userId,enabled:'eq.true',status:'eq.active',limit:'1'});
 const base='http://127.0.0.1:3000';
 for(const prefix of ['/rest/v1','']){
  const url=base+prefix+'/fueltrans_memberships?'+query;
  assert.equal(isFuelTransOwnRoleRead(url,'GET',scope),true);
  assert.equal(isFuelTransOwnRoleRead(url,'POST',scope),false);
  assert.equal(isFuelTransOwnRoleRead(url.replace(scope.userId,scope.workspaceId),'GET',scope),false);
  assert.equal(isFuelTransOwnRoleRead(url.replace('limit=1','limit=100'),'GET',scope),false);
  assert.equal(isFuelTransOwnRoleRead(url+'&user_id=eq.foreign','GET',scope),false);
 }
 const rows=[{operation:'ticket-count'},{operation:'ticket-list'},{operation:'membership',ownRoleRead:true}];
 assert.equal(assertFuelTransMembershipReadBudget(rows,1000),1);
 assert.throws(()=>assertFuelTransMembershipReadBudget([...rows,{operation:'membership',ownRoleRead:true}],1000),/exceeded/);
 assert.throws(()=>assertFuelTransMembershipReadBudget([{operation:'membership',ownRoleRead:false}],30000),/unscoped/);
 assert.equal(assertFuelTransMembershipReadBudget([...rows,{operation:'membership',ownRoleRead:true}],20000),2);
});
