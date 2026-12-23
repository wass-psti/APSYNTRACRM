import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectFRTControls} from '../frt-request-controls.js';

const base={amount:'100.00',requestor_name:'Ana Cruz',on_behalf_of:null,is_own:false,attachment_count:0,deadline_at:null,delete_block:null};

test('register rows carry a validated requestor id for the avatar',()=>{
 assert.equal(projectFRTControls({...base,requestor_id:'3F333333-3333-4333-8333-333333333333'}).requestorId,'3f333333-3333-4333-8333-333333333333');
 assert.equal(projectFRTControls({...base,requestor_id:'not-a-uuid'}).requestorId,null);
 assert.equal(projectFRTControls(base).requestorId,null,'older backend without requestor_id keeps initials');
});

test('register and fallback render the shared avatar image hook',()=>{
 for(const file of ['../apps/FundTracker/react-ui/Registry.tsx','../apps/FundTracker/ui/components/FundTrackerRegistryFallback.tsx']){
  const source=readFileSync(new URL(file,import.meta.url),'utf8');
  assert.match(source,/data-avatar-initials/);
  assert.match(source,/data-avatar-current/);
  assert.match(source,/requestorAvatars/);
 }
});

test('migration only adds requestor_id to the register rows',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261221150000_cp_frt_requestor_avatar_01a.sql',import.meta.url),'utf8');
 assert.match(sql,/'requestor_name',q\.requestor_name,'requestor_id',q\.requestor_id,/);
 assert.equal((sql.match(/CREATE OR REPLACE FUNCTION/g)||[]).length,1);
 assert.match(sql,/FUNCTION public\.frt_register_page\(/);
});
