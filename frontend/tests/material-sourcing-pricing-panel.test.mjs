import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 calculatePricingPreview,renderNativePricingPanel,renderPricingHistory,costMarkup,
 describeFxSnapshot,FX_PROVIDER,PRICING_FORMULA_CONTRACT
} from '../apps/MaterialSourcing/pricing-panel.js';
import {operationalColumns} from '../apps/MaterialSourcing/native-screen.js';

const base={quantity:'4',buyingPrice:'120.36',currency:'USD',shipping:'20',shipCurrency:'EUR',usd:'64.45',eur:'71',source:'Import'};

test('authoritative legacy formula converts buying and shipping currencies independently',()=>{
 const result=calculatePricingPreview(base);
 assert.deepEqual(result.costs,{
  php:'7757.20',shipPhp:'1420.00',landed:'9177.2',totalLanded:'36708.8',
  selling:'15509.468',vatIn:'69482.41664'
 });
 assert.equal(result.formulaVersion,'mrh-pricing-v1');
 assert.equal(result.formulaContract,PRICING_FORMULA_CONTRACT);
 const phpShipping=calculatePricingPreview({...base,shipCurrency:'PHP'});
 assert.equal(phpShipping.costs.shipPhp,'20');
 assert.equal(phpShipping.costs.landed,'7777.2');
 const eurBuying=calculatePricingPreview({...base,currency:'EUR'});
 assert.equal(eurBuying.costs.php,'8545.56');
 assert.equal(eurBuying.costs.shipPhp,'1420.00');
 assert.equal(eurBuying.costs.landed,'9965.56');
});

test('Local and Import formulas use landed cost and preserve unrounded selling VAT basis',()=>{
 const inputs={quantity:'1',buyingPrice:'10.075',currency:'PHP',shipping:'0.005',shipCurrency:'EUR',usd:'64.45',eur:'71'};
 const local=calculatePricingPreview({...inputs,source:'Local'});
 assert.deepEqual(local.costs,{
  php:'10.075',shipPhp:'0.36',landed:'10.435',totalLanded:'10.435',selling:'13.5655',vatIn:'15.19336'
 });
 const imported=calculatePricingPreview({...inputs,source:'Import'});
 assert.deepEqual(imported.costs,{
  php:'10.075',shipPhp:'0.36',landed:'10.435',totalLanded:'10.435',selling:'17.63515',vatIn:'19.751368'
 });
});

test('PHP-denominated amounts pass through while foreign conversions round to two decimals',()=>{
 const result=calculatePricingPreview({quantity:'1',buyingPrice:'10.075',currency:'USD',shipping:'0.005',shipCurrency:'EUR',usd:'64.45',eur:'71',source:'Local'});
 assert.deepEqual(result.costs,{php:'649.33',shipPhp:'0.36',landed:'649.69',totalLanded:'649.69',selling:'844.597',vatIn:'945.94864'});
 const phpPassThrough=calculatePricingPreview({quantity:'1',buyingPrice:'10.075',currency:'PHP',shipping:'0.005',shipCurrency:'PHP',usd:'64.45',eur:'71',source:'Local'});
 assert.deepEqual(phpPassThrough.costs,{php:'10.075',shipPhp:'0.005',landed:'10.08',totalLanded:'10.08',selling:'13.104',vatIn:'14.67648'});
});

test('all nine buying/shipping currency pairs and both sourcing channels are exact',()=>{
 const expected={
  PHP:{
   PHP:{php:'2',shipPhp:'1',landed:'3',totalLanded:'15',localSelling:'3.9',localVat:'21.84',importSelling:'5.07',importVat:'28.392'},
   USD:{php:'2',shipPhp:'64.25',landed:'66.25',totalLanded:'331.25',localSelling:'86.125',localVat:'482.3',importSelling:'111.9625',importVat:'626.99'},
   EUR:{php:'2',shipPhp:'71.49',landed:'73.49',totalLanded:'367.45',localSelling:'95.537',localVat:'535.0072',importSelling:'124.1981',importVat:'695.50936'}
  },
  USD:{
   PHP:{php:'128.50',shipPhp:'1',landed:'129.5',totalLanded:'647.5',localSelling:'168.35',localVat:'942.76',importSelling:'218.855',importVat:'1225.588'},
   USD:{php:'128.50',shipPhp:'64.25',landed:'192.75',totalLanded:'963.75',localSelling:'250.575',localVat:'1403.22',importSelling:'325.7475',importVat:'1824.186'},
   EUR:{php:'128.50',shipPhp:'71.49',landed:'199.99',totalLanded:'999.95',localSelling:'259.987',localVat:'1455.9272',importSelling:'337.9831',importVat:'1892.70536'}
  },
  EUR:{
   PHP:{php:'142.98',shipPhp:'1',landed:'143.98',totalLanded:'719.9',localSelling:'187.174',localVat:'1048.1744',importSelling:'243.3262',importVat:'1362.62672'},
   USD:{php:'142.98',shipPhp:'64.25',landed:'207.23',totalLanded:'1036.15',localSelling:'269.399',localVat:'1508.6344',importSelling:'350.2187',importVat:'1961.22472'},
   EUR:{php:'142.98',shipPhp:'71.49',landed:'214.47',totalLanded:'1072.35',localSelling:'278.811',localVat:'1561.3416',importSelling:'362.4543',importVat:'2029.74408'}
  }
 };
 for(const currency of ['PHP','USD','EUR']){
  for(const shipCurrency of ['PHP','USD','EUR']){
   for(const source of ['Local','Import']){
    const result=calculatePricingPreview({quantity:'5',buyingPrice:'2',currency,shipping:'1',shipCurrency,usd:'64.25',eur:'71.49',source});
    const row=expected[currency][shipCurrency];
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
 assert.equal(result.costs.landed,'9177.2');
 assert.equal(result.costs.selling,null);
 assert.equal(result.costs.vatIn,null);
 assert.equal(calculatePricingPreview({...base,buyingPrice:'0',shipping:'0'}).costs.vatIn,'0');
});

test('invalid and incomplete values retain exact decimal input rules',()=>{
 assert.equal(calculatePricingPreview({...base,usd:null}).status,'incomplete');
 assert.equal(calculatePricingPreview({...base,quantity:'0',usd:null}).status,'invalid');
 for(const value of ['1e3','1\n','1.1234567','01','-1',1])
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
 assert.equal(result.costs.totalLanded,'9999999999999999999800000000.000000000001');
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
 assert.match(html,/Ship\. PHP\/unit uses Ship\. Cur/);
 assert.match(html,/data-pricing-save hidden disabled/);
 assert.match(html,/&lt;img/);
 assert.doesNotMatch(html,/<img/);
 const displayed=costMarkup({costs:{php:'7757.20',shipPhp:'1420.00',landed:'9177.2',totalLanded:'36708.8',selling:'15509.468',vatIn:'69482.41664'}});
 assert.match(displayed,/₱7,757\.20/);
 assert.match(displayed,/₱1,420\.00/);
 assert.match(displayed,/₱9,177\.20/);
 assert.match(displayed,/₱36,708\.80/);
 assert.match(displayed,/₱15,509\.468/);
 assert.match(displayed,/₱69,482\.41664/);
 assert.match(renderPricingHistory([{formulaVersion:'mrh-pricing-v1',recordedAt:'2026-01-01',calculation:{formulaContract:PRICING_FORMULA_CONTRACT,status:'complete',costs:{php:'1.00'}}}]),/Legacy Material Sourcing formula/);
 assert.match(renderPricingHistory([{formulaVersion:'mrh-pricing-v1',recordedAt:'2026-01-01',calculation:{status:'complete',costs:{php:'1.00'}}}]),/Previously saved formula contract/);
 assert.doesNotMatch(renderPricingHistory([{formulaVersion:'<img>',recordedAt:'2026-01-01',calculation:{status:'complete',costs:{php:'1.00'}}}]),/<img>/);
});

test('native panel is mounted only after signed commercial read and existing save is retained',()=>{
 const app=readFileSync('frontend/app.js','utf8'),detail=readFileSync('frontend/material-sourcing-detail-tabs.js','utf8');
 assert.match(detail,/data-mrh-pricing-host/);
 assert.match(app,/readProtectedSourcingItem\(input\)[\s\S]*?mountOperationalPricingPanel\(pricingHost/);
 assert.match(app,/saveMaterialSourcingAtomic\(\{\.\.\.input,publicChanges,privateChanges:changes\}\)/);
 const module=readFileSync('frontend/apps/MaterialSourcing/operational-pricing-panel.js','utf8');
 assert.doesNotMatch(module,/localStorage|sessionStorage|indexedDB/);
 assert.match(module,/mrh_save_pricing_atomic/);
});

test('PostgreSQL oracle parity for all generated reference and edge cases',{skip:!process.env.MRH_PRICING_ORACLE},()=>{
 const cases=readFileSync(process.env.MRH_PRICING_ORACLE,'utf8').trim().split('\n').map(JSON.parse);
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
 assert.match(source,/api\.rpc\('mrh_capture_latest_fx',\{p_item:input\.itemId\}\)/);
 assert.match(source,/apply\(result,receipt\.snapshotId,false\)/);
 assert.doesNotMatch(source,/api\.frankfurter\.dev|fetch\(/);
});
