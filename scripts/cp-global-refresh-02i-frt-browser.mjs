/** Mounted native Fund Tracker renderer with disposable signed-contract responses.
 * This is a browser presentation fixture, not production authenticated acceptance. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('frontend');
const app=await readFile(resolve(root,'app.js'),'utf8');
const filterSource=app.slice(app.indexOf('const frtRegisterFilters='),app.indexOf('const frtRegisterDepthScope='));
const source=filterSource+'\n'+app.slice(app.indexOf('async function refreshFundTrackerRegistryQuiet('),app.indexOf('async function loadFRTFinance('));
const fixture=`
import {renderFundTrackerNative} from '/fund-tracker-ui.js';
const root=document.querySelector('#app');
const record='11111111-1111-4111-8111-111111111111',requestor='22222222-2222-4222-8222-222222222222';
const expectedFilters={requestorId:requestor,perspective:'borrowing',statusFilter:'PENDING_APPROVAL',filingStatus:'NOT_FILED',dateFrom:'2026-12-01',dateTo:'2026-12-31'};
let count=1;
const snapshot=()=>{const row={requestId:record,companyCode:'WASS',companyName:'WASS',title:'Request',voucher:'FRT-01',status:'PENDING_APPROVAL',filingStatus:'NOT_FILED',dateNeeded:'2026-12-29',amount:'100.00',requestor:'Fixture',requestorId:requestor,attachmentCount:count};return {status:'PASS',role:'FINANCE_APPROVER',companyCode:'WASS',companies:[{code:'WASS',name:'WASS'}],requests:[row],register:{status:'PASS',exactFacets:true,requests:[row],totalCount:1,matching:1,companyCounts:{WASS:{totalCount:1,complete:true,requestors:[{id:requestor,name:'Fixture',count:1}]}}},summary:{total_requests:1,pending:1,in_progress:0,completed:0,pending_liquidation_count:0}}};
const state={context:{user_id:'actor',workspace_id:'workspace'},frtFinance:{...snapshot(),attachmentCounts:{[record]:1}},frtFinanceRunId:0,frtFinanceUpdatedAt:123,frtFinanceView:'tracker',frtRouteCompanyCode:'WASS',frtSearchQuery:'',frtPage:0,frtRegisterCompany:'WASS',frtRequestorId:requestor,frtPerspective:'borrowing',frtStatusFilter:'PENDING_APPROVAL',frtFilingFilter:'NOT_FILED',frtDateFrom:'2026-12-01',frtDateTo:'2026-12-31'};
const auth={isSignedIn:true,userId:'actor',accessToken:'token'};
const parseFundTrackerApplicationRoute=()=>({record:null});
const frtRouteScope={},routeSerial=1,frtRegisterLimit=()=>100,isFundTrackerFinanceView=()=>true;
let reads=0,renders=0,hydrations=0;
let pendingRead=null;
const fundTracker={snapshot:async options=>{reads++;if(JSON.stringify(options.registerFilters)!==JSON.stringify(expectedFilters))throw Error('Signed facet arguments changed');return pendingRead?new Promise(resolve=>{pendingRead.release=resolve;}):snapshot();}};
const platformSyncEditInProgress=()=>false,loadFundTrackerSecondaryReads=()=>{},fundTrackerOverdueIds=()=>[],needsDeadline=()=>false;
const frtDeadlines=new Map(),frtDeadlineScope=()=>'',modal=null,hideModal=()=>{},db={};
const hydrateFRTAttachmentCounts=async()=>{hydrations++;throw Error('modern page counts should avoid hydration');};
function renderBackground(){renders++;root.innerHTML=renderFundTrackerNative({result:state.frtFinance,updatedAt:state.frtFinanceUpdatedAt,searchQuery:state.frtSearchQuery,page:state.frtPage,registerCompany:state.frtRegisterCompany,requestorId:state.frtRequestorId,perspective:state.frtPerspective,statusFilter:state.frtStatusFilter,filingStatus:state.frtFilingFilter,dateFrom:state.frtDateFrom,dateTo:state.frtDateTo});}
${source}
renderBackground();renders=0;
const input=root.querySelector('#frt-request-search');input.focus();input.value='Unsubmitted draft';input.setSelectionRange(1,6);
const initialMarkup=root.innerHTML;
const records=[];const observer=new MutationObserver(items=>records.push(...items));observer.observe(root,{subtree:true,attributes:true,childList:true,characterData:true});
window.harness={async run(){const elapsed=[];for(let i=0;i<20;i++){const start=performance.now();await refreshFundTrackerRegistryQuiet(1);elapsed.push(performance.now()-start);}await new Promise(r=>requestAnimationFrame(r));return {reads,renders,hydrations,mutations:records.length,unchangedMarkup:initialMarkup===root.innerHTML,focus:document.activeElement===input,draft:input.value,selection:[input.selectionStart,input.selectionEnd],requestor:root.querySelector('#frt-requestor-filter').value,perspective:root.querySelector('#frt-perspective-filter').value,filteredTotal:root.querySelector('[data-frt-filtered-total]').textContent,p95:elapsed.sort((a,b)=>a-b)[18]};},async changed(){count=2;await refreshFundTrackerRegistryQuiet(1);return {reads,renders,hydrations,attachmentCount:state.frtFinance.attachmentCounts[record]};},async stale(){const previous=state.frtFinance;pendingRead={};const wait=refreshFundTrackerRegistryQuiet(1);state.frtPerspective='global';pendingRead.release(snapshot());const applied=await wait;state.frtPerspective='borrowing';pendingRead=null;return {applied,sameResult:state.frtFinance===previous,reads,renders,hydrations};}};
`;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script type="module" src="/fixture.js"></script>');return;}
 if(path==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(fixture);return;}
 try{const file=resolve(root,'.'+path);if(!file.startsWith(root+sep)||!path.endsWith('.js'))throw Error('not found');res.setHeader('Content-Type','text/javascript');res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800},colorScheme:theme,isMobile:width===390,hasTouch:width===390});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.harness);
  const result=await page.evaluate(()=>window.harness.run());
  assert.deepEqual({...result,p95:0},{reads:20,renders:0,hydrations:0,mutations:0,unchangedMarkup:true,focus:true,draft:'Unsubmitted draft',selection:[1,6],requestor:'22222222-2222-4222-8222-222222222222',perspective:'borrowing',filteredTotal:'1',p95:0});assert.ok(result.p95<50);
  const changed=await page.evaluate(()=>window.harness.changed());assert.deepEqual(changed,{reads:21,renders:1,hydrations:0,attachmentCount:2});
  const stale=await page.evaluate(()=>window.harness.stale());assert.deepEqual(stale,{applied:false,sameResult:true,reads:22,renders:1,hydrations:0});assert.deepEqual(errors,[]);
  console.log('FRT_QUIET_REGISTER_BROWSER_PASS '+JSON.stringify({width,theme,...result,changed,stale}));await page.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
