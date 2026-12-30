/** The item Activity Log in the real app: flat rows with names and colours from the board. Fixture replies.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-activity-log-monday-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const shots=process.env.BOARD_SCREENSHOTS;if(shots)await mkdir(shots,{recursive:true});
const browser=await launchFixtureBrowser();
try{
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light']]){
  const app=await openBoardApp(browser,{width,theme,rpcReply:({rpc,args,app:api})=>{
   if(rpc!=='wm_board_item_workspace_v2')return;
   const row=(id,hours,event_type,extra)=>({id:String(id),event_type,message:event_type,actor_name:'Fixture Owner',actor_id:api.actor,created_at:new Date(Date.now()-hours*36e5).toISOString(),...extra});
   return {boardId:api.boardId,itemId:args.p_item_id,canAttach:true,files:[],activity:[
    row(5,.02,'item.cell_updated',{column_name:'Status',change:{before:'in_progress',after:'done'}}),
    row(4,.1,'item.cell_updated',{column_name:'Status',change:{before:'mb107_default',after:'in_progress'},actor_name:'Ann Cruz',actor_id:api.mate}),
    row(3,4,'item.cell_updated',{column_name:'Date',change:{before:'2026-12-28',after:'2026-12-30'}}),
    row(2,30,'item.update_added',{message:'Update posted'}),row(1,900,'item.created',{group_name:'Group Title',message:'Item created'})]};
  }}),{page}=app;
  try{
   await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
   await page.locator('tr[data-bulk-row] .board-item-open').nth(1).click();
   await page.getByRole('button',{name:'Activity Log',exact:true}).click();
   const rows=page.locator('.bu-log-list>li'),text=async n=>(await rows.nth(n).innerText()).replace(/\s+/g,' ').trim();
   await rows.first().waitFor();assert.equal(await rows.count(),5);
   assert.match(await text(0),/Item 2 Status Working on it Done/);
   assert.deepEqual(await rows.first().locator('.bu-log-label').evaluateAll(list=>list.map(x=>getComputedStyle(x).backgroundColor)),['rgb(253, 171, 61)','rgb(0, 200, 117)']);
   assert.match(await text(1),/Status – Working on it/);assert.equal(await rows.nth(1).locator('.bu-log-who').getAttribute('title'),'Ann Cruz');
   assert.match(await text(2),/Date Dec 28, 2026 Dec 30, 2026/);assert.match(await text(3),/Update posted$/);assert.match(await text(4),/Created Group: Group Title/);
   if(shots)await page.screenshot({path:shots+'/activity-'+width+'-'+theme+'.png'});
   await page.getByRole('button',{name:/^Filter log/}).click();await page.getByText('Showing 5 activities').waitFor();
   if(shots)await page.screenshot({path:shots+'/activity-filter-'+width+'-'+theme+'.png'});
   await page.getByRole('region',{name:'Group',exact:true}).getByRole('button',{name:/^Group Title/}).click();assert.equal(await rows.count(),1);
   // Escape closes the popover, not the panel.
   await page.keyboard.press('Escape');assert.equal(await rows.count(),1);assert.equal(await page.locator('.bu-log-popover').count(),0);
   const reads=()=>app.calls.filter(([rpc])=>rpc==='wm_board_item_workspace_v2').length,before=reads();
   await page.getByRole('button',{name:'Refresh activity'}).click();await page.waitForTimeout(400);assert.equal(reads(),before+1);
   assert.deepEqual(app.errors,[]);
   console.log('BOARD_ACTIVITY_LOG_PASS '+JSON.stringify({width,theme}));
  }catch(error){await page.screenshot({path:(shots||'/tmp')+'/activity-failure.png'}).catch(()=>{});throw error;}
  await app.close();
 }
}finally{await browser.close();}
