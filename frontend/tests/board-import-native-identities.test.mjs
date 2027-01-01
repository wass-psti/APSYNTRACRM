import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeImportDropdown,resolveImportDropdown,createImportDropdownConfig,
 buildImportPeopleIndex,importPeopleCandidates,resolveImportPeople,dropdownImportMatchKey,verifyImportPeopleDirectory}
 from '../board/import/import-native-identities.js';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const option=(id,label,position)=>({id,label,color:'#579bfc',position});
test('canonical Dropdown resolves exact ID before labels and keeps ID case',()=>{
 const index=normalizeImportDropdown({options:[option('A','North',0),option('b','A',1)]});
 assert.deepEqual(resolveImportDropdown('A',index),['A']);
 assert.deepEqual(resolveImportDropdown('north',index),['A']);
 assert.deepEqual(resolveImportDropdown('a',index),['b']);
 assert.equal(dropdownImportMatchKey('North',index),'A');
});
test('legacy strings retain existing positional IDs; no silent comma splitting',()=>{
 const index=normalizeImportDropdown({options:['Finance, AP','HR; Admin','Operations']});
 assert.deepEqual(resolveImportDropdown('Finance, AP',index),['dd_local_0']);
 assert.deepEqual(resolveImportDropdown('dd_local_1',index),['dd_local_1']);
 assert.throws(()=>resolveImportDropdown('Finance,Operations',index),/does not match/);
 assert.deepEqual(resolveImportDropdown(['Operations','HR; Admin','Operations'],index),['dd_local_2','dd_local_1']);
 assert.equal(dropdownImportMatchKey(['Operations','HR; Admin'],index),null);
 assert.equal(resolveImportDropdown('',index),null);
});
test('conflicting and malformed existing options fail; single-choice enforced',()=>{
 assert.throws(()=>normalizeImportDropdown({options:['Ops','OPS']}),/Ambiguous/);
 assert.throws(()=>normalizeImportDropdown({options:[option('a','Ops',0),option('a','HR',1)]}),/Duplicate/);
 const index=normalizeImportDropdown({options:['Ops','HR'],limit_one:true});
 assert.throws(()=>resolveImportDropdown(['Ops','HR'],index),/only one/);
 assert.deepEqual(resolveImportDropdown(['Ops','Ops'],index),['dd_local_0']);
 assert.throws(()=>resolveImportDropdown(['Ops',''],index),/Empty/);
});
test('new Dropdown IDs are deterministic, disjoint from source labels, canonical and bounded',()=>{
 const input=['import_dd_1','_import_dd_2','Finance, AP','Finance, AP'];
 const cfg=createImportDropdownConfig(input);
 assert.deepEqual(cfg,createImportDropdownConfig(input));
 const index=normalizeImportDropdown(cfg);
 for(const op of cfg.options)assert.deepEqual(resolveImportDropdown(op.label,index),[op.id]);
 assert.throws(()=>createImportDropdownConfig(['Ops','OPS']),/reconciliation/);
 assert.throws(()=>createImportDropdownConfig(Array.from({length:51},(_,i)=>'Option '+i)),/50/);
 assert.throws(()=>createImportDropdownConfig(['x'.repeat(81)]),/80/);
});
test('People only use signed-directory exact UUID or explicitly reviewed unique name/email',()=>{
 const index=buildImportPeopleIndex([{id:id(1),name:'Finance, AP',email:'finance@example.com'},
 {user_id:id(2),display_name:'HR; Admin',email:'hr@example.com'}]);
 assert.deepEqual(importPeopleCandidates('FINANCE@EXAMPLE.COM',index),[id(1)]);
 assert.deepEqual(resolveImportPeople(id(1),index),[id(1)]);
 assert.throws(()=>resolveImportPeople('Finance, AP',index),/ explicitly map/);
 assert.deepEqual(resolveImportPeople('Finance, AP',index,{approvedMappings:new Map([['Finance, AP',id(1)]])}),[id(1)]);
 assert.throws(()=>resolveImportPeople(id(3),index),/not in the verified/);
 assert.throws(()=>resolveImportPeople('Finance, AP; HR; Admin',index),/not in the verified/);
 assert.deepEqual(resolveImportPeople([id(2),id(1),id(2)],index),[id(2),id(1)]);
 assert.throws(()=>resolveImportPeople([id(1),id(2)],index,{max:1}),/limit/);
});
test('ambiguous duplicate names/email or cross-field collision never auto-assign',()=>{
 const index=buildImportPeopleIndex([{id:id(1),name:'Shared',email:'a@example.com'},
 {id:id(2),name:'SHARED',email:'shared@example.com'},
 {id:id(3),name:'shared@example.com',email:'c@example.com'}]);
 assert.equal(importPeopleCandidates('Shared',index).length,2);
 assert.equal(importPeopleCandidates('shared@example.com',index).length,2);
 assert.throws(()=>resolveImportPeople('Shared',index,{approvedMappings:new Map([['Shared',id(1)]])}),/Ambiguous/);
 assert.throws(()=>resolveImportPeople('shared@example.com',index),/Ambiguous/);
 assert.throws(()=>buildImportPeopleIndex([{id:id(1)},{id:id(1)}]),/repeated/);
});

test('directory verification binds signed actor and workspace and discards other metadata',()=>{
 const raw={contract:'apsyntra-teams-v2',actorId:id(1),workspaceId:id(9),
 people:[{id:id(2),name:'Person',email:'person@example.test',avatarPath:'private-path'}]};
 assert.deepEqual(verifyImportPeopleDirectory(raw,{actorId:id(1),workspaceId:id(9)}),
 {actorId:id(1),workspaceId:id(9),people:[{id:id(2),name:'Person',email:'person@example.test'}]});
 assert.throws(()=>verifyImportPeopleDirectory(raw,{actorId:id(3),workspaceId:id(9)}),/could not be verified/);
 assert.throws(()=>verifyImportPeopleDirectory(raw,{actorId:id(1),workspaceId:id(8)}),/could not be verified/);
});
