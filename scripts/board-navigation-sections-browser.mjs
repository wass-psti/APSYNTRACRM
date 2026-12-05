/** Isolated Chromium acceptance for CP-CRM-BOARD-NAV-02A recursive navigation. */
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
 '/frontend/board-navigation-sections.css',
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

class Page{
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
  "location.pathname==='/frontend/tests/fixtures/board-navigation-sections.html'&&document.readyState==='complete'&&typeof window.boardNavReady!=='undefined'"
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
 await sleep(500);
}

async function run(){
 const executable=chromePath();
 if(!executable)throw Error('BLOCKED: Chromium unavailable');
 const profile=mkdtempSync(join(tmpdir(),'apsyntra-board-nav-02a-'));
 let browser=null;
 let page=null;
 await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
 const href='http://127.0.0.1:'+server.address().port+
  '/frontend/tests/fixtures/board-navigation-sections.html?legacy=1';
 try{
  browser=await launchBrowser(executable,profile);
  page=await openPage(browser,href);
  await page.call('Emulation.setDeviceMetricsOverride',{
   width:1280,height:1000,deviceScaleFactor:1,mobile:false
  });

  const desktop=await page.evaluate(`(async()=>{
   const tick=()=>new Promise(resolve=>setTimeout(resolve,25));
   const find=selector=>{
    const element=document.querySelector(selector);
    if(!element)throw Error('Missing element: '+selector);
    return element;
   };
   const group=id=>find('.board-nav-group[data-section-id="'+id+'"]');
   const sectionId=name=>{
    const match=[...document.querySelectorAll('.board-nav-group[data-section-id]')]
     .find(node=>node.querySelector('.board-nav-section-name')?.textContent===name);
    if(!match)throw Error('Missing section: '+name);
    return match.dataset.sectionId;
   };
   const createRoot=async name=>{
    find('[data-board-nav-action="create"]').click();
    const form=find('[data-board-nav-create-form][data-parent-id=""]');
    form.querySelector('input').value=name;
    form.requestSubmit();
    await tick();
    return sectionId(name);
   };
   const createChild=async(parentId,name)=>{
    const parent=group(parentId);
    parent.querySelector('[data-board-nav-action="create-child"]').click();
    const form=parent.querySelector(':scope > [data-board-nav-create-form]');
    if(!form||form.hidden)throw Error('Child-section form did not open');
    form.querySelector('input').value=name;
    form.requestSubmit();
    await tick();
    return sectionId(name);
   };
   const moveBoard=async(boardId,parentId)=>{
    const row=find('[data-board-id="'+boardId+'"]');
    const menu=row.querySelector('.board-nav-move-menu');
    menu.querySelector('summary').click();
    await tick();
    const selector=parentId||'ungrouped';
    const button=menu.querySelector('[data-board-nav-move-target="'+selector+'"]');
    if(!button)throw Error('Missing move destination: '+selector);
    button.click();
    await tick();
   };
   const moveSection=async(sectionId,parentId)=>{
    const parent=group(sectionId);
    parent.querySelector('.board-nav-section-menu>summary').click();
    await tick();
    const details=parent.querySelector('.board-nav-section-parent-menu');
    details.querySelector('summary').click();
    await tick();
    const selector=parentId||'root';
    const button=details.querySelector('[data-board-nav-parent-target="'+selector+'"]');
    if(!button)throw Error('Missing parent destination: '+selector);
    button.click();
    await tick();
   };
   const drag=async(handleSelector,targetSelector,position,pointerType='mouse')=>{
    const handle=find(handleSelector);
    const target=find(targetSelector);
    target.scrollIntoView({block:'center'});
    const from=handle.getBoundingClientRect();
    const to=target.getBoundingClientRect();
    let x=to.left+Math.max(5,to.width/2);
    let y=to.top+to.height/2;
    if(target.matches('.board-nav-group[data-section-id]')){
     const heading=target.querySelector(':scope > .board-nav-group-heading');
     const bounds=heading.getBoundingClientRect();
     x=bounds.left+bounds.width/2;
     if(position==='before')y=bounds.top+1;
     else if(position==='after')y=bounds.bottom-1;
     else y=bounds.top+bounds.height/2;
    }else if(position==='before')y=to.top+2;
    else if(position==='after')y=to.bottom-2;
    const pointer=(type,clientX,clientY)=>new PointerEvent(type,{
     bubbles:true,cancelable:true,pointerId:37,pointerType,button:0,clientX,clientY
    });
    handle.dispatchEvent(pointer('pointerdown',from.left+from.width/2,from.top+from.height/2));
    handle.dispatchEvent(pointer('pointermove',x,y));
    handle.dispatchEvent(pointer('pointerup',x,y));
    await tick();
   };
   const state=()=>window.boardNav.getState();
   const countSections=nodes=>nodes.reduce((sum,node)=>sum+1+
    countSections(node.children.filter(child=>child.type==='section')),0);
   const parentOf=(tree,id)=>{
    const visit=(nodes,parent=null)=>{
     for(const node of nodes){
      if(node.id===id)return parent;
      if(node.type==='section'){
       const nested=visit(node.children,node.id);
       if(nested!==undefined)return nested;
      }
     }
     return undefined;
    };
    return visit(tree.nodes,null);
   };
   const boardParent=id=>{
    const row=find('[data-board-id="'+id+'"]');
    return row.closest('.board-nav-group[data-section-id]')?.dataset.sectionId||null;
   };
   const childOrder=id=>[...group(id).querySelector(':scope > .board-nav-items').children]
    .map(node=>node.dataset.boardId||node.dataset.sectionId);
   const routes=()=>[...document.querySelectorAll('a.sidebar-recent-link')]
    .map(link=>link.getAttribute('href')).sort();
   const originalRoutes=routes();

   await window.boardNavReady;
   if(document.querySelectorAll('.board-nav-item-row').length!==256)
    throw Error('Fixture did not render all 256 existing board entries');

   const legacy=state();
   if(legacy.version!==2)throw Error('Legacy preference was not migrated to model version 2');
   const legacyId=sectionId('Legacy Operations');
   if(boardParent('33333333-3333-4333-8333-333333333333')!==legacyId||
      boardParent('44444444-4444-4444-8444-444444444444')!==legacyId)
    throw Error('Version 1 board assignments were not preserved');
   await window.boardNav.flush();

   const engineering=await createRoot('Engineering');
   const research=await createChild(engineering,'Research & Development');
   const spare=await createChild(research,'Spare parts test reports');
   await moveBoard('33333333-3333-4333-8333-333333333333',research);
   await moveBoard('44444444-4444-4444-8444-444444444444',spare);
   await moveBoard('55555555-5555-4555-8555-555555555555',research);
   if(boardParent('33333333-3333-4333-8333-333333333333')!==research||
      boardParent('44444444-4444-4444-8444-444444444444')!==spare)
    throw Error('Board movement into nested parents failed');

   const operations=await createRoot('Operations');
   await moveSection(spare,operations);
   if(state().nodes.find(node=>node.id===operations).children[0].id!==spare)
    throw Error('Section parent menu did not reparent a nested section');

   await drag(
    '[data-board-id="55555555-5555-4555-8555-555555555555"] .board-nav-board-handle',
    '[data-board-id="33333333-3333-4333-8333-333333333333"]',
    'before'
   );
   const researchOrder=childOrder(research);
   if(researchOrder.indexOf('55555555-5555-4555-8555-555555555555')>=
      researchOrder.indexOf('33333333-3333-4333-8333-333333333333'))
    throw Error('Board drag-before did not reorder sibling boards');
   if(boardParent('55555555-5555-4555-8555-555555555555')!==research)
    throw Error('Board drag-before changed its parent');

   await drag(
    '[data-board-id="99999999-9999-4999-8999-999999999991"] .board-nav-board-handle',
    '.board-nav-group[data-section-id="'+spare+'"]',
    'inside'
   );
   if(boardParent('99999999-9999-4999-8999-999999999991')!==spare)
    throw Error('Board drag-inside did not assign the nested parent');

   await drag(
    '[data-board-nav-section-handle][data-section-id="'+spare+'"]',
    '.board-nav-group[data-section-id="'+research+'"]',
    'after'
   );
   if(parentOf(state(),spare)!==engineering)
    throw Error('Section drag-after did not move it to the sibling level');

   const module=await import('/frontend/board-navigation-sections.js?v=cp-crm-board-nav-02a-20261205');
   const beforeCycle=state();
   const invalidCycle=module.moveSectionToParent(beforeCycle,engineering,spare);
   if(JSON.stringify(invalidCycle)!==JSON.stringify(beforeCycle))
    throw Error('Cycle prevention allowed a parent to move into its descendant');

   await moveSection(spare,research);
   if(parentOf(state(),spare)!==research)
    throw Error('Section reparenting menu failed after drag');

   group(engineering).querySelector('[data-board-nav-action="collapse"]').click();
   if(!group(engineering).querySelector(':scope > .board-nav-items').hidden)
    throw Error('Parent collapse failed');
   group(engineering).querySelector('[data-board-nav-action="collapse"]').click();
   if(group(engineering).querySelector(':scope > .board-nav-items').hidden)
    throw Error('Parent expand failed');

   group(spare).querySelector('.board-nav-section-menu>summary').click();
   await tick();
   const color=group(spare).querySelector('[data-board-nav-color]');
   color.value='#e05252';
   color.dispatchEvent(new Event('change',{bubbles:true}));
   await tick();
   const recolored=group(spare);
   if(recolored.dataset.sectionColor!=='#E05252' ||
      recolored.querySelector(':scope > .board-nav-section-rail rect')?.getAttribute('fill')!=='#E05252' ||
      recolored.querySelector(':scope > .board-nav-group-heading .board-nav-section-color circle')
       ?.getAttribute('fill')!=='#E05252')
    throw Error('Nested section custom color failed');

   const rename=group(spare).querySelector('[data-board-nav-action="rename"]');
   rename.click();
   const renameForm=find('[data-board-nav-rename-form][data-section-id="'+spare+'"]');
   renameForm.querySelector('input').value='Spare Parts QA';
   renameForm.requestSubmit();
   await tick();
   if(group(spare).querySelector('.board-nav-section-name').textContent!=='Spare Parts QA')
    throw Error('Nested section rename failed');

   const tempRoot=await createRoot('Temporary Root');
   const tempChild=await createChild(tempRoot,'Promoted Child');
   await moveBoard('99999999-9999-4999-8999-999999999992',tempRoot);
   await moveBoard('99999999-9999-4999-8999-999999999993',tempChild);
   const tempGroup=group(tempRoot);
   tempGroup.querySelector('.board-nav-section-menu>summary').click();
   await tick();
   tempGroup.querySelector('[data-board-nav-action="delete"]').click();
   await tick();
   if(!document.querySelector('.board-nav-group[data-section-id="'+tempChild+'"]'))
    throw Error('Deleting a parent did not promote its child section');
   if(boardParent('99999999-9999-4999-8999-999999999992')!==null||
      boardParent('99999999-9999-4999-8999-999999999993')!==tempChild)
    throw Error('Deleting a parent did not preserve and promote its children correctly');

   await moveBoard('99999999-9999-4999-8999-999999999994',operations);
   const operationsGroup=group(operations);
   operationsGroup.querySelector('.board-nav-section-menu>summary').click();
   await tick();
   operationsGroup.querySelector('[data-board-nav-action="delete"]').click();
   await tick();
   if(!document.querySelector('.board-nav-group[data-section-id="'+spare+'"]'))
    throw Error('Root deletion did not promote its nested sections');
   if(boardParent('99999999-9999-4999-8999-999999999994')!==null)
    throw Error('Root deletion did not return direct board children to ungrouped');

   const activeLink=find('a[href="#/boards/99999999-9999-4999-8999-999999999993"]');
   activeLink.classList.add('active');
   await tick();
   const activeGroup=activeLink.closest('.board-nav-group[data-section-id]');
   if(!activeGroup||activeGroup.hidden)
    throw Error('Active board lost its visible parent path');

   document.querySelector('.aps-sidebar').classList.add('aps-sidebar-searching');
   const visibleLink=find('a[href="#/boards/99999999-9999-4999-8999-999999999993"]');
   visibleLink.classList.remove('aps-search-hidden');
   for(const link of document.querySelectorAll('a.sidebar-recent-link')){
    if(link!==visibleLink)link.classList.add('aps-search-hidden');
   }
   await tick();
   if(visibleLink.closest('.board-nav-group[data-section-id]').hidden)
    throw Error('Search hid a parent containing a matching descendant');
   document.querySelector('.aps-sidebar').classList.remove('aps-sidebar-searching');
   for(const link of document.querySelectorAll('a.sidebar-recent-link'))link.classList.remove('aps-search-hidden');
   await tick();

   document.documentElement.setAttribute('data-aps-monday-theme','dark');
   const darkMenu=group(spare).querySelector('.board-nav-section-menu');
   darkMenu.querySelector('summary').click();
   await tick();
   const darkColor=getComputedStyle(darkMenu.querySelector('.board-nav-section-menu-items')).backgroundColor;
   if(darkColor!=='rgb(30, 41, 59)')throw Error('Dark appearance menu color failed: '+darkColor);
   darkMenu.open=false;
   document.documentElement.setAttribute('data-aps-monday-theme','light');
   const lightColor=getComputedStyle(group(spare).querySelector('.board-nav-group-heading')).color;
   if(!lightColor)throw Error('Light appearance section text is unavailable');

   const keyboardLink=find('a[href="#/boards/55555555-5555-4555-8555-555555555555"]');
   keyboardLink.focus();
   keyboardLink.dispatchEvent(new KeyboardEvent('keydown',{
    key:'ArrowDown',altKey:true,bubbles:true,cancelable:true
   }));
   await tick();
   if(boardParent('55555555-5555-4555-8555-555555555555')!==research)
    throw Error('Keyboard board reorder changed its parent');

   const originalCount=document.querySelectorAll('.board-nav-item-row').length;
   if(originalCount!==256)throw Error('A board was lost during nested operations: '+originalCount);
   if(routes().join('|')!==originalRoutes.join('|'))
    throw Error('Existing board routes changed during hierarchy operations');

   await window.boardNav.flush();
   const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('apsyntra-board-navigation-preferences',1);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
   });
   const tx=db.transaction('workspace-navigation','readonly');
   const key='apsyntra.board-nav.v1:11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222';
   const row=await new Promise((resolve,reject)=>{
    const request=tx.objectStore('workspace-navigation').get(key);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
   });
   db.close();
   if(!row||JSON.parse(row.value).version!==2)
    throw Error('Migrated recursive preference was not persisted as version 2');

   return {
    boardCount:originalCount,
    sectionCount:countSections(state().nodes),
    legacyMigrated:true,
    routes:routes(),
    routeCount:routes().length,
    nestedSectionName:group(spare).querySelector('.board-nav-section-name').textContent,
    darkMenuColor:darkColor
   };
  })()`);

  assert.equal(desktop.boardCount,256);
  assert.equal(desktop.legacyMigrated,true);
  assert.equal(desktop.routeCount,256);
  assert.equal(desktop.nestedSectionName,'Spare Parts QA');

  await page.call('Emulation.setDeviceMetricsOverride',{
   width:390,height:844,deviceScaleFactor:1,mobile:true
  });
  const mobile=await page.evaluate(`(()=>{
   const sidebar=document.querySelector('.aps-sidebar');
   document.querySelector('.shell').classList.add('sidebar-mobile-open');
   const handle=document.querySelector('[data-board-id="55555555-5555-4555-8555-555555555555"] .board-nav-board-handle');
   const target=document.querySelector('.board-nav-group[data-section-id]');
   if(!handle||getComputedStyle(handle).display==='none')
    throw Error('Mobile board drag handle is not visible in the expanded sidebar');
   const from=handle.getBoundingClientRect();
   target.scrollIntoView({block:'center'});
   const heading=target.querySelector(':scope > .board-nav-group-heading').getBoundingClientRect();
   const pointer=(type,x,y)=>new PointerEvent(type,{
    bubbles:true,cancelable:true,pointerId:71,pointerType:'touch',button:0,clientX:x,clientY:y
   });
   handle.dispatchEvent(pointer('pointerdown',from.left+from.width/2,from.top+from.height/2));
   handle.dispatchEvent(pointer('pointermove',heading.left+heading.width/2,heading.top+heading.height/2));
   handle.dispatchEvent(pointer('pointerup',heading.left+heading.width/2,heading.top+heading.height/2));
   return {
    boardCount:document.querySelectorAll('.board-nav-item-row').length,
    toolbarVisible:getComputedStyle(document.querySelector('.board-nav-toolbar')).display!=='none'
   };
  })()`);
  assert.equal(mobile.boardCount,256);
  assert.equal(mobile.toolbarVisible,true);

  await page.evaluate('window.boardNav.flush()');
  await page.call('Page.reload');
  await waitForReload(page);
  const afterReload=await page.evaluate(`(()=>{
   const state=window.boardNav.getState();
   const boards=[...document.querySelectorAll('.board-nav-item-row')].map(row=>row.dataset.boardId);
   const routes=[...document.querySelectorAll('a.sidebar-recent-link')].map(link=>link.getAttribute('href')).sort();
   return {
    version:state.version,
    boardCount:boards.length,
    sectionCount:(function count(nodes){return nodes.reduce((sum,node)=>sum+1+
      count(node.children.filter(child=>child.type==='section')),0);})(state.nodes),
    legacyName:state.nodes.find(node=>node.name==='Legacy Operations')?.name||null,
    routes
   };
  })()`);
  assert.equal(afterReload.version,2);
  assert.equal(afterReload.boardCount,256);
  assert.ok(afterReload.sectionCount>=3);
  assert.deepEqual(afterReload.routes,desktop.routes);

  const other=await openPage(browser,
   'http://127.0.0.1:'+server.address().port+
   '/frontend/tests/fixtures/board-navigation-sections.html?scope=99999999-9999-4999-8999-999999999999:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  const otherScope=await other.evaluate(`(()=>({
   sections:window.boardNav.getState().nodes.length,
   boards:document.querySelectorAll('.board-nav-item-row').length
  }))()`);
  assert.equal(otherScope.sections,0,'another user/workspace must not inherit the first layout');
  assert.equal(otherScope.boards,256);

  other.close();
  page.close();
  await closeBrowser(browser,null);
  browser=null;

  browser=await launchBrowser(executable,profile);
  page=await openPage(browser,href);
  const afterRestart=await page.evaluate(`(()=>{
   const state=window.boardNav.getState();
   return {
    version:state.version,
    boardCount:document.querySelectorAll('.board-nav-item-row').length,
    sectionCount:(function count(nodes){return nodes.reduce((sum,node)=>sum+1+
      count(node.children.filter(child=>child.type==='section')),0);})(state.nodes),
    legacyName:state.nodes.find(node=>node.name==='Legacy Operations')?.name||null
   };
  })()`);
  assert.equal(afterRestart.version,2);
  assert.equal(afterRestart.boardCount,256);
  assert.ok(afterRestart.sectionCount>=3);
  assert.equal(afterRestart.legacyName,'Legacy Operations');

  console.log('BOARD_NAV_02A_BROWSER_PASS: v1 migration, recursive create/move/delete, before/inside/after drag, cycle prevention, menus, keyboard, search, active path, light/dark, mobile touch, refresh, browser restart and scope isolation');
 }finally{
  await closeBrowser(browser,page);
  await new Promise(resolveClose=>server.close(resolveClose));
  rmSync(profile,{recursive:true,force:true,maxRetries:20,retryDelay:150});
 }
}

run().catch(error=>{
 console.error('BOARD_NAV_02A_BROWSER_FAILED:',error);
 process.exitCode=1;
});
