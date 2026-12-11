import test from 'node:test';
import assert from 'node:assert/strict';
import {renderFRTFinanceReadOnly} from '../frt-finance-ui.js';

const companies=[
 {code:'WAO',name:'Watchdog Automation OPC'},
 {code:'WASS',name:'Watchdog Automation Sales & Services'},
 {code:'PSTI',name:'PLC Systems Technik, Inc.'}
];
const cases=[
 {code:'WAO',requested:'0.00',spent:'0.00',total:0,pending:0,category:null,categoryAmount:'0.00'},
 {code:'WASS',requested:'123456.78',spent:'2345.67',total:7,pending:7,
  category:'WASS Synthetic Supplies',categoryAmount:'123456.78'},
 {code:'PSTI',requested:'65432.10',spent:'4321.00',total:3,pending:3,
  category:'PSTI Synthetic Equipment',categoryAmount:'65432.10'}
];

test('CP-FRT-UI-03C.M1 Executive Dashboard and OPEX stay company-scoped across WAO, WASS and PSTI',()=>{
 for(const company of cases){
  const result={
   status:'PASS',role:'GENERAL_MANAGER',companyCode:company.code,companies,
   summary:{total_requests:company.total,pending:company.pending,
    in_progress:0,completed:company.total-company.pending,pending_liquidation_count:0},
   analytics:{companyCode:company.code,requestedTotal:company.requested,spentTotal:company.spent,
    topCategories:company.category?[{category:company.category,requestedAmount:company.categoryAmount}]:[],
    monthlyTrend:[{month:'2026-12',requestedAmount:company.requested,spentAmount:company.spent}]},
   requests:[]
  };
  const executive=renderFRTFinanceReadOnly({result,view:'executive'});
  const opex=renderFRTFinanceReadOnly({result,view:'opex'});
  const requested=Number(company.requested).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const spent=Number(company.spent).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  assert.ok(executive.includes('aria-label="Executive Dashboard for '+company.code+'"'),company.code+' executive scope');
  assert.ok(opex.includes('aria-label="OPEX Analytics for '+company.code+'"'),company.code+' OPEX scope');
  assert.ok(executive.includes(requested),company.code+' requested total');
  assert.ok(opex.includes(requested),company.code+' OPEX requested total');
  assert.ok(executive.includes(spent),company.code+' spent total');
  assert.ok(opex.includes(spent),company.code+' OPEX spent total');
  assert.ok(executive.includes('No authoritative company budget source'),company.code+' budget disclosure');
  assert.ok(opex.includes('Company budget source not connected'),company.code+' OPEX budget disclosure');
  assert.match(executive,/data-action="frt-finance-view" data-view="executive"[^>]*aria-current="page"/);
  assert.match(opex,/data-action="frt-finance-view" data-view="opex"[^>]*aria-current="page"/);
  assert.match(executive,new RegExp('data-code="'+company.code+'"[^>]*aria-pressed="true"'));
  if(company.category){
   assert.ok(executive.includes(company.category),company.code+' category');
   assert.ok(opex.includes(company.category),company.code+' OPEX category');
  }else{
   assert.ok(executive.includes('No categorized request items'),'WAO empty category state');
   assert.ok(opex.includes('No categorized request items'),'WAO OPEX empty category state');
  }
  for(const other of cases.filter(item=>item.code!==company.code&&item.category)){
   assert.ok(!executive.includes(other.category),company.code+' must not show '+other.code+' categories');
   assert.ok(!opex.includes(other.category),company.code+' OPEX must not show '+other.code+' categories');
  }
  assert.doesNotMatch(executive,/>NaN<|>Infinity<|undefined/);
  assert.doesNotMatch(opex,/>NaN<|>Infinity<|undefined/);
 }
});
