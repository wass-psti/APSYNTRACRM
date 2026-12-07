import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderFundTrackerNative} from '../fund-tracker-ui.js';

const companies=[{code:'WASS',name:'WASS'},{code:'PSTI',name:'PSTI'},{code:'WAO',name:'WAO'}];
const requests=[{requestId:'11111111-1111-4111-8111-111111111111',title:'Fixture',status:'PENDING_APPROVAL',filingStatus:'NOT_FILED',dateNeeded:'2026-12-07',voucher:'—',companyCode:'WASS'}];
const result={status:'PASS',role:'GENERAL_MANAGER',companyCode:'WASS',companies,requests,summary:{total_requests:1},register:{status:'PASS',requests,limitedCompanies:[],visibleLimitPerCompany:100}};

test('only tracker uses the structured presentation bridge; fallback markup and details remain native',()=>{
 const native=renderFundTrackerNative({result});
 let bridge;
 const candidate=renderFundTrackerNative({result,onRegistryModel:value=>{bridge=value;}});
 assert.ok(bridge);
 assert.equal(bridge.result,result);
 assert.equal(bridge.model.shown[0],requests[0]);
 assert.equal(candidate.replace('<div data-frt-react-host>','').replace('</nav></footer></section></div>','</nav></footer></section>'),native);
 for(const view of ['executive','opex','manual']){
  const html=renderFundTrackerNative({result,view,onRegistryModel:()=>assert.fail('Unexpected bridge')});
  assert.doesNotMatch(html,/data-frt-react-host/);
 }
 for(const input of [{result,busy:true},{result:{status:'BLOCKED',reason:'SIGNED_SESSION_EXPIRED'}},{result:null}]){
  assert.doesNotMatch(renderFundTrackerNative({...input,onRegistryModel:()=>assert.fail('Unexpected bridge')}),/data-frt-react-host/);
 }
});

test('existing host, scope and workflow boundaries remain connected',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const mount=readFileSync(new URL('../apps/FundTracker/ui/mount.js',import.meta.url),'utf8');
 const host=readFileSync(new URL('../fund-tracker-react-host.js',import.meta.url),'utf8');
 const packageScript=readFileSync(new URL('../../scripts/package-cloudflare-assets.mjs',import.meta.url),'utf8');
 assert.match(app,/function mountFundTrackerPresentation/);
 assert.match(app,/state\.frtFinance===candidate\.result/);
 assert.match(app,/state\.context\?\.workspace_id===candidate\.workspaceId/);
 assert.match(app,/if\(ready&&current\(\)&&!interacted&&!container\.contains\(document\.activeElement\)\)/);
 assert.match(app,/container\.removeEventListener\(event,retainNative,true\)/);
 const component=readFileSync(new URL('../apps/FundTracker/ui/FundTrackerApp.js',import.meta.url),'utf8');
 assert.match(component,/useLayoutEffect\(\(\)=>\{onReady\(\);\},\[onReady\]\)/);
 assert.match(app,/case 'frt-finance-detail':/);
 assert.match(app,/case 'frt-finance-page':/);
 assert.match(mount,/createCrmReactHostAdapter/);
 assert.match(mount,/createCrmRuntime/);
 assert.doesNotMatch(host,/\.rpc\(/);
 assert.match(packageScript,/frontend\/apps\/FundTracker\/ui\/generated\/fund-tracker-react-host\.js/);
});
