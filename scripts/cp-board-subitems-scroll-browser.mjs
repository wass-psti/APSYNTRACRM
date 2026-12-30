/** Subitem columns follow the board's horizontal scroll; the subitem name stays pinned. Real app, fixture replies.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-subitems-scroll-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const shots=process.env.BOARD_SCREENSHOTS;if(shots)await mkdir(shots,{recursive:true});
const browser=await launchFixtureBrowser();
try{
 for(const [width,theme] of [[1100,'light'],[1100,'dark'],[390,'light']]){
  const app=await openBoardApp(browser,{width,theme,rpcReply:({rpc,args,app:api})=>{
   if(rpc==='wm_board_subitems_read_v2')return {board_id:args.p_board_id,parent_id:args.p_parent_id,editable:true,columns:[['owner','Owner','people'],['status','Status','status'],['date','Date','date']].map(([key,name,data_type])=>({key,name,data_type})),items:['Ordering','Fabrication','Delivery'].map((title,i)=>({id:api.id(900+i),parent_id:args.p_parent_id,title,status:['working','done','none'][i],owner_id:i?null:api.actor,due_date:i===1?'2026-12-30':null,due_time:null,created_by:api.actor,created_at:'2026-12-30T10:00:00Z',updated_at:'2026-12-30T10:00:00Z',archived_at:null}))};
  }});
  const {page}=app;
  try{
   const toggle=page.locator('.r135-toggle').first();await toggle.waitFor({state:'attached',timeout:30000});
   await toggle.scrollIntoViewIfNeeded();await toggle.click();await page.locator('.r135-grid').waitFor();
   const read=()=>page.evaluate(()=>{
    const x=s=>Math.round(document.querySelector(s).getBoundingClientRect().left),row='.r135-record';
    const scroller=document.querySelector('.r135-grid').closest('.board-group-scroll');
    const parent=scroller.querySelector('tr[data-bulk-row]');
    return {scroll:Math.round(scroller.scrollLeft),check:x(row+'>span:nth-child(1)'),name:x(row+'>span:nth-child(2)'),head:x('.r135-name-head'),add:x('.r135-add-cell'),
     owner:x(row+'>span:nth-child(3)'),status:x(row+'>span:nth-child(4)'),parentName:Math.round(parent.cells[0].getBoundingClientRect().left),parentStatus:Math.round(parent.cells[1].getBoundingClientRect().left)};
   });
   const before=await read();
   // The wheel is over the subitems, as in the reference.
   const box=await page.locator('.r135-record').nth(1).boundingBox();
   const scroller=page.locator('.board-group-scroll:has(.r135-grid)');
   if(width>400){await page.mouse.move(box.x+60,box.y+box.height/2);await page.mouse.wheel(120,0);}
   else await scroller.evaluate(node=>{node.scrollLeft=120;});
   await page.waitForFunction(()=>document.querySelector('.r135-grid').closest('.board-group-scroll').scrollLeft>=100);await page.waitForTimeout(300);
   const after=await read(),moved=after.scroll-before.scroll;
   // On a phone the board's own name column scrolls, so the subitem name must follow it.
   const pinned=width>400?['check','name','head','add','parentName']:[];
   for(const key of pinned)assert.equal(after[key],before[key],key+' stays pinned');
   for(const key of ['check','name','head','add','parentName','owner','status','parentStatus'].filter(k=>!pinned.includes(k)))assert.ok(Math.abs(before[key]-after[key]-moved)<=1,key+' moves with the board: '+JSON.stringify({before,after}));
   // A pinned cell covers what slides beneath it.
   const covered=await page.evaluate(()=>{
    const cell=document.querySelector('.r135-record>span:nth-child(2)'),r=cell.getBoundingClientRect();
    return [r.left+8,r.right-6].map(x=>cell.contains(document.elementFromPoint(x,r.top+r.height/2)));
   });
   if(pinned.length)assert.deepEqual(covered,[true,true]);
   const opaque=await page.evaluate(()=>[...document.querySelectorAll('.r135-grid-row>span:nth-child(-n+2)')].every(n=>/^rgb\(/.test(getComputedStyle(n).backgroundColor)));
   assert.equal(opaque,true,'pinned subitem cells are opaque');
   if(shots)await page.screenshot({path:shots+'/subitems-'+width+'-'+theme+'.png'});
   assert.deepEqual(app.errors,[]);
   console.log('BOARD_SUBITEMS_SCROLL_PASS '+JSON.stringify({width,theme,moved}));
  }catch(error){await page.screenshot({path:(shots||'/tmp')+'/subitems-failure.png'}).catch(()=>{});throw error;}
  await app.close();
 }
}finally{await browser.close();}
