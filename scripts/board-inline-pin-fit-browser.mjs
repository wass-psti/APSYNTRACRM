/** Actual ordinary-board table geometry and pointer hit testing, isolated Chromium. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),mime={'.js':'text/javascript','.css':'text/css'};
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/styles.css"><link rel="stylesheet" href="/frontend/board/presentation/monday-board.css">
<div id="app"><main class="aps-board-shell aps-board-reference-design mb-board-live"><div class="board-draggable-tabs">Board items</div><div id="grid" style="width:calc(100vw - 24px);max-width:1000px"></div></main></div>
<script type="module">
import {boardTable} from '/frontend/board/presentation/presentation.js';
import {observePinOffsets} from '/frontend/board/presentation/toolbar-pin-columns.js';
import {editableCellButton} from '/frontend/board/inline/inline-items.js';
const id=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0'),item={id:id(1),title:'Record'};
const number=id(2),status=id(3),keys=['record','col:'+number,'col:'+status];
const detail={columns:[{id:number,name:'Quantity',data_type:'number',visible:true},{id:status,name:'Progress',data_type:'status',visible:true,config:{labels:[{id:'done',label:'Done'}]}}]};
const cells=Object.fromEntries(keys.map((key,i)=>[key,editableCellButton({key,item,detail,writable:true,cellContent:['Record','42','Done'][i]})]));
const grid=document.getElementById('grid');
grid.innerHTML=boardTable({groupId:id(4),columns:keys.map((key,i)=>({key,title:['Item','Quantity','Progress'][i]})),
 rows:[{itemId:item.id,cells,statusKeys:['col:'+status]}],selection:{enabled:true},teamDesign:true,virtualize:false,
 viewOptions:{pinThrough:'col:'+number}});
observePinOffsets(document.getElementById('app'));
window.picks=[];grid.addEventListener('click',e=>{const target=e.target.closest('[data-action="inline-cell-start"]');if(target)window.picks.push(target.dataset.columnKey);});
window.ready=true;
</script>`;
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/')return res.writeHead(200,{'content-type':'text/html'}).end(html);
 const file=resolve(root,'.'+path);if(!file.startsWith(root+sep+'frontend'+sep))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(await readFile(file));
}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
let browser;
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 for(const width of [320,390,834,1440]){
  const page=await browser.newPage({viewport:{width,height:800}});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.waitForFunction(()=>window.ready);
  const narrow=width<500;
  await page.waitForFunction(expected=>document.querySelector('table').hasAttribute('data-mb-narrow-scroll')===expected,narrow);
  const before=await page.evaluate(()=>{
   const table=document.querySelector('table'),first=table.querySelector('tbody .board-frozen-column');
   return {pin:table.dataset.mb81PinCount,widths:[...table.querySelectorAll('col')].map(x=>x.getAttribute('width')),position:getComputedStyle(first).position,
    viewport:table.closest('.board-group-scroll').clientWidth};
  });
  assert.equal(before.pin,'2');
  assert.equal(before.position,narrow?'relative':'sticky');
  const status=page.locator('button[data-action="inline-cell-start"][data-column-key="col:11111111-0000-4000-8000-000000000003"]');
  // Actual Playwright pointer dispatch, not forced or programmatic click.
  await status.click();
  assert.deepEqual(await page.evaluate(()=>window.picks),['col:11111111-0000-4000-8000-000000000003']);
  if(narrow){
   await page.setViewportSize({width:1440,height:800});
   await page.waitForFunction(()=>!document.querySelector('table').hasAttribute('data-mb-narrow-scroll'));
   const after=await page.evaluate(()=>({pin:document.querySelector('table').dataset.mb81PinCount,widths:[...document.querySelectorAll('col')].map(x=>x.getAttribute('width')),position:getComputedStyle(document.querySelector('tbody .board-frozen-column')).position}));
   assert.equal(after.pin,before.pin);assert.deepEqual(after.widths,before.widths);assert.equal(after.position,'sticky');
  }
  console.log('BOARD_INLINE_PIN_FIT_PASS '+JSON.stringify({width,...before,clicked:true}));
  await page.close();
 }
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
