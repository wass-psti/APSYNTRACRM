import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registeredRoleName,registeredRoleNameMap} from '../registered-role-name.js';
import {renderNativeLocalRoleEditor} from '../native-application-role-editor.js';
import {MODULE_ROLE_OPTIONS,FUELTRANS_WORKSPACE_ROLES} from '../user-role-management.js';
const id='12345678-1234-4234-8234-123456789abc';
const ws='00000000-0000-4000-8000-000000000001';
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
  assert.match(html,/Current role assignments \(1\)/);
  assert.ok(html.includes('value="'+id+'"'));
  assert.ok(!html.includes('>'+id+'<'));
  assert.doesNotMatch(html,/name="enabled"/);
 }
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
 assert.match(app,/syncNativeLocalRoleButton\(ojtTopActions\)/);
 assert.match(app,/case 'native-local-roles'/);
 assert.match(app,/currentNativeLocalRoleModule\(\)!==moduleId/);
 assert.match(app,/sidebarNav\('#\/role-configuration','Role Configuration','roles'/);
});
