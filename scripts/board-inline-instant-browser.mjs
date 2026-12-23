/** Chromium comparison of actual inline handlers and Board renderer with
 * disposable modeled signed reads. This is not a hosted or DB benchmark. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd();
const baseline=process.env.BOARD_INLINE_BASELINE??'62fac61833c7f239b545d1e4a93439f4d60fe8d4';
const old=execFileSync('git',['show',baseline+':frontend/app.js'],{encoding:'utf8',maxBuffer:4*1024*1024});
const candidate=await readFile('frontend/app.js','utf8');
const section=(source,start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);return source.slice(a,b);};
const handlers=source=>section(source,'function preserveInlineScroll()','async function addBoardRowInline(')+
 section(source,source.includes('let inlineCellView=null')?'// An editor is local UI':'async function startBoardInlineEdit(','async function saveGroupInline(');
const id=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0');
const boardId=id(10001),workspaceId=id(10002),actor=id(10003),groupId=id(10004),itemId=id(1);
const numberId=id(10005),statusId=id(10006);
const fixture=source=>`
import {canManuallyEditBoard,cellColumn,expectedCellValue,editableCellButton,renderInlineCellEditor,parseCellForm} from '/frontend/board/inline/inline-items.js';
import {validUuid} from '/frontend/data.js';
import {ApiError} from '/frontend/session.js';
import {isItemId} from '/frontend/board/columns/item-id.js';
import {boardTable} from '/frontend/board/presentation/presentation.js';
import {resetBoardWindows,mountBoardWindows} from '/frontend/board/presentation/window.js';
const root=document.getElementById('app');const id=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0');
const actor='${actor}',workspace='${workspaceId}',boardId='${boardId}',groupId='${groupId}',numberId='${numberId}',statusId='${statusId}';
const state={view:'board',tab:'items',boardId,context:{user_id:actor,workspace_id:workspace,profile:{status:'active'}},edit:true,inlineCell:null,inlineCellBusy:false,workspaceTransitionPending:false};
let routeSerial=1,allowed=true,cas=0,reads=0,renders=0,saveStart=0,saveEnd=0,openStart=0,openEnd=0,lastError='',initialTable=null,forcedRace=false;
let stored={board:{id:boardId,workspace_id:workspace,name:'Disposable Board',status:'active'},groups:[{id:groupId,title:'Fixture group'}],members:[],
 columns:[{id:numberId,name:'Quantity',data_type:'number',visible:true,system_key:null,config:{}},{id:statusId,name:'Progress',data_type:'status',visible:true,system_key:null,config:{labels:[{id:'todo',label:'To do'},{id:'done',label:'Done'}]}}],
 items:Array.from({length:180},(_,i)=>({id:id(i+1),board_id:boardId,group_id:groupId,title:'Item '+(i+1),archived_at:null})),
 values:Array.from({length:180},(_,i)=>[{item_id:id(i+1),column_id:numberId,value:10+i},{item_id:id(i+1),column_id:statusId,value:'todo'}]).flat()};
state.board=structuredClone(stored);
const settle=()=>new Promise(resolve=>setTimeout(resolve,80));
async function read(value){reads++;await settle();return structuredClone(value)}
const auth={isSignedIn:true,userId:actor,accessToken:'synthetic-token',getVerifiedUser:()=>read({id:actor})};
const db={context:()=>read(state.context),board:()=>read(stored),allowed:()=>read(allowed),
 async setBoardCellCas(itemId,columnId,value,expected){cas++;await settle();
  if(!allowed)throw new ApiError('Denied',403);
  const item=stored.items.find(row=>row.id===itemId),key=columnId?'col:'+columnId:'record';
  if(JSON.stringify(expectedCellValue(stored,item,key))!==JSON.stringify(expected)||forcedRace)throw new ApiError('Stale CAS',409);
  if(columnId)stored.values.find(row=>row.item_id===itemId&&row.column_id===columnId).value=value;
  else item.title=value;
 }};
const activeBoardLayout=()=>true,ensureSignedBulkReady=async()=>false,bulkReadyFor=()=>false,boardBulkClient={apply:async()=>{throw Error('Virtual status not enabled in fixture')}};
function toast(message,error=false){if(error)lastError=String(message);if(message==='Cell saved.')saveEnd=performance.now()}
function notice(error){lastError=error.message}
function render(){renders++;resetBoardWindows();const columns=[{key:'record',title:'Item'},{key:'col:'+numberId,title:'Quantity'},{key:'col:'+statusId,title:'Progress'}];
 const rows=state.board.items.map(item=>({itemId:item.id,search:item.title,cells:Object.fromEntries(columns.map(({key})=>{
 if(state.inlineCell?.itemId===item.id&&state.inlineCell?.key===key)return [key,renderInlineCellEditor({item,key,detail:state.board})];
 const value=expectedCellValue(state.board,item,key);return [key,editableCellButton({key,item,detail:state.board,writable:state.edit,cellContent:String(value)})]
 }))}));
 root.innerHTML=boardTable({columns,rows,groupId,selection:{enabled:true},teamDesign:true,virtualize:true});
 mountBoardWindows(root);
}
async function loadBoard(){await settle();state.board=structuredClone(stored);render();return true}
function flushVisibleBoardContent(){}
${handlers(source)}
root.addEventListener('click',event=>{const target=event.target.closest('[data-action]');if(!target)return;
 if(target.dataset.action==='inline-cell-start'){event.preventDefault();openStart=performance.now();openEnd=0;initialTable=root.querySelector('table');Promise.resolve(startBoardInlineEdit(target.dataset.itemId,target.dataset.columnKey)).catch(notice)}
 if(target.dataset.action==='inline-cell-cancel'){event.preventDefault();if(typeof closeBoardInlineEdit==='function')closeBoardInlineEdit();else{state.inlineCell=null;preserveInlineScroll()}}
});
root.addEventListener('focusin',event=>{if(event.target.closest('[data-inline-cell-form]')&&event.target.matches('input,select,textarea')&&!openEnd)openEnd=performance.now()});
root.addEventListener('submit',event=>{if(event.target.matches('[data-inline-cell-form]')){event.preventDefault();saveStart=performance.now();saveEnd=0;lastError='';Promise.resolve(saveBoardInlineCell(event.target)).catch(notice)}});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.inlineCell&&!state.inlineCellBusy){if(typeof closeBoardInlineEdit==='function')closeBoardInlineEdit();else{state.inlineCell=null;preserveInlineScroll()}}});
window.fixture={reset(){reads=cas=0;saveStart=saveEnd=openStart=openEnd=0;lastError='';},stats:()=>({reads,cas,renders,openMs:openEnd-openStart,saveMs:saveEnd-saveStart,lastError,sameTable:initialTable===root.querySelector('table'),busy:state.inlineCellBusy,focus:document.activeElement?.dataset?.columnKey??null}),
 denied:()=>{allowed=false},allow:()=>{allowed=true},race:()=>{forcedRace=true},stored:()=>structuredClone(stored),setEdit:value=>{state.edit=value;render()}};
render();window.ready=true;
`;
const mime={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/')return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/styles.css"><div id="app" class="aps-board-shell"></div><script type="module" src="/case.js?arm='+u.searchParams.get('arm')+'"></script>');
 if(u.pathname==='/case.js')return res.writeHead(200,{'content-type':'text/javascript'}).end(fixture(u.searchParams.get('arm')==='control'?old:candidate));
 const path=resolve(root,'.'+u.pathname);if(!path.startsWith(root+sep+'frontend'+sep))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream'}).end(await readFile(path));
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}});
const median=values=>{const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;};
let browser;
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 async function run(arm,width,key,round){
  const page=await browser.newPage({viewport:{width,height:800}});try{
   await page.goto(url+'/?arm='+arm);await page.waitForFunction(()=>window.ready);
   const selector='[data-action="inline-cell-start"][data-item-id="'+itemId+'"][data-column-key="'+key+'"]';
   await page.evaluate(()=>window.fixture.reset());
   await page.locator(selector).click();const input=page.locator('[data-inline-cell-form] input');
   await input.waitFor({state:'visible'});await page.waitForFunction(()=>window.fixture.stats().openMs>0);
   const open=await page.evaluate(()=>window.fixture.stats());
   if(arm==='candidate'){assert.equal(open.reads,0);assert.equal(open.sameTable,true);assert.ok(open.openMs<=50);}
   await input.fill(key==='record'?'Edited '+round:String(100+round));await input.press('Enter');
   await page.waitForFunction(()=>window.fixture.stats().saveMs>0);
   const done=await page.evaluate(()=>window.fixture.stats());assert.equal(done.cas,1);assert.equal(done.lastError,'');
   const stored=await page.evaluate(()=>window.fixture.stored());
   if(key==='record')assert.equal(stored.items[0].title,'Edited '+round);
   else assert.equal(stored.values.find(v=>v.item_id===itemId&&v.column_id===numberId).value,100+round);
   return {openMs:open.openMs,saveMs:done.saveMs,openReads:open.reads,sameTable:open.sameTable};
  }finally{await page.close();}
 }
 const groups=[];
 for(const width of [1440,390])for(const key of ['record','col:'+numberId]){
  const samples={control:[],candidate:[]};
  for(let round=1;round<=6;round++)for(const arm of round%2?['control','candidate']:['candidate','control'])
   samples[arm].push(await run(arm,width,key,round));
  const data={width,key,pairs:6,controlOpen:median(samples.control.map(x=>x.openMs)),candidateOpen:median(samples.candidate.map(x=>x.openMs)),
   controlSave:median(samples.control.map(x=>x.saveMs)),candidateSave:median(samples.candidate.map(x=>x.saveMs)),candidateOpenReads:Math.max(...samples.candidate.map(x=>x.openReads))};
  assert.ok(data.candidateOpen<=50&&data.candidateOpen<=data.controlOpen*.3);
  assert.ok(data.candidateSave<=data.controlSave*.7);
  groups.push(data);console.log('BOARD_INLINE_PAIRED_GROUP '+JSON.stringify(data));
 }
 const page=await browser.newPage({viewport:{width:1440,height:800}});
 await page.goto(url+'/?arm=candidate');await page.waitForFunction(()=>window.ready);
 const trigger=key=>page.locator('[data-action="inline-cell-start"][data-item-id="'+itemId+'"][data-column-key="'+key+'"]');
 const input=()=>page.locator('[data-inline-cell-form] input');
 await trigger('record').click();await input().fill('Discarded');await input().press('Escape');
 assert.equal(await page.evaluate(()=>window.fixture.stats().cas),0);assert.equal(await trigger('record').innerText().then(x=>x.includes('Item 1')),true);
 await trigger('record').click();await input().fill('Tab edit');await input().press('Tab');await page.waitForFunction(key=>window.fixture.stats().focus===key,'col:'+numberId);
 await trigger('col:'+statusId).click();await page.locator('[data-inline-cell-form] select').selectOption('done');await page.waitForFunction(()=>window.fixture.stats().saveMs>0);
 assert.equal(await trigger('col:'+statusId).innerText().then(x=>x.includes('done')),true);
 await page.evaluate(()=>{window.fixture.reset();window.fixture.denied()});await trigger('record').click();await input().fill('Denied edit');await input().press('Enter');
 await page.waitForFunction(()=>window.fixture.stats().lastError.length>0);assert.equal(await page.evaluate(()=>window.fixture.stats().cas),0);
 assert.equal(await input().inputValue(),'Denied edit');await input().press('Escape');
 await page.evaluate(()=>{window.fixture.allow();window.fixture.reset();window.fixture.race()});await trigger('record').click();await input().fill('Race edit');await input().press('Enter');
 await page.waitForFunction(()=>window.fixture.stats().lastError==='Stale CAS');assert.equal(await page.evaluate(()=>window.fixture.stats().cas),1);
 assert.equal(await input().inputValue(),'Race edit');await input().press('Escape');
 await page.evaluate(()=>window.fixture.setEdit(false));assert.equal(await page.locator('[data-action="inline-cell-start"]').count(),0);
 console.log('BOARD_INLINE_FUNCTION_PASS Escape, Tab, select commit, denial, stale CAS, viewer; zero actual external writes');
 console.log('BOARD_INLINE_PAIRED_SUMMARY '+JSON.stringify({pairs:24,groups}));
 await page.close();
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
