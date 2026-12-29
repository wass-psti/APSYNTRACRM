import test from 'node:test';
import assert from 'node:assert/strict';
import {ProfileAvatarClient} from '../profile-avatar-client.js';

const U='11111111-1111-4111-8111-111111111111';
const OLD=U+'/22222222-2222-4222-8222-222222222222.webp';
const response=(data,status=200)=>new Response(JSON.stringify(data),{
 status,headers:{'Content-Type':'application/json'}
});
function harness({signedURL='/object/sign/account-avatars/'+OLD+'?token=abc',rpcResult=null}={}){
 const calls=[],rpc=[];
 const auth={
  userId:U,accessToken:'signed-session',isSignedIn:true,
  token:async()=>auth.accessToken,
  refresh:async()=>{auth.accessToken='refreshed-session';return auth.accessToken;},
  authorized:async(path,options)=>{rpc.push({path,options});return rpcResult||{avatar_path:options.body.p_avatar_path,updated_at:'2026-11-09T00:00:00Z'};}
 };
 const fetchImpl=async(url,options)=>{
  calls.push({url,options});
  if(url.includes('/object/sign/'))return response({signedURL});
  if(options.method==='DELETE')return response([]);
  return response({Key:'uploaded'});
 };
 return {client:new ProfileAvatarClient({auth,fetchImpl,baseUrl:'https://project.supabase.co',apiKey:'sb_publishable_test'}),calls,rpc};
}

test('upload uses immutable per-user WebP object paths and signed session headers',async()=>{
 const {client,calls}=harness();
 const blob=new Blob(['webp-binary'],{type:'image/webp'});
 const path=await client.upload(blob,U);
 assert.match(path,new RegExp('^'+U+'/[0-9a-f-]{36}\\.webp$'));
 assert.equal(calls.length,1);
 assert.equal(calls[0].options.method,'POST');
 assert.equal(calls[0].options.headers.Authorization,'Bearer signed-session');
 assert.equal(calls[0].options.headers['Content-Type'],'image/webp');
 assert.equal(calls[0].options.headers['x-upsert'],'false');
 assert.equal(calls[0].options.body,blob);
});

test('save updates only the caller-owned reference and cleans the previous object afterward',async()=>{
 const {client,calls,rpc}=harness();
 const blob=new Blob(['webp-binary'],{type:'image/webp'});
 const result=await client.save(blob,U,OLD);
 assert.equal(result.path.split('/')[0],U);
 assert.equal(result.cleanupPending,false);
 assert.equal(result.updatedAt,'2026-11-09T00:00:00Z');
 assert.equal(rpc.length,1);
 assert.equal(rpc[0].path,'/rest/v1/rpc/set_own_profile_avatar');
 assert.deepEqual(rpc[0].options.body,{p_avatar_path:result.path,p_expected_avatar_path:OLD});
 assert.equal(calls.length,2);
 assert.equal(calls[1].options.method,'DELETE');
 assert.deepEqual(JSON.parse(calls[1].options.body),{prefixes:[OLD]});
});

test('stale or foreign object paths are rejected before storage requests',async()=>{
 const {client,calls}=harness();
 await assert.rejects(()=>client.removeObject('33333333-3333-4333-8333-333333333333/44444444-4444-4444-4444-444444444444.webp',U),/Invalid profile picture reference/);
 await assert.rejects(()=>client.signedUrl('bad/path',U),/Invalid profile picture reference/);
 assert.equal(calls.length,0);
});

test('signed URLs are normalized under the configured Storage API origin and cached',async()=>{
 const {client,calls}=harness();
 const first=await client.signedUrl(OLD,U);
 const second=await client.signedUrl(OLD,U);
 assert.equal(first,'https://project.supabase.co/storage/v1/object/sign/account-avatars/'+OLD+'?token=abc');
 assert.equal(second,first);
 assert.equal(calls.length,1);
});

test('foreign-origin signed URLs are rejected',async()=>{
 const {client}=harness({signedURL:'https://attacker.example/object/sign/account-avatars/'+OLD+'?token=x'});
 await assert.rejects(()=>client.signedUrl(OLD,U),/origin validation/);
});


test('avatar mutations fail closed when caller user ID differs from the signed session',async()=>{
 const {client,calls}=harness();
 const foreign='33333333-3333-4333-8333-333333333333';
 await assert.rejects(()=>client.upload(new Blob(['x'],{type:'image/webp'}),foreign),/signed-in account/);
 await assert.rejects(()=>client.remove(foreign,foreign+'/22222222-2222-4222-8222-222222222222.webp'),/signed-in account/);
 assert.equal(calls.length,0);
});


test('ambiguous avatar reference responses preserve the uploaded object',async()=>{
 const {client,calls}=harness({rpcResult:{avatar_path:OLD,updated_at:'2026-11-09T00:00:00Z'}});
 const blob=new Blob(['webp-binary'],{type:'image/webp'});
 await assert.rejects(()=>client.save(blob,U,null),/reference could not be confirmed/);
 // The profile update response is inconsistent, so deleting the new object
 // could break a committed reference. Preserve it for reconciliation.
 assert.equal(calls.length,1);
 assert.equal(calls[0].options.method,'POST');
});

test('concurrent signed URL requests for one immutable avatar share one Storage request',async()=>{
 const {client,calls}=harness();
 let resolveResponse;
 client.fetchImpl=async(url,options)=>{
  calls.push({url,options});
  return new Promise(resolve=>{resolveResponse=()=>resolve(response({
   signedURL:'/object/sign/account-avatars/'+OLD+'?token=shared'
  }));});
 };
 const first=client.signedUrl(OLD,U);
 const second=client.signedUrl(OLD,U);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,1);
 resolveResponse();
 const [firstUrl,secondUrl]=await Promise.all([first,second]);
 assert.equal(firstUrl,secondUrl);
 assert.equal(calls.length,1);
 assert.equal(await client.signedUrl(OLD,U),firstUrl);
 assert.equal(calls.length,1);
});

const OTHER='33333333-3333-4333-8333-333333333333';
const TARGET='55555555-5555-4555-8555-555555555555';
const MEMBER_PATH=TARGET+'/44444444-4444-4444-8444-444444444444.webp';
function signResponse(label){
 return response({signedURL:'/object/sign/account-avatars/'+MEMBER_PATH+'?token='+label});
}
function sessionToken(actor,session,iat,role='authenticated'){
 return 'fixture.'+Buffer.from(JSON.stringify({sub:actor,session_id:session,iat,role})).toString('base64url')+'.fixture';
}

test('a cached co-member URL is never reused by another signed account and denial is not cached',async()=>{
 const {client,calls}=harness();
 client.fetchImpl=async(url,options)=>{
  calls.push(options.headers.Authorization);
  return options.headers.Authorization==='Bearer signed-session'?signResponse('account-a'):response({message:'denied'},403);
 };
 const a=await client.signedUrl(MEMBER_PATH,TARGET);
 assert.match(a,/account-a$/);
 assert.equal(await client.signedUrl(MEMBER_PATH,TARGET),a);
 assert.equal(calls.length,1);
 client.auth.userId=OTHER;client.auth.accessToken='signed-b';
 await assert.rejects(()=>client.signedUrl(MEMBER_PATH,TARGET),/denied/);
 await assert.rejects(()=>client.signedUrl(MEMBER_PATH,TARGET),/denied/);
 assert.deepEqual(calls,['Bearer signed-session','Bearer signed-b','Bearer signed-b']);
 assert.equal(client.signedUrlCache.size,0);
});

test('same-account re-login changes session identity while normal token rotation retains eligible cache',async()=>{
 const {client,calls}=harness();
 client.fetchImpl=async(url,options)=>{calls.push(options.headers.Authorization);return signResponse('request-'+calls.length)};
 const a=sessionToken(U,'session-a',1);
 client.auth.accessToken=a;
 const initial=await client.signedUrl(MEMBER_PATH,TARGET);
 client.auth.accessToken=sessionToken(U,'session-a',2);
 assert.equal(await client.signedUrl(MEMBER_PATH,TARGET),initial);
 assert.equal(calls.length,1);
 const b=sessionToken(U,'session-b',3);
 client.auth.accessToken=b;
 const relogin=await client.signedUrl(MEMBER_PATH,TARGET);
 assert.notEqual(relogin,initial);
 assert.deepEqual(calls,['Bearer '+a,'Bearer '+b]);
 client.auth.accessToken=sessionToken(U,'session-b',4,'different-role');
 assert.notEqual(await client.signedUrl(MEMBER_PATH,TARGET),relogin);
 assert.equal(calls.length,3);
});

test('old in-flight sign cannot satisfy or overwrite a new account request even when it resolves later',async()=>{
 const {client,calls}=harness();
 let finishA,finishB;
 client.fetchImpl=(url,options)=>{
  calls.push(options.headers.Authorization);
  return new Promise(resolve=>{
   if(options.headers.Authorization==='Bearer signed-session')finishA=()=>resolve(signResponse('account-a'));
   else finishB=()=>resolve(signResponse('account-b'));
  });
 };
 const old=client.signedUrl(MEMBER_PATH,TARGET);
 const rejected=assert.rejects(old,/CRM session changed/);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,1);
 client.auth.userId=OTHER;client.auth.accessToken='signed-b';
 const fresh=client.signedUrl(MEMBER_PATH,TARGET);
 const duplicate=client.signedUrl(MEMBER_PATH,TARGET);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,2);
 finishB();
 const b=await fresh;
 assert.equal(await duplicate,b);
 finishA();
 await rejected;
 assert.match(b,/account-b$/);
 assert.equal(await client.signedUrl(MEMBER_PATH,TARGET),b);
 assert.equal(calls.length,2);
});

test('an eligible same-session initial 401 still refreshes once and reuses the newly signed URL',async()=>{
 const {client,calls}=harness();
 const token1=sessionToken(U,'same-session',1),token2=sessionToken(U,'same-session',2);
 client.auth.accessToken=token1;
 let refreshes=0;
 client.auth.refresh=async()=>{refreshes++;client.auth.accessToken=token2;return token2;};
 client.fetchImpl=async(url,options)=>{
  calls.push(options.headers.Authorization);
  return options.headers.Authorization==='Bearer '+token1?response({message:'expired'},401):signResponse('refreshed');
 };
 const url=await client.signedUrl(MEMBER_PATH,TARGET);
 assert.match(url,/refreshed$/);
 assert.equal(await client.signedUrl(MEMBER_PATH,TARGET),url);
 assert.equal(refreshes,1);
 assert.deepEqual(calls,['Bearer '+token1,'Bearer '+token2]);
});

test('opaque token change conservatively requests authorization again and logged-out session cannot use cache',async()=>{
 const {client,calls}=harness();
 client.fetchImpl=async(url,options)=>{calls.push(options.headers.Authorization);return signResponse('request-'+calls.length)};
 const first=await client.signedUrl(MEMBER_PATH,TARGET);
 client.auth.accessToken='opaque-next';
 assert.notEqual(await client.signedUrl(MEMBER_PATH,TARGET),first);
 assert.equal(calls.length,2);
 client.auth.isSignedIn=false;client.auth.accessToken=null;client.auth.userId=null;
 await assert.rejects(()=>client.signedUrl(MEMBER_PATH,TARGET),/CRM session changed/);
 assert.equal(calls.length,2);
 assert.equal(client.signedUrlCache.size,0);
});

test('adapter without a current token getter never reuses a cached or pending URL',async()=>{
 const {client,calls}=harness();
 delete client.auth.accessToken;
 client.auth.token=async()=>'unknown-session';
 client.fetchImpl=async(url,options)=>{calls.push(options.headers.Authorization);return signResponse('request-'+calls.length)};
 const first=await client.signedUrl(MEMBER_PATH,TARGET);
 const second=await client.signedUrl(MEMBER_PATH,TARGET);
 assert.notEqual(first,second);
 assert.equal(calls.length,2);
 assert.equal(client.signedUrlCache.size,0);
});

test('a token acquisition completing after an account switch never reaches Storage',async()=>{
 const {client,calls}=harness();
 let finish;
 client.auth.token=()=>new Promise(resolve=>{finish=resolve;});
 const pending=client.signedUrl(MEMBER_PATH,TARGET);
 const rejected=assert.rejects(pending,/CRM session changed/);
 client.auth.userId=OTHER;client.auth.accessToken='signed-b';
 finish('signed-session');
 await rejected;
 assert.equal(calls.length,0);
});

test('adapter without token getter discards late response when same actor token changed',async()=>{
 const {client,calls}=harness();
 delete client.auth.accessToken;
 let token='old-opaque',finish;
 client.auth.token=async()=>token;
 client.fetchImpl=(url,options)=>{
  calls.push(options.headers.Authorization);
  return new Promise(resolve=>{finish=()=>resolve(signResponse('old-opaque'))});
 };
 const pending=client.signedUrl(MEMBER_PATH,TARGET);
 const rejected=assert.rejects(pending,/CRM session changed/);
 await new Promise(resolve=>setImmediate(resolve));
 token='new-opaque';
 finish();
 await rejected;
 assert.equal(calls.length,1);
 assert.equal(client.signedUrlCache.size,0);
});
