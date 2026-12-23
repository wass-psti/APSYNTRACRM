/** CP-BOARD-UPDATES-01A actual entry/lazy React host; synthetic transport, no production writes. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const root='http://127.0.0.1:9780';
const board='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333';
const app=await readFile('frontend/app.js','utf8');
const countSource=app.slice(app.indexOf('const boardUpdateCounts=new WeakMap()'),app.indexOf('function groupRows('));
const drawerSource=app.slice(app.indexOf('let boardUpdatesScope=null;'),app.indexOf('async function openBoardItemDetails('));
const fixture=`
import {validUuid} from './data.js';
import {FORM_DISMISS_EVENT} from './form-dismissal.js';
import {ApiError} from './session.js';
const boardId='${board}',itemId='${item}',actorId='${actor}';
const root=document.querySelector('#app');
const auth={userId:actorId,isSignedIn:true};
const state={boardId,tab:'items',view:'board',context:{workspace_id:'fixture',user_id:actorId},edit:true,
 board:{board:{id:boardId,workspace_id:'fixture'},items:[{id:itemId,title:'Original item',status:'Planned',notes:'Existing notes'}],groups:[],members:[{user_id:actorId,display_name:'Fixture Owner'}]}};
let modal=null;
function hideModal(){if(modal){modal.dispatchEvent(new Event(FORM_DISMISS_EVENT));modal.remove();modal=null;}}
function activeBoardLayout(){return state.view==='board'?{}:null;}
function usesTeamBoardDesign(){return true;}
function boardHistoryAuthorized(s){return state.view==='board'&&state.boardId===s.boardId&&auth.userId===s.userId;}
function canManuallyEditBoard(){return state.edit;}
function prepareBoardInlineReact(){return import('./board/inline/ui/generated/board-inline-react-host.js');}
let reads=0,writes=0,allowed=true,failRead=false,failWrite=false;
let history=[{boardId,itemId,id:'1',authorId:actorId,body:'Existing <b>literal</b> update',createdAt:'2026-12-23T01:00:00Z'}];
const db={allowed:async(_id,capability)=>{await new Promise(r=>setTimeout(r,180));return allowed&&(capability==='view'||state.edit);},
 rpc:async(name,args)=>{if(name==='wm_r142_item_updates_read_v1'){reads++;if(failRead)throw Error('read');await new Promise(r=>setTimeout(r,150));return {boardId,itemId,canPost:state.edit,hasMore:false,updates:history};}
 if(name==='wm_r142_item_update_post_v1'){writes++;if(failWrite)throw Error('uncertain');const result={boardId,itemId,id:String(writes+1),authorId:actorId,body:args.p_body,createdAt:'2026-12-23T02:00:00Z'};history=[result,...history];return result;}
 throw Error('Unexpected RPC '+name);}};
${countSource}
${drawerSource}
window.fixture={state,counts:()=>({reads,writes}),empty:()=>{history=[];},denied:()=>{allowed=false;},failRead:value=>failRead=value,failWrite:value=>failWrite=value,leave:()=>{state.view='overview';if(boardUpdatesScope&&!boardUpdatesScope.current())hideModal();}};
document.querySelector('[data-action="board-item-detail"]').addEventListener('click',()=>{const start=performance.now();openOrdinaryBoardUpdates(itemId);window.activationMs=performance.now()-start;});
`;
const html=`<!doctype html><html data-aps-monday-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><link rel="stylesheet" href="/frontend/board/presentation/monday-board.css"></head><body><div id="app"><div class="aps-board-shell"><div class="board-draggable-tabs"></div><table class="board-table-custom"><tbody><tr><td class="board-frozen-column"><button class="board-item-open" type="button" data-action="board-item-detail" data-id="${item}" aria-label="Open Original item updates">✉<span class="bu-row-count" data-board-update-count="${item}" hidden></span></button><span class="board-wrap-cell">Original item</span></td></tr></tbody></table></div></div><script type="module" src="/frontend/updates-fixture.js"></script></body></html>`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
try{
 for(const width of [1440,768,390,320])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route(root+'/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html',body:html});
   if(path==='/frontend/updates-fixture.js')return route.fulfill({contentType:'text/javascript',body:fixture});
   if(!path.startsWith('/frontend/')||path.includes('..'))return route.abort();
   const bytes=await readFile(path.slice(1)).catch(()=>null);
   return bytes?route.fulfill({contentType:path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'application/octet-stream',body:bytes}):route.fulfill({status:404});
  });
  await page.goto(root+'/');await page.waitForFunction(()=>window.fixture);
  await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
  const trigger=page.getByRole('button',{name:'Open Original item updates'}),badge=page.locator('[data-board-update-count]');
  const before=await trigger.boundingBox();
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:0,writes:0});
  await trigger.click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('Checking signed item access…').waitFor();
  const activation=await page.evaluate(()=>window.activationMs);
  assert.ok(activation<=50,'Drawer activation '+activation+'ms');
  assert.equal(await dialog.getByText('Original item',{exact:true}).count(),0,'Title exposed before signed view verification');
  await dialog.getByText('Existing <b>literal</b> update',{exact:true}).waitFor();
  assert.equal(await dialog.locator('.bu-body b').count(),0);
  assert.equal(await dialog.getByText('Fixture Owner',{exact:true}).count(),1);
  assert.equal(await badge.innerText(),'1');
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:1,writes:0});
  const layout=await dialog.evaluate(node=>({outer:node.getBoundingClientRect().width,overflow:node.scrollWidth-node.clientWidth,
    background:getComputedStyle(node).backgroundColor}));
  assert.ok(layout.outer<=width&&layout.overflow<=1);
  assert.equal(layout.background,theme==='dark'?'rgb(23, 26, 33)':'rgb(255, 255, 255)');
  await dialog.getByRole('button',{name:'Item details'}).click();
  await dialog.getByText('Existing notes',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:/Updates/}).click();
  if(width===1440){await dialog.getByRole('button',{name:'Expand updates'}).click();assert.equal(await page.locator('.bu-expanded').count(),1);await dialog.getByRole('button',{name:'Restore side panel'}).click();}
  const editor=dialog.getByRole('textbox',{name:'Write an update'});
  const post=dialog.getByRole('button',{name:'Post update'});
  assert.equal(await post.isDisabled(),true);
  await editor.fill('Signed draft');await post.click();
  await dialog.locator('.bu-card .bu-body').filter({hasText:'Signed draft'}).waitFor();
  assert.equal(await badge.innerText(),'2');
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:1,writes:1});
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
  assert.deepEqual(await trigger.boundingBox(),before,'Message slot geometry changed');
  await page.evaluate(()=>window.fixture.state.edit=false);
  await trigger.click();await dialog.locator('.bu-card .bu-body').filter({hasText:'Signed draft'}).waitFor();
  assert.equal(await dialog.getByRole('textbox',{name:'Write an update'}).count(),0);
  assert.equal(await dialog.getByText('You can view updates in this board.').count(),1);
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>{window.fixture.state.edit=true;window.fixture.empty();window.fixture.failWrite(true);});
  await trigger.click();await dialog.getByText('No updates yet',{exact:true}).waitFor();
  await editor.fill('Keep draft');await post.click();
  await dialog.getByText(/Update not confirmed/).waitFor();
  assert.equal(await editor.inputValue(),'Keep draft');assert.equal(await post.isDisabled(),true);
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:3,writes:2});
  await editor.press('Escape');await dialog.waitFor({state:'hidden'});
  await page.evaluate(()=>window.fixture.failRead(true));
  await trigger.click();await dialog.getByRole('button',{name:'Retry',exact:true}).waitFor();
  await page.evaluate(()=>window.fixture.failRead(false));
  await dialog.getByRole('button',{name:'Retry',exact:true}).click();
  await dialog.getByText('No updates yet',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:5,writes:2});
  await dialog.getByRole('button',{name:'Close item updates'}).click();
  await page.evaluate(()=>window.fixture.denied());
  await trigger.click();await dialog.getByText(/unavailable in the current signed Board session/).waitFor();
  assert.equal(await dialog.getByText('Original item',{exact:true}).count(),0);
  assert.deepEqual(await page.evaluate(()=>window.fixture.counts()),{reads:5,writes:2});
  await page.evaluate(()=>window.fixture.leave());await dialog.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log('BOARD_UPDATES_BROWSER_PASS '+JSON.stringify({width,theme,activationMs:activation,reads:5,writes:2}));
  await page.close();
 }
}finally{await browser.close();}
