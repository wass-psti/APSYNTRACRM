import test from 'node:test';
import assert from 'node:assert/strict';
import {id,userId,workspaceId} from '../../scripts/fixtures/cp-ms-crm-03-fixture.mjs';
import {compareProcurementQuotes,compareProcurementQuotesPhp,readProcurementComparisonForex,readProcurement,applyProcurementCommand} from '../apps/MaterialSourcing/procurement-contract.js';
const itemId=id(700),rfqId=id(701),operationId=id(702);
const q={id:id(703),revision:1,quantity:'5',unit_price:'100.25',shipping_total:'10.25',currency:'PHP',shipping_currency:'PHP',tax_basis:'tax_exclusive',issued_on:'2026-11-28',valid_until:'2026-12-31'};
const q2={...q,id:id(704),unit_price:'99.75'};
const options={asOf:'2026-11-28'};
test('exact decimal same-basis quotation totals compare without FX or rounded float arithmetic',()=>{
 assert.deepEqual(compareProcurementQuotes([q,q2],options),{comparable:true,currency:'PHP',taxBasis:'tax_exclusive',totals:[{id:q2.id,quotedTotal:'509.00000000'},{id:q.id,quotedTotal:'511.50000000'}]});
});
test('mixed currencies, shipping bases, tax bases, quantities and expired quotes cannot rank as comparable',()=>{
 for(const change of [{currency:'USD'},{shipping_currency:'EUR'},{tax_basis:'tax_inclusive'},{quantity:'3'},{valid_until:'2026-11-27'},{issued_on:'2026-11-29'}])
  assert.equal(compareProcurementQuotes([q,{...q2,...change}],options).comparable,false);
 assert.equal(compareProcurementQuotes([q],options).comparable,false);
 assert.throws(()=>compareProcurementQuotes([q,{...q2,quantity:'-1'}],options));
});
function fixture(){
 const calls=[];
 const auth={isSignedIn:true,userId,getVerifiedUser:async()=>({id:userId})};
 const row={rfq_id:rfqId,revision:1,command:'create',snapshot:{status:'open',quotes:[],selection:null}};
 const api={context:async()=>({user_id:userId,workspace_id:workspaceId,profile:{status:'active'}}),
  allowed:async()=>true,rpc:async(name,args)=>{
   calls.push([name,args]);
   if(name==='material_request_hub_bootstrap')return {workspaceId,role:'ADMIN'};
   if(name==='mrh_procurement_apply')return {rfq_id:rfqId,operation_id:operationId,revision:1,replayed:false};
   if(name==='mrh_procurement_read')return {item_id:itemId,rows:[row],has_more:false};
   throw Error('unexpected call');
  }};
 return {scope:{api,auth,workspaceId,itemId},calls,row};
}
const command={rfqId,operationId,expectedRevision:0,command:'create',payload:{reference:'RFQ-TEST',issued_on:'2026-11-28',due_on:'2026-12-05'}};
test('candidate signed apply uses reviewed operation ID once and verifies exact historical revision',async()=>{
 const f=fixture(),result=await applyProcurementCommand(f.scope,command);
 assert.equal(result.row.revision,1);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_procurement_apply').length,1);
 assert.equal(f.calls.find(c=>c[0]==='mrh_procurement_apply')[1].p_operation,operationId);
 assert.equal(f.calls.find(c=>c[0]==='mrh_procurement_read')[1].p_before_revision,2);
});
test('failed readback never replays committed mutation',async()=>{
 const f=fixture();f.row.revision=2;
 await assert.rejects(applyProcurementCommand(f.scope,command),/readback unavailable/);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_procurement_apply').length,1);
});
test('invalid selection revision and wrong material page fail closed',async()=>{
 const f=fixture();f.row.snapshot={status:'selected',quotes:[q],selection:{quote_id:q.id,quote_revision:2}};
 await assert.rejects(readProcurement(f.scope),/selected quotation revision/);
});
test('route departure prevents mutation and readback',async()=>{
 const f=fixture();
 await assert.rejects(applyProcurementCommand({...f.scope,isCurrent:()=>false},command),/view changed/);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_procurement_apply').length,0);
});

const forex={boardId:'3419881a-a980-4df4-89de-28a467955148',workspaceId,provider:'CRM FOREX board',usd:{itemId:id(900),rate:'64.25000000',date:'2026-10-19'},eur:{itemId:id(901),rate:'71.49000000',date:'2026-11-29'}};
const mixed={...q,quantity:'10',unit_price:'100',shipping_total:'200',currency:'USD',shipping_currency:'USD'};
const mixed2={...q2,quantity:'10',unit_price:'95',shipping_total:'150',currency:'EUR',shipping_currency:'EUR'};
const mixed3={...q,id:id(705),quantity:'10',unit_price:'7000',shipping_total:'5000'};
const phpOptions={asOf:'2026-11-29',forex,workspaceId};
test('same observations normalize cross-currency quoted totals with freight once',()=>{
 const result=compareProcurementQuotesPhp([mixed,mixed2,mixed3],phpOptions);
 assert.deepEqual(result.totals.map(t=>t.quotedTotal),['75000.00','77100.00','78639.00']);
 assert.equal(result.forex,forex);
 assert.equal(compareProcurementQuotesPhp([{...mixed,shipping_currency:'EUR'},mixed2],phpOptions).totals[0].quotedTotal,'78548.00');
});
test('mixed tax basis, quantity, expired and invalid terms cannot rank',()=>{
 for(const patch of [{tax_basis:'tax_inclusive'},{quantity:'9'},{valid_until:'2026-11-28'},{currency:'GBP'},{shipping_currency:'GBP'},{valid_until:'2026-02-31'}])
  assert.equal(compareProcurementQuotesPhp([mixed,{...mixed2,...patch}],phpOptions).comparable,false);
 assert.throws(()=>compareProcurementQuotesPhp([mixed,mixed2],{...phpOptions,workspaceId:id(999)}));
});
test('comparison rate read uses existing signed FOREX RPC only',async()=>{
 const f=fixture(),original=f.scope.api.rpc;
 f.scope.api.rpc=async(name,args)=>{if(name==='mrh_read_forex_board_rates'){f.calls.push([name,args]);return forex;}return original(name,args);};
 assert.deepEqual(await readProcurementComparisonForex(f.scope),forex);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_read_forex_board_rates').length,1);
 assert.equal(f.calls.filter(c=>c[0]==='mrh_procurement_apply').length,0);
});
