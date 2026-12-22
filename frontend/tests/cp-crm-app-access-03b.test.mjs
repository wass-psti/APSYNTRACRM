import test from 'node:test';
import assert from 'node:assert/strict';
import {AUXILIARY_ACCESS_APPLICATION_IDS,WORK_MANAGEMENT_BOARD_IDS,normalizeAuxiliaryApplicationAccess} from '../workspace-application-ownership.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../workspace-identity.js';
import {nativeAccessCatalog,nativeAccessModuleOptions,nativeAccessSelectableModuleIds} from '../native-access-policy.js';
import {MODULE_ROLE_OPTIONS,normalizeAuxiliaryAccessSnapshot,UserRoleManagementClient} from '../user-role-management.js';
import {planNativeApplicationBatch,planUserRoleBatch} from '../user-role-batch.js';
import {writeNativeApplicationRoleAssignment,nativeApplicationRoleAssignmentPersisted} from '../native-application-role-assignment.js';
import {workspaceApplicationsForNavigation} from '../workspace-application-routing.js';
import {readSignedPaseoEntry} from '../apps/Paseo/native-admin.js';
const userId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',actor='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const revision='2026-12-11T10:00:00.000Z',changeId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ids=AUXILIARY_ACCESS_APPLICATION_IDS;
const users=[{id:userId,activeWorkspaceCount:2,email:'fixture@example.invalid'}];
const legacy=Object.entries(MODULE_ROLE_OPTIONS).map(([id])=>[id,id]);
const payload={contract:'apsyntra-auxiliary-access-v1',workspaceId,assignments:ids.map(moduleId=>({userId,moduleId,enabled:true,updatedAt:null,source:'inherited'}))};
const snapshot={workspaceId,users,boards:[],boardAssignments:[],moduleAssignments:normalizeAuxiliaryAccessSnapshot(payload,workspaceId,users),auxiliaryAccessAvailable:true,projectLeadsAccessAvailable:true,fueltransWorkspaceAvailable:true,toolTraceabilityWorkspaceAvailable:true,frtWorkspaceAvailable:true,charterWorkspaceAvailable:true,workspaceScopedMrhAvailable:true};
test('all 17 registered entries become selectable only with signed backend capability',()=>{
 assert.equal(nativeAccessCatalog(legacy,snapshot).length,17);
 assert.equal(nativeAccessSelectableModuleIds(legacy,snapshot).length,17);
 assert.equal(nativeAccessModuleOptions(legacy,{...snapshot,auxiliaryAccessAvailable:false}).length,12);
});
test('all six inherited entries plan independent revocations without role changes',()=>{
 const result=planNativeApplicationBatch(snapshot,{userIds:[userId],actorUserId:actor,applications:ids.map(moduleId=>({moduleId})),enabled:false});
 assert.equal(result.operations.length,6);assert.equal(result.skipped.length,0);
 assert.ok(result.operations.every(op=>op.role==='access-only'&&op.expectedUpdatedAt===null));
 assert.throws(()=>planUserRoleBatch(snapshot,{userIds:[userId],scope:'module',resourceId:ids[0],role:'access-only',enabled:false}));
});
test('partial, malformed or duplicate signed snapshots cannot become writable',()=>{
 assert.throws(()=>normalizeAuxiliaryAccessSnapshot({...payload,assignments:payload.assignments.slice(1)},workspaceId,users));
 assert.throws(()=>normalizeAuxiliaryAccessSnapshot({...payload,assignments:[...payload.assignments,payload.assignments[0]]},workspaceId,users));
 assert.throws(()=>normalizeAuxiliaryAccessSnapshot({...payload,assignments:payload.assignments.map(a=>({...a,enabled:false}))},workspaceId,users));
});
test('individual writer uses access-only signed RPC with CAS and authoritative readback',async()=>{
 let call;
 const manager=new UserRoleManagementClient({rpc:async(name,args)=>{call={name,args};return {contract:'apsyntra-auxiliary-access-change-v1',workspaceId,targetUserId:userId,moduleId:ids[0],enabled:false,changed:true,source:'explicit',updatedAt:revision,changeId}}});
 const request={workspaceId,userId,moduleId:ids[0],role:'access-only',enabled:false,expectedUpdatedAt:null,snapshot,operation:'access'};
 await writeNativeApplicationRoleAssignment(manager,request);
 assert.deepEqual(call,{name:'apsyntra_auxiliary_access_set_v1',args:{p_workspace_id:workspaceId,p_target_user_id:userId,p_module_id:ids[0],p_enabled:false,p_expected_updated_at:null}});
 await assert.rejects(()=>writeNativeApplicationRoleAssignment(manager,{...request,operation:'role'}));
 await assert.rejects(()=>writeNativeApplicationRoleAssignment(manager,{...request,expectedUpdatedAt:revision}));
 assert.equal(nativeApplicationRoleAssignmentPersisted(snapshot,request),false);
 const current={...snapshot,moduleAssignments:snapshot.moduleAssignments.map(a=>a.moduleId===ids[0]?{...a,enabled:false,source:'explicit',updatedAt:revision}:a)};
 assert.equal(nativeApplicationRoleAssignmentPersisted(current,request),true);
 const next=planNativeApplicationBatch(current,{userIds:[userId],actorUserId:actor,applications:[{moduleId:ids[0]}],enabled:true});
 assert.equal(next.operations[0].expectedUpdatedAt,revision);
});
test('sidebar uses only the signed application access projection',()=>{
 const all=Object.fromEntries(ids.map(id=>[id,true]));
 const boards=Object.values(WORK_MANAGEMENT_BOARD_IDS).map(id=>({id}));
 const base=workspaceApplicationsForNavigation(workspaceId,boards,{projectLeadsAccess:true,auxiliaryAccess:all});
 assert.equal(base.length,17);
 assert.ok(!base.some(a=>a.id==='fm1-ticketing'||a.id==='talkbox'));
 for(const id of ids.filter(id=>id!=='fm1-ticketing')){
  const visible=workspaceApplicationsForNavigation(workspaceId,boards,{projectLeadsAccess:true,auxiliaryAccess:{...all,[id]:false}});
  assert.equal(visible.length,16);assert.ok(!visible.some(a=>a.id===id));
 }
 assert.throws(()=>normalizeAuxiliaryApplicationAccess({[ids[0]]:true}));
});
test('Paseo signed guest entry preserves no administrator projection or fallback',async()=>{
 const guest={contract:'paseo-crm-entry-v1',workspaceId,userId,status:'GUEST'};
 assert.deepEqual(await readSignedPaseoEntry({rpc:async()=>guest},{workspaceId,userId}),{status:'GUEST'});
 await assert.rejects(()=>readSignedPaseoEntry({rpc:async()=>({...guest,reservations:[]})},{workspaceId,userId}));
 await assert.rejects(()=>readSignedPaseoEntry({rpc:async()=>{throw Error('Denied')}},{workspaceId,userId}),/Denied/);
});
