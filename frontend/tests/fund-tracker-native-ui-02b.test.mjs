import test from 'node:test';
import assert from 'node:assert/strict';
import {renderFundTrackerNative} from '../fund-tracker-ui.js';
const report={status:'PASS',role:'GENERAL_MANAGER',companyCode:'WASS',
 companies:[{code:'WASS',name:'WASS'},{code:'WAO',name:'WAO'}],requests:[],
 summary:{total_requests:0,pending:0,in_progress:0,completed:0,pending_liquidation_count:1}};
test('all four native views retain navigation and selected-company semantics with Lucide markup',()=>{
 for(const view of ['tracker','executive','opex','manual']){
  const html=renderFundTrackerNative({result:report,view});
  for(const key of ['tracker','executive','opex','manual'])
   assert.match(html,new RegExp('data-action="frt-finance-view" data-view="'+key+'"[^>]*><svg'));
  assert.match(html,new RegExp('data-view="'+view+'" aria-current="page"'));
  assert.match(html,/data-code="WASS" title="WASS" aria-label="Select WASS company, WASS" aria-pressed="true"/);
  assert.match(html,/data-code="WAO" title="WAO" aria-label="Select WAO company, WAO" aria-pressed="false"/);
  assert.match(html,/class="frt-app-mark" aria-hidden="true"><svg/);
 }
});
test('native fallback exposes active and archived register filters without duplicate toolbar entries',()=>{
 const html=renderFundTrackerNative({result:report});
 assert.match(html,/data-frt-section="new"[^>]*><svg/);
 assert.match(html,/data-frt-section="activity"[^>]*><svg/);
 assert.doesNotMatch(html,/data-frt-section="(?:notifications|archive)"/);
 assert.match(html,/id="frt-register-list" name="list"[\s\S]*?value="archived"/);
 assert.match(html,/id="frt-register-company" name="in"/);
 assert.match(html,/disabled title="Bulk fund-request import is not connected"><svg/);
 assert.match(html,/disabled title="Domain export is not connected in this phase"><svg/);
});
test('native fallback presents deadline alerts before the overview and aging after charts',()=>{
 const html=renderFundTrackerNative({result:report});
 const order=['frt-alert-banner','frt-ref-hero','frt-ref-metrics','frt-ref-analytics','frt-exec-aging','frt-ref-table-card'];
 const positions=order.map(name=>html.indexOf('class="'+name));
 assert.ok(positions.every((position,index)=>position>=0&&(!index||position>positions[index-1])));
});
