import test from 'node:test';
import assert from 'node:assert/strict';
import {MODULE_ROLE_OPTIONS,renderUserRoleManagement,selectDefaultUserRoleTarget,UserRoleManagementClient} from '../user-role-management.js';
const w='00000000-0000-4000-8000-000000000001',u='11111111-1111-4111-8111-111111111111';
test('catalog permits all twelve distinct modules without overriding specialized role values',()=>{
 assert.equal(Object.keys(MODULE_ROLE_OPTIONS).length,12);
 assert.ok(MODULE_ROLE_OPTIONS['time-tracker'].includes('OJT'));
 assert.ok(MODULE_ROLE_OPTIONS['tool-traceability'].includes('LOGISTICS'));
});
test('all user rows are escaped and bootstrap users are protected',()=>{
 const data={workspaceId:w,adminVerified:true,bootstrapVerified:false,
 users:[{id:u,name:'<script>X</script>',email:'x@example.com',platformRole:'admin_general_manager',protected:true}],
 modules:[],moduleAssignments:[],boardAssignments:[],boards:[{id:w,name:'Board'}]};
 const h=renderUserRoleManagement({verified:true,data,selectedUserId:u});
 assert.doesNotMatch(h,/<script>/);
 assert.match(h,/Protected administrator/);
 assert.match(h,/disabled/);
 assert.doesNotMatch(renderUserRoleManagement({verified:false,data}),/x@example.com/);
});
test('client rejects unsupported privilege escalation but permits the existing Toolbox role contract',async()=>{
 const calls=[];
 const c=new UserRoleManagementClient({rpc:async(name,body)=>{
  calls.push([name,body]);
  return {effective:true,workspaceId:w,targetUserId:u,scope:'module',resourceId:'toolbox-issues'};
 }});
 await assert.rejects(()=>c.mutate({workspaceId:w,userId:u,scope:'module',resourceId:'time-tracker',role:'bootstrap',enabled:true}));
 await assert.rejects(()=>c.mutate({workspaceId:w,userId:u,scope:'board',resourceId:w,role:'owner',enabled:true}));
 await c.mutate({workspaceId:w,userId:u,scope:'module',resourceId:'toolbox-issues',role:'employee',enabled:true});
 assert.deepEqual(calls.map(x=>x[0]),['apsyntra_role_manage_user_access']);
 assert.equal(calls[0][1].p_role,'employee');
 assert.equal(calls[0][1].p_enabled,true);
});
test('client delegates role operations to one authoritative RPC and verifies response shape',async()=>{
 const calls=[];
 const c=new UserRoleManagementClient({rpc:async(name,body)=>{
  calls.push([name,body]);return{effective:true,workspaceId:w,targetUserId:u,scope:'module',resourceId:'time-tracker'};
 }});
 await c.mutate({workspaceId:w,userId:u,scope:'module',resourceId:'time-tracker',role:'Employee',enabled:false});
 assert.deepEqual(calls.map(x=>x[0]),['apsyntra_role_manage_user_access']);
 assert.equal(calls[0][1].p_enabled,false);
});

test('snapshot exposes workspace-scoped MRH contract and authoritative active workspace counts',async()=>{
 const calls=[];
 const api={rpc:async(name,args)=>{
  calls.push([name,args]);
  if(name==='apsyntra_role_user_management_snapshot')return {
   workspaceId:w,adminVerified:true,bootstrapVerified:false,roleManagementContract:'cp-rc03-workspace-scoped-mrh-v1',
   users:[{id:u,activeWorkspaceCount:2}],modules:[],moduleAssignments:[],boards:[],boardAssignments:[]
  };
  if(['apsyntra_role_fueltrans_workspace_snapshot','apsyntra_role_tooltrace_workspace_snapshot'].includes(name))throw Object.assign(Error('Missing'),{status:404,code:'PGRST202'});
  if(name==='apsyntra_crm_platform_role_snapshot')return {
   workspaceId:w,adminVerified:true,bootstrapVerified:false,roles:[{userId:u,effectiveRole:'employee',assignedRole:null}]
  };
  throw Error('unexpected rpc '+name);
 }};
 const snapshot=await new UserRoleManagementClient(api).snapshot(w);
 assert.equal(snapshot.workspaceScopedMrhAvailable,true);
 assert.equal(snapshot.workspaceScopeCountsAvailable,true);
 assert.equal(snapshot.users[0].activeWorkspaceCount,2);
 assert.deepEqual(calls.map(x=>x[0]),['apsyntra_role_user_management_snapshot','apsyntra_crm_platform_role_snapshot','apsyntra_role_tooltrace_workspace_snapshot']);
});
test('snapshot without CP-RC03 contract or trustworthy workspace counts fails closed for MRH',async()=>{
 const api={rpc:async(name)=>['apsyntra_role_fueltrans_workspace_snapshot','apsyntra_role_tooltrace_workspace_snapshot'].includes(name)?
  Promise.reject(Object.assign(Error('Missing'),{status:404,code:'PGRST202'})):
  name==='apsyntra_role_user_management_snapshot'?{
  workspaceId:w,adminVerified:true,bootstrapVerified:false,users:[{id:u}],modules:[],moduleAssignments:[],boards:[],boardAssignments:[]
 }:{workspaceId:w,adminVerified:true,bootstrapVerified:false,roles:[{userId:u,effectiveRole:'employee',assignedRole:null}]}};
 const snapshot=await new UserRoleManagementClient(api).snapshot(w);
 assert.equal(snapshot.workspaceScopedMrhAvailable,false);
 assert.equal(snapshot.workspaceScopeCountsAvailable,false);
});

test('an inherited admin_general_manager profile label does not protect a non-bootstrap CRM Admin target',()=>{
 const data={workspaceId:w,adminVerified:true,bootstrapVerified:false,
  users:[{id:u,name:'Delegated CRM Admin',email:'admin@example.invalid',
   platformRole:'admin_general_manager',protected:false,activeWorkspaceCount:1}],
  modules:[],moduleAssignments:[],boardAssignments:[],boards:[],
  crmPlatformRoles:[{userId:u,inheritedRole:'admin',effectiveRole:'admin',
   assignedRole:'admin',updatedAt:'2026-11-13T00:00:00Z'}]};
 const html=renderUserRoleManagement({verified:true,data,selectedUserId:u});
 assert.doesNotMatch(html,/Protected administrator/);
 assert.match(html,/data-action="user-role-edit-crm-platform"/);
 assert.doesNotMatch(html,/data-action="user-role-edit-crm-platform"[^>]*disabled/);
});

test('default target selection skips protected and signed-in accounts and prefers a single-workspace member',()=>{
 const rows=[
  {id:'protected',protected:true,activeWorkspaceCount:1},
  {id:'self',protected:false,activeWorkspaceCount:2},
  {id:'multi',protected:false,activeWorkspaceCount:2},
  {id:'single',protected:false,activeWorkspaceCount:1}
 ];
 assert.equal(selectDefaultUserRoleTarget(rows,'self',null),'single');
 assert.equal(selectDefaultUserRoleTarget(rows,'self','protected'),'single');
 assert.equal(selectDefaultUserRoleTarget(rows,'self','multi'),'multi');
 assert.equal(selectDefaultUserRoleTarget([{id:'self',activeWorkspaceCount:2}],'self',null),'self');
 assert.equal(selectDefaultUserRoleTarget([], 'self', null),null);
});

test('Toolbox role client rejects roles outside the authoritative source membership check constraint',async()=>{
 const c=new UserRoleManagementClient({rpc:async()=>{throw Error('should not call');}});
 for(const role of ['team_leader','secretary','standard','owner','Admin']){
  await assert.rejects(()=>c.mutate({workspaceId:w,userId:u,scope:'module',
   resourceId:'toolbox-issues',role,enabled:true}));
 }
});


test('Tool Traceability central access exposes only grant/revoke and links to the native role editor',async()=>{
 const {defaultModuleRoleForAssignment,moduleRoleDisplayLabel}=await import('../user-role-management.js');
 const data={workspaceId:w,users:[{id:u,name:'Member',email:'member@example.invalid',activeWorkspaceCount:1}],moduleAssignments:[{userId:u,moduleId:'tool-traceability',role:'LOGISTICS',enabled:true}],boardAssignments:[],boards:[],toolTraceabilityWorkspaceAvailable:true};
 for(const batchMode of [false,true]){
  const h=renderUserRoleManagement({verified:true,data,selectedUserId:u,applicationAccessOnly:true,batchMode});
  assert.doesNotMatch(h,/data-action="tool-traceability-policy-edit"/);
  assert.match(h,/roles and permissions within each application/i);
  if(!batchMode){
   assert.match(h,/Revoke Tool Traceability access/);
   assert.doesNotMatch(h,/Assign or change Tool Traceability application role/);
  }else assert.doesNotMatch(h,/id="user-role-batch-app-role-tool-traceability"/);
 }
 const disabled={...data,moduleAssignments:data.moduleAssignments.map(a=>({...a,enabled:false}))};
 assert.match(renderUserRoleManagement({verified:true,data:disabled,selectedUserId:u,applicationAccessOnly:true}),/Grant Tool Traceability access/);
 assert.equal(defaultModuleRoleForAssignment('tool-traceability',null,MODULE_ROLE_OPTIONS['tool-traceability']),'USER');
 assert.equal(moduleRoleDisplayLabel('tool-traceability','VIEWER'),'Viewer (legacy)');
 assert.equal(moduleRoleDisplayLabel('tradelink','User'),'User');
});
test('shared Tool Traceability editor preserves server action bounds and validates request dependencies',async()=>{
 const {toolPolicyDraft,toolPolicyFields,validateToolPolicyDraft,toolPolicyMatches}=await import('../apps/ToolTraceability/role-policy.js');
 const p={role:'USER',version:2,sections:{new_request:true,catalog:true,personnel:true},actions:{create_request:true,add_catalog:false},actionLimits:{create_request:true,add_catalog:false}};
 const fields=toolPolicyFields(p,'actions');
 assert.deepEqual(fields.map(f=>[f.key,f.checked,f.disabled]),[['create_request',true,false],['add_catalog',false,true]]);
 const draft=toolPolicyDraft(p);
 assert.equal(toolPolicyMatches(p,draft),true);
 draft.sections.catalog=false;
 assert.match(validateToolPolicyDraft(draft),/catalog and personnel/);
 assert.equal(p.sections.catalog,true);
 assert.equal(toolPolicyMatches(p,draft),false);
 draft.actions.create_request=false;
 assert.equal(validateToolPolicyDraft(draft),'');
 assert.equal(toolPolicyMatches(p,{...p,version:3}),false);
});


test('central checkbox form cannot enable actions outside existing role bounds or alter legacy batch defaults',async()=>{
 const {toolPolicyDraftFromForm}=await import('../apps/ToolTraceability/role-policy.js');
 const policy={role:'USER',version:7,sections:{dashboard:true,catalog:true},actions:{create_request:true,add_catalog:false},actionLimits:{create_request:true,add_catalog:false}};
 const form=new FormData();form.set('sections:catalog','on');form.set('actions:add_catalog','on');
 assert.deepEqual(toolPolicyDraftFromForm(policy,form),{role:'USER',version:7,sections:{dashboard:false,catalog:true},actions:{create_request:false,add_catalog:false}});
 const data={workspaceId:w,users:[{id:u,name:'Member',activeWorkspaceCount:1}],moduleAssignments:[],boardAssignments:[],boards:[],toolTraceabilityWorkspaceAvailable:true,charterWorkspaceAvailable:true};
 const html=renderUserRoleManagement({verified:true,data,applicationAccessOnly:true,batchMode:true});
 assert.doesNotMatch(html,/id="user-role-batch-app-role-charter-navigator"/);
});


test('native batch role planner and picker share the same default without changing other application defaults',async()=>{
 const {nativeBatchRole}=await import('../user-role-management.js');
 assert.equal(nativeBatchRole('tool-traceability',undefined,MODULE_ROLE_OPTIONS['tool-traceability']),'USER');
 assert.equal(nativeBatchRole('tool-traceability','LOGISTICS',MODULE_ROLE_OPTIONS['tool-traceability']),'LOGISTICS');
 assert.equal(nativeBatchRole('charter-navigator',undefined,MODULE_ROLE_OPTIONS['charter-navigator']),'admin');
 assert.equal(nativeBatchRole('tool-traceability',undefined,[]),'');
});


test('access-only Tool Traceability batch preserves active and disabled assigned roles and defaults new grants to Employee',async()=>{
 const {planNativeApplicationBatch}=await import('../user-role-batch.js');
 const ids=['a','b','c','d'];
 const data={users:ids.map(id=>({id,activeWorkspaceCount:1})),boards:[],boardAssignments:[],toolTraceabilityWorkspaceAvailable:true,moduleAssignments:[
  {userId:'a',moduleId:'tool-traceability',role:'LOGISTICS',enabled:true,updatedAt:'v1'},
  {userId:'b',moduleId:'tool-traceability',role:'ADMIN',enabled:false,updatedAt:'v2'},
  {userId:'d',moduleId:'tool-traceability',role:'VIEWER',enabled:false,updatedAt:'v4'}]};
 const grant=planNativeApplicationBatch(data,{userIds:ids,applications:[{moduleId:'tool-traceability',role:'ADMIN'}],enabled:true});
 assert.deepEqual(grant.unchanged,[{userId:'a',moduleId:'tool-traceability'}]);
 assert.deepEqual(grant.operations.map(o=>[o.userId,o.role,o.expectedUpdatedAt]),[['b','ADMIN','v2'],['c','USER',null],['d','VIEWER','v4']]);
 const revoke=planNativeApplicationBatch(data,{userIds:ids,applications:[{moduleId:'tool-traceability'}],enabled:false});
 assert.deepEqual(revoke.operations.map(o=>[o.userId,o.role,o.enabled]),[['a','LOGISTICS',false]]);
 const {nativeApplicationRoleAssignmentPersisted}=await import('../native-application-role-assignment.js');
 assert.equal(nativeApplicationRoleAssignmentPersisted({moduleAssignments:[{userId:'a',moduleId:'tool-traceability',role:'USER',enabled:false}]},{userId:'a',moduleId:'tool-traceability',role:'LOGISTICS',enabled:false}),false);
});


test('all twelve access-only defaults are valid existing non-admin roles and central selectors are removed',async()=>{
 const {NATIVE_ACCESS_DEFAULTS,nativeAccessRole,nativeAccessEnabled}=await import('../native-access-policy.js');
 const {FUELTRANS_WORKSPACE_ROLES}=await import('../user-role-management.js');
 const {planNativeApplicationBatch}=await import('../user-role-batch.js');
 assert.deepEqual(Object.keys(NATIVE_ACCESS_DEFAULTS).sort(),Object.keys(MODULE_ROLE_OPTIONS).sort());
 const data={workspaceId:w,users:[{id:u,name:'Member',activeWorkspaceCount:1}],moduleAssignments:[],boards:[],boardAssignments:[],fueltransWorkspaceAvailable:true,frtWorkspaceAvailable:true,scopedSixAvailable:true,charterWorkspaceAvailable:true,toolTraceabilityWorkspaceAvailable:true,workspaceScopedMrhAvailable:true};
 const html=renderUserRoleManagement({verified:true,data,applicationAccessOnly:true,batchMode:true});
 assert.doesNotMatch(html,/data-user-role-batch-app-role/);
 for(const [moduleId,role] of Object.entries(NATIVE_ACCESS_DEFAULTS)){
  const options=moduleId==='fueltrans'?FUELTRANS_WORKSPACE_ROLES:MODULE_ROLE_OPTIONS[moduleId];
  assert.equal(nativeAccessRole(moduleId,null,options),role);
  const planned=planNativeApplicationBatch(data,{userIds:[u],applications:[{moduleId,role:options[0]}],enabled:true});
  assert.equal(planned.operations[0].role,role);
  const stored={userId:u,moduleId,role:options[0],enabled:false,updatedAt:'v1'};
  const existing={...data,moduleAssignments:[stored]};
  assert.equal(planNativeApplicationBatch(existing,{userIds:[u],applications:[{moduleId}],enabled:true}).operations[0].role,stored.role);
  stored.enabled=true;
  assert.equal(planNativeApplicationBatch(existing,{userIds:[u],applications:[{moduleId}],enabled:true}).operations.length,0);
  assert.equal(planNativeApplicationBatch(existing,{userIds:[u],applications:[{moduleId}],enabled:false}).operations[0].role,stored.role);
 }
 const legacy={userId:u,moduleId:'charter-navigator',role:'Employee',enabled:true};
 assert.equal(nativeAccessEnabled('charter-navigator',legacy,['admin','user']),false);
 const legacyData={...data,moduleAssignments:[legacy]};
 assert.equal(planNativeApplicationBatch(legacyData,{userIds:[u],applications:[{moduleId:'charter-navigator'}],enabled:true}).operations[0].role,'user');
 assert.equal(planNativeApplicationBatch(legacyData,{userIds:[u],applications:[{moduleId:'charter-navigator'}],enabled:false}).operations.length,0);
});
test('application-local role planner preserves access status, rejects unrelated target and does not grant access',async()=>{
 const {planNativeLocalRoleChange,renderNativeLocalRoleEditor}=await import('../native-application-role-editor.js');
 const data={users:[{id:u,name:'Member',activeWorkspaceCount:1}],moduleAssignments:[{userId:u,moduleId:'tradelink',role:'User',enabled:false,scopedSource:true,updatedAt:'v1'}],boards:[],boardAssignments:[],scopedSixAvailable:true};
 const change=planNativeLocalRoleChange(data,{moduleId:'tradelink',userId:u,role:'General Manager'});
 assert.equal(change.enabled,false);assert.equal(change.expectedUpdatedAt,'v1');
 assert.throws(()=>planNativeLocalRoleChange(data,{moduleId:'time-tracker',userId:u,role:'Employee'}),/Grant access/);
 assert.doesNotMatch(renderNativeLocalRoleEditor(data,'tradelink','actor'),/name="enabled"/);
 assert.throws(()=>planNativeLocalRoleChange(data,{moduleId:'tradelink',userId:u,actorUserId:u,role:'User'}),/unavailable/);
});
