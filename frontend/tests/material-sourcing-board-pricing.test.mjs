import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBoardPricing,paintBoardPricing,loadBoardPricing} from '../apps/MaterialSourcing/pricing-projection.js';
const scope={boardId:'board',workspaceId:'workspace'};
const costs={php:'0.00',shipPhp:'0.00',landed:'0.00',totalLanded:'0.00',selling:'0.00',vatIn:'0.00'};
const payload=()=>({...scope,coverage:{total:2,current:1,missing:1,stale:0,partial:0,incomplete:0,unavailable:0},
 totals:{buying:'0.00',shipping:'0.00',landed:'0.00',sellingVatIn:'0.00'},
 rows:[{itemId:'a',state:'current',pricingVersionId:'v',fxSnapshotId:'f',formulaVersion:'mrh-pricing-v1',costs:{...costs},previewStatus:null,previewCosts:null},
  {itemId:'b',state:'missing',costs:null,previewStatus:'unavailable',previewCosts:null}],
 previewFx:null,
 latestFx:{snapshotId:'f',provider:'Synthetic',provenance:'provider_reported',observationRef:'ref',observedAt:'2026-01-01T00:00:00Z',retrievedAt:'2026-01-02T00:00:00Z',usd:'63.72900000',eur:'69.82800000'}});
test('exact decimal strings and explicit zero are preserved',()=>{
 const p=payload();p.totals.buying='9007199254740993.01';
 assert.equal(validateBoardPricing(p,scope).totals.buying,'9007199254740993.01');
 assert.equal(p.rows[0].costs.php,'0.00');
});
test('scope, duplicate rows, coverage, numeric coercion and provenance fail closed',()=>{
 for(const corrupt of [
  p=>{p.workspaceId='other';},p=>{p.rows[1].itemId='a';},
  p=>{p.coverage.missing=2;},p=>{p.rows[0].costs.php=0;},
  p=>{p.totals.buying=0;},p=>{p.latestFx.provenance='legacy_unverified';},
  p=>{p.rows[1].costs={php:'0.00'};}
 ]){const p=payload();corrupt(p);assert.throws(()=>validateBoardPricing(p,scope));}
});
test('no eligible price is null, not zero; partial selling remains unavailable',()=>{
 const p=payload();p.rows[0].state='partial';p.rows[0].costs.selling=null;p.rows[0].costs.vatIn=null;
 p.coverage.current=0;p.coverage.partial=1;
 p.totals={buying:null,shipping:null,landed:null,sellingVatIn:null};
 assert.equal(validateBoardPricing(p,scope).totals.buying,null);
 p.totals.buying='0.00';assert.throws(()=>validateBoardPricing(p,scope));
});
function node(dataset={}){return {dataset,textContent:'',title:'',isConnected:true};}
function fixture(){
 const derived=['php','shipPhp','landed','totalLanded','selling','vatIn'].map(msDerived=>node({msDerived}));
 const state=node(),metric=node({msFinancialValue:'buying'}),fx=node(),coverage=node(),status=node();
 const row={dataset:{msItem:'a'},querySelectorAll:()=>derived,querySelector:()=>state};
 const host={isConnected:true,querySelectorAll:s=>s==='tr[data-ms-item]'?[row]:s==='[data-ms-derived]'?derived:s==='[data-ms-pricing-state]'?[state]:[metric],
 querySelector:s=>({'[data-ms-fx-summary]':fx,'[data-ms-coverage]':coverage,'[data-ms-pricing-status]':status}[s])};
 const button={disabled:false,isConnected:true,closest:()=>host};
 return {host,button,derived,state,metric,fx,coverage,status};
}
test('one board request paints exact totals and clears values on failure',async()=>{
 const f=fixture();let calls=0;
 const api={rpc:async(name,args)=>{calls++;assert.equal(name,'mrh_pricing_board_projection');assert.deepEqual(args,{p_board_id:'board'});return payload();}};
 assert.equal(await loadBoardPricing(f.button,{api,...scope,isCurrent:()=>true}),true);
 assert.equal(calls,1);assert.deepEqual(f.derived.map(el=>el.textContent),Array(6).fill('₱0.00'));assert.equal(f.metric.textContent,'₱0.00');
 assert.match(f.fx.textContent,/Synthetic/);assert.match(f.coverage.textContent,/1 of 2 current/);
 assert.equal(await loadBoardPricing(f.button,{api:{rpc:async()=>{throw Error('offline');}},...scope,isCurrent:()=>true}),false);
 assert.equal(f.metric.textContent,'—');assert.ok(f.derived.every(el=>el.textContent==='—'));assert.match(f.status.textContent,/unavailable/);
});
test('late response is discarded after route leaves',async()=>{
 const f=fixture();let resolve;let current=true;
 const pending=loadBoardPricing(f.button,{api:{rpc:()=>new Promise(r=>{resolve=r;})},...scope,isCurrent:()=>current});
 current=false;resolve(payload());assert.equal(await pending,false);assert.equal(f.metric.textContent,'—');
});

test('board pricing projection renders unrounded legacy totals without numeric coercion',()=>{
 const p=payload();
 p.rows[0].costs={php:'7757.20',shipPhp:'1420.00',landed:'9177.2',totalLanded:'36708.8',selling:'15509.468',vatIn:'69482.41664'};
 p.totals={buying:'31028.80',shipping:'5680.00',landed:'36708.8',sellingVatIn:'69482.41664'};
 const f=fixture();
 paintBoardPricing(f.host,p);
 assert.deepEqual(f.derived.map(el=>el.textContent),[
  '₱7,757.20','₱1,420.00','₱9,177.20','₱36,708.80','₱15,509.468','₱69,482.41664'
 ]);
 assert.equal(f.metric.textContent,'₱31,028.80');
});


const boardFx=()=>({
 boardId:'3419881a-a980-4df4-89de-28a467955148',workspaceId:'workspace',provider:'CRM FOREX board',
 usd:{itemId:'11111111-1111-4111-8111-111111111111',date:'2026-11-29',rate:'64.25000000'},
 eur:{itemId:'22222222-2222-4222-8222-222222222222',date:'2026-11-29',rate:'71.49000000'}
});
function multiFixture(ids){
 const rows=ids.map(id=>{
  const derived=['php','shipPhp','landed','totalLanded','selling','vatIn'].map(msDerived=>node({msDerived}));
  const state=node();
  return {element:{dataset:{msItem:id},querySelectorAll:()=>derived,querySelector:()=>state},derived,state};
 });
 const metric=node({msFinancialValue:'buying'}),fx=node(),coverage=node();
 const host={
  querySelectorAll:s=>s==='tr[data-ms-item]'?rows.map(row=>row.element):s==='[data-ms-financial-value]'?[metric]:[],
  querySelector:s=>({'[data-ms-fx-summary]':fx,'[data-ms-coverage]':coverage}[s]||null)
 };
 return {host,rows,metric,fx,coverage};
}
test('live preview payload requires exact FOREX board provenance and decimal strings',()=>{
 const p=payload();
 p.rows[1].previewStatus='complete';
 p.rows[1].previewCosts={...costs};
 p.previewFx=boardFx();
 assert.equal(validateBoardPricing(p,scope).rows[1].previewCosts.php,'0.00');
 for(const corrupt of [
  value=>{value.previewFx.boardId='other';},
  value=>{value.previewFx.usd.rate=64.25;},
  value=>{value.rows[1].previewCosts.php=0;},
  value=>{value.rows[1].previewCosts=null;},
  value=>{value.rows[0].previewStatus='complete';value.rows[0].previewCosts={...costs};}
 ]){
  const value=payload();value.rows[1].previewStatus='complete';value.rows[1].previewCosts={...costs};value.previewFx=boardFx();
  corrupt(value);assert.throws(()=>validateBoardPricing(value,scope));
 }
});
test('stale and missing materials display non-persistent previews while totals remain saved-only',()=>{
 const p=payload();
 p.coverage={total:4,current:1,missing:2,stale:1,partial:0,incomplete:0,unavailable:0};
 p.rows=[
  {itemId:'saved',state:'current',pricingVersionId:'saved-v',fxSnapshotId:'saved-fx',formulaVersion:'mrh-pricing-v1',costs:{...costs,php:'5',shipPhp:'0',landed:'5',totalLanded:'5',selling:'6.5',vatIn:'7.28'},previewStatus:null,previewCosts:null},
  {itemId:'stale',state:'stale',pricingVersionId:'old-v',fxSnapshotId:'old-fx',formulaVersion:'mrh-pricing-v1',costs:null,previewStatus:'complete',
   previewCosts:{php:'0.3',shipPhp:'0.2',landed:'0.5',totalLanded:'2',selling:'0.65',vatIn:'2.912'}},
  {itemId:'missing',state:'missing',pricingVersionId:null,fxSnapshotId:null,formulaVersion:null,costs:null,previewStatus:'complete',
   previewCosts:{php:'64.25',shipPhp:'35.75',landed:'100',totalLanded:'200',selling:'169',vatIn:'378.56'}},
  {itemId:'incomplete',state:'missing',pricingVersionId:null,fxSnapshotId:null,formulaVersion:null,costs:null,previewStatus:'incomplete',previewCosts:null}
 ];
 p.totals={buying:'5.00',shipping:'0.00',landed:'5',sellingVatIn:'7.28'};
 p.previewFx=boardFx();
 validateBoardPricing(p,scope);
 const f=multiFixture(['saved','stale','missing','incomplete']);
 paintBoardPricing(f.host,p);
 assert.deepEqual(f.rows[1].derived.map(cell=>cell.textContent),['₱0.30','₱0.20','₱0.50','₱2.00','₱0.65','₱2.912']);
 assert.deepEqual(f.rows[2].derived.map(cell=>cell.textContent),['₱64.25','₱35.75','₱100.00','₱200.00','₱169.00','₱378.56']);
 assert.ok(f.rows[3].derived.every(cell=>cell.textContent==='—'));
 assert.match(f.rows[1].state.textContent,/live preview \(not saved\)/);
 assert.match(f.rows[2].state.title,/Live preview only — not saved/);
 assert.match(f.rows[3].state.textContent,/required inputs missing/);
 assert.equal(f.metric.textContent,'₱5.00');
 assert.match(f.coverage.textContent,/previews are not saved and are excluded from totals/);
});
test('partial preview preserves known costs and leaves source-dependent selling blank',()=>{
 const p=payload();
 p.rows[1].previewStatus='partial';
 p.rows[1].previewCosts={php:'1',shipPhp:'2',landed:'3',totalLanded:'3',selling:null,vatIn:null};
 p.previewFx=boardFx();
 assert.equal(validateBoardPricing(p,scope).rows[1].previewCosts.selling,null);
});

test('legacy saved-only projection payload remains compatible during RPC rollout',()=>{
 const p=payload();
 delete p.previewFx;
 for(const row of p.rows){delete row.previewStatus;delete row.previewCosts;}
 assert.equal(validateBoardPricing(p,scope).rows[1].state,'missing');
 const f=multiFixture(['b']);
 paintBoardPricing(f.host,p);
 assert.equal(f.rows[0].state.textContent,'No saved pricing');
});
