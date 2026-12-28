import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';

const server=await createServer({configFile:fileURLToPath(new URL('../vite.config.js',import.meta.url)),
 logLevel:'error',server:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
 await server.listen();
 const url='http://127.0.0.1:'+server.httpServer.address().port+'/frontend/tests/fixtures/tradelink-background-refresh.html';
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,1440])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,colorScheme:theme});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/favicon.ico',route=>route.fulfill({status:204,body:''}));
  // A font swap can shrink the horizontal scroll range before any refresh.
  // Delay font delivery deliberately and establish the baseline after actual
  // layout readiness, rather than accepting scroll drift or retrying tests.
  await page.route('**/*.woff2*',async route=>{await new Promise(resolve=>setTimeout(resolve,250));await route.continue();});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.ready===true);
  await page.evaluate(async theme=>{
   document.documentElement.dataset.apsMondayTheme=theme;
   const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   await frames();await document.fonts.ready;await frames();
   window.prepareUi();await frames();
  },theme);
  const initial=await page.evaluate(()=>window.snapshot());
  assert.match(initial.page,/Page 2/);assert.equal(initial.query,'unapplied draft search');assert.equal(initial.checked,true);
  assert.match(initial.selection,/2 selected/);assert.match(initial.historical,/Revision/);assert.equal(initial.busy,false);assert.ok(initial.advancedOpen&&initial.previewFocused);
  for(let cycle=0;cycle<20;cycle++){
   assert.equal(await page.evaluate(()=>window.refresh(false)),true,'unchanged snapshot must retain identity');
  }
  const unchanged=await page.evaluate(()=>window.snapshot());
  for(const field of ['page','query','checked','selection','historical','current','sameRow','sameCheckbox','samePreview','sameInput','busy','scrollLeft','scrollY','advancedOpen','previewFocused'])assert.equal(unchanged[field],initial[field],field);
  assert.equal(unchanged.readCalls,20);assert.equal(unchanged.previewCalls,20);
  assert.equal(await page.evaluate(()=>window.refresh(true)),false);
  const changed=await page.evaluate(()=>window.snapshot());
  for(const field of ['page','query','checked','selection','historical','busy','scrollLeft','scrollY','advancedOpen','previewFocused'])assert.equal(changed[field],initial[field],field);
  assert.notEqual(changed.current,initial.current);assert.equal(changed.selectionIds,2);
  assert.ok(changed.sameRow&&changed.sameCheckbox&&changed.samePreview&&changed.sameInput,'React controls remounted: '+JSON.stringify(changed));
  assert.deepEqual(errors,[]);
  console.log('TRADELINK_QUIET_REFRESH_BROWSER_PASS '+JSON.stringify({width,theme,unchanged:20,changed:1,pagePreserved:true,
   selectionPreserved:true,previewRevisionPreserved:true,sameNodes:true,scrollAndFocusPreserved:true,reads:changed.readCalls,previewReads:changed.previewCalls}));
  await page.close();
 }
}finally{await browser?.close();await server.close();}
