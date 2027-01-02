/** Isolated browser acceptance for the actual board profile module.
 * Uses only synthetic signed-service responses; never calls production.
 * Run: node scripts/cp-board-personal-profile-12-browser.mjs
 * Set CHROMIUM_EXECUTABLE for system Chromium, PROFILE_ARTIFACT_DIR for screenshots.
 */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../',import.meta.url));
const paths=new Set(['/frontend/board/presentation/board-personal-profile.js','/frontend/board/presentation/board-personal-profile.css','/frontend/profile-avatar.js','/frontend/lucide-icons.js','/frontend/apsyntra-styles.bundle.css','/frontend/brand-fonts.js']);
const fontPaths=new Set(['Figtree-Latin-Variable.woff2','Figtree-LatinExt-Variable.woff2','Poppins-Latin-400.woff2','Poppins-Latin-500.woff2','Poppins-LatinExt-500.woff2','Poppins-Latin-600.woff2','Roboto-Variable.woff','Roboto-Italic-Variable.woff'].map(name=>'/frontend/assets/fonts/'+name));
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><style>body{font:14px system-ui,sans-serif;margin:0;background:#f5f6fa}#app{padding:40px}</style></head><body><main id="app"><h1>Sample board</h1><p>Browser validation fixture</p></main><script type="module">
import {mountBoardPersonalProfile} from '/frontend/board/presentation/board-personal-profile.js';
const actor='00000000-0000-4000-8000-000000000001',workspace='00000000-0000-4000-8000-000000000002';
let detail={contract:'apsyntra-own-profile-details-v1',actorId:actor,workspaceId:workspace,revision:1,teams:['Engineering'],phone:null,mobile:null,location:null,birthMonth:null,birthDay:null,workAnniversary:null,department:'Engineering'};
let subject=actor,displayName='Sample Member',headline=null,headlineRevision=0;
let prefs={status:'in_office',theme:'rose',week:Array(7).fill(null),revision:0,statusStart:null,statusEnd:null,hideOnline:false},pto=[],photo='sample-path';
const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='#374b86';ctx.fillRect(0,0,256,256);ctx.fillStyle='#c3dcf5';ctx.beginPath();ctx.arc(128,100,50,0,Math.PI*2);ctx.fill();ctx.fillRect(48,165,160,90);const image=canvas.toDataURL('image/png');window.sampleImage=image;
const snapshot=year=>({contract:'apsyntra-profile-availability-v1',actorId:actor,workspaceId:workspace,year,...prefs,pto:pto.filter(p=>p.start<=year+'-12-31'&&p.end>=year+'-01-01')});
window.calls=[];window.failNextDetail=false;
const api={rename:async value=>{window.calls.push('rename');return displayName=value;},headline:async(revision,value)=>{if(revision!==headlineRevision)throw Error('Stale');window.calls.push('headline');headline=value;return {contract:'apsyntra-own-board-profile-headline-v1',actorId:actor,workspaceId:workspace,headline,headlineRevision:++headlineRevision};},details:{read:async()=>structuredClone(detail),save:async(revision,values)=>{window.calls.push('details');if(window.failNextDetail){window.failNextDetail=false;throw Error('Test save failure');}if(revision!==detail.revision)throw Error('Stale');detail={...detail,...values,revision:revision+1};return structuredClone(detail);}},read:async y=>structuredClone(snapshot(y)),preferences:async(revision,values,y)=>{if(revision!==prefs.revision)throw Error('Stale');window.calls.push('preferences');prefs={...prefs,...values,revision:revision+1};return structuredClone(snapshot(y));},status:async(revision,values,y)=>{if(revision!==prefs.revision)throw Error('Stale');window.calls.push('status');prefs={...prefs,...values,revision:revision+1};return structuredClone(snapshot(y));},add:async(id,start,end,name,y)=>{window.calls.push('add');pto.push({id,start,end,name,days:(Date.parse(end)-Date.parse(start))/86400000+1,type:'personal'});return structuredClone(snapshot(y));},remove:async(id,y)=>{window.calls.push('remove');pto=pto.filter(p=>p.id!==id);return structuredClone(snapshot(y));},presence:async()=>({subjectId:window.invalidPresence?'invalid':subject,workspaceId:workspace,status:subject===actor?prefs.status:'family_time',theme:subject===actor?prefs.theme:'forest',crmRole:subject===actor?'employee':'supervisor',headline:subject===actor?headline:null,headlineRevision:subject===actor?headlineRevision:0})};
let region={contract:'apsyntra-own-profile-region-v1',actorId:actor,workspaceId:workspace,revision:0,language:'en',timezone:'Asia/Manila',hourCycle:'12',dateOrder:'mdy',firstDay:'monday'};
const currentSessionId='00000000-0000-4000-8000-000000000021',otherSessionId='00000000-0000-4000-8000-000000000022';
let sessions=[{id:currentSessionId,userAgent:'Windows Chrome',ip:'192.0.2.1',lastUsage:new Date(Date.now()-240000).toISOString(),current:true},{id:otherSessionId,userAgent:'iPhone Safari',ip:'192.0.2.2',lastUsage:new Date(Date.now()-86400000).toISOString(),current:false}];
const initialSessions=structuredClone(sessions);
window.seedSessionHistory=()=>{sessions=[...structuredClone(initialSessions),...Array.from({length:17},(_,i)=>({id:'00000000-0000-4000-8000-'+String(200+i).padStart(12,'0'),userAgent:['Android Chrome','Macintosh Chrome','Windows Edge','Linux Firefox'][i%4],ip:i===0?'2001:db8:1234:5678:90ab:cdef:abcd:1234':'192.0.2.'+(20+i),lastUsage:new Date(Date.now()-(i+3)*86400000).toISOString(),current:false}))];};
window.resetSessionHistory=()=>{sessions=structuredClone(initialSessions);};
const sessionSnapshot=()=>({contract:'apsyntra-own-profile-sessions-v1',actorId:actor,workspaceId:workspace,currentSessionId,total:sessions.length,sessions:structuredClone(sessions)});
api.region={read:async()=>structuredClone(region),save:async(revision,next)=>{if(revision!==region.revision)throw Error('Stale preference');if(window.failRegion){window.failRegion=false;throw Error('Test region failure');}window.calls.push('region');region={...next,revision:revision+1};return structuredClone(region);}};
api.password={change:async(old,next)=>{if(old!=='FixturePassword12'||next!=='FixtureNewPassword34')throw Error('Current password could not be verified.');window.calls.push('password');},recover:async()=>{window.calls.push('recover');return 'Recovery instructions requested.';}};
api.sessions={read:async()=>{if(window.failSessionRead){window.failSessionRead=false;throw Error('Read denied');}return sessionSnapshot();},revoke:async(id)=>{if(id!==otherSessionId||window.failSessionRevoke){window.failSessionRevoke=false;throw Error('Session revocation rejected');}window.calls.push('revoke-other');sessions=sessions.filter(s=>s.id!==id);return sessionSnapshot();},logoutCurrent:async()=>{window.calls.push('logout-current');}};
const mutedId='00000000-0000-4000-8000-000000000031';
let mention={contract:'apsyntra-own-board-mention-preferences-v1',actorId:actor,workspaceId:workspace,boardId:null,mentionsEnabled:true,revision:0,boardMuted:null,mutedBoards:[{id:mutedId,name:'Fixture muted board'}],hasMore:false,mutedTotal:1};
window.seedMutedBoards=()=>{mention={...mention,revision:mention.revision+1,mutedBoards:Array.from({length:52},(_,i)=>({id:'00000000-0000-4000-8000-'+String(100+i).padStart(12,'0'),name:'Fixture board '+(i+1)})),mutedTotal:52,hasMore:true};};
const mentionPage=after=>{const rows=mention.mutedBoards.filter(b=>!after||b.id>after);return {...structuredClone(mention),mutedBoards:rows.slice(0,50),hasMore:rows.length>50};};
let desktop={contract:'apsyntra-own-board-desktop-preferences-v1',actorId:actor,workspaceId:workspace,enabled:false,revision:0,activity:{own_reply:true,thread_reply:true,reactions:true,owned:false,subscribed:false,assigned:false}};
window.Notification=class {static permission='default';static async requestPermission(){this.permission='granted';return 'granted';}};
api.notifications={mentions:{read:async(_board,after)=>mentionPage(after),save:async(revision,enabled,id)=>{if(revision!==mention.revision)throw Error('Stale');if(window.failNotification){window.failNotification=false;throw Error('Notification save rejected');}window.calls.push('mention');if(id){mention={...mention,revision:revision+1,mutedBoards:[],mutedTotal:0};return {...mention,boardId:id,boardMuted:false};}mention={...mention,mentionsEnabled:enabled,revision:revision+1};return structuredClone(mention);}},desktop:{read:async()=>structuredClone(desktop),save:async(revision,enabled)=>{if(revision!==desktop.revision)throw Error('Stale');window.calls.push('desktop');desktop={...desktop,enabled,revision:revision+1};return structuredClone(desktop);}},activity:{save:async(rev,activity)=>{if(rev!==desktop.revision)throw Error('Stale');desktop={...desktop,activity,revision:rev+1};return structuredClone(desktop);}},bulk:async(mr,dr,enabled)=>{if(mr!==mention.revision||dr!==desktop.revision)throw Error('Stale');mention={...mention,mentionsEnabled:enabled,revision:mr+1};desktop={...desktop,activity:{own_reply:enabled,thread_reply:enabled,reactions:enabled,owned:enabled,subscribed:enabled,assigned:enabled},revision:dr+1};return {mention:structuredClone(mention),desktop:structuredClone(desktop)};},afterSave:()=>window.calls.push('refresh-notifications')};
let email={contract:'apsyntra-own-board-email-preferences-v1',actorId:actor,workspaceId:workspace,revision:0,deliveryReady:false,events:{mention:false,owned:false,subscribed:false,thread_reply:false,own_reply:false,assigned:false,reminder:false}};
api.notifications.email={read:async()=>structuredClone(email),save:async(revision,events)=>{if(revision!==email.revision)throw Error('Stale email');if(window.failEmail){window.failEmail=false;throw Error('Email save rejected');}window.calls.push('email');email={...email,events,revision:revision+1};return structuredClone(email);}};
const channelOff=Object.fromEntries(Object.keys(email.events).map(k=>[k,false]));
let channels={contract:'apsyntra-own-board-channels-v1',actorId:actor,workspaceId:workspace,deliveryReady:true,providers:Object.fromEntries(['teams','slack'].map(p=>[p,{status:'disconnected',transport:'webhook',destination:null,oauthReady:true,revision:0,events:{...channelOff}}]))};
const teamID='11111111-1111-4111-8111-111111111111',channelID='19:synthetic@thread.tacv2';
api.notifications.channels={read:async()=>structuredClone(channels),begin:async(provider,revision)=>{
 if(revision!==channels.providers[provider].revision)throw Error('Stale');
 return {contract:'apsyntra-board-channel-oauth-begin-v1',provider,authorizeUrl:(provider==='teams'?'https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize':'https://slack.com/oauth/v2/authorize')+'?state='+'a'.repeat(64)};
},navigate:url=>{window.oauthNavigation=url;},target:async(revision,action,teamId,channelId)=>{
 const c=channels.providers.teams;if(c.status!=='authorized'||revision!==c.revision)throw Error('Stale');
 if(action==='select'){if(teamId!==teamID||channelId!==channelID)throw Error('Invalid destination');channels.providers.teams={...c,status:'pending',destination:'Engineering / General',revision:revision+1};}
 return {contract:'apsyntra-board-channel-target-v1',selected:action==='select',items:action==='select'?[]:teamId?[{id:channelID,label:'General'}]:[{id:teamID,label:'Engineering'}]};
},save:async(provider,revision,action,hook,events)=>{
 const old=channels.providers[provider];if(revision!==old.revision||hook!==null||!['preferences','disconnect'].includes(action))throw Error('Invalid mutation');
 window.calls.push('channel-'+provider+'-'+action);
 channels.providers[provider]={...old,revision:revision+1,status:action==='disconnect'?'disconnected':old.status,destination:action==='disconnect'?null:old.destination,events:action==='disconnect'?{...channelOff}:events};
 return structuredClone(channels);
}};
window.completeOAuth=provider=>{const c=channels.providers[provider];channels.providers[provider]={...c,status:provider==='teams'?'authorized':'pending',transport:provider==='teams'?'teams_graph':'slack_oauth',destination:provider==='slack'?'Engineering / #alerts':null,revision:c.revision+1};};
window.acceptChannelTest=provider=>{const c=channels.providers[provider];channels.providers[provider]={...c,status:'connected',revision:c.revision+1};};
window.disableOAuth=provider=>{channels.providers[provider].oauthReady=false;window.oauthNavigation=null;};
let dispose;
window.openProfile=(own=true)=>{subject=own?actor:'other';const host=document.createElement('div');host.className='aps-board-profile-overlay';document.body.append(host);dispose=mountBoardPersonalProfile(host,{profile:{self:own,id:own?actor:'other',name:own?displayName:'Other Member',role:'owner',crmRole:own?'employee':null,department:'Engineering',email:'sample@example.invalid',avatarPath:photo},actor,workspace,authorized:()=>host.isConnected,api,avatarClient:{signedUrl:async()=>image,save:async()=>({path:photo='new-photo'}),remove:async()=>({path:photo=null})},avatarSaved:()=>{},exploreTeams:()=>window.calls.push('teams'),accountSettings:x=>window.calls.push(x),close:()=>{dispose();host.remove();}})};
window.openProfile();
</script></body></html>`;
const server=createServer(async(req,res)=>{
 try{const path=new URL(req.url,'http://localhost').pathname;if(path==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}if(!paths.has(path)&&!fontPaths.has(path)){res.writeHead(404);res.end();return;}const body=await readFile(join(root,path));res.setHeader('Content-Type',path.endsWith('.css')?'text/css':path.endsWith('.woff2')?'font/woff2':path.endsWith('.woff')?'font/woff':'text/javascript');res.end(body);}
 catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 // Hold the CSS response until the mounted overlay is observable. This
 // deterministically reproduces the loading race instead of adding a sleep
 // or relaxing the geometry assertions on a fast runner.
 let cssRequests=0,signalCSSRequested,releaseCSS;
 const cssRequested=new Promise(resolve=>signalCSSRequested=resolve);
 const cssGate=new Promise(resolve=>releaseCSS=resolve);
 const cssURL=/\/board-personal-profile\.css(?:\?.*)?$/;
 await page.route(cssURL,async route=>{cssRequests++;signalCSSRequested();await cssGate;await route.continue();});
 const fixtureURL='http://127.0.0.1:'+server.address().port;
 await page.goto(fixtureURL,{waitUntil:'commit'});
 try{
  await cssRequested;
  await page.locator('.aps-board-profile-overlay').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-bp-action="close"]').count(),0,'profile controls must not render before their stylesheet loads');
 }finally{releaseCSS();}
 const action=(a)=>page.locator('[data-bp-action="'+a+'"]');
 const field=(a)=>page.locator('[data-bp-action="edit-detail"][data-value="'+a+'"]');
 const visible=async locator=>{await locator.waitFor({state:'visible'});assert.equal(await locator.isVisible(),true);};
 const screenshot=async (name,clip)=>{if(process.env.PROFILE_ARTIFACT_DIR){await mkdir(process.env.PROFILE_ARTIFACT_DIR,{recursive:true});await page.screenshot({path:join(process.env.PROFILE_ARTIFACT_DIR,name+'.png'),...(clip?{clip}:{})});}};
 await visible(field('birthday'));
 assert.equal(await page.locator('.bp-role').innerText(),'CRM Employee');
 assert.equal(await page.locator('.bp-status-badge').count(),0);
 assert.equal(await page.locator('.bp-presence').count(),0);
 const cssLoaded=()=>page.evaluate(()=>{const sheets=document.head.querySelectorAll('link[data-bp-styles]');return sheets.length===1&&Boolean(sheets[0].sheet);});
 assert.equal(await cssLoaded(),true,'exactly one loaded profile stylesheet in the document head');
 const avatar=page.locator('.bp-avatar-image').first();
 const image=avatar.locator('img');
 await visible(image);
 assert.equal(await avatar.locator('[data-avatar-initials]').isVisible(),false,'loaded avatar must hide initials');
 const sizes=await image.evaluate(img=>({image:img.getBoundingClientRect().height,container:img.parentElement.getBoundingClientRect().height}));
 assert.equal(sizes.image,sizes.container,'loaded image fills the circle');
 // Reference geometry is measured from the source-owned mb101 profile rules
 // in APSYNTRACRM-main(10).zip, not from a third-party screenshot.
 async function verifyWideLayout(){
  const g=await page.evaluate(()=>{
   const rect=s=>{const {x,y,width,height,right,bottom}=document.querySelector(s).getBoundingClientRect();return{x,y,width,height,right,bottom};};
   return {dialog:rect('.bp-dialog'),header:rect('.bp-header'),rail:rect('.bp-tabs'),body:rect('.bp-body'),identity:rect('.bp-identity'),avatar:rect('.bp-avatar-image'),dates:rect('.bp-dates'),teams:rect('.bp-teams'),contacts:rect('.bp-contacts'),viewport:[innerWidth,innerHeight]};
  });
  assert.equal(g.dialog.x,28);assert.equal(g.dialog.y,28);assert.equal(g.dialog.right,g.viewport[0]-28);assert.equal(g.dialog.bottom,g.viewport[1]);
  assert.equal(g.header.height,84);assert.equal(g.rail.width,260);assert.equal(g.avatar.width,166);assert.equal(g.avatar.height,166);
  assert.equal(g.identity.x,g.body.x+22);assert.equal(g.identity.y,g.body.y+22);assert.ok(g.identity.height>=275);
  assert.ok(g.contacts.x>g.avatar.right);assert.equal(g.dates.x,g.identity.x);assert.equal(g.teams.right,g.identity.right);
  assert.equal(g.dates.y,g.identity.bottom+22);assert.equal(g.teams.y,g.dates.y);
  assert.ok(g.dates.height>=260);assert.equal(g.dates.bottom,g.teams.bottom);
  assert.ok(Math.abs(g.dates.bottom-(g.body.bottom-22))<=2,'lower cards fill remaining desktop height');
 }
 await verifyWideLayout();
 await screenshot('personal-desktop');
 await page.setViewportSize({width:1920,height:900});await verifyWideLayout();await screenshot('personal-wide');
 const visual=el=>el.evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,border:s.borderColor,outline:s.outlineStyle,shadow:s.boxShadow,width:s.borderWidth};});
 for(const key of ['phone','mobile','location','birthday','anniversary','name','headline']){
  const idle=await visual(field(key));await field(key).hover();const hover=await visual(field(key));
  assert.equal(hover.background,idle.background,key+' hover must not fill');assert.notEqual(hover.border,idle.border,key+' hover must show a border');assert.equal(hover.width,'1px');
  await field(key).click();const input=page.locator('#bp-edit-'+key);await visible(input);
  const focus=await visual(input);assert.equal(focus.outline,'none',key+' must have a single focus border');assert.equal(focus.shadow,'none');assert.equal(focus.width,'1px');
  assert.equal(await page.locator('[data-bp-form=detail] button,[data-bp-form=detail] small').count(),0);
  await page.keyboard.press('Escape');
 }
 const beforeNoop=await page.evaluate(()=>window.calls.length);
 await field('phone').click();await page.locator('.bp-header h2').click();await visible(field('phone'));
 assert.equal(await page.evaluate(()=>window.calls.length),beforeNoop,'unchanged field must not write');
 await field('phone').click();await page.getByRole('textbox',{name:'Phone',exact:true}).fill('555-0100');
 await page.evaluate(()=>window.failNextDetail=true);await page.locator('.bp-header h2').click();await page.getByText('Test save failure').waitFor();
 assert.equal(await page.getByRole('textbox',{name:'Phone',exact:true}).inputValue(),'555-0100');
 await page.locator('.bp-header h2').click();await page.getByText('555-0100',{exact:true}).waitFor();
 await field('birthday').click();await visible(page.locator('#bp-edit-birthday'));await screenshot('birthday-edit');await page.locator('#bp-edit-birthday').fill('2000-02-29');await page.locator('.bp-header h2').click();await page.getByText('February 29',{exact:true}).waitFor();
 await field('anniversary').click();await visible(page.locator('#bp-edit-anniversary'));await screenshot('anniversary-edit');await page.locator('#bp-edit-anniversary').fill('2020-06-05');await page.keyboard.press('Escape');assert.match(await field('anniversary').innerText(),/Add a work anniversary/);
 await field('anniversary').click();await page.locator('#bp-edit-anniversary').fill('2020-06-05');await field('mobile').click();await visible(page.locator('#bp-edit-mobile'));
 await page.locator('#bp-edit-mobile').fill('555-0101');await page.keyboard.press('Tab');await visible(field('mobile'));assert.equal(await field('mobile').innerText(),'555-0101');
 await field('location').click();await page.locator('#bp-edit-location').fill('Makati');await page.keyboard.press('Enter');await visible(field('location'));assert.equal(await field('location').innerText(),'Makati');
 await field('name').click();await page.locator('#bp-edit-name').fill('Updated Member');await field('headline').click();await visible(page.locator('#bp-edit-headline'));
 await page.locator('#bp-edit-headline').fill('Custom profile headline');await action('close').click();await page.locator('.bp-dialog').waitFor({state:'detached'});
 await page.evaluate(()=>window.openProfile());await visible(field('name'));assert.equal(await field('name').innerText(),'Updated Member');assert.equal(await field('headline').innerText(),'Custom profile headline');assert.match(await field('anniversary').innerText(),/Jun 05, 2020/);
 await field('headline').click();await page.locator('#bp-edit-headline').fill('');await page.locator('.bp-header h2').click();await visible(field('headline'));assert.equal(await field('headline').innerText(),'Engineering');
 await action('avatar').click();await action('photo').click();await visible(page.getByRole('heading',{name:'Change profile picture'}));await screenshot('photo');
 async function verifyPhoto(){
  const box=page.locator('.bp-photo-popup'),close=action('cancel-popup');
  const geometry=async()=>box.evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight,bottomLeft:getComputedStyle(el).borderBottomLeftRadius,bottomRight:getComputedStyle(el).borderBottomRightRadius,scroll:el.scrollWidth,client:el.clientWidth,innerScroll:el.querySelector('.bp-photo-content').scrollWidth,innerClient:el.querySelector('.bp-photo-content').clientWidth}));
  const before=await geometry(),button=await close.boundingBox();await close.hover();await page.waitForTimeout(100);
  const after=await geometry(),nextButton=await close.boundingBox();
  assert.deepEqual(after,before,'photo card must not resize on hover');assert.deepEqual(nextButton,button,'close button must not resize');
  assert.equal(after.bottomLeft,'14px');assert.equal(after.bottomRight,'14px');
  assert.ok(after.scroll<=after.client+1,'outer must not scroll horizontally');assert.equal(after.innerScroll,after.innerClient);
  assert.equal(await close.evaluate(el=>getComputedStyle(el,'::after').content),'"Close"');
  assert.equal(await box.locator('small').count(),0);
 }
 await verifyPhoto();await screenshot('photo-close-hover');
 await action('cancel-popup').click();await action('avatar').click();await action('remove-photo').click();await page.getByText('Profile picture removed.',{exact:true}).waitFor();
 await action('avatar').click();const disabled=page.locator('.bp-disabled');await disabled.hover();assert.equal(await disabled.getAttribute('data-bp-tip'),'No profile picture to remove');
 await action('theme-menu').hover();await visible(page.locator('.bp-swatches'));assert.equal(await action('theme').count(),21);await screenshot('avatar-theme');
 const themeBox=await page.locator('.bp-swatches').boundingBox();const themeRow=await action('theme-menu').boundingBox();assert.equal(themeRow.height,32,'avatar theme action must fit on one line');assert.ok(Math.abs(themeBox.y-themeRow.y)<=2);assert.ok(themeBox.x>=themeRow.x+themeRow.width-2);
 await page.locator('[data-bp-action=theme][data-value=forest]').click();await page.getByText('Preferences saved.',{exact:true}).waitFor();
 await action('avatar').click();await action('status-menu').hover();await visible(page.locator('.bp-status-list'));assert.equal(await action('status').count(),7);
 const home=page.locator('[data-bp-action=status][data-value=working_from_home]');await home.hover();assert.match(await home.getAttribute('data-bp-tip'),/working from home/);await screenshot('status-menu');const statusBox=await page.locator('.bp-status-list').boundingBox();const statusRow=await action('status-menu').boundingBox();assert.equal(statusRow.height,32,'working status action must fit on one line');assert.ok(Math.abs(statusBox.y-statusRow.y)<=2);assert.ok(statusBox.x>=statusRow.x+statusRow.width-2);await home.click();await visible(page.locator('.bp-status-badge[data-status=working_from_home]'));
 const badge=action('status-badge');
 const assertBadge=async status=>{
  await visible(page.locator('.bp-status-badge[data-status="'+status+'"]'));
  const g=await page.evaluate(()=>{const a=document.querySelector('.bp-avatar-anchor'),b=a.querySelector('.bp-status-badge'),r=a.getBoundingClientRect(),s=b.getBoundingClientRect();return {left:s.left-r.left,bottom:s.bottom-r.bottom,width:s.width,height:s.height,icon:b.querySelector('svg').childElementCount,position:getComputedStyle(b).position};});
  assert.equal(await cssLoaded(),true,'stylesheet remains loaded after profile reopen');
  assert.equal(g.position,'absolute','badge must remain anchored to the avatar');
  assert.ok(g.left>=0&&g.left<20,'badge left offset: '+JSON.stringify(g));assert.ok(g.bottom>=0&&g.bottom<=5,'badge bottom offset: '+JSON.stringify(g));assert.equal(g.width,g.height);assert.ok(g.icon>0);
 };
 await assertBadge('working_from_home');await screenshot('status-home');
 await badge.click();await visible(page.locator('.bp-status-direct'));
 assert.equal(await home.getAttribute('aria-pressed'),'true');
 assert.equal(await action('status').count(),8);
 await screenshot('status-direct-selected');await page.keyboard.press('Escape');assert.equal(await page.locator('.bp-status-direct').count(),0);
 await badge.click();await page.locator('.bp-header h2').click();assert.equal(await page.locator('.bp-status-direct').count(),0);
 for(const status of ['out_sick','on_break','out_of_office','working_outside','family_time','do_not_disturb']){
  await badge.click();await page.locator('[data-bp-action=status][data-value='+status+']').click();await assertBadge(status);
  await screenshot('status-'+status);
 }
 await badge.click();await action('status').filter({hasText:'Clear status'}).click();await badge.waitFor({state:'detached'});
 await screenshot('status-cleared');
 await action('close').click();await page.evaluate(()=>window.openProfile());await visible(field('birthday'));assert.equal(await badge.count(),0);
 await action('avatar').click();await action('status-menu').hover();await home.click();await assertBadge('working_from_home');
 await action('avatar').click();await action('status-menu').hover();await action('status').filter({hasText:'Clear status'}).click();await badge.waitFor({state:'detached'});
 await action('avatar').click();await action('status-menu').hover();await home.click();await assertBadge('working_from_home');

 // Working status: neutral, all shared tooltips, scheduling and privacy.
 await page.locator('[data-bp-action=tab][data-value=working]').click();
 const radios=page.getByRole('radiogroup',{name:'Working status'}).getByRole('radio');
 assert.equal(await radios.count(),8);
 const radio=value=>page.locator('.bp-working [data-value="'+value+'"]');
 for(const value of ['working_from_home','out_sick','on_break','out_of_office','working_outside','family_time','do_not_disturb']){
  const tip=await radio(value).getAttribute('data-bp-tip');assert.ok(tip.startsWith('Indicate to others'));await radio(value).hover();assert.equal(await radio(value).evaluate(el=>getComputedStyle(el,'::after').content),JSON.stringify(tip));
 }
 await radio('in_office').click();await page.waitForFunction(()=>document.querySelector('.bp-working [data-value=in_office]').getAttribute('aria-checked')==='true');
 assert.equal(await action('range-toggle').isDisabled(),true);
 await screenshot('working-neutral');
 await radio('out_of_office').click();await page.waitForFunction(()=>document.querySelector('.bp-working [data-value=out_of_office]').getAttribute('aria-checked')==='true');
 await action('range-toggle').click();await visible(page.locator('.bp-range-calendar'));
 const initialMonth=await page.locator('#bp-range-month').inputValue();
 await action('range-month').filter({has:page.locator('svg')}).last().click();
 assert.notEqual(await page.locator('#bp-range-month').inputValue(),initialMonth);
 const dates=page.locator('.bp-day:not(.bp-other-month)');const start=await dates.nth(4).getAttribute('data-value'),end=await dates.nth(13).getAttribute('data-value');
 await dates.nth(4).click();await dates.nth(13).hover();assert.equal(await page.locator('.bp-day.bp-in-range').count(),10);
 await screenshot('working-range-preview');await dates.nth(13).click();await page.locator('.bp-range-calendar').waitFor({state:'detached'});
 assert.notEqual(await action('range-toggle').innerText(),'Choose dates (optional)');
 await page.locator('[data-bp-hide-online]').check();await page.waitForFunction(()=>document.querySelector('[data-bp-hide-online]').checked&&!document.querySelector('[data-bp-hide-online]').disabled);
 await page.locator('[data-bp-action=tab][data-value=personal]').hover();
 assert.notEqual(await page.locator('[data-bp-action=tab][data-value=personal]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
 await screenshot('working-saved');
 await action('range-toggle').click();await page.locator('.bp-day:not(.bp-other-month)').nth(2).click();await page.locator('.bp-work-status h3').click();assert.equal(await page.locator('.bp-range-calendar').count(),0);
 await action('close').click();await page.evaluate(()=>window.openProfile());await visible(field('birthday'));
 await page.locator('[data-bp-action=tab][data-value=working]').click();await visible(action('range-toggle'));assert.notEqual(await action('range-toggle').innerText(),'Choose dates (optional)');assert.equal(await page.locator('[data-bp-hide-online]').isChecked(),true);
 await action('range-toggle').click();await action('range-clear').click();await page.locator('.bp-range-calendar').waitFor({state:'detached'});assert.match(await action('range-toggle').innerText(),/Choose dates/);
 await radio('working_from_home').click();await page.waitForFunction(()=>document.querySelector('.bp-working [data-value=working_from_home]').getAttribute('aria-checked')==='true');
 await page.locator('[data-bp-hide-online]').uncheck();await page.waitForFunction(()=>!document.querySelector('[data-bp-hide-online]').checked&&!document.querySelector('[data-bp-hide-online]').disabled);
 await page.locator('[data-bp-action=tab][data-value=personal]').click();await assertBadge('working_from_home');
  await action('avatar').click();await action('photo').click();await page.locator('.bp-photo-file').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from((await page.evaluate(()=>window.sampleImage)).split(',')[1],'base64')});await page.getByText('Profile picture saved.',{exact:true}).waitFor();await visible(page.locator('.bp-avatar-image img'));
 await page.locator('[data-bp-action=tab][data-value=schedule]').click();await action('edit-week').click();await page.locator('[name=day0]').check();await page.locator('[name=start0]').fill('07:00');await page.locator('[name=end0]').fill('18:00');await page.getByRole('button',{name:'Save working hours'}).click();await page.getByText('Weekly capacity: 11h 0m').waitFor();
 const year=new Date().getFullYear();await action('pto').click();await page.locator('[name=start]').fill(year+'-06-01');await page.locator('[name=end]').fill(year+'-06-02');await page.getByRole('button',{name:'Add',exact:true}).click();await page.getByText('Personal time off saved.',{exact:true}).waitFor();
 await action('close').click();await page.evaluate(()=>window.openProfile());await visible(field('phone'));assert.match(await field('phone').innerText(),/555-0100/);await assertBadge('working_from_home');assert.equal(await page.locator('.bp-role').innerText(),'CRM Employee');
 await page.locator('[data-bp-action=tab][data-value=schedule]').click();await page.getByText('Weekly capacity: 11h 0m').waitFor();assert.equal(await action('remove-pto').count(),1);await screenshot('schedule');await action('remove-pto').click();await page.getByText('There is no time off for this year.').waitFor();
 // Account tabs: signed persistence, search, keyboard, fail-closed and current-password UX.
 const tab=value=>page.locator('[data-bp-action=tab][data-value='+value+']');
 assert.deepEqual((await page.locator('.bp-tabs button').allTextContents()).map(t=>t.trim()),['Personal info','Schedule','Working status','Notifications','Language & region','Password','Session history']);
 await tab('notifications').click();await visible(page.locator('[data-bp-notification=mention]'));
 assert.equal(await page.locator('.bp-notifications h3').innerText(),'Notifications');
 assert.equal(await page.locator('[data-bp-notification]').count(),7);
 assert.equal(await page.locator('[data-bp-email]').count(),7);
 await page.getByText('Email preferences can be saved.',{exact:false}).waitFor();
 assert.equal(await page.locator('[data-bp-email=mention]').isChecked(),false);
 await page.locator('[data-bp-email=mention]').click();
 await page.waitForFunction(()=>document.querySelector('[data-bp-email=mention]').checked&&!document.querySelector('[data-bp-email=mention]').disabled);
 await action('notification-email-menu').click();await action('notification-email-bulk').filter({hasText:'Select all'}).click();
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-bp-email]')).every(e=>e.checked&&!e.disabled));
 assert.equal(await page.locator('[data-bp-notification=owned]').isChecked(),false);
 await action('notification-email-menu').click();await action('notification-email-menu').press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'Select all');await page.keyboard.press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'Select none');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-bp-email]')).every(e=>!e.checked&&!e.disabled));
 await page.locator('[data-bp-email=assigned]').press('Space');
 await page.waitForFunction(()=>document.querySelector('[data-bp-email=assigned]').checked&&!document.querySelector('[data-bp-email=assigned]').disabled);
 await page.evaluate(()=>window.failEmail=true);await page.locator('[data-bp-email=assigned]').click();
 await page.getByText('Email save rejected').waitFor();assert.equal(await page.locator('[data-bp-email=assigned]').isChecked(),true);
 assert.equal(await page.getByRole('switch',{name:'Desktop notifications'}).getAttribute('aria-checked'),'false');
 assert.equal(await page.locator('[data-bp-notification=owned]').isChecked(),false);
 assert.equal(await page.locator('[data-bp-event=mention] .bp-n-label small').evaluate(el=>getComputedStyle(el).fontSize),'14px');
 assert.equal(await page.locator('[data-bp-event=mention]').evaluate(el=>el.getBoundingClientRect().height>=68),true);
 assert.equal(await page.evaluate(()=>window.calls.includes('notifications')),false);
 const mentionToggle=page.locator('[data-bp-notification=mention]');
 assert.equal(await mentionToggle.isChecked(),true);
 // Screenshot reference: one inline channel header, no separate provider rail or filter.
 const rail=page.locator('.bp-n-matrix-header');
 const teams=rail.getByRole('button',{name:'Connect Microsoft Teams'});
 const slack=rail.getByRole('button',{name:'Connect Slack'});
 assert.equal(await teams.count(),1);assert.equal(await slack.count(),1);
 assert.equal(await page.locator('.bp-n-delivery,.bp-n-filter').count(),0);
 assert.equal(await page.locator('.bp-n-grid').getAttribute('aria-colcount'),'4');
 assert.equal(await page.locator('.bp-n-system-heading h4').innerText(),'System Notifications');
 assert.deepEqual(await page.locator('.bp-n-group-title').allTextContents(),['Communication','Collaboration','Requests','Automations','Sign-ups','Security','Reminders']);
 assert.equal(await page.locator('[data-bp-event=campaign] input:disabled').count(),2);
 assert.equal(await page.locator('[data-bp-event=reminder] input:disabled').count(),1);
 assert.equal(await page.getByRole('button',{name:'Give feedback'}).count(),0);
 assert.equal(await action('notification-feedback').count(),0);
 assert.equal(await page.locator('[data-bp-event=agent]').count(),0);
 await page.setViewportSize({width:1920,height:917});
 await tab('personal').click();await tab('notifications').click();await visible(mentionToggle);
 await page.evaluate(async()=>{await import('/frontend/brand-fonts.js');await document.fonts.ready;});
 await page.locator('.bp-body').evaluate(el=>el.scrollTop=0);
 const geometry=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();return {dialog:rect('.bp-dialog').x,nav:rect('.bp-tabs').width,card:rect('.bp-n-matrix').width,body:rect('.bp-body').x,heading:rect('.bp-n-heading').x,prompt:rect('.bp-n-prompt').height,row:rect('[data-bp-event=mention]').height,headerX:rect('.bp-n-matrix-header>.bp-n-channel:nth-child(2)').x,checkboxX:rect('[data-bp-notification=mention]').x};});
 assert.equal(geometry.dialog,32);assert.equal(geometry.nav,280);assert.equal(geometry.card,1200);assert.equal(geometry.heading-geometry.body,24);
 assert.ok(geometry.prompt>=82&&geometry.prompt<=86);assert.equal(geometry.row,68);
 assert.ok(Math.abs(geometry.checkboxX+8-(geometry.headerX+79))<=2);
 await screenshot('notifications-reference-top');
 await action('notification-menu').click();await action('notification-bulk').filter({hasText:'Select all'}).hover();await screenshot('notifications-reference-inapp-menu');await page.keyboard.press('Escape');
 await action('notification-email-menu').click();await action('notification-email-bulk').filter({hasText:'Select all'}).hover();await screenshot('notifications-reference-email-menu');await page.keyboard.press('Escape');
 const hoverHelp=async target=>{await target.evaluate(el=>el.scrollIntoView({block:'center'}));await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await page.mouse.move(4,4);await target.hover();await page.getByRole('tooltip').waitFor();};
 await hoverHelp(page.locator('[data-bp-event=reactions] .bp-n-disabled'));
 assert.match(await page.getByRole('tooltip').innerText(),/not available on Email/);
 assert.equal(await page.locator('.bp-header').evaluate(el=>el.getBoundingClientRect().top),32,'Profile header must stay pinned while the body scrolls');
 await screenshot('notifications-reference-disabled-email');
 await page.locator('[data-bp-event=assigned]').evaluate(el=>el.scrollIntoView({block:'start'}));await screenshot('notifications-reference-middle');
 await page.locator('.bp-n-muted').evaluate(el=>el.scrollIntoView({block:'end'}));assert.equal(await page.locator('.bp-header').evaluate(el=>el.getBoundingClientRect().top),32);await screenshot('notifications-reference-bottom');
 await page.setViewportSize({width:1440,height:900});
 const ownedTip=page.locator('[data-bp-event=owned] .bp-n-info');
 await hoverHelp(ownedTip);
 const floating=page.getByRole('tooltip');
 await floating.waitFor();
 assert.match(await floating.innerText(),/item owner/);
 const rect=await floating.boundingBox();assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=1440&&rect.y+rect.height<=900);
 await hoverHelp(teams);await floating.waitFor();assert.match(await floating.innerText(),/Connect MS Teams/);

 await teams.click();await page.waitForFunction(()=>window.oauthNavigation?.startsWith('https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize'));
 assert.equal(await page.locator('input[name=webhook]').count(),0);
 await page.evaluate(()=>window.completeOAuth('teams'));
 await action('notification-channel-refresh').click();await page.getByText('Microsoft Teams authorization completed',{exact:true}).waitFor();
 await action('notification-teams-load').click();await page.getByRole('combobox',{name:'Team'}).selectOption({label:'Engineering'});
 await page.getByRole('button',{name:'Load channels'}).click();await page.getByRole('combobox',{name:'Channel'}).selectOption({label:'General'});
 await page.getByRole('button',{name:'Connect and send test'}).click();await page.getByText('Microsoft Teams test is pending',{exact:true}).waitFor();
 await page.evaluate(()=>window.acceptChannelTest('teams'));await action('notification-channel-refresh').click();await page.getByText('Microsoft Teams is connected',{exact:true}).waitFor();
 await action('notification-channel-disconnect').click();await page.getByText('Microsoft Teams is not connected',{exact:true}).waitFor();
 await action('notification-connect-close').click();
 await slack.click();await page.waitForFunction(()=>window.oauthNavigation?.startsWith('https://slack.com/oauth/v2/authorize'));
 assert.equal(await page.locator('input[name=webhook]').count(),0);
 await page.evaluate(()=>window.completeOAuth('slack'));await action('notification-channel-refresh').click();await page.getByText('Slack test is pending',{exact:true}).waitFor();
 await page.evaluate(()=>window.acceptChannelTest('slack'));
 await action('notification-channel-refresh').click();await page.getByText('Slack is connected',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-bp-form=channel] input[name=mention]').isChecked(),false);
 await page.locator('[data-bp-form=channel] input[name=assigned]').check();
 await page.getByRole('button',{name:'Save preferences'}).click();await page.getByText('Channel preferences saved.',{exact:true}).waitFor();
 await page.locator('[data-bp-action=notification-connect][data-value=slack]').press('Escape');
 await page.locator('[data-bp-action=notification-connect][data-value=slack]').click();
 assert.equal(await page.locator('[data-bp-form=channel] input[name=assigned]').isChecked(),true);
 await action('notification-channel-disconnect').click();await page.getByText('Slack is not connected',{exact:true}).waitFor();
 await page.evaluate(()=>window.disableOAuth('slack'));await action('notification-channel-refresh').click();
 await page.getByText('The Slack OAuth application is not configured.',{exact:false}).waitFor();await action('notification-connect-close').click();
 await slack.click();await page.getByText('The Slack OAuth application is not configured.',{exact:false}).waitFor();
 assert.equal(await page.evaluate(()=>window.oauthNavigation),null);
 await action('notification-connect-close').click();
 await page.locator('.bp-body').evaluate(el=>el.scrollTop=0);await screenshot('notifications');
 await page.setViewportSize({width:1920,height:1080});await screenshot('notifications-wide');
 assert.equal(await page.locator('.bp-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await page.setViewportSize({width:1440,height:900});
 await action('notification-menu').click();await action('notification-bulk').filter({hasText:'Select none'}).click();
 await page.waitForFunction(()=>!document.querySelector('[data-bp-notification]').checked&&!document.querySelector('[data-bp-notification]').disabled);
 assert.equal(await page.locator('[data-bp-notification=reactions]').isChecked(),false);
 for(const key of ['owned','subscribed','assigned'])assert.equal(await page.locator('[data-bp-notification='+key+']').isChecked(),false);
 assert.equal(await page.locator('input[aria-label="Scheduled update reminders — inapp"]').isChecked(),true);
 assert.equal(await page.locator('input[aria-label="Scheduled update reminders — inapp"]').isDisabled(),true);
 await action('notification-menu').click();await action('notification-bulk').filter({hasText:'Select all'}).click();
 await page.waitForFunction(()=>document.querySelector('[data-bp-notification]').checked&&!document.querySelector('[data-bp-notification]').disabled);
 for(const key of ['owned','subscribed','assigned'])assert.equal(await page.locator('[data-bp-notification='+key+']').isChecked(),true);
 await page.locator('[data-bp-notification=assigned]').click();await page.waitForFunction(()=>!document.querySelector('[data-bp-notification=assigned]').checked&&!document.querySelector('[data-bp-notification=assigned]').disabled);
 await page.locator('[data-bp-notification=reactions]').click();await page.waitForFunction(()=>!document.querySelector('[data-bp-notification=reactions]').checked&&!document.querySelector('[data-bp-notification=reactions]').disabled);
 await page.evaluate(()=>window.failNotification=true);await mentionToggle.click();await page.getByText('Notification save rejected').waitFor();assert.equal(await mentionToggle.isChecked(),true);
 assert.equal(await page.locator('.bp-n-count').innerText(),'1');
 await action('notification-muted').locator('.bp-n-muted-description').click();await page.getByText('Fixture muted board',{exact:true}).waitFor();
 assert.equal(await action('notification-muted').getAttribute('aria-expanded'),'true');
 assert.equal(await page.locator('.bp-n-empty-art').count(),0);
 await screenshot('notifications-muted-populated');
 await action('notification-unmute').click();await page.getByText('No muted boards yet',{exact:true}).waitFor();
 assert.equal(await page.locator('.bp-n-count').innerText(),'0');
 await screenshot('notifications-muted-empty');
 // Three independent visual states of the same real controls, with a desktop
 // viewport wide enough to expose the complete cards without viewport scaling.
 await page.setViewportSize({width:1920,height:917});
 const captureNotificationCards=async(name,expanded,enabled)=>{
  await page.mouse.move(4,4);
  await page.evaluate(()=>{document.activeElement?.blur();const body=document.querySelector('.bp-body');const desktop=document.querySelector('.bp-n-desktop');body.scrollTop+=desktop.getBoundingClientRect().top-body.getBoundingClientRect().top-10;});
  await page.waitForFunction(expected=>{const track=document.querySelector('.bp-n-switch-track').getBoundingClientRect();const thumb=document.querySelector('.bp-n-switch-track>span').getBoundingClientRect();return Math.abs(thumb.x-track.x-(expected?20:3))<1;},enabled);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const g=await page.evaluate(()=>{const rect=s=>{const el=document.querySelector(s);if(!el)return null;const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};};return {desktop:rect('.bp-n-desktop'),muted:rect('.bp-n-muted'),track:rect('.bp-n-switch-track'),thumb:rect('.bp-n-switch-track>span'),empty:rect('.bp-n-empty'),art:rect('.bp-n-empty-art')};});
  assert.equal(g.desktop.width,1200);assert.equal(g.muted.width,g.desktop.width);assert.equal(g.muted.x,g.desktop.x);
  assert.ok(Math.abs(g.desktop.height-84)<=1,JSON.stringify(g));
  assert.ok(Math.abs(g.muted.y-g.desktop.bottom-16)<=1,JSON.stringify(g));
  assert.ok(Math.abs(g.muted.height-(expanded?393:112))<=2,JSON.stringify(g));
  assert.equal(g.track.width,41);assert.equal(g.track.height,24);assert.equal(g.thumb.width,18);assert.equal(g.thumb.height,18);
  assert.equal(await page.getByRole('switch',{name:'Desktop notifications'}).getAttribute('aria-checked'),String(enabled));
  assert.equal(await action('notification-muted').getAttribute('aria-expanded'),String(expanded));
  assert.equal(await page.locator('#bp-n-muted-list').isVisible(),expanded);
  if(expanded){
   assert.ok(Math.abs(g.empty.height-280)<=1,JSON.stringify(g));assert.equal(g.art.width,120);assert.equal(g.art.height,88);
   assert.equal(await page.locator('.bp-n-empty-art').getAttribute('aria-hidden'),'true');
   assert.deepEqual(await page.locator('.bp-n-empty p>span').allTextContents(),["You can mute any board from the board's menu.","Once you mute a board, it will show up here."]);
  }
  await screenshot(name,{x:Math.floor(g.desktop.x-12),y:Math.floor(g.desktop.y-8),width:g.desktop.width+24,height:Math.ceil(g.muted.bottom-g.desktop.y+16)});
 };
 await action('notification-muted').press('Enter');assert.equal(await page.locator('#bp-n-muted-list').isVisible(),false);
 await captureNotificationCards('notification-cards-01-off-collapsed',false,false);
 await page.getByRole('switch',{name:'Desktop notifications'}).click();await page.getByText('Enabled on this browser',{exact:false}).waitFor();
 await captureNotificationCards('notification-cards-02-on-collapsed',false,true);
 await action('notification-muted').press('Space');await page.getByText('No muted boards yet',{exact:true}).waitFor();
 await captureNotificationCards('notification-cards-03-on-expanded',true,true);
 await page.setViewportSize({width:1440,height:900});
 await action('close').click();await page.evaluate(()=>window.openProfile());await tab('notifications').click();await visible(mentionToggle);
 assert.equal(await mentionToggle.isChecked(),true);assert.equal(await page.locator('[data-bp-notification=reactions]').isChecked(),false);await page.getByText('Enabled on this browser',{exact:false}).waitFor();await action('notification-muted').click();await page.getByText('No muted boards yet',{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});await screenshot('notifications-mobile');assert.equal(await page.locator('.bp-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);await page.setViewportSize({width:1440,height:900});
 assert.equal(await page.getByRole('switch',{name:'Desktop notifications'}).getAttribute('aria-checked'),'true');
 assert.equal(await page.locator('[data-bp-notification=assigned]').isChecked(),false);
 assert.equal(await page.locator('[data-bp-email=assigned]').isChecked(),true);
 await page.getByRole('switch',{name:'Desktop notifications'}).press('Space');await page.getByText('Off for your account',{exact:false}).waitFor();
 await page.evaluate(()=>{Notification.permission='denied';});await page.getByRole('switch',{name:'Desktop notifications'}).click();
 await page.getByText('Desktop notifications were not allowed.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('switch',{name:'Desktop notifications'}).getAttribute('aria-checked'),'false');
 await page.evaluate(()=>{Notification.permission='granted';window.seedMutedBoards();});
 await action('notification-retry').click();await page.waitForFunction(()=>document.querySelector('.bp-n-count')?.textContent==='52');
 assert.equal(await page.locator('.bp-n-muted-row').count(),50);
 await action('notification-more').click();await page.waitForFunction(()=>document.querySelectorAll('.bp-n-muted-row').length===52);
 assert.equal(await page.locator('.bp-n-count').innerText(),'52');assert.equal(await action('notification-more').count(),0);
 await tab('region').click();await visible(page.getByRole('combobox',{name:'Language'}));
 await screenshot('region');
 const language=page.getByRole('combobox',{name:'Language'});await language.click();await language.fill('Not a language');await page.getByText('No results',{exact:true}).waitFor();await language.fill('Spanish');await page.getByRole('option',{name:'Español'}).waitFor();await language.press('ArrowDown');await language.press('Enter');await page.waitForFunction(()=>document.querySelector('#bp-region-language').value==='Español');
 const zone=page.getByRole('combobox',{name:'Timezone'});await zone.click();await zone.fill('Tokyo');await page.getByRole('option',{name:/Tokyo/}).click();await page.waitForFunction(()=>document.querySelector('#bp-region-timezone').value.includes('Tokyo'));
 await page.locator('[data-bp-region=hourCycle][value="24"]').check();await page.getByText('Change saved',{exact:true}).first().waitFor();
 await page.locator('[data-bp-region=dateOrder][value=dmy]').check();await page.locator('[data-bp-region=firstDay][value=sunday]').check();
 await page.waitForFunction(()=>document.querySelector('[data-bp-region=firstDay][value=sunday]').checked&&!document.querySelector('[data-bp-region=firstDay][value=sunday]').disabled);
 await page.evaluate(()=>window.failRegion=true);
 await page.locator('[data-bp-region=firstDay][value=monday]').click();await page.getByText('Test region failure').waitFor();assert.equal(await page.locator('[data-bp-region=firstDay][value=sunday]').isChecked(),true);
 await action('close').click();await page.evaluate(()=>window.openProfile());await tab('region').click();await visible(language);assert.equal(await language.inputValue(),'Español');assert.match(await zone.inputValue(),/Tokyo/);assert.equal(await page.locator('[data-bp-region=hourCycle][value="24"]').isChecked(),true);
 await tab('working').click();await action('range-toggle').click();assert.match(await page.locator('.bp-calendar-weekday').first().innerText(),/^dom/i);await action('range-cancel').click();
 await tab('password').click();const savePassword=page.getByRole('button',{name:'Save password'});assert.equal(await savePassword.isDisabled(),true);
 await screenshot('password');
 await page.locator('[name=current]').fill('FixturePassword12');await page.locator('[name=newPassword]').fill('FixtureNewPassword34');await page.locator('[name=confirmation]').fill('MismatchPassword34');assert.equal(await savePassword.isDisabled(),true);
 await page.locator('[name=confirmation]').fill('FixtureNewPassword34');assert.equal(await savePassword.isEnabled(),true);await savePassword.click();await page.getByText('Password updated successfully.').waitFor();assert.equal(await page.locator('[name=current]').inputValue(),'');assert.equal(await savePassword.isDisabled(),true);
 await action('password-recovery').click();await page.getByText('Recovery instructions requested.').waitFor();
 // Session history: wide table, independently scrollable signed data and
 // accessible portal tooltips. Use documentation IPs, never real sessions.
 await tab('region').click();await visible(language);await language.click();await language.fill('English');await page.getByRole('option',{name:'English',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#bp-region-language').value==='English');
 await page.evaluate(()=>window.seedSessionHistory());
 await page.setViewportSize({width:1920,height:917});
 await tab('sessions').click();await page.getByText('19 Sessions',{exact:true}).waitFor();
 const sessionScroll=page.locator('.bp-session-scroll'),sessionRows=sessionScroll.locator('tbody tr'),sessionHeader=sessionScroll.locator('thead th').first();
 assert.equal(await sessionRows.count(),19);assert.equal(await page.locator('.bp-current-device').count(),1);
 assert.equal(await sessionScroll.getByText('Unavailable',{exact:true}).count(),19,'No invented location records');
 assert.deepEqual((await sessionScroll.locator('thead th').allTextContents()).map(s=>s.trim()),['Device','Location','IP','Last usage','Time','Actions']);
 const sg=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();const table=document.querySelector('.bp-session-scroll');return {width:rect('.bp-session-scroll').width,bodyWidth:document.querySelector('.bp-body').clientWidth,height:rect('.bp-session-scroll').height,header:rect('.bp-session-scroll th').height,row:rect('.bp-session-scroll tbody tr').height,scrollHeight:table.scrollHeight,clientHeight:table.clientHeight};});
 assert.ok(Math.abs(sg.width-(sg.bodyWidth-48))<=1,JSON.stringify(sg));assert.equal(sg.height,442);assert.equal(sg.header,40);assert.equal(sg.row,40);assert.ok(sg.scrollHeight>sg.clientHeight,JSON.stringify(sg));
 await screenshot('sessions-19-wide');
 const firstDevice=sessionRows.first().locator('.bp-device'),firstLocation=sessionRows.first().locator('td:nth-child(2) .bp-session-value'),longIP=sessionRows.nth(2).locator('td:nth-child(3) .bp-session-value'),endOther=page.getByRole('button',{name:'Log out iPhone · Safari'});
 const sessionTip=page.getByRole('tooltip');
 await firstDevice.hover();await sessionTip.waitFor();assert.equal(await sessionTip.innerText(),'Windows · Chrome');await screenshot('sessions-device-tooltip');
 await firstLocation.hover();await sessionTip.waitFor();assert.match(await sessionTip.innerText(),/does not record the geographic location/);await screenshot('sessions-location-tooltip');
 await longIP.hover();await sessionTip.waitFor();assert.equal(await sessionTip.innerText(),'2001:db8:1234:5678:90ab:cdef:abcd:1234');await screenshot('sessions-ip-tooltip');
 await endOther.hover();await sessionTip.waitFor();assert.match(await sessionTip.innerText(),/sign in again/);assert.match(await sessionTip.innerText(),/access tokens may remain valid/);await screenshot('sessions-logout-tooltip');
 await page.keyboard.press('Escape');assert.equal(await sessionTip.count(),0);assert.equal(await sessionScroll.isVisible(),true);
 await page.mouse.move(4,4);await firstDevice.focus();await page.keyboard.press('Tab');await firstLocation.focus();await sessionTip.waitFor();assert.match(await sessionTip.innerText(),/geographic location/);
 const headerY=await sessionHeader.evaluate(el=>el.getBoundingClientRect().y);
 await sessionScroll.evaluate(el=>el.scrollTop=160);await page.waitForFunction(()=>!document.querySelector('.bp-n-floating-tip'));
 assert.ok(Math.abs((await sessionHeader.evaluate(el=>el.getBoundingClientRect().y))-headerY)<=1,'Sticky header stays visible while sessions scroll');
 assert.ok(await sessionScroll.evaluate(el=>el.scrollTop)>0);await screenshot('sessions-scrolled');
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.apsMondayTheme='dark');await screenshot('sessions-mobile-dark');
 assert.equal(await page.locator('.bp-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 assert.equal(await sessionScroll.evaluate(el=>el.scrollWidth>el.clientWidth),true,'Only the table scrolls horizontally on mobile');
 await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>{delete document.documentElement.dataset.apsMondayTheme;window.resetSessionHistory();window.failSessionRead=true;});
 await action('sessions-refresh').click();await page.getByText('Session history could not be loaded from the signed service.').waitFor();await page.getByRole('button',{name:'Retry',exact:true}).click();await page.getByText('2 Sessions',{exact:true}).waitFor();
 assert.equal(await sessionRows.count(),2);assert.equal(await page.locator('.bp-current-device').count(),1);assert.equal(await sessionScroll.getByText('Unavailable',{exact:true}).count(),2);await screenshot('sessions');
 await page.evaluate(()=>window.failSessionRevoke=true);await endOther.click();await page.getByText('Session revocation rejected',{exact:true}).waitFor();assert.equal(await sessionRows.count(),2);
 await endOther.click();await page.getByText('1 Session',{exact:true}).waitFor();assert.equal(await sessionRows.count(),1);
 await page.getByRole('button',{name:/Log out Windows.*this device/}).click();await page.waitForFunction(()=>window.calls.includes('logout-current'));
 await action('close').click();await page.evaluate(()=>window.openProfile(false));await visible(page.locator('.bp-role'));assert.equal(await page.locator('.bp-role').innerText(),'CRM Supervisor');await visible(page.locator('.bp-status-badge[role=img][data-status=family_time]'));assert.equal(await action('status-badge').count(),0);assert.equal(await action('edit-detail').count(),0);assert.equal(await action('avatar').count(),0);assert.equal(await page.locator('.bp-tabs').count(),0);
 await action('close').click();await page.evaluate(()=>{window.invalidPresence=true;window.openProfile(false);});await visible(page.locator('.bp-identity'));await page.waitForTimeout(100);assert.equal(await page.locator('.bp-role').count(),0);assert.equal(await page.locator('.bp-status-badge').count(),0);await page.evaluate(()=>window.invalidPresence=false);await action('close').click();await page.evaluate(()=>window.openProfile());await visible(field('birthday'));
 await page.setViewportSize({width:1024,height:768});await screenshot('personal-tablet');assert.equal(await page.locator('.bp-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.apsMondayTheme='dark');await screenshot('personal-mobile-dark');
 assert.equal(await page.locator('.bp-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);await action('avatar').click();await action('status-menu').click();await visible(page.locator('.bp-status-list'));await screenshot('mobile-status-dark');await page.keyboard.press('Escape');await page.keyboard.press('Escape');await assertBadge('working_from_home');await badge.click();await visible(page.locator('.bp-status-direct'));await screenshot('mobile-badge-dark');
 await page.keyboard.press('Escape');await action('avatar').click();await action('photo').click();await page.setViewportSize({width:390,height:480});await verifyPhoto();await screenshot('photo-mobile-short');
 assert.equal(cssRequests,1,'reopening profiles must never request the scoped stylesheet again');
 assert.deepEqual(errors,[]);
 // Verify recovery when the initial stylesheet request fails. A real retry
 // uses a fresh link and must render the same signed profile normally.
 const recovery=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US'});
 let attempts=0;const recoveryErrors=[];recovery.on('pageerror',e=>recoveryErrors.push(e.message));
 await recovery.route(cssURL,async route=>{attempts++;if(attempts===1)await route.abort();else await route.continue();});
 await recovery.goto(fixtureURL);
 await recovery.getByRole('heading',{name:'Profile unavailable'}).waitFor();
 await recovery.getByRole('button',{name:'Close',exact:true}).click();
 assert.equal(await recovery.locator('.aps-board-profile-overlay').count(),0);
 await recovery.evaluate(()=>window.openProfile());
 await recovery.getByRole('heading',{name:'Profile',exact:true}).waitFor();
 await recovery.locator('[data-bp-action="edit-detail"][data-value="birthday"]').waitFor({state:'visible'});
 assert.equal(attempts,2);
 assert.equal(await recovery.locator('head link[data-bp-styles]').count(),1);
 assert.deepEqual(recoveryErrors,[]);
 await recovery.close();
 console.log('BOARD_PROFILE_18_BROWSER_PASS');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
