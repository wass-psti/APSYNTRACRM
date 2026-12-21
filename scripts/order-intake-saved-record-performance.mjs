/** Disposable benchmark entered via a document reload, not an in-page row click. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../frontend/app.js',import.meta.url),'utf8');
function block(start,end){
 const from=app.indexOf(start),to=app.indexOf(end,from+start.length);
 assert.ok(from>=0&&to>from,'Missing Order Intake host entry');
 return app.slice(from,to);
}
const entry=block(" if(parts[0]==='order-intake'){"," if(parts[0]==='fueltrans'){");
const loader=block('async function loadOrderIntakeRecord(','// A record action');
export function savedRecordFixture({actor,workspace}){
 return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div class="shell"><main class="main aps-order-intake-shell aps-app-reference"><div id="host" class="main-content"></div></main></div><script type="module">
import {OrderIntakeOperationalClient as OrderIntakeRegistryClient} from '/frontend/order-intake-operational-client.js';
import {createOrderIntakeReadState} from '/frontend/order-intake-read-state.js';
import {readOrderIntakeOverview,canReadOrderIntakeOverview} from '/frontend/order-intake-overview-read.js';
import {createOrderIntakeListState,canPageOrderIntake} from '/frontend/order-intake-list-page.js';
import {parseOrderIntakeRoute} from '/frontend/order-intake-route.js';
import {renderOrderIntake,renderOrderIntakeSavedRecord} from '/frontend/order-intake-ui.js';
import {createLinkedExpenseRefresh} from '/frontend/order-intake-expense-refresh.js';
import {preserveNavigation} from '/frontend/navigation/navigation-state.js';
const auth={isSignedIn:true,userId:${JSON.stringify(actor)}};
const workspaceId=${JSON.stringify(workspace)};
const root=document.querySelector('#host');
const mode=new URLSearchParams(location.search).get('mode');
const scope=auth.userId+'|'+workspaceId;
const noop=()=>{};
const text=error=>error.message;
async function request(path,options={}){
 const response=await fetch(path,options);
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.message||'Signed fixture request failed'),{code:data.code,status:response.status});
 return {data,contentRange:response.headers.get('Content-Range')};
}
auth.authorized=async(path,options={})=>{
 const result=await request(path,options.exactCount?{headers:{Prefer:'count=exact'}}:{});
 return options.exactCount?result:result.data;
};
const db={rpc:async(name,args)=>(await request('/rest/v1/rpc/'+name,{
 method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)
})).data};
const state={view:'overview',context:{workspace_id:workspaceId}};
let orderIntakeRoute=null,orderIntakeRecord=null,orderIntakeRecordRun=0,orderIntakeExpenseRefresh=null;
let modal=null,routeSerial=0,orderIntakeActionRun=0;
const orderIntakeTable={page:0,selected:new Set(),results:[],busy:false};
const clientFor=()=>new OrderIntakeRegistryClient({auth,api:db,workspaceId});
const orderIntakeScope=()=>scope;
const orderIntakeCurrent=value=>scope===value&&state.view==='order-intake'&&Boolean(parseOrderIntakeRoute(location.hash));
const settings={clientFor,isCurrent:orderIntakeCurrent,onChange:()=>renderBackground()};
const orderIntakeRead=createOrderIntakeReadState(settings);
const orderIntakeArchived=createOrderIntakeReadState({...settings,clientFor:()=>{
 const client=clientFor();return {list:options=>client.list({...options,archived:true})};
}});
const orderIntakeOverviewRead=createOrderIntakeReadState({...settings,completeRead:(client,current)=>readOrderIntakeOverview(client,orderIntakeRoute,current)});
const orderIntakeListRead=createOrderIntakeListState({...settings,routeFor:()=>orderIntakeRoute,
 pageFor:()=>orderIntakeTable.page,setPage:page=>{orderIntakeTable.page=page;},fallback:orderIntakeRead});
const currentOrderIntakeRead=()=>canReadOrderIntakeOverview(orderIntakeRoute)?orderIntakeOverviewRead:
 canPageOrderIntake(orderIntakeRoute)?orderIntakeListRead:orderIntakeRoute?.section==='archived'?orderIntakeArchived:orderIntakeRead;
const completeOrderIntakeView=()=>Boolean(orderIntakeRoute);
const clearOrderIntake=()=>{orderIntakeRoute=null;orderIntakeRecord=null;orderIntakeRecordRun++;};
const clearOrderIntakeSelection=noop,stopTimeTrackerClock=noop,hideModal=noop,resetOrderIntakeDrag=noop;
const saveOrderIntakePreference=noop,readOrderIntakePreference=()=>null,errorMessage=text;
const beginApplicationRouteRead=()=>location.hash,finishApplicationRouteRead=hash=>hash===location.hash;
let begin,readyMs=null,readyPrimary=null,settled=false;
function render(){
 if(state.view==='order-intake-unavailable'){
  root.textContent=state.error;return;
 }
 if(!orderIntakeRoute)return;
 const snapshot=currentOrderIntakeRead().read(scope);
 root.innerHTML=!snapshot||(snapshot.busy&&!snapshot.rows.length)?
  (orderIntakeRecord?.prioritized?renderOrderIntakeSavedRecord(orderIntakeRoute,orderIntakeRecord):''):
  renderOrderIntake({route:orderIntakeRoute,snapshot,record:orderIntakeRecord,tableState:orderIntakeTable});
 const drawer=root.querySelector('.oi-detail-redesign');
 if(!drawer||readyPrimary||!orderIntakeRoute.recordId)return;
 readyPrimary=[drawer.querySelector('h2').textContent,drawer.querySelector('.oi-drawer-close').getAttribute('href')];
 if(orderIntakeRecord?.supplementalPending&&new URLSearchParams(location.search).has('focus'))drawer.querySelector('#oi-drawer-confirmation').focus();
 requestAnimationFrame(()=>{readyMs=performance.now()-begin;});
}
const renderBackground=()=>preserveNavigation(root,render);
${loader}
async function navigate(){
 const hash=location.hash,parts=['order-intake'];
 ${entry.replace('if(entering&&nextRoute.recordId){',"if(mode==='candidate'&&entering&&nextRoute.recordId){")}
}
function measure(){
 begin=performance.now();readyMs=null;readyPrimary=null;settled=false;
 return navigate().finally(()=>{settled=true;});
}
window.savedResult=()=>({
 readyMs,readyPrimary,settled,focus:document.activeElement?.id,
 details:root.querySelector('.oi-detail-redesign')?.textContent??'',
 drawerCount:root.querySelectorAll('.oi-drawer').length,
 error:root.querySelector('.oi-drawer [role=alert]')?.textContent??(state.view==='order-intake-unavailable'?root.textContent:''),
 overflow:document.documentElement.scrollWidth>innerWidth+1,
});
window.addEventListener('hashchange',()=>{void measure();});
void measure();
</script></body></html>`;
}

export async function checkSavedRecordPerformance({page,base,requests,configure,native,legacy}){
 const nativeHash='#/order-intake/all-orders/record/'+native.id+'?year=2026';
 const legacyHash='#/order-intake/search/record/'+legacy.id+'?q=TEST';
 const archivedHash='#/order-intake/archived/record/'+native.id;
 let visit=0;
 async function run(mode,hash,{cold=true,focus=false}={}){
  requests.length=0;
  if(cold)await page.goto(base+'/__saved?mode='+mode+'&visit='+(++visit)+(focus?'&focus=1':'')+hash);
  else await page.evaluate(value=>{location.hash=value;},hash);
  await page.waitForFunction(want=>window.savedResult?.().settled&&location.hash===want&&
   (window.savedResult().readyMs!==null||window.savedResult().error||!want.includes('/record/')),hash);
  return {view:await page.evaluate(()=>window.savedResult()),requests:requests.slice()};
 }
 function compare(before,after,order){
  assert.equal(after.view.overflow,false);
  assert.deepEqual(after.view.readyPrimary,before.view.readyPrimary);
  assert.equal(after.view.readyPrimary[0],order.po_number);
  assert.equal(after.view.details,before.view.details);
  assert.equal(after.view.drawerCount,1);
  assert.equal(after.requests.filter(r=>r.path.includes('/rpc/has_module_access')).length,1);
  const record=after.requests.findIndex(r=>r.path.endsWith('operational_registry')&&r.id===order.id);
  const registry=after.requests.findIndex(r=>r.path.endsWith('operational_registry')&&!r.id);
  assert.ok(record>0&&registry>record,'Authorized saved record precedes the register');
 }
 const samples=[];
 for(const floor of [0,100]){
  configure({floor});
  const pairs=[];
  for(let index=0;index<3;index++){
   let before,after;
   if(index===1){after=await run('candidate',nativeHash);before=await run('baseline',nativeHash);}
   else{before=await run('baseline',nativeHash);after=await run('candidate',nativeHash);}
   compare(before,after,native);
   pairs.push({baselineMs:Math.round(before.view.readyMs),candidateMs:Math.round(after.view.readyMs)});
  }
  const median=xs=>xs.slice().sort((a,b)=>a-b)[1];
  samples.push({floor,pairs,medianSaving:1-median(pairs.map(p=>p.candidateMs))/median(pairs.map(p=>p.baselineMs))});
 }
 console.log('OI_SAVED_RECORD_SIGNED_PAIRS '+JSON.stringify(samples));
 assert.ok(samples[1].medianSaving>=.40,'Saved-order reload missed the 40% median target with matched network latency');
 assert.equal((await run('candidate',nativeHash,{focus:true})).view.focus,'oi-drawer-confirmation');
 configure({floor:0});
 await page.setViewportSize({width:390,height:840});
 compare(await run('baseline',legacyHash),await run('candidate',legacyHash),legacy);
 const invalid=await run('candidate',archivedHash);
 assert.match(invalid.view.error,/no longer archived/);
 const warmBase='#/order-intake/all-orders?year=2026';
 await run('baseline',warmBase);
 const warmBefore=await run('baseline',nativeHash,{cold:false});
 await run('candidate',warmBase);
 const warmAfter=await run('candidate',nativeHash,{cold:false});
 assert.equal(warmAfter.view.details,warmBefore.view.details);
 assert.deepEqual(warmAfter.requests.map(r=>r.path).sort(),warmBefore.requests.map(r=>r.path).sort());
 await page.goBack();
 await page.waitForFunction(()=>window.savedResult?.().settled&&!document.querySelector('.oi-drawer'));
 await page.goForward();
 await page.waitForFunction(()=>window.savedResult?.().settled&&!!document.querySelector('.oi-detail-redesign'));
 configure({floor:0,denied:true});
 const denied=await run('candidate',nativeHash);
 assert.match(denied.view.error,/Access denied/);
 assert.equal(denied.view.drawerCount,0);
 assert.deepEqual(denied.requests.map(r=>r.path),['/rest/v1/rpc/has_module_access']);
 configure({floor:0});
}
