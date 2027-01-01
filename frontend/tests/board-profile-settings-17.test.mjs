import test from 'node:test';
import assert from 'node:assert/strict';
import {validRegion,validSessions,regionDefaults,regionDate,sessionDevice} from '../board/presentation/board-personal-profile.js';
import {AuthClient,ApiError} from '../session.js';
const actor='00000000-0000-4000-8000-000000000003',workspace='00000000-0000-4000-8000-000000000002',sid='00000000-0000-4000-8000-000000000021';
test('regional receipts are scoped and validated; date order and timezone format actual dates',()=>{
 const r={contract:'apsyntra-own-profile-region-v1',actorId:actor,workspaceId:workspace,revision:0,...regionDefaults};
 assert.ok(validRegion(r,actor,workspace));
 assert.equal(validRegion({...r,actorId:'other'},actor,workspace),false);
 assert.equal(validRegion({...r,timezone:'Unknown/Zone'},actor,workspace),false);
 assert.equal(validRegion({...r,firstDay:'friday'},actor,workspace),false);
 assert.equal(regionDate('2027-01-01T23:30:00Z',r,'Asia/Manila'),'Jan 02, 2027');
 assert.equal(regionDate('2027-01-01T23:30:00Z',{...r,dateOrder:'dmy'},'UTC'),'01 Jan 2027');
});
test('session snapshots reject foreign actor, malformed IP and invalid current markers',()=>{
 const r={contract:'apsyntra-own-profile-sessions-v1',actorId:actor,workspaceId:workspace,currentSessionId:sid,total:1,sessions:[{id:sid,current:true,userAgent:'Mozilla Windows Chrome/1',ip:'192.0.2.1',lastUsage:'2027-01-01T00:00:00Z'}]};
 assert.ok(validSessions(r,actor,workspace));
 assert.equal(validSessions({...r,workspaceId:'other'},actor,workspace),false);
 assert.equal(validSessions({...r,sessions:[{...r.sessions[0],current:false}]},actor,workspace),false);
 assert.equal(validSessions({...r,sessions:[{...r.sessions[0],ip:'x'.repeat(65)}]},actor,workspace),false);
 assert.deepEqual(sessionDevice('Mozilla Windows Chrome/1'),{label:'Windows · Chrome',mobile:false});
 assert.deepEqual(sessionDevice('iPhone Safari'),{label:'iPhone · Safari',mobile:true});
 assert.deepEqual(sessionDevice(null),{label:'Unknown device',mobile:false});
});
function fixture({wrong=false,foreign=false,failLogout=false}={}){
 const auth=new AuthClient({storage:null,providerMode:false,fetchImpl:()=>{throw Error('No live calls');}});
 auth.session={user:{id:actor},access_token:'current-fixture-token'};
 auth.getVerifiedUser=async()=>({id:actor,email:'fixture@example.invalid'});
 auth.token=async()=>auth.session.access_token;
 const calls=[];
 auth.call=async(path,opts)=>{calls.push([path,opts.accessToken??null]);if(path.includes('grant_type=password')){if(wrong)throw new ApiError('Invalid credentials',400);return {user:{id:foreign?'foreign':actor},access_token:'temporary-fixture-token'};}if(failLogout&&path.includes('/logout'))throw Error('Logout unavailable');if(path==='/auth/v1/user'){assert.equal(opts.body.current_password,'FixtureOldPassword12');assert.equal(opts.body.password,'FixtureNewPassword34');}};
 return {auth,calls};
}
test('password change verifies current credential, ends temporary session and uses original token',async()=>{
 const {auth,calls}=fixture();assert.equal(await auth.changePasswordWithCurrent('FixtureOldPassword12','FixtureNewPassword34'),true);
 assert.deepEqual(calls,[['/auth/v1/token?grant_type=password',null],['/auth/v1/logout?scope=local','temporary-fixture-token'],['/auth/v1/user','current-fixture-token']]);
 assert.equal(auth.session.access_token,'current-fixture-token');
});
test('invalid current credentials, mismatched actor, or failed temporary logout never update password',async()=>{
 for(const flags of [{wrong:true},{foreign:true},{failLogout:true}]){
  const {auth,calls}=fixture(flags);
  await assert.rejects(auth.changePasswordWithCurrent('FixtureOldPassword12','FixtureNewPassword34'));
  assert.ok(!calls.some(([p])=>p==='/auth/v1/user'));
 }
});
