import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';

const server=await createServer({configFile:fileURLToPath(new URL('../vite.config.js',import.meta.url)),logLevel:'error',server:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
 await server.listen();
 const url='http://127.0.0.1:'+server.httpServer.address().port+'/__tooltrace_quiet.html';
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,1440])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,colorScheme:theme});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html data-aps-monday-theme="'+theme+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="tool-traceability-native-host"></main></body></html>'}));
  await page.route('**/favicon.ico',route=>route.fulfill({status:204,body:''}));
  await page.goto(url);
  const result=await page.evaluate(async()=>{
   const {createToolTraceabilityHostSync}=await import('/frontend/tool-traceability-host.js');
   const userId='user-1',workspaceId='workspace-1',calls=[];
   const policy={role:'USER',version:0,sections:Object.fromEntries(['dashboard','personnel','catalog','new_request','my_requests','traceability_log','inspection_queue','request_details'].map(k=>[k,true])),actions:{create_request:true,inspection_release:false},actionLimits:{create_request:true,inspection_release:false}};
   const rows={tools:Array.from({length:79},(_,i)=>({id:'t'+i,name:'Fixture tool '+i,itemType:'Tool',category:'Hand Tool',availability:'Available',stockQuantity:1,borrowedQuantity:0})),
    requests:Array.from({length:5},(_,i)=>({id:'r'+i,reference:'TRC-'+i,name:'Fixture request',requestStatus:'Pending Approval',tools:{linkedItems:[{id:'t'+i,name:'Fixture tool '+i}]},teamLeader:[{name:'Leader'}],teamMembers:[],borrowWindow:{from:'2026-12-01',to:'2027-01-01'}})),
    personnel:Array.from({length:15},(_,i)=>({id:'p'+i,name:'Fixture person '+i,role:i===0?'Team Leader':'Team Member',active:true}))};
   rows.myRequests=rows.requests.slice(0,2);
   let failure=null,effective=policy,pending=null,canApply=true,oversized=false;
   const api={rpc:async(name,args,options)=>{
    calls.push({name,args,options});
    if(name==='tool_traceability_bootstrap')return {role:policy.role,capabilities:['view','create_request'],rolePolicy:policy};
    if(name==='tool_traceability_role_policy_get_v1'){
     if(failure)throw failure;
     return structuredClone(effective);
    }
    const key=({tool_traceability_list_tools:'tools',tool_traceability_list_requests:'requests',tool_traceability_list_my_requests_v1:'myRequests',tool_traceability_personnel_list_v2:'personnel'})[name];
    if(!key)throw Error('Unexpected RPC '+name);
    if(oversized&&key==='tools')return {items:[],total:201,cursor:'200'};
    return {items:structuredClone(rows[key]),total:rows[key].length,cursor:null};
   }};
   const storage={getItem:()=>pending,setItem(){throw Error('Unexpected pending write')},removeItem(){throw Error('Unexpected pending remove')}};
   const container=document.querySelector('main'),auth={isSignedIn:true,userId};
   const sync=createToolTraceabilityHostSync();
   if(!await sync({container,auth,api,userId,workspaceId,storage}))throw Error('Mount failed');
   const refresh=()=>sync.refreshQuiet({userId,workspaceId,canApply:()=>canApply});
   const root=container.querySelector('.tool-traceability'),slot=name=>root.querySelector('[data-slot="'+name+'"]'),input=name=>root.querySelector('[data-input="'+name+'"]'),action=name=>root.querySelector('[data-ttr-action="'+name+'"]');
   const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const updateInput=(node,value)=>{node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}));};
   await document.fonts.ready;await frames();
   const first=calls.length;
   // Focused editor, actual dirty draft, hidden screen, drag, pending receipt, route veto and review dialog must trigger no reads.
   input('purpose').focus();if(await refresh())throw Error('Focused draft refreshed');updateInput(input('purpose'),'Unsaved draft');input('purpose').blur();if(await refresh())throw Error('Dirty draft refreshed');updateInput(input('purpose'),'');
   container.hidden=true;if(await refresh())throw Error('Hidden refresh');container.hidden=false;
   const drag=slot('catalog').querySelector('button');drag.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:new DataTransfer()}));
   if(await refresh())throw Error('Drag refreshed');drag.dispatchEvent(new DragEvent('dragend',{bubbles:true}));
   pending='pending-fixture';if(await refresh())throw Error('Pending receipt refreshed');pending=null;
   canApply=false;if(await refresh())throw Error('Stale scope refreshed');canApply=true;
   root.querySelector('dialog').showModal();if(await refresh())throw Error('Review refreshed');root.querySelector('dialog').close();document.activeElement?.blur();
   if(calls.length!==first)throw Error('Blocked guard sent requests');
   updateInput(input('search'),'Fixture tool');updateInput(input('category'),'Hand Tool');
   action('more').click();action('my').click();
   let filter=[...slot('filters').querySelectorAll('button')].find(node=>node.textContent==='Pending Approval');
   filter.click();filter=[...slot('filters').querySelectorAll('button')].find(node=>node.textContent==='Pending Approval');filter.focus({preventScroll:true});
   document.scrollingElement.scrollTop=120;await frames();
   const priorPerson=slot('people').querySelector('button'),priorRequest=slot('requests').querySelector('article'),priorInput=input('search');
   const snapshot=()=>({search:input('search').value,category:input('category').value,filter:filter.getAttribute('aria-pressed'),focus:document.activeElement===filter,scroll:document.scrollingElement.scrollTop,
    peopleSame:priorPerson===slot('people').querySelector('button'),requestSame:priorRequest===slot('requests').querySelector('article'),inputSame:priorInput===input('search'),
    catalog:slot('catalog').querySelectorAll('[data-item-id]').length,personal:slot('ledger-title').textContent,available:root.querySelector('[data-metric="available"] strong').textContent});
   const initial=snapshot(),start=calls.length;let mutations=0;
   const observer=new MutationObserver(records=>{mutations+=records.length});
   observer.observe(root,{subtree:true,attributes:true,childList:true,characterData:true});
   for(let i=0;i<20;i++)if(await refresh())throw Error('Unchanged refresh rendered');
   await frames();const unchanged=snapshot(),quietMutations=mutations;
   rows.tools[0].availability='Returned';if(!await refresh())throw Error('Stock refresh did not apply');
   await frames();const changed=snapshot(),reads=calls.slice(start);
   observer.disconnect();
   failure=Object.assign(Error('Temporary failure'),{status:503});let transient=false;
   try{await refresh();}catch{transient=true;}
   const retained=snapshot().available===changed.available;
   failure=null;
   // Oversized response must stop after first list, then suppress future quiet reads until explicit reload.
   oversized=true;const capStart=calls.length;const capApplied=await refresh();const capRetry=await refresh();const capReadCount=calls.length-capStart;
   oversized=false;action('refresh').click();
   for(let i=0;i<30&&action('refresh').disabled;i++)await frames();
   effective={...policy,role:'VIEWER'};const roleStart=calls.length;
   const roleChanged=await refresh();await frames();
   const roleCleared=slot('catalog').querySelectorAll('[data-item-id]').length===0&&action('review').disabled;
   const roleReads=calls.length-roleStart;
   effective=policy;action('refresh').click();
   for(let i=0;i<30&&action('refresh').disabled;i++)await frames();
   failure=Object.assign(Error('Denied'),{code:'42501'});const denied=await refresh();await frames();
   const denialCleared=slot('catalog').querySelectorAll('[data-item-id]').length===0&&slot('requests').querySelectorAll('article').length===0&&action('review').disabled;
   return {initial,unchanged,changed,quietMutations,reads,transient,retained,capApplied,capRetry,capReadCount,roleChanged,roleCleared,roleReads,denied,denialCleared};
  });
  assert.deepEqual(result.unchanged,result.initial);assert.equal(result.quietMutations,0);
  assert.equal(result.initial.catalog,79);assert.equal(result.initial.focus,true);assert.equal(result.initial.personal,'My Requests');
  assert.equal(result.changed.available,String(Number(result.initial.available)-1));
  assert.deepEqual({...result.changed,available:result.initial.available},result.initial);
  assert.equal(result.reads.length,105);
  const names=['tool_traceability_role_policy_get_v1','tool_traceability_list_tools','tool_traceability_list_requests','tool_traceability_list_my_requests_v1','tool_traceability_personnel_list_v2'];
  for(let i=0;i<21;i++){
   const group=result.reads.slice(i*5,i*5+5);
   assert.deepEqual(group.map(call=>call.name),names);
   assert.deepEqual(group.map(call=>call.args.p_limit??null),[null,200,200,50,null]);
   assert.ok(group.every(call=>call.args.p_cursor==null&&call.options.requestKind!=='mutation'));
  }
  assert.equal(result.transient,true);assert.equal(result.retained,true);
  assert.equal(result.capApplied,false);assert.equal(result.capRetry,false);assert.equal(result.capReadCount,2);
  assert.equal(result.roleChanged,true);assert.equal(result.roleCleared,true);assert.equal(result.roleReads,1);
  assert.equal(result.denied,true);assert.equal(result.denialCleared,true);assert.deepEqual(errors,[]);
  console.log('TOOL_TRACEABILITY_QUIET_REFRESH_BROWSER_PASS '+JSON.stringify({width,theme,unchanged:20,changed:1,reads:105,quietMutations:0,blockedReads:0,overCapacityReads:2,roleChangeReads:1,roleCleared:true,transientRetained:true,denialCleared:true}));
  await page.close();
 }
}finally{await browser?.close();await server.close();}
