/** Staging only: package, start a loopback Workers runtime, verify assets and measure signed flows. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {buildDisposableClockBundle} from './timetracker-disposable-clock-bundle.mjs';
import {overlapClockLogHost,overlapClockLogNative} from './timetracker-clock-log-overlap-trial.mjs';
import {instrumentTimeTrackerLog} from './timetracker-log-timing-probe.mjs';

const origin='http://127.0.0.1:8791';
const prefix='/APSYNTRACRM/';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const median=values=>{
 const sorted=values.slice().sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
};
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^CLOUDFLARE|^WRANGLER|^CF_API/.test(key)));
env.WRANGLER_SEND_METRICS='false';

function processDone(child){
 return new Promise((done,fail)=>{
  child.once('error',fail);
  child.once('exit',(code,signal)=>done({code,signal}));
 });
}
function runNode(root,script,args=[],options={}){
 const child=spawn(process.execPath,[script,...args],{cwd:root,env:{...env,...options},stdio:'inherit'});
 return processDone(child);
}
function secureHtml(html,api){
 const match=html.match(/connect-src ([^;]+);/);
 assert.ok(match,'Fixture entry must retain its connect-src policy');
 return html.replace(/connect-src ([^;]+);/,(_,value)=>
  'connect-src '+value.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'')+' '+api+' '+api.replace(/^http/,'ws')+';');
}
async function ensureFreePort(){
 const socket=createServer();
 await new Promise((ok,no)=>{socket.once('error',no);socket.listen(8791,'127.0.0.1',ok);});
 await new Promise(ok=>socket.close(ok));
}
function relocate(path,root){
 const file=resolve(root,'.'+path);
 assert.ok(file.startsWith(root+sep),'Staging asset path escaped its root');
 return file;
}

export async function verifyStagedStartup({root,api,config,signIn,employee,alternate,workspaceId,attendanceId,standaloneId}){
 assert.equal(process.env.GITHUB_ACTIONS,'true','This stage must use a disposable CI runner');
 assert.equal(new URL(api).hostname,'127.0.0.1','Staging must use loopback Auth');
 await ensureFreePort();
 const dir=await mkdtemp(resolve(tmpdir(),'aps-crm-startup-stage-'));
 const assets=resolve(dir,'assets'),site=resolve(assets,'APSYNTRACRM');
 let worker,stop,stageContext;
 try{
  // Some prebuilt application hosts embed the build-time public config
  // (including Chatroom storage). Build them with the same disposable endpoint
  // as the signed shell, then restore the checkout before continuing.
  const sourceConfig=resolve(root,'frontend/config.js');
  const originalConfig=await readFile(sourceConfig);
  let pack;
  try{
   await writeFile(sourceConfig,config);
   pack=await runNode(root,'scripts/package-cloudflare-assets.mjs');
  }finally{await writeFile(sourceConfig,originalConfig);}
  assert.equal(pack.code,0,'The existing static asset packager failed');
  await cp(resolve(root,'.cloudflare-build'),assets,{recursive:true});
  const configTarget=resolve(site,'frontend/config.js');
  const entry=resolve(site,'index.html');
  const reference=secureHtml(await readFile(entry,'utf8'),api);
  await writeFile(configTarget,config);
  const mediaHost=await readFile(resolve(site,'frontend/apps/Chatroom/ui/generated/chatroom-react-host.js'),'utf8');
  assert.ok(mediaHost.includes(api),'Packaged Chatroom storage must use the disposable endpoint');
  await writeFile(resolve(site,'reference.html'),reference);
  const referenceEntry=resolve(site,'frontend/app.js');
  const referenceProbe=instrumentTimeTrackerLog(await readFile(referenceEntry,'utf8'));
  await writeFile(referenceEntry,referenceProbe);

  const bundled=await buildDisposableClockBundle({
   root,externalConfig:'/APSYNTRACRM/frontend/config.js',
   decorateHost:code=>instrumentTimeTrackerLog(overlapClockLogHost(code)),
   decorateNative:overlapClockLogNative
  });
  const manifest=new Map();
  let configImports=0;
  for(const [path,{body,type}] of bundled.files){
   if(path==='/index.html')continue;
   const destination=relocate(path,site);
   if(type==='text/javascript'){
    const text=String(body);
    if(text.includes('/APSYNTRACRM/frontend/config.js'))configImports++;
    assert.ok(!text.includes(api),'Fixture endpoint must remain external to the startup bundle: '+path);
   }
   await mkdir(dirname(destination),{recursive:true});
   await writeFile(destination,body);
   manifest.set(path.slice(1),digest(body));
  }
  assert.ok(configImports>0,'Candidate must import the deployment-time config separately');
  const sourceVersion=reference.match(/src="\.\/frontend\/app\.js\?([^"]+)"/)?.[1];
  assert.ok(sourceVersion,'The packaged source entry must have a release version');
  const moduleUrl=/src="(\.\/assets\/index-[^"]+\.js)"/;
  assert.equal((bundled.html.match(new RegExp(moduleUrl.source,'g'))||[]).length,1,'One compiled startup entry is required');
  // Preserve the existing release provenance on the actual cache-busted entry.
  const candidate=secureHtml(bundled.html,api).replace(moduleUrl,(_,url)=>
   'src="'+url+'?'+sourceVersion+'-staged-startup"');
  await writeFile(entry,candidate);
  manifest.set('',digest(candidate));
  manifest.set('frontend/config.js',digest(config));
  manifest.set('frontend/app.js',digest(referenceProbe));

  const workersConfig=resolve(dir,'wrangler.json');
  await writeFile(workersConfig,JSON.stringify({
   name:'apsyntracrm-disposable-startup-stage',compatibility_date:'2026-11-03',
   assets:{directory:assets,html_handling:'auto-trailing-slash',not_found_handling:'404-page'}
  }));
  // There is intentionally no account, credential, deploy command or public route.
  worker=spawn('npx',['--yes','wrangler@4.166.0','dev','--local','--ip','127.0.0.1',
   '--port','8791','--config',workersConfig,'--persist-to',resolve(dir,'state')],{cwd:root,env,detached:true,stdio:'inherit'});
  stop=processDone(worker);stop.catch(()=>{});
  let live=false;
  for(let n=0;n<90;n++){
   if(worker.exitCode!==null)throw Error('Disposable Worker exited before readiness');
   try{
    const res=await fetch(origin+prefix,{signal:AbortSignal.timeout(1000)});
    if(res.ok&&digest(await res.text())===manifest.get('')){live=true;break;}
   }catch{/* Worker is still starting. */}
   await delay(1000);
  }
  assert.ok(live,'Disposable Worker did not serve the staged candidate');
  for(const [path,sha] of manifest){
   const result=await fetch(origin+prefix+path,{signal:AbortSignal.timeout(5000)});
   assert.ok(result.ok,'Missing staged asset: '+path);
   assert.equal(digest(new Uint8Array(await result.arrayBuffer())),sha,'Staged asset bytes changed: '+path);
  }
  console.log('TT_STAGING_ASSET_PARITY '+JSON.stringify({assets:manifest.size,externalConfig:true}));

  let appChecks=[],timing=null;
  try{
   const signed=await signIn(employee,undefined,origin,prefix);
   stageContext=signed.context;
   const authorized=async(name,data)=>{
    const response=await signed.context.request.post(api+'/rest/v1/rpc/'+name,{headers:signed.headers,data});
    return {status:response.status(),body:await response.json().catch(()=>null)};
   };
   const [native,bootstrap]=await Promise.all([
    authorized('native_fund_tracker_context',{}),
    authorized('frt_bootstrap',{p_workspace_id:workspaceId})
   ]);
   console.log('TT_STAGING_FRT_SCOPE '+JSON.stringify({native:native.status,bootstrap:bootstrap.status,
    role:bootstrap.body?.membership?.role??null,
    companies:Array.isArray(bootstrap.body?.companies)?bootstrap.body.companies.map(x=>x.code):[],
    code:bootstrap.body?.code??native.body?.code??null}));
   const referenceChecks=await checkSignedApps({page:signed.page,attendanceId,standaloneId,entry:'reference'});
   const candidateChecks=await checkSignedApps({page:signed.page,attendanceId,standaloneId,entry:''});
   appChecks=candidateChecks.map((row,index)=>({...row,referencePassed:referenceChecks[index]?.passed===true,
    passed:row.passed&&referenceChecks[index]?.passed===true}));
  }catch(error){
   appChecks=[{name:'Signed staging launch',passed:false,reason:String(error.message).split('\n')[0].slice(0,180)}];
  }finally{
   await stageContext?.close().catch(()=>{});stageContext=null;
  }
  try{
   const other=await signIn(alternate,undefined,origin,prefix);
   stageContext=other.context;
   timing=await compareClock(other.page,attendanceId);
  }catch(error){
   console.log('TT_STAGING_CLOCK_BLOCKED '+String(error.message).split('\n')[0].slice(0,220));
  }finally{
   await stageContext?.close().catch(()=>{});stageContext=null;
  }
  const checks=await runNode(root,'scripts/run-release-browser-checks.mjs',[origin],
   {CHROME_BIN:process.env.CHROME_BIN||chromium.executablePath()});
  const ready=Boolean(timing&&timing.improvement>=.30&&timing.logAfter<=timing.logBefore&&
   timing.usableLogAfter<=timing.usableLogBefore&&
   appChecks.length===5&&appChecks.every(row=>row.passed)&&checks.code===0);
  console.log('TT_STAGING_GATE '+JSON.stringify({ready,appChecks,timing,releaseBrowserPassed:checks.code===0}));
  if(!ready)process.exitCode=1;
 }finally{
  await stageContext?.close().catch(()=>{});
  if(worker?.pid&&worker.exitCode===null){
   try{process.kill(-worker.pid,'SIGTERM');}catch{/* Already stopped. */}
   await Promise.race([stop?.catch(()=>{}),delay(3500)]);
   if(worker.exitCode===null)try{process.kill(-worker.pid,'SIGKILL');}catch{/* Already stopped. */}
  }
  await rm(dir,{recursive:true,force:true});
 }
}

async function checkSignedApps({page,attendanceId,standaloneId,entry}){
 const cases=[
  ['Standalone Boards','#/boards/'+standaloneId,async p=>{
   await p.getByText('Standalone TimeTracker route control',{exact:true}).first().waitFor();
  }],
  ['Order Intake','#/order-intake/all-orders',async p=>{
   await p.locator('.oi-app').waitFor();
   await p.getByRole('heading',{name:'All Orders',exact:true}).waitFor();
   await p.locator('.oi-count',{hasText:/matching orders|loaded orders/}).waitFor();
  }],
  ['TradeLink','#/tradelink/documents',async p=>{
   await p.locator('.aps-tradelink-app[data-tl-section="documents"]').waitFor();
   await p.locator('#tl-domain-repository-title').waitFor();
  }],
  ['Fund Tracker','#/fund-tracker?company=WAO',async p=>{
   await p.getByText('Fund Tracker',{exact:true}).first().waitFor();
   await p.locator('[data-frt-section="new"]:visible').or(p.getByRole('button',{name:/New Fund Request/i})).first().click();
   await p.locator('[data-frt-wizard-progress]').waitFor();
  }],
  ['TimeTracker saved attendance','#/time-tracker/attendance/'+attendanceId,async p=>{
   await p.locator('[data-tt-log-detail-dialog][data-record-id="'+attendanceId+'"]').waitFor();
  }]
 ];
 const out=[];
 for(const [name,hash,inspect] of cases){
  const errors=[];
  const pageError=error=>errors.push(error.message);
  const missing=response=>{
   if(response.status()>=400&&response.url().startsWith(origin+prefix)&&/\.(?:js|mjs|css|woff2?)(?:\?|$)/.test(response.url()))
    errors.push(new URL(response.url()).pathname+' '+response.status());
  };
  page.on('pageerror',pageError);page.on('response',missing);
  try{
   await page.goto(origin+prefix+entry+'?stage-flow='+randomUUID()+hash,{waitUntil:'domcontentloaded'});
   await inspect(page);
   assert.deepEqual(errors,[]);
   out.push({name,passed:true});
  }catch(error){
   out.push({name,passed:false,reason:String(error.message).split('\n')[0].slice(0,180),errors:errors.slice(0,4)});
  }finally{page.off('pageerror',pageError);page.off('response',missing);}
 }
 console.log('TT_STAGING_SIGNED_APPS '+JSON.stringify({entry:entry||'bundle',results:out}));
 return out;
}

const logReads=Object.freeze({
 directory:'list_module_directory',
 moduleState:'list_module_state',
 latePolicy:'timetracker_late_policy_snapshot',
 shared:'timetracker_shared_read_snapshot',
});
const roundMs=value=>Math.round(value*10)/10;

// Times are read only after the usable row is recorded. The browser's
// navigation time origin aligns the request trace with its DOM marks.
async function signedLogReadTimes(observed,{timeOrigin,click,ready}){
 const snapshotReady=timeOrigin+ready;
 const clickAt=timeOrigin+click;
 const measured={};
 for(const [label,rpc] of Object.entries(logReads)){
  const matches=observed
   .filter(row=>row.name===rpc)
   .map(({request})=>({request,...request.timing()}))
   .filter(row=>Number.isFinite(row.startTime)&&row.startTime>=timeOrigin&&row.startTime<=snapshotReady);
  assert.equal(matches.length,1,'Exactly one signed Log snapshot request before readiness: '+label);
  const row=matches[0];
  const response=await row.request.response();
  const status=response?.status();
  assert.equal(typeof status,'number','Completed signed Log response: '+label);
  // Late policy already falls back when absent in the deployed schema.
  if(label!=='latePolicy')assert.equal(status,200,'Successful signed Log response: '+label);
  assert.ok(Number.isFinite(row.responseEnd)&&row.responseEnd>=0,'Complete signed Log resource timing: '+label);
  const endAt=row.startTime+row.responseEnd;
  measured[label]={
   status,
   elapsed:roundMs(row.responseEnd),
   startedAfterClick:roundMs(row.startTime-clickAt),
   endedAfterClick:roundMs(endAt-clickAt),
   remainingAtClick:roundMs(Math.max(0,endAt-Math.max(clickAt,row.startTime))),
  };
 }
 const latestEnd=Math.max(...Object.values(measured).map(row=>row.endedAfterClick));
 return {measured,afterLastMeasuredRead:roundMs(ready-click-latestEnd)};
}

async function compareClock(page,attendanceId){
 const clock='#/time-tracker/view/clock',log='#/time-tracker/view/log';
 const clockControl=page.locator('.tt-application[data-tt-view="clock"] #tt-clock-form .tt-start-button').first();
 const logRow=page.locator('.tt-application[data-tt-view="log"] [data-record-id="'+attendanceId+'"]').first();
 const clockLink=page.locator('a[href="'+clock+'"]:visible').first();
 const logLink=page.locator('a[href="'+log+'"]:visible').first();
 const pairs=[];
 // Observe first usable DOM in the browser, not test-runner polling latency.
 await page.addInitScript(({attendanceId})=>{
  const clockSelector='.tt-application[data-tt-view="clock"] #tt-clock-form .tt-start-button';
  const logSelector='.tt-application[data-tt-view="log"] [data-record-id="'+attendanceId+'"]';
  const detailSelector=logSelector+'[data-action="tt-log-open-detail"]';
  window.signedStageTiming={clock:null,log:null,click:null,usable:null};
  let prefetch='not-started';
  window.ttStagingLogMark=name=>{
   const s=window.signedStageTiming;
   if(name==='prefetch-start')prefetch='in-flight';
   if(name==='prefetch-ready')prefetch='resolved';
   if(name==='prefetch-rejected')prefetch='rejected';
   if(s.click===null||s.usable!==null)return;
   const at=performance.now();
   if(name==='log-existing-full')Object.assign(s,{source:'existing-full',load:at,read:at,ready:at});
   if(name==='log-load-start')s.load??=at;
   if(name==='log-read-start')s.read??=at;
   if(name==='log-cache-await')s.source='prefetch';
   if(name==='log-fallback')s.source='network';
   if(name==='log-snapshot-ready')s.ready??=at;
   if(name==='log-render-start')s.render??=at;
  };
  const next=()=>{
   const s=window.signedStageTiming;
   if(s.clock===null&&document.querySelector(clockSelector)?.getClientRects().length)
    s.clock=performance.now();
   if(s.click!==null&&s.log===null&&document.querySelector(logSelector)?.getClientRects().length)
    s.log=performance.now()-s.click;
   if(s.click===null||s.render===undefined||s.usable!==null)return;
   const rowControl=document.querySelector(detailSelector);
   if(rowControl?.getClientRects().length&&!rowControl.disabled&&
      rowControl.getAttribute('aria-disabled')!=='true'&&!rowControl.closest('[aria-busy="true"]')&&
      getComputedStyle(rowControl).visibility==='visible')s.usable=performance.now();
  };
  const attach=()=>{
   new MutationObserver(next).observe(document.documentElement,{subtree:true,childList:true,attributes:true});
   next();
  };
  if(document.documentElement)attach();else document.addEventListener('DOMContentLoaded',attach,{once:true});
  document.addEventListener('click',event=>{
   if(event.target.closest?.('a[href="#/time-tracker/view/log"]')){
    Object.assign(window.signedStageTiming,{click:performance.now(),log:null,cacheAtClick:prefetch});
   }
  },true);
 },{attendanceId});
 async function once(path,pairIndex){
  const requests=[],observed=[];
  let phase='entry navigation';
  const capture=request=>{
   const match=new URL(request.url()).pathname.match(/\/rest\/v1\/rpc\/([^/]+)$/);
   if(!match)return;
   const name=match[1];
   if(['native_application_board_context','list_module_directory','list_module_state'].includes(name)&&
      request.postDataJSON()?.p_module_id!=='time-tracker')return;
   requests.push(name);
   if(Object.values(logReads).includes(name))observed.push({name,request});
  };
  page.on('request',capture);
  try{
   await page.goto(origin+prefix+path+'?stage-sample='+randomUUID()+clock,{waitUntil:'domcontentloaded'});
   phase='Clock control';
   await clockControl.waitFor();
   const button=await clockControl.evaluate(el=>({value:el.value,disabled:el.disabled}));
   if(!path)assert.equal(requests.filter(name=>name==='list_module_directory').length,1,
    'Start one signed Log directory lookup before the Clock control is ready');
   phase='Log link';
   await logLink.click();
   phase='Log row';
   await logRow.waitFor();
   phase='DOM timing';
   await page.waitForFunction(()=>Number.isFinite(window.signedStageTiming?.usable));
   const result=await page.evaluate(()=>({...window.signedStageTiming,timeOrigin:performance.timeOrigin}));
   assert.ok(Number.isFinite(result.clock)&&Number.isFinite(result.log));
   if(!path){
    const native=requests.indexOf('native_application_board_context');
    const clock=requests.indexOf('timetracker_clock_snapshot');
    assert.ok(native>=0&&clock>native,'The staged startup must resolve signed access before reading Clock');
    for(const rpc of ['timetracker_auto_clockout_snapshot','timetracker_attendance_capabilities',
      'timetracker_employee_department_for_clock','list_module_state'])
     assert.equal(requests.filter(name=>name===rpc).length,1,'One staged Clock/Log startup read: '+rpc);
   }
   const marks=[result.click,result.load,result.read,result.ready,result.render,result.usable];
   assert.ok(marks.every(Number.isFinite)&&marks.every((value,index)=>index===0||value>=marks[index-1]),
    'Stage diagnostic requires six ordered marks per sample');
   assert.ok(['existing-full','prefetch','network'].includes(result.source),'Unknown Log data path');
   const ms=marks.slice(1).map((value,index)=>value-marks[index]);
   const total=result.usable-result.click;
   assert.ok(Math.abs(ms.reduce((sum,next)=>sum+next,0)-total)<=1,'Log phases must reconcile');
   const phases=Object.fromEntries(['route','beforeRead','snapshot','afterSnapshot','render'].map(
    (name,index)=>[name,Math.round(ms[index]*10)/10]));
   phase='signed RPC timing';
   const reads=await signedLogReadTimes(observed,result);
   const sample={clock:Math.round(result.clock),log:Math.round(result.log),button,
    diagnostic:{usable:Math.round(total),source:result.source,cacheAtClick:result.cacheAtClick,phases,reads}};
   console.log('TT_STAGING_CLOCK_SAMPLE '+JSON.stringify({pair:pairIndex,variant:path||'bundle',...sample}));
   return sample;
  }catch(error){
   const state=await page.evaluate(()=>({
    view:document.querySelector('[data-tt-view]')?.getAttribute('data-tt-view'),
    alertCount:document.querySelectorAll('.tt-native [role="alert"], .tt-application [role="alert"]').length,
    timing:window.signedStageTiming
   })).catch(()=>null);
   console.log('TT_STAGING_CLOCK_SAMPLE_FAILURE '+JSON.stringify({
    pair:pairIndex,variant:path||'bundle',phase,state,requests
   }));
   throw error;
  }finally{page.off('request',capture);}
 }
 await page.goto(origin+prefix+'?stage-prime='+randomUUID()+clock);
 await clockControl.waitFor();
 for(let index=0;index<6;index++){
  const pair={};
  for(const variant of index%2?['bundle','reference']:['reference','bundle']){
   if(await logRow.isVisible()){await clockLink.click();await clockControl.waitFor();}
   pair[variant]=await once(variant==='reference'?'reference':'',index+1);
  }
  assert.deepEqual(pair.bundle.button,pair.reference.button);
  pairs.push(pair);
 }
 const before=median(pairs.map(p=>p.reference.clock)),after=median(pairs.map(p=>p.bundle.clock));
 const logBefore=median(pairs.map(p=>p.reference.log)),logAfter=median(pairs.map(p=>p.bundle.log));
 const diagnostics=Object.fromEntries(['reference','bundle'].map(variant=>[variant,pairs.map(pair=>pair[variant].diagnostic)]));
 console.log('TT_STAGING_LOG_PHASES '+JSON.stringify(diagnostics));
 const usableLogBefore=median(pairs.map(p=>p.reference.diagnostic.usable));
 const usableLogAfter=median(pairs.map(p=>p.bundle.diagnostic.usable));
 const report={before,after,logBefore,logAfter,usableLogBefore,usableLogAfter,improvement:1-after/before,
  pairs:pairs.map(p=>[p.reference.clock,p.bundle.clock,p.reference.log,p.bundle.log])};
 console.log('TT_STAGING_CLOCK_PAIRED '+JSON.stringify(report));
 return report;
}
