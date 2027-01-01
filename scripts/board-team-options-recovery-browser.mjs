/** Verify ordinary Board options submenus remain inside the viewport and reachable by real pointer clicks. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {renderBoardOptions} from '../frontend/board/presentation/board-options.js';
const base='http://localhost/APSYNTRACRM/';
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
 for(const width of [1440,834,390,320]) for(const anchor of ['right','left']) for(const top of [12,450]) for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:780}});
  const markup='<div id="app"><main class="main aps-board-shell aps-board-reference-design mb-board-live"><div class="main-content"><div class="page-head"><div><h1>Disposable Board</h1></div><div class="head-actions" data-anchor="'+anchor+'">'+renderBoardOptions({catalog:true,items:true,canTrash:true})+'</div></div><div class="board-draggable-tabs">Board items</div></div></main></div>';
  await page.route('**/*',async route=>{
   const url=route.request().url();
   if(!url.startsWith(base))return route.abort();
   if(url===base)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="frontend/apsyntra-styles.bundle.css"><link rel="stylesheet" href="frontend/board/presentation/monday-board.css"><style>.head-actions[data-anchor="left"]{position:absolute!important;left:8px!important;top:'+top+'px!important}.head-actions[data-anchor="right"]{position:absolute!important;right:12px!important;top:'+top+'px!important}</style>'+markup+'<script type="module" src="frontend/board/presentation/board-options.js"></script>'});
   const path=new URL(url).pathname.slice('/APSYNTRACRM/'.length);
   if(!/^frontend\/[a-zA-Z0-9/._-]+$/.test(path)||path.split('/').includes('..'))return route.abort();
   const bytes=await readFile(path).catch(()=>null);if(!bytes)return route.fulfill({status:404});
   return route.fulfill({body:bytes,contentType:path.endsWith('.css')?'text/css':'text/javascript'});
  });
  try{
   await page.goto(base);await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);await page.waitForFunction(()=>document.__mbBoardOptionsInstalled===true);
   await page.evaluate(()=>{window.picked=[];document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b)window.picked.push(b.dataset.action)});});
   await page.getByRole('button',{name:'Board options',exact:true}).click();
   const panel=page.locator('#mb-board-options-panel');await panel.waitFor({state:'visible'});
   const branch=panel.getByRole('button',{name:'View archive / trash',exact:true});
   await branch.click();
   assert.equal(await panel.getByRole('button',{name:'Group recovery',exact:true}).count(),0);
   const group=panel.getByRole('button',{name:'Archive',exact:true});
   const geom=await page.evaluate(()=>Object.fromEntries(['.mb-board-options-trigger','#mb-board-options-panel','#mb-options-archive','.mb-option-branch:has(#mb-options-archive)','[data-action="team-board-archive"]'].map(s=>{const n=document.querySelector(s),r=n.getBoundingClientRect(),c=getComputedStyle(n);return [s,{x:r.x,y:r.y,width:r.width,height:r.height,position:c.position,left:c.left,right:c.right,top:c.top,overflow:c.overflow}]})));
   const box=geom['[data-action="team-board-archive"]'];
   assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=781,JSON.stringify(geom));
   await group.click({timeout:2000});
   assert.deepEqual(await page.evaluate(()=>window.picked),['team-board-archive']);
   console.log('BOARD_OPTIONS_RECOVERY_PASS',width,anchor,top,theme);
  }finally{await page.close();}
 }
}finally{await browser.close();}
