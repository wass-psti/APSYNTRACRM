import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const read=name=>readFileSync('frontend/fueltrans/'+name+'.js','utf8');
const app=read('app');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const page=await browser.newPage();
 page.on('pageerror',e=>console.error(e.message));
 page.setDefaultTimeout(2500);
 await page.setContent('<main></main>');
 // Use the production tracker, station renderer and submit handler with a
 // local RPC stub. Only the host shell and unrelated routes are omitted.
 await page.addScriptTag({content:[
  read('refresh-guard').replaceAll('export ',''),
  read('station-manager01').replaceAll('export ',''),
  app.match(/function stationOf01[^\n]+/)[0],
  app.slice(app.indexOf('function clearStationReveal01'),app.indexOf('function resetStationUi01')),
  app.slice(app.indexOf('function drawStations01'),app.indexOf('function markActiveNav01')),
  `
  const root=document.querySelector('main'),dirtyControlTracker=createDirtyControlTracker(root);
  const ws='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',state={route:'station-history',active:{workspace_id:ws}};
  let stationRegistry01={canEdit:true,stations:[],variables:[]},stationBusy01=false,disposed=false,revealTimer01=null,stationRevealRun01=0;
  const stationUi01={view:'list',network:'all',search:'',tab:'anydesk'},h=String;
  function layout(content){
   if(dirtyControlTracker.hasDirtyControls()||root.contains(document.activeElement)&&document.activeElement.matches('input,select,textarea'))return;
   root.innerHTML=content;
  }
  let attempts=0;
  async function callStationRpc(name,payload){
   if(++attempts===1)throw Error('Test rejection');
   return {...payload.p_station,workspaceId:ws,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',revision:1};
  }
  drawStations01();
  `
 ].join('\n')});
 const open=async()=>{
  await page.click('[data-sm=new]');
  await page.fill('#sm-new-site','1234A');
  await page.selectOption('[name=network]','UNIOIL');
  await page.fill('[name=name]','Test station');
 };
 await open();
 await page.click('.sm-new button[type=submit]');
 assert.equal(await page.locator('.sm-new [role=alert]').textContent(),'Test rejection');
 assert.equal(await page.inputValue('#sm-new-site'),'1234A');
 assert.ok(await page.isEnabled('.sm-new button[type=submit]'));
 await page.click('.sm-modal-close');
 assert.equal(await page.locator('.sm-new').count(),0);
 await page.fill('#sm-search','1234A');
 await open();
 await page.press('[name=name]','Enter');
 await page.waitForSelector('.sm-detail');
 assert.equal(await page.locator('.sm-new').count(),0);
 assert.match(await page.locator('.sm-detail').innerText(),/1234A/);
 await page.click('.sm-back');
 await open();
 await page.click('.sm-new button[type=submit]');
 await page.waitForSelector('.sm-detail');
 assert.equal(await page.getByText('Saving…').count(),0);
 console.log('Station rejection, recovery, cancel, search and keyboard save passed');
}finally{await browser.close();}
