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
 const geometryFailures=[];
 const contrastMetrics={title:Infinity,input:Infinity,close:Infinity,actions:Infinity};
 const minimumContrast={light:{...contrastMetrics},dark:{...contrastMetrics}};
 async function loadFixture(width,hasTouch,theme=null){
  const page=await browser.newPage({viewport:{width,height:860},hasTouch,colorScheme:theme,reducedMotion:theme?'reduce':'no-preference'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==base||route.request().method()!=='GET')return route.abort();
   if(url.pathname==='/form-dismissal-fixture')return route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><div id="app"><div class="shell"><main class="main main-content fixture-app"><button id="open-form">Open form</button></main></div></div>'});
   return route.continue();
  });
  await page.goto(base+'/form-dismissal-fixture');
  await page.evaluate(async ({source,theme})=>{
   const {startDarkAdapter,parseColor,luminance}=await import('/frontend/dark-adapter.js');
   if(theme){
    document.documentElement.setAttribute('data-aps-monday-theme',theme);
    startDarkAdapter(document,{cssHref:'/frontend/dark-adapter.css?v=cp-dash-dark-01-20261205'});
   }
   window.fixtureContrast=element=>{
    const ink=parseColor(getComputedStyle(element).color);
    let surface=element;
    let fill=null;
    while(surface&&!fill){
     const background=parseColor(getComputedStyle(surface).backgroundColor);
     if(background?.a===1)fill=background;
     surface=surface.parentElement;
    }
    if(!ink||!fill||ink.a!==1)throw Error('Expected solid computed dialog colours');
    const lights=[luminance(ink),luminance(fill)].sort((a,b)=>b-a);
    return (lights[0]+0.05)/(lights[1]+0.05);
   };
   const {isOverlayDismissClick,FORM_DISMISS_EVENT}=await import('/frontend/form-dismissal.js');
   const {renderFRTRequestWizard,enhanceFRTRequestWizard}=await import('/frontend/frt-request-wizard.js');
   const {mountFRTRequestDraft}=await import('/frontend/frt-request-draft.js');
   const {oiIcon,oiSubmitIcon}=await import('/frontend/order-intake-icons.js');
   const run=new Function('isOverlayDismissClick','FORM_DISMISS_EVENT','renderFRTRequestWizard','enhanceFRTRequestWizard','mountFRTRequestDraft','oiIcon','oiSubmitIcon',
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
     simple(title='Test editor'){openModal(title,'<input name="requiredValue" required aria-label="Details">',async()=>{events.submits++;},{orderIntake:root.querySelector('.fixture-app').classList.contains('aps-order-intake-shell')});}
    };
    document.querySelector('#open-form').onclick=()=>window.fixture.open();`);
   run(isOverlayDismissClick,FORM_DISMISS_EVENT,renderFRTRequestWizard,enhanceFRTRequestWizard,mountFRTRequestDraft,oiIcon,oiSubmitIcon);
  },{source:controller,theme});
  return {page,errors};
 }
 for(const [width,hasTouch] of [[1280,false],[768,false],[390,true]]){
  const {page,errors}=await loadFixture(width,hasTouch);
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
  await page.close();
 }
  // These existing caller labels exercise the real shared dialog controller.
  const surfaces=[
   ['order-intake','aps-order-intake-shell','Edit APSYNT-2026-NORTHWINDINDUSTRIESSERVICES012402603724682304712'],
   ['time-tracker','aps-time-tracker-shell','Assign department · Aleksandra Northwind-Fitzgerald-Castellanos-Yamaguchi-Smith-Williams-Romero-Ortega'],
   ['boards','aps-boards-shell','Edit board — FY2026-NorthwindIntercompanyProjectMaterialsAndEquipmentTrackingRegister'],
  ];
  // Separate browser contexts reproduce stable light and dark sessions, not a theme transition.
  for(const screenWidth of [320,390,768,1440]){
   for(const theme of ['light','dark']){
    const hasTouch=screenWidth<=390;
    const {page,errors}=await loadFixture(screenWidth,hasTouch,theme);
    for(const [surface,scope,title] of surfaces){
     await page.locator('#open-form').focus();
     await page.evaluate(({scope,title})=>{
      document.querySelector('.fixture-app').classList.add(scope);
      window.fixture.simple(title);
     },{scope,title});
     const dialog=page.getByRole('dialog',{name:title,exact:true});
     const close=dialog.getByRole('button',{name:'Close dialog'});
     const contrast=await dialog.evaluate(async dialog=>{
      // Let the shipped dark adapter apply its queued surface classes.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return {
       title:window.fixtureContrast(dialog.querySelector('#modal-title')),
       input:window.fixtureContrast(dialog.querySelector('[name=requiredValue]')),
       close:window.fixtureContrast(dialog.querySelector('.modal-close')),
       actions:Math.min(...[...dialog.querySelectorAll('.modal-actions button')].map(window.fixtureContrast)),
      };
     });
     for(const key of Object.keys(minimumContrast[theme])){
      minimumContrast[theme][key]=Math.min(minimumContrast[theme][key],contrast[key]);
     }
     const geometry=await dialog.evaluate(dialog=>{
      const heading=dialog.querySelector('#modal-title');
      const titleRange=document.createRange();
      titleRange.selectNodeContents(heading);
      const titleRects=[...titleRange.getClientRects()];
      const {left,right,top,bottom}=dialog.getBoundingClientRect();
      const close=dialog.querySelector('.modal-close').getBoundingClientRect();
      return {
       pageFits:document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,
       closeFits:close.left>=left-1&&close.right<=right+1&&close.top>=top-1&&close.bottom<=bottom+1,
       textFits:titleRects.every(rect=>rect.left>=left-1&&rect.right<=Math.min(right,close.left)+1),
       contentFits:dialog.scrollWidth<=dialog.clientWidth+1,
       dialogWidth:right-left,scrollWidth:dialog.scrollWidth,closeRight:close.right,dialogRight:right,
      };
     });
     const label=surface+'-'+screenWidth+'-'+theme;
     if(process.env.CRM_DIALOG_QA_SCREENSHOTS&&screenWidth===320){
      await page.screenshot({path:process.env.CRM_DIALOG_QA_SCREENSHOTS+'/'+label+'.png'});
     }
     if(contrast.title<4.5||contrast.input<4.5||contrast.actions<4.5||contrast.close<3){
      geometryFailures.push([label,{contrast}]);
     }
     if(!geometry.pageFits||!geometry.closeFits||!geometry.textFits||!geometry.contentFits){
      geometryFailures.push([label,geometry]);
      await page.keyboard.press('Escape');
     }else if(hasTouch){
      await close.tap();
     }else{
      await close.focus();
      await page.keyboard.press('Enter');
     }
     await dialog.waitFor({state:'detached'});
     assert.equal(await page.locator('#open-form').evaluate(el=>el===document.activeElement),true);
     await page.evaluate(scope=>document.querySelector('.fixture-app').classList.remove(scope),scope);
    }
    assert.deepEqual(errors,[]);
    await page.close();
   }
  }

 if(geometryFailures.length)console.error('CRM_DIALOG_TITLE_LAYOUT',JSON.stringify(geometryFailures));
 assert.deepEqual(geometryFailures,[],'long caller labels keep all title text and the close control inside the dialog');
 console.log('CRM_DIALOG_CONTRAST',JSON.stringify(minimumContrast));
 console.log('CRM_DIALOG_TITLE_LAYOUT_PASS: 24 light/dark cases, four viewport widths, three real caller title patterns');
 console.log('CRM_FORM_DISMISSAL_BROWSER_PASS: mouse, touch, empty and dirty forms, retained sensitive input in memory, explicit save/close and focus recovery');
}finally{
 await browser?.close();
 await new Promise(ok=>server.close(ok));
}
