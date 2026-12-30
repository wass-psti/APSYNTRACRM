import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizePersonalDraft,draftFromSnapshot,samePersonalValues,decodePersonalSnapshot,personalDetailsConflict} from '../apps/CrmShell/ui/personal-profile-contract.ts';
const blank={phone:'',mobile:'',location:'',birthMonth:'',birthDay:'',workAnniversary:''};
const empty={phone:null,mobile:null,location:null,birthMonth:null,birthDay:null,workAnniversary:null};
test('Optional profile details are normalized without implying HR or identity data',()=>{
 assert.deepEqual(normalizePersonalDraft(blank),empty);
 const saved=normalizePersonalDraft({...blank,phone:' +63 32 000 0000 ',location:' Ce\u0301bu ',birthMonth:'2',birthDay:'29',workAnniversary:'2000-02-29'});
 assert.equal(saved.location,'Cébu');assert.equal(saved.phone,'+63 32 000 0000');assert.equal(saved.birthDay,29);
 assert.ok(samePersonalValues(normalizePersonalDraft(draftFromSnapshot(saved)),saved));
});
test('Invalid personal details are rejected rather than rewritten',()=>{
 for(const bad of [{phone:'x'.repeat(41)},{phone:'x\u0001'},{location:'<tag>'},{location:'x'.repeat(121)},{birthMonth:'2',birthDay:'30'},{birthMonth:'1'},{birthDay:'1'},{workAnniversary:'1900-02-29'},{workAnniversary:'0000-01-01'},{workAnniversary:'2024-13-01'}])
  assert.throws(()=>normalizePersonalDraft({...blank,...bad}));
});
test('Own-account snapshot scope and receipt validation is strict',()=>{
 const scope={actorId:'owner',workspaceId:'workspace'};
 const raw={contract:'apsyntra-own-profile-details-v1',...scope,...empty,revision:0,jobTitle:'Engineer',department:'Engineering',teams:['Own team']};
 assert.equal(decodePersonalSnapshot(raw,scope).jobTitle,'Engineer');
 for(const bad of [{actorId:'peer'},{workspaceId:'foreign'},{revision:-1},{revision:9007199254740992},{teams:[{}]},{location:'<tag>'},{birthMonth:2,birthDay:30}])
  assert.throws(()=>decodePersonalSnapshot({...raw,...bad},scope));
 assert.ok(personalDetailsConflict({status:409}));assert.ok(personalDetailsConflict({code:'PT409'}));assert.equal(personalDetailsConflict({status:403}),false);
});
test('Personal details RPC does not invalidate Board caches or accept a target user ID',()=>{
 const data=readFileSync(new URL('../data.js',import.meta.url),'utf8');
 assert.match(data,/const BOARD_READ_RPC=new Set\(\[\s*'apsyntra_own_profile_details_v1'/);
 assert.match(data,/const DOMAIN_MUTATION_RPC=new Set\(\[\s*'apsyntra_own_profile_details_set_v1'/);
 const sql=readFileSync(new URL('../../sql/candidates/cp-crm-profile-settings-01b.sql',import.meta.url),'utf8');
 assert.match(sql,/CREATE FUNCTION public\.apsyntra_own_profile_details_v1\(p_workspace_id uuid\)/i);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON TABLE .* FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/private\.ws01_signed_actor_session\(\) IS NULL/);
 assert.match(sql,/ERRCODE='PT409'/);
 assert.doesNotMatch(sql,/ERRCODE='40001'/);
 assert.doesNotMatch(sql,/UPDATE public\.profiles/i);
});
