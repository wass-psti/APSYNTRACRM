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

test('quiet active page refresh preserves page, filters, selection owner and bounded facet audit',async()=>{
 const {client,calls}=fixture();
 const current=route({industry:'Water'});
 let page=2,changed=0,now=1000000;
 const controller=createOrderIntakeListState({
  clientFor:()=>client,routeFor:()=>current,pageFor:()=>page,setPage:value=>{page=value;},
  isCurrent:()=>true,onChange:()=>{changed++;},now:()=>now,
  fallback:{open:()=>{throw Error('Unexpected full registry fallback');}}
 });
 await controller.open('fixture');
 const snapshot=controller.read('fixture');
 const baselineRender=changed,baselineCalls=calls.length;
 for(let i=0;i<20;i++){
  now+=10000;assert.deepEqual(await controller.refreshQuiet('fixture'),{changed:false});
  assert.equal(controller.read('fixture'),snapshot);
 }
 assert.equal(changed,baselineRender);
 assert.equal(calls.length-baselineCalls,20);
 assert.ok(calls.slice(baselineCalls).every(({p,count})=>p.get('offset')==='100'&&p.get('industry')&&count&&!p.has('select')));
 now+=70000;
 const before=calls.length;
 await controller.refreshQuiet('fixture');
 assert.equal(calls.length-before,3);
 assert.equal(calls.slice(before).filter(({p})=>p.has('select')).length,2);
 assert.equal(page,2);
});

test('a changed record quietly updates the existing page once without foreground loading',async()=>{
 const {client,calls}=fixture();
 let page=1,renders=0;
 const controller=createOrderIntakeListState({
  clientFor:()=>client,routeFor:()=>all,pageFor:()=>page,setPage:value=>{page=value;},
  isCurrent:()=>true,onChange:()=>{renders++;},
  fallback:{open:()=>{throw Error('Unexpected fallback');}}
 });
 await controller.open('fixture');
 const previous=active[50].notes;
 try{
  active[50].notes='Changed signed order';
  const before=renders,start=calls.length;
  assert.deepEqual(await controller.refreshQuiet('fixture'),{changed:true});
  assert.equal(renders,before+1);assert.equal(calls.length,start+1);
  assert.equal(controller.read('fixture').rows[0].notes,'Changed signed order');
  assert.equal(controller.read('fixture').busy,false);assert.equal(page,1);
 }finally{active[50].notes=previous;}
});

test('in-flight quiet page never replaces a newer page or an active edit',async()=>{
 let phase='initial',release,allow=true,page=1;
 const held=new Promise(resolve=>{release=resolve;});
 const {client,calls}=fixture({modify:(params,options)=>phase==='holding'&&options.exactCount?held:undefined});
 const controller=createOrderIntakeListState({
  clientFor:()=>client,routeFor:()=>all,pageFor:()=>page,setPage:value=>{page=value;},
  isCurrent:()=>true,onChange:()=>{},
  fallback:{open:()=>{throw Error('Unexpected fallback');}}
 });
 await controller.open('fixture');const initial=controller.read('fixture');
 phase='holding';const before=calls.length;
 const a=controller.refreshQuiet('fixture',{canApply:()=>allow}),b=controller.refreshQuiet('fixture',{canApply:()=>allow});
 await Promise.resolve();await Promise.resolve();
 allow=false;release();
 assert.equal(await a,null);assert.equal(await b,null);
 assert.equal(calls.length-before,1);
 assert.equal(controller.read('fixture'),initial);
});

test('quiet access denial clears signed data; transient error retains it without broad fallback',async()=>{
 for(const status of [403,503]){
  let blocked=false,fallback=0;
  const {client}=fixture({modify:()=>{if(blocked)throw Object.assign(Error('Unavailable'),{status});}});
  const controller=createOrderIntakeListState({
   clientFor:()=>client,routeFor:()=>all,pageFor:()=>0,setPage:()=>{},
   isCurrent:()=>true,onChange:()=>{},fallback:{open:()=>{fallback++;}}
  });
  await controller.open('fixture');const previous=controller.read('fixture');
  blocked=true;
  await assert.rejects(controller.refreshQuiet('fixture'),/Unavailable/);
  assert.equal(fallback,0);
  if(status===403){assert.deepEqual(controller.read('fixture').rows,[]);assert.equal(controller.read('fixture').pageData,null);}
  else assert.equal(controller.read('fixture'),previous);
 }
});


test('platform reconciliation only refreshes active quiet server pages and preserves edit boundaries',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const first=source.indexOf(" if(view==='order-intake'&&sensitive&&!orderIntakeRoute?.recordId");
 const last=source.indexOf(" if(view==='foundation'&&sensitive)",first);
 assert.ok(first>=0&&last>first);
 const run=new Function('ctx','with(ctx){return (async()=>{'+source.slice(first,last)+'})();}');
 let read=0,render=0,changed=false,editing=false,hold=null;
 const {INVENTORY_SECTION}=await import('../inventory-host.js');
 const {PROJECT_LEADS_SECTION}=await import('../project-leads-host.js');
 const {TOOL_TRACEABILITY_SECTION}=await import('../tool-traceability-route.js');
 const {DDA_ROUTE_SECTION}=await import('../dda-release.js');
 const ctx={INVENTORY_SECTION,PROJECT_LEADS_SECTION,TOOL_TRACEABILITY_SECTION,DDA_ROUTE_SECTION,view:'order-intake',sensitive:true,orderIntakeRoute:{section:'all-orders',filters:{}},
  canPageOrderIntake,orderIntakeScope:()=>workspaceId,
  orderIntakeTable:{page:1,selected:new Set([active[0].id])},isCurrent:()=>true,
  platformSyncEditInProgress:()=>editing,changedBoards:false,roleChanged:false,renderBackground:()=>render++,
  orderIntakeListRead:{read:()=>({pageData:{}}),refreshQuiet:async(scope,{canApply})=>{if(!canApply())return null;read++;await hold;return canApply()?{changed}:null;}}
 };
 assert.equal(await run(ctx),true);assert.equal(read,1);assert.equal(render,0);
 ctx.sensitive=false;assert.equal(await run(ctx),undefined);assert.equal(read,1);
 ctx.sensitive=true;ctx.orderIntakeRoute={...ctx.orderIntakeRoute,recordId:active[0].id};assert.equal(await run(ctx),undefined);assert.equal(read,1);
 ctx.orderIntakeRoute={section:'all-orders',filters:{}};editing=true;assert.equal(await run(ctx),false);assert.equal(read,1);
 editing=false;ctx.changedBoards=true;assert.equal(await run(ctx),true);assert.equal(render,1);
 changed=true;assert.equal(await run(ctx),true);assert.equal(render,1);
 let resolve;hold=new Promise(r=>resolve=r);const pending=run(ctx);ctx.orderIntakeTable.selected.add(active[1].id);resolve();assert.equal(await pending,false);assert.equal(render,1);
});
