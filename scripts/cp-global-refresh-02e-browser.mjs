import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';

const server=await createServer({configFile:fileURLToPath(new URL('../vite.config.js',import.meta.url)),
 logLevel:'error',server:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
 await server.listen();
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 const url=origin+'/__order_intake_quiet.html';
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,1440])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,colorScheme:theme});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html data-aps-monday-theme="'+theme+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="shell"><main class="main aps-order-intake-shell"><div class="main-content"></div></main></div></div></body></html>'}));
  await page.route('**/favicon.ico',route=>route.fulfill({status:204,body:''}));
  await page.goto(url);
  const result=await page.evaluate(async()=>{
   const [{renderOrderIntake},{parseOrderIntakeRoute},{prepareOrderIntakeRegistryReact,mountOrderIntakeRegistryReact,disposeOrderIntakeRegistryReact},{reconcileRegistryPresentation},{createOrderIntakeListState},{OrderIntakeOperationalClient}]=await Promise.all([
    import('/frontend/order-intake-ui.js'),import('/frontend/order-intake-route.js'),import('/frontend/order-intake-react-host.js'),import('/frontend/navigation/stable-registry-presentation.js'),import('/frontend/order-intake-list-page.js'),import('/frontend/order-intake-operational-client.js')]);
   const userId='11111111-1111-4111-8111-111111111111',workspaceId='22222222-2222-4222-8222-222222222222';
   const rows=Array.from({length:150},(_,index)=>({id:'33333333-3333-4333-8333-'+String(150-index).padStart(12,'0'),workspace_id:workspaceId,
    revision:1,record_kind:'native',source_key:'fixture-'+index,archived:false,po_number:'PO-'+index,client_name:'Fixture client '+index,
    status:'Processed',currency:'PHP',po_amount:'1000.00',vat_exclusive_amount:'1000.00',vat_amount:'120.00',gross_profit:'150.00',procurement_expenses:'25.00',
    company:'Water Company',industry:'Water',account_manager:'Manager',buyer_in_charge:'Buyer',end_user_in_charge:'End user',fiscal_year:2026,
    date_received:'2026-11-02',po_date:'2026-11-01',delivery_date:'2026-12-01',notes:'Fixture'}));
   const route=parseOrderIntakeRoute('#/order-intake/all-orders?company=Water%20Company&sort=received-desc');
   const tableState={page:1,selected:new Set([rows[50].id,rows[0].id]),results:[],busy:false};
   const calls=[];const auth={isSignedIn:true,userId,authorized:async(path,opts)=>{
    const url=new URL(path,location.origin),params=url.searchParams;
    if(url.pathname!=='/rest/v1/order_intake_operational_registry'||params.get('workspace_id')!=='eq.'+workspaceId)throw Error('Wrong signed read');
    const offset=Number(params.get('offset')),limit=Number(params.get('limit')),keys=params.get('select')?.split(',');
    calls.push({offset,limit,facets:!!keys,company:params.get('company')});
    const data=rows.slice(offset,offset+limit).map(row=>keys?Object.fromEntries(keys.map(key=>[key,row[key]])):{...row});
    return opts.exactCount?{data,contentRange:data.length?offset+'-'+(offset+data.length-1)+'/'+rows.length:'*/'+rows.length}:data;
   }};
   const api={rpc:async()=>{throw Error('Unexpected write');}};
   const client=new OrderIntakeOperationalClient({auth,api,workspaceId});
   const slot=document.querySelector('.main-content');let controller,markup='',container=null,renders=0,busyRenders=0,now=1000000;
   await prepareOrderIntakeRegistryReact();
   function render(){
    const snapshot=controller.read('fixture');if(snapshot.busy){busyRenders++;return;}
    let candidate;const next=renderOrderIntake({route,snapshot,tableState,onRegistryModel:value=>candidate=value});
    if(!candidate)throw Error('Missing native registry model');
    if(!container){slot.innerHTML=next;container=slot.querySelector('[data-oi-react-host]');}
    else if(!reconcileRegistryPresentation(slot,next,markup))throw Error('Rejected stable registry reconciliation');
    if(!mountOrderIntakeRegistryReact({container,...candidate,auth,api,userId,workspaceId}))throw Error('React mount failed');
    markup=next;renders++;
   }
   controller=createOrderIntakeListState({clientFor:()=>client,routeFor:()=>route,pageFor:()=>tableState.page,setPage:value=>{tableState.page=value;},isCurrent:()=>true,onChange:render,now:()=>now,fallback:{open:()=>{throw Error('Unexpected unbounded read');}}});
   await controller.open('fixture');
   const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   await frames();await document.fonts.ready;await frames();
   const original={row:slot.querySelector('[data-oi-react-row]'),filter:slot.querySelector('#oi-filter-form input[name="q"]'),check:slot.querySelector('input[data-oi-select]'),scroll:slot.querySelector('.oi-table-scroll')};
   if(Object.values(original).some(value=>!value))throw Error('Missing registry controls');
   original.filter.value='Unapplied query';original.filter.focus({preventScroll:true});
   const canApply=()=>!document.activeElement?.closest('input,textarea,select,[contenteditable="true"]');
   const beforeEditCalls=calls.length;
   if(await controller.refreshQuiet('fixture',{canApply})!==null||calls.length!==beforeEditCalls)throw Error('Focused edit was not deferred');
   original.scroll.focus({preventScroll:true});
   original.scroll.scrollLeft=Math.min(120,original.scroll.scrollWidth-original.scroll.clientWidth);window.scrollTo(0,200);await frames();
   const snapshot=()=>({page:tableState.page,selected:[...tableState.selected],filter:original.filter.value,focused:document.activeElement===original.scroll,
    checked:original.check.checked,scroll:original.scroll.scrollLeft,y:window.scrollY,rowSame:original.row===slot.querySelector('[data-oi-react-row]'),filterSame:original.filter===slot.querySelector('#oi-filter-form input[name="q"]'),checkSame:original.check===slot.querySelector('input[data-oi-select]'),busy:controller.read('fixture').busy,
    count:controller.read('fixture').pageData.total,client:original.row.querySelector('.oi-client-cell')?.innerText});
   const initial=snapshot(),baselineCalls=calls.length,baselineRenders=renders,baselineBusy=busyRenders;
   for(let cycle=0;cycle<20;cycle++){now+=10000;const next=await controller.refreshQuiet('fixture',{canApply});if(next?.changed!==false)throw Error('Unexpected changed result');}
   const unchanged=snapshot();
   rows[50].client_name='SYNTHETIC-UPDATED-CLIENT';rows[50].revision++;
   const changedResult=await controller.refreshQuiet('fixture',{canApply});await frames();const changed=snapshot();
   const verification={initial,unchanged,changed,changedResult,reads:calls.slice(baselineCalls),renders:renders-baselineRenders,busyRenders:busyRenders-baselineBusy};
   disposeOrderIntakeRegistryReact();return verification;
  });
  assert.deepEqual(result.unchanged,result.initial);
  assert.equal(result.initial.page,1);assert.equal(result.initial.checked,true);assert.equal(result.initial.focused,true);
  assert.deepEqual(result.changedResult,{changed:true});assert.equal(result.changed.client,'SYNTHETIC-UPDATED-CLIENT');
  assert.deepEqual({...result.changed,client:result.initial.client},result.initial);
  assert.equal(result.renders,1);assert.equal(result.busyRenders,0);assert.equal(result.reads.length,21);
  assert.ok(result.reads.every(read=>read.offset===50&&read.limit===50&&!read.facets&&read.company));assert.deepEqual(errors,[]);
  console.log('ORDER_INTAKE_QUIET_REFRESH_BROWSER_PASS '+JSON.stringify({width,theme,unchanged:20,changed:1,reads:21,renders:1,pagePreserved:true,selectionPreserved:true,scrollAndFocusPreserved:true}));
  await page.close();
 }
}finally{await browser?.close();await server.close();}
