/** Paired browser benchmark against a loopback-only signed PostgREST fixture. */
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {createServer as createVite} from 'vite';
import {savedRecordFixture,checkSavedRecordPerformance} from './order-intake-saved-record-performance.mjs';

const port=Number(process.argv[2]);
assert.ok(Number.isInteger(port)&&port>1024&&port<=65535);
const key=process.env.OI_FIXTURE_JWT_SECRET;
assert.match(key??'',/^[a-f0-9]{96}$/);
assert.match(process.env.OI_OVERVIEW_FIXTURE??'',/^oi-history-\d+$/);
const workspace='00000000-0000-4000-8000-000000000001';
const actor='10000000-0000-4000-8000-000000000001';
const endpoint='http://127.0.0.1:'+port;
const registry='/rest/v1/order_intake_operational_registry';
function fixtureToken(sub) {
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const payload=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub,role:'authenticated',exp:Math.floor(Date.now()/1000)+300});
 return payload+'.'+createHmac('sha256',key).update(payload).digest('base64url');
}
const token=fixtureToken(actor);
async function read(path,search,credential=token,prefer=null) {
 return fetch(endpoint+path.replace('/rest/v1','')+search,{
  headers:{...(credential?{Authorization:'Bearer '+credential}:{}),...(prefer?{Prefer:prefer}:{})},signal:AbortSignal.timeout(5000),
 });
}
for(let attempt=0;attempt<30;attempt++){
 try{const health=await fetch(endpoint+'/',{signal:AbortSignal.timeout(1500)});if(health.ok)break;}
 catch{/* Disposable API startup. */}
 await delay(500);
}
// Test the same view and existing row policies, not a mock allowed/denied flag.
const scope='?workspace_id=eq.'+workspace+'&limit=1';
assert.equal((await read(registry,scope,null)).ok,false);
const unrelated=await read(registry,scope,fixtureToken('10000000-0000-4000-8000-000000000002'));
assert.ok(unrelated.ok);
assert.deepEqual(await unrelated.json(),[]);
const visible=await read(registry,scope);
assert.ok(visible.ok);
assert.equal((await visible.json()).length,1);

const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div class="shell"><main class="main aps-order-intake-shell aps-app-reference"><div id="host" class="main-content"></div></main></div><script type="module">
import {OrderIntakeOperationalClient} from '/frontend/order-intake-operational-client.js';
import {createOrderIntakeReadState} from '/frontend/order-intake-read-state.js';
import {readOrderIntakeOverview} from '/frontend/order-intake-overview-read.js';
import {createOrderIntakeListState,readAllMatchingOrderIntakeRows} from '/frontend/order-intake-list-page.js';
import {filterOrderIntakeRows} from '/frontend/order-intake-read-state.js';
import {orderExportCsv} from '/frontend/order-intake-search.js';
import {projectOrderIntakeRegistry} from '/frontend/apps/OrderIntake/registry-model.js';
import {parseOrderIntakeRoute} from '/frontend/order-intake-route.js';
import {renderOrderIntake} from '/frontend/order-intake-ui.js';
const host=document.querySelector('#host');
const auth={isSignedIn:true,userId:${JSON.stringify(actor)},authorized:async (path,options={})=>{
 const result=await fetch(path,options.exactCount?{headers:{Prefer:'count=exact'}}:{});
 if(!result.ok)throw Object.assign(Error('Signed fixture read failed'),{status:result.status});
 const data=await result.json();
 return options.exactCount?{data,contentRange:result.headers.get('Content-Range')}:data;
}};
const client=new OrderIntakeOperationalClient({auth,api:{},workspaceId:${JSON.stringify(workspace)}});
window.runOverview=async(mode,hash)=>{
 const route=parseOrderIntakeRoute(hash);
 const begin=performance.now();
 const state=createOrderIntakeReadState({clientFor:()=>client,isCurrent:()=>true,onChange:()=>{},
  ...(mode==='candidate'?{completeRead:(c,current)=>readOrderIntakeOverview(c,route,current)}:{})});
 await state.open('fixture',true);
 const snapshot=state.read('fixture');
 if(!snapshot||snapshot.error||snapshot.busy||snapshot.hasMore)throw Error(snapshot?.error||'Dashboard not complete');
 const model=projectOrderIntakeRegistry({route,snapshot});
 host.innerHTML=renderOrderIntake({route,snapshot});
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const elapsed=performance.now()-begin;
 return {elapsed,loaded:snapshot.rows.length,totals:model.dashboard,visible:model.visibleRows,
  panels:host.querySelectorAll('.oi-metric-card').length,overflow:document.documentElement.scrollWidth>innerWidth+1};
};
window.runAllOrders=async(mode,hash,requestedPage=0)=>{
 const route=parseOrderIntakeRoute(hash);
 const scope='fixture',begin=performance.now();
 const tableState={page:requestedPage,selected:new Set(),results:[],busy:false};
 const baseline=createOrderIntakeReadState({clientFor:()=>client,isCurrent:()=>true,onChange:()=>{}});
 const reader=mode==='candidate'?createOrderIntakeListState({clientFor:()=>client,routeFor:()=>route,
  pageFor:()=>tableState.page,setPage:page=>{tableState.page=page;},
  isCurrent:()=>true,onChange:()=>{},fallback:baseline}):baseline;
 await reader.open(scope,true);
 const snapshot=reader.read(scope);
 if(!snapshot||snapshot.error||snapshot.busy||snapshot.hasMore)throw Error(snapshot?.error||'All Orders not complete');
 const model=projectOrderIntakeRegistry({route,snapshot,tableState});
 host.innerHTML=renderOrderIntake({route,snapshot,tableState});
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 return {elapsed:performance.now()-begin,paged:Boolean(snapshot.pageData),
  page:model.page,options:[...host.querySelectorAll('select')].map(el=>[el.name,[...el.options].map(o=>o.value)]),
  overflow:document.documentElement.scrollWidth>innerWidth+1};
};
window.runMatchingActions=async hash=>{
 const route=parseOrderIntakeRoute(hash);
 const baseline=createOrderIntakeReadState({clientFor:()=>client,isCurrent:()=>true,onChange:()=>{}});
 await baseline.open('fixture',true);
 const original=filterOrderIntakeRows(baseline.read('fixture').rows,route.filters);
 const current=await readAllMatchingOrderIntakeRows(client,route,()=>true);
 const selected=new Set();
 for(const row of current)selected.add(row.id);
 return {matching:original.length,selection:original.every(row=>selected.has(row.id))&&selected.size===original.length,
  csv:orderExportCsv(original)===orderExportCsv(current)};
};
</script></body></html>`;
// This fixture imports native modules directly; don't scan unrelated application entrypoints.
const vite=await createVite({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false},appType:'custom'});
const savedHtml=savedRecordFixture({actor,workspace});
const server=createServer((req,res)=>{
 if(req.url?.startsWith('/__saved?')){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(savedHtml);return;}
 if(req.url==='/__overview'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end(html);return;}
 vite.middlewares(req,res,()=>{res.writeHead(404);res.end();});
});
let browser;
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const pageErrors=[];
 let requests=[],paceMs=0;
 page.on('pageerror',error=>pageErrors.push(error.message));
 const startupFailures=[];
 page.on('requestfailed',req=>startupFailures.push({path:new URL(req.url()).pathname,error:req.failure()?.errorText}));
 page.on('response',res=>{if(res.status()>=400)startupFailures.push({path:new URL(res.url()).pathname,status:res.status()});});
 await page.route('**'+registry+'?*',async route=>{
  const url=new URL(route.request().url());
  const start=performance.now();
  try{
   const answer=await read(url.pathname,url.search,token,route.request().headers().prefer);
   const text=await answer.text();
   const remaining=paceMs-(performance.now()-start);
   if(remaining>0)await delay(remaining);
   requests.push({projection:url.searchParams.has('select'),rows:JSON.parse(text).length,bytes:Buffer.byteLength(text)});
   const range=answer.headers.get('Content-Range');
   await route.fulfill({status:answer.status,body:text,contentType:'application/json',
    headers:range?{'Content-Range':range}:{}});
  }catch{await route.fulfill({status:502,json:{error:'Signed fixture request failed'}});}
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/__overview',{waitUntil:'load'});
 try{await page.waitForFunction(()=>typeof window.runOverview==='function');}
 catch(error){throw new Error('Overview fixture module startup failed: '+JSON.stringify({pageErrors,startupFailures}),{cause:error});}
 async function run(mode,hash='#/order-intake'){
  requests=[];
  const result=await page.evaluate(({mode,hash})=>window.runOverview(mode,hash),{mode,hash});
  return {result,requests:requests.slice()};
 }
 function compare(before,after) {
  for(const key of ['loaded','totals','visible','panels','overflow']){
   assert.deepEqual(after.result[key],before.result[key],'Overview parity: '+key);
  }
  assert.equal(after.result.panels,4);
  assert.equal(after.result.overflow,false);
  assert.equal(after.requests.filter(r=>!r.projection).length,1);
  assert.ok(after.requests.filter(r=>!r.projection).every(r=>r.rows<=10));
 }
 const warmBaseline=await run('baseline'),warmCandidate=await run('candidate');
 compare(warmBaseline,warmCandidate);
 assert.ok(warmBaseline.result.loaded>=900);
 const filtered='#/order-intake?year=2026&company=Fixture';
 compare(await run('baseline',filtered),await run('candidate',filtered));
 await page.setViewportSize({width:390,height:840});
 compare(await run('baseline'),await run('candidate'));
 await page.setViewportSize({width:1440,height:900});

 // A disclosed 100ms floor models a remote browser hop; both revisions get
 // identical pacing, the same database, session, viewport and warmed assets.
 // The unpaced runs below are retained separately, not sold as live metrics.
 const measurements=[];
 for(const floor of [0,100]){
  paceMs=floor;
  const pairs=[];
  for(let i=0;i<3;i++){
   let before,after;
   if(i%2){after=await run('candidate');before=await run('baseline');}
   else{before=await run('baseline');after=await run('candidate');}
   compare(before,after);
   pairs.push({
    baselineMs:Math.round(before.result.elapsed),candidateMs:Math.round(after.result.elapsed),
    baselineReads:before.requests.length,candidateReads:after.requests.length,
    baselineBytes:before.requests.reduce((sum,row)=>sum+row.bytes,0),
    candidateBytes:after.requests.reduce((sum,row)=>sum+row.bytes,0),
   });
  }
  const median=xs=>xs.slice().sort((a,b)=>a-b)[1];
  const baseline=median(pairs.map(p=>p.baselineMs));
  const candidate=median(pairs.map(p=>p.candidateMs));
  measurements.push({floor,pairs,medianSaving:1-candidate/baseline});
 }
 assert.deepEqual(pageErrors,[]);
 console.log('OI_OVERVIEW_SIGNED_PAIRS '+JSON.stringify(measurements));
 assert.ok(measurements[1].medianSaving>=.40,'Signed paced benchmark missed the 40% median target');

 async function runList(mode,hash='#/order-intake/all-orders',pageIndex=0){
  requests=[];
  const result=await page.evaluate(({mode,hash,pageIndex})=>window.runAllOrders(mode,hash,pageIndex),{mode,hash,pageIndex});
  return {result,requests:requests.slice()};
 }
 function compareList(before,after) {
  assert.equal(after.result.paged,true);
  assert.deepEqual(after.result.page,before.result.page);
  assert.deepEqual(after.result.options,before.result.options);
  const full=after.requests.filter(r=>!r.projection);
  assert.equal(full.length,1);
  assert.ok(full[0].rows<=50);
 }
 const allOrders='#/order-intake/all-orders';
 // Release proof includes first, middle, last and empty pages, one combined
 // structured filter and on-demand matching counts/CSV across the full scope.
 paceMs=0;
 for(const [hash,index] of [[allOrders,1],[allOrders,18],
   [allOrders+'?year=2026&company=Fixture',0],[allOrders+'?company=Unavailable%20Company',0]]){
  compareList(await runList('baseline',hash,index),await runList('candidate',hash,index));
 }
 const matching=await page.evaluate(hash=>window.runMatchingActions(hash),allOrders);
 assert.ok(matching.matching>=900&&matching.selection&&matching.csv);
 await page.setViewportSize({width:390,height:840});
 compareList(await runList('baseline'),await runList('candidate'));
 await page.setViewportSize({width:1440,height:900});
 const listMeasurements=[];
 for(const floor of [0,100]){
  paceMs=floor;
  const pairs=[];
  for(let i=0;i<3;i++){
   let before,after;
   if(i%2){after=await runList('candidate');before=await runList('baseline');}
   else{before=await runList('baseline');after=await runList('candidate');}
   compareList(before,after);
   pairs.push({
    baselineMs:Math.round(before.result.elapsed),candidateMs:Math.round(after.result.elapsed),
    baselineReads:before.requests.length,candidateReads:after.requests.length,
    baselineBytes:before.requests.reduce((sum,row)=>sum+row.bytes,0),
    candidateBytes:after.requests.reduce((sum,row)=>sum+row.bytes,0),
   });
  }
  const median=xs=>xs.slice().sort((a,b)=>a-b)[1];
  listMeasurements.push({floor,pairs,medianSaving:1-median(pairs.map(p=>p.candidateMs))/median(pairs.map(p=>p.baselineMs))});
 }
 assert.deepEqual(pageErrors,[]);
 console.log('OI_ALL_ORDERS_SIGNED_PAIRS '+JSON.stringify(listMeasurements));
 assert.ok(listMeasurements[1].medianSaving>=.40,'Signed All Orders benchmark missed the 40% median target');
 const findRecord=async po=>{
  const response=await read(registry,scope+'&po_number=eq.'+po+'&select=id,po_number');
  assert.ok(response.ok);const data=await response.json();assert.equal(data.length,1);return data[0];
 };
 const [native,legacy]=await Promise.all([findRecord('NATIVE-TEST'),findRecord('TEST-1')]);
 const deniedToken=fixtureToken('10000000-0000-4000-8000-000000000003');
 let savedRequests=[],savedFloor=0,savedDenied=false;
 await page.unroute('**'+registry+'?*');
 await page.route('**/rest/v1/**',async route=>{
  const request=route.request(),url=new URL(request.url()),started=performance.now();
  savedRequests.push({path:url.pathname,id:url.searchParams.get('id')?.replace(/^eq\./,'')??null});
  try{
   const headers={Authorization:'Bearer '+(savedDenied?deniedToken:token)};
   for(const name of ['prefer','content-type']){
    if(request.headers()[name])headers[name]=request.headers()[name];
   }
   const answer=await fetch(endpoint+url.pathname.replace('/rest/v1','')+url.search,{
    method:request.method(),body:request.postData()??undefined,headers,signal:AbortSignal.timeout(5000)
   });
   const body=await answer.text(),remaining=savedFloor-(performance.now()-started);
   if(remaining>0)await delay(remaining);
   const range=answer.headers.get('Content-Range');
   await route.fulfill({status:answer.status,body,contentType:'application/json',
    headers:range?{'Content-Range':range}:{}});
  }catch{await route.fulfill({status:502,json:{error:'Signed fixture request failed'}});}
 });
 await checkSavedRecordPerformance({page,base:'http://127.0.0.1:'+server.address().port,requests:savedRequests,
  configure:({floor,denied=false})=>{savedFloor=floor;savedDenied=denied;},native,legacy});
 assert.deepEqual(pageErrors,[]);

}finally{
 await browser?.close();await vite.close();await new Promise(resolve=>server.close(resolve));
}
