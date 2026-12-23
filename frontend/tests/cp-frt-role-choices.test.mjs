import test from 'node:test';
import assert from 'node:assert/strict';
import { FRT_MODULE_ID as moduleId, FRT_ROLE_CHOICES, frtRoleDisplayLabel, frtRoleChoice, frtRoleForSelection } from '../frt-role-choices.js';
import { MODULE_ROLE_OPTIONS, moduleRoleChoices, moduleRoleSelectedChoice, moduleRoleDisplayLabel } from '../user-role-management.js';
import { planNativeLocalRoleChange, renderNativeLocalRoleEditor } from '../native-application-role-editor.js';
import { planUserRoleBatch, planNativeApplicationBatch } from '../user-role-batch.js';

const userId='11111111-1111-4111-8111-111111111111';
const actorUserId='22222222-2222-4222-8222-222222222222';
const updatedAt='2026-12-15T00:00:00Z';
function snapshot(role,enabled=true) {
 return {
  users:[{id:userId,name:'Synthetic member',email:'member@example.invalid',activeWorkspaceCount:1}],
  moduleAssignments:role?[{userId,moduleId,role,enabled,scopedSource:true,updatedAt}]:[],
  boardAssignments:[],boards:[],frtWorkspaceAvailable:true
 };
}

test('three presentation roles preserve four signed compatibility codes',()=>{
 assert.deepEqual(FRT_ROLE_CHOICES.map(frtRoleDisplayLabel),['System Admin','Finance / Executive','Employee / Requestor']);
 assert.deepEqual(moduleRoleChoices(moduleId,MODULE_ROLE_OPTIONS[moduleId]),FRT_ROLE_CHOICES);
 assert.deepEqual(MODULE_ROLE_OPTIONS[moduleId],['GENERAL_MANAGER','FINANCE_MANAGER','FINANCE_APPROVER','REQUESTOR']);
 assert.equal(moduleRoleDisplayLabel(moduleId,'FINANCE_APPROVER'),'Finance / Executive');
 assert.equal(frtRoleChoice('Finance / Approver / GM'),null);
 assert.equal(moduleRoleSelectedChoice(moduleId,null,FRT_ROLE_CHOICES),'REQUESTOR');
 assert.equal(moduleRoleSelectedChoice(moduleId,'FINANCE_APPROVER',FRT_ROLE_CHOICES),'FINANCE_MANAGER');
});

test('existing finance approver is retained; new finance selections do not grant approver',()=>{
 assert.equal(frtRoleForSelection('FINANCE_MANAGER','FINANCE_APPROVER'),'FINANCE_APPROVER');
 for(const current of [undefined,'REQUESTOR','GENERAL_MANAGER','FINANCE_MANAGER'])
  assert.equal(frtRoleForSelection('FINANCE_MANAGER',current),'FINANCE_MANAGER');
 assert.throws(()=>frtRoleForSelection('FINANCE_APPROVER','REQUESTOR'),TypeError);
});

test('native editor shows exactly three choices and maps the legacy roster label',()=>{
 const html=renderNativeLocalRoleEditor(snapshot('FINANCE_APPROVER'),moduleId,actorUserId);
 const select=html.match(/<select name="role" required>(.*?)<\/select>/s)?.[1];
 assert.ok(select);
 assert.equal((select.match(/<option value="[^"]+">/g)||[]).length,3);
 assert.match(select,/System Admin/);
 assert.match(select,/Finance \/ Executive/);
 assert.match(select,/Employee \/ Requestor/);
 assert.doesNotMatch(select,/FINANCE_APPROVER/);
 assert.match(html,/Finance \/ Executive/);
});

test('individual role changes preserve access and revision without reassigning finance approvers',()=>{
 const input={moduleId,userId,actorUserId,role:'FINANCE_MANAGER'};
 assert.equal(planNativeLocalRoleChange(snapshot('FINANCE_APPROVER'),input),null);
 assert.equal(planNativeLocalRoleChange(snapshot('FINANCE_MANAGER'),input),null);
 assert.deepEqual(planNativeLocalRoleChange(snapshot('REQUESTOR',false),input),
  {userId,resourceId:moduleId,role:'FINANCE_MANAGER',enabled:false,expectedUpdatedAt:updatedAt});
 assert.throws(()=>planNativeLocalRoleChange(snapshot('REQUESTOR'),{...input,role:'FINANCE_APPROVER'}),/supported/);
});

test('legacy batch selections retain existing finance approvals and do not promote new members',()=>{
 const input={userIds:[userId],actorUserId,scope:'module',resourceId:moduleId,role:'FINANCE_MANAGER',enabled:true};
 assert.deepEqual(planUserRoleBatch(snapshot('FINANCE_APPROVER'),input).unchanged,[userId]);
 assert.equal(planUserRoleBatch(snapshot('FINANCE_APPROVER',false),input).operations[0].role,'FINANCE_APPROVER');
 assert.equal(planUserRoleBatch(snapshot('REQUESTOR'),input).operations[0].role,'FINANCE_MANAGER');
 assert.equal(planUserRoleBatch(snapshot('FINANCE_APPROVER'),{...input,enabled:false}).operations[0].role,'FINANCE_APPROVER');
});

test('native entry access remains independent from the displayed role',()=>{
 const input={userIds:[userId],actorUserId,applications:[{moduleId}],enabled:true};
 assert.equal(planNativeApplicationBatch(snapshot('FINANCE_APPROVER',false),input).operations[0].role,'FINANCE_APPROVER');
 assert.equal(planNativeApplicationBatch(snapshot(null),input).operations[0].role,'REQUESTOR');
});

test('unrelated application vocabulary is unchanged',()=>{
 const other=MODULE_ROLE_OPTIONS.tradelink;
 assert.deepEqual(moduleRoleChoices('tradelink',other),other);
 assert.equal(moduleRoleDisplayLabel('tradelink','General Manager'),'General Manager');
});
