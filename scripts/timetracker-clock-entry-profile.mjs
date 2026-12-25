/** Read-only paired route timings collected inside the disposable signed browser. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';

const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
const elapsed=start=>Math.round(performance.now()-start);

export async function profileSignedClock({page,origin,api,home,attendanceId,noLegacy,compare=false,compareBundle=false,compareBundleOnly=false}){
 const clock=home+'/view/clock',log=home+'/view/log';
 const clockView=page.locator('.tt-application[data-tt-view="clock"] .tt-clock-stage');
 const readyLog=page.locator('.tt-application[data-tt-view="log"] [data-record-id="'+attendanceId+'"]').first();
 const clockLink=page.locator('a[href="'+clock+'"]:visible').first();
 const logLink=page.locator('a[href="'+log+'"]:visible').first();
 let trace=null,floor=0;
 const apiRoute=api+'/**';
 async function pacedRead(route){
  const path=new URL(route.request().url()).pathname;
  if(!floor||!/^\/(?:rest\/v1\/rpc\/|auth\/v1\/user$)/.test(path))return route.fallback();
  const started=performance.now();
  const response=await route.fetch({timeout:10000});
  const remaining=floor-elapsed(started);
  if(remaining>0)await delay(remaining);
  await route.fulfill({response});
 }
 const pending=new WeakMap();
 function request(req){
  if(!trace)return;
  const url=new URL(req.url());
  if(url.origin!==api||!/^\/(?:rest\/v1\/rpc\/|auth\/v1\/)/.test(url.pathname))return;
  const event={name:url.pathname.split('/').at(-1),fromMs:elapsed(trace.start),toMs:null};
  trace.reads.push(event);
  pending.set(req,{event,start:trace.start});
 }
 function finish(req){
  const entry=pending.get(req);
  if(entry)entry.event.toMs=elapsed(entry.start);
 }
 async function measure(hash,variant='after'){
  trace={start:performance.now(),reads:[]};
  await page.goto(origin+'/?clock-profile='+randomUUID()+'&clock-variant='+variant+hash,{waitUntil:'domcontentloaded'});
  await clockView.waitFor();
  await clockView.locator('#tt-clock-form .tt-start-button').first().waitFor();
  const clockMs=elapsed(trace.start);
  const control=await clockView.locator('#tt-clock-form .tt-start-button').first().evaluate(button=>({
   value:button.value,disabled:button.disabled,department:document.querySelector('.tt-employee-department strong')?.textContent
  }));
  const clockReads=trace.reads.map(read=>({...read}));
  const start=performance.now();
  await logLink.click();
  await readyLog.waitFor();
  const logMs=elapsed(start);
  const row=await readyLog.getAttribute('data-record-id');
  const logReads=trace.reads.slice(clockReads.length).map(read=>({...read}));
  await noLegacy(page);
  const {startup,assets}=await page.evaluate(()=>{
   const entries=performance.getEntriesByType('resource').filter(r=>{
    const url=new URL(r.name);return url.origin===location.origin&&/\.(?:js|css)$/.test(url.pathname);
   });
   return {startup:globalThis.clockStartupSample?.(),assets:{requests:entries.length,
    bytes:entries.reduce((sum,r)=>sum+r.encodedBodySize,0)}};
  });
  assert.ok(startup?.phases?.some(step=>step.phase==='authorized-route'));
  trace=null;
  return {clockMs,logMs,clockReads,logReads,startup,assets,control,row};
 }
 // Begin after the signed OT → Log fixture, so saved preference is Log.
 page.on('request',request);page.on('requestfinished',finish);page.on('requestfailed',finish);
 try{
  if(compare){
   if(!compareBundleOnly){
   await page.route(apiRoute,pacedRead);
   const results=[];
   for(const latency of [0,125]){
    floor=latency;
    const paired={rememberedClock:[],clockBookmarkAfterLog:[]};
    for(let i=0;i<3;i++){
     for(const variant of i%2?['after','before']:['before','after']){
      await readyLog.waitFor();
      const bookmark=await measure(clock,variant);
      paired.clockBookmarkAfterLog[i]??={};
      paired.clockBookmarkAfterLog[i][variant]=bookmark;
      await clockLink.click();
      await clockView.waitFor();
      const remembered=await measure(home,variant);
      paired.rememberedClock[i]??={};
      paired.rememberedClock[i][variant]=remembered;
     }
    }
    const cohorts=Object.fromEntries(Object.entries(paired).map(([key,pairs])=>{
     for(const {before,after} of pairs){
      assert.deepEqual(after.control,before.control,'Clock controls must retain their signed capability and context');
      assert.equal(after.row,before.row,'The same signed Log row must remain visible');
     }
     const clockBefore=median(pairs.map(p=>p.before.clockMs)),clockAfter=median(pairs.map(p=>p.after.clockMs));
     const logBefore=median(pairs.map(p=>p.before.logMs)),logAfter=median(pairs.map(p=>p.after.logMs));
     return [key,{clockBefore,clockAfter,logBefore,logAfter,improvement:1-clockAfter/clockBefore,
      pairs:pairs.map(p=>[p.before.clockMs,p.after.clockMs,p.before.logMs,p.after.logMs]),
      startupEntry:median(pairs.map(p=>p.before.startup.entryFromNavigationMs)),assets:pairs[0].before.assets}];
    }));
    results.push({latency,cohorts});
   }
   console.log('TT_CLOCK_ENTRY_PAIRED '+JSON.stringify(results));
   const controlled=results.find(result=>result.latency===125).cohorts;
   const normal=results.find(result=>result.latency===0).cohorts;
   const logParity=[...Object.values(normal),...Object.values(controlled)].every(c=>
    c.logAfter<=c.logBefore+Math.max(50,c.logBefore*.10));
   console.log('TT_CLOCK_ENTRY_RELEASE_GATE '+JSON.stringify({
    ready:normal.rememberedClock.improvement>=.30&&logParity,logParity,
    requiredClockImprovement:.30,trialOnly:true
   }));
   }
   if(compareBundle){
    floor=0;
    const pairs=[];
    for(let index=0;index<3;index++){
     const pair={};
     for(const variant of index%2?['bundle','before']:['before','bundle']){
      await readyLog.waitFor();
      await clockLink.click();
      await clockView.waitFor();
      pair[variant]=await measure(home,variant);
     }
     assert.deepEqual(pair.bundle.control,pair.before.control,'Bundling must preserve the existing signed Clock controls');
     assert.equal(pair.bundle.row,pair.before.row,'Bundling must retain the signed attendance row in Log');
     pairs.push(pair);
    }
    const before=median(pairs.map(p=>p.before.clockMs)),after=median(pairs.map(p=>p.bundle.clockMs));
    const logBefore=median(pairs.map(p=>p.before.logMs)),logAfter=median(pairs.map(p=>p.bundle.logMs));
    console.log('TT_CLOCK_ASSET_PAIRED '+JSON.stringify({before,after,logBefore,logAfter,gain:1-after/before,logPreserved:logAfter<=logBefore+Math.max(35,logBefore*.10),
     pairs:pairs.map(p=>[p.before.clockMs,p.bundle.clockMs,p.before.logMs,p.bundle.logMs]),
     beforeAssets:pairs[0].before.assets,afterAssets:pairs[0].bundle.assets}));
   }
   return;
  }
  const samples={rememberedClock:[],clockBookmarkAfterLog:[]};
  for(let i=0;i<3;i++){
   await readyLog.waitFor();
   samples.clockBookmarkAfterLog.push(await measure(clock));
   await clockLink.click();
   await clockView.waitFor();
   samples.rememberedClock.push(await measure(home));
  }
  const summary=Object.fromEntries(Object.entries(samples).map(([cohort,rows])=>[
   cohort,{clockMedian:median(rows.map(row=>row.clockMs)),logMedian:median(rows.map(row=>row.logMs)),samples:rows}
  ]));
  console.log('TT_CLOCK_ENTRY_PROFILE '+JSON.stringify(summary));
 }finally{
  floor=0;
  if(compare&&!compareBundleOnly)await page.unrouteAll({behavior:'wait'});
  page.off('request',request);page.off('requestfinished',finish);page.off('requestfailed',finish);
 }
}
