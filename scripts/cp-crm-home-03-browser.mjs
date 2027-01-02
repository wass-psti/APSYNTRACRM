/** CP-CRM-FAVORITES-01 / LANDING-01 / TT-BRAND-02 in the real CRM: stars on phone and computer,
 * a reopened phone browser opens Home, and TimeTracker fits a phone. */
import assert from 'node:assert/strict';
import {launchFixtureBrowser} from './fixtures/board-app-fixture.mjs';
import {openTimeTrackerApp} from './fixtures/time-tracker-app-fixture.mjs';
const browser=await launchFixtureBrowser();
const pressed=(page,selector)=>page.locator(selector).getAttribute('aria-pressed');
const over=page=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
try{
 // Computer: one star updates the dashboard, the sidebar and the board title together.
 {
  const calls=[],app=await openTimeTrackerApp(browser,{width:1440,hash:'/overview',rpcReply:({rpc,args})=>{if(rpc?.startsWith('apsyntra_favorite'))calls.push({rpc,...args});}}),page=app.page;
  const star='.dash-app-cell [data-favorite-href="#/tradelink"]',board='#/boards/'+app.boardId;
  await page.locator(star).waitFor();
  assert.equal(await pressed(page,star),'false');
  assert.equal(await page.locator('.dash-favorites-empty').isVisible(),true,'says how to pin');
  await page.locator(star).focus();await page.keyboard.press('Enter');
  await page.locator('.dash-favorites-list a[href="#/tradelink"]').waitFor();
  assert.equal(await pressed(page,star),'true');
  assert.equal(await page.evaluate(()=>location.hash),'#/overview','the star does not open the app');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.favoriteHref),'#/tradelink','keyboard focus stays on the star');
  assert.equal(await page.locator('.aps-favorites a[href="#/tradelink"]').isVisible(),true);
  assert.deepEqual(calls.filter(call=>call.p_ref).map(call=>[call.p_ref,call.p_pinned]),[['app:#/tradelink',true]]);
  await page.evaluate(h=>{location.hash=h;},board+'/items');
  const row=page.locator('.aps-content-item:has(a[href="'+board+'"])');await row.hover();
  await row.locator('.aps-star').click();
  await page.locator('.aps-favorites a[href="'+board+'"]').waitFor();
  await page.evaluate(()=>{location.hash='#/overview';});
  await page.locator('.dash-favorite').nth(1).waitFor();
  assert.deepEqual(await page.locator('.dash-favorite a').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),['#/tradelink',board]);
  await page.locator('.dash-favorite .aps-star').first().click();
  await page.waitForFunction(()=>document.querySelectorAll('.dash-favorite').length===1);
  assert.equal(await pressed(page,star),'false','empties everywhere');
  assert.deepEqual(app.errors,[]);await app.close();console.log('HOME_03_DESKTOP_FAVORITES_PASS');
 }
 for(const theme of ['light','dark'])for(const width of [360,390,768]){
  const app=await openTimeTrackerApp(browser,{width,theme,hash:'/overview',pins:['app:#/time-tracker','app:#/fund-tracker']}),page=app.page;
  await page.locator('.apsm-card').first().waitFor();
  assert.deepEqual(await page.locator('.apsm-favorites .apsm-card strong').allTextContents(),['TimeTracker','Fund Tracker']);
  // Unpin on the phone; the list below shows the same, empty, star.
  await page.locator('.apsm-favorites [data-apsm-favorite]').first().click();
  await page.waitForFunction(()=>document.querySelectorAll('.apsm-favorites .apsm-card').length===1);
  assert.equal(await pressed(page,'.apsm-list [data-apsm-favorite="#/time-tracker"]'),'false');
  await page.locator('.apsm-list [data-apsm-favorite="#/time-tracker"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('.apsm-favorites .apsm-card').length===2);
  const home=await page.evaluate(()=>{const nav=document.querySelector('.apsm-bottom-nav').getBoundingClientRect();scrollTo(0,document.documentElement.scrollHeight);
   const last=[...document.querySelectorAll('.apsm-list-row')].at(-1).getBoundingClientRect();scrollTo(0,0);
   return {floats:nav.left>0&&nav.bottom<innerHeight,clear:last.bottom<=nav.top,small:[...document.querySelectorAll('.apsm-home :is(a,button)')].filter(x=>x.offsetParent&&!x.matches('.apsm-round')&&(x.offsetHeight<44||x.offsetWidth<40)).map(x=>x.className||x.textContent.trim())};});
  assert.deepEqual(home,{floats:true,clear:true,small:[]},theme+width);assert.ok(await over(page)<=0);
  // TimeTracker: every page fits, rows are cards, the month shows seven days.
  for(const view of ['overview','clock','log','ot','reports','calendar','hours']){
   await page.evaluate(v=>{location.hash='#/time-tracker/view/'+v;},view);await page.locator('.tt-application[data-tt-view="'+view+'"]').waitFor();await page.waitForTimeout(500);
   assert.ok(await over(page)<=0,view+' '+width);
   if(width>720)continue;
   const cut=await page.evaluate(()=>[...document.querySelectorAll('.ttr-table td,.ttr-day,.tt-log-row-summary>span')].filter(x=>x.offsetParent&&(x.getBoundingClientRect().right>innerWidth||x.getBoundingClientRect().left<0)).length);
   assert.equal(cut,0,view+' cut off at '+width);
   if(view==='log'){
    const card=await page.evaluate(()=>{const row=document.querySelector('.tt-log-row-summary');return {cols:getComputedStyle(row).gridTemplateColumns.split(' ').length,label:getComputedStyle(row.querySelector('.tt-log-row-clock'),'::before').content};});
    assert.deepEqual(card,{cols:3,label:'"Clock in"'});
    await page.locator('.tt-log-filter-trigger').click();
    const panel=await page.locator('.tt-log-filter-panel').boundingBox();assert.ok(panel.x>=0&&panel.x+panel.width<=width,'filter fits');
    await page.keyboard.press('Escape');
   }
  }
  assert.deepEqual(app.errors,[]);await app.close();console.log('HOME_03_PHONE_PASS',theme,width);
 }
 // Reopening: FuelTrack+ was left open an hour ago.
 const leave=minutes=>`(()=>{if(location.protocol!=="http:")return;const key='apsyntra.last-place.v1';if(!sessionStorage.fixtureAge){sessionStorage.fixtureAge=1;localStorage.setItem(key,JSON.stringify({hash:location.hash,at:Date.now()-${minutes}*60000}));}})()`;
 for(const [width,minutes,want] of [[390,60,'#/overview'],[390,0,'#/fueltrack'],[1440,60,'#/fueltrack']]){
  const app=await openTimeTrackerApp(browser,{width,hash:'/fueltrack',setup:async fixture=>{await fixture.context.addInitScript(leave(minutes));}});
  await app.page.locator('.shell').waitFor();await app.page.waitForTimeout(600);
  assert.equal(await app.page.evaluate(()=>location.hash),want,width+' after '+minutes+' min');await app.close();
 }
 // An expired session: sign-in, then Home with the account's favorites, on phone and computer.
 for(const width of [390,1440]){
  const app=await openTimeTrackerApp(browser,{width,hash:'/fueltrack',pins:['app:#/tradelink'],
   setup:async fixture=>{await fixture.context.addInitScript(()=>{const key='apsyntra.crm.auth.v1',old=JSON.parse(localStorage.getItem(key)||'null');if(old&&!sessionStorage.fixtureSignedIn)localStorage.setItem(key,JSON.stringify({...old,expires_at:1}));sessionStorage.fixtureSignedIn=1;});},
   rpcReply:({url,app:fixture})=>{if(url.pathname!=='/auth/v1/token')return;
    return url.searchParams.get('grant_type')==='password'?{access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:fixture.actor,email:'owner@example.invalid'}}:{status:400,body:{error:'invalid_grant',error_description:'Invalid Refresh Token'}};}}),page=app.page;
  await page.locator('#email').waitFor();
  await page.locator('#email').fill('owner@example.invalid');await page.locator('#password').fill('fixture-only-value');await page.locator('#login-submit').click();
  await page.waitForFunction(()=>location.hash==='#/overview');
  await page.locator((width===390?'.apsm-favorites':'.dash-favorites')+' a[href="#/tradelink"]').waitFor();
  await app.close();
 }
 console.log('HOME_03_LANDING_PASS');
}finally{await browser.close();}
