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
const missing=['chatroom','daily-department-activity','fm1-ticketing','intracom','inventory','paseo-de-lomboy'];
const render=(props={})=>renderUserRoleManagement({
 verified:true,applicationAccessOnly:true,data,selectedUserId:member.id,actorUserId:actor,...props
});

test('registry coverage is 19 distinct navigation choices with one shared TalkBox assignment',()=>{
 const catalog=nativeAccessCatalog(ROLE_MODULE_OPTIONS,data);
 assert.equal(catalog.length,19);
 assert.equal(new Set(catalog.map(a=>a.id)).size,19);
 assert.equal(catalog.filter(a=>a.selectable).length,13);
 assert.deepEqual(catalog.filter(a=>!a.integrated).map(a=>a.id).sort(),missing);
 assert.equal(catalog.find(a=>a.id==='talkbox').moduleId,'toolbox-issues');
 assert.equal(catalog.some(a=>a.id==='toolbox'),false);
 assert.deepEqual(nativeAccessCatalog(ROLE_MODULE_OPTIONS,{...data,workspaceId:'33333333-3333-4333-8333-333333333333'}),[]);
});

test('bulk select-all uses only existing available assignment services and never registers a new role',()=>{
 const all=nativeAccessSelectableModuleIds(ROLE_MODULE_OPTIONS,data);
 assert.equal(all.length,13);
 assert.equal(new Set(all).size,13);
 assert.ok(all.includes('project-leads'));
 assert.ok(all.includes('toolbox-issues'));
 for(const id of missing)assert.ok(!all.includes(id));
 const reduced=nativeAccessSelectableModuleIds(ROLE_MODULE_OPTIONS,{...data,
  fueltransWorkspaceAvailable:false,projectLeadsAccessAvailable:false});
 assert.equal(reduced.length,11);
 assert.ok(!reduced.includes('fueltrans'));
 assert.ok(!reduced.includes('project-leads'));
 assert.deepEqual(nativeAccessSelectableModuleIds(ROLE_MODULE_OPTIONS,null),[]);
});

test('individual coverage exposes nonintegrated choices without inventing effective access or mutation controls',()=>{
 const html=render();
 assert.match(html,/13 of 19 registered application choices/);
 for(const app of nativeAccessCatalog(ROLE_MODULE_OPTIONS,data).filter(a=>!a.integrated)){
  assert.ok(html.includes('<strong>'+app.name+'</strong></td><td>Not centrally managed</td>'));
 }
 assert.equal((html.match(/data-resource="/g)||[]).length,13);
 assert.match(html,/id="user-role-application-search"/);
 const filtered=render({applicationSearch:'inventory'});
 assert.match(filtered,/data-native-access-name="wass\/psti inventory"><td>/);
 assert.match(filtered,/data-native-access-name="fm1 ticketing" hidden/);
});

test('bulk selection and search retain the existing review boundary',()=>{
 const all=nativeAccessSelectableModuleIds(ROLE_MODULE_OPTIONS,data);
 const html=render({batchMode:true,batchSelected:[member.id],batchModulesSelected:all,applicationSearch:'inventory'});
 assert.match(html,/data-action="user-role-native-select-all"/);
 assert.match(html,/data-action="user-role-native-clear-all"/);
 assert.match(html,/Review 13 member\/application pairs/);
 assert.equal((html.match(/data-user-role-batch-app value=/g)||[]).length,13);
 assert.match(html,/data-native-access-name="wass\/psti inventory"><strong>/);
 assert.match(html,/data-native-access-name="fm1 ticketing" hidden/);
 assert.equal((html.match(/Not centrally managed · existing access unchanged/g)||[]).length,6);
 assert.ok(!html.includes('data-user-role-batch-app value="inventory"'));
});

test('existing shell delegates selection and search without dispatching assignment mutations',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const selection=source.slice(source.indexOf(" case 'user-role-native-select-all':"),source.indexOf(" case 'user-role-native-batch-review':"));
 assert.match(selection,/nativeAccessSelectableModuleIds\(ROLE_MODULE_OPTIONS,state.userRoleData\)/);
 assert.match(selection,/render\(\);break/);
 assert.doesNotMatch(selection,/\.rpc\(|\.mutate\(|\.setAccess\(/);
 assert.match(source,/userRoleApplicationSearch=query/);
 assert.match(source,/row\.hidden=!row\.dataset\.nativeAccessName\.includes\(needle\)/);
 const css=readFileSync(new URL('../user-role-experience.css',import.meta.url),'utf8');
 assert.match(css,/\.user-role-native-app-row\[hidden\]\{display:none!important\}/);
});
