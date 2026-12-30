/** Real disposable GoTrue/Storage acceptance plus paired browser viewport measurements. */
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';

assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable GitHub runner required');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
function local(value){const url=new URL(value);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));return url;}
const api=local(status.API_URL).origin,dbUrl=local(status.DB_URL).toString();
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service);
const {Client}=createRequire(resolve(process.env.AVATAR_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const baseSource=await readFile(process.env.AVATAR_BASELINE_FILE,'utf8');
const candidateSource=await readFile('frontend/profile-avatar.js','utf8');
const avatarClient=await readFile('frontend/profile-avatar-client.js','utf8');
const config='export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';';
let bytes,browser,origin;
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;font:14px sans-serif;color-scheme:light dark}textarea{display:block;height:32px;width:220px;margin:8px}.roster{height:480px;width:280px;overflow:auto;margin:8px;border:1px solid gray}.row{height:40px;display:flex;align-items:center;gap:8px;box-sizing:border-box}.avatar{display:grid;place-items:center;width:32px;height:32px;flex:none;background:#dbeafe;border-radius:100%;overflow:hidden}.avatar img{width:32px;height:32px;object-fit:cover}.avatar span{color:#152647}[hidden]{display:none!important}@media(max-width:600px){.roster{height:320px}}
</style><textarea aria-label="Draft">preserve</textarea><div class="roster"></div>`;
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/')return res.writeHead(200,{'content-type':'text/html'}).end(html);
 const scripts={'/baseline-avatar.js':baseSource,'/candidate-avatar.js':candidateSource,'/profile-avatar-client.js':avatarClient,'/config.js':config};
 if(path in scripts)return res.writeHead(200,{'content-type':'text/javascript'}).end(scripts[path]);
 if(path.startsWith('/fixture/sign/')&&req.method==='POST')return setTimeout(()=>res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify({url:'/fixture/media/'+path.split('/').at(-1)})),10);
 if(path.startsWith('/fixture/media/')&&bytes)return res.writeHead(200,{'content-type':'image/webp','cache-control':'no-store'}).end(bytes);
 res.writeHead(404).end();
});
async function user(label,member,includeLogin=false){
 const email='avatar-'+label+'-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const response=await fetch(api+'/auth/v1/admin/users',{method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});
 assert.equal(response.ok,true,'Disposable Auth user setup failed');const {id}=await response.json();assert.ok(id);
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set status='active',platform_role='employee'",[id,email,'Avatar '+label]);
 if(member)await db.query('insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true',[workspaceId,id]);
 else await db.query('update public.workspace_members set active=false where user_id=$1',[id]);
 const login=await fetch(api+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:anon,'content-type':'application/json'},body:JSON.stringify({email,password})});
 assert.equal(login.status,200,'Genuine password sign-in failed');const session=await login.json();assert.equal(session.user.id,id);
 const identity=await fetch(api+'/auth/v1/user',{headers:{apikey:anon,authorization:'Bearer '+session.access_token}});assert.equal(identity.status,200);assert.equal((await identity.json()).id,id);
 return {id,token:session.access_token,refresh:session.refresh_token,...(includeLogin?{email,password}:{})};
}
async function genuineProfile(){
 // Same disposable Auth project and signed ownership RPC as the settings modal.
 const owner=await user('profile-owner',true,true),other=await user('profile-other',true);
 const snapshot=async()=> (await db.query('select id,display_name,platform_role,status from public.profiles where id=any($1::uuid[]) order by id',[[owner.id,other.id]])).rows;
 const before=await snapshot();
 const expectedName='QA rénamed user';
 const headers={apikey:anon,authorization:'Bearer '+owner.token,'content-type':'application/json'};
 const rename=await fetch(api+'/rest/v1/rpc/update_own_profile',{method:'POST',headers,body:JSON.stringify({p_display_name:expectedName})});
 assert.equal(rename.ok,true,'Signed own-profile rename failed');
 const rows=await rename.json();
 assert.equal(rows.length,1);assert.equal(rows[0].id,owner.id);assert.equal(rows[0].display_name,expectedName);
 const after=await snapshot();
 assert.deepEqual(after,before.map(row=>row.id===owner.id?{...row,display_name:expectedName}:row));
 const anonymous=await fetch(api+'/rest/v1/rpc/update_own_profile',{method:'POST',headers:{apikey:anon,authorization:'Bearer '+anon,'content-type':'application/json'},body:JSON.stringify({p_display_name:'Not authorized'})});
 assert.equal(anonymous.ok,false,'Anonymous profile write was allowed');assert.deepEqual(await snapshot(),after);
 const nextPassword=randomBytes(24).toString('base64url')+'A1';
 const passwordChange=await fetch(api+'/auth/v1/user',{method:'PUT',headers,body:JSON.stringify({password:nextPassword})});
 assert.equal(passwordChange.ok,true,'Signed password change failed');
 const login=(password)=>fetch(api+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:anon,'content-type':'application/json'},body:JSON.stringify({email:owner.email,password})});
 const oldLogin=await login(owner.password);assert.equal(oldLogin.ok,false,'Old password remained valid');
 const newLogin=await login(nextPassword);assert.equal(newLogin.ok,true,'New password could not authenticate');
 assert.equal((await newLogin.json()).user.id,owner.id);
 assert.deepEqual(await snapshot(),after,'Password change altered profile roles or another account');
 console.log('PROFILE_SIGNED_CONTRACT_PASS genuine own-profile rename, anonymous denial, unchanged peer/roles and authenticated password replacement');
}
async function genuine(){
 const owner=await user('owner',true),viewer=await user('viewer',true),outsider=await user('outsider',false);
 const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const requests=[];page.on('request',r=>{if(r.url().startsWith(api+'/storage/v1/object/sign/account-avatars/'))requests.push({method:r.method()});});
 await page.goto(origin);
 const setup=await page.evaluate(async({owner,viewer,outsider,api,anon})=>{
  const {ProfileAvatarClient}=await import('/profile-avatar-client.js');
  const {avatarImageMarkup,mountAvatarImages}=await import('/candidate-avatar.js');
  const auth={userId:owner.id,accessToken:owner.token,isSignedIn:true,token:async()=>auth.accessToken,refresh:async()=>{throw Error('Unexpected refresh');},authorized:async()=>{throw Error('Unexpected write');}};
  const client=new ProfileAvatarClient({auth,baseUrl:api,apiKey:anon});
  const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;const ctx=canvas.getContext('2d');ctx.fillStyle='#3567a4';ctx.fillRect(0,0,32,32);
  const blob=await new Promise(r=>canvas.toBlob(r,'image/webp'));const path=await client.upload(blob,owner.id);
  const original=Array.from(new Uint8Array(await blob.arrayBuffer()));
  const roster=document.querySelector('.roster');roster.innerHTML='<div class="row"><span class="avatar">'+avatarImageMarkup('QA',{path,userId:owner.id})+'</span></div>';
  const change=person=>{auth.userId=person.id;auth.accessToken=person.token;};change(viewer);
  window.avatarQA={auth,client,change,viewer,outsider,path,ownerId:owner.id,roster,mount:()=>mountAvatarImages(roster,client,null,null),img:roster.querySelector('img')};
  return {path,original};
 },{owner,viewer,outsider,api,anon});
 bytes=Buffer.from(setup.original);
 const mediaResponse=page.waitForResponse(r=>r.url().startsWith(api+'/storage/v1/object/sign/account-avatars/')&&r.request().method()==='GET');
 await page.evaluate(()=>window.avatarQA.mount());await page.waitForFunction(()=>!window.avatarQA.img.hidden&&window.avatarQA.img.naturalWidth>0);
 assert.deepEqual(await (await mediaResponse).body(),bytes,'Actual signed Storage bytes changed');
 assert.equal(requests.filter(r=>r.method==='POST').length,1);
 const first=await page.evaluate(()=>window.avatarQA.client.signedUrl(window.avatarQA.path,window.avatarQA.ownerId));
 assert.equal(requests.filter(r=>r.method==='POST').length,1,'Same-session cache did not deduplicate');
 const deniedSign=page.waitForResponse(r=>r.url().startsWith(api+'/storage/v1/object/sign/account-avatars/')&&r.request().method()==='POST');
 await page.evaluate(async()=>{const q=window.avatarQA;q.change(q.outsider);await q.mount();});
 assert.equal(await page.evaluate(()=>window.avatarQA.img.hidden),true,'Old scope image remained visible');
 await page.waitForFunction(()=>window.avatarQA.img.hidden&&!window.avatarQA.img.getAttribute('src')&&!window.avatarQA.roster.querySelector('[data-avatar-initials]').hidden);
 assert.equal((await deniedSign).ok(),false,'Outsider signed URL request was not denied');
 // The client must independently reauthorize the very same previously cached object.
 const denied=await page.evaluate(async()=>{const q=window.avatarQA;try{await q.client.signedUrl(q.path,q.ownerId);return false;}catch{return true;}});
 assert.equal(denied,true,'Cross-account cached signed URL was reused');assert.ok(requests.filter(r=>r.method==='POST').length>=2);
 assert.equal(await page.evaluate(()=>window.avatarQA.img.hidden),true);
 assert.equal(await page.evaluate(()=>window.avatarQA.img.getAttribute('src')),null);
 assert.ok(first.startsWith(api+'/storage/v1/object/sign/'));
 console.log('AVATAR_SIGNED_SCOPE_PASS genuine owner upload, co-member exact byte read, same-session reuse and outsider denial with the same client and DOM node');
 await page.close();
}
const p95=values=>values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1];
const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function measure(mode,width){
 const context=await browser.newContext({viewport:{width,height:800},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
 const page=await context.newPage();const signs=new Set(),gets=new Set();let signCount=0,getCount=0;
 const errors=[];
 page.on('pageerror',err=>errors.push(err.name));
 page.on('requestfailed',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/fixture/'))errors.push(path+' '+r.failure()?.errorText);});
 page.on('response',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/fixture/')&&!r.ok())errors.push(path+' HTTP '+r.status());});
 page.on('request',r=>{const p=new URL(r.url()).pathname;if(p.startsWith('/fixture/sign/')){signCount++;signs.add(p);}if(p.startsWith('/fixture/media/')){getCount++;gets.add(p);}});
 await page.goto(origin);await page.bringToFront();
 const initial=await page.evaluate(async({mode})=>{
  const {avatarImageMarkup,mountAvatarImages}=await import('/'+mode+'-avatar.js');
  const roster=document.querySelector('.roster'),draft=document.querySelector('textarea');
  const actor='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222';
  for(let i=0;i<100;i++){const row=document.createElement('div');row.className='row';row.innerHTML='<span class="avatar">'+avatarImageMarkup('QA',{path:owner+'/33333333-3333-4333-8333-'+String(i).padStart(12,'0')+'.webp',userId:owner})+'</span><span>Member '+i+'</span>';roster.append(row);}
  const client={auth:{userId:actor,accessToken:'fixture-signed-session',isSignedIn:true},signedUrl:async path=>(await (await fetch('/fixture/sign/'+path.split('/').at(-1),{method:'POST'})).json()).url};
  // Count the avatar itself against the roster's actual clipped scrollport.
  // A row touching the border is not necessarily a visible avatar.
  const visibleImages=()=>{
   const box=roster.getBoundingClientRect(),top=box.top+roster.clientTop,bottom=top+roster.clientHeight;
   return [...roster.querySelectorAll('img[data-avatar-current]')].filter(img=>{
    const target=img.parentElement.getBoundingClientRect();return target.top<bottom&&target.bottom>top;
   });
  };
  const visible=visibleImages();
  const layout=[...roster.querySelectorAll('.row')].map(r=>[r.offsetTop,r.offsetHeight]);const samples=[];let cls=0;
  const obs=new PerformanceObserver(list=>{for(const entry of list.getEntries())if(!entry.hadRecentInput)cls+=entry.value;});obs.observe({type:'layout-shift',buffered:true});
  draft.focus();draft.addEventListener('input',()=>{const start=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>samples.push(performance.now()-start)));});
  const start=performance.now();window.fixture={roster,draft,visible,visibleImages,layout,samples,client,mount:()=>mountAvatarImages(roster,client,null,null),start,cls:()=>cls};
  window.fixture.task=window.fixture.mount();
  window.fixture.task.then(result=>{window.fixture.mountResult=result;},err=>{window.fixture.mountError=err.name;});
  const watch=()=>{if(visible.every(i=>!i.hidden&&i.naturalWidth>0))window.fixture.ready=performance.now()-start;else requestAnimationFrame(watch);};requestAnimationFrame(watch);return visible.length;
 },{mode});
 await page.keyboard.press('End');await page.keyboard.type('abcdefghijklmno',{delay:6});
 assert.equal(initial,width===390?8:12,'Unexpected initial avatar geometry');
 try{
  await page.waitForFunction(()=>window.fixture.visible.every(i=>!i.hidden&&i.naturalWidth>0),null,{timeout:30000});
 }catch(error){
  const state=await page.evaluate(()=>({visible:window.fixture.visible.map(i=>({hidden:i.hidden,complete:i.complete,width:i.naturalWidth,hasSource:i.hasAttribute('src')})),mountResult:window.fixture.mountResult,mountError:window.fixture.mountError,visibility:document.visibilityState}));
  console.error('AVATAR_VIEWPORT_FAILURE '+JSON.stringify({mode,width,signCount,getCount,errors,state}));
  throw error;
 }
 if(mode==='baseline'){
  const result=await page.evaluate(()=>window.fixture.task);
  assert.deepEqual(result,{attempted:100,loaded:100,failed:0,stale:0});
 }
 await page.waitForFunction(()=>Number.isFinite(window.fixture.ready));const ready=await page.evaluate(()=>window.fixture.ready);const initialSigns=signCount,initialGets=getCount;
 if(mode==='baseline'){assert.equal(initialSigns,100);assert.equal(initialGets,100);}else{assert.ok(initialSigns<=initial+1);assert.ok(initialGets<=initial+1);assert.ok(initialSigns<20);}
 // Scroll each viewport, verify all image requests occur exactly once and the same layout remains.
 for(let top=0;top<=4000;top+=240){await page.evaluate(top=>window.fixture.roster.scrollTop=top,top);await page.waitForFunction(()=>{return window.fixture.visibleImages().every(i=>!i.hidden&&i.naturalWidth>0);});}
 await page.waitForFunction(()=>[...window.fixture.roster.querySelectorAll('img')].every(i=>!i.hidden&&i.naturalWidth>0));
 assert.equal(signCount,100);assert.equal(getCount,100);assert.equal(signs.size,100);assert.equal(gets.size,100);assert.deepEqual(errors,[]);
 await page.evaluate(()=>window.fixture.mount());assert.equal(signCount,100);assert.equal(getCount,100);
 const result=await page.evaluate(()=>{const f=window.fixture;return {layoutSame:JSON.stringify(f.layout)===JSON.stringify([...f.roster.querySelectorAll('.row')].map(r=>[r.offsetTop,r.offsetHeight])),focus:document.activeElement===f.draft,draft:f.draft.value,samples:f.samples,cls:f.cls()};});
 assert.ok(result.layoutSame&&result.focus);assert.equal(result.draft,'preserveabcdefghijklmno');assert.equal(result.cls,0);assert.ok(result.samples.length>=12);
 await context.close();return {mode,width,initialSigns,initialGets,initialVisible:initial,totalSigns:signCount,totalGets:getCount,ready,p95:p95(result.samples),samples:result.samples};
}
try{
 await db.connect();assert.equal((await db.query("select exists(select 1 from storage.buckets where id='account-avatars' and public=false) as present")).rows[0].present,true);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});await genuine();await genuineProfile();
 for(const width of [1440,390]){
  const rows=[];for(let pair=0;pair<3;pair++)for(const mode of pair%2?['candidate','baseline']:['baseline','candidate'])rows.push(await measure(mode,width));
  const base=rows.filter(x=>x.mode==='baseline'),candidate=rows.filter(x=>x.mode==='candidate');
  const reduction=1-median(candidate.map(x=>x.initialSigns))/median(base.map(x=>x.initialSigns));
  const candidateP95=p95(candidate.flatMap(x=>x.samples));assert.ok(reduction>=.8,'Initial request saving below 80%');assert.ok(candidateP95<100,'Candidate interaction p95 >=100ms');
  console.log('AVATAR_VIEWPORT_PAIRED_PASS '+JSON.stringify({width,pairs:3,baseInitialSigns:median(base.map(x=>x.initialSigns)),candidateInitialSigns:median(candidate.map(x=>x.initialSigns)),initialReduction:reduction,baselineReadyMs:median(base.map(x=>x.ready)),candidateReadyMs:median(candidate.map(x=>x.ready)),baselineP95:p95(base.flatMap(x=>x.samples)),candidateP95,totalEach:100}));
 }
}finally{await browser?.close();await db.end().catch(()=>{});if(server.listening)await new Promise(r=>server.close(r));}
