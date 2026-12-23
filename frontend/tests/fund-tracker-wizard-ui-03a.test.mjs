import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderFRTRequestWizard} from '../frt-request-wizard.js';

test('new and edit wizard chrome retains native fields and distinct filing states',()=>{
 const options={companies:[{code:'WASS',name:'Example'}],requestDate:'2026-12-11'};
 for(const editing of [false,true]){
  const html=renderFRTRequestWizard({...options,editing,filingStatus:'FILED'});
  assert.match(html,/data-frt-wizard-progress/);
  assert.match(html,/data-frt-wizard-total/);
  assert.match(html,/aria-current="step"/);
  assert.match(html,/data-frt-add-expense><svg/);
  assert.ok(html.includes(editing?'Filing status: Filed':'Filing status: Not Filed'));
  for(const name of ['companyCode','requestDate','dateNeeded','fundSource','expenseCategory','expenseAmount','recipientName','recipientAccount','department','description']){
   assert.ok(html.includes('name="'+name+'"'),name);
  }
 }
});
test('wizard progress uses Solid presentation primitives without owning form or financial operations',()=>{
 const component=readFileSync(new URL('../apps/FundTracker/ui/components/FundTrackerWizardProgress.tsx',import.meta.url),'utf8');
 const wizard=readFileSync(new URL('../frt-request-wizard.js',import.meta.url),'utf8');
 assert.match(component,/from [\"']solid-js[\"']/);
 assert.match(component,/FundTrackerIcon/);assert.match(component,/\bFor\b/);assert.match(component,/onMount/);
 assert.doesNotMatch(component,/from [\"']react(?:-dom)?[\"']/);
 assert.doesNotMatch(component,/<(?:input|select|textarea|form)\b|\brpc\(/);
 assert.match(wizard,/progress\?\.dispose\(\)/);
 assert.match(wizard,/generateFRTRequestName\(\{companyCode,items\}\)/);
});

test('Solid wizard mounts before signed recipient and draft binding and shares validation and request collection',()=>{
 const component=readFileSync(new URL('../apps/FundTracker/ui/components/FundTrackerRequestWizard.tsx',import.meta.url),'utf8');
 const wizard=readFileSync(new URL('../frt-request-wizard.js',import.meta.url),'utf8');
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 for(const marker of ['data-frt-saved-recipient','data-frt-qr-file','data-frt-upload-qr','data-frt-po-expense','expenseCategory','expenseAmount','recipientAccount','data-frt-draft-status'])
  assert.ok(component.includes(marker),marker);
 assert.match(component,/createSignal/);
 assert.match(component,/restoreExpenses/);
 assert.doesNotMatch(component,/\brpc\(|localStorage|fetch\(/);
 assert.match(wizard,/solid\.restoreExpenses/);
 assert.match(wizard,/solid\.appendExpense/);
 assert.match(wizard,/solid\.removeExpense/);
 assert.match(app,/mountPreparedFundTrackerRequestWizard\(modal,wizardHost\);\s*const wizard=fundTrackerPresentation\.enhanceFRTRequestWizard\(modal\)/);
 assert.match(app,/mountPreparedFundTrackerRequestWizard\(modal,wizardHost\);\s*if\(!fundTrackerPresentation\.hydrateFRTEditWizard/);
});

test('React wizard activates before native services and keeps SolidJS as a fallback',()=>{
 const bridge=readFileSync(new URL('../fund-tracker-solid-host.js',import.meta.url),'utf8');
 const host=readFileSync(new URL('../apps/FundTracker/react-ui/mount.tsx',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../../scripts/package-cloudflare-assets.mjs',import.meta.url),'utf8');
 assert.match(bridge,/loadReactWizard\(\)/);
 assert.match(bridge,/await loadReactWizard\(\)/);
 assert.match(bridge,/await loadFundTrackerHost\(\)/);
 assert.match(bridge,/mountFundTrackerReactRequestWizard/);
 assert.match(bridge,/frtWizardFormReact/);
 assert.match(host,/flushSync/);
 assert.match(host,/style\.display = "contents"/);
 assert.match(worker,/fund-tracker-react-wizard\.js/);
 assert.match(worker,/fund-tracker-react-wizard\.css/);
});
