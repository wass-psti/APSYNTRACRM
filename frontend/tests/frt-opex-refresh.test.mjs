import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {loadFRTFinanceReadOnly} from '../frt-finance-readonly.js';

const user='11111111-1111-4111-8111-111111111111';
const workspace='22222222-2222-4222-8222-222222222222';
const companies=[{code:'WASS',name:'WASS'},{code:'PSTI',name:'PSTI'}];
function signedFixture(){
 const calls=[];
 const context={user_id:user,workspace_id:workspace,profile:{status:'active'}};
 const membership={user_id:user,workspace_id:workspace,role:'FINANCE_MANAGER',enabled:true,status:'active'};
 const auth={userId:user,getVerifiedUser:async()=>{calls.push('auth');return {id:auth.userId};}};
 const api={context:async()=>{calls.push('context');return context;},rpc:async(name)=>{calls.push(name);assert.equal(name,'frt_bootstrap');return {membership,companies};}};
 return {calls,context,membership,auth,api};
}
test('20 paused scope reads only verify actual signed FRT membership; no financial RPC, no writes',async()=>{
 const fixture=signedFixture();
 for(let i=0;i<20;i++){
  const scope=await loadFRTFinanceReadOnly({...fixture,companyCode:'WASS',includeOpex:true,includeIntercompany:true,scopeOnly:true});
  assert.equal(scope.status,'PASS');assert.equal(scope.role,'FINANCE_MANAGER');assert.deepEqual(scope.companies,companies);
  assert.equal(scope.companyCode,'WASS');assert.equal(scope.analytics,null);assert.deepEqual(scope.requests,[]);assert.equal(scope.writesAttempted,0);
 }
 assert.deepEqual(fixture.calls,Array.from({length:20},()=>['auth','context','frt_bootstrap','auth','context']).flat());
});
test('paused signed membership checks refuse revoked and unavailable companies, and revalidate identity',async()=>{
 const f=signedFixture();
 f.membership.enabled=false;
 assert.equal((await loadFRTFinanceReadOnly({...f,scopeOnly:true})).status,'BLOCKED');
 f.membership.enabled=true;
 assert.equal((await loadFRTFinanceReadOnly({...f,companyCode:'WAO',scopeOnly:true})).status,'BLOCKED');
 let reads=0;
 f.auth.getVerifiedUser=async()=>({id:++reads===1?user:workspace});
 assert.equal((await loadFRTFinanceReadOnly({...f,scopeOnly:true})).reason,'SIGNED_CONTEXT_CHANGED');
});

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const helpers=app.slice(app.indexOf('function frtOpexIsCurrent(){'),app.indexOf('function currentFundTrackerNavigationOptions'));
function runtime(){
 const previous={status:'PASS',role:'FINANCE_MANAGER',companyCode:'WASS',companies,analytics:{amount:'200'}};
 const state={view:'fund-tracker',frtFinanceView:'opex',context:{user_id:user,workspace_id:workspace},frtFinance:previous,
  frtFinanceRunId:1,frtRouteCompanyCode:'WASS',frtFinanceScopeKey:user+'|'+workspace,frtFinanceUpdatedAt:1234,frtFinanceDetailRevision:1};
 let snapshot={...previous,analytics:null},renders=0,reads=0,loads=0;
 const sandbox={state,auth:{isSignedIn:true,userId:user,accessToken:'session'},routeSerial:1,frtRouteScope:{},location:{hash:'#/fund-tracker/opex'},
  frtOpexPauseScope:{userId:user,workspaceId:workspace,accessToken:'session'},
  parseFundTrackerApplicationRoute:hash=>({view:hash.endsWith('opex')?'opex':'tracker'}),
  isFundTrackerFinanceView:()=>true,modal:null,renderBackground:()=>{renders++;},
  fundTracker:{snapshot:async options=>{assert.equal(options.scopeOnly,true);reads++;return snapshot;}},
  loadFRTFinance:async()=>{loads++;assert.equal(state.frtFinance,null);assert.equal(state.frtFinanceUpdatedAt,0);state.frtFinance={...previous,role:snapshot.role,companies:snapshot.companies};}};
 const api=runInNewContext(helpers+'\n({verifyPausedFRTOpexScope,frtOpexIsPaused})',sandbox);
 return {state,previous,sandbox,api,setScope:s=>snapshot=s,counts:()=>[reads,renders,loads]};
}
test('20 unchanged paused checks preserve exact data reference and real timestamp without rendering',async()=>{
 const r=runtime();
 assert.equal(r.api.frtOpexIsPaused(),true);
 for(let i=0;i<20;i++)assert.equal(await r.api.verifyPausedFRTOpexScope(1),true);
 assert.deepEqual(r.counts(),[20,0,0]);assert.equal(r.state.frtFinance,r.previous);assert.equal(r.state.frtFinanceUpdatedAt,1234);
 r.sandbox.location.hash='#/fund-tracker/tracker';assert.equal(r.api.frtOpexIsPaused(),false);
});
test('role or allowed-company change clears stale data before ordinary reload; denial clears it outright',async()=>{
 for(const change of [{role:'REQUESTOR'},{companies:[companies[0]]}]){
  const r=runtime();r.setScope({...r.previous,...change});
  assert.equal(await r.api.verifyPausedFRTOpexScope(1),true);
  assert.deepEqual(r.counts(),[1,0,1]);assert.equal(r.api.frtOpexIsPaused(),false);
 }
 const r=runtime();r.setScope({status:'BLOCKED',reason:'FRT_ROLE_OR_COMPANY_CONTRACT_INVALID',analytics:null,requests:[]});
 assert.equal(await r.api.verifyPausedFRTOpexScope(1),false);
 assert.equal(r.state.frtFinance.status,'BLOCKED');assert.equal(r.state.frtFinanceUpdatedAt,0);assert.equal(r.state.frtFinanceScopeKey,'');assert.deepEqual(r.counts(),[1,1,0]);
});
test('late paused response cannot overwrite a changed route, session or new financial request',async()=>{
 for(const change of [r=>r.sandbox.location.hash='#/fund-tracker/tracker',r=>r.sandbox.auth.accessToken='changed',r=>r.state.frtFinanceRunId++]){
  const r=runtime();r.setScope({status:'BLOCKED'});
  const pending=r.api.verifyPausedFRTOpexScope(1);change(r);assert.equal(await pending,false);
  assert.equal(r.state.frtFinance,r.previous);assert.equal(r.state.frtFinanceUpdatedAt,1234);assert.deepEqual(r.counts(),[1,0,0]);
 }
});
