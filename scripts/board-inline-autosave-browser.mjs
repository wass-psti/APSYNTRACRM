/** Real Chromium against the exact Board autosave controller, React host and
 * existing typed model. Signed reads/writes are modeled here; the separate
 * disposable signed check uses GoTrue/PostgreSQL. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
import {readTitleGeometry,assertTitleGeometry} from './board-inline-title-geometry.mjs';
const root=process.cwd(),source=await readFile('frontend/app.js','utf8');
const marker='// The active editor is independent';
const controller=source.slice(source.indexOf(marker),source.indexOf('async function saveGroupInline('))
 .replace("import('./board/inline/ui/generated/","import('/frontend/board/inline/ui/generated/");
assert.ok(controller.includes('persistBoardInlineCell'));
const types=['text','long_text','number','date','status','dropdown','people','checkbox','email','url','timeline','phone','rating','percentage'];
const id=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0');
const row=id(1),actor=id(2),workspace=id(3),boardId=id(4),member=id(5);
const keys=Object.fromEntries(types.map((t,i)=>[t,'col:'+id(100+i)]));
const fixture=`
import {canManuallyEditBoard,cellColumn,expectedCellValue,editableCellButton,renderInlineCellEditor,parseCellForm,visibleValue,configuredStatus,statusColorClass,readInlineDraft,inlineDraftValue,inlineValuesEqual,inlineComparableValue,inlineEditorProps} from '/frontend/board/inline/inline-items.js';
import {validUuid} from '/frontend/data.js';
import {ApiError} from '/frontend/session.js';
import {isItemId} from '/frontend/board/columns/item-id.js';
import {boardTable} from '/frontend/board/presentation/presentation.js';
import {observePinOffsets} from '/frontend/board/presentation/toolbar-pin-columns.js';
import {teamBoardRowDetailIcon,teamBoardIcon} from '/frontend/board/presentation/team-board-controls.js';
import {reanchorOpenPicker} from '/frontend/board/presentation/essential-popup.js';
const root=document.getElementById('app'),id=n=>'11111111-0000-4000-8000-'+String(n).padStart(12,'0');
const types=${JSON.stringify(types)},keys=${JSON.stringify(keys)},actor='${actor}',workspace='${workspace}',boardId='${boardId}',member='${member}',row='${row}';
const initial={text:'original',long_text:'original newline\\n',number:1,date:'2026-12-01',status:'todo',dropdown:'one',people:actor,checkbox:null,email:'a@example.invalid',url:'https://example.invalid/old',timeline:{end:'2026-12-03',start:'2026-12-01'},phone:'+639123456789',rating:1,percentage:12.5};
const config={status:{labels:[{id:'todo',label:'To do'},{id:'done',label:'Done',color:'#22c55e'}]},dropdown:{options:['one','two']},rating:{max:5},percentage:{decimals:2}};
let stored={board:{id:boardId,workspace_id:workspace,name:'Disposable Board',status:'active'},items:[{id:row,title:'Original',status:'not_started'}],
 columns:types.map((type,i)=>({id:id(100+i),name:type,data_type:type,visible:true,config:config[type]||{}})),
 members:[{user_id:actor,display_name:'First'},{user_id:member,display_name:'Second'}],
 values:types.map((type,i)=>({item_id:row,column_id:id(100+i),value:initial[type]}))};
const state={view:'board',tab:'items',boardId,context:{user_id:actor,workspace_id:workspace,profile:{status:'active'}},edit:true,inlineCell:null,inlineCellBusy:false,workspaceTransitionPending:false,board:structuredClone(stored)};
let routeSerial=1,visibleBoardRefreshSerial=0,reads=0,writes=0,audits=0,delay=80,deny=false,fail=false,ambiguous=false,blocked=false,stale=false,refreshes=0,lastMessage='',openAt=0,openMs=0,feedbackAt=0,feedbackMs=0;
const wait=()=>new Promise(resolve=>setTimeout(resolve,delay));
const read=async value=>{reads++;await wait();return structuredClone(value)};
const auth={isSignedIn:true,userId:actor,accessToken:'model-token',getVerifiedUser:()=>read({id:actor})};
function actualValue(key){return expectedCellValue(stored,stored.items[0],key)}
function writeValue(key,value){if(key==='record')stored.items[0].title=value;else if(key==='status')stored.items[0].status=value;else stored.values.find(v=>v.column_id===key.slice(4)).value=value;audits++}
const db={context:()=>read(state.context),board:()=>read(stored),allowed:()=>read(!deny),
 async setBoardCellCas(itemId,columnId,value,expected){writes++;await wait();const key=columnId?'col:'+columnId:'record';
  if(deny)throw new ApiError('Denied',403);
  if(stale||!inlineValuesEqual(actualValue(key),expected))throw new ApiError('Stale CAS',409);
  if(fail)throw new ApiError('Network unavailable',503);
  writeValue(key,value);if(ambiguous)throw new ApiError('Network unavailable after commit',503);
 }};
const activeBoardLayout=()=>true,canBulkEditBoard=()=>true,bulkReadyFor=()=>true,ensureSignedBulkReady=async()=>true;
async function verifyOrdinaryItemWrite(){return read(stored)}
const boardBulkClient={apply:async(_b,_action,_items,data)=>{writes++;await wait();writeValue('status',data.status)}};
function toast(message){lastMessage=String(message)}function notice(error){toast(error.message)}function errorMessage(error){return error.message}
function e(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const statusClass=()=>'',usesTeamBoardDesign=()=>false,renderTeamBoardStatus=(value,col)=>e(visibleValue(value,'status',col)),boardReadableCell=(value,col)=>e(visibleValue(value,col?.data_type||'text',col?.config));
let pins,itemHeight=1;
function render(){
  pins?.(); const columns=[{key:'record',title:'Item'},{key:'status',title:'Virtual Status'},...types.map(type=>({key:keys[type],title:type}))];
  const item=state.board.items[0];
  const cells=Object.fromEntries(columns.map(c=>[c.key,state.inlineCell?.key===c.key?
    renderInlineCellEditor({item,key:c.key,detail:state.board,members:state.board.members,draft:state.inlineCell.draft}):
    inlineCellMarkup(item,c.key,state.board,state.edit,inlineCellValueMarkup(item,c.key,state.board,expectedCellValue(state.board,item,c.key)))]));
  cells.record='<button class="board-item-open" type="button" aria-label="Open item details">'+teamBoardRowDetailIcon()+'</button> '+cells.record+'<button type="button" class="r135-toggle" aria-expanded="false" aria-label="Expand subitems">'+teamBoardIcon('chevron-down')+'</button>';
  const grid=root.querySelector('#grid');grid.innerHTML=boardTable({columns,rows:[{itemId:item.id,cells}],groupId:id(8),selection:{enabled:true},teamDesign:true,virtualize:false,viewOptions:{itemHeight}});
  pins=observePinOffsets(root);mountRetainedInlineEditor();
}
const preserveInlineScroll=()=>render();
async function loadBoard(){refreshes++;const snapshot=await read(stored);state.board=snapshot;if(!state.inlineCell&&!state.inlineCellBusy)render();return true}
${controller}
root.addEventListener('click',event=>{const target=event.target.closest('[data-action="inline-cell-start"]');if(!target)return;event.preventDefault();openAt=performance.now();openMs=0;void startBoardInlineEdit(target.dataset.itemId,target.dataset.columnKey).catch(notice);if(state.inlineCell)openMs=performance.now()-openAt});
root.addEventListener('submit',event=>{if(!event.target.matches('[data-inline-cell-form]'))return;event.preventDefault();feedbackAt=performance.now();if(saveBoardInlineCell(event.target))feedbackMs=performance.now()-feedbackAt});
window.fixture={stats:()=>({reads,writes,audits,refreshes,openMs,feedbackMs,lastMessage,active:state.inlineCell?.key||null,pending:state.inlineCellBusy,stored:structuredClone(stored),react:!!root.querySelector('[data-board-inline-react-ready]')}),
 setDelay:n=>delay=n,setDeny:v=>deny=v,setFail:v=>fail=v,setAmbiguous:v=>ambiguous=v,setStale:v=>stale=v,
 reset:()=>{reads=writes=audits=refreshes=0;lastMessage=''},setEdit:v=>{state.edit=v;render()},setRowHeight:v=>{itemHeight=v;render()}};
await prepareBoardInlineReact();render();window.ready=true;`;
const mime={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/')return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/styles.css"><link rel="stylesheet" href="/frontend/board/presentation/monday-board.css"><div id="app"><main class="aps-board-shell aps-board-reference-design"><div class="board-draggable-tabs">Board items</div><div id="grid" style="width:calc(100vw - 24px);max-width:1300px"></div></main></div><script type="module" src="/fixture.js"></script>');
 if(u.pathname==='/fixture.js')return res.writeHead(200,{'content-type':'text/javascript'}).end(fixture);
 const path=resolve(root,'.'+u.pathname);if(!path.startsWith(root+sep+'frontend'+sep))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream'}).end(await readFile(path));
}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
let browser;
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 const samples=[];
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:780}});
  page.on('pageerror',error=>console.error('PAGE_ERROR',error.message));
  await page.goto(url);await page.waitForFunction(()=>window.ready===true);
  const stats=()=>page.evaluate(()=>window.fixture.stats());
  const trigger=key=>page.locator('[data-action="inline-cell-start"][data-column-key="'+key+'"]');
  const form=page.locator('[data-inline-cell-form]');
  const field=form.locator('input[name=value]:not([type=hidden]),textarea[name=value]');
  const idle=()=>page.waitForFunction(()=>!window.fixture.stats().pending);
  async function open(key){await trigger(key).click();await form.waitFor();assert.equal((await stats()).react,true,'React host was not used');assert.equal(await form.getByRole('button',{name:/^(Save|Cancel)$/}).count(),0);}
  async function commit(key,edit){let before=await stats();await open(key);await edit();await idle();let after=await stats();assert.equal(after.writes,before.writes+1,'single write '+key+' '+after.lastMessage);assert.equal(after.audits,before.audits+1);return after;}
  async function type(key,value){return commit(key,async()=>{await field.fill(value);await field.press('Enter')})}
  async function select(key,label){return commit(key,async()=>{await form.getByRole('option',{name:label,exact:true}).click()})}
  // Real title-cell geometry includes the comment/details and subitem controls.
  const layout=()=>readTitleGeometry(page.locator('tbody tr[aria-rowindex]').first());
  for(const theme of ['light','dark'])for(const rowHeight of [1,2,3]){
   await page.evaluate(({theme,rowHeight})=>{document.documentElement.dataset.theme=theme;window.fixture.setRowHeight(rowHeight)},{theme,rowHeight});
   const before=await layout();await open('record');const during=await layout();
   console.log('BOARD_TITLE_GEOMETRY_PASS '+JSON.stringify({width,theme,rowHeight,before,during}));
   assertTitleGeometry(before,during);
   await field.press('Escape');assert.deepEqual(await layout(),before,'Row did not return to original geometry');
  }
  await page.evaluate(()=>{document.documentElement.dataset.theme='light';window.fixture.setRowHeight(1)});
  // Untouched null checkbox, historical whitespace, and reversed timeline object order.
  for(const key of Object.values(keys)){
   const before=await stats();await open(key);await trigger('record').click();assert.equal((await stats()).active,'record');
   await field.press('Escape');await idle();assert.equal((await stats()).writes,before.writes);assert.equal((await stats()).audits,before.audits);
  }
  for(let n=1;n<=6;n++){
   const a=await type('record','Title '+n),b=await type(keys.number,String(10+n));
   samples.push({width,round:n,titleOpen:a.openMs,titleFeedback:a.feedbackMs,numberOpen:b.openMs,numberFeedback:b.feedbackMs});
   assert.ok(a.openMs<=50&&b.openMs<=50&&a.feedbackMs<=50&&b.feedbackMs<=50,JSON.stringify(samples.at(-1)));
  }
  await type(keys.text,'Edited');
  await commit(keys.long_text,async()=>{await field.fill('Line 1');await field.press('Shift+Enter');assert.equal(await field.inputValue(),'Line 1\n');await field.type('Line 2');await field.press('Enter')});
  await commit(keys.date,async()=>{await field.fill('2026-12-02')});
  await select(keys.status,'Done');await select(keys.dropdown,'two');await select(keys.people,'Second');
  await commit(keys.checkbox,async()=>{await field.click()});
  await type(keys.email,'b@example.invalid');await type(keys.url,'https://example.invalid/new');
  await commit(keys.timeline,async()=>{await form.locator('input[name=start]').fill('2026-12-05');await form.locator('input[name=end]').fill('2026-12-08');await form.locator('input[name=end]').press('Enter')});
  await type(keys.phone,'+639987654321');await select(keys.rating,'3 / 5');await type(keys.percentage,'25');
  await select('status','Done');
  // One click opens the next editor while the previous read/write waits.
  await page.evaluate(()=>window.fixture.setDelay(350));
  const writes=(await stats()).writes;
  await open('record');await field.fill('Queued title');await trigger(keys.text).click();
  assert.equal((await stats()).active,keys.text);assert.equal((await stats()).pending,true);
  await field.fill('Keep this draft');
  await page.waitForFunction(count=>window.fixture.stats().audits>=count+1,writes);
  assert.equal(await field.inputValue(),'Keep this draft');await field.press('Enter');await idle();
  assert.equal((await stats()).writes,writes+2);
  await page.evaluate(()=>window.fixture.setDelay(80));
  // Conflicts retain draft, do not overwrite, and other cells remain editable.
  await page.evaluate(()=>window.fixture.setStale(true));
  await open('record');await field.fill('Conflict draft');await field.press('Enter');await idle();
  assert.equal(await trigger('record').getAttribute('data-inline-save'),'failed');
  assert.equal((await stats()).stored.items[0].title,'Queued title');
  await open('record');assert.equal(await field.inputValue(),'Conflict draft');await field.press('Escape');
  await page.evaluate(()=>window.fixture.setStale(false));
  // Native validity rejects invalid values with zero writes; Escape discards.
  let priorInvalid=await stats();await open(keys.email);await field.fill('invalid-email');await field.press('Enter');
  assert.equal((await stats()).active,keys.email);assert.equal((await stats()).writes,priorInvalid.writes);await field.press('Escape');
  // Genuine connection failure retains the draft and leaves other cells editable.
  await page.evaluate(()=>window.fixture.setFail(true));const beforeFailure=await stats();
  await open(keys.text);await field.fill('Retry draft');await field.press('Enter');await idle();
  assert.equal(await trigger(keys.text).getAttribute('data-inline-save'),'failed');
  assert.equal((await stats()).writes,beforeFailure.writes+1);assert.equal((await stats()).audits,beforeFailure.audits);
  await open(keys.number);await field.press('Escape');
  await open(keys.text);assert.equal(await field.inputValue(),'Retry draft');await field.press('Escape');
  await page.evaluate(()=>window.fixture.setFail(false));
  // Ambiguous transport failure after commit: read back, never replay.
  await page.evaluate(()=>window.fixture.setAmbiguous(true));
  const prior=await stats();await open(keys.text);await field.fill('Ambiguous persisted');await field.press('Enter');await idle();
  assert.equal((await stats()).writes,prior.writes+1);assert.equal((await stats()).audits,prior.audits+1);
  await page.evaluate(()=>window.fixture.setAmbiguous(false));
  assert.equal(await trigger(keys.text).getAttribute('data-inline-save'),null);
  await page.evaluate(()=>window.fixture.setEdit(false));assert.equal(await page.locator('[data-action="inline-cell-start"]').count(),0);
  console.log('BOARD_AUTOSAVE_BROWSER_PASS '+JSON.stringify({width,types:14,virtualStatus:true,samples:samples.filter(x=>x.width===width),writes:(await stats()).writes}));
  await page.close();
 }
 console.log('BOARD_AUTOSAVE_BROWSER_SUMMARY '+JSON.stringify({samples: samples.length,pass:true}));
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
