import test from 'node:test';
import assert from 'node:assert/strict';
import {OrderIntakeOperationalClient} from '../order-intake-operational-client.js';
import {canReadOrderIntakeOverview,readOrderIntakeOverview} from '../order-intake-overview-read.js';
import {createOrderIntakeReadState,filterOrderIntakeRows} from '../order-intake-read-state.js';
import {projectSalesIntelligence} from '../order-intake-analytics.js';
import {renderOrderIntake} from '../order-intake-ui.js';

const workspaceId='00000000-0000-4000-8000-000000000001';
const accountId='10000000-0000-4000-8000-000000000001';
const dashboard=(filters={},recordId=null)=>({section:'dashboard',recordId,filters});
const fixtures=Array.from({length:932},(_,i)=>({
  id:'20000000-0000-4000-8000-'+String(9000+i).padStart(12,'0'),
  workspace_id:workspaceId, record_kind:i%5===0?'native':'legacy',
  revision:1, source_key:'fixture-'+i, archived:i%41===0?true:i%5===0?false:null,
  date_received:i%7===0?null:i%3===0?'2025-11-13':'2026-12-01',
  fiscal_year:i%3===0?2025:2026, status:i%3===0?'Please select':'Processed',
  currency:i%5===0?'PHP':i%4===0?null:'USD', po_amount:i%5===0?'110.11':'4.753',
  procurement_expenses:i%5===0?'5.24':null, gross_profit:i%5===0?'92.18':'2.001',
  company:i%2===0?'Company / one, LTD.':'Company two', industry:'Engineering',
  po_number:'PO-'+i, account_manager:i%4===0?'Reviewer':null,
  buyer_in_charge:'Buyer', end_user_in_charge:'Engineer', client_name:'Client',
  historical_client_name:null, notes:'Original fixture details '+i,
  vat_classification:null,
}));
const defaultOrder=(a,b)=>
  Number(!a.date_received)-Number(!b.date_received)||
  (b.date_received??'').localeCompare(a.date_received??'')||b.id.localeCompare(a.id);
const active=fixtures.filter(row=>row.archived!==true).sort(defaultOrder);
function signedFixture({cap=1000, onRequest}={}) {
  const calls=[];
  const auth={isSignedIn:true,userId:accountId,authorized:async path=>{
    const url=new URL(path,'http://127.0.0.1');
    assert.equal(url.pathname,'/rest/v1/order_intake_operational_registry');
    const p=url.searchParams;
    assert.equal(p.get('workspace_id'),'eq.'+workspaceId);
    assert.equal(p.get('or'),'(archived.eq.false,archived.is.null)');
    assert.equal(p.get('order'),'date_received.desc.nullslast,id.desc,record_kind.asc');
    calls.push(p);
    await onRequest?.(p,auth);
    const rows=active.filter(row=>
      (!p.has('fiscal_year')||p.get('fiscal_year')==='eq.'+row.fiscal_year)&&
      (!p.has('company')||p.get('company')==='in.('+JSON.stringify(row.company)+')'));
    const from=Number(p.get('offset'));
    const page=rows.slice(from,from+Math.min(cap,Number(p.get('limit'))));
    return page.map(row=>p.has('select')?
      Object.fromEntries(p.get('select').split(',').map(column=>[column,row[column]])):{...row});
  }};
  return {client:new OrderIntakeOperationalClient({auth,api:{},workspaceId}),calls,auth};
}

test('dashboard projection keeps exact filtered totals and full data for its visible rows',async()=>{
  const filters={year:'2026',company:'Company / one, LTD.',sort:'received-desc'};
  const {client,calls}=signedFixture();
  const actual=await readOrderIntakeOverview(client,dashboard(filters));
  const expected=filterOrderIntakeRows(active,filters);
  const matched=filterOrderIntakeRows(actual,filters);
  assert.deepEqual(projectSalesIntelligence(matched),projectSalesIntelligence(expected));
  assert.deepEqual(matched.slice(0,10),expected.slice(0,10));
  assert.equal(actual.length,active.length);
  const fullQueries=calls.filter(p=>!p.has('select'));
  assert.equal(fullQueries.length,1);
  assert.equal(fullQueries[0].get('limit'),'10');
  assert.equal(fullQueries[0].get('company'),'in.("Company / one, LTD.")');
  assert.equal(fullQueries[0].get('fiscal_year'),'eq.2026');
  assert.deepEqual(calls.filter(p=>p.has('select')).map(p=>Number(p.get('offset'))),[0,active.length]);
  assert.equal(actual.filter(row=>Object.hasOwn(row,'notes')).length,10);
  // Keep the correct Dashboard route links and complete aggregate coverage.
  let props;
  const markup=renderOrderIntake({route:dashboard(filters),
    snapshot:{rows:actual,overview:true},onRegistryModel:value=>{props=value;}});
  assert.match(markup,/All available registry pages retrieved/);
  assert.deepEqual(props.model.dashboard,projectSalesIntelligence(expected));
  assert.match(markup,/View all orders/);
});

test('never presents a gateway-capped summary as complete and keeps archived orders out',async()=>{
  const {client,calls}=signedFixture({cap:400});
  const actual=await readOrderIntakeOverview(client,dashboard());
  assert.deepEqual(actual.map(row=>row.id),active.map(row=>row.id));
  assert.deepEqual(calls.filter(p=>p.has('select')).map(p=>Number(p.get('offset'))),[0,400,800,active.length]);
  assert.ok(actual.every(row=>row.archived!==true));
});

test('complex filters, saved records and non-dashboard routes keep the established full reader',()=>{
  assert.equal(canReadOrderIntakeOverview(dashboard()),true);
  for(const filters of [{q:'Pipe Ø 2'},{sort:'po-asc'},{sort:'amount-desc'},{year:'0001'},{currency:'USD'},{minAmount:'2.001'}]){
    assert.equal(canReadOrderIntakeOverview(dashboard(filters)),false);
  }
  assert.equal(canReadOrderIntakeOverview(dashboard({},active[0].id)),false);
  for(const section of ['workflow','search','all-orders','archived']){
    assert.equal(canReadOrderIntakeOverview({section,filters:{}}),false);
  }
});

test('does not publish a mixed recent page after a concurrent registry change',async()=>{
  const {client}=signedFixture();
  const read=client.read.bind(client);
  client.read=async p=>{
    const rows=await read(p);
    if(!p.has('select'))rows[0]={...rows[0],revision:6};
    return rows;
  };
  await assert.rejects(readOrderIntakeOverview(client,dashboard()),{code:'OI_OVERVIEW_CHANGED'});
});

test('clearing the active route drops stale results and stops extra page reads',async()=>{
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  const {client,calls}=signedFixture({onRequest:p=>p.has('select')?hold:undefined});
  let current=true, updates=0;
  const reader=createOrderIntakeReadState({
    clientFor:()=>client,isCurrent:()=>current,onChange:()=>{updates++;},
    completeRead:(c,isCurrent)=>readOrderIntakeOverview(c,dashboard(),isCurrent),
  });
  const pending=reader.open('actor|workspace',true);
  await Promise.resolve();
  assert.equal(calls.length,2);
  current=false;
  reader.clear();
  release();
  await pending;
  assert.equal(calls.length,2);
  assert.equal(updates,1);
  assert.equal(reader.read('actor|workspace'),null);
});

test('signed identity change fails the overview instead of exposing mixed rows',async()=>{
  const {client}=signedFixture({onRequest:(p,auth)=>{
    if(p.has('select'))auth.userId='10000000-0000-4000-8000-000000000002';
  }});
  await assert.rejects(readOrderIntakeOverview(client,dashboard()),/session changed/);
});

test('a concurrent edit can fall back without relaxing a signed failure',async()=>{
  const {client,calls}=signedFixture();
  function readerWith(error){
    return createOrderIntakeReadState({clientFor:()=>client,isCurrent:()=>true,onChange:()=>{},
      completeRead:async()=>{throw error;}});
  }
  const changed=readerWith(Object.assign(Error('Changed'),{code:'OI_OVERVIEW_CHANGED'}));
  await changed.open('fixture',true);
  assert.equal(changed.read('fixture').rows.length,active.length);
  assert.equal(changed.read('fixture').overview,undefined);
  assert.equal(calls.length,Math.ceil(active.length/100));

  calls.length=0;
  const denied=readerWith(Object.assign(Error('Access denied'),{status:403}));
  await denied.open('fixture',true);
  assert.equal(denied.read('fixture').error,'Access denied');
  assert.equal(calls.length,0);
});
