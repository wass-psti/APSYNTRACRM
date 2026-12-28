import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registeredRoleName,registeredRoleNameMap} from '../registered-role-name.js';
import {renderNativeLocalRoleEditor} from '../native-application-role-editor.js';
import {renderLocalApplicationAccess} from '../native-application-access-editor.js';
import {MODULE_ROLE_OPTIONS,FUELTRANS_WORKSPACE_ROLES} from '../user-role-management.js';
import {NATIVE_ACCESS_DEFAULTS,nativeRoleModuleForApplication} from '../native-access-policy.js';
const id='12345678-1234-4234-8234-123456789abc';
const ws='00000000-0000-4000-8000-000000000001';
test('preserved application role mappings resolve to supported module roles and defaults',()=>{
 const applications={
  timetracker:'time-tracker',fueltrack:'fueltrack-plus',tradelink:'tradelink',
  toolbox:'toolbox-issues',frt:'fund-released-tracker',
  fueltrans:'fueltrans',orders:'order-intake',tools:'tool-traceability',
  materials:'material-request-hub',aims:'aps-aims',evaluation:'employee-eval',
  charter:'charter-navigator'
 };
 for(const [applicationId,moduleId] of Object.entries(applications))
  assert.equal(nativeRoleModuleForApplication({id:applicationId}),moduleId);
 const moduleIds=[...new Set(Object.values(applications))].sort();
 assert.equal(moduleIds.length,12);
 assert.deepEqual(Object.keys(NATIVE_ACCESS_DEFAULTS).sort(),moduleIds);
 for(const moduleId of moduleIds){
  const options=moduleId==='fueltrans'?FUELTRANS_WORKSPACE_ROLES:MODULE_ROLE_OPTIONS[moduleId];
  assert.ok(Array.isArray(options)&&options.length>0,moduleId+' has supported roles');
  assert.ok(options.includes(NATIVE_ACCESS_DEFAULTS[moduleId]),moduleId+' default role is supported');
 }
});
test('registered names are never replaced by UUIDs; signed workspace directory is required',()=>{
 assert.equal(registeredRoleName(id),'Registered name unavailable');
 assert.equal(registeredRoleName('  Registered Member  '),'Registered Member');
 assert.equal(registeredRoleName(null),'Registered name unavailable');
 const data={adminVerified:true,workspaceId:ws,users:[{id,name:'Registered Member'}]};
 assert.equal(registeredRoleNameMap(data,ws).get(id),'Registered Member');
 assert.equal(registeredRoleNameMap(data,'other').size,0);
 assert.equal(registeredRoleNameMap({...data,adminVerified:false},ws).size,0);
});
test('all eleven shared editors display registered name and role, not UUID text; retain internal ID values',()=>{
 for(const moduleId of Object.keys(MODULE_ROLE_OPTIONS).filter(k=>k!=='tool-traceability')){
  const role=(moduleId==='fueltrans'?FUELTRANS_WORKSPACE_ROLES:MODULE_ROLE_OPTIONS[moduleId])[0];
  const snapshot={users:[{id,name:'Registered Member',email:'member@example.test'}],moduleAssignments:[{userId:id,moduleId,role,enabled:true}]};
  const html=renderNativeLocalRoleEditor(snapshot,moduleId,'actor');
  assert.match(html,/aria-label="Role Configuration"/);
  assert.match(html,/Registered Member/);
  assert.match(html,/Current role assignments/);
  assert.match(html,/APPLICATION ROLE MANAGEMENT/);
  assert.match(html,/rc-local-access-link/);
  assert.match(html,/rc-roster-count/);
  assert.ok(html.includes('value="'+id+'"'));
  assert.ok(!html.includes('>'+id+'<'));
  assert.doesNotMatch(html,/name="enabled"/);
 }
});
test('unified role and access workspace keeps both workflows in one modal with independent submit modes',async()=>{
 const {renderUnifiedNativeRoleAccessWorkspace,installUnifiedNativeRoleAccessTabs}=await import('../native-application-role-access-workspace.js');
 const roles=renderNativeLocalRoleEditor({users:[{id:'member-a',name:'Member A'}],moduleAssignments:[{userId:'member-a',moduleId:'time-tracker',role:'Employee',enabled:true}]},'time-tracker','actor');
 const access=renderLocalApplicationAccess({users:[{id:'member-a',name:'Member A'}],moduleAssignments:[{userId:'member-a',moduleId:'time-tracker',role:'Employee',enabled:true}]},'time-tracker','actor');
 const html=renderUnifiedNativeRoleAccessWorkspace({roleMarkup:roles,accessMarkup:access});
 assert.match(html,/data-role-access-tab="roles"/);
 assert.match(html,/data-role-access-tab="access"/);
 assert.match(html,/name="roleMember"/);
 assert.match(html,/name="roleValue"/);
 assert.match(html,/name="accessMember"/);
 assert.match(html,/name="accessValue"/);
 assert.doesNotMatch(html,/Open Access Configuration/);
 assert.match(html,/data-role-access-panel="access" hidden/);
 assert.equal(typeof installUnifiedNativeRoleAccessTabs,'function');
});

test('existing domain editors keep their role writes and use registered names in presentation',()=>{
 const fuel=readFileSync(new URL('../fueltrans/app.js',import.meta.url),'utf8');
 const host=readFileSync(new URL('../fueltrans-native.js',import.meta.url),'utf8');
 const tool=readFileSync(new URL('../apps/ToolTraceability/management.js',import.meta.url),'utf8');
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(fuel,/memberName=x=>registeredRoleName\(registeredNames.get\(x.user_id\)\|\|x.display_name\)/);
 assert.match(fuel,/updateFuelTransMembership\(\{workspaceId:ws,userId:target.user_id,expectedUpdatedAt:target.updated_at,changes\}/);
 assert.match(host,/apsyntra_role_user_management_snapshot/);
 assert.match(tool,/repository.saveRole\(member,select.value\)/);
 assert.doesNotMatch(app,/section\.dataset\.localRoleSection=roleModule/);
 assert.match(app,/shellElement\?\.querySelector\('\[data-local-role-section\]'\)\?\.remove\(\)/);
 assert.match(app,/function syncApplicationRoleTabs\(shellElement\)/);
 assert.match(app,/syncApplicationRoleTabs\(shellElement\)/);
 assert.match(app,/case 'native-local-roles'/);
 assert.match(app,/currentNativeLocalRoleModule\(\)!==moduleId/);
 assert.doesNotMatch(app,/sidebarNav\('#\/role-configuration','Role Configuration','roles'/);
});

test('Tool Traceability role editor launch is directly bound to its selected role panel and retains the dashboard admin check',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const dashboard=readFileSync(new URL('../apps/ToolTraceability/dashboard.js',import.meta.url),'utf8');
 const management=readFileSync(new URL('../apps/ToolTraceability/management.js',import.meta.url),'utf8');
 const start=app.indexOf('function syncApplicationRoleTabs(');
 const end=app.indexOf('\nfunction shell(',start);
 assert.ok(start>=0&&end>start,'application role tab renderer exists');
 const sync=app.slice(start,end);
 assert.match(sync,/launch\.addEventListener\('click'/);
 assert.match(sync,/rolePanel\.hidden/);
 assert.match(sync,/main\.dataset\.applicationRoleModule!=='tool-traceability'/);
 assert.match(sync,/dashboard\?\.dataset\.roleConfigurationAvailable==='true'/);
 assert.match(sync,/dashboard\.dispatchEvent\(new Event\('ttr-role-configuration-open'/);
 assert.doesNotMatch(app,/const toolRole=event\.target\.closest\?\.\('\[data-action="tool-traceability-role-open"\]'\)/);
 assert.match(dashboard,/if \(capabilities\.includes\('admin'\)\) management\.roles\(\)/);
 assert.match(management,/async function roles\(search = '', offset = 0\)/);
 assert.match(management,/repository\.rolePage\(search, offset\)/);
 assert.match(management,/repository\.saveRole\(member,select\.value\)/);
});


test('application access dialog presents a distinct entry workflow without role mutation controls',()=>{
 const moduleId='time-tracker';
 const snapshot={users:[
  {id,name:'Registered Member',email:'member@example.test'},
  {id:'22222222-2222-4222-8222-222222222222',name:'Unavailable Member',email:'unavailable@example.test',protected:true}
 ],moduleAssignments:[{userId:id,moduleId,role:'Employee',enabled:true}]};
 const html=renderLocalApplicationAccess(snapshot,moduleId,'actor');
 assert.match(html,/aria-label="Access Configuration"/);
 assert.match(html,/Manage application access/);
 assert.match(html,/name="member"/);
 assert.match(html,/name="access"/);
 assert.match(html,/Grant access/);
 assert.match(html,/Revoke access/);
 assert.doesNotMatch(html,/name="role"/);
 assert.doesNotMatch(html,/Unavailable Member/);
});

test('native application settings launch one unified role and access workspace',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/renderUnifiedNativeRoleAccessWorkspace/);
 assert.match(app,/Role & Access Configuration/);
 assert.match(app,/installUnifiedNativeRoleAccessTabs/);
 assert.match(app,/data-role-access-mode/);
 assert.match(app,/planLocalApplicationAccess/);
 assert.match(app,/planNativeLocalRoleChange/);
 assert.match(app,/Application access saved and verified/);
 assert.match(app,/Application role verified/);
});

test('native role and access settings support responsive, dark, focus-visible and reduced-motion presentation',()=>{
 const light=readFileSync(new URL('../role-configuration-experience.css',import.meta.url),'utf8');
 const dark=readFileSync(new URL('../dark-role-configuration.css',import.meta.url),'utf8');
 assert.match(light,/application-role-settings-grid/);
 assert.match(light,/@media\s*\(max-width:\s*700px\)/);
 assert.match(light,/focus-visible/);
 assert.match(light,/prefers-reduced-motion/);
 assert.match(dark,/application-role-setting-card/);
 assert.match(dark,/aps-native-local-role-editor/);
 assert.match(dark,/aps-native-local-access-editor/);
});

test('command center summaries and rosters reflect the existing application-scoped assignments',()=>{
 const moduleId='time-tracker',actor='actor';
 const granted={id:'member-a',name:'Registered <Member>',email:'a@example.invalid',activeWorkspaceCount:1};
 const revoked={id:'member-b',name:'Other Member',email:'b@example.invalid',activeWorkspaceCount:1};
 const missing={id:'member-c',name:'New Member',email:'c@example.invalid',activeWorkspaceCount:1};
 const snapshot={workspaceId:ws,users:[granted,revoked,missing,{id:'actor',name:'Self Actor',activeWorkspaceCount:1},{id:'protected',protected:true,name:'Protected Actor',activeWorkspaceCount:1}],
  boards:[],boardAssignments:[],scopedSixAvailable:true,moduleAssignments:[
  {userId:granted.id,moduleId,role:MODULE_ROLE_OPTIONS[moduleId][0],enabled:true,scopedSource:true},
  {userId:revoked.id,moduleId,role:MODULE_ROLE_OPTIONS[moduleId][0],enabled:false,scopedSource:true}
 ]};
 const role=renderNativeLocalRoleEditor(snapshot,moduleId,actor);
 const access=renderLocalApplicationAccess(snapshot,moduleId,actor);
 for(const markup of [role,access]){
  assert.match(markup,/aps-app-management-center/);
  assert.match(markup,/rc-command-metrics/);
  assert.match(markup,/rc-command-person/);
  assert.match(markup,/Registered &lt;Member&gt;/);
  assert.doesNotMatch(markup,/Self Actor|Protected Actor|Registered <Member>/);
  assert.ok(markup.indexOf('rc-command-actions')<markup.indexOf('rc-command-roster'));
 }
 assert.match(role,/<dt>Assigned members<\/dt><dd>2<\/dd>/);
 assert.match(role,/<dt>Access granted<\/dt><dd>1<\/dd>/);
 assert.match(role,/<dt>Access revoked<\/dt><dd>1<\/dd>/);
 assert.match(access,/<dt>Granted<\/dt><dd>1<\/dd>/);
 assert.match(access,/<dt>Not granted<\/dt><dd>2<\/dd>/);
 assert.match(role,/name="role" required/);
 assert.doesNotMatch(role,/name="access"/);
 assert.match(access,/name="access" required/);
 assert.doesNotMatch(access,/name="role"/);
});
