import test from 'node:test';
import assert from 'node:assert/strict';
import {avatarImageMarkup,mountAvatarImages,mergeProfileAvatarContext} from '../profile-avatar.js';

const USER='11111111-1111-4111-8111-111111111111';
const PATH=USER+'/22222222-2222-4222-8222-222222222222.webp';

function fakeAvatar({load='success',dataset={}}={}){
 const fallback={hidden:false};
 let src='';
 const img={
  hidden:false,isConnected:true,complete:false,naturalWidth:0,
  dataset,parentElement:{querySelector:selector=>selector==='[data-avatar-initials]'?fallback:null},
  referrerPolicy:'',onload:null,onerror:null,
  removeAttribute(name){if(name==='src')src='';},
  set src(value){
   src=value;
   queueMicrotask(()=>{
    this.complete=true;
    if(load==='success'){this.naturalWidth=32;this.onload?.();}
    else{this.naturalWidth=0;this.onerror?.();}
   });
  },
  get src(){return src;}
 };
 return {img,fallback};
}
function containerFor(...images){
 return {isConnected:true,querySelectorAll:()=>images};
}

test('avatar markup escapes fallback text and supports per-user references',()=>{
 const html=avatarImageMarkup('<b>LM</b>',{path:PATH,userId:USER});
 assert.match(html,/&lt;b&gt;LM&lt;\/b&gt;/);
 assert.match(html,/data-avatar-path="11111111-1111-4111-8111-111111111111\/22222222-2222-4222-8222-222222222222\.webp"/);
 assert.match(html,/data-avatar-user-id="11111111-1111-4111-8111-111111111111"/);
 assert.doesNotMatch(html,/<b>/);
});

test('avatar keeps initials visible until the signed image loads',async()=>{
 const {img,fallback}=fakeAvatar();
 const client={signedUrl:async(path,userId)=>{
  assert.equal(path,PATH);assert.equal(userId,USER);return 'https://storage.example/signed.webp';
 }};
 const hydration=await mountAvatarImages(containerFor(img),client,PATH,USER);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(hydration,{attempted:1,loaded:1,failed:0,stale:0});
 assert.equal(img.hidden,false);
 assert.equal(img.src,'https://storage.example/signed.webp');
 assert.equal(img.referrerPolicy,'no-referrer');
 assert.equal(fallback.hidden,true);
});

test('failed image loads retain initials instead of showing a broken image',async()=>{
 const {img,fallback}=fakeAvatar({load:'failure'});
 const client={signedUrl:async()=> 'https://storage.example/expired.webp'};
 const hydration=await mountAvatarImages(containerFor(img),client,PATH,USER);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(hydration,{attempted:1,loaded:0,failed:1,stale:0});
 assert.equal(img.hidden,true);
 assert.equal(img.src,'');
 assert.equal(fallback.hidden,false);
});

test('per-avatar user references override the current-user defaults',async()=>{
 const other='33333333-3333-4333-8333-333333333333';
 const otherPath=other+'/44444444-4444-4444-8444-444444444444.webp';
 const {img}=fakeAvatar({dataset:{avatarPath:otherPath,avatarUserId:other}});
 const calls=[];
 const client={signedUrl:async(path,userId)=>{calls.push({path,userId});return 'https://storage.example/member.webp';}};
 await mountAvatarImages(containerFor(img),client,PATH,USER);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,[{path:otherPath,userId:other}]);
 assert.equal(img.hidden,false);
});

test('stale signed URL responses cannot overwrite a newer avatar hydration',async()=>{
 const {img}=fakeAvatar();
 let resolveOld;
 const calls=[];
 const client={signedUrl:(path)=> {
  calls.push(path);
  if(path===PATH)return new Promise(resolve=>{resolveOld=resolve;});
  return Promise.resolve('https://storage.example/new.webp');
 }};
 const host=containerFor(img);
 const old=mountAvatarImages(host,client,PATH,USER);
 const nextPath=USER+'/55555555-5555-4555-8555-555555555555.webp';
 await mountAvatarImages(host,client,nextPath,USER);
 resolveOld('https://storage.example/old.webp');
 await old;
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(img.src,'https://storage.example/new.webp');
 assert.equal(img.hidden,false);
});


test('newer locally confirmed avatar survives an older in-flight workspace context',()=>{
 const previous={user_id:USER,workspace_id:'workspace-a',profile:{avatar_path:PATH,updated_at:'2026-11-09T03:16:57.438Z'}};
 const stale={user_id:USER,workspace_id:'workspace-a',profile:{avatar_path:null,updated_at:'2026-11-09T03:16:55.000Z'}};
 const merged=mergeProfileAvatarContext(previous,stale);
 assert.equal(merged.profile.avatar_path,PATH);
 assert.equal(merged.profile.updated_at,previous.profile.updated_at);
 assert.equal(merged.workspace_id,'workspace-a');
});

test('newer authoritative profile context replaces the previously rendered avatar',()=>{
 const previous={user_id:USER,workspace_id:'workspace-a',profile:{avatar_path:PATH,updated_at:'2026-11-09T03:16:57.438Z'}};
 const nextPath=USER+'/55555555-5555-4555-8555-555555555555.webp';
 const fresh={user_id:USER,workspace_id:'workspace-a',profile:{avatar_path:nextPath,updated_at:'2026-11-09T03:18:00.000Z'}};
 assert.equal(mergeProfileAvatarContext(previous,fresh).profile.avatar_path,nextPath);
});

test('avatar context is never merged across authenticated identities',()=>{
 const previous={user_id:USER,profile:{avatar_path:PATH,updated_at:'2026-11-09T03:16:57.438Z'}};
 const foreign={user_id:'33333333-3333-4333-8333-333333333333',profile:{avatar_path:null,updated_at:'2026-11-09T03:16:55.000Z'}};
 assert.equal(mergeProfileAvatarContext(previous,foreign),foreign);
});

test('repeated renders reuse in-flight and successfully loaded avatar hydration',async()=>{
 const {img}=fakeAvatar();
 let resolveSigned;
 const calls=[];
 const client={signedUrl:(path,userId)=>{
  calls.push({path,userId});
  return new Promise(resolve=>{resolveSigned=resolve;});
 }};
 const host=containerFor(img);
 const first=mountAvatarImages(host,client,PATH,USER);
 const second=await mountAvatarImages(host,client,PATH,USER);
 assert.deepEqual(second,{attempted:0,loaded:0,failed:0,stale:0});
 assert.equal(calls.length,1);
 resolveSigned('https://storage.example/signed.webp');
 await first;
 await new Promise(resolve=>setImmediate(resolve));
 const third=await mountAvatarImages(host,client,PATH,USER);
 assert.deepEqual(third,{attempted:0,loaded:0,failed:0,stale:0});
 assert.equal(calls.length,1);
 assert.equal(img.src,'https://storage.example/signed.webp');
 assert.equal(img.hidden,false);
});

function viewportFixture(...images){
 const observed=new Set();
 let onIntersection,onRemoval;
 class IntersectionObserver{
  constructor(callback){onIntersection=callback;}
  observe(target){observed.add(target);}
  unobserve(target){observed.delete(target);}
 }
 class MutationObserver{
  constructor(callback){onRemoval=callback;}
  observe(){}
  disconnect(){}
 }
 const doc={documentElement:{},defaultView:{IntersectionObserver,MutationObserver}};
 for(const img of images)img.ownerDocument=doc;
 const container={...containerFor(...images),contains:img=>images.includes(img)&&img.isConnected};
 return {
  container,observed,doc,
  intersect:img=>onIntersection([{target:img.parentElement,isIntersecting:true}]),
  remove:img=>{img.isConnected=false;img.matches=()=>true;onRemoval([{removedNodes:[img]}]);}
 };
}
const OTHER='33333333-3333-4333-8333-333333333333';
const OTHER_PATH=OTHER+'/44444444-4444-4444-8444-444444444444.webp';
function signedFixture(){
 const calls=[];
 const client={
  auth:{userId:USER,accessToken:'test-session-a',isSignedIn:true},
  signedUrl:async(path,userId)=>{calls.push({path,userId});return 'https://storage.example/member.webp';}
 };
 return {client,calls};
}
test('co-member signing waits for intersection, repetitive hydration stays deduplicated, and own photo stays immediate',async()=>{
 const {img:member,fallback}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const {img:own}=fakeAvatar();
 const {container,observed,intersect}=viewportFixture(member,own);
 const {client,calls}=signedFixture();
 assert.deepEqual(await mountAvatarImages(container,client,PATH,USER),{attempted:1,loaded:1,failed:0,stale:0});
 assert.deepEqual(calls,[{path:PATH,userId:USER}]);
 assert.equal(member.hidden,true);assert.equal(fallback.hidden,false);
 assert.equal(observed.size,1);
 await mountAvatarImages(container,client,PATH,USER);
 assert.equal(calls.length,1);
 intersect(member);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls[1],{path:OTHER_PATH,userId:OTHER});
 assert.equal(member.hidden,false);assert.equal(fallback.hidden,true);
 assert.equal(observed.size,0);
 await mountAvatarImages(container,client,PATH,USER);
 assert.equal(calls.length,2);
});
test('detached deferred avatars and changed signed scope do not sign or reveal old images',async()=>{
 const {img:removed}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const {img:changed,fallback}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const {container,observed,remove,intersect}=viewportFixture(removed,changed);
 const {client,calls}=signedFixture();
 await mountAvatarImages(container,client,null,null);
 remove(removed);assert.equal(observed.size,1);
 client.auth.accessToken='test-session-b';
 intersect(changed);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,0);assert.equal(observed.size,0);
 assert.equal(changed.hidden,true);assert.equal(fallback.hidden,false);
});
test('a deferred signed URL completing after identity changes is discarded before image retrieval',async()=>{
 const {img,fallback}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const {container,intersect}=viewportFixture(img);
 const {client}=signedFixture();
 let finish;
 client.signedUrl=()=>new Promise(resolve=>{finish=resolve;});
 await mountAvatarImages(container,client,null,null);
 intersect(img);
 client.auth.userId=OTHER;
 client.auth.accessToken='test-session-b';
 finish('https://storage.example/old.webp');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(img.src,'');assert.equal(img.hidden,true);assert.equal(fallback.hidden,false);
});
test('co-member avatar falls back to immediate hydration without visibility observers',async()=>{
 const {img}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const {container,doc}=viewportFixture(img);
 delete doc.defaultView.IntersectionObserver;
 const {client,calls}=signedFixture();
 assert.deepEqual(await mountAvatarImages(container,client,null,null),{attempted:1,loaded:1,failed:0,stale:0});
 assert.deepEqual(calls,[{path:OTHER_PATH,userId:OTHER}]);
 assert.equal(img.hidden,false);
});

test('ordinary token rotation in the same signed session keeps deferred avatars eligible; role or session change does not',async()=>{
 const {img}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const {container,intersect}=viewportFixture(img);
 const {client,calls}=signedFixture();
 const token=(session,role,iat)=>'fixture.'+Buffer.from(JSON.stringify({sub:USER,session_id:session,role,iat})).toString('base64url')+'.fixture';
 client.auth.accessToken=token('session-a','authenticated',1);
 await mountAvatarImages(container,client,null,null);
 client.auth.accessToken=token('session-a','authenticated',2);
 intersect(img);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,1);assert.equal(img.hidden,false);
 const {img:next}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const second=viewportFixture(next);
 await mountAvatarImages(second.container,client,null,null);
 client.auth.accessToken=token('session-b','authenticated',3);
 second.intersect(next);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,1);assert.equal(next.hidden,true);
 const {img:roleChanged}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const third=viewportFixture(roleChanged);
 await mountAvatarImages(third.container,client,null,null);
 client.auth.accessToken=token('session-b','different-role',4);
 third.intersect(roleChanged);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,1);assert.equal(roleChanged.hidden,true);
});

test('a reused visible avatar node cannot retain the previous signed scope image',async()=>{
 const {img,fallback}=fakeAvatar({dataset:{avatarPath:OTHER_PATH,avatarUserId:OTHER}});
 const {container,intersect}=viewportFixture(img);
 const {client,calls}=signedFixture();
 client.signedUrl=async(path,userId)=>{
  calls.push({path,userId,actor:client.auth.userId});
  if(client.auth.accessToken==='test-session-b')throw Error('denied');
  return 'https://storage.example/account-a.webp';
 };
 await mountAvatarImages(container,client,null,null);
 intersect(img);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(img.hidden,false);
 client.auth.userId='99999999-9999-4999-8999-999999999999';client.auth.accessToken='test-session-b';
 await mountAvatarImages(container,client,null,null);
 assert.equal(img.hidden,true);assert.equal(fallback.hidden,false);assert.equal(img.src,'');
 intersect(img);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,2);assert.equal(img.hidden,true);assert.equal(fallback.hidden,false);
});
