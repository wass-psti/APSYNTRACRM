import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalEditable,historicalEditorMarkup,historicalPatch,createHistoricalEditorSave} from '../order-intake-historical-editor.js';
import {renderOrderIntake} from '../order-intake-ui.js';
import {parseOrderIntakeRoute,orderIntakeHref} from '../order-intake-route.js';
import {projectSalesIntelligence} from '../order-intake-analytics.js';
const row={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',workspace_id:'work',record_kind:'legacy',revision:1,archived:null,historical_details_editable:true,source_key:'fixture',po_number:'PO-TEST',notes:'Original',status:'Working on it',currency:null,po_amount:'1.00900000000000000002',procurement_expenses:null,gross_profit:'-0.0001',financial_basis:'legacy_source_vat_unverified'};
test('historical edit availability follows deployed contract, never changes native editor',()=>{
 assert.equal(historicalEditable(row),true);
 for(const changed of [{historical_details_editable:undefined},{archived:true},{revision:null},{record_kind:'native'}])assert.equal(historicalEditable({...row,...changed}),false);
 const markup=historicalEditorMarkup(row);
 assert.match(markup,/Original import retained/);assert.match(markup,/1\.00900000000000000002/);
 assert.match(markup,/no conversion/);
 for(const section of ['all-orders','search']){
  const route=parseOrderIntakeRoute(orderIntakeHref(section));
  assert.match(renderOrderIntake({route,snapshot:{rows:[row],hasMore:false}}),/data-oi-action="row-edit"/);
  assert.doesNotMatch(renderOrderIntake({route,snapshot:{rows:[{...row,historical_details_editable:false}],hasMore:false}}),/data-oi-action="row-edit"/);
 }
 const route=parseOrderIntakeRoute(orderIntakeHref('all-orders',{},row.id));
 assert.match(renderOrderIntake({route,snapshot:{rows:[row],hasMore:false},record:{row}}),/data-oi-action="edit"/);
});
test('patch preserves exact financial text, null and zero, immutable identity and unchanged missing values',()=>{
 assert.deepEqual(historicalPatch(row,{notes:'',po_amount:row.po_amount,procurement_expenses:'',po_number:'ignored'}),{notes:null});
 assert.throws(()=>historicalPatch(row,{currency:'PHP'}),/Verify/);
 assert.deepEqual(historicalPatch(row,{currency:'USD',procurement_expenses:'0.00',confirmFinancialCorrection:'on'}),{currency:'USD',procurement_expenses:'0.00'});
 assert.throws(()=>historicalPatch(row,{currency:'usd',confirmFinancialCorrection:'on'}),/currency/);
 assert.throws(()=>historicalPatch(row,{po_amount:'1e3',confirmFinancialCorrection:'on'}),/decimal/);
 assert.throws(()=>historicalPatch(row,{po_date:'2026-02-30'}),/valid/);
 assert.throws(()=>historicalPatch(row,{po_date:'2026-12-02',delivery_date:'2026-12-01'}),/precede/);
 const p=projectSalesIntelligence([{...row,...historicalPatch(row,{currency:'USD',confirmFinancialCorrection:'on'})}]);
 assert.equal(p.total,1);assert.equal(p.finance[0].amount,row.po_amount);assert.equal(p.finance[0].basis,'historical');
});
test('historical correction requires authoritative revision and exact persisted values',async()=>{
 const patch={notes:'Corrected'};
 const actual={...row,...patch,revision:2};
 let calls=0;
 const client={updateHistoricalDetails:async(source,values)=>{calls++;assert.equal(source.revision,1);assert.deepEqual(values,patch);return actual;},detail:async()=>actual};
 const save=createHistoricalEditorSave({client,row});
 assert.equal(await save({notes:'Original'}),row);assert.equal(calls,0);
 assert.equal(await save(patch),actual);
 await assert.rejects(createHistoricalEditorSave({client:{...client,detail:async()=>({...actual,revision:3})},row})(patch),/reconciled/);
 await assert.rejects(createHistoricalEditorSave({client:{...client,updateHistoricalDetails:async()=>{throw Error('ORDER_INTAKE_REVISION_CONFLICT');}},row})(patch),/REVISION_CONFLICT/);
});
