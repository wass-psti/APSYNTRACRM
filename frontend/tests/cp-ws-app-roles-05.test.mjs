/** CP-WS-APP-ROLES-05 — every app role is set in Manage workspace -> Teams. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {teamsAppRoleModules,renderTeamsAppRolesOverview,teamsAppRoleBadge,renderTeamsAppRolePicker,renderTeamsAppRolesShell} from '../teams-app-roles.js';
import {nativeRoleTargets,planNativeLocalRoleChange} from '../native-application-role-editor.js';
import {renderTeamsPanel} from '../manage-workspace.js';

const WM='00000000-0000-4000-8000-000000000001';
const A='a0000000-0000-4000-8000-000000000001',B='a0000000-0000-4000-8000-000000000002',ME='a0000000-0000-4000-8000-0000000000ff';
const snapshot={
 workspaceId:WM,toolTraceabilityWorkspaceAvailable:true,boards:[],boardAssignments:[],
 users:[{id:A,name:'Ana Cruz',email:'ana@example.com',activeWorkspaceCount:1},{id:B,name:'Ben Uy',email:'ben@example.com',activeWorkspaceCount:1},{id:ME,name:'Me',email:'me@example.com',activeWorkspaceCount:1}],
 moduleAssignments:[
  {userId:A,moduleId:'time-tracker',role:'HR',enabled:true},
  {userId:A,moduleId:'tool-traceability',role:'USER',enabled:true,updatedAt:'2026-12-01T00:00:00Z'},
  {userId:B,moduleId:'time-tracker',role:'Finance',enabled:true},
  {userId:B,moduleId:'tradelink',role:'User',enabled:false}
 ]
};

test('Teams lists every Work Management app with a role or access to set',()=>{
 const modules=teamsAppRoleModules(WM);
 const ids=modules.map(m=>m.id);
 for(const id of ['time-tracker','fund-released-tracker','fueltrack-plus','tradelink','fueltrans','tool-traceability','order-intake','employee-eval','charter-navigator','aps-aims','material-request-hub','project-leads','chatroom'])
  assert.ok(ids.includes(id),id);
 assert.equal(new Set(ids).size,ids.length,'no duplicates');
 assert.deepEqual(modules.find(m=>m.id==='time-tracker'),{id:'time-tracker',label:'TimeTracker',roles:true,access:true});
 assert.equal(modules.find(m=>m.id==='chatroom').roles,false,'access-only apps have no role');
 assert.equal(modules.find(m=>m.id==='project-leads').roles,false);
});

test('App role badge is the active TimeTracker role when it is System Admin, HR, Supervisor or Employee',()=>{
 assert.equal(teamsAppRoleBadge(snapshot,A),'HR');
 assert.equal(teamsAppRoleBadge(snapshot,B),'','Finance is not a badge');
 assert.equal(teamsAppRoleBadge(snapshot,ME),'');
});

test('overview shows one row per person and one column per app; cells open the editor',()=>{
 const modules=teamsAppRoleModules(WM);
 const html=renderTeamsAppRolesOverview(snapshot,modules,{selected:'tradelink'});
 assert.equal((html.match(/<tr>/g)||[]).length,4,'header + 3 people');
 assert.match(html,/Ana Cruz<\/span><span class="aps-ws-approles-badge" data-badge="hr">HR<\/span>/);
 assert.match(html,/data-state="revoked"[^>]*data-module-id="tradelink" data-user-id="a0000000-0000-4000-8000-000000000002"[^>]*aria-label="Ben Uy, TradeLink: User \(access revoked\)\. Edit">User</);
 assert.match(html,/data-state="none"[^>]*data-module-id="fueltrans"/);
 assert.match(html,/<th scope="col" class="is-selected" aria-current="true">TradeLink<\/th>/);
 assert.equal((renderTeamsAppRolesOverview(snapshot,modules,{query:'ben'}).match(/<tr>/g)||[]).length,2);
 assert.match(renderTeamsAppRolesOverview(null,modules),/Loading app roles/);
 assert.match(renderTeamsAppRolePicker(modules,'tradelink'),/<select[^>]+data-aps-ws-app-role-module>[\s\S]*<option value="tradelink" selected>/);
 assert.match(renderTeamsAppRolesShell(),/id="aps-ws-app-roles-search"/);
 assert.match(renderTeamsAppRolesShell(),/class="application-role-settings-grid aps-ws-app-roles-editor"/);
});

test('Tool Traceability assignments are editable only from the central Teams editor',()=>{
 assert.deepEqual(nativeRoleTargets(snapshot,'tool-traceability',ME),[]);
 const central=nativeRoleTargets(snapshot,'tool-traceability',ME,{central:true});
 assert.equal(central.find(t=>t.user.id===A).reason,'');
 assert.throws(()=>planNativeLocalRoleChange(snapshot,{moduleId:'tool-traceability',userId:A,actorUserId:ME,role:'LOGISTICS'}));
 const plan=planNativeLocalRoleChange(snapshot,{moduleId:'tool-traceability',userId:A,actorUserId:ME,role:'LOGISTICS',central:true});
 assert.deepEqual(plan,{userId:A,resourceId:'tool-traceability',role:'LOGISTICS',enabled:true,expectedUpdatedAt:'2026-12-01T00:00:00Z'});
 assert.deepEqual(nativeRoleTargets({...snapshot,toolTraceabilityWorkspaceAvailable:false},'tool-traceability',ME,{central:true}),[]);
});

test('Teams panel has the App roles slot only for System Admins',()=>{
 const base={people:[],departments:[],renderAvatar:()=>''};
 assert.match(renderTeamsPanel({...base,appRoles:true,page:'app-roles'}),/data-aps-ws-app-roles-slot/);
 assert.doesNotMatch(renderTeamsPanel({...base,page:'app-roles'}),/data-aps-ws-app-roles-slot/);
});

test('the same signed editor mounts in Teams; in-app Role Configuration tabs are gone',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/function syncNativeRoleConfigurationPage\(rolePanel,moduleId,active,teams=null\)/);
 assert.match(app,/syncNativeRoleConfigurationPage\(host,moduleId,'roles',\{\n  roles:module\.roles,\n  isCurrent:id=>teamsAppRolesActive\(\)&&teamsAppRoles\.moduleId===id,/);
 assert.match(app,/const inScope=\(\)=>teams\?teams\.isCurrent\(moduleId\)===true:/);
 assert.match(app,/const moduleId=tabModule==='tool-traceability'\?tabModule:null;/);
 assert.match(app,/\['roles','Role permissions',rolePanel\.id\]/);
 assert.match(app,/if\(!nativeRolePage\?\.teams\)\{nativeRolePage\?\.dispose\?\.\(\);nativeRolePage=null;\}/);
 assert.match(app,/syncApplicationRoleTabs\(shellElement\);\n syncTeamsAppRoles\(shellElement\);/);
 assert.match(app,/page\.replaceWith\(holder\.firstElementChild\);\n syncTeamsAppRoles\(root\);/);
 assert.match(app,/appRoles:state\.adminVerified===true&&auth\.isSignedIn&&state\.context\?\.user_id===auth\.userId/);
 const ft=readFileSync('frontend/fueltrans/app.js','utf8');
 assert.doesNotMatch(ft,/renderRoleConfiguration01\(/);
 assert.match(ft,/<a href="#\/workspace\/teams\/app-roles">Manage workspace → Teams → App Role Configuration<\/a>/);
});
