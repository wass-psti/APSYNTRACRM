import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePoExpenseReference,collectPoExpenseReference,validatePoExpenseOptions,validatePoExpenseSummary,renderPoExpenseField} from '../frt-po-expenses.js';
const w='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',a='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',b='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
test('optional, blank and manual PO references retain exact text and no invented link',()=>{
 const form=new FormData();
 assert.deepEqual(collectPoExpenseReference(form),{});
 form.set('poExpenseNumber','  PO-001  ');
 assert.deepEqual(collectPoExpenseReference(form),{poExpenseNumber:'PO-001',poExpenseOrderId:'',poExpenseRecordKind:''});
 form.set('poExpenseNumber','');
 assert.equal(collectPoExpenseReference(form).poExpenseNumber,'');
});
test('selected PO requires stable order identity and kind',()=>{
 const value={poExpenseNumber:'PO-001',poExpenseOrderId:a,poExpenseRecordKind:'native'};
 assert.deepEqual(normalizePoExpenseReference(value),value);
 for(const patch of [{poExpenseOrderId:'bad'},{poExpenseRecordKind:'bad'},{poExpenseNumber:''},{poExpenseOrderId:''}])
  assert.throws(()=>normalizePoExpenseReference({...value,...patch}));
});
test('duplicate PO numbers are distinct options; foreign workspace response is rejected',()=>{
 const rows=[{id:a,record_kind:'native',po_number:'PO-001',client_name:'A'},
 {id:b,record_kind:'legacy',po_number:'PO-001',client_name:'B'}];
 const options=validatePoExpenseOptions({workspaceId:w,items:rows},w);
 assert.notEqual(options[0].key,options[1].key);
 assert.match(options[0].label,/PO-001 · A/);
 assert.match(options[1].label,/PO-001 · B/);
 assert.throws(()=>validatePoExpenseOptions({workspaceId:b,items:rows},w));
 assert.throws(()=>validatePoExpenseOptions({workspaceId:w,items:[rows[0],rows[0]]},w));
});
test('signed expense summary preserves exact decimal and PHP independent of PO currency',()=>{
 const scope={workspaceId:w,orderId:a,recordKind:'native'};
 const value={...scope,currency:'PHP',requestCount:2,total:'9007199254740993.25'};
 assert.deepEqual(validatePoExpenseSummary(value,scope),{currency:'PHP',requestCount:2,total:'9007199254740993.25'});
 assert.throws(()=>validatePoExpenseSummary({...value,currency:'USD'},scope));
 assert.throws(()=>validatePoExpenseSummary({...value,orderId:b},scope));
 assert.throws(()=>validatePoExpenseSummary({...value,total:1.25},scope));
 assert.throws(()=>validatePoExpenseSummary({...value,requestCount:0},scope));
});
test('new field has no optional or required marker and is disabled before migration readiness',()=>{
 const markup=renderPoExpenseField();
 assert.match(markup,/PO # Expenses<\/label>/);
 assert.doesNotMatch(markup,/optional|required/i);
 assert.match(markup,/data-frt-po-expense hidden/);
 assert.match(markup,/name="poExpenseNumber"[^>]*disabled/);
});

test('restored PO references cannot silently disappear while lookup is unavailable',async()=>{
 const {ensurePoExpenseReferenceReady,formatLinkedExpenseValue}=await import('../frt-po-expenses.js');
 assert.throws(()=>ensurePoExpenseReferenceReady({querySelector:()=>({disabled:true,value:'PO-001'})}),/Saved PO reference/);
 assert.doesNotThrow(()=>ensurePoExpenseReferenceReady({querySelector:()=>({disabled:false,value:'PO-001'})}));
 assert.doesNotThrow(()=>ensurePoExpenseReferenceReady({querySelector:()=>({disabled:true,value:''})}));
 assert.equal(formatLinkedExpenseValue({total:'9007199254740993.25'}),'₱ 9,007,199,254,740,993.25');
 assert.equal(formatLinkedExpenseValue(null),'Unavailable');
});
