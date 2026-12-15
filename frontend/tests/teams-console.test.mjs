import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TeamsClient,validateTeamsSnapshot,validateOrganizationalTeamsSnapshot,withDepartmentReferences} from '../teams/teams-client.js';
import {renderTeamsConsole} from '../teams/teams-ui.js';
const ws='00000000-0000-4000-8000-000000000001';
const actor='11111111-1111-4111-8111-111111111111';
const finance='22222222-2222-4222-8222-222222222222';
const general='33333333-3333-4333-8333-333333333333';
const user='44444444-4444-4444-8444-444444444444';
const board='55555555-5555-4555-8555-555555555555';
const snap=(admin=true)=>({
 contract:'apsyntra-teams-v1',authorized:true,workspaceId:ws,actorId:actor,
 revision:7,canManageSystemAdmins:admin,
 teams:[
  {id:finance,name:'Finance',isSystem:false,canManage:true,memberCount:1,ownerCount:1,contentCount:1,systemAdminCount:0,avatarUrl:null,coverUrl:null},
  ...(admin?[{id:general,name:'General administration',isSystem:true,canManage:true,memberCount:1,ownerCount:1,contentCount:0,systemAdminCount:1,avatarUrl:null,coverUrl:null}]:[])
 ],
 members:[
  {teamId:finance,userId:user,name:'Taylor',email:'taylor@example.com',title:'Finance Analyst',
   isOwner:true,systemAdminSource:'none',systemAdminExplicit:false,grantedByName:null,grantedAt:null},
  ...(admin?[{teamId:general,userId:actor,name:'Manager',email:'manager@example.com',title:'CEO',
   isOwner:true,systemAdminSource:'inherited',systemAdminExplicit:false,grantedByName:null,grantedAt:null}]:[])
 ],
 directory:[{userId:user,name:'Taylor',email:'taylor@example.com'},
  {userId:actor,name:'Manager',email:'manager@example.com'}],
 content:[{teamId:finance,contentType:'board',contentId:board,name:'Budget board',accessLevel:'viewer'}]
});
test('Teams snapshot contract validates workspace and actor, rejects forged metadata',()=>{
 const signed=validateTeamsSnapshot(snap(),{workspaceId:ws,actorId:actor});
 assert.equal(signed.status,'VERIFIED_TEAMS');
 assert.equal(signed.teams.length,2);
 assert.equal(signed.members[1].systemAdminSource,'inherited');
 assert.equal(validateTeamsSnapshot({...snap(),actorId:user},{workspaceId:ws,actorId:actor}).status,'UNAVAILABLE');
 assert.equal(validateTeamsSnapshot({...snap(),revision:'7'},{workspaceId:ws,actorId:actor}).status,'UNAVAILABLE');
 const duplicate=snap();duplicate.members.push(duplicate.members[0]);
 assert.equal(validateTeamsSnapshot(duplicate,{workspaceId:ws,actorId:actor}).status,'UNAVAILABLE');
 const forged=snap();forged.teams[0].ownerCount=0;
 assert.equal(validateTeamsSnapshot(forged,{workspaceId:ws,actorId:actor}).status,'UNAVAILABLE');
});
test('team owner sees own teams without a synthetic System Admin team',()=>{
 const signed=validateTeamsSnapshot(snap(false),{workspaceId:ws,actorId:actor});
 assert.equal(signed.status,'VERIFIED_TEAMS');
 assert.equal(signed.canManageSystemAdmins,false);
});
test('UI reproduces Teams shell, two panes, users/content, crown and inherited shield',()=>{
 const data=validateTeamsSnapshot(snap(),{workspaceId:ws,actorId:actor});
 const html=renderTeamsConsole({snapshot:data,selectedTeamId:general});
 for(const text of ['class="teams-backdrop"','role="dialog"','Teams','New team','Search teams',
  'All teams','Information Technology', 'Users: 1','Content: 0','System Admin',
  'Inherited from General administration','teams-owner']) {
  if(text==='Information Technology')continue;
  assert.ok(html.includes(text),'missing '+text);
 }
 assert.match(html,/Remove this user from General administration to revoke/);
 assert.match(html,/data-action="teams-close"/);
 assert.match(html,/data-action="teams-theme"/);
 assert.match(html,/data-teams-theme="dark"/);
 const content=renderTeamsConsole({snapshot:data,selectedTeamId:finance,tab:'content'});
 assert.match(content,/Budget board/);
 assert.match(content,/Assign content/);
});
test('signed Teams client rejects absent service and unconfirmed receipts',async()=>{
 const missing=new TeamsClient({rpc:async()=>{throw Object.assign(Error('Missing'),{status:404,code:'PGRST202'});}});
 assert.equal((await missing.snapshot({workspaceId:ws,actorId:actor})).status,'UNAVAILABLE');
 const calls=[];
 const client=new TeamsClient({rpc:async(name,args)=>{
  calls.push({name,args});
  return name==='apsyntra_teams_snapshot'?snap():
    {contract:'apsyntra-teams-change-v1',state:'committed',
     workspaceId:ws,actorId:actor,action:'make_owner',revision:8};
 }});
 assert.equal((await client.snapshot({workspaceId:ws,actorId:actor})).status,'VERIFIED_TEAMS');
 const r=await client.change({workspaceId:ws,actorId:actor,
  action:'make_owner',teamId:finance,userId:user,expectedRevision:7});
 assert.equal(r.revision,8);
 assert.deepEqual(calls[1].args,{
  p_workspace_id:ws,p_action:'make_owner',p_team_id:finance,
  p_target_user_id:user,p_destination_team_id:null,p_name:null,
  p_content_type:null,p_content_id:null,p_access_level:null,
  p_asset_url:null,p_expected_revision:7
 });
 await assert.rejects(()=>client.change({workspaceId:ws,actorId:actor,action:'make_owner',
  expectedRevision:7,teamId:'invalid'}),/Invalid/);
 const bad=new TeamsClient({rpc:async()=>({contract:'apsyntra-teams-change-v1',
  state:'committed',workspaceId:ws,actorId:actor,action:'make_owner',revision:7})});
 await assert.rejects(()=>bad.change({workspaceId:ws,actorId:actor,
  action:'make_owner',teamId:finance,userId:user,expectedRevision:7}),/acknowledgement/);
});
test('review SQL carries ID-backed protected team, last-admin, audit and revision guards',()=>{
 const sql=readFileSync('sql/cp-teams-role-management-CANDIDATE-NOT-APPLIED.sql','utf8');
 for(const code of ['is_system boolean','PRIMARY KEY(team_id,user_id)',
  'private.apsyntra_system_admin_grants','private.apsyntra_teams_audit_log',
  'apsyntra_team_is_system_admin','apsyntra_team_effective_board_role',
  'last System Admin cannot be removed','apsyntra_teams_snapshot',
  'apsyntra_teams_change','p_expected_revision','FORCE ROW LEVEL SECURITY',
  'approved_seed_admin','General administration cannot be deleted']){
  assert.ok(sql.includes(code),'missing '+code);
 }
 assert.doesNotMatch(sql,/\bdepartment\s*=\s*'Information Technology'/);
 assert.doesNotMatch(readFileSync('frontend/teams/teams-controller.js','utf8'),
  /localStorage|sessionStorage|\.from\(['"]apsyntra_team/);
});

import {TeamsController} from '../teams/teams-controller.js';
const context={user_id:actor,workspace_id:ws};
// Existing fixtures model a server without CP-CRM-TEAMS-07 unless a test opts in.
const ojtAbsent=rpc=>async(name,args)=>{
 if(name.startsWith('apsyntra_org_teams_ojt_'))throw Object.assign(Error('Missing'),{status:404,code:'PGRST202'});
 return rpc(name,args);
};
const controllerFor=(rpc,extra={})=>new TeamsController({
 api:{context:async()=>context,rpc:extra.ojt?rpc:ojtAbsent(rpc)},auth:{isSignedIn:true,userId:actor,getVerifiedUser:async()=>({id:actor})},
 getContext:()=>context,getBoards:()=>[{id:general,name:'Other board'}],...extra
});
test('native Teams unavailable never substitutes TimeTracker Employees',async()=>{
 const calls=[];let employeeReads=0;
 const controller=controllerFor(async name=>{calls.push(name);throw Object.assign(Error('Missing'),{status:404,code:'PGRST202'})},
  {loadEmployeeDirectory:async()=>{employeeReads++;throw Error('Wrong data source')}});
 await controller.load();
 assert.equal(controller.snapshot.status,'UNAVAILABLE');
 assert.match(controller.error,/signed Teams endpoints are unavailable/);
 assert.deepEqual(calls,['apsyntra_teams_snapshot','apsyntra_org_teams_snapshot']);
 assert.equal(employeeReads,0);
 const html=renderTeamsConsole({snapshot:controller.snapshot,error:controller.error});
 assert.match(html,/Team management is not available yet/);
 assert.doesNotMatch(html,/TimeTracker role|Organizational directory|Search employees/);
 assert.match(html,/data-action="teams-create" disabled/);
});
test('native Teams uses signed records, not employee-derived teams, and handles denied reads',async()=>{
 let denied=false;const calls=[];
 const controller=controllerFor(async name=>{calls.push(name);if(denied)throw Error('Denied');return snap();});
 await controller.load();assert.equal(controller.snapshot.status,'VERIFIED_TEAMS');
 await controller.act('teams-select',{dataset:{teamId:finance}});
 assert.equal(controller.selectedTeamId,finance);
 await controller.act('teams-tab',{dataset:{tab:'content'}});
 assert.equal(controller.tab,'content');
 assert.match(renderTeamsConsole({snapshot:controller.snapshot,selectedTeamId:finance,tab:'content'}),/Budget board/);
 denied=true;await controller.load();assert.equal(controller.snapshot,null);assert.match(controller.error,/Denied/);
 assert.deepEqual(calls,['apsyntra_teams_snapshot','apsyntra_teams_snapshot']);
});
test('native content actions do not require a user row',async()=>{
 const controller=controllerFor(async()=>snap());await controller.load();
 controller.selectedTeamId=finance;
 const prompts=[];controller.ask=(...args)=>prompts.push(args);
 await controller.act('teams-assign-content',{dataset:{}});
 await controller.act('teams-content-remove',{dataset:{contentType:'board',contentId:board}});
 assert.equal(prompts.length,2);
 assert.equal(prompts[0][2],'assign_content');assert.match(prompts[0][4],/Other board/);
 assert.equal(prompts[1][2],'remove_content');assert.equal(prompts[1][3].contentId,board);
});
test('Teams route and controller do not wire a TimeTracker employee fallback',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const route=app.slice(app.indexOf('async function ensureTeamsController()'),app.indexOf('const e=value=>',app.indexOf('async function ensureTeamsController()')));
 assert.match(route,/new TeamsController/);
 assert.doesNotMatch(route,/employeeBoardId|loadEmployeeDirectory|projectDepartmentTeams/);
 assert.match(route,/timeTracker\.employeeDirectory\(boardId\)/);
 assert.match(route,/timeTracker\.assignEmployeeDepartment\(boardId,userId,department\)/);
 const controller=readFileSync('frontend/teams/teams-controller.js','utf8');
 assert.doesNotMatch(controller,/departmentRoster|renderDepartmentTeams|projectDepartmentTeams|loadEmployeeDirectory/);
});

const orgRaw=()=>({contract:'apsyntra-organizational-teams-v1',workspaceId:ws,actorId:actor,revision:7,
 teams:[{id:finance,name:'Cross-functional project',memberCount:1}],
 members:[{teamId:finance,userId:user,name:'Taylor',email:'taylor@example.com'}],
 directory:[{userId:user,name:'Taylor',email:'taylor@example.com'},{userId:actor,name:'Manager',email:'manager@example.com'}]});
const reference=()=>({boardId:board,data:{contract:'tt-department-directory-1',boardId:board,
 actorId:actor,workspaceId:ws,assignments:[{userId:user,department:'Engineering'},{userId:actor,department:'Finance'}]}});
const absent=()=>Object.assign(Error('Missing'),{status:404,code:'PGRST202'});
test('organizational snapshot validates independent membership and does not infer authority',()=>{
 const raw=orgRaw(),data=validateOrganizationalTeamsSnapshot(raw,{workspaceId:ws,actorId:actor});
 assert.equal(data.mode,'organizational');assert.equal(data.canCreateTeams,true);
 assert.equal(data.canManageSystemAdmins,false);assert.equal(data.teams[0].isSystem,false);
 assert.equal(data.members[0].isOwner,false);
 assert.equal(validateOrganizationalTeamsSnapshot({...raw,actorId:user},{workspaceId:ws,actorId:actor}).status,'UNAVAILABLE');
 assert.equal(validateOrganizationalTeamsSnapshot({...raw,members:[...raw.members,...raw.members]},{workspaceId:ws,actorId:actor}).status,'UNAVAILABLE');
 assert.equal(validateOrganizationalTeamsSnapshot({...raw,teams:[{...raw.teams[0],memberCount:2}]},{workspaceId:ws,actorId:actor}).status,'UNAVAILABLE');
 const enriched=withDepartmentReferences(data,reference());
 assert.equal(enriched.teams.length,1);assert.equal(enriched.members.length,1);
 assert.equal(enriched.members[0].department,'Engineering');
 assert.equal(enriched.directory.length,2);
 assert.equal(withDepartmentReferences(data,{...reference(),data:{...reference().data,actorId:user}}),data);
 const html=renderTeamsConsole({snapshot:enriched,selectedTeamId:finance,tab:'content'});
 assert.match(html,/Cross-functional project/);assert.match(html,/Engineering/);
 assert.doesNotMatch(html,/data-action="teams-create" disabled|teams-owner-add|teams-admin-grant|teams-assign-content|data-tab="content"|teams-admins-only/);
 assert.match(html,/Membership does not grant application or board access/);
});
test('organizational client uses its distinct RPC only when the legacy service is absent',async()=>{
 const calls=[];
 const client=new TeamsClient({rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(name==='apsyntra_org_teams_snapshot')return orgRaw();
  return {contract:'apsyntra-organizational-teams-change-v1',state:'committed',workspaceId:ws,
   actorId:actor,action:'add_member',teamId:finance,revision:8};
 }});
 const data=await client.snapshot({workspaceId:ws,actorId:actor});
 await client.change({workspaceId:ws,actorId:actor,mode:data.mode,action:'add_member',teamId:finance,userId:actor,expectedRevision:7});
 assert.deepEqual(calls.map(c=>c.name),['apsyntra_teams_snapshot','apsyntra_org_teams_snapshot','apsyntra_org_teams_change']);
 assert.deepEqual(calls[2].args,{p_workspace_id:ws,p_action:'add_member',p_team_id:finance,p_user_id:actor,
  p_destination_team_id:null,p_name:null,p_expected_revision:7});
 await assert.rejects(()=>client.change({workspaceId:ws,actorId:actor,mode:data.mode,action:'grant_admin',teamId:finance,userId:actor,expectedRevision:7}),/Invalid/);
 await assert.rejects(()=>client.change({workspaceId:ws,actorId:actor,mode:data.mode,action:'create',
  name:'Invalid',userId:user,expectedRevision:7}),/Invalid/);
 assert.equal(calls.length,3);
 const deniedCalls=[];
 const denied=new TeamsClient({rpc:async name=>{deniedCalls.push(name);throw Error('Denied');}});
 await assert.rejects(()=>denied.snapshot({workspaceId:ws,actorId:actor}),/Denied/);
 assert.deepEqual(deniedCalls,['apsyntra_teams_snapshot']);
});
test('organizational controller creates teams independently of administrator-grant capability',async()=>{
 let referenceReads=0,revision=7;const calls=[];
 const controller=controllerFor(async(name,args)=>{
  calls.push(name);
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(name==='apsyntra_org_teams_snapshot')return {...orgRaw(),revision,
   teams:revision===7?orgRaw().teams:[...orgRaw().teams,{id:general,name:'New project',memberCount:0}]};
  revision++;return {contract:'apsyntra-organizational-teams-change-v1',state:'committed',
   workspaceId:ws,actorId:actor,action:args.p_action,teamId:general,revision};
 },{loadDepartmentReferences:async()=>{referenceReads++;return reference();}});
 await controller.load();assert.equal(controller.snapshot.members[0].department,'Engineering');
 const prompts=[];controller.ask=(...args)=>prompts.push(args);
 await controller.act('teams-create',{dataset:{}});assert.equal(prompts[0][2],'create');
 controller.selectedTeamId=finance;
 await controller.act('teams-assign-content',{dataset:{}});
 await controller.act('teams-owner-add',{dataset:{userId:user}});
 assert.equal(prompts.length,1);
 await controller.mutate('create',{name:'New project'});
 assert.equal(controller.snapshot.revision,8);assert.equal(controller.selectedTeamId,general);
 assert.equal(controller.snapshot.teams.length,2);assert.equal(controller.snapshot.members.length,1);
 assert.equal(referenceReads,2);assert.equal(calls.filter(n=>n==='apsyntra_org_teams_change').length,1);
});
test('unavailable department reference leaves signed organizational teams usable',async()=>{
 const controller=controllerFor(async name=>{if(name==='apsyntra_teams_snapshot')throw absent();return orgRaw();},
  {loadDepartmentReferences:async()=>{throw Error('Department reference denied');}});
 await controller.load();
 assert.equal(controller.snapshot.mode,'organizational');
 assert.equal(controller.snapshot.members.length,1);assert.equal(controller.error,'');
});

test('organizational receipt without matching persisted records cannot report success',async()=>{
 let revision=7;const toasts=[];
 const controller=controllerFor(async(name,args)=>{
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(name==='apsyntra_org_teams_snapshot')return {...orgRaw(),revision};
  revision++;return {contract:'apsyntra-organizational-teams-change-v1',state:'committed',
   workspaceId:ws,actorId:actor,action:args.p_action,teamId:general,revision};
 },{onToast:message=>toasts.push(message)});
 await controller.load();
 await assert.rejects(()=>controller.mutate('create',{name:'Not persisted'}),/not confirmed by persisted records/);
 assert.equal(toasts.length,0);
 assert.equal(controller.snapshot.teams.length,1);
});

const managementReference=()=>({...reference(),management:{
 userId:actor,workspaceId:ws,boardId:board,moduleRole:'System Admin',
 employees:{scope:'SIGNED_TIMETRACKER_EMPLOYEES',userId:actor,workspaceId:ws,boardId:board,
  departmentsReady:true,members:[{id:user,department:'Engineering'}]},
 departmentCatalog:{scope:'SIGNED_TIMETRACKER_DEPARTMENT_CATALOG',userId:actor,workspaceId:ws,boardId:board,
  departments:[{id:general,name:'Engineering'},{id:finance,name:'Finance'}]}
}});
test('registered users remain visible when zero teams exist, with distinct All teams empty state',()=>{
 const data=validateOrganizationalTeamsSnapshot({...orgRaw(),teams:[],members:[]},{workspaceId:ws,actorId:actor});
 const enriched=withDepartmentReferences(data,managementReference());
 const html=renderTeamsConsole({snapshot:enriched});
 assert.match(html,/All users/);assert.match(html,/2 registered users/);
 assert.match(html,/Taylor/);assert.match(html,/Manager/);assert.match(html,/Not in a team/);
 assert.match(html,/No teams yet/);assert.match(html,/teams-directory-add[^>]*disabled/);
 assert.match(html,/teams-department-edit/);
 assert.equal((html.match(/data-action="teams-department-edit"/g)||[]).length,2); // direct and menu, one eligible user
 const teams=renderTeamsConsole({snapshot:enriched,directoryView:false});
 assert.match(teams,/No team members yet/);assert.doesNotMatch(teams,/taylor@example.com/);
 assert.equal(enriched.teams.length,0);assert.equal(enriched.members.length,0);
});
test('directory membership display and search do not infer departments or team memberships',()=>{
 const data=withDepartmentReferences(validateOrganizationalTeamsSnapshot(orgRaw(),{workspaceId:ws,actorId:actor}),managementReference());
 const html=renderTeamsConsole({snapshot:data,userSearch:'finance'});
 assert.match(html,/Manager/);assert.doesNotMatch(html,/taylor@example.com/);
 assert.match(renderTeamsConsole({snapshot:data,userSearch:'cross-functional'}),/Taylor/);
 assert.match(renderTeamsConsole({snapshot:data,selectedTeamId:finance}),/Taylor/);
 assert.doesNotMatch(renderTeamsConsole({snapshot:data,selectedTeamId:finance}),/manager@example.com/);
 assert.equal(data.directory.find(p=>p.userId===actor).canAssignDepartment,false);
 const invalid=managementReference();invalid.management.workspaceId=general;
 assert.equal(withDepartmentReferences(data,invalid).directory.some(p=>p.canAssignDepartment),false);
});
test('directory can select target team without existing membership and uses the existing mutation',async()=>{
 const controller=controllerFor(async name=>{if(name==='apsyntra_teams_snapshot')throw absent();return orgRaw();});
 await controller.load();const prompts=[];controller.ask=(...args)=>prompts.push(args);
 await controller.act('teams-directory-add',{dataset:{userId:actor}});
 assert.equal(prompts[0][2],'add_member');assert.equal(prompts[0][3].userId,actor);
 assert.match(prompts[0][4],/name="teamId"/);assert.match(prompts[0][4],/Cross-functional project/);
 await assert.rejects(()=>controller.act('teams-directory-add',{dataset:{userId:user}}),/Create a team/);
 await controller.act('teams-select',{dataset:{teamId:''}});assert.equal(controller.directoryView,false);
 await controller.act('teams-directory',{dataset:{}});assert.equal(controller.directoryView,true);
});
test('department changes reuse existing authorized adapter, verify readback and preserve Teams',async()=>{
 let department='Engineering';const writes=[];
 const controller=controllerFor(async name=>{if(name==='apsyntra_teams_snapshot')throw absent();return orgRaw();},{
  loadDepartmentReferences:async()=>{const r=managementReference();r.data.assignments[0].department=department;r.management.employees.members[0].department=department;return r;},
  assignDepartment:async args=>{writes.push(args);department=args.department;}
 });
 await controller.load();const prompts=[];controller.ask=(...args)=>prompts.push(args);
 await controller.act('teams-department-edit',{dataset:{userId:user}});
 assert.equal(prompts[0][2],'assign_department');assert.match(prompts[0][4],/value="Engineering" selected/);
 await assert.rejects(()=>controller.changeDepartment({userId:actor,department:'Finance'}),/eligible/);
 await assert.rejects(()=>controller.changeDepartment({userId:user,department:'Fake department'}),/current department/);
 await controller.changeDepartment({userId:user,department:'Finance'});
 assert.deepEqual(writes,[{boardId:board,userId:user,department:'Finance'}]);
 assert.equal(controller.snapshot.directory.find(p=>p.userId===user).department,'Finance');
 assert.equal(controller.snapshot.teams.length,1);assert.equal(controller.snapshot.members.length,1);
 assert.equal(controller.snapshot.revision,7);
});
test('unconfirmed department readback never reports success',async()=>{
 const toasts=[];const controller=controllerFor(async name=>{if(name==='apsyntra_teams_snapshot')throw absent();return orgRaw();},{
  loadDepartmentReferences:async()=>managementReference(),assignDepartment:async()=>{},onToast:m=>toasts.push(m)
 });
 await controller.load();
 await assert.rejects(()=>controller.changeDepartment({userId:user,department:'Finance'}),/could not be confirmed/);
 assert.equal(toasts.length,0);assert.equal(controller.snapshot.directory[0].department,'Engineering');
});

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
test('background reconciliation coalesces and retains verified rows on unchanged refresh',async()=>{
 let pause=null,reads=0;const states=[];
 const c=controllerFor(async name=>{
  if(name==='apsyntra_teams_snapshot')throw absent();
  reads++;return pause?pause.promise:orgRaw();
 });
 c.render=()=>states.push({snapshot:c.snapshot,loading:c.loading,busy:c.busy});
 await c.load();const initial=c.snapshot;states.length=0;pause=deferred();
 const first=c.load({background:true}),second=c.load({background:true});
 assert.equal(c.snapshot,initial);assert.equal(c.loading,false);
 pause.resolve(orgRaw());assert.equal(await first,true);assert.equal(await second,true);
 assert.equal(reads,2);assert.equal(c.snapshot,initial);
 assert.ok(states.every(s=>s.snapshot===initial&&!s.loading));
});
test('mutation retains verified data through preflight and readback and defers background refresh',async()=>{
 let revision=7,created=false,readback=deferred(),writes=0;const states=[];
 const c=controllerFor(async(name,args)=>{
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(name==='apsyntra_org_teams_snapshot'){
   if(created)return readback.promise;
   return orgRaw();
  }
  writes++;created=true;revision++;return {contract:'apsyntra-organizational-teams-change-v1',state:'committed',
   workspaceId:ws,actorId:actor,action:args.p_action,teamId:general,revision};
 });
 c.render=()=>states.push({snapshot:c.snapshot,busy:c.busy,loading:c.loading});
 await c.load();const initial=c.snapshot;states.length=0;
 const mutation=c.mutate('create',{name:'New team'});
 assert.equal(c.snapshot,initial);assert.equal(c.busy,true);
 assert.equal(await c.load({background:true}),false);
 readback.resolve({...orgRaw(),revision:8,teams:[...orgRaw().teams,{id:general,name:'New team',memberCount:0}]});
 await mutation;
 assert.equal(writes,1);assert.equal(c.snapshot.revision,8);assert.equal(c.selectedTeamId,general);
 assert.ok(states.every(s=>s.snapshot&&!s.loading));assert.equal(c.busy,false);
});
test('late background read cannot overwrite a newer verified mutation',async()=>{
 const stale=deferred();let reads=0,revision=7,created=false,started=false;
 const c=controllerFor(async(name,args)=>{
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(name==='apsyntra_org_teams_snapshot'){
   reads++;
   if(reads===2){started=true;return stale.promise;}
   return {...orgRaw(),revision,teams:created?[...orgRaw().teams,{id:general,name:'New team',memberCount:0}]:orgRaw().teams};
  }
  revision++;created=true;return {contract:'apsyntra-organizational-teams-change-v1',state:'committed',
   workspaceId:ws,actorId:actor,action:args.p_action,teamId:general,revision};
 });
 await c.load();const refresh=c.load({background:true});
 while(!started)await Promise.resolve();
 await c.mutate('create',{name:'New team'});stale.resolve(orgRaw());
 assert.equal(await refresh,false);assert.equal(c.snapshot.revision,8);assert.equal(c.snapshot.teams.length,2);
});
test('late mutation continuation cannot write after navigation unmount',async()=>{
 const preflight=deferred();let calls=0,writes=0,started=false;
 const c=controllerFor(async name=>{
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(name==='apsyntra_org_teams_snapshot'){
   if(++calls===2){started=true;return preflight.promise;}return orgRaw();
  }
  writes++;throw Error('unexpected write');
 });
 await c.load();const work=c.mutate('create',{name:'New team'});
 while(!started)await Promise.resolve();
 globalThis.document={removeEventListener(){}};
 try{c.unmount();preflight.resolve(orgRaw());await work;assert.equal(writes,0);assert.equal(c.snapshot,null);}
 finally{delete globalThis.document;}
});
test('transient refresh retains verified view but authoritative denial clears it',async()=>{
 let failure=null;
 const c=controllerFor(async name=>{
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(failure)throw failure;
  return orgRaw();
 });
 await c.load();const snapshot=c.snapshot;
 failure=Object.assign(Error('Offline'),{status:503});
 assert.equal(await c.load({background:true}),false);assert.equal(c.snapshot,snapshot);assert.match(c.refreshError,/last verified/);
 failure=Object.assign(Error('Denied'),{status:403});
 assert.equal(await c.load({background:true}),false);assert.equal(c.snapshot,null);assert.match(c.error,/Denied/);
});
test('empty add-user search explains why a registered member is excluded',()=>{
 const data=validateOrganizationalTeamsSnapshot(orgRaw(),{workspaceId:ws,actorId:actor});
 const html=renderTeamsConsole({snapshot:data,selectedTeamId:finance,addUsersOpen:true,addUsersSearch:'Taylor'});
 assert.match(html,/No matching users available/);assert.doesNotMatch(html,/data-action="teams-member-add"/);
});
test('shared shell retains same-scope Teams host and background refresh uses quiet controller path',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/const preserveTeams=body===/);
 assert.match(app,/preserveContent:unchangedBackground\|\|stableRegistry\|\|preserveDda[^\n]+\|\|preserveTeams/);
 assert.match(app,/teamsController\.load\(\{background:true\}\)/);
 assert.match(app,/teamsController\?\.hasPendingEdit\(\)/);
 assert.match(app,/function invalidateSignedSyncView[^\n]+\n teamsController\?\.unmount\(\)/);
});

test('refresh started before a dialog opens defers valid revision adoption, but denial clears the dialog',async()=>{
 let next=deferred(),reads=0,started=false;
 const c=controllerFor(async name=>{
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(++reads===1)return orgRaw();
  started=true;return next.promise;
 });
 await c.load();const original=c.snapshot;
 const refresh=c.load({background:true});while(!started)await Promise.resolve();
 c.modal='unsaved form';c.pending={action:'rename'};
 next.resolve({...orgRaw(),revision:8});
 assert.equal(await refresh,false);assert.equal(c.snapshot,original);assert.equal(c.modal,'unsaved form');
 c.modal=null;c.pending=null;started=false;next=deferred();
 const denied=c.load({background:true});while(!started)await Promise.resolve();
 c.modal='another unsaved form';c.pending={action:'rename'};
 next.reject(Object.assign(Error('Denied'),{status:403}));
 assert.equal(await denied,false);assert.equal(c.snapshot,null);assert.equal(c.modal,null);assert.equal(c.pending,null);
});
test('older revision cannot replace the newer same-scope verified state',async()=>{
 let revision=8;
 const c=controllerFor(async name=>{if(name==='apsyntra_teams_snapshot')throw absent();return {...orgRaw(),revision};});
 await c.load();const original=c.snapshot;revision=7;
 assert.equal(await c.load({background:true}),false);assert.equal(c.snapshot,original);assert.match(c.refreshError,/older data/);
 revision=8;assert.equal(await c.load({background:true}),true);assert.equal(c.refreshError,'');
});

// CP-CRM-TEAMS-07: OJT interns (one shared login) in organizational Teams.
const internA='66666666-6666-4666-8666-666666666666',internB='77777777-7777-4777-8777-777777777777';
const sharedOjt='88888888-8888-4888-8888-888888888888';
const ojtRaw=(revision,members=[])=>({contract:'apsyntra-organizational-teams-ojt-v1',workspaceId:ws,actorId:actor,revision,
 identities:[{internId:internA,name:'Ana Intern',sharedUserId:sharedOjt,sharedEmail:'ojt@example.com'},
  {internId:internB,name:'Ben Intern',sharedUserId:sharedOjt,sharedEmail:'ojt@example.com'}],members});
test('OJT intern snapshot is validated against the same revision and known teams',async()=>{
 const {validateOjtTeamsSnapshot}=await import('../teams/teams-client.js');
 const opts={workspaceId:ws,actorId:actor,revision:7,teamIds:new Set([finance])};
 assert.equal(validateOjtTeamsSnapshot(ojtRaw(7,[{teamId:finance,internId:internA}]),opts).members.length,1);
 assert.equal(validateOjtTeamsSnapshot(ojtRaw(8),opts),null);
 assert.equal(validateOjtTeamsSnapshot(ojtRaw(7,[{teamId:general,internId:internA}]),opts),null);
 assert.equal(validateOjtTeamsSnapshot(ojtRaw(7,[{teamId:finance,internId:user}]),opts),null);
 assert.equal(validateOjtTeamsSnapshot({...ojtRaw(7),actorId:user},opts),null);
 const absentClient=new TeamsClient({rpc:async()=>{throw absent();}});
 assert.equal((await absentClient.ojtSnapshot(opts)).available,false);
});
test('Teams lists OJT interns from the shared login and adds them individually or all at once',async()=>{
 let revision=7,members=[];const calls=[];
 const controller=controllerFor(async(name,args)=>{
  calls.push([name,args]);
  if(name==='apsyntra_teams_snapshot')throw absent();
  if(name==='apsyntra_org_teams_snapshot')return {...orgRaw(),revision};
  if(name==='apsyntra_org_teams_ojt_snapshot')return ojtRaw(revision,members);
  if(name==='apsyntra_org_teams_ojt_change'){
   revision++;
   members=args.p_action==='add_all_ojt'?[internA,internB].map(i=>({teamId:args.p_team_id,internId:i})):
    args.p_action==='add_ojt'?[...members,{teamId:args.p_team_id,internId:args.p_intern_id}]:
    members.filter(m=>!(m.teamId===args.p_team_id&&m.internId===args.p_intern_id));
   return {contract:'apsyntra-organizational-teams-ojt-change-v1',state:'committed',workspaceId:ws,actorId:actor,
    action:args.p_action,teamId:args.p_team_id,internId:args.p_intern_id,revision};
  }
  throw Error('unexpected '+name);
 },{ojt:true});
 await controller.load();
 assert.equal(controller.snapshot.ojt.available,true);assert.equal(controller.snapshot.ojt.identities.length,2);
 let html=renderTeamsConsole({snapshot:controller.snapshot});
 assert.match(html,/OJT interns/);assert.match(html,/Ana Intern/);assert.match(html,/ojt@example\.com/);
 assert.match(html,/data-action="teams-ojt-directory-add" data-intern-id="66666666/);
 controller.selectedTeamId=finance;controller.directoryView=false;
 const prompts=[];controller.ask=(...a)=>prompts.push(a);
 await controller.act('teams-ojt-add',{dataset:{}});
 assert.equal(prompts[0][2],'ojt_add');assert.match(prompts[0][4],/All active interns not in this team \(2\)/);
 await controller.mutate('ojt_add',{teamId:finance,internId:'__all__'});
 assert.equal(calls.find(c=>c[0]==='apsyntra_org_teams_ojt_change')[1].p_action,'add_all_ojt');
 assert.equal(calls.find(c=>c[0]==='apsyntra_org_teams_ojt_change')[1].p_intern_id,null);
 assert.equal(controller.snapshot.revision,8);assert.equal(controller.snapshot.ojt.members.length,2);
 html=renderTeamsConsole({snapshot:controller.snapshot,selectedTeamId:finance,directoryView:false});
 assert.match(html,/2 interns in this team/);assert.match(html,/data-action="teams-ojt-remove"/);
 assert.match(html,/<span class="teams-side-count">3<\/span>/);
 await controller.mutate('remove_ojt',{teamId:finance,internId:internB});
 assert.equal(controller.snapshot.ojt.members.length,1);
});
test('a server without the OJT extension keeps Teams fully usable and shows no intern section',async()=>{
 const controller=controllerFor(async name=>{if(name==='apsyntra_teams_snapshot')throw absent();return orgRaw();});
 await controller.load();
 assert.equal(controller.snapshot.mode,'organizational');assert.equal(controller.snapshot.ojt.available,false);
 assert.doesNotMatch(renderTeamsConsole({snapshot:controller.snapshot}),/OJT interns/);
});
test('OJT Teams migration is directory-only, admin-gated and shares the Teams revision',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261207100000_cp_crm_teams_07_ojt_identities.sql',import.meta.url),'utf8');
 assert.match(sql,/REFERENCES private\.tt_ojt_interns\(id\) ON DELETE CASCADE/);
 assert.match(sql,/private\.apsyntra_org_teams_actor\(p_workspace_id\)/);
 assert.match(sql,/private\.apsyntra_org_teams_revision/);
 assert.doesNotMatch(sql,/module_role|work_board_members|workspace_members\s*\(|INSERT INTO public\./);
});
