/** Exercise current quiet Activity branch and genuine native React mounts with
 * disposable signed-contract fixtures. No production account or writes. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('frontend'),app=await readFile(resolve(root,'app.js'),'utf8');
function source(start,end){const from=app.indexOf(start),to=app.indexOf(end,from);assert.ok(from>=0&&to>from,start);return app.slice(from,to);}
const helper=source('let fuelTrackActivityEpoch=0;','async function loadFuelTrackActivity');
const backend=source('async function loadFuelTrackBackend(','let fuelTrackActivityEpoch=0;');
const gate=source('  if(quietActivity){\n   const outcome=await refreshBoardActivityQuietly','  if(!isCurrent()||platformSyncEditInProgress())return false;\n  if(tab===\'sourcing\')');
const fixture=`
import {fuelTrackV3ApplicationView,FUELTRACK_V3_ID,isFuelTrackV3ApplicationBoard} from '/fueltrack-v3-application.js';
import {fuelTrackActivityModel,fuelTrackActivityTimeSignature} from '/fueltrack-v3-activity.js';
import {createFuelTrackReactHostSync} from '/fueltrack-react-host.js';
import {renderTradeLinkApplication} from '/tradelink-application.js';
import {TRADELINK_BOARD_ID} from '/tradelink-board-items.js';
import {createTradeLinkReactSync} from '/tradelink-react-host.js';
const tab=new URLSearchParams(location.search).get('app'),fuel=tab==='fueltrack',boardId=fuel?FUELTRACK_V3_ID:TRADELINK_BOARD_ID;
const workspaceId='11111111-1111-4111-8111-111111111111',userId='22222222-2222-4222-8222-222222222222';
const detail={board:{id:boardId,workspace_id:workspaceId,name:fuel?'FuelTrack+ v3':'TradeLink',status:'active',description:fuel?'[APSYNTRA:MODULE:fueltrack:v1]':'[APSYNTRA:MODULE:tradelink:v1]'},items:[],columns:[],groups:[],values:[]};
const summary={total:0,submitted:0,approved:0,rejected:0,refuelingDone:0,completed:0};
const native={board:detail.board,workspaceId,userId,role:'Admin'};
let events=Array.from({length:24},(_,i)=>fuel?{event_id:'fixture-'+i,event_type:'request_approved',occurred_at:new Date(Date.now()-(5*24+10+i)*3600000).toISOString(),actor_name:'Fixture actor',title:'Approved request',message:'Fixture event '+i,request_id:'r-'+i}:{id:i+1,event_type:'document.changed',message:'Fixture event '+i,actor_name:'Fixture actor',entity_type:'document',entity_id:'QA-'+i,created_at:new Date(Date.now()-(5*24+10+i)*3600000).toISOString()});
const snapshot=()=>({status:'VERIFIED_READ',boardId,workspaceId,role:native.role,rows:[],summary});
const nativeActivity=()=>({status:'VERIFIED_READ',boardId,workspaceId,events:structuredClone(events)});
const auth={isSignedIn:true,userId};const state={context:{user_id:userId,workspace_id:workspaceId},view:'board',tab,boardId,board:detail,
 fuelTrackSection:'activity',tradeLinkSection:'activity',tradeLinkActivity:structuredClone(events),tradeLinkActivityError:'',tradeLinkActivityBusy:false,tradeLinkActivityRunId:0,tradeLinkModuleRole:'General Manager',
 fuelTrackActivity:nativeActivity(),fuelTrackActivityError:'',fuelTrackActivityBusy:false,fuelTrackBackend:{snapshot:snapshot(),analytics:null},fuelTrackBackendBusy:false,fuelTrackBackendError:'',fuelTrackActivityFilters:{query:'',type:'all',expandedId:'fixture-1'}};
let routeSerial=1,pendingNativeSearchSelection=null,blocked=false,routeCurrent=true,delay=null,fault=null,backendFault=null,renders=0,reads={native:0,backend:0,audit:0,trade:0};
const platformSyncEditInProgress=()=>blocked||state.fuelTrackBackendBusy||state.fuelTrackActivityBusy||state.tradeLinkActivityBusy;
class ApiError extends Error{constructor(message,status,code){super(message);this.status=status;this.code=code;}}
const errorMessage=e=>e.message;
const db={nativeApplicationBoardContext:async()=>{reads.native++;return structuredClone(native);},rpc:async(name,p)=>{if(name!=='tl03_native_activity'||p.p_limit!==100)throw Error('unexpected RPC');reads.trade++;if(delay)await delay;if(fault)throw fault;return structuredClone(events);}};
class FuelTrackV3DomainClient{async read(){reads.backend++;if(backendFault)throw backendFault;return snapshot();}async audit(args){if(args.limit!==200)throw Error('unexpected audit');reads.audit++;if(delay)await delay;if(fault)throw fault;return {events:structuredClone(events)};}}
const root=document.getElementById('app'),container=document.createElement('div');root.append(container);
const syncFuel=createFuelTrackReactHostSync(),syncTrade=createTradeLinkReactSync();let lastMount=Promise.resolve();
function present(){
 const activity=fuel?{snapshot:state.fuelTrackActivity,boardId,workspaceId,filters:state.fuelTrackActivityFilters,busy:state.fuelTrackActivityBusy,error:state.fuelTrackActivityError}:{events:state.tradeLinkActivity,busy:state.tradeLinkActivityBusy,error:state.tradeLinkActivityError};
 if(fuel){const screen=fuelTrackV3ApplicationView({detail,section:'activity',actorName:'Fixture actor',activity,backend:{snapshot:state.fuelTrackBackend?.snapshot,error:state.fuelTrackBackendError}});return syncFuel({container,auth,userId,workspaceId,html:screen.fallbackHtml,screen});}
 return syncTrade({container,html:renderTradeLinkApplication({detail,workspaceId,section:'activity',activity,actorModuleRole:'General Manager',canManage:true}),screen:'activity',userId,workspaceId});
}
const renderBackground=()=>{renders++;lastMount=present();};const render=renderBackground;
${helper}\n${backend}
const isCurrent=()=>routeCurrent;
const activityShellMetadata=()=>JSON.stringify(state.context);
const timeTrackerBackgroundSnapshotSignature=x=>x;
async function tick(){
 const quietActivity=true,activityBefore=boardActivityPresentation(tab),activityShellBefore=activityShellMetadata();
 const resolvedNative=structuredClone(native),changed=false,changedBoards=false,roleChanged=false,roleRecheck=false;
 const presentationBefore=JSON.stringify([state.edit,state.boardManage,state.boardUi,state.ttBoardAttendance,state.frtFinance,timeTrackerBackgroundSnapshotSignature(state.ttAttendance)]);
 let activityBackendDenial=null;
 if(fuel)activityBackendDenial=await loadFuelTrackBackend(routeSerial,{background:true,deferPresentation:true});
 ${gate}
}
const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
await present();await frame();await document.fonts.ready;await frame();
fuelTrackActivityPresentationTime=fuelTrackActivityTimeSignature(state.fuelTrackActivity);
const button=container.querySelector(fuel?'[data-action="ft3-activity-refresh"]':'[data-action="tradelink-activity-refresh"]');
const row=container.querySelector(fuel?'.ft3-activity-entry':'.tl-activity-entry');
const rootNode=container.firstElementChild;
button.focus({preventScroll:true});window.scrollTo(0,Math.min(300,document.documentElement.scrollHeight-innerHeight));await frame();let scroll=window.scrollY;
const mutations=[];const observer=new MutationObserver(r=>mutations.push(...r));observer.observe(container,{childList:true,subtree:true,attributes:true,characterData:true});
window.fixture={async tick(){const start=performance.now();const result=await tick();await lastMount;return {result,ms:performance.now()-start};},result(){return {reads,renders,mutations:mutations.length,sameRow:row===container.querySelector(fuel?'.ft3-activity-entry':'.tl-activity-entry'),sameRoot:rootNode===container.firstElementChild,focus:document.activeElement===button,scroll:window.scrollY,expectedScroll:scroll,rows:container.querySelectorAll(fuel?'.ft3-activity-entry':'.tl-activity-entry').length};},async changed(){events=[...events,{...events.at(-1),...(fuel?{event_id:'changed',message:'Added authoritative event'}:{id:999,message:'Added authoritative event'})}];const r=await tick();await lastMount;await frame();return {result:r,renders,rows:container.querySelectorAll(fuel?'.ft3-activity-entry':'.tl-activity-entry').length,sameRoot:rootNode===container.firstElementChild,focus:document.activeElement===button,scroll:window.scrollY};},async guards(){const before=boardActivityPresentation(tab);fault=new ApiError('Transient outage',503);let transient=false;try{await tick();}catch(e){transient=e.status===503;}fault=null;const kept=before===boardActivityPresentation(tab);blocked=true;const beforeReads={...reads};const blockedResult=await refreshBoardActivityQuietly({tab,resolvedNative:structuredClone(native),isCurrent});const noAudit=fuel?reads.audit===beforeReads.audit:reads.trade===beforeReads.trade;blocked=false;let release;delay=new Promise(r=>{release=r});const stale=refreshBoardActivityQuietly({tab,resolvedNative:structuredClone(native),isCurrent});routeCurrent=false;release();const staleResult=await stale;routeCurrent=true;delay=null;fault=new ApiError('Revoked',403);await tick();await lastMount;await frame();return {transient,kept,blockedResult,noAudit,staleResult,denied:fuel?state.fuelTrackActivity===null:state.tradeLinkActivity===null,visibleRows:container.querySelectorAll(fuel?'.ft3-activity-entry':'.tl-activity-entry').length};},async fuelAccess(){if(!fuel)return null;fault=null;await tick();await lastMount;const before=state.fuelTrackActivity;const beforeAudit=reads.audit;backendFault=new ApiError('Service unavailable',503);let transient=false;try{await tick();}catch(e){transient=e.status===503;}const kept=state.fuelTrackActivity===before&&reads.audit===beforeAudit;backendFault=new ApiError('Backend revoked',403);await tick();await lastMount;const backendDenied=state.fuelTrackBackend===null&&state.fuelTrackActivity===null&&reads.audit===beforeAudit;backendFault=null;await tick();await lastMount;const auditBeforeRole=reads.audit;native.role='User';await tick();await lastMount;const roleDenied=state.fuelTrackActivity===null&&reads.audit===auditBeforeRole;return {transient,kept,backendDenied,roleDenied};}};
`;
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/apsyntra-styles.bundle.css"><div id="app"></div><script type="module" src="/fixture.js"></script>';
const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;if(path==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}if(path==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(fixture);return;}try{const file=resolve(root,'.'+path);if(!file.startsWith(root+sep))throw Error('invalid');const ext=path.split('.').pop();res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2',png:'image/png'})[ext]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});const origin='http://127.0.0.1:'+server.address().port;
 for(const appId of ['tradelink','fueltrack'])for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,colorScheme:theme});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/?app='+appId);await page.waitForFunction(()=>window.fixture!==undefined);await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
  const timings=[];for(let i=0;i<20;i++){const r=await page.evaluate(()=>window.fixture.tick());assert.equal(r.result,true);timings.push(r.ms);}
  const r=await page.evaluate(()=>window.fixture.result());assert.equal(r.renders,0,JSON.stringify(r));assert.equal(r.mutations,0,JSON.stringify(r));assert.equal(r.rows,24);assert.ok(r.sameRoot&&r.sameRow&&r.focus);assert.equal(r.scroll,r.expectedScroll);assert.deepEqual(r.reads,appId==='fueltrack'?{native:20,backend:20,audit:20,trade:0}:{native:0,backend:0,audit:0,trade:20});
  const changed=await page.evaluate(()=>window.fixture.changed());assert.equal(changed.result,true);assert.equal(changed.renders,1);assert.equal(changed.rows,25);assert.ok(changed.sameRoot&&changed.focus);assert.equal(changed.scroll,r.expectedScroll);
  const guards=await page.evaluate(()=>window.fixture.guards());assert.deepEqual(guards,{transient:true,kept:true,blockedResult:null,noAudit:true,staleResult:null,denied:true,visibleRows:0});if(appId==='fueltrack')assert.deepEqual(await page.evaluate(()=>window.fixture.fuelAccess()),{transient:true,kept:true,backendDenied:true,roleDenied:true});assert.deepEqual(errors,[]);
  const p95=timings.sort((a,b)=>a-b)[18];assert.ok(p95<50);console.log('GLOBAL_REFRESH_02I_ACTIVITY_PASS '+JSON.stringify({app:appId,width,theme,cycles:20,mutations:0,renders:0,reads:r.reads,quietTickP95Ms:p95,changed,guards}));await page.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
