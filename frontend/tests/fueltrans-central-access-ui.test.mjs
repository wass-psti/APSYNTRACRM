import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usesCentralMembershipAccess,membershipFormAccess} from '../fueltrans/membership-domain.js';
const active={role:'viewer',client_code:null,status:'active',enabled:true};
test('ordinary local role save preserves central access and status',()=>{
 for(const target of [active,{...active,status:'inactive',enabled:false}]){
  const form={...target,role:'watchdog_employee',status:target.status==='active'?'inactive':'active',enabled:!target.enabled};
  assert.equal(usesCentralMembershipAccess(target,form),true);
  assert.deepEqual(membershipFormAccess(target,form),{...form,status:target.status,enabled:target.enabled});
 }
});
test('client-specific and exceptional states retain the existing domain editor',()=>{
 for(const target of [{...active,role:'unioil',client_code:'UNIOIL'},{...active,client_code:'PETRON'},{...active,status:'pending'},{...active,status:'suspended'},{...active,enabled:false}]){
  const form={...target,status:'active',enabled:true};
  assert.equal(usesCentralMembershipAccess(target,form),false);
  assert.equal(membershipFormAccess(target,form),form);
 }
});
test('client transitions retain existing lifecycle fields',()=>{
 for(const form of [{...active,role:'aramco',client_code:'ARAMCO'},{...active,client_code:'PETRON'}]){
  assert.equal(usesCentralMembershipAccess(active,form),false);
  assert.equal(membershipFormAccess(active,form),form);
 }
});
test('native directory hides only ordinary access controls and preserves versioned save',()=>{
 const src=readFileSync(new URL('../fueltrans/app.js',import.meta.url),'utf8');
 assert.match(src,/usesCentralMembershipAccess\(target,readForm\(\)\)/);
 assert.match(src,/form\.elements\.status\.disabled=central;form\.elements\.enabled\.disabled=central/);
 assert.match(src,/membershipFormAccess\(target,readForm\(\)\)/);
 assert.match(src,/expectedUpdatedAt:target\.updated_at,changes/);
 assert.match(src,/Managed in Native Application Access/);
});
