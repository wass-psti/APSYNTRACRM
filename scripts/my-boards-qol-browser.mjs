/** Credential-free Chromium acceptance for the public login presentation. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {matchBoardSearch} from '../frontend/board/selection.js';
import {boardIcon} from '../frontend/board-icons.js';
import {boardCatalogResultLabel} from '../frontend/board/presentation/catalog-results.js';
const root=process.cwd();
const shots=process.env.BOARDS_SCREENSHOT_DIR;
if(shots)mkdirSync(shots,{recursive:true});
const app=readFileSync(root+'/frontend/app.js','utf8');
const source=app.slice(app.indexOf('function boardsPage(){'),app.indexOf('function groupRows(',app.indexOf('function boardsPage(){')));
const render=new Function('state','cards','matchBoardSearch','overviewIcon','boardCard','empty','e','BOARD_CARD_LIFECYCLE_ENABLED','boardCatalogResultLabel',source+'\nreturn boardsPage()');
const boardData=Array.from({length:182},(_,i)=>({name:'Example board '+(i+1),id:String(i),description:'Board description'}));
const fixtureIcon=boardIcon({name:"Example board"});
const card=(b,index,{hidden})=>'<article class="board-card" data-board-search-name="'+b.name+'" data-board-search-description="'+b.description+'"'+(hidden?' hidden':'')+'><div class="board-card-top"><span class="board-symbol" aria-hidden="true">'+fixtureIcon+'</span><details class="board-card-actions"><summary aria-label="Board actions"><span aria-hidden="true">···</span></summary></details></div><a class="board-card-main" href="#/boards/'+b.id+'"><h3>'+b.name+'</h3><p>Description</p><div class="board-card-footer"><span>1 item</span><span>Nov 13, 2026</span></div></a></article>';
const state={boardSearch:'',showArchived:false,showTrash:false};
const draw=()=>render(state,()=>boardData,matchBoardSearch,()=>'',card,()=>'',String,true,boardCatalogResultLabel);
const start=app.indexOf(" if(event.target.id==='board-search'){\n  state.boardSearch=");
const end=app.indexOf(" if(!event.target.matches('.search-input'))",start);
assert.ok(start>0&&end>start);
const client=`
const state=${JSON.stringify(state)}, boardData=${JSON.stringify(boardData)}, fixtureIcon=${JSON.stringify(fixtureIcon)};
const render=${render.toString()}, card=${card.toString()};
const matchBoardSearch=${matchBoardSearch.toString()}, boardCatalogResultLabel=${boardCatalogResultLabel.toString()};
const root=document.getElementById('app');
let host=root.querySelector('.main-content');
const redraw=()=>{host.innerHTML=render(state,()=>boardData,matchBoardSearch,()=>'',card,()=>'',String,true,boardCatalogResultLabel)};
root.addEventListener('input',event=>{${app.slice(start,end)}});
window.redraw=redraw;
`;
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><main class="main aps-boards-shell"><div class="main-content">'+draw()+'</div></main></div><script>'+client+'</script></body></html>';
const server=createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
 if(req.url==='/frontend/apsyntra-styles.bundle.css'){
  res.setHeader('Content-Type','text/css');
  res.end(readFileSync(root+'/frontend/apsyntra-styles.bundle.css'));return;
 }
 res.statusCode=404;res.end('not found');
});
const chrome=[process.env.CHROMIUM_BIN,'/usr/bin/chromium','/Applications/Chromium.app/Contents/MacOS/Chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find(existsSync);
if(!chrome)throw Error('Chromium not installed');
const profile=mkdtempSync(join(tmpdir(),'aps-boards-qol-'));
const wait=async fn=>{for(let i=0;i<100;i++){try{const result=await fn();if(result)return result}catch{}await delay(100)}throw Error('Browser startup timeout')};
let child,ws;const pending=new Map();let id=0;
const call=(method,params={})=>new Promise((resolve,reject)=>{
 const key=++id;const timeout=setTimeout(()=>{pending.delete(key);reject(Error('CDP timeout '+method))},12000);
 pending.set(key,{resolve:v=>{clearTimeout(timeout);resolve(v)},reject:e=>{clearTimeout(timeout);reject(e)}});
 ws.send(JSON.stringify({id:key,method,params}));
});
const evaluate=async expression=>{
 const response=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(response.exceptionDetails)throw Error(response.exceptionDetails.text);
 return response.result?.value;
};
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 child=spawn(chrome,['--headless=new','--no-first-run','--disable-background-networking','--disable-extensions','--disable-sync','--no-sandbox','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
 const active=join(profile,'DevToolsActivePort');await wait(()=>existsSync(active));
 const port=+readFileSync(active,'utf8').split('\n')[0];
 const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 ws.addEventListener('message',event=>{
  const msg=JSON.parse(String(event.data));const entry=pending.get(msg.id);if(!entry)return;
  pending.delete(msg.id);if(msg.error)entry.reject(Error(msg.error.message));else entry.resolve(msg.result);
 });
 await call('Runtime.enable');await call('Page.enable');
 for(const width of [1440,768,390,320]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  await wait(()=>evaluate("document.readyState==='complete' && !!document.querySelector('.aps-boards')"));
  const result=await evaluate(`(()=>{
   const first=document.querySelector('.boards-catalog-grid .board-card');
   const segment=document.querySelector('.boards-status-segments .segment');
   const summary=first.querySelector('.board-card-actions>summary');
   return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,
    cards:document.querySelectorAll('.boards-catalog-grid .board-card').length,
    text:document.querySelector('#board-search-result')?.textContent,
    statusHeight:Math.round(segment.getBoundingClientRect().height),
    summaryWidth:Math.round(summary.getBoundingClientRect().width),
    summaryHeight:Math.round(summary.getBoundingClientRect().height),
    searchVisible:document.querySelector('#board-search').getBoundingClientRect().width>0};
  })()`);
  console.log('MEASURE',JSON.stringify(result));
  assert.equal(result.overflow,false,'overflow at '+width);
  assert.equal(result.cards,182);
  assert.equal(result.text,'182 active boards');

  assert.equal(result.searchVisible,true);
  const transitions=await evaluate(`(()=>{
   const input=value=>{
    const field=document.getElementById('board-search');
    field.value=value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
   };
   const visible=()=>document.querySelectorAll('#boards-catalog-grid .board-card:not([hidden])').length;
   const entry=()=>{
    const row=document.querySelector('#boards-catalog-grid .board-card:not([hidden])');
    return row?.querySelector('a')?.getAttribute('href');
   };
   input('Example board 182'); window.redraw();
   const retained=[visible(),entry(),document.getElementById('board-search').value];
   input('no matching board');window.redraw();
   const empty=[visible(),document.getElementById('board-search-no-results').hidden];
   input('Example board 12');
   const broadened=visible();
   input('');
   return {retained,empty,broadened,cleared:visible(),count:document.getElementById('board-search-result').textContent};
  })()`);
  assert.deepEqual(transitions,{retained:[1,'#/boards/181','Example board 182'],empty:[0,false],
   broadened:11,cleared:182,count:'182 active boards'});
  console.log('BOARDS_SEARCH_BROWSER_PASS '+width);
  if(process.argv.includes('--search-only'))continue;
  assert.ok(result.statusHeight>=44);
  assert.ok(result.summaryWidth>=44&&result.summaryHeight>=44);
  const layout=()=>evaluate(`(()=>{
   const search=document.querySelector('.boards-search-field').getBoundingClientRect();
   const filters=document.querySelector('.boards-filter-panel').getBoundingClientRect();
   const hero=document.querySelector('.boards-hero');
   const title=hero.querySelector('h1');
   const luminance=color=>{const rgb=color.match(/[\\d.]+/g).slice(0,3).map(v=>+v/255);const linear=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*linear[0]+.7152*linear[1]+.0722*linear[2]};
   const luminances=[luminance(getComputedStyle(title).color),luminance(getComputedStyle(hero).backgroundColor)].sort((a,b)=>b-a);
   const create=hero.querySelector('.boards-create-button').getBoundingClientRect();
   const card=document.querySelector('.boards-catalog-grid .board-card');
   return {stacks:filters.top>=search.bottom-1,centered:Math.abs((search.left+search.right)-(hero.getBoundingClientRect().left+hero.getBoundingClientRect().right))<=3,
    contrast:(luminances[0]+.05)/(luminances[1]+.05),
    createHeight:create.height,cardTitle:parseFloat(getComputedStyle(card.querySelector('h3')).fontSize),
    cardSurface:getComputedStyle(card).backgroundColor,overflow:document.documentElement.scrollWidth>innerWidth+1};
  })()`);
  const verifyLayout=metrics=>{
   assert.equal(metrics.stacks&&metrics.centered,true,'centered catalog controls at '+width);
   assert.ok(metrics.contrast>=4.5,'Boards heading contrast on hero surface');
   assert.ok(metrics.createHeight>=44);
   assert.ok(metrics.cardTitle>=15);
   assert.equal(metrics.overflow,false);
  };
  const light=await layout();
  verifyLayout(light);
  if(shots&&width===1440){
   const shot=await call('Page.captureScreenshot',{format:'jpeg',quality:57});
   writeFileSync(join(shots,'boards-desktop.jpg'),Buffer.from(shot.data,'base64'));
  }
  await evaluate("document.documentElement.dataset.apsMondayTheme='dark'");
  await wait(async()=>{const v=await layout();return v.cardSurface!==light.cardSurface?v:null});
  const dark=await layout();
  verifyLayout(dark);
  assert.notEqual(dark.cardSurface,light.cardSurface,'theme surface changes');
  if(shots&&width===390){
   const shot=await call('Page.captureScreenshot',{format:'jpeg',quality:62});
   writeFileSync(join(shots,'boards-mobile-dark.jpg'),Buffer.from(shot.data,'base64'));
  }
  console.log('BOARDS_BROWSER_PASS '+JSON.stringify(result));
 }
}finally{
 ws?.close();child?.kill('SIGTERM');await new Promise(ok=>server.close(ok));await delay(350);try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{}
}
