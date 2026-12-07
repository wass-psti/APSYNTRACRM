import test from 'node:test';
import assert from 'node:assert/strict';
import {projectOrderIntakeRegistry} from '../apps/OrderIntake/registry-model.js';
import {filterOrderIntakeRows} from '../order-intake-read-state.js';
import {projectSalesIntelligence} from '../order-intake-analytics.js';
import {projectOrderIntakePipeline} from '../apps/OrderIntake/registry-model.js';
import {displayMoney} from '../apps/OrderIntake/registry-display.js';

const currencies=['PHP','USD','EUR','GBP','JPY','SGD','AUD','CAD'];
const rows=Object.freeze(Array.from({length:909},(_,i)=>Object.freeze({
 id:'33333333-3333-4333-8333-'+String(i+1).padStart(12,'0'),
 record_kind:'legacy',source_key:'fixture-'+i,revision:1,po_number:'PO-'+String(i+1).padStart(4,'0'),
 historical_client_name:'Fixture client '+(i%7),client_name:null,status:i%2?'Processed':'Working on it',
 currency:i%17===0?null:currencies[i%8],po_amount:i%19===0?null:'123.456789',
 gross_profit:i%23===0?null:'0.0001',procurement_expenses:'0.01',archived:false,
 company:'Company '+i%3,industry:'Industry '+i%4,account_manager:'Manager '+i%5,
 fiscal_year:2026,date_received:'2026-11-01',delivery_date:null
})));
const snapshot={rows,busy:false,hasMore:false,error:''};
const state={page:0,selected:new Set(),busy:false};
function project(section,filters={},tableState=state,source=snapshot){
 return projectOrderIntakeRegistry({route:{section,filters},snapshot:source,tableState});
}
test('909 historical identities retain exact ordering and bounded pages',()=>{
 const p=project('all-orders');
 assert.equal(p.filtered.length,909);assert.equal(p.page.pages,19);assert.equal(p.visibleRows.length,50);
 const last=project('all-orders',{}, {...state,page:100});
 assert.equal(last.page.page,18);assert.equal(last.visibleRows.length,9);
 const ids=Array.from({length:p.page.pages},(_,page)=>project('all-orders',{}, {...state,page}).visibleRows.map(r=>r.id)).flat();
 assert.deepEqual(ids,rows.map(r=>r.id));assert.equal(new Set(ids).size,909);
 assert.equal(project('search').visibleRows.length,25);assert.equal(project('archived').visibleRows.length,25);
});
test('all existing filters and sort modes retain original projection, exact decimals and nulls',()=>{
 const cases=[{q:'PO-0001'},{status:'Processed,Working on it'},{year:'2026'},{company:'Company 1'},
  {industry:'Industry 2'},{manager:'Manager 3'},{kind:'legacy'},{currency:'Unknown currency'},
  {currency:'PHP',minAmount:'123.456788',maxAmount:'123.456790'},{from:'2026-11-02'},
  {sort:'received-desc'},{sort:'received-asc'},{sort:'po-asc'},{sort:'amount-desc'}];
 for(const filters of cases)assert.deepEqual(project('search',filters).filtered,filterOrderIntakeRows(rows,filters));
 assert.equal(rows[1].po_amount,'123.456789');assert.equal(rows[0].po_amount,null);
});
test('dashboard uses full filtered collection and preserves unknowns and eight currencies',()=>{
 const p=project('dashboard');
 assert.deepEqual(p.dashboard,projectSalesIntelligence(rows));
 assert.equal(p.dashboard.total,909);assert.equal(p.dashboard.legacy,909);
 assert.equal(p.dashboard.unknownCurrency,54);assert.equal(p.visibleRows.length,10);
 assert.equal(new Set(p.dashboard.finance.map(g=>g.currency)).size,8);
 assert.ok(p.dashboard.finance.every(g=>g.basis==='historical'));
});
test('partial, busy and error snapshots remain nonready and selected set remains controller-owned',()=>{
 for(const source of [null,{...snapshot,hasMore:true},{...snapshot,busy:true},{...snapshot,error:'Unavailable'}]){
  const p=project('all-orders',{},state,source);assert.equal(Boolean(p.partial),true);assert.equal(p.ready,false);
 }
 const selected=new Set([rows[0].id]);
 const p=project('all-orders',{}, {...state,selected,busy:true});
 assert.equal(p.selected,selected);assert.equal(p.ready,false);assert.equal(selected.size,1);
});
test('native and historical values retain separate financial bases',()=>{
 const native={...rows[1],id:'native-fixture',record_kind:'native',currency:'PHP',po_amount:'100.00',gross_profit:'10.00'};
 const p=project('dashboard',{},state,{...snapshot,rows:[native,{...rows[2],currency:'PHP'}]});
 assert.equal(p.dashboard.native,1);assert.equal(p.dashboard.legacy,1);
 assert.deepEqual(p.dashboard.finance.map(g=>[g.basis,g.amount]),[['historical','123.456789'],['native','100.00']]);
});


test('shared workflow pipeline retains known, unknown and archived status counts',()=>{
 const pipelineRows=[
  {...rows[0],archived:false,status:'Working on it'},
  {...rows[1],archived:false,status:'Delayed'},
  {...rows[2],archived:false,status:'New historical status'},
  {...rows[3],archived:true,status:'Working on it'}
 ];
 const statuses=projectSalesIntelligence(pipelineRows).statuses;
 const pipeline=projectOrderIntakePipeline(pipelineRows,statuses);
 assert.equal(pipeline.total,3);
 assert.equal(pipeline.phases.find(phase=>phase.label==='Intake').count,1);
 assert.equal(pipeline.phases.find(phase=>phase.label==='Logistics').count,1);
 assert.equal(pipeline.phases.find(phase=>phase.label==='Other / unknown').count,1);
});

test('shared native and React money display preserves eight currencies, explicit zero and exact decimals',()=>{
 const expected=[['PHP','₱ 1,234.567890'],['USD','$ 1,234.567890'],['EUR','€ 1,234.567890'],
  ['GBP','GBP 1,234.567890'],['JPY','JPY 1,234.567890'],['SGD','SGD 1,234.567890'],
  ['AUD','AUD 1,234.567890'],['CAD','CAD 1,234.567890']];
 for(const [currency,value] of expected)assert.equal(displayMoney('1234.567890',currency),value);
 assert.equal(displayMoney('0.00','SGD'),'SGD 0.00');
 assert.equal(displayMoney(null,'PHP'),'—');
 assert.equal(displayMoney('123.456789',null),'123.456789 (currency unknown)');
});
