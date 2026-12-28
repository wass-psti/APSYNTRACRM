import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planLocalApplicationAccess,renderLocalApplicationAccess} from '../native-application-access-editor.js';

const snapshot={
 users:[
  {id:'admin',name:'Admin',email:'admin@example.test',activeWorkspaceCount:1},
  {id:'member',name:'Member <test>',email:'member@example.test',activeWorkspaceCount:1},
  {id:'new',name:'New',email:'new@example.test',activeWorkspaceCount:1},
  {id:'protected',name:'Protected',email:'protected@example.test',activeWorkspaceCount:1,protected:true}
 ],
 boards:[],boardAssignments:[],scopedSixAvailable:true,
 moduleAssignments:[{userId:'member',moduleId:'time-tracker',role:'HR',enabled:true,scopedSource:true,updatedAt:'2026-12-11T00:00:00Z'}]
};
const target={moduleId:'time-tracker',actorUserId:'admin',userId:'member'};

test('access revocation retains an existing operational role and revision',()=>{
 const op=planLocalApplicationAccess(snapshot,{...target,enabled:false});
 assert.equal(op.role,'HR');
 assert.equal(op.enabled,false);
 assert.equal(op.expectedUpdatedAt,snapshot.moduleAssignments[0].updatedAt);
 assert.equal(op.resourceId,'time-tracker');
 assert.equal(snapshot.moduleAssignments[0].enabled,true);
});
test('unchanged access is a no-op and a first grant uses the existing ordinary default',()=>{
 assert.equal(planLocalApplicationAccess(snapshot,{...target,enabled:true}),null);
 const op=planLocalApplicationAccess(snapshot,{...target,userId:'new',enabled:true});
 assert.equal(op.role,'Employee');
 assert.equal(op.enabled,true);
 assert.equal(op.userId,'new');
});
test('regrant preserves an existing disabled role',()=>{
 const disabled={...snapshot,moduleAssignments:[{...snapshot.moduleAssignments[0],enabled:false}]};
 assert.equal(planLocalApplicationAccess(disabled,{...target,enabled:true}).role,'HR');
});
test('protected, self, invalid module and unverified targets are not writable',()=>{
 for(const userId of ['admin','protected','missing'])
  assert.throws(()=>planLocalApplicationAccess(snapshot,{...target,userId,enabled:true}));
 assert.throws(()=>planLocalApplicationAccess(snapshot,{...target,moduleId:'unknown',enabled:true}));
 assert.throws(()=>planLocalApplicationAccess(snapshot,{...target,enabled:'grant'}));
});
test('local editor shows access, not role selection, and escapes member names',()=>{
 const html=renderLocalApplicationAccess(snapshot,'time-tracker','admin');
 assert.match(html,/Access Configuration/);
 assert.match(html,/Grant access/);
 assert.match(html,/Revoke access/);
 assert.match(html,/member@example.test/);
 assert.doesNotMatch(html,/protected@example.test|admin@example.test|name="role"|<test>/);
});
test('shared role panel binds the access editor to the active application and verifies readback',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/case 'native-local-access'/);
 assert.match(app,/renderUnifiedNativeRoleAccessWorkspace/);
 assert.match(app,/renderLocalApplicationAccess\(snapshot,moduleId,actorId\)/);
 assert.match(app,/Role & Access Configuration/);
 assert.match(app,/currentNativeRoleTabModule\(\)!==moduleId/);
 assert.match(app,/planLocalApplicationAccess/);
 assert.match(app,/nativeApplicationRoleAssignmentPersisted/);
});
