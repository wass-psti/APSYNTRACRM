import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeAccessCatalog,nativeAccessSelectableModuleIds} from '../native-access-policy.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../workspace-identity.js';
import {ROLE_MODULE_OPTIONS} from '../role-configuration-ui.js';
import {renderUserRoleManagement} from '../user-role-management.js';

const member={id:'11111111-1111-4111-8111-111111111111',name:'Example member',email:'member@example.invalid',protected:false,activeWorkspaceCount:1};
const actor='22222222-2222-4222-8222-222222222222';
const data={
 workspaceId:WORK_MANAGEMENT_WORKSPACE_ID,users:[member],boards:[],modules:[],
 moduleAssignments:[],boardAssignments:[],crmPlatformRoles:[],
 fueltransWorkspaceAvailable:true,toolTraceabilityWorkspaceAvailable:true,
 frtWorkspaceAvailable:true,charterWorkspaceAvailable:true,workspaceScopedMrhAvailable:true,
 scopedSixAvailable:true,projectLeadsAccessAvailable:true
};
const missing=['chatroom','daily-department-activity','intracom','inventory','paseo-de-lomboy'];
const render=(props={})=>renderUserRoleManagement({
 verified:true,applicationAccessOnly:true,data,selectedUserId:member.id,actorUserId:actor,...props
});

test('registry coverage is 17 active navigation choices without retired apps',()=>{
 const catalog=nativeAccessCatalog(ROLE_MODULE_OPTIONS,data);
 assert.equal(catalog.length,17);
 assert.equal(new Set(catalog.map(a=>a.id)).size,17);
 assert.equal(catalog.filter(a=>a.selectable).length,12);
 assert.deepEqual(catalog.filter(a=>!a.integrated).map(a=>a.id).sort(),missing);
 assert.equal(catalog.some(a=>a.id==='talkbox'||a.id==='fm1-ticketing'),false);
 assert.equal(catalog.some(a=>a.id==='toolbox'),false);
 assert.deepEqual(nativeAccessCatalog(ROLE_MODULE_OPTIONS,{...data,workspaceId:'33333333-3333-4333-8333-333333333333'}),[]);
});

test('bulk select-all uses only existing available assignment services and never registers a new role',()=>{
 const all=nativeAccessSelectableModuleIds(ROLE_MODULE_OPTIONS,data);
 assert.equal(all.length,12);
 assert.equal(new Set(all).size,12);
 assert.ok(all.includes('project-leads'));
 assert.ok(!all.includes('toolbox-issues'));
 for(const id of missing)assert.ok(!all.includes(id));
 const reduced=nativeAccessSelectableModuleIds(ROLE_MODULE_OPTIONS,{...data,
  fueltransWorkspaceAvailable:false,projectLeadsAccessAvailable:false});
 assert.equal(reduced.length,10);
 assert.ok(!reduced.includes('fueltrans'));
 assert.ok(!reduced.includes('project-leads'));
 assert.deepEqual(nativeAccessSelectableModuleIds(ROLE_MODULE_OPTIONS,null),[]);
});

test('native application configuration remains integrated and central access assignment UI is retired',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/case 'native-local-access'/);
 assert.match(source,/case 'native-local-roles'/);
 assert.doesNotMatch(source,/case 'user-role-native-batch-review':|case 'user-role-batch-review':/);
 assert.doesNotMatch(source,/case 'user-role-edit-module':|case 'user-role-revoke-module':|case 'user-role-edit-board':|case 'user-role-revoke-board':/);
});
