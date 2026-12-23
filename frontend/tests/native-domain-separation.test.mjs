import test from 'node:test';
import assert from 'node:assert/strict';
import { UserRoleManagementClient, renderUserRoleManagement, FUELTRANS_WORKSPACE_ROLES } from '../user-role-management.js';
import { nativeAccessRole, fueltransClientAccessAllowed } from '../native-access-policy.js';
import { planNativeApplicationBatch, planUserRoleBatch } from '../user-role-batch.js';
import { planNativeLocalRoleChange, renderNativeLocalRoleEditor } from '../native-application-role-editor.js';
import { writeNativeApplicationRoleAssignment, nativeApplicationRoleAssignmentPersisted } from '../native-application-role-assignment.js';

const workspaceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const actor='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const updatedAt='2026-11-30T07:00:00Z';
const contract='cp-native-access-split-02d-v1';
const base={workspaceId,users:[{id:userId,name:'QA fixture',email:'fixture@example.invalid',activeWorkspaceCount:1}],
 boards:[],boardAssignments:[],moduleAssignments:[],fueltransWorkspaceAvailable:true,toolboxRoleOnlyAvailable:true,
 fueltransSeparatedAvailable:true,fueltransClientAccessAvailable:true};
const toolbox={userId,moduleId:'toolbox-issues',role:'viewer',enabled:false,updatedAt};
const ordinary={userId,moduleId:'fueltrans',role:'viewer',enabled:false,rawEnabled:true,status:'suspended',clientManaged:false,updatedAt};
const client={userId,moduleId:'fueltrans',role:'unioil',enabled:true,rawEnabled:true,status:'active',clientManaged:true,updatedAt};
const withRecord=record=>({...base,moduleAssignments:[record]});

test('signed snapshot gates new operations on exact advertised server contract and raw state',async()=>{
 const main={workspaceId,adminVerified:true,users:base.users,modules:[],moduleAssignments:[],boards:[],boardAssignments:[]};
 const rpc=async(name)=>{
  if(name==='apsyntra_role_user_management_snapshot')return {...main,nativeRoleOnlyContract:contract};
  if(name==='apsyntra_crm_platform_role_snapshot')return {workspaceId,adminVerified:true,roles:[]};
  if(name==='apsyntra_role_fueltrans_workspace_snapshot')return {workspaceId,contract:'cp-urm-fueltrans-workspace-v1',separatedContract:contract,clientAccessAvailable:true,assignments:[ordinary]};
  throw Object.assign(Error('missing optional RPC'),{status:404,code:'PGRST202'});
 };
 const manager=new UserRoleManagementClient({rpc});
 const snapshot=await manager.snapshot(workspaceId,{includeFuelTrans:true});
 assert.equal(snapshot.toolboxRoleOnlyAvailable,true);
 assert.equal(snapshot.fueltransSeparatedAvailable,true);
 assert.equal(snapshot.fueltransClientAccessAvailable,true);
 assert.deepEqual(snapshot.moduleAssignments,[ordinary]);
 const legacy=new UserRoleManagementClient({rpc:async(name)=>{
  const result=await rpc(name);
  if(name==='apsyntra_role_user_management_snapshot')delete result.nativeRoleOnlyContract;
  if(name==='apsyntra_role_fueltrans_workspace_snapshot'){delete result.separatedContract;delete result.clientAccessAvailable;}
  return result;
 }});
 const before=await legacy.snapshot(workspaceId,{includeFuelTrans:true});
 assert.equal(before.toolboxRoleOnlyAvailable,false);
 assert.equal(before.fueltransSeparatedAvailable,false);
 assert.equal(before.fueltransClientAccessAvailable,false);
 const malformed=new UserRoleManagementClient({rpc:async(name)=>{
  const result=await rpc(name);
  if(name==='apsyntra_role_fueltrans_workspace_snapshot')result.assignments=[{...ordinary,rawEnabled:undefined}];
  return result;
 }});
 await assert.rejects(()=>malformed.snapshot(workspaceId,{includeFuelTrans:true}),/Invalid separated FuelTrans/);
});

test('Toolbox role-only editing becomes available only with the new signed contract',()=>{
 const data=withRecord(toolbox);
 const change=planNativeLocalRoleChange(data,{moduleId:toolbox.moduleId,userId,actorUserId:actor,role:'employee'});
 assert.equal(change.enabled,false);
 assert.equal(change.expectedUpdatedAt,updatedAt);
 assert.match(renderNativeLocalRoleEditor(data,toolbox.moduleId,actor),/access revoked/);
 assert.throws(()=>planNativeLocalRoleChange({...data,toolboxRoleOnlyAvailable:false},{moduleId:toolbox.moduleId,userId,actorUserId:actor,role:'employee'}),/requires access/);
});

test('native batch client access retains stored role and remains separate from legacy role changes',()=>{
 const data=withRecord(client);
 const args={userIds:[userId],actorUserId:actor,applications:[{moduleId:'fueltrans',role:'admin'}],enabled:false};
 assert.equal(nativeAccessRole('fueltrans',client,FUELTRANS_WORKSPACE_ROLES,data),'unioil');
 const revoke=planNativeApplicationBatch(data,args);
 assert.equal(revoke.operations.length,1);
 assert.equal(revoke.operations[0].role,'unioil');
 assert.equal(revoke.operations[0].clientManaged,true);
 const disabled={...client,enabled:false,rawEnabled:false,status:'inactive'};
 const grant=planNativeApplicationBatch(withRecord(disabled),{...args,enabled:true});
 assert.equal(grant.operations[0].role,'unioil');
 assert.equal(grant.operations[0].enabled,true);
 assert.equal(planNativeApplicationBatch({...data,fueltransClientAccessAvailable:false},args).operations.length,0);
 assert.equal(planNativeApplicationBatch(withRecord({...disabled,status:'suspended'}),{...args,enabled:true}).operations.length,0);
 assert.equal(fueltransClientAccessAllowed(data,client,false),true);
 assert.throws(()=>planUserRoleBatch(data,{userIds:[userId],actorUserId:actor,scope:'module',resourceId:'fueltrans',role:'viewer',enabled:true}),/client-managed/);
 assert.throws(()=>planUserRoleBatch(data,{userIds:[userId],actorUserId:actor,scope:'module',resourceId:'fueltrans',role:'aramco',enabled:true,nativeAccessOnly:true}),/client-managed/);
 const fresh=planNativeApplicationBatch(base,{...args,enabled:true});
 assert.equal(fresh.operations[0].role,'viewer');
 const html=renderUserRoleManagement({verified:true,data,selectedUserId:userId,actorUserId:actor,applicationAccessOnly:true});
 assert.match(html,/aria-label="Revoke FuelTrans Support Portal access"[^>]*data-resource="fueltrans" (?!disabled)/);
 assert.doesNotMatch(html,/data-user-role-batch-app-role|name="role"/);
 const legacyHtml=renderUserRoleManagement({verified:true,data:{...data,fueltransClientAccessAvailable:false},selectedUserId:userId,actorUserId:actor,applicationAccessOnly:true});
 assert.match(legacyHtml,/data-resource="fueltrans" disabled/);
});

test('separated writer passes only intended fields and verifies exact role/access receipt',async()=>{
 const calls=[];
 let before,after;
 const manager=new UserRoleManagementClient({rpc:async(name,args)=>{
  calls.push({name,args});
  return {effective:true,workspaceId,targetUserId:userId,scope:'module',
   resourceId:name.includes('toolbox')?'toolbox-issues':'fueltrans',before,after};
 }});
 before={role:toolbox.role,enabled:false};after={role:'employee',enabled:false};
 await writeNativeApplicationRoleAssignment(manager,{workspaceId,userId,moduleId:toolbox.moduleId,role:'employee',enabled:false,expectedUpdatedAt:updatedAt,snapshot:withRecord(toolbox),operation:'role'});
 assert.equal(calls[0].name,'apsyntra_role_toolbox_role_only_set');
 assert.equal('p_enabled' in calls[0].args,false);
 before={role:ordinary.role,enabled:false,rawEnabled:true,status:'suspended',clientCode:null};
 after={...before,role:'local_l2_support'};
 await writeNativeApplicationRoleAssignment(manager,{workspaceId,userId,moduleId:'fueltrans',role:after.role,enabled:false,expectedUpdatedAt:updatedAt,snapshot:withRecord(ordinary),operation:'role'});
 assert.equal(calls[1].args.p_enabled,null);
 assert.equal(calls[1].args.p_operation,'role');
 after={...after,status:'inactive',rawEnabled:false};
 await assert.rejects(()=>writeNativeApplicationRoleAssignment(manager,{workspaceId,userId,moduleId:'fueltrans',role:after.role,enabled:false,expectedUpdatedAt:updatedAt,snapshot:withRecord(ordinary),operation:'role'}),/acknowledgement invalid/);
 before={role:client.role,enabled:true,rawEnabled:true,status:'active',clientCode:'UNIOIL'};
 after={...before,enabled:false,rawEnabled:false,status:'inactive'};
 await writeNativeApplicationRoleAssignment(manager,{workspaceId,userId,moduleId:'fueltrans',role:client.role,enabled:false,expectedUpdatedAt:updatedAt,snapshot:withRecord(client),operation:'access'});
 assert.equal(calls.at(-1).args.p_role,null);
 assert.equal(calls.at(-1).args.p_enabled,false);
 assert.equal(calls.at(-1).args.p_operation,'access');
 after={...after,clientCode:'ARAMCO'};
 await assert.rejects(()=>writeNativeApplicationRoleAssignment(manager,{workspaceId,userId,moduleId:'fueltrans',role:client.role,enabled:false,expectedUpdatedAt:updatedAt,snapshot:withRecord(client),operation:'access'}),/acknowledgement invalid/);
 assert.equal(nativeApplicationRoleAssignmentPersisted(withRecord({...client,enabled:false,clientManaged:false}),{userId,moduleId:'fueltrans',role:'unioil',enabled:false,clientManaged:true}),false);
});
