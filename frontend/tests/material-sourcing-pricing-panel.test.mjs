import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 calculatePricingPreview,renderNativePricingPanel,renderPricingHistory,costMarkup,
 describeFxSnapshot,FX_PROVIDER,PRICING_FORMULA_CONTRACT
} from '../apps/MaterialSourcing/pricing-panel.js';
import {operationalColumns} from '../apps/MaterialSourcing/native-screen.js';

const base={quantity:'4',buyingPrice:'120.36',currency:'USD',shipping:'20',shipCurrency:'EUR',usd:'64.45',eur:'71',source:'Import'};

test('authoritative legacy formula uses Currency for both conversions and raw shipping for landed cost',()=>{
 const result=calculatePricingPreview(base);
 assert.deepEqual(result.costs,{
  php:'7757.20',shipPhp:'1289.00',landed:'7777.2',totalLanded:'31108.8',
  selling:'13143.468',vatIn:'58882.73664'
 });
 assert.equal(result.formulaVersion,'mrh-pricing-v1');
 assert.equal(result.formulaContract,PRICING_FORMULA_CONTRACT);
 const differentShipDropdown=calculatePricingPreview({...base,shipCurrency:'PHP'});
 assert.equal(differentShipDropdown.costs.shipPhp,result.costs.shipPhp);
 assert.equal(differentShipDropdown.costs.landed,result.costs.landed);
 const eurBuying=calculatePricingPreview({...base,currency:'EUR'});
 assert.equal(eurBuying.costs.php,'8545.56');
 assert.equal(eurBuying.costs.shipPhp,'1420.00');
 assert.equal(eurBuying.costs.landed,'8565.56');
});

test('Local and Import formulas preserve the exact multiplication order and unrounded totals',()=>{
 const inputs={quantity:'1',buyingPrice:'10.075',currency:'PHP',shipping:'0.005',shipCurrency:'EUR',usd:'64.45',eur:'71'};
 const local=calculatePricingPreview({...inputs,source:'Local'});
 assert.deepEqual(local.costs,{
  php:'10.08',shipPhp:'0.01',landed:'10.085',totalLanded:'10.085',selling:'13.1105',vatIn:'14.68376'
 });
 const imported=calculatePricingPreview({...inputs,source:'Import'});
 assert.deepEqual(imported.costs,{
  php:'10.08',shipPhp:'0.01',landed:'10.085',totalLanded:'10.085',selling:'17.04365',vatIn:'19.088888'
 });
});

test('all buying and Ship. Cur dropdown combinations use the main Currency for shipping conversion',()=>{
 const expected={
  PHP:{php:'2.00',shipPhp:'1.00',landed:'3',totalLanded:'15',localSelling:'3.9',localVat:'21.84',importSelling:'5.07',importVat:'28.392'},
  USD:{php:'128.50',shipPhp:'64.25',landed:'129.5',totalLanded:'647.5',localSelling:'168.35',localVat:'942.76',importSelling:'218.855',importVat:'1225.588'},
  EUR:{php:'142.98',shipPhp:'71.49',landed:'143.98',totalLanded:'719.9',localSelling:'187.174',localVat:'1048.1744',importSelling:'243.3262',importVat:'1362.62672'}
 };
 for(const currency of ['PHP','USD','EUR']){
  for(const shipCurrency of ['PHP','USD','EUR']){
   for(const source of ['Local','Import']){
    const result=calculatePricingPreview({quantity:'5',buyingPrice:'2',currency,shipping:'1',shipCurrency,usd:'64.25',eur:'71.49',source});
    const row=expected[currency];
    assert.equal(result.costs.php,row.php,JSON.stringify({currency,shipCurrency,source}));
    assert.equal(result.costs.shipPhp,row.shipPhp,JSON.stringify({currency,shipCurrency,source}));
    assert.equal(result.costs.landed,row.landed,JSON.stringify({currency,shipCurrency,source}));
    assert.equal(result.costs.totalLanded,row.totalLanded,JSON.stringify({currency,shipCurrency,source}));
    assert.equal(result.costs.selling,source==='Local'?row.localSelling:row.importSelling);
    assert.equal(result.costs.vatIn,source==='Local'?row.localVat:row.importVat);
   }
  }
 }
});

test('unknown source keeps landed calculations but does not invent selling values',()=>{
 const result=calculatePricingPreview({...base,source:'Unknown'});
 assert.equal(result.status,'partial');
 assert.equal(result.costs.landed,'7777.2');
 assert.equal(result.costs.selling,null);
 assert.equal(result.costs.vatIn,null);
 assert.equal(calculatePricingPreview({...base,buyingPrice:'0',shipping:'0'}).costs.vatIn,'0');
});

test('invalid and incomplete values retain exact decimal input rules',()=>{
 assert.equal(calculatePricingPreview({...base,usd:null}).status,'incomplete');
 assert.equal(calculatePricingPreview({...base,quantity:'0',usd:null}).status,'invalid');
 for(const value of ['1e3','1\\n','1.1234567','01','-1',1])
  assert.equal(calculatePricingPreview({...base,shipping:value}).status,'invalid');
 assert.equal(calculatePricingPreview({...base,shipCurrency:'GBP'}).status,'invalid');
 assert.equal(calculatePricingPreview({...base,currency:'GBP'}).status,'invalid');
 assert.equal(calculatePricingPreview({...base,source:'Other'}).status,'partial');
 assert.equal(calculatePricingPreview({...base,source:'Other'}).costs.selling,null);
});

test('large decimal quantities remain exact without floating-point coercion',()=>{
 const result=calculatePricingPreview({
  ...base,quantity:'99999999999999.999999',buyingPrice:'99999999999999.999999',
  currency:'PHP',shipping:'0',shipCurrency:'PHP',source:'Local'
 });
 assert.equal(result.costs.totalLanded,'9999999999999999999900000000');
});

test('all 14 legacy fields map to the native CRM pricing columns',()=>{
 const actual=new Map(operationalColumns);
 const expected=[
  ['source','Source type'],['quantity','Qty'],['selling','Selling VAT-ex/unit'],
  ['buyingPrice','Buying price'],['currency','Currency'],['php','PHP equiv'],
  ['usd','Stored USD rate'],['eur','Stored EUR rate'],['shipping','Shipping/unit'],
  ['shipCurrency','Ship. cur'],['shipPhp','Ship. PHP/unit'],['landed','Landed cost'],
  ['totalLanded','Total landed'],['vatIn','Total selling VAT-in']
 ];
 assert.equal(expected.length,14);
 for(const [key,label] of expected)assert.equal(actual.get(key),label,key);
});

test('native pricing markup preserves manual selling separately and explains legacy currency semantics',()=>{
 const html=renderNativePricingPanel({quantity:'4',source:'Import'},{'Buying Price':{value:'<img src=x>'},'Selling Price (VAT-EX)':{value:12}});
 assert.match(html,/estimation only/);
 assert.match(html,/Legacy manual selling price/);
 assert.match(html,/Ship\. PHP\/unit uses the main Currency field/);
 assert.match(html,/data-pricing-save hidden disabled/);
 assert.match(html,/&lt;img/);
 assert.doesNotMatch(html,/<img/);
 assert.match(costMarkup({costs:{selling:'13143.468',vatIn:'58882.73664'}}),/₱13,143\.468/);
 assert.match(costMarkup({costs:{selling:'13143.468',vatIn:'58882.73664'}}),/₱58,882\.73664/);
 assert.match(renderPricingHistory([{formulaVersion:'mrh-pricing-v1',recordedAt:'2026-01-01',calculation:{formulaContract:PRICING_FORMULA_CONTRACT,status:'complete',costs:{php:'1.00'}}}]),/Legacy Material Sourcing formula/);
 assert.match(renderPricingHistory([{formulaVersion:'mrh-pricing-v1',recordedAt:'2026-01-01',calculation:{status:'complete',costs:{php:'1.00'}}}]),/Previously saved formula contract/);
 assert.doesNotMatch(renderPricingHistory([{formulaVersion:'<img>',recordedAt:'2026-01-01',calculation:{status:'complete',costs:{php:'1.00'}}}]),/<img>/);
});

test('native panel is mounted only after signed commercial read and existing save is retained',()=>{
 const app=readFileSync('frontend/app.js','utf8'),detail=readFileSync('frontend/material-sourcing-detail-tabs.js','utf8');
 assert.match(detail,/data-mrh-pricing-host/);
 assert.match(app,/readProtectedSourcingItem\\(input\\)[\\s\\S]*?mountOperationalPricingPanel\\(pricingHost/);
 assert.match(app,/saveMaterialSourcingAtomic\\(\\{\\.\\.\\.input,publicChanges,privateChanges:changes\\}\\)/);
 const module=readFileSync('frontend/apps/MaterialSourcing/operational-pricing-panel.js','utf8');
 assert.doesNotMatch(module,/localStorage|sessionStorage|indexedDB/);
 assert.match(module,/mrh_save_pricing_atomic/);
});

test('PostgreSQL oracle parity for all generated reference and edge cases',{skip:!process.env.MRH_PRICING_ORACLE},()=>{
 const cases=readFileSync(process.env.MRH_PRICING_ORACLE,'utf8').trim().split('\\n').map(JSON.parse);
 assert.equal(cases.length,104);
 for(const {input,result} of cases)assert.deepEqual(calculatePricingPreview(input),result,JSON.stringify(input));
});

test('FX acquisition remains explicit and daily reference rates retain provenance',()=>{
 const html=renderNativePricingPanel({},{});
 assert.match(html,/data-pricing-fetch hidden disabled/);
 assert.match(html,/Daily reference rates, not live market/);
 const label=describeFxSnapshot({provider:FX_PROVIDER,observedAt:'2026-11-27T00:00:00+00:00',usd:'64.45000000',eur:'71.12345678',snapshotId:'test'});
 assert.match(label,/observation date 2026-11-27/);
 assert.doesNotMatch(label,/00:00:00/);
 const source=readFileSync('frontend/apps/MaterialSourcing/pricing-panel.js','utf8');
 assert.match(source,/api\\.rpc\\('mrh_capture_latest_fx',\\{p_item:input\\.itemId\\}\\)/);
 assert.match(source,/apply\\(result,receipt\\.snapshotId,false\\)/);
 assert.doesNotMatch(source,/api\\.frankfurter\\.dev|fetch\\(/);
});
