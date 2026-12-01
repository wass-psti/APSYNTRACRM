import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROLE_MODULE_OPTIONS} from '../role-configuration-ui.js';
import {nativeRoleTargets,planNativeLocalRoleChange,renderNativeLocalRoleEditor} from '../native-application-role-editor.js';
import {nativeApplicationRoleAssignmentPersisted} from '../native-application-role-assignment.js';

const app=readFileSync('frontend/app.js','utf8');
const css=readFileSync('frontend/role-configuration-experience.css','utf8');
const toolManagement=readFileSync('frontend/apps/ToolTraceability/management.js','utf8');

test('Role Configuration is placed in application-local tabs rather than global navigation',()=>{
 assert.equal(ROLE_MODULE_OPTIONS.length,12);
 assert.match(app,/function renderNativeApplicationRoleTabs\(applicationContent,moduleId\)/);
 assert.match(app,/data-action="native-role-tab"/);
 assert.match(app,/data-tab="roles"/);
 assert.match(app,/aria-label="'+e\(label\)+' application tabs"/);
 assert.match(app,/role="tablist"/);
 assert.match(app,/role="tabpanel"/);
 assert.doesNotMatch(app,/sidebarNav\('#\/role-configuration','Role Configuration'/);
 assert.doesNotMatch(app,/syncNativeLocalRoleButton\(/);
 assert.doesNotMatch(app,/data-local-role-section/);
 assert.match(app,/data-native-role-form/);
 assert.match(app,/case 'native-role-tab':/);
});

test('application role tab reuses existing signed snapshot, role editor, and assignment writer',()=>{
 assert.match(app,/userRoleManager\.snapshot\(workspaceId,\{includeFuelTrans:true,includeFundTracker:true,includeScopedSix:true,includeCharter:true\}\)/);
 assert.match(app,/planNativeLocalRoleChange\(snapshot,target\)/);
 assert.match(app,/writeNativeApplicationRoleAssignment\(userRoleManager/);
 assert.match(app,/nativeApplicationRoleAssignmentPersisted\(persisted/);
 assert.match(app,/Existing access remains unchanged/);
 assert.match(app,/case 'native-role-refresh':/);
});

test('native role editor remains application-scoped and never grants access as a side effect',()=>{
 const userId='22222222-2222-4222-8222-222222222222';
 const actorId='77777777-7777-4777-8777-777777777777';
 const snapshot={workspaceId:'11111111-1111-4111-8111-111111111111',
  users:[{id:userId,name:'Example',email:'example@example.invalid',protected:false,activeWorkspaceCount:1}],
  boards:[],boardAssignments:[],moduleAssignments:[{userId,moduleId:'time-tracker',role:'Employee',enabled:true,updatedAt:'2026-11-20T10:00:00Z'}],
  fueltransWorkspaceAvailable:true,frtWorkspaceAvailable:true,scopedSixAvailable:true,
  charterWorkspaceAvailable:true,toolTraceabilityWorkspaceAvailable:true,workspaceScopedMrhAvailable:true};
 assert.equal(nativeRoleTargets(snapshot,'time-tracker',actorId).length,1);
 assert.equal(nativeRoleTargets(snapshot,'tool-traceability',actorId).length,0);
 assert.match(renderNativeLocalRoleEditor(snapshot,'time-tracker',actorId),/Change roles for this application only/);
 const planned=planNativeLocalRoleChange(snapshot,{moduleId:'time-tracker',userId,actorUserId:actorId,role:'Supervisor'});
 assert.deepEqual(planned,{userId,resourceId:'time-tracker',role:'Supervisor',enabled:true,expectedUpdatedAt:'2026-11-20T10:00:00Z'});
 assert.equal(nativeApplicationRoleAssignmentPersisted({moduleAssignments:[{userId,moduleId:'time-tracker',role:'Supervisor',enabled:true}]},
  {userId,moduleId:'time-tracker',role:'Supervisor',enabled:true}),true);
 assert.equal(nativeApplicationRoleAssignmentPersisted({moduleAssignments:[{userId,moduleId:'time-tracker',role:'Supervisor',enabled:false}]},
  {userId,moduleId:'time-tracker',role:'Supervisor',enabled:true}),false);
});

test('Tool Traceability retains its dedicated native Role Configuration workflow',()=>{
 assert.match(toolManagement,/button\('Role Configuration',\(\)=>roles\(\)\)/);
 assert.match(toolManagement,/Configure sections and actions/);
});

test('application-local tabs are keyboard-visible and responsive without changing role authority',()=>{
 for(const selector of ['.aps-native-application-tablist','.aps-native-application-tab:focus-visible',
  '.aps-native-role-panel','@media(max-width:650px)','@media(max-width:395px)',
  '@media(prefers-reduced-motion:reduce)'])assert.ok(css.includes(selector),selector);
 assert.match(css,/overflow-x:auto/);
 assert.doesNotMatch(css,/@import|url\(\s*https?:|animation:.*infinite/);
});
