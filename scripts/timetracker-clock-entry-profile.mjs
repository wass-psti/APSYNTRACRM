/** Read-only paired route timings collected inside the disposable signed browser. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
const elapsed=start=>Math.round(performance.now()-start);

export async function profileSignedClock({page,origin,api,home,attendanceId,noLegacy}){
 const clock=home+'/view/clock',log=home+'/view/log';
 const clockView=page.locator('.tt-application[data-tt-view="clock"] .tt-clock-stage');
 const readyLog=page.locator('.tt-application[data-tt-view="log"] [data-record-id="'+attendanceId+'"]').first();
 const clockLink=page.locator('a[href="'+clock+'"]:visible').first();
 const logLink=page.locator('a[href="'+log+'"]:visible').first();
 let trace=null;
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
 async function measure(hash){
  trace={start:performance.now(),reads:[]};
  await page.goto(origin+'/?clock-profile='+randomUUID()+hash,{waitUntil:'domcontentloaded'});
  await clockView.waitFor();
  const clockMs=elapsed(trace.start);
  const clockReads=trace.reads.map(read=>({...read}));
  const start=performance.now();
  await logLink.click();
  await readyLog.waitFor();
  const logMs=elapsed(start);
  await noLegacy(page);
  const startup=await page.evaluate(()=>globalThis.clockStartupSample?.());
  assert.ok(startup?.phases?.some(step=>step.phase==='authorized-route'));
  trace=null;
  return {clockMs,logMs,clockReads,startup};
 }
 // Begin after the signed OT → Log fixture, so saved preference is Log.
 page.on('request',request);page.on('requestfinished',finish);page.on('requestfailed',finish);
 try{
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
  page.off('request',request);page.off('requestfinished',finish);page.off('requestfailed',finish);
 }
}
