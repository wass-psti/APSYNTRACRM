import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const filterSource=app.slice(app.indexOf('const frtRegisterFilters='),app.indexOf('const frtRegisterDepthScope='));
const source=filterSource+'\n'+app.slice(app.indexOf('async function refreshFundTrackerRegistryQuiet('),app.indexOf('async function loadFRTFinance('));
const row={requestId:'request-1',companyCode:'WASS',title:'Original',attachmentCount:1};
const snapshot=()=>({status:'PASS',role:'FINANCE_MANAGER',companyCode:'WASS',companies:[{code:'WASS',name:'WASS'}],requests:[{...row}],register:{status:'PASS',requests:[{...row}]}});
const fixture=({active=false}={})=>{
 const signedSnapshot=()=>{const result=snapshot();if(active)result.register={...result.register,exactFacets:true,matching:1,companyCounts:{WASS:{totalCount:1,requestors:[{id:'22222222-2222-4222-8222-222222222222',name:'Owner',count:1}]}}};return result;};
 const initial={...signedSnapshot(),attachmentCounts:{'request-1':1}};
 const state={context:{user_id:'actor',workspace_id:'workspace'},frtFinance:initial,frtFinanceUpdatedAt:123,
  frtFinanceRunId:0,frtRouteCompanyCode:'WASS',frtFinanceView:'tracker',frtSearchQuery:'original',
  frtFinanceScopeKey:'actor|workspace',frtFinanceDetailId:null,frtFinanceDetail:null,
  frtFinanceDetailRevision:0,frtPage:3,frtRegisterCompany:'PSTI',frtStatusFilter:'DONE',
  frtRequestorId:active?'22222222-2222-4222-8222-222222222222':'',frtPerspective:active?'lending':'global',frtFilingFilter:'FILED',frtDateFrom:'2026-12-01',frtDateTo:'2026-12-31'};
 let response=signedSnapshot,editing=false,overdue=false,legacyCounts=1;
 const calls={snapshot:0,hydrate:0,render:0,secondary:0};const received=[];
 const auth={isSignedIn:true,userId:'actor',accessToken:'token'};
 const location={hash:'#/fund-tracker'};
 const context={state,auth,location,frtRouteScope:{},routeSerial:1,
  parseFundTrackerApplicationRoute:hash=>({record:hash.includes('/requests/')?{}:null}),
  frtRegisterLimit:()=>200,platformSyncEditInProgress:()=>editing,isFundTrackerFinanceView:()=>true,
  fundTracker:{snapshot:async opts=>{calls.snapshot++;assert.equal(opts.registerLimit,200);assert.equal(opts.searchQuery,'original');received.push(JSON.parse(JSON.stringify(opts.registerFilters)));return response();}},
  renderBackground:()=>calls.render++,loadFundTrackerSecondaryReads:()=>calls.secondary++,
  hydrateFRTAttachmentCounts:async ({result})=>{calls.hydrate++;return {...result,attachmentCounts:{'request-1':legacyCounts}};},
  db:{},modal:null,hideModal:()=>{},fundTrackerOverdueIds:time=>overdue&&time!==123?['request-1']:[],
  needsDeadline:()=>false,frtDeadlines:new Map(),frtDeadlineScope:()=>''};
 const run=runInNewContext(source+'\nrefreshFundTrackerRegistryQuiet',context);
 return {run,state,initial,calls,received,auth,location,context,response:f=>response=f,editing:v=>editing=v,overdue:v=>overdue=v,legacyCounts:v=>legacyCounts=v};
};

test('20 modern unchanged signed snapshots retain object, timestamp, selection and page without rendering or attachment hydration',async()=>{
 const f=fixture();
 for(let i=0;i<20;i++)assert.equal(await f.run(1),true);
 assert.deepEqual(f.calls,{snapshot:20,hydrate:0,render:0,secondary:20});
 assert.equal(f.state.frtFinance,f.initial);assert.equal(f.state.frtFinanceUpdatedAt,123);
 assert.equal(f.state.frtPage,3);assert.equal(f.state.frtFinanceDetailId,null);
 assert.equal(f.state.frtStatusFilter,'DONE');assert.equal(f.state.frtRegisterCompany,'PSTI');
});

test('changed authoritative attachment count renders once, never performs redundant hydration',async()=>{
 const f=fixture();f.response(()=>{const r=snapshot();r.register.requests[0].attachmentCount=2;return r;});
 assert.equal(await f.run(1),true);assert.equal(f.state.frtFinance.attachmentCounts['request-1'],2);
 assert.equal(f.calls.render,1);assert.equal(f.calls.hydrate,0);
 assert.equal(await f.run(1),true);assert.equal(f.calls.render,1);
});

test('legacy counts re-read even when rows unchanged; attachment changes and unknown metadata are not hidden',async()=>{
 const f=fixture();f.response(()=>{const r=snapshot();delete r.requests[0].attachmentCount;delete r.register.requests[0].attachmentCount;return r;});
 await f.run(1);await f.run(1);assert.equal(f.calls.hydrate,2);assert.equal(f.calls.render,1);
 f.legacyCounts(3);await f.run(1);assert.equal(f.calls.render,2);assert.equal(f.state.frtFinance.attachmentCounts['request-1'],3);
 f.context.hydrateFRTAttachmentCounts=async()=>{throw Error('unavailable')};
 await f.run(1);assert.equal(f.state.frtFinance.attachmentCounts,undefined);
});

test('route, token and new editing state supersede a pending success',async()=>{
 for(const change of [f=>f.location.hash='#/overview',f=>f.auth.accessToken='new-token',f=>f.editing(true),f=>f.state.frtFinanceRunId++,f=>f.state.frtFinanceDetailId='request-1',f=>f.state.frtFinanceDetailBusy=true]){
  const f=fixture();let release;f.response(()=>new Promise(resolve=>release=resolve));
  const pending=f.run(1);change(f);release(snapshot());assert.equal(await pending,false);
  assert.equal(f.state.frtFinance,f.initial);assert.equal(f.calls.render,0);
 }
});

test('authoritative denied result clears detail even after editor starts; transient thrown read preserves current display and reports failure',async()=>{
 const f=fixture();let release;f.response(()=>new Promise(resolve=>release=resolve));
 const pending=f.run(1);f.editing(true);release({status:'BLOCKED',reason:'FRT_ACCESS_DENIED'});
 assert.equal(await pending,false);assert.equal(f.state.frtFinance.status,'BLOCKED');assert.equal(f.state.frtFinanceDetail,null);assert.equal(f.calls.render,1);
 const g=fixture();g.response(()=>{throw Error('503 temporary')});await assert.rejects(g.run(1),/503 temporary/);
 assert.equal(g.state.frtFinance,g.initial);assert.equal(g.calls.render,0);
});

test('role revocation, overdue transition and changed shell still render',async()=>{
 const f=fixture();f.response(()=>({...snapshot(),role:'REQUESTOR'}));f.editing(true);
 assert.equal(await f.run(1),true);assert.equal(f.state.frtFinance.role,'REQUESTOR');assert.equal(f.state.frtFinanceDetail,null);
 const g=fixture();g.overdue(true);await g.run(1);assert.equal(g.calls.render,1);
 const h=fixture();await h.run(1,{shellChanged:true});assert.equal(h.calls.render,1);
});

test('active facets are included in quiet signed refresh and unchanged snapshot retains UI state',async()=>{
 const f=fixture({active:true});
 const filter={requestorId:'22222222-2222-4222-8222-222222222222',perspective:'lending',statusFilter:'DONE',filingStatus:'FILED',dateFrom:'2026-12-01',dateTo:'2026-12-31'};
 for(let i=0;i<20;i++)assert.equal(await f.run(1),true);
 assert.deepEqual(f.received,Array.from({length:20},()=>filter));
 assert.deepEqual(f.calls,{snapshot:20,hydrate:0,render:0,secondary:20});
 assert.equal(f.state.frtFinance,f.initial);assert.equal(f.state.frtPage,3);
 assert.equal(f.state.frtRequestorId,filter.requestorId);assert.equal(f.state.frtPerspective,'lending');
});
test('changed facet or company-selection state discards pending signed refresh even before hash update',async()=>{
 for(const [key,value] of Object.entries({frtRequestorId:'33333333-3333-4333-8333-333333333333',frtPerspective:'borrowing',frtStatusFilter:'all',frtFilingFilter:'all',frtDateFrom:'2026-12-02',frtDateTo:'2026-12-30',frtRegisterCompany:'WAO'})){
  const f=fixture({active:true});let release;f.response(()=>new Promise(resolve=>release=resolve));
  const pending=f.run(1);f.state[key]=value;release(snapshot());assert.equal(await pending,false,key);
  assert.equal(f.state.frtFinance,f.initial);assert.equal(f.calls.render,0);
 }
});
test('saved record routes and open detail modes remain outside quiet eligibility',()=>{
 const gate=app.slice(app.indexOf(" if(view==='fund-tracker'){"),app.indexOf(' // Material Sourcing revalidates application entry'));
 assert.match(gate,/!parseFundTrackerApplicationRoute\(location.hash\)\?\.record&&!state\.frtFinanceDetailId&&!state\.frtFinanceDetailBusy/);
 assert.match(gate,/await loadFRTFinance\(/);
});

test('signed register depth survives local company projection but resets for server-side scope changes',()=>{
 const scopeSource=app.slice(app.indexOf('const frtRegisterFilters='),app.indexOf('const fundTrackerArchiveCountKey='));
 const state={frtFinanceView:'tracker',frtArchivedView:false,frtRequestorId:'',frtPerspective:'global',frtStatusFilter:'all',frtFilingFilter:'all',frtDateFrom:'',frtDateTo:'',frtRouteCompanyCode:'WASS',frtRegisterCompany:''};
 let actorScope='actor|workspace';
 const {scope,limit}=runInNewContext(scopeSource+'\n({scope:frtRegisterDepthScope,limit:frtRegisterLimit})',{
  state,location:{hash:'#/fund-tracker'},parseFundTrackerApplicationRoute:()=>({record:null}),frtDeadlineScope:()=>actorScope,FRT_REGISTER_STEP:100
 });
 state.frtRegisterDepth={scope:scope(''),limit:200};
 for(const company of ['PSTI','WAO','WASS','']){state.frtRegisterCompany=company;assert.equal(limit(''),200);}
 for(const [key,value] of Object.entries({frtRequestorId:'22222222-2222-4222-8222-222222222222',frtPerspective:'lending',frtStatusFilter:'DONE',frtFilingFilter:'FILED',frtDateFrom:'2026-12-01',frtDateTo:'2026-12-31',frtRouteCompanyCode:'PSTI'})){
  const previous=state[key];state[key]=value;assert.equal(limit(''),100,key);state[key]=previous;assert.equal(limit(''),200,key);
 }
 assert.equal(limit('new query'),100);
 actorScope='another actor|workspace';assert.equal(limit(''),100);
});
