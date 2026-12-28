/** Candidate-only native WorkTracer browser fixture. No real users or writes. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const origin='https://dda-refresh-fixture.test';
const layouts=[{width:1440,theme:'light'},{width:1440,theme:'dark'},{width:390,theme:'light'},{width:390,theme:'dark'}];
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox']});
try{
 for(const {width,theme} of layouts){
  const page=await browser.newPage({viewport:{width,height:850}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html data-aps-monday-theme="'+theme+'"><meta name="viewport" content="width=device-width,initial-scale=1"><main id="host"></main></html>'});
    if(!url.pathname.startsWith('/frontend/'))return route.abort();
    const path=resolve('.'+url.pathname);
    const content=await readFile(path).catch(()=>null);
    if(!content)return route.fulfill({status:404});
    const contentType=url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.woff2')?'font/woff2':'text/javascript';
    return route.fulfill({contentType,body:content});
   });
   await page.goto(origin+'/');
   await page.evaluate(async()=>{
    const {createDdaHostSync}=await import('/frontend/dda-native-host.js');
    const host=document.querySelector('#host'),workspaceId='workspace',userId='actor';
    const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const today=/^\d{4}-\d{2}-\d{2}$/.test(date)?date:new Date().toISOString().slice(0,10);
    const snapshot={workspaceId,revision:0,directory:{departments:[{id:'d',name:'Operations'}],
     people:Array.from({length:44},(_,i)=>({id:'p'+i,name:'Fixture employee '+i,departmentId:'d'})),unassigned:[]},
     categories:[],records:Array.from({length:17},(_,i)=>({id:'t'+i,personId:'p'+i,departmentId:'d',date:today,title:'Task '+i,details:'Synthetic detail',status:'Pending',categoryId:null}))};
    let digest='a'.repeat(64);let pendingRelease=null;
    window.calls=[];window.organizationReads=0;window.allow=true;window.failure=null;window.hold=false;window.manual=false;
    const auth={isSignedIn:true,userId};
    const api={async rpc(name,args){
     window.calls.push(name);
     if(name==='dda_snapshot_v1')return structuredClone(snapshot);
     if(name!=='dda_refresh_v1')throw Error('Unexpected task write '+name);
     if(window.hold)await new Promise(resolve=>{pendingRelease=resolve;window.release=()=>{window.hold=false;pendingRelease();};});
     if(window.failure)throw Object.assign(Error('Fixture failure'),window.failure);
     const receipt={contract:'dda-refresh-v1',workspaceId,actorId:userId,revision:snapshot.revision,directoryDigest:digest};
     if(window.manual)return {...receipt,state:'manual',reason:'task-capacity'};
     if(args.p_known_revision===snapshot.revision&&args.p_known_directory_digest===digest)return {...receipt,state:'unchanged'};
     return {...receipt,state:'changed',snapshot:structuredClone(snapshot)};
    }};
    const sync=createDdaHostSync();
    window.refresh=()=>sync.refreshQuiet({userId,workspaceId,canApply:()=>window.allow});
    window.chooseView=view=>sync.select({view,userId,workspaceId});
    window.change=()=>{snapshot.revision++;snapshot.records[0].title='Task revised';};
    window.directoryChange=()=>{digest='b'.repeat(64);snapshot.directory.unassigned=[{id:'q',name:'New roster member'}];};
    await sync({container:host,auth,api,userId,workspaceId,storage:localStorage,loadOrganization:async()=>{window.organizationReads++;return null;}});
   });
   await page.locator('.dda-app').waitFor();
   await page.getByRole('button',{name:'All dates',exact:true}).click();
   const search=page.getByLabel('Search tasks');
   await search.fill('Task');
   await search.press('Enter');
   await page.evaluate(()=>document.activeElement?.blur());
   await page.getByText('Task 0',{exact:true}).waitFor();
   await page.evaluate(()=>{window.calls.length=0;window.mutations=0;window.mount=document.querySelector('.dda-app');window.obs=new MutationObserver(records=>window.mutations+=records.length);window.obs.observe(document.querySelector('#host'),{subtree:true,childList:true,characterData:true,attributes:true});});
   const noChange=await page.evaluate(async()=>{
    const start=performance.now();
    for(let i=0;i<20;i++)if(await window.refresh())throw Error('Unexpected repaint');
    await new Promise(requestAnimationFrame);
    return {elapsedMs:performance.now()-start,reads:window.calls.slice(),mutations:window.mutations,identity:window.mount===document.querySelector('.dda-app'),organizationReads:window.organizationReads};
   });
   assert.deepEqual(noChange.reads,Array(20).fill('dda_refresh_v1'));
   assert.equal(noChange.mutations,0);assert.equal(noChange.identity,true);assert.equal(noChange.organizationReads,1);
   const scroll=await page.evaluate(()=>{
    window.obs.disconnect();window.scrollTo(0,120);window.change();
    return window.scrollY;
   });
   assert.equal(await page.evaluate(()=>window.refresh()),true);
   await page.getByText('Task revised',{exact:true}).waitFor();
   assert.equal(await search.inputValue(),'Task');
   assert.equal(await page.evaluate(()=>window.scrollY),scroll);
   assert.equal(await page.evaluate(()=>window.calls.length),21);
   await search.focus();
   assert.equal(await page.evaluate(()=>window.refresh()),false);
   assert.equal(await page.evaluate(()=>window.calls.length),21);
   await page.evaluate(()=>document.activeElement?.blur());
   // A blurred but still-debouncing filter is as active as a focused input.
   await search.fill('Task revised');
   await page.evaluate(()=>document.activeElement?.blur());
   assert.equal(await page.evaluate(()=>window.refresh()),false);
   assert.equal(await page.evaluate(()=>window.calls.length),21);
   await page.waitForTimeout(240);
   await search.fill('Task');
   await search.press('Enter');
   await page.evaluate(()=>document.activeElement?.blur());
   await page.getByRole('button',{name:'New task',exact:true}).first().click();
   await page.locator('dialog[data-dda-modal]').waitFor();
   assert.equal(await page.evaluate(()=>window.refresh()),false);
   assert.equal(await page.evaluate(()=>window.calls.length),21);
   await page.keyboard.press('Escape');
   await page.locator('dialog[data-dda-modal]').waitFor({state:'detached'});
   await page.evaluate(()=>document.activeElement?.blur());
   // Organization view is never automatically loaded.
   assert.equal(await page.evaluate(()=>window.chooseView('organization')),true);
   assert.equal(await page.evaluate(()=>window.refresh()),false);
   assert.equal(await page.evaluate(()=>window.calls.length),21);
   assert.equal(await page.evaluate(()=>window.chooseView('insights')),true);
   // Directory-only change on active Insights must be accepted.
   await page.evaluate(()=>window.directoryChange());
   assert.equal(await page.evaluate(()=>window.refresh()),true);
   assert.equal(await page.evaluate(()=>window.calls.length),22);
   await page.evaluate(()=>{window.hold=true;window.pending=window.refresh();});
   await page.waitForFunction(()=>typeof window.release==='function');
   await page.evaluate(()=>{window.allow=false;window.release();});
   assert.equal(await page.evaluate(()=>window.pending),false);
   await page.evaluate(()=>{window.allow=true;window.failure={status:503};});
   assert.equal(await page.evaluate(async()=>{try{await window.refresh();return false;}catch(e){return e.status===503;}}),true);
   await page.evaluate(()=>{window.failure=null;window.manual=true;});
   assert.equal(await page.evaluate(()=>window.refresh()),false);
   await page.getByText(/exceeds the background refresh budget/).waitFor();
   const capped=await page.evaluate(()=>window.calls.length);
   for(let i=0;i<20;i++)assert.equal(await page.evaluate(()=>window.refresh()),false);
   assert.equal(await page.evaluate(()=>window.calls.length),capped);
   // Explicit manual read clears the suppression without modifying records.
   await page.evaluate(()=>{window.manual=false;});
   await page.getByRole('button',{name:'Refresh',exact:true}).click();
   await page.getByText('Tasks refreshed.',{exact:true}).waitFor();
   await page.evaluate(()=>{document.activeElement?.blur();window.failure={status:403,code:'42501'};});
   assert.equal(await page.evaluate(()=>window.refresh()),false);
   await page.getByText(/Current WorkTracer access is unavailable/).waitFor();
   assert.equal(await page.locator('.dda-toolbar').count(),0);
   assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(()=>window.calls.some(name=>name==='dda_submit_v1')),false);
   console.log('DDA_BOUNDED_REFRESH_BROWSER_PASS',JSON.stringify({width,theme,unchanged:20,...noChange,changedTasks:1,directoryChanges:1,manualSuppressedReads:20,noWrites:true}));
  }finally{await page.close();}
 }
}finally{await browser.close();}
