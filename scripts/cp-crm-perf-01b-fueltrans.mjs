/** Signed FuelTrans navigation benchmark; only the mounted tab's own presence lifecycle may write. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {summarizeRows} from './lib/crm-performance-baseline.mjs';

export function classifyFuelTransRead(url){
 const parsed=new URL(url);
 const path=parsed.pathname.replace(/^\/rest\/v1/,'');
 if(path==='/fueltrans_tickets')return parsed.searchParams.get('select')==='id'&&
  parsed.searchParams.get('limit')==='1'?'ticket-count':'ticket-list';
 return path==='/fueltrans_memberships'?'membership':null;
}
// CP-FT-UI-28 intentionally verifies only the signed actor's own active role
// at most once per 20 seconds on navigation. Preserve that functionality and
// count it explicitly; broad or repeated membership reads still fail.
export const OWN_ROLE_CHECK_INTERVAL_MS=20000;
export function isFuelTransOwnRoleRead(url,method,{workspaceId,userId}={}){
 const parsed=new URL(url);
 const path=parsed.pathname.replace(/^\/rest\/v1(?=\/)/,'');
 const q=parsed.searchParams;
 return method==='GET'&&path==='/fueltrans_memberships'&&
  typeof workspaceId==='string'&&typeof userId==='string'&&
  [...q].length===6&&q.get('select')==='workspace_id,user_id,role,client_code,enabled,status,display_name,email'&&
  q.get('workspace_id')==='eq.'+workspaceId&&q.get('user_id')==='eq.'+userId&&
  q.get('enabled')==='eq.true'&&q.get('status')==='eq.active'&&q.get('limit')==='1';
}
export function assertFuelTransMembershipReadBudget(reads,elapsedMs){
 const checks=reads.filter(row=>row.operation==='membership');
 assert.ok(checks.every(row=>row.ownRoleRead===true),'Unexpected broad or unscoped membership read');
 assert.ok(checks.length<=Math.floor(elapsedMs/OWN_ROLE_CHECK_INTERVAL_MS)+1,
  'Repeated own-role reads exceeded the 20-second reconciliation budget');
 return checks.length;
}
export function isFuelTransBadgeCountRead(url){
 const parsed=new URL(url);
 const path=parsed.pathname.replace(/^\/rest\/v1/,'');
 return path==='/fueltrans_tickets'&&
  parsed.searchParams.get('select')==='id'&&
  parsed.searchParams.get('limit')==='1'&&
  parsed.searchParams.get('status')?.startsWith('in.')===true;
}
// The isolated router removes /rest/v1 before forwarding to PostgREST.
// Playwright can report either URL for a routed request/response.
export function isFuelTransPresenceWrite(url,method){
 const path=new URL(url).pathname.replace(/^\/rest\/v1(?=\/)/,'');
 return path==='/fueltrans_sessions'&&(method==='POST'||method==='PATCH');
}
// Only the signed tab's own session lifecycle is allowed in the benchmark.
export function createPresenceWriteGuard({workspaceId,userId}){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 let sessionId=null;
 return ({url,method,body})=>{
  const parsed=new URL(url);
  if(parsed.pathname!=='/rest/v1/fueltrans_sessions'||!body||typeof body!=='object'||Array.isArray(body))return false;
  const keys=Object.keys(body).sort().join(',');
  if(method==='POST'){
   if(sessionId||parsed.search||keys!=='session_id,user_id,workspace_id'||body.workspace_id!==workspaceId||body.user_id!==userId||!uuid.test(String(body.session_id)))return false;
   sessionId=body.session_id;
   return true;
  }
  if(method!=='PATCH'||!sessionId||[...parsed.searchParams].length!==3||
   parsed.searchParams.get('workspace_id')!=='eq.'+workspaceId||
   parsed.searchParams.get('user_id')!=='eq.'+userId||
   parsed.searchParams.get('session_id')!=='eq.'+sessionId)return false;
  if(keys!=='last_activity'&&keys!=='last_activity,terminated_at')return false;
  return typeof body.last_activity==='string'&&Number.isFinite(Date.parse(body.last_activity))&&
   (keys==='last_activity'||body.terminated_at===body.last_activity);
 };
}
export function createReadObserver(scope={}){
 const pending=new Set(),rows=[],requestSamples=new WeakMap();
 return {blockedWrites:0,presenceFailures:0,attach(page){
  page.on('request',request=>{
   const operation=classifyFuelTransRead(request.url());
   if(operation){const sample={operation,start:performance.now(),status:null,bytes:null,ms:null,ownRoleRead:operation==='membership'&&isFuelTransOwnRoleRead(request.url(),request.method(),scope)};
    pending.add(sample);requestSamples.set(request,sample);}
  });
  page.on('response',response=>{
    if(isFuelTransPresenceWrite(response.url(),response.request().method())&&!response.ok())this.presenceFailures++;
   const sample=requestSamples.get(response.request());
   if(sample)sample.status=response.status();
  });
  page.on('requestfinished',request=>{
   const sample=requestSamples.get(request);
   if(!sample)return;
   sample.ms=performance.now()-sample.start;
   void request.sizes().then(sizes=>{sample.bytes=sizes.responseBodySize;},()=>{sample.bytes=null;})
    .finally(()=>{pending.delete(sample);rows.push(sample);});
  });
  page.on('requestfailed',request=>{
   if(isFuelTransPresenceWrite(request.url(),request.method()))this.presenceFailures++;
   const sample=requestSamples.get(request);
   if(sample){sample.ms=performance.now()-sample.start;pending.delete(sample);rows.push(sample);}
  });
 },async drain(){
  const end=performance.now()+10000;
  while(pending.size&&performance.now()<end)await new Promise(done=>setTimeout(done,10));
  assert.equal(pending.size,0,'Signed requests must settle');
  const result=rows.splice(0);
  assert.ok(result.every(x=>x.status>=200&&x.status<300&&Number.isFinite(x.bytes)&&x.bytes>=0),
   'Signed reads must succeed and have observed response sizes');
  return result;
 }};
}
export async function runFuelTransPerformance({openActor,actor,workspaceId}){
 const report={checkpoint:'CP-CRM-PERF-01B',commit:process.env.GITHUB_SHA||'not-recorded',
  application:'fueltrans',scope:'signed native application, emulated CRM host',profiles:{},
  limitations:['Real PostgREST signed reads; existing host handshake and optional services emulated.',
   'Thirty warm navigation cycles per viewport; not full CRM startup.',
   'Automatic refresh disabled only inside the disposable browser to isolate navigation; the intentional signed own-role reconciliation remains enabled and separately counted.',
   'Response body sizes from Chromium request accounting; not network wire totals.',
    'Only signed tab-owned session lifecycle writes are permitted; presence traffic is excluded from ticket-read metrics.']};
 const twoFrames=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 for(const [name,viewport] of [['desktop',{width:1440,height:900}],['mobile-viewport',{width:390,height:844}]]){
  const observe=createReadObserver({workspaceId,userId:actor.id});
  const {page,pick,ensureNavigationVisible}=await openActor(actor,'dashboard',{viewport,observe});
  try{
   await page.bringToFront();await pick('.ft-dashboard-grid').waitFor();
   await pick('#auto-refresh25').selectOption('0');await observe.drain();
   const samples={dashboard:[],tickets:[]},profileReads=[];const profileStart=performance.now();
   for(let i=0;i<30;i++)for(const destination of ['tickets','dashboard']){
    const start=performance.now();
    const badgeRead=page.waitForResponse(response=>isFuelTransBadgeCountRead(response.url()),{timeout:10000});
    await ensureNavigationVisible();
    await pick('.ft-navigation a[href$="/'+destination+'"]').click({timeout:10000});
    await pick(destination==='dashboard'?'.ft-dashboard-grid':'.ft-list-page.ft-queue-page').waitFor({timeout:15000});
    await twoFrames(page);
    const badgeResponse=await badgeRead;
    assert.equal(badgeResponse.ok(),true,'Sidebar badge count read must succeed');
    const readyMs=performance.now()-start;
    const reads=await observe.drain();
    const counts=reads.filter(row=>row.operation==='ticket-count').length;
    const lists=reads.filter(row=>row.operation==='ticket-list').length;
    // Dashboard: six KPI counts + sidebar badge total. Ticket queue: inactive-tab total + sidebar badge total.
    const expectedCountRequests=destination==='dashboard'?7:2;
    assert.equal(counts,expectedCountRequests,'Signed application count-read contract changed');
    assert.equal(lists,1,'Expected exactly one list request');
    const roleChecks=assertFuelTransMembershipReadBudget(reads,readyMs);
    assert.ok(roleChecks<=1,'At most one due own-role check per navigation');
    assert.equal(reads.length,counts+lists+roleChecks,'Unexpected repeated read');
    profileReads.push(...reads);
    samples[destination].push({readyMs,requests:reads.length,countRequests:counts,navigationRequests:counts+lists,roleCheckRequests:roleChecks,
     responseBytes:reads.reduce((n,row)=>n+row.bytes,0),
     maxReadMs:Math.max(...reads.map(row=>row.ms))});
   }
   const roleCheckTotal=assertFuelTransMembershipReadBudget(profileReads,performance.now()-profileStart);
   assert.equal(observe.blockedWrites,0,'No writes outside the tab-owned presence lifecycle');
   assert.equal(observe.presenceFailures,0,'Signed presence writes must succeed');
   report.profiles[name]=Object.fromEntries(Object.entries(samples).map(([view,rows])=>[
    view,summarizeRows(rows,['readyMs','requests','countRequests','navigationRequests','roleCheckRequests','responseBytes','maxReadMs'])
   ]));
   console.log('CP_CRM_PERF_01B_FUELTRANS_PROFILE '+JSON.stringify({name,roleCheckTotal,results:report.profiles[name]}));
  }finally{await page.close();}
 }
 mkdirSync('artifacts',{recursive:true});
 writeFileSync('artifacts/crm-perf-01b-fueltrans.json',JSON.stringify(report,null,2)+'\n');
 console.log('CP_CRM_PERF_01B_FUELTRANS_BROWSER_PASS '+JSON.stringify({profiles:2,cycles:60,transitions:120}));
}
