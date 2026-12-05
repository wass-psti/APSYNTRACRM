/** Isolated Chromium acceptance for CP-CRM-BOARD-NAV-01A. */
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

const root=resolve(import.meta.dirname,'..');
const allowed=new Set([
 '/frontend/tests/fixtures/board-navigation-sections.html',
 '/frontend/board-navigation-sections.js',
 '/frontend/lucide-icons.js',
 '/frontend/monday-inspired-ui.css'
]);
const server=createServer((request,response)=>{
 const pathname=new URL(request.url,'http://127.0.0.1').pathname;
 if(!allowed.has(pathname)){response.writeHead(404);response.end('not found');return;}
 const file=resolve(root,'.'+pathname);
 if(!existsSync(file)){response.writeHead(404);response.end('not found');return;}
 response.setHeader('Content-Type',extname(file)==='.js'?'text/javascript; charset=utf-8':
  extname(file)==='.css'?'text/css; charset=utf-8':'text/html; charset=utf-8');
 response.end(readFileSync(file));
});

function chromePath(){
 const candidates=[process.env.CHROME_BIN,'/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
 return candidates.find(candidate=>candidate&&existsSync(candidate));
}

class Page {
 constructor(webSocketUrl){
  this.ws=new WebSocket(webSocketUrl);
  this.nextId=1;
  this.pending=new Map();
  this.ready=new Promise((resolveReady,reject)=>{
   this.ws.addEventListener('open',resolveReady,{once:true});
   this.ws.addEventListener('error',reject,{once:true});
  });
  this.ws.addEventListener('message',event=>{
   const message=JSON.parse(String(event.data));
   if(!message.id)return;
   const pending=this.pending.get(message.id);
   if(!pending)return;
   this.pending.delete(message.id);
   if(message.error)pending.reject(Error(message.error.message));
   else pending.resolve(message.result);
  });
 }
 async call(method,params={}){
  await this.ready;
  const id=this.nextId++;
  return new Promise((resolveCall,reject)=>{
   const timeout=setTimeout(()=>{
    this.pending.delete(id);
    reject(Error('CDP '+method+' timed out'));
   },10000);
   this.pending.set(id,{
    resolve:value=>{clearTimeout(timeout);resolveCall(value);},
    reject:error=>{clearTimeout(timeout);reject(error);}
   });
   this.ws.send(JSON.stringify({id,method,params}));
  });
 }
 async evaluate(expression){
  const response=await this.call('Runtime.evaluate',{
   expression,awaitPromise:true,returnByValue:true
  });
  if(response.exceptionDetails){
   const detail=response.exceptionDetails.exception?.description||response.exceptionDetails.text;
   throw Error(detail||'Browser evaluation failed');
  }
  return response.result?.value;
 }
 close(){this.ws.close();}
}

async function until(fn,{attempts=100,delay=100}={}){
 for(let index=0;index<attempts;index++){
  try{
   const value=await fn();
   if(value)return value;
  }catch{}
  await sleep(delay);
 }
 throw Error('Timed out waiting for Chromium acceptance fixture');
}

async function launchBrowser(executable,profile){
 const activePort=join(profile,'DevToolsActivePort');
 rmSync(activePort,{force:true});
 const process=spawn(executable,[
  '--headless=new','--no-first-run','--no-default-browser-check',
  '--disable-extensions','--disable-background-networking','--disable-sync',
  '--disable-gpu','--no-sandbox','--disable-dev-shm-usage',
  '--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'
 ],{stdio:'ignore'});
 const closed=new Promise(resolveExit=>process.once('exit',resolveExit));
 await until(()=>existsSync(activePort),{attempts:250,delay:100});
 const port=Number(readFileSync(activePort,'utf8').split('\n')[0]);
 if(!Number.isFinite(port)||port<=0)throw Error('Chromium returned an invalid DevTools port');
 return {process,closed,base:'http://127.0.0.1:'+port};
}

async function openPage(browser,href){
 const response=await fetch(browser.base+'/json/new?'+encodeURIComponent(href),{
  method:'PUT',signal:AbortSignal.timeout(10000)
 });
 if(!response.ok)throw Error('Could not open Chromium page: '+response.status);
 const target=await response.json();
 const page=new Page(target.webSocketDebuggerUrl);
 await page.ready;
 await page.call('Runtime.enable');
 await page.call('Page.enable');
 await until(()=>page.evaluate(
  "location.pathname==='/frontend/tests/fixtures/board-navigation-sections.html'&&document.readyState==='complete'"
 ));
 await page.evaluate('window.boardNavReady');
 return page;
}

async function waitForReload(page){
 await until(()=>page.evaluate(
  "document.readyState==='complete'&&typeof window.boardNavReady!=='undefined'"
 ));
 await page.evaluate('window.boardNavReady');
}

async function closeBrowser(browser,page){
 page?.close();
 if(browser?.process?.exitCode===null){
  browser.process.kill('SIGTERM');
  await Promise.race([browser.closed,sleep(5000)]);
  if(browser.process.exitCode===null){
   browser.process.kill('SIGKILL');
   await Promise.race([browser.closed,sleep(2000)]);
  }
 }
 // Chromium can finish flushing profile files just after its parent exits.
 await sleep(500);
}

async function run(){
 const executable=chromePath();
 if(!executable)throw Error('BLOCKED: Chromium unavailable');
 const profile=mkdtempSync(join(tmpdir(),'apsyntra-board-nav-'));
 let browser=null;
 let page=null;
 await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
 const href='http://127.0.0.1:'+server.address().port+
  '/frontend/tests/fixtures/board-navigation-sections.html';
 try{
  browser=await launchBrowser(executable,profile);
  page=await openPage(browser,href);
  await page.call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});

  const desktop=await page.evaluate(`(async()=>{
   const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
   const find=selector=>{
    const element=document.querySelector(selector);
    if(!element)throw Error('Missing element: '+selector);
    return element;
   };
   const click=selector=>find(selector).click();
   const createSection=name=>{
    click('[data-board-nav-action="create"]');
    const form=find('[data-board-nav-create-form]');
    form.querySelector('input').value=name;
    form.requestSubmit();
    return tick();
   };
   const moveBoard=async(boardId,sectionId)=>{
    const menu=find('[data-board-id="'+boardId+'"] .board-nav-move-menu');
    menu.querySelector('summary').click();
    await tick();
    const targetId=sectionId;
    const button=menu.querySelector('[data-board-nav-move-target="'+targetId+'"]');
    if(!button)throw Error('Missing board move target: '+sectionId);
    button.click();
    await tick();
   };
   const drag=(handleSelector,targetSelector,dropAtBottom=false)=>{
    const handle=find(handleSelector),target=find(targetSelector);
    const from=handle.getBoundingClientRect(),to=target.getBoundingClientRect();
    const x=to.left+to.width/2,y=dropAtBottom?to.bottom-2:to.top+to.height/2;
    const hit=document.elementFromPoint(x,y);
    const hitGroup=hit?.closest('.board-nav-group[data-section-id]');
    const info={targetId:target.dataset.sectionId,hitTag:hit?.tagName||null,
     hitClass:typeof hit?.className==='string'?hit.className:null,
     hitGroupId:hitGroup?.dataset.sectionId||null,x,y,
     targetTop:to.top,targetBottom:to.bottom};
    const pointer=(type,clientX,clientY)=>new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:29,pointerType:'mouse',button:0,clientX,clientY});
    handle.dispatchEvent(pointer('pointerdown',from.left+from.width/2,from.top+from.height/2));
    handle.dispatchEvent(pointer('pointermove',x,y));
    handle.dispatchEvent(pointer('pointerup',x,y));
    return info;
   };
   const renameSection=async(sectionId,name)=>{
    const group=find('[data-section-id="'+sectionId+'"].board-nav-group');
    group.querySelector('.board-nav-section-menu summary').click();
    await tick();
    group.querySelector('[data-board-nav-action="rename"]').click();
    const form=find('[data-board-nav-rename-form][data-section-id="'+sectionId+'"]');
    form.querySelector('input').value=name;
    form.requestSubmit();
    await tick();
   };
   const sectionId=()=>find('.board-nav-group[data-section-id]').dataset.sectionId;
   const keyboard=(selector,key,shift=false)=>{
    const element=find(selector);
    element.focus();
    element.dispatchEvent(new KeyboardEvent('keydown',{
     key,altKey:true,shiftKey:shift,bubbles:true,cancelable:true
    }));
   };
   await window.boardNavReady;
   if(document.querySelectorAll('.board-nav-item-row').length!==3)
    throw Error('Initial board links were not retained');
   const originalRoutes=[...document.querySelectorAll('a.sidebar-recent-link')].map(link=>link.getAttribute('href')).sort();
   await createSection('Operations');
   const operationsId=sectionId();
   await moveBoard('44444444-4444-4444-8444-444444444444',operationsId);
   if(find('[data-section-id="'+operationsId+'"].board-nav-group')
     .querySelectorAll('.board-nav-item-row').length!==1)
    throw Error('Move into section failed');
   drag('[data-board-id="33333333-3333-4333-8333-333333333333"] .board-nav-board-handle',
    '[data-board-id="44444444-4444-4444-8444-444444444444"]');
   if(find('[data-section-id="'+operationsId+'"].board-nav-group').querySelectorAll('.board-nav-item-row').length!==2)
    throw Error('Desktop pointer drag into section failed');
   drag('[data-board-id="44444444-4444-4444-8444-444444444444"] .board-nav-board-handle',
    '[data-board-id="33333333-3333-4333-8333-333333333333"]');
   const reorderedSectionBoards=[...find('[data-section-id="'+operationsId+'"].board-nav-group')
    .querySelectorAll('.board-nav-item-row')].map(row=>row.dataset.boardId);
   if(reorderedSectionBoards.join(',')!=='33333333-3333-4333-8333-333333333333,44444444-4444-4444-8444-444444444444')
    throw Error('Desktop pointer board reorder failed: '+reorderedSectionBoards.join(','));
   await tick();
   await moveBoard('33333333-3333-4333-8333-333333333333','ungrouped');
   await renameSection(operationsId,'Operations Team');
   let section=find('[data-section-id="'+operationsId+'"].board-nav-group');
   if(section.querySelector('.board-nav-section-name').textContent!=='Operations Team')
    throw Error('Section rename failed');

   section.querySelector('.board-nav-section-menu summary').click();
   await tick();
   const color=section.querySelector('[data-board-nav-color]');
   color.value='#e05252';
   color.dispatchEvent(new Event('change',{bubbles:true}));
   await tick();
   if(!document.querySelector('style[data-board-navigation-colors]').textContent.includes('#E05252'))
    throw Error('Custom section color failed');
   document.documentElement.setAttribute('data-aps-monday-theme','dark');
   if(getComputedStyle(section.querySelector('.board-nav-section-menu-items')).backgroundColor!=='rgb(30, 41, 59)')
    throw Error('Dark theme section menu contrast failed');
   document.documentElement.setAttribute('data-aps-monday-theme','light');

   click('[data-board-nav-action="collapse"][data-section-id="'+operationsId+'"]');
   section=find('[data-section-id="'+operationsId+'"].board-nav-group');
   if(!section.querySelector('[data-board-nav-items]').hidden)
    throw Error('Section collapse failed');
   click('[data-board-nav-action="collapse"][data-section-id="'+operationsId+'"]');
   section=find('[data-section-id="'+operationsId+'"].board-nav-group');
   if(section.querySelector('[data-board-nav-items]').hidden)
    throw Error('Section expand failed');

   await createSection('Temporary');
   const temporaryId=document.querySelectorAll('.board-nav-group[data-section-id]')[1].dataset.sectionId;
   if(getComputedStyle(document.querySelector('.board-nav-group-heading')).display==='none')
    throw Error('Desktop acceptance must run above the mobile sidebar breakpoint');
   const sectionDrag=drag('[data-board-nav-section-handle][data-section-id="'+operationsId+'"]','[data-section-id="'+temporaryId+'"].board-nav-group',true);
   const sectionOrder=[...document.querySelectorAll('.board-nav-group[data-section-id]')].map(group=>group.dataset.sectionId);
   if(sectionOrder[0]!==temporaryId)
    throw Error('Desktop section drag reorder failed: '+JSON.stringify({sectionDrag,sectionOrder}));
   keyboard('[data-board-nav-section-handle][data-section-id="'+operationsId+'"]','ArrowUp');
   let keyboardSectionOrder=[...document.querySelectorAll('.board-nav-group[data-section-id]')]
    .map(group=>group.dataset.sectionId);
   if(keyboardSectionOrder[0]!==operationsId)
    throw Error('Section keyboard reorder failed: '+keyboardSectionOrder.join(','));
   keyboard('[data-board-nav-section-handle][data-section-id="'+operationsId+'"]','ArrowDown');
   keyboardSectionOrder=[...document.querySelectorAll('.board-nav-group[data-section-id]')]
    .map(group=>group.dataset.sectionId);
   if(keyboardSectionOrder[0]!==temporaryId)
    throw Error('Section reverse reorder failed: '+keyboardSectionOrder.join(','));

   keyboard('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link','ArrowUp');
   const ungroupedOrder=[...document.querySelectorAll('[data-board-nav-ungrouped] .board-nav-item-row')]
    .map(row=>row.dataset.boardId);
   if(ungroupedOrder.join(',')!=='33333333-3333-4333-8333-333333333333,55555555-5555-4555-8555-555555555555')
    throw Error('Board keyboard reorder failed: '+ungroupedOrder.join(','));

   keyboard('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link','ArrowRight',true);
   if(find('[data-board-id="33333333-3333-4333-8333-333333333333"]').closest('.board-nav-group')
     .dataset.sectionId!==temporaryId)
    throw Error('Keyboard move to the first adjacent section failed');
   drag('[data-board-id="33333333-3333-4333-8333-333333333333"] .board-nav-board-handle',
    '[data-section-id="'+temporaryId+'"].board-nav-group',true);
   await tick();
   if(find('[data-board-id="33333333-3333-4333-8333-333333333333"]').closest('.board-nav-group').dataset.sectionId!==temporaryId)
    throw Error('Desktop drag between sections failed');
   await moveBoard('33333333-3333-4333-8333-333333333333',operationsId);

   await moveBoard('55555555-5555-4555-8555-555555555555',temporaryId);
   const tempGroup=find('[data-section-id="'+temporaryId+'"].board-nav-group');
   tempGroup.querySelector('.board-nav-section-menu summary').click();
   await tick();
   tempGroup.querySelector('[data-board-nav-action="delete"]').click();
   await tick();
   if(document.querySelectorAll('.board-nav-group[data-section-id]').length!==1)
    throw Error('Section deletion did not remove the selected section');
   if(document.querySelectorAll('.board-nav-item-row').length!==3)
    throw Error('Deleting a section removed an existing board');
   if(!document.querySelector('[data-board-nav-ungrouped] [data-board-id="55555555-5555-4555-8555-555555555555"]'))
    throw Error('Deleted section board was not returned to ungrouped');

   keyboard('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link','ArrowLeft',true);
   keyboard('[data-board-id="33333333-3333-4333-8333-333333333333"] a.sidebar-recent-link','ArrowUp');
   const finalOrder=[...document.querySelectorAll('[data-board-nav-ungrouped] .board-nav-item-row')]
    .map(row=>row.dataset.boardId);
   if(finalOrder.join(',')!=='33333333-3333-4333-8333-333333333333,55555555-5555-4555-8555-555555555555')
    throw Error('Keyboard move to ungrouped failed: '+finalOrder.join(','));

   await window.boardNav.flush();
   return {
    sectionName:find('.board-nav-section-name').textContent,
    boardCount:document.querySelectorAll('.board-nav-item-row').length,
    ungroupedOrder:finalOrder,
    routes:[...document.querySelectorAll('a.sidebar-recent-link')].map(link=>link.getAttribute('href')).sort()
   };
  })()`);
  assert.equal(desktop.boardCount,3);
  assert.equal(desktop.sectionName,'Operations Team');

  await page.call('Emulation.setDeviceMetricsOverride',{
   width:390,height:844,deviceScaleFactor:1,mobile:true
  });
  const mobile=await page.evaluate(`(()=>{
   document.querySelector('.shell').classList.add('sidebar-mobile-open');
   const handle=document.querySelector('[data-board-id="55555555-5555-4555-8555-555555555555"] .board-nav-board-handle');
   const target=document.querySelector('[data-board-id="33333333-3333-4333-8333-333333333333"]');
   if(!handle||getComputedStyle(handle).display==='none')
    throw Error('Mobile drag handle is not visible in the expanded sidebar');
   const from=handle.getBoundingClientRect();
   const to=target.getBoundingClientRect();
   const pointer=(type,x,y)=>new PointerEvent(type,{
    bubbles:true,cancelable:true,pointerId:71,pointerType:'touch',button:0,
    clientX:x,clientY:y
   });
   handle.dispatchEvent(pointer('pointerdown',from.x+from.width/2,from.y+from.height/2));
   handle.dispatchEvent(pointer('pointermove',to.x+2,to.y+2));
   handle.dispatchEvent(pointer('pointerup',to.x+2,to.y+2));
   return [...document.querySelectorAll('[data-board-nav-ungrouped] .board-nav-item-row')]
    .map(row=>row.dataset.boardId);
  })()`);
  assert.deepEqual(mobile,[
   '55555555-5555-4555-8555-555555555555',
   '33333333-3333-4333-8333-333333333333'
  ]);

  await page.evaluate('window.boardNav.flush()');
  await page.call('Page.reload');
  await waitForReload(page);
  const afterReload=await page.evaluate(`(()=>{
   const section=document.querySelector('.board-nav-group[data-section-id]');
   return {
    sectionName:section?.querySelector('.board-nav-section-name')?.textContent,
    boardCount:document.querySelectorAll('.board-nav-item-row').length,
    order:[...document.querySelectorAll('[data-board-nav-ungrouped] .board-nav-item-row')]
     .map(row=>row.dataset.boardId),
    routes:[...document.querySelectorAll('a.sidebar-recent-link')].map(link=>link.getAttribute('href')).sort()
   };
  })()`);
  assert.equal(afterReload.sectionName,'Operations Team');
  assert.equal(afterReload.boardCount,3);
  assert.deepEqual(afterReload.order,mobile);
  assert.deepEqual(afterReload.routes,desktop.routes,'existing board routes must remain unchanged');

  const other=await openPage(browser,href+
   '?scope=99999999-9999-4999-8999-999999999999:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  const otherScope=await other.evaluate(`(()=>({
   sections:document.querySelectorAll('.board-nav-group[data-section-id]').length,
   boards:document.querySelectorAll('.board-nav-item-row').length
  }))()`);
  assert.equal(otherScope.sections,0,'another user/workspace must not inherit the first layout');
  assert.equal(otherScope.boards,3);

  other.close();
  page.close();
  await closeBrowser(browser,null);
  browser=null;

  browser=await launchBrowser(executable,profile);
  page=await openPage(browser,href);
  const afterRestart=await page.evaluate(`(()=>{
   const section=document.querySelector('.board-nav-group[data-section-id]');
   return {
    sectionName:section?.querySelector('.board-nav-section-name')?.textContent,
    boardCount:document.querySelectorAll('.board-nav-item-row').length,
    order:[...document.querySelectorAll('[data-board-nav-ungrouped] .board-nav-item-row')]
     .map(row=>row.dataset.boardId),
    routes:[...document.querySelectorAll('a.sidebar-recent-link')].map(link=>link.getAttribute('href')).sort()
   };
  })()`);
  assert.equal(afterRestart.sectionName,'Operations Team');
  assert.equal(afterRestart.boardCount,3);
  assert.deepEqual(afterRestart.order,mobile);
  assert.deepEqual(afterRestart.routes,desktop.routes,'board routes must remain unchanged after browser restart');
  console.log('BOARD_NAV_BROWSER_PASS: create, rename, color, collapse, move, reorder, delete, touch, reload, browser restart and scope isolation');
 }finally{
  await closeBrowser(browser,page);
  await new Promise(resolveClose=>server.close(resolveClose));
  rmSync(profile,{recursive:true,force:true,maxRetries:20,retryDelay:150});
 }
}

run().catch(error=>{
 console.error('BOARD_NAV_BROWSER_FAILED:',error);
 process.exitCode=1;
});
