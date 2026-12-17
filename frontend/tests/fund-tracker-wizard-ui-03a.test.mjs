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
 assert.match(component,/from [\"']solid-js[\"']/);\n assert.match(component,/FundTrackerIcon/);assert.match(component,/\bFor\b/);assert.match(component,/onMount/);\n assert.doesNotMatch(component,/from [\"']react(?:-dom)?[\"']/);
 assert.doesNotMatch(component,/<(?:input|select|textarea|form)\b|\brpc\(/);
 assert.match(wizard,/progress\?\.dispose\(\)/);
 assert.match(wizard,/generateFRTRequestName\(\{companyCode,items\}\)/);
});
