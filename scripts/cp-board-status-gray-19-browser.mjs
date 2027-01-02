/** CP-BOARD-STATUS-GRAY-19: an imported status column, whose first label is grey and is also the
 * column's default, shows its names in the cells, the picker and the summary. */
import assert from 'node:assert/strict';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const browser=await launchFixtureBrowser(),out=process.env.BOARD_PARITY_SCREENSHOT_DIR;
const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(x=>x/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
const contrast=([a,b])=>{const [x,y]=[luminance(a),luminance(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05);};
try{
 for(const theme of ['light','dark']){
  const app=await openBoardApp(browser,{theme,setup:async api=>{
   const labels=[['import_1','Alex Cruz','#7f8a9a'],['import_2','Bea Lim','#4f7df3'],['light','Light grey','#c4c4c4']].map(([id,name,color],position)=>({id,name,color,position,active:true,description:''}));
   api.columns[0].config={labels,default_label_id:'import_1'};
   api.values.splice(0,api.values.length,...['import_1','import_2','light'].map((value,i)=>({item_id:api.items[i].id,column_id:api.columns[0].id,value})));
  }}),{page}=app;
  const cell=i=>page.locator('[data-item-id="'+app.items[i].id+'"][data-column-key="col:'+app.columns[0].id+'"]').first(),pill=i=>cell(i).locator('.board-configured-status');
  await pill(0).waitFor();
  assert.deepEqual(await Promise.all([0,1,2].map(i=>pill(i).innerText())),['Alex Cruz','Bea Lim','Light grey']);
  assert.equal(await pill(3).innerText(),'','a row without a status stays empty');
  const look=locator=>locator.evaluate(x=>{const s=getComputedStyle(x);return [s.color,s.backgroundColor];}),shade=[await look(pill(0)),await look(pill(2)),await look(pill(3))];
  assert.ok(contrast(shade[0])>=3.9,theme+' '+shade[0]);assert.ok(contrast(shade[1])>=4.5,theme+' '+shade[1]);assert.notEqual(shade[0][1],shade[2][1],'grey label and empty cell differ');
  const parts=await page.locator('.mb147-battery').first().locator('.mb144-status-seg').evaluateAll(all=>all.map(x=>x.dataset.mb140Paint));
  assert.deepEqual(parts,['#808080','#579bfc','#c4c4c4'],'the summary uses the labels\' colours');
  await cell(0).click();const choices=page.locator('.mb144-status-choice:not(.mb144-status-blank)');await choices.first().waitFor();
  assert.deepEqual(await choices.allInnerTexts(),['Alex Cruz','Bea Lim','Light grey']);
  for(const [i,least] of [[0,3.9],[2,4.5]])assert.ok(contrast(await look(choices.nth(i)))>=least,theme+' choice '+i);
  if(out)await page.screenshot({path:out+'/gray-'+theme+'.png'});
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_STATUS_GRAY_PASS',theme);
 }
}finally{await browser.close();}
