import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Fund Tracker uses the shared UI components and retains all supported tracker controls',()=>{
 const overview=read('apps/FundTracker/ui/components/FundTrackerOverview.js');
 for(const token of ['AppIcon.tsx','Button.tsx','frt-ui-dialog','frt-finance-refresh','frt-finance-filter-status','Bulk Import','Export'])
  assert.ok(overview.includes(token),token);
 // CP-FRT-REGISTER-43: Notifications use the universal bell; archive lives in the list.
 for(const token of ["'Notifications'","'Archive Storage'"])assert.ok(!overview.includes(token),token);
 // Alerts come first, before the hero and metrics.
 assert.ok(overview.indexOf('h(AlertBanner')<overview.indexOf("className:'frt-ref-hero'"));
 assert.ok(overview.indexOf("className:'frt-ref-hero'")<overview.indexOf("className:'frt-ref-metrics'"));
 assert.match(overview,/var\(--frt-ui-complete/);
 assert.match(overview,/var\(--frt-ui-progress/);
 assert.match(overview,/var\(--frt-ui-pending/);
});
test('responsive filter fields retain the signed controller form contract',()=>{
 const registry=read('apps/FundTracker/ui/components/FundTrackerRegistry.js');
 for(const token of ['data-frt-search-form','name:\'search\'','name:\'status\'','name:\'filing\'','name:\'from\'','name:\'to\'','frt-finance-filter-reset','frt-finance-detail','frt-filing-toggle','frt-finance-page'])
  assert.ok(registry.includes(token),token);
 const css=read('apps/FundTracker/ui/styles.css');
 assert.match(css,/repeat\(auto-fit,minmax\(min\(100%,150px\),1fr\)\)/);
 assert.match(css,/container-type:inline-size/);
 assert.doesNotMatch(css,/tailwindcss\/preflight/);
 assert.match(read('fund-tracker-react-host.js'),/fund-tracker-react-host\.css\?v=/);
});
