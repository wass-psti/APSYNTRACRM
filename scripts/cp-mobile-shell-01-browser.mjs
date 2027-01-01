/** CP-MOBILE-SHELL-01 — the real CRM on a phone: header, bottom bar, boards, install files. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const PAGES=['boards','workspace','time-tracker','fund-tracker','fueltrack','tradelink','material-sourcing','daily-department-activity','intracom','inventory','project-leads','employee-evaluation','paseo','settings'];
const shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;
const browser=await launchFixtureBrowser();
try{
 for(const theme of ['light','dark']){
  const app=await openBoardApp(browser,{width:390,theme}),page=app.page;
  await page.locator('tr[data-bulk-row]').first().waitFor();await page.locator('.apsm-page-nav').waitFor();await page.waitForTimeout(800);
  const shot=name=>shots?page.screenshot({path:shots+'/mobile-shell-01-'+name+'-'+theme+'.png'}):null;
  const go=async hash=>{await page.evaluate(h=>{location.hash=h;},hash);await page.waitForTimeout(700);};

  // Board: the name column stays, the next column is readable, rows can be tapped.
  await shot('board');
  const board=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect(),row=box('tr[data-bulk-row]'),name=box('tr[data-bulk-row] td.board-frozen-column'),status=box('tr[data-bulk-row] .board-status-click-cell');
   return {row:row.height,name:name.width,statusShown:Math.min(innerWidth,status.right)-status.left,title:document.querySelector('.mb-title-trigger>span').scrollWidth<=document.querySelector('.mb-title-trigger>span').clientWidth};});
  assert.equal(board.row,44);assert.ok(board.name<=216,'name column '+board.name);assert.ok(board.statusShown>=130,'status shown '+board.statusShown);assert.ok(board.title,'whole board name');
  const kept=await page.evaluate(async()=>{const s=document.querySelector('.board-group-scroll'),cell=document.querySelector('tr[data-bulk-row] td.board-frozen-column'),before=cell.getBoundingClientRect().left;s.scrollLeft=150;await new Promise(done=>setTimeout(done,300));const after=cell.getBoundingClientRect().left;s.scrollLeft=0;return [before,after].map(Math.round);});
  assert.equal(kept[0],kept[1],'the name column stays while columns scroll');
  // The selected-rows bar stands above the bottom bar.
  await page.locator('.board-row-select').first().tap();await page.locator('.mb-rows-bar-host').waitFor();await page.waitForTimeout(400);await shot('selected');
  assert.ok(await page.evaluate(()=>document.querySelector('.mb-rows-bar-host').getBoundingClientRect().bottom<=document.querySelector('.apsm-page-nav').getBoundingClientRect().top));
  await page.locator('.board-row-select').first().tap();
  // Typing hides the bar, leaving the field brings it back.
  const search=page.locator('#search-board-items');await search.tap();await page.waitForFunction(()=>getComputedStyle(document.querySelector('.apsm-page-nav')).display==='none');
  // A slow press on something else: the bar waits until the finger lifts, so the tap reaches its target.
  await page.mouse.move(195,790);await page.mouse.down();await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.apsm-page-nav')).display),'none','no bar under a pressed finger');
  await page.mouse.up();await page.waitForFunction(()=>getComputedStyle(document.querySelector('.apsm-page-nav')).display==='grid');

  // Every page: the bar, a readable title, no sideways scrolling, nothing hidden behind the bar.
  for(const name of PAGES){
   await go('#/'+name);
   const state=await page.evaluate(()=>{const nav=document.querySelector('.apsm-page-nav'),title=document.querySelector('.apsm-app-header strong');scrollTo(0,document.documentElement.scrollHeight);
    const end=document.querySelector('.main-content').getBoundingClientRect().bottom,top=nav?.getBoundingClientRect().top;scrollTo(0,0);
    return {nav:Boolean(nav),links:nav?.children.length,current:nav?.querySelector('[aria-current]')?.textContent.trim()||'',wide:title.offsetWidth,over:document.documentElement.scrollWidth-innerWidth,clear:end<=top+1};});
   assert.deepEqual([state.nav,state.links,state.over<=0,state.clear],[true,5,true,true],name+' '+JSON.stringify(state));if(name!=='settings')assert.ok(state.wide>=140,name+' title '+state.wide); // Settings has its own header
   assert.equal(state.current,name==='boards'?'My Boards':name==='settings'?'Settings':'',name);
  }
  await go('#/chatroom');assert.equal(await page.locator('.apsm-page-nav').count(),0,'Chatroom keeps its own tabs');
  await go('#/overview');assert.equal(await page.locator('.apsm-bottom-nav').count(),1);await shot('home');
  await page.locator('.apsm-bottom-nav a[href="#/boards"]').tap();await page.waitForFunction(()=>location.hash==='#/boards');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),theme==='dark'?'#161a21':'#ffffff');
  assert.deepEqual(app.errors,[]);console.log('MOBILE_SHELL_01_PASS '+theme);await app.close();
 }
 // Desktop is untouched.
 const wide=await openBoardApp(browser,{width:1440}),page=wide.page;await page.locator('tr[data-bulk-row]').first().waitFor();
 assert.deepEqual(await page.evaluate(()=>[document.querySelectorAll('.apsm-bottom-nav,.apsm-app-header').length,document.querySelector('tr[data-bulk-row]').getBoundingClientRect().height]),[0,36]);
 // The files a phone reads to install the CRM.
 const manifest=JSON.parse(await readFile('frontend/manifest.json','utf8')),at=ref=>new URL(ref,'https://crm.example/APSYNTRACRM/frontend/manifest.json').pathname;
 assert.equal(manifest.display,'standalone');assert.deepEqual([at(manifest.start_url),at(manifest.scope)],['/APSYNTRACRM/','/APSYNTRACRM/']);
 for(const icon of manifest.icons){const bytes=await readFile('.'+at(icon.src).replace('/APSYNTRACRM',''));assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes);}
 console.log('MOBILE_SHELL_01_DESKTOP_AND_INSTALL_PASS');
}finally{await browser.close();}
