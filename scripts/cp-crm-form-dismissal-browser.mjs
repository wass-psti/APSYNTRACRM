import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const app=await readFile(process.env.FORM_TEST_APP_SOURCE||new URL('../frontend/app.js',import.meta.url),'utf8');
const hideFirst=app.indexOf('function hideModal('),hideEnd=app.indexOf('\nfunction openModal(',hideFirst);
const first=app.indexOf('function openModal('),end=app.indexOf('\nfunction openFRTCollabPanel(',first);
assert.ok(hideFirst>=0&&hideEnd>hideFirst&&first>hideEnd&&end>first,'shared modal lifecycle can be loaded');
const controller=app.slice(hideFirst,hideEnd)+'\n'+app.slice(first,end);
const root=resolve(import.meta.dirname,'../frontend');
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 const file=resolve(root,path.slice('/frontend/'.length));
 if(req.method!=='GET'||!path.startsWith('/frontend/')||!file.startsWith(root+'/')){
  res.writeHead(404).end();return;
 }
 try{
  const body=await readFile(file),ext=extname(file);
  const type=ext==='.css'?'text/css':ext==='.js'?'text/javascript':'application/octet-stream';
  res.writeHead(200,{'Content-Type':type}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
let browser;
try{
 const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||
  (process.platform==='darwin'?'/Applications/Chromium.app/Contents/MacOS/Chromium':chromium.executablePath())});
 for(const [width,hasTouch] of [[1280,false],[768,false],[390,true]]){
  const page=await browser.newPage({viewport:{width,height:860},hasTouch});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==base||route.request().method()!=='GET')return route.abort();
   if(url.pathname==='/form-dismissal-fixture')return route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><main id="app"><button id="open-form">Open form</button></main>'});
   return route.continue();
  });
  await page.goto(base+'/form-dismissal-fixture');
  await page.evaluate(async source=>{
   const {isOverlayDismissClick,FORM_DISMISS_EVENT}=await import('/frontend/form-dismissal.js');
   const {renderFRTRequestWizard,enhanceFRTRequestWizard}=await import('/frontend/frt-request-wizard.js');
   const {mountFRTRequestDraft}=await import('/frontend/frt-request-draft.js');
   const run=new Function('isOverlayDismissClick','FORM_DISMISS_EVENT','renderFRTRequestWizard','enhanceFRTRequestWizard','mountFRTRequestDraft',
    `let modal=null,draftController=null;
    const root=document.querySelector('#app'),e=s=>String(s),toast=()=>{},notice=error=>{throw error;};
    const events={saves:[],clears:0,submits:0},companies=[{code:'WAO',name:'Synthetic WAO'}];
    function flushVisibleBoardContent(){}
    ${source}
    window.fixture={
     events,
     open(){draftController=null;openModal('New Fund Request',renderFRTRequestWizard({companies,requestDate:'2026-12-16'}),async()=>{events.submits++;draftController?.clear();});
      const wizard=enhanceFRTRequestWizard(modal);
      window.fixture.wizard=wizard;
      draftController=mountFRTRequestDraft(modal,{companies,wizard,delay:3600000,store:{load:()=>null,save:d=>{events.saves.push(d);return true;},clear:()=>{events.clears++;return true;}}});
     },
     replace(){hideModal();},
     simple(){openModal('Test editor','<input name="requiredValue" required>',async()=>{events.submits++;});}
    };
    document.querySelector('#open-form').onclick=()=>window.fixture.open();`);
   run(isOverlayDismissClick,FORM_DISMISS_EVENT,renderFRTRequestWizard,enhanceFRTRequestWizard,mountFRTRequestDraft);
  },controller);
  const view=page.locator('.modal-backdrop');
  const outside=async()=>{
   const point=await page.evaluate(()=>{
    const tag=document.querySelector('.modal-backdrop');
    return [[2,2],[innerWidth-2,2],[2,innerHeight-2],[innerWidth-2,innerHeight-2]]
     .find(([x,y])=>document.elementFromPoint(x,y)===tag);
   });
   assert.ok(point,'expected a visible backdrop');
   await (hasTouch?page.touchscreen.tap(...point):page.mouse.click(...point));
  };
  await page.click('#open-form');
  await outside();
  assert.equal(await view.isVisible(),true,'even the empty request must remain open');
  await page.selectOption('[name=companyCode]','WAO');
  await page.selectOption('[name=expenseCategory]',{index:1});
  await page.fill('[name=expenseAmount]','125');
  await page.evaluate(()=>window.fixture.wizard.setStep(2));
  await page.fill('[name=recipientAccount]','SYNTHETIC-ACCOUNT');
  await outside();
  assert.equal(await page.inputValue('[name=recipientAccount]'),'SYNTHETIC-ACCOUNT');
  if(!hasTouch)assert.equal(await page.locator('[name=recipientAccount]').evaluate(el=>el===document.activeElement),true);
  await page.evaluate(()=>window.fixture.wizard.setStep(3));
  await page.fill('[name=description]','Keep this draft until explicit dismissal.');
  await outside();
  assert.equal(await page.inputValue('[name=description]'),'Keep this draft until explicit dismissal.');
  assert.deepEqual(await page.evaluate(()=>window.fixture.events),{saves:[],clears:0,submits:0});
  await page.getByRole('button',{name:'Close dialog'}).click();
  assert.equal(await view.count(),0);
  assert.equal(await page.locator('#open-form').evaluate(el=>el===document.activeElement),true);
  const saved=await page.evaluate(()=>window.fixture.events.saves);
  assert.equal(saved.length,1,'explicit close saves the draft exactly once');
  assert.equal(saved[0].step,3);
  assert.match(saved[0].description,/Keep this draft/);
  assert.ok(!JSON.stringify(saved).includes('SYNTHETIC-ACCOUNT'),'account number remains out of persisted drafts');

  await page.evaluate(()=>window.fixture.simple());
  await page.fill('[name=requiredValue]','Keep until submit');
  await outside();
  assert.equal(await page.inputValue('[name=requiredValue]'),'Keep until submit');
  await page.getByRole('button',{name:'Save changes'}).click();
  assert.equal(await view.count(),0);
  assert.equal(await page.evaluate(()=>window.fixture.events.submits),1);

  // Successful Fund Request submission clears and disposes its local draft.
  await page.evaluate(()=>window.fixture.open());
  await page.selectOption('[name=companyCode]','WAO');
  await page.selectOption('[name=expenseCategory]',{index:1});
  await page.fill('[name=expenseAmount]','125');
  await page.fill('[name=dateNeeded]','2026-12-17');
  await page.selectOption('[name=fundSource]',{index:1});
  await page.evaluate(()=>window.fixture.wizard.setStep(2));
  await page.fill('[name=recipientAccount]','123456789');
  await page.evaluate(()=>window.fixture.wizard.setStep(3));
  await page.selectOption('[name=department]',{index:1});
  await page.fill('[name=description]','Submitted draft must not be restored.');
  await page.getByRole('button',{name:'Save changes'}).click();
  await view.waitFor({state:'detached',timeout:5000});
  const afterSubmit=await page.evaluate(()=>window.fixture.events);
  assert.equal(afterSubmit.submits,2);
  assert.equal(afterSubmit.clears,1);
  assert.equal(afterSubmit.saves.length,2,'submit flushes once before clearing the draft');
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.equal((await page.evaluate(()=>window.fixture.events.saves.length)),2,
   'a cleared draft is not recreated by later pagehide');

  // Programmatic modal replacement is also a real close and flushes once.
  await page.evaluate(()=>window.fixture.open());
  await page.selectOption('[name=companyCode]','WAO');
  await page.selectOption('[name=expenseCategory]',{index:1});
  await page.fill('[name=expenseAmount]','75');
  await page.evaluate(()=>window.fixture.wizard.setStep(3));
  await page.fill('[name=description]','Programmatic close must flush once.');
  await page.evaluate(()=>window.fixture.replace());
  assert.equal(await view.count(),0);
  const afterReplace=await page.evaluate(()=>window.fixture.events);
  assert.equal(afterReplace.saves.length,3,'programmatic close flushes the current draft exactly once');
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.equal((await page.evaluate(()=>window.fixture.events.saves.length)),3,
   'disposed draft listeners do not save again after replacement');

  await page.evaluate(async()=>{
   const {openTimeTrackerAddDepartmentModal}=await import('/frontend/apps/TimeTracker/time-tracker-add-department-modal.js');
   openTimeTrackerAddDepartmentModal({trigger:document.querySelector('#open-form'),
    onSubmit:async()=>{throw Error('Backdrop must not submit an Add Department form');}});
  });
  await outside();
  assert.equal(await page.locator('.tt-add-department-backdrop').count(),1);
  await page.fill('#tt-add-department-name','Synthetic department');
  await outside();
  assert.equal(await page.inputValue('#tt-add-department-name'),'Synthetic department');
  await page.locator('.tt-add-department-cancel').click();
  assert.equal(await view.count(),0);
  assert.deepEqual(errors,[]);
 }
 console.log('CRM_FORM_DISMISSAL_BROWSER_PASS: mouse, touch, empty and dirty forms, retained sensitive input in memory, explicit save/close and focus recovery');
}finally{
 await browser?.close();
 await new Promise(ok=>server.close(ok));
}
