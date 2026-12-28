import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auxiliaryAccessModuleForState} from '../application-role-tabs.js';
import {WORK_MANAGEMENT_APPLICATIONS} from '../workspace-application-ownership.js';
import {nativeRoleModuleForApplication} from '../native-access-policy.js';

test('five auxiliary entry routes resolve to their existing module identity only on the matching view',()=>{
 for(const [id,view] of Object.entries({'paseo-de-lomboy':'paseo','chatroom':'chatroom','daily-department-activity':'daily-department-activity','intracom':'intracom','inventory':'inventory'})){
  const app={id,routeKind:'auxiliary'};
  assert.equal(auxiliaryAccessModuleForState({view},app),id);
  assert.equal(auxiliaryAccessModuleForState({view:'overview'},app),null);
  assert.equal(auxiliaryAccessModuleForState({view},{...app,routeKind:'board'}),null);
 }
 assert.equal(auxiliaryAccessModuleForState({view:'fm1'},{id:'fm1-ticketing',routeKind:'auxiliary'}),null);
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

test('retired applications do not acquire assignment identities',()=>{
 const auxiliaryViews={'paseo-de-lomboy':'paseo','chatroom':'chatroom','daily-department-activity':'daily-department-activity','intracom':'intracom','inventory':'inventory'};
 assert.equal(WORK_MANAGEMENT_APPLICATIONS.length,18);
 const active=WORK_MANAGEMENT_APPLICATIONS.filter(app=>app.id!=='toolbox');
 const routes=active.map(app=>app.route.replace(':boardId',app.boardId||''));
 assert.equal(new Set(routes).size,17);
 const modules=active.map(app=>
  app.id==='project-leads'?app.id:nativeRoleModuleForApplication(app)||
  auxiliaryAccessModuleForState({view:auxiliaryViews[app.id]},app));
 assert.ok(modules.every(Boolean));
 assert.equal(new Set(modules).size,17);
 assert.equal(modules.filter(id=>id==='toolbox-issues'||id==='fm1-ticketing').length,0);
});
test('Tool Traceability separates CRM access configuration from operational admin controls',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.ok(app.includes("if(state.toolTraceabilityRoleAvailable===true)return 'tool-traceability';"));
 assert.ok(app.includes("if(state.adminVerified!==true||applicationRouteRead)return null;"));
 assert.ok(app.includes("const domain=moduleId==='tool-traceability'&&state.toolTraceabilityRoleAvailable===true"));
});
