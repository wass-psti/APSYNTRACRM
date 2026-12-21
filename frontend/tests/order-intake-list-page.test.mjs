import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthClient} from '../session.js';
import {OrderIntakeOperationalClient} from '../order-intake-operational-client.js';
import {
  canPageOrderIntake,createOrderIntakeListState,readOrderIntakeListFacets,
  readOrderIntakeListPage,readAllMatchingOrderIntakeRows,
} from '../order-intake-list-page.js';
import {filterOrderIntakeRows} from '../order-intake-read-state.js';
import {orderExportCsv} from '../order-intake-search.js';
import {renderOrderIntake} from '../order-intake-ui.js';

const workspaceId='00000000-0000-4000-8000-000000000001';
const active=Array.from({length:909},(_,index)=>({
  id:'20000000-0000-4000-8000-'+String(9000-index).padStart(12,'0'),
  workspace_id:workspaceId,record_kind:index%2===0?'native':'legacy',
  revision:1,source_key:'fixture-'+index,archived:index%3===0?null:false,
  fiscal_year:2026, company:index<90?'First page Co.':'Company “Two”, Inc. (PH)',
  industry:index%3===0?'Water':'Power',account_manager:index%5===0?'Manager':'Other',
  status:index%2===0?'Processed':'Please select',currency:index%7===0?null:'PHP',
  date_received:'2026-11-10',po_number:'PO-'+index,po_amount:'1.001',
  client_name:'Client',notes:'Full order detail '+index,
}));
const route=(filters={})=>({section:'all-orders',filters,recordId:null});
const all=route();
const tableState={page:0,selected:new Set(),results:[],busy:false};
function fixture({modify,missingRange=false}={}){
  const calls=[];
  const auth={isSignedIn:true,userId:'10000000-0000-4000-8000-000000000001',authorized:async(path,opts)=>{
    const url=new URL(path,'http://localhost'),p=url.searchParams;
    assert.equal(url.pathname,'/rest/v1/order_intake_operational_registry');
    assert.equal(p.get('workspace_id'),'eq.'+workspaceId);
    assert.equal(p.get('or'),'(archived.eq.false,archived.is.null)');
    calls.push({p,count:!!opts.exactCount});
    await modify?.(p,opts,auth);
    const matching=active.filter(row=>[...p.entries()].every(([key,expr])=>{
      if(expr.startsWith('in.('))return JSON.parse('['+expr.slice(4,-1)+']').includes(row[key]);
      return key!=='fiscal_year'||expr==='eq.'+row.fiscal_year;
    }));
    const start=Number(p.get('offset')),limit=Number(p.get('limit'));
    const range=matching.slice(start,start+limit);
    const data=range.map(row=>p.has('select')?Object.fromEntries(p.get('select').split(',').map(key=>[key,row[key]])):{...row});
    const contentRange=range.length?start+'-'+(start+range.length-1)+'/'+matching.length:'*/'+matching.length;
    return opts.exactCount?{data,contentRange:missingRange?null:contentRange}:data;
  }};
  const client=new OrderIntakeOperationalClient({auth,api:{},workspaceId});
  return {client,calls,auth};
}
test('first page fetches 50 records and receives exact count without full registry reads',async()=>{
  const {client,calls}=fixture();
  const page=await readOrderIntakeListPage(client,all);
  assert.deepEqual(page,{rows:active.slice(0,50),total:909,page:0,pages:19});
  assert.equal(calls.length,1);
  assert.equal(calls[0].count,true);
  assert.equal(calls[0].p.get('limit'),'50');
  assert.equal((await readOrderIntakeListPage(client,all,18)).rows.length,9);
  assert.equal((await readOrderIntakeListPage(client,all,19)).page,18);
  const html=renderOrderIntake({route:all,snapshot:{rows:page.rows,pageData:page},tableState});
  assert.match(html,/Showing 1–50 of 909 orders/);
  assert.match(html,/0 selected · 909 matching/);
  assert.match(html,/Page 1 of 19/);
  assert.doesNotMatch(html,/all available pages loaded/i);
});
test('combined structured filters and received order match the original reader',async()=>{
  const {client}=fixture();
  const filters={company:'Company “Two”, Inc. (PH)',industry:'Water',year:'2026',status:'Please select,Processed'};
  const old=filterOrderIntakeRows(active,filters);
  const page=await readOrderIntakeListPage(client,route(filters));
  assert.deepEqual(page.rows,old.slice(0,50));
  assert.equal(page.total,old.length);
  assert.ok(!canPageOrderIntake(route({q:'Pipe Ø'})));
  assert.ok(!canPageOrderIntake(route({sort:'po-asc'})));
  assert.ok(!canPageOrderIntake(route({minAmount:'1.001'})));
  assert.ok(!canPageOrderIntake(route({currency:'Unknown currency'})));
});
test('filter options include off-page values without loading off-page details',async()=>{
  const {client,calls}=fixture();
  const page=await readOrderIntakeListPage(client,all);
  const facets=await readOrderIntakeListFacets(client,()=>true);
  assert.equal(facets.length,909);
  assert.ok(facets.every(row=>!Object.hasOwn(row,'notes')));
  assert.equal(calls.filter(({p})=>!p.has('select')).length,1);
  const html=renderOrderIntake({route:all,snapshot:{rows:page.rows,pageData:page,facets},tableState});
  assert.match(html,/Company “Two”, Inc\. \(PH\)/);
  assert.doesNotMatch(html,/Full order detail 908/);
});
test('empty, invalid count and access changes are distinct',async()=>{
  const {client}=fixture();
  assert.deepEqual(await readOrderIntakeListPage(client,route({company:'missing'})),{rows:[],total:0,page:0,pages:1});
  await assert.rejects(readOrderIntakeListPage(fixture({missingRange:true}).client,all),{code:'OI_PAGE_UNAVAILABLE'});
  const changed=fixture({modify:(p,opts,auth)=>{auth.userId='different';}});
  await assert.rejects(readOrderIntakeListPage(changed.client,all),/session changed/);
});
test('fallback is limited to a missing or incompatible page contract, not permission errors',async()=>{
  async function check(options){
    const {client}=fixture(options);
    let fallbacks=0;
    const controller=createOrderIntakeListState({
      clientFor:()=>client,routeFor:()=>all,pageFor:()=>0,setPage:()=>{},isCurrent:()=>true,onChange:()=>{},
      fallback:{open:()=>{fallbacks++;},read:()=>null,refresh:()=>{}},
    });
    await controller.open('fixture');
    return {fallbacks,error:controller.read('fixture')?.error};
  }
  assert.equal((await check({missingRange:true})).fallbacks,1);
  assert.deepEqual(await check({modify:()=>{throw Object.assign(Error('Denied'),{status:403});}}),
    {fallbacks:0,error:'Denied'});
});
test('on-demand export and Select All retain every matching row in exact original order',async()=>{
  const {client,calls}=fixture();
  const filters={company:'Company “Two”, Inc. (PH)',currency:'PHP'};
  const query=route(filters);
  const page=await readOrderIntakeListPage(client,query);
  assert.equal(calls.length,1);
  const matches=await readAllMatchingOrderIntakeRows(client,query,()=>true);
  const old=filterOrderIntakeRows(active,filters);
  assert.ok(matches.length>50);
  assert.equal(matches.length,page.total);
  assert.deepEqual(matches.map(row=>row.id),old.map(row=>row.id));
  assert.equal(orderExportCsv(matches),orderExportCsv(old));
});
test('an older page completion cannot replace a newer route or selection',async()=>{
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  const {client}=fixture({modify:(p,opts)=>opts.exactCount&&p.get('offset')==='0'?held:undefined});
  let current=all,page=0;
  const controller=createOrderIntakeListState({
    clientFor:()=>client,routeFor:()=>current,pageFor:()=>page,setPage:p=>{page=p;},isCurrent:()=>true,onChange:()=>{},
    fallback:{open:()=>{throw Error('Unexpected fallback');},read:()=>null},
  });
  const stale=controller.open('fixture');
  current=route();page=1;
  await controller.open('fixture');
  assert.equal(controller.read('fixture').pageData.page,1);
  release();await stale;
  assert.equal(controller.read('fixture').rows[0].id,active[50].id);
});
test('the signed REST transport requests and returns only the opt-in range metadata',async()=>{
  const calls=[];
  const auth=new AuthClient({fetchImpl:async(url,opts)=>{
    calls.push(opts);
    return new Response('[{"id":"fixture"}]',{status:206,headers:{'Content-Range':'0-0/909'}});
  }});
  const path='/rest/v1/order_intake_operational_registry?limit=1';
  assert.deepEqual(await auth.call(path,{accessToken:'disposable-test',exactCount:true}),{
    data:[{id:'fixture'}],contentRange:'0-0/909',
  });
  assert.equal(calls[0].headers.Prefer,'count=exact');
  assert.deepEqual(await auth.call(path,{accessToken:'disposable-test'}),[{id:'fixture'}]);
  assert.equal(calls[1].headers.Prefer,undefined);
});

test('the app loads matching rows only for all-set actions and drops a result after navigation',async()=>{
  const {readFileSync}=await import('node:fs');
  const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const from=source.indexOf('async function handleOrderIntakeTableAction(action){');
  const to=source.indexOf('function openOrderIntakeConfirmation(',from);
  assert.ok(from>=0&&to>from);
  const invoke=new Function('ctx','with(ctx){'+source.slice(from,to)+'return handleOrderIntakeTableAction;}');
  const selected=new Set(),requests=[],downloads=[],bulk=[];
  let pageData={rows:active.slice(0,50),total:909,page:0,pages:19};
  let release;
  const ctx={
    orderIntakeTable:{busy:false,page:0},orderIntakeScope:()=>workspaceId,
    orderIntakeRoute:all,orderIntakeEditorGeneration:1,location:{hash:'#/order-intake/all-orders'},
    orderIntakeCurrent:()=>true,orderIntakeTableReady:()=>true,
    auth:{},db:{},OrderIntakeRegistryClient:class {},
    currentOrderIntakeRead:()=>({read:()=>({rows:pageData.rows,pageData}),
      open:()=>{requests.push('page');pageData={...pageData,page:1,rows:active.slice(50,100)};}}),
    orderIntakeMatching:()=>pageData.rows,orderTablePage:()=>{throw Error('Unexpected client repagination');},
    orderPageSize:()=>50,clearOrderIntakeSelection:()=>selected.clear(),render:()=>{},
    setOrderIntakeSelection:row=>selected.add(row.id),exportOrderIntakeMatches:rows=>downloads.push(rows),
    openOrderIntakeBulk:name=>bulk.push(name),notice:error=>{throw error;},
    readAllMatchingOrderIntakeRows:async()=>{
      requests.push('matches');if(release)await new Promise(done=>{release=done;});return active;
    },
  };
  const handle=invoke(ctx);
  await handle('next-page');
  await handle('select-page');
  assert.deepEqual(requests,['page']);
  assert.deepEqual([...selected],active.slice(50,100).map(row=>row.id));
  await handle('bulk-archive');
  assert.deepEqual(bulk,['archive']);
  assert.deepEqual(requests,['page']);
  await handle('select-all');
  assert.equal(selected.size,909);
  await handle('export');
  assert.deepEqual(downloads,[active]);
  assert.deepEqual(requests,['page','matches','matches']);
  release=()=>{};
  const inFlight=handle('export');
  ctx.location.hash='#/order-intake/search';
  release();
  await inFlight;
  assert.equal(downloads.length,1);
  assert.equal(ctx.orderIntakeTable.busy,false);
});
