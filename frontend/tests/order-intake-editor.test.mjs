import test from 'node:test';
import assert from 'node:assert/strict';
import {orderEditorDraft,validateOrderDraft,orderEditorMarkup,createOrderEditorSave,nativeEditable} from '../order-intake-editor.js';
import {renderOrderIntake} from '../order-intake-ui.js';
import {parseOrderIntakeRoute} from '../order-intake-route.js';
const draft={...orderEditorDraft(),poNumber:'00001',clientName:'Client <A>',company:'Company',industry:'Water',currency:'PHP',vatRate:'12',
 poDate:'2026-11-24',dateReceived:'2026-11-24',deliveryDate:'2026-12-01',poAmount:'112.00',procurementExpenses:'5.00'};
const record={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',workspace_id:'w',record_kind:'native',archived:false,revision:1,
 po_number:'00001',client_name:'Client <A>',company:'Company',industry:'Water',po_date:draft.poDate,date_received:draft.dateReceived,
 delivery_date:draft.deliveryDate,currency:'PHP',po_amount:'112.00',vat_rate:'12.0000',procurement_expenses:'5.00',status:'Working on it',
 account_manager:'Unassigned',buyer_in_charge:'',end_user_in_charge:'',notes:'',vat_exclusive_amount:'100.00',vat_amount:'12.00',gross_profit:'95.00'};
test('editor validates all backend fields and computes exact financials',()=>{
 const {order,preview}=validateOrderDraft(draft);
 assert.equal(Object.keys(order).length,16);
 assert.equal(order.poNumber,'00001');
 assert.deepEqual(preview,{vatExclusiveAmount:'100.00',vatAmount:'12.00',grossProfit:'95.00'});
 assert.equal(validateOrderDraft({...draft,vatRate:'0',procurementExpenses:'150'}).preview.grossProfit,'-38.00');
 for(const patch of [{poNumber:' '},{poAmount:'1.234'},{poAmount:'0'},{vatRate:'-1'},{procurementExpenses:'-1'},
  {deliveryDate:'2026-11-23'},{dateReceived:'2026-02-30'},{currency:'JPY'},{currency:''},{poAmount:'9999999999999999.01'}])assert.throws(()=>validateOrderDraft({...draft,...patch}));
 assert.doesNotThrow(()=>validateOrderDraft({...draft,poAmount:'9999999999999999.00'}));
});
test('workspace suggestions are sourced dynamically and currency requires an explicit choice',()=>{
 assert.equal(orderEditorDraft().currency,'');
 assert.equal(orderEditorDraft().vatRate,'');
 const html=orderEditorMarkup(draft,{clientName:['Client A'],company:['WASS','PSTI'],industry:['Mining'],accountManager:['Dana Reyes']});
 assert.match(html,/datalist id="oi-vat-rates"/);
 assert.match(html,/option value="12" label="12% VAT"/);
 assert.match(html,/option value="0" label="0% — no VAT charged"/);
 assert.match(html,/datalist id="oi-suggestions-company"/);
 assert.match(html,/value="WASS"/);
 assert.match(html,/value="Dana Reyes"/);
 assert.doesNotMatch(html,/value="Example Company"/);
});
test('native editor only; historical detail stays read-only and form content escaped',()=>{
 assert.equal(nativeEditable(record),true);
 assert.throws(()=>orderEditorDraft({...record,record_kind:'legacy'}));
 assert.match(orderEditorMarkup(draft),/Client &lt;A&gt;/);
 assert.match(orderEditorMarkup(draft),/name="poAmount"/);
 const route=parseOrderIntakeRoute('#/order-intake/all-orders/record/'+record.id);
 const render=row=>renderOrderIntake({route,snapshot:{rows:[],hasMore:false},record:{row}});
 assert.match(render(record),/data-oi-action="edit"/);
 assert.doesNotMatch(render({...record,record_kind:'legacy'}),/data-oi-action="edit"/);
 assert.match(render(record),/New purchase order/);
 assert.match(render(record),/role="dialog"/);
});
test('ambiguous create retains request ID and original values, confirms exact readback',async()=>{
 const calls=[];
 const client={create:async(order,id)=>{calls.push(id);if(calls.length===1)throw Object.assign(new Error('timeout'),{status:0});return record;},detail:async()=>record};
 const save=createOrderEditorSave({client,newId:()=> 'stable'});
 await assert.rejects(save(draft),/timeout/);
 assert.equal(save.pendingDraft().poNumber,'00001');
 await assert.rejects(save({...draft,notes:'changed'}),/uncertain/);
 assert.equal(await save(draft),record);
 assert.deepEqual(calls,['stable','stable']);
 assert.equal(save.pendingDraft(),null);
});
test('acknowledged write plus failed readback retries read only',async()=>{
 let writes=0,reads=0;
 const save=createOrderEditorSave({client:{create:async()=>{writes++;return record;},detail:async()=>{if(++reads===1)throw Error('read failed');return record;}},newId:()=> 'stable'});
 await assert.rejects(save(draft),/read failed/);
 assert.equal(await save(draft),record);
 assert.equal(writes,1);
});
test('revision-checked update and lost response reconciliation',async()=>{
 const next={...record,revision:2,notes:'updated'};
 let writes=0;
 const client={update:async(id,revision,order)=>{writes++;assert.equal(id,record.id);assert.equal(revision,1);assert.equal(order.notes,'updated');throw Object.assign(Error('timeout'),{status:0});},detail:async()=>next};
 assert.equal(await createOrderEditorSave({client,row:record})({...draft,notes:'updated'}),next);
 assert.equal(writes,1);
});
test('conflicts do not overwrite newer data; changed session never writes',async()=>{
 const client={update:async()=>{throw Object.assign(Error('ORDER_INTAKE_REVISION_CONFLICT'),{status:409});},detail:async()=>({...record,revision:2,notes:'someone else'})};
 await assert.rejects(createOrderEditorSave({client,row:record})({...draft,notes:'updated'}),/REVISION_CONFLICT/);
 await assert.rejects(createOrderEditorSave({client,isCurrent:()=>false})(draft),/session changed/);
});
test('simultaneous submit produces only one write',async()=>{
 let release;
 const save=createOrderEditorSave({client:{create:()=>new Promise(resolve=>{release=resolve;}),detail:async()=>record},newId:()=> 'stable'});
 const pending=save(draft);
 await assert.rejects(save(draft),/already in progress/);
 release(record);
 assert.equal(await pending,record);
});

test('VAT requires explicit rate on create and preserves persisted rates on edit',()=>{
 assert.throws(()=>validateOrderDraft({...draft,vatRate:''}),/valid VAT rate/);
 assert.deepEqual(validateOrderDraft({...draft,vatRate:'0'}).preview,{vatExclusiveAmount:'112.00',vatAmount:'0.00',grossProfit:'107.00'});
 assert.equal(validateOrderDraft({...draft,vatRate:'5.5'}).order.vatRate,'5.5');
 assert.equal(orderEditorDraft(record).vatRate,'12.0000');
 assert.equal(orderEditorDraft({...record,vat_rate:'0.0000'}).vatRate,'0.0000');
 assert.equal(orderEditorDraft({...record,vat_rate:'5.5000'}).vatRate,'5.5000');
});

test('persistent create state accepts a new route guard but never a detached invocation',async()=>{
 let route='dashboard',scopeCurrent=true,writes=0;
 const fromDashboard=()=>route==='dashboard',fromOrders=()=>route==='all-orders';
 const save=createOrderEditorSave({client:{create:async()=>{writes++;return record;},detail:async()=>record},newId:()=> 'stable',isCurrent:()=>scopeCurrent});
 route='all-orders';
 await assert.rejects(save(draft,{isCurrent:fromDashboard}),/session changed/);
 assert.equal(writes,0);
 assert.equal(await save(draft,{isCurrent:fromOrders}),record);
 assert.equal(writes,1);
 scopeCurrent=false;
 await assert.rejects(save({...draft,poNumber:'00002'},{isCurrent:fromOrders}),/session changed/);
 assert.equal(writes,1);
});
test('lost create response locks original payload and key across editor navigation',async()=>{
 let route='dashboard',writes=0,release,entered;
 const started=new Promise(resolve=>{entered=resolve;});
 const calls=[];
 const client={create:async(order,id)=>{
  calls.push({id,order});writes++;
  if(writes===1){entered();await new Promise(resolve=>{release=resolve;});throw Object.assign(Error('timeout'),{status:0});}
  return record;
 },detail:async()=>record};
 const save=createOrderEditorSave({client,newId:()=> 'stable'});
 const first=save(draft,{isCurrent:()=>route==='dashboard'});
 await started;
 route='all-orders';
 await assert.rejects(save(draft,{isCurrent:()=>route==='all-orders'}),/already in progress/);
 release();
 await assert.rejects(first,/timeout/);
 assert.deepEqual(save.pendingDraft(),validateOrderDraft(draft).order);
 await assert.rejects(save({...draft,notes:'different'},{isCurrent:()=>route==='all-orders'}),/uncertain/);
 assert.equal(await save(save.pendingDraft(),{isCurrent:()=>route==='all-orders'}),record);
 assert.deepEqual(calls,[{id:'stable',order:validateOrderDraft(draft).order},{id:'stable',order:validateOrderDraft(draft).order}]);
 assert.equal(save.pendingDraft(),null);
});
test('acknowledged write whose readback completes after editor replacement stays recoverable',async()=>{
 let active='first',writes=0,reads=0,release,entered;
 const reading=new Promise(resolve=>{entered=resolve;});
 const client={create:async()=>{writes++;return record;},detail:async()=>{
  if(++reads===1){entered();await new Promise(resolve=>{release=resolve;});}
  return record;
 }};
 const save=createOrderEditorSave({client,newId:()=> 'stable'});
 const first=save(draft,{isCurrent:()=>active==='first'});
 await reading;
 active='second'; // Different mounted editor, even if the URL did not change.
 release();
 await assert.rejects(first,/Save may have completed/);
 assert.deepEqual(save.pendingDraft(),validateOrderDraft(draft).order);
 assert.equal(await save(save.pendingDraft(),{isCurrent:()=>active==='second'}),record);
 assert.equal(writes,1);assert.equal(reads,2);assert.equal(save.pendingDraft(),null);
});
