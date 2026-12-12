import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auxiliaryAccessModuleForState} from '../application-role-tabs.js';

test('six auxiliary entry routes resolve to their existing module identity only on the matching view',()=>{
 for(const [id,view] of Object.entries({'fm1-ticketing':'fm1','paseo-de-lomboy':'paseo','chatroom':'chatroom','daily-department-activity':'daily-department-activity','intracom':'intracom','inventory':'inventory'})){
  const app={id,routeKind:'auxiliary'};
  assert.equal(auxiliaryAccessModuleForState({view},app),id);
  assert.equal(auxiliaryAccessModuleForState({view:'overview'},app),null);
  assert.equal(auxiliaryAccessModuleForState({view},{...app,routeKind:'board'}),null);
 }
 assert.equal(auxiliaryAccessModuleForState({view:'talkbox'},{id:'talkbox',routeKind:'auxiliary'}),null);
 assert.equal(auxiliaryAccessModuleForState({view:'project-leads'},{id:'project-leads',routeKind:'auxiliary'}),null);
});
test('auxiliary UI uses the existing signed access contract and does not add a role editor',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/hasSeparatedNativeAccess\(auxiliaryModule\)/);
 assert.match(app,/auxiliary_application_access\?\.\[auxiliaryModule\]===true/);
 assert.match(app,/currentNativeLocalRoleModule\(\)===moduleId/);
 assert.match(app,/case 'native-local-access'/);
});
test('Project Leads independently gates access configuration and preserves the signed role writer',()=>{
 const editor=readFileSync('frontend/apps/ProjectLeads/RoleEditor.js','utf8');
 const registry=readFileSync('frontend/apps/ProjectLeads/Registry.js','utf8');
 assert.match(editor,/canManageAccess\?h\(ProjectLeadsAccessEditor/);
 assert.match(editor,/repository\.setRole\(selected,role\)/);
 assert.match(editor,/repository\.setAccess\(reviewed,desired\)/);
 assert.match(editor,/persisted\.role!==selected\.role/);
 assert.match(editor,/reviewed\.revision!==selected\.revision/);
 assert.match(registry,/crmAdminVerified===true/);
});
