import test from 'node:test';
import assert from 'node:assert/strict';
import {validateFRTEditSnapshot,collectFRTEditPayload} from '../frt-request-edit.js';
import {renderFRTRequestWizard} from '../frt-request-wizard.js';
const id='33333333-3333-4333-8333-333333333333';
const scope={workspaceId:'22222222-2222-4222-8222-222222222222',requestId:id,companyCode:'WASS',voucherNumber:'DV-WASS-202612-001'};
const snapshot={...scope,revision:'2026-12-11T00:00:00Z',requestDate:'2026-12-01',dateNeeded:'2026-12-15',canEditFinancial:true,title:'Office - WASS - 1.00',department:'Engineering',fundSource:'CASH ON HAND',description:'Synthetic',recipientName:'QA only',recipientBank:'',checkNo:'',orderIntakeNo:'',items:[{id,category:'Office',amount:'1.00'}]};
test('edit wizard shares three steps but uses edit language and current filing status',()=>{
 const html=renderFRTRequestWizard({companies:[{code:'WASS'}],editing:true,filingStatus:'FILED'});
 assert.match(html,/Edit Fund Request steps/);assert.match(html,/Filing status: Filed/);
 assert.match(html,/Saving updates this selected request/);assert.equal((html.match(/data-frt-step="/g)||[]).length,3);
 assert.match(renderFRTRequestWizard(),/Submitting creates one signed financial request/);
});
test('signed edit snapshot validates exact selected identity and unique item IDs',()=>{
 assert.equal(validateFRTEditSnapshot(snapshot,scope),snapshot);
 assert.throws(()=>validateFRTEditSnapshot({...snapshot,requestId:'wrong'},scope));
 assert.throws(()=>validateFRTEditSnapshot({...snapshot,items:[snapshot.items[0],snapshot.items[0]]},scope));
});
test('edit payload retains existing expense identity, adds new line without identity and never creates a voucher',()=>{
 const f=new FormData();for(const [k,v] of Object.entries({dateNeeded:'2026-12-16',department:'Engineering',fundSource:'CASH ON HAND',description:'Updated synthetic',recipientName:'QA only',recipientBank:'',checkNo:'',orderIntakeNo:'',recipientAccount:''}))f.set(k,v);
 f.append('expenseCategory','Office');f.append('expenseAmount','2.00');
 f.append('expenseCategory','Other');f.append('expenseAmount','1.00');
 const payload=collectFRTEditPayload(f,{querySelectorAll:()=>[{dataset:{frtEditItemId:id}},{dataset:{}}]},snapshot);
 assert.deepEqual(payload.items,[{category:'Office',amount:'2.00',id},{category:'Other',amount:'1.00',id:null}]);
 assert.equal(payload.recipientAccount,'');assert.equal(payload.dateNeeded,'2026-12-16');
 for(const k of ['companyCode','requestDate','title','voucherNumber','requestId'])assert.equal(Object.hasOwn(payload,k),false);
});
