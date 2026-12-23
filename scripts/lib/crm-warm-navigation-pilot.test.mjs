import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {warmNavigationCandidate} from './crm-warm-navigation-pilot.mjs';

const main=readFileSync(new URL('../../frontend/app.js',import.meta.url),'utf8');
const candidate=warmNavigationCandidate('/frontend/app.js',main);
const segment=(start,end)=>{const a=candidate.indexOf(start),b=candidate.indexOf(end,a);assert.ok(a>=0&&b>a);return candidate.slice(a,b);};
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};

test('retire owned static worker on GitHub Pages only; no Cloudflare post-boot module request',async()=>{
 const anchor='void boot().then(()=>{';
 const body=candidate.slice(candidate.indexOf(anchor)).trim().replace('void boot()','return boot()')
  .replace("import('./static-cache-registration.js')",'loadWorker()');
 const call=new Function('boot','location','loadWorker',body);
 let imports=0,retire=0;
 const loadWorker=async()=>{imports++;return {registerStaticCache:options=>{assert.equal(options.enabled,false);retire++;}};};
 for(const location of [
  {protocol:'https:',origin:'https://apsyntracrm.watchdog-521.workers.dev',pathname:'/APSYNTRACRM/'},
  {protocol:'https:',origin:'https://127.0.0.1:1234',pathname:'/APSYNTRACRM/'},
  {protocol:'https:',origin:'https://wass-psti.github.io',pathname:'/other/'},
  {protocol:'http:',origin:'http://wass-psti.github.io',pathname:'/APSYNTRACRM/'}
 ])await call(async()=>{},location,loadWorker);
 assert.equal(imports,0);
 await call(async()=>{},{protocol:'https:',origin:'https://wass-psti.github.io',pathname:'/APSYNTRACRM/'},loadWorker);
 assert.equal(imports,1);assert.equal(retire,1);
});

test('signed TimeTracker detail transition shows one immediate busy render instead of two',async()=>{
 const state={ttView:'clock',view:'board',tab:'attendance',ttAttendance:{status:'VERIFIED_READ',clockOnly:true,access:{moduleRole:'Employee'},ojtRoster:{mode:'PERSONAL'}}};
 const compiled=segment('async function selectTimeTrackerView(','async function onRoute()');
 const events=[];
 const select=new Function('state','isSharedOjtActor','timeTrackerViewStorage','timeTrackerWorkNoteScope','saveTimeTrackerViewPreference',
  'render','loadTimeTracker','animateTabContent','loadTimeTrackerLogGps',
  compiled+'\nreturn selectTimeTrackerView;')(
   state,()=>false,()=>null,()=>null,()=>{},()=>events.push('render'),
   async()=>{events.push('busy-render');await Promise.resolve();events.push('signed-detail');},
   ()=>events.push('animate'),async()=>events.push('gps'));
 assert.equal(await select('log'),true);
 assert.deepEqual(events,['busy-render','signed-detail','animate','gps']);
 const actual=segment('async function loadTimeTracker(','/** The UI guard is presentation only');
 const busy=actual.indexOf("state.ttReadLoading=true;state.ttBusy=true;state.ttError='';render();");
 assert.ok(busy>=0&&busy<actual.indexOf('const snapshot='));
});

test('independent signed metadata starts concurrently; refresh still checks identity and generation before avatars',async()=>{
 const state={context:{user_id:'actor',workspace_id:'workspace',profile:{platform_role:'System Admin'}},crmRoleSnapshot:null};
 const auth={isSignedIn:true,userId:'actor',accessToken:'token'};
 const events=[],one=deferred(),two=deferred();
 let previousRole;
 const role={effectiveRole:'member'};
 const compiled=segment('async function refreshSignedCrmRole(','async function restoreSavedWorkspacePreference(');
 const refresh=new Function('state','auth','db','currentSignedCrmRole','parseSignedCrmRole','PROJECT_LEADS_ENABLED','refreshProjectLeadsNavigation','refreshWorkspaceAppOrder','refreshMemberAvatars','roleConfig','platformSyncEditInProgress','renderBackground',
 'let crmRoleLastReadAt=0,crmRoleReadGeneration=0;\n'+compiled+'\nreturn refreshSignedCrmRole;')(
 state,auth,{effectiveAccess:async()=>({modules:[]})},()=>({effectiveRole:previousRole}),()=>role,true,
 async()=>{events.push('project');await one.promise;},async(_,isCurrent)=>{assert.ok(isCurrent());events.push('order');await two.promise;},
 ()=>events.push('avatars'),{adminVerified:async()=>false},()=>false,()=>events.push('render'));
 const run=refresh({force:true});await Promise.resolve();await Promise.resolve();
 assert.deepEqual(events,['project','order']);
 one.resolve();await Promise.resolve();assert.deepEqual(events,['project','order']);
 two.resolve();await run;assert.deepEqual(events,['project','order','avatars','render']);
 assert.equal(state.crmRoleSnapshot.effectiveRole,'member');
 const third=deferred();const compiledOrder=segment('async function refreshWorkspaceAppOrder(','async function saveWorkspaceAppOrder(');
 const order=new Function('state','auth','db','parseAppOrder',compiledOrder+'\nreturn refreshWorkspaceAppOrder;')(
  state,auth,{rpc:()=>third.promise},value=>value);
 const prior=state.appOrder;const pending=order('workspace',()=>auth.accessToken==='token');auth.accessToken='new-token';
 third.resolve({workspaceId:'workspace',order:['new'],canEdit:true});await pending;
 assert.equal(state.appOrder,prior,'Superseded metadata must never publish');
});
