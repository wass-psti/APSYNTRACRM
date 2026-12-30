import test from 'node:test';
import assert from 'node:assert/strict';
import {createFRTInlineLiquidationSession,frtLiquidationPanel} from '../frt-inline-liquidation.js';
const snapshot={eligible:true,requestedAmount:'300.00',spentAmount:'100.00',remainingAmount:'200.00',submissionCount:1,
 detailVersion:1,items:[],attachments:[],submissions:[{id:'old',totalSpent:'100.00'}]};
function session(overrides={}){
 const calls=[];let current=true;
 const value=createFRTInlineLiquidationSession({snapshot,isCurrent:()=>current,submit:async fields=>{calls.push(fields);return {verified:true};},download:async()=>{},onCancel:()=>{current=false;},onSuccess:async()=>{},...overrides});
 return {value,calls,revoke:()=>{current=false;}};
}
function fill(value,key,amount='25.50'){
 value.edit(key,'description','Receipt detail');value.edit(key,'receiptDate','2026-12-30');value.edit(key,'amount',amount);
 value.edit(key,'requestedAmount','100.00');value.edit(key,'vendor','Vendor');value.edit(key,'orInvoiceNo','OR-1');
 value.edit(key,'vendorAddress','Address');value.edit(key,'vendorTin','TIN');
}
test('liquidation banner derives 3-day deadline only from genuine bank evidence; eligibility remains unchanged',()=>{
 const detail={financeApproved:true,closed:false,liquidationSettled:false,status:'DONE'};
 assert.equal(frtLiquidationPanel({...detail,financeApproved:false},null),null);
 assert.equal(frtLiquidationPanel({...detail,liquidationSettled:true},null),null);
 assert.equal(frtLiquidationPanel(detail,null).days,null);
 const bank={recorded:true,source:'STAFF_RECORDED_BANK_EVIDENCE',executedAt:'2026-12-26T00:00:00Z',deadlineAt:'2026-12-29T00:00:00Z'};
 assert.deepEqual(frtLiquidationPanel(detail,bank,Date.parse('2026-12-30T00:00:00Z')),{title:'Liquidation Overdue',message:'Submit the outstanding expenses for Finance review.',overdue:true,days:4});
 assert.equal(frtLiquidationPanel(detail,{...bank,deadlineAt:'2026-12-30T00:00:00Z'}).days,null);
});
test('multiple receipt rows retain exact fields and cumulative signed balance; blank submit performs zero writes',async()=>{
 const {value,calls}=session();
 await value.commit();assert.equal(calls.length,0);
 const first=value.read().items[0].key;fill(value,first);value.add();
 const second=value.read().items.at(-1).key;fill(value,second,'75.25');value.setNotes('Notes');
 const bytes=new Uint8Array([1,2,3,4]);const file=new File([bytes],'receipt.pdf',{type:'application/pdf'});
 value.addFiles([file]);assert.equal(value.calculation().reconciliation.totalSpent,'100.75');
 assert.equal(value.calculation().reconciliation.balanceAmount,'99.25');
 await value.commit();await value.commit();assert.equal(calls.length,1);
 assert.deepEqual(calls[0].items.map(row=>row.amount),['25.50','75.25']);
 assert.ok(calls[0].items.every(row=>row.vendorTin==='TIN'&&row.receiptDate==='2026-12-30'));
 assert.deepEqual(new Uint8Array(await calls[0].files[0].arrayBuffer()),bytes);
 assert.equal(value.read().completed,true);
});
test('remove row retains other fields; rejection keeps exact draft for retry and blocks duplicates',async()=>{
 let resolve;const attempts=[];
 const {value}=session({submit:fields=>{attempts.push(fields);return new Promise((_ok,fail)=>{resolve=()=>fail(Error('Network failed'));});}});
 const first=value.read().items[0].key;fill(value,first);value.add();const second=value.read().items.at(-1).key;fill(value,second,'10.00');
 value.remove(second);assert.equal(value.read().items[0].amount,'25.50');
 const pending=value.commit();await value.commit();resolve();await pending;
 value.edit(first,'amount','999.00');assert.equal(value.read().items[0].amount,'25.50');
 const retry=value.commit();resolve();await retry;
 assert.deepEqual(attempts[0],attempts[1]);assert.equal(value.read().attempted,true);
 assert.match(value.read().error,/Retry this exact draft/);
});
test('cancel and revoked identity never submit; unsupported files retain existing selection',async()=>{
 const {value,calls,revoke}=session();
 fill(value,value.read().items[0].key);
 const pdf=new File(['valid'],'receipt.pdf',{type:'application/pdf'});
 value.addFiles([pdf]);value.addFiles([new File(['invalid'],'nope.exe',{type:'application/octet-stream'})]);
 assert.equal(value.read().files.length,1);assert.match(value.read().error,/images or PDFs/);
 revoke();await value.commit();assert.equal(calls.length,0);
 const other=session();fill(other.value,other.value.read().items[0].key);other.value.cancel();await other.value.commit();assert.equal(other.calls.length,0);
});
