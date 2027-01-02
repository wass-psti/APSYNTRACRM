/** Real Chromium, synthetic data, actual Order Intake renderers and bundled CSS. No server writes or credentials. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const root=resolve(import.meta.dirname,'..');
const fixture="import {renderOrderIntake} from '/frontend/order-intake-ui.js';\nimport {parseOrderIntakeRoute,orderIntakeHref} from '/frontend/order-intake-route.js';\nimport {orderEditorDraft,orderEditorMarkup,updateOrderEditorPreview} from '/frontend/order-intake-editor.js';\nimport {confirmationFields,bindConfirmationForm,readConfirmationForm} from '/frontend/order-intake-confirmation-ui.js';\nimport {historicalEditorMarkup,historicalPatch,createHistoricalEditorSave} from '/frontend/order-intake-historical-editor.js';\nimport {prepareOrderIntakeRegistryReact,mountOrderIntakeRegistryReact,disposeOrderIntakeRegistryReact} from '/frontend/order-intake-react-host.js';\nimport {projectOrderIntakeRegistry} from '/frontend/apps/OrderIntake/registry-model.js';\nimport {startActionMenuExperience} from '/frontend/action-menu-experience.js';\nimport {startPresentationScopes} from '/frontend/presentation-scope.js';\nstartPresentationScopes(document);\nconst row={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',workspace_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',po_number:'FIXTURE-001',client_name:'Synthetic client',company:'WASS',industry:'Water',account_manager:'Fixture manager',buyer_in_charge:'',end_user_in_charge:'',notes:'',status:'Working on it',currency:'PHP',po_amount:'112.00',vat_rate:'12',vat_exclusive_amount:'100.00',vat_amount:'12.00',procurement_expenses:'5.00',gross_profit:'95.00',po_date:'2026-11-24',date_received:'2026-11-24',delivery_date:'2026-12-01',fiscal_year:2026,record_kind:'native',archived:false,revision:1};\nconst rows=[row,{...row,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',po_number:'FIXTURE-002',status:'Collected'},{...row,id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',po_number:'FIXTURE-HISTORICAL',record_kind:'legacy',source_key:'fixture-history',historical_details_editable:true,currency:'USD',po_amount:'1.009',gross_profit:null,procurement_expenses:null,archived:null},{...row,id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',po_number:'FIXTURE-UNKNOWN',record_kind:'legacy',source_key:'fixture-unknown',historical_details_editable:true,currency:null,vat_rate:null,vat_exclusive_amount:null,vat_amount:null,po_amount:'9999',gross_profit:null,procurement_expenses:null,archived:null}];\nconst reactCurrencies=['PHP','USD','EUR','GBP','JPY','SGD','AUD','CAD'];\nconst reactRows=[row,...Array.from({length:908},(_,index)=>{\n const number=index+2;\n return {...row,id:'33333333-3333-4333-8333-'+String(number).padStart(12,'0'),\n  po_number:'PO-'+String(number).padStart(4,'0'),record_kind:'legacy',source_key:'react-fixture-'+index,\n  historical_details_editable:true,historical_client_name:'Historical client '+index,client_name:null,\n  status:index%11===0?'New historical status':index%2?'Processed':'Working on it',\n  currency:index%17===0?null:reactCurrencies[index%8],po_amount:index%29===0&&index!==0?'0.00':index%19===0?null:'123.456789',\n  gross_profit:index%23===0?null:'0.0001',procurement_expenses:'0.01',archived:false,revision:1,\n  company:'Company '+index%3,industry:'Industry '+index%4,account_manager:'Manager '+index%5,\n  fiscal_year:2026,date_received:'2026-11-'+String(index%28+1).padStart(2,'0'),delivery_date:'2026-12-01'};\n})];\nstartActionMenuExperience(document.body);\nwindow.showView=section=>{\n document.querySelector('.modal-backdrop')?.remove();\n document.querySelector('#app').innerHTML=renderOrderIntake({route:parseOrderIntakeRoute(orderIntakeHref(section)),snapshot:{rows,hasMore:false},tableState:{page:0,selected:new Set(),results:[],busy:false}});\n};\nwindow.showDialog=kind=>{\n document.querySelector('.modal-backdrop')?.remove();\n const backdrop=document.createElement('div');backdrop.className='modal-backdrop';\n backdrop.innerHTML='<section class=\"modal oi-editor-modal\" role=\"dialog\"><div class=\"modal-head\"><h2>'+kind+'</h2></div><form>'+(kind==='editor'?orderEditorMarkup(orderEditorDraft(row),{company:['WASS'],industry:['Water']}):kind==='historical'?historicalEditorMarkup(rows[3]):confirmationFields(row))+'<div class=\"modal-actions\"><button type=\"button\" class=\"secondary\">Cancel</button><button type=\"submit\" class=\"primary\">Save</button></div></form></section>';\n document.body.append(backdrop);\n const form=backdrop.querySelector('form');form.addEventListener('submit',event=>event.preventDefault());\n if(kind==='editor'){form.addEventListener('input',()=>updateOrderEditorPreview(form));updateOrderEditorPreview(form);}else if(kind==='confirmation')bindConfirmationForm(form,row);\n};\nwindow.readFixtureConfirmation=form=>readConfirmationForm(form,row);\nwindow.saveHistoricalFixture=async form=>{const original=rows[3];let saved;const client={updateHistoricalDetails:async(source,patch)=>{saved={...source,...patch,revision:source.revision+1};return saved;},detail:async()=>saved};return createHistoricalEditorSave({client,row:original})(Object.fromEntries(new FormData(form)));};\nwindow.showView('dashboard');window.fixtureReady=true;";
// Extract the actual host functions verbatim into the disposable browser fixture.
const host=readFileSync(join(root,'frontend/app.js'),'utf8');
function hostBlock(start,end){
 const from=host.indexOf(start),to=host.indexOf(end,from);
 assert.ok(from>=0&&to>from,'Missing host function boundary '+start);
 return host.slice(from,to);
}
const integrationFixture=fixture+
 "\nimport {FORM_DISMISS_EVENT,isOverlayDismissClick} from '/frontend/form-dismissal.js';"+
 "\nimport {nativeEditable,createOrderEditorSave} from '/frontend/order-intake-editor.js';"+
 "\nimport {historicalEditable} from '/frontend/order-intake-historical-editor.js';"+
 "\nimport {bindVatTreatment} from '/frontend/order-intake-vat-treatment.js';"+
 "\nimport {buildConfirmation} from '/frontend/order-intake-confirmation.js';"+
 "\nimport {oiIcon,oiSubmitIcon} from '/frontend/order-intake-icons.js';"+
 "\nimport {createOrderIntakeDiscussionController} from '/frontend/order-intake-discussion.js';"+
 `\nconst root=document.querySelector('#app');
 const comments=new Map();
 const auth={isSignedIn:true,userId:'fixture-user',authorized:async(path,options)=>{
  const args=options.body,key=args.p_order_id,entries=comments.get(key)||[];
  if(path.endsWith('order_intake_discussion_read'))return {rows:entries,hasMore:false};
  if(path.endsWith('order_intake_discussion_post')){
   const comment={id:args.p_id,workspace_id:row.workspace_id,order_id:key,record_kind:args.p_kind,author_id:'fixture-user',author_name:'Fixture colleague',body:args.p_body,created_at:new Date().toISOString()};
   if(!entries.some(existing=>existing.id===comment.id))comments.set(key,[comment,...entries]);
   return comment;
  }
  throw Error('Unexpected discussion RPC');
 }},db={},state={context:{workspace_id:row.workspace_id,user_id:'fixture-user'}};
 const integrationDiscussion=createOrderIntakeDiscussionController();
 let modal=null,orderIntakeRoute=null,orderIntakeRecord=null,orderIntakeActionRun=0;
 let orderIntakeEditorGeneration=0,orderIntakeCreateSave=null,orderIntakeCreateScope=null;
 const orderIntakeTable={page:0,selected:new Set(),results:[],busy:false};
 const orderIntakeScope=()=> 'fixture|'+row.workspace_id;
 const orderIntakeCurrent=scope=>scope===orderIntakeScope()&&!!orderIntakeRoute;
 const orderIntakeRead={read:()=>({rows}),refresh:async()=>{}};
 const orderIntakeArchived={read:()=>({rows:[]}),clear:()=>{}};
 const orderIntakeOverviewRead={read:()=>null,clear:()=>{}};
 const orderIntakeListRead={read:()=>null,clear:()=>{}};
 const currentOrderIntakeRead=()=>orderIntakeRead,completeOrderIntakeView=()=>true;
 let detailDelay=null,latestRevision=null;
 const createRecords=new Map(),createAttempts=[],editAttempts=[],createReadbacks=[];
 let heldCreate=null,heldReadback=null;
 const createdOrder=id=>[...createRecords.values()].find(entry=>entry.row.id===id);
 const nativeReceipt=(order,original)=>({...original,
  po_number:order.poNumber,client_name:order.clientName,company:order.company,industry:order.industry,
  po_date:order.poDate,date_received:order.dateReceived,delivery_date:order.deliveryDate,currency:order.currency,
  po_amount:order.poAmount,vat_rate:order.vatRate,vat_classification:order.vatClassification||null,
  procurement_expenses:order.procurementExpenses,status:order.status,account_manager:order.accountManager||'Unassigned',
  buyer_in_charge:order.buyerInCharge,end_user_in_charge:order.endUserInCharge,notes:order.notes,
  fiscal_year:Number(order.dateReceived.slice(0,4)),
  vat_exclusive_amount:'100.00',vat_amount:'12.00',gross_profit:'95.00'});
 window.integrationResetSaveFixture=()=>{
  createRecords.clear();createAttempts.length=editAttempts.length=createReadbacks.length=0;
  heldCreate=heldReadback=null;orderIntakeCreateSave=null;orderIntakeCreateScope=null;
 };
 window.integrationHoldCreate=lost=>{let release;const promise=new Promise(resolve=>{release=resolve;});heldCreate={promise,lost};window.integrationReleaseCreate=release;};
 window.integrationHoldReadback=()=>{let release;const promise=new Promise(resolve=>{release=resolve;});heldReadback=promise;window.integrationReleaseReadback=release;};
 window.integrationPendingDraft=()=>orderIntakeCreateSave?.pendingDraft()||null;
 window.integrationSaveState=()=>({attempts:[...createAttempts],edits:[...editAttempts],readbacks:[...createReadbacks],records:[...createRecords.values()].map(entry=>entry.row)});
 window.integrationFillNative=po=>{
  const f=document.querySelector('#modal-form');
  const fields={poNumber:po,clientName:'Synthetic client',poDate:'2026-11-24',dateReceived:'2026-11-24',
   deliveryDate:'2026-12-01',company:'Fixture company',industry:'Water',accountManager:'Fixture manager',
   buyerInCharge:'Fixture buyer',endUserInCharge:'Fixture end user',currency:'PHP',poAmount:'112.00',
   vatRate:'12',procurementExpenses:'5.00',status:'Processed',notes:'Synthetic order'};
  for(const [name,value] of Object.entries(fields))f.elements.namedItem(name).value=value;
  f.elements.vatClassification.value='VATable';f.elements.vatClassification.dispatchEvent(new Event('change',{bubbles:true}));
  f.elements.poAmount.dispatchEvent(new Event('input',{bubbles:true}));
  return f.checkValidity();
 };
 const documentStore=new Map();
 const fixtureEntry=(row,file,category)=>({id:file.id,workspace_id:row.workspace_id,order_id:row.id,record_kind:row.record_kind,order_revision:row.revision,category,filename:file.filename,stored:true,byte_count:file.byteCount});
 class OrderIntakeRegistryClient{
  async supportsVatClassification(){return true;}
  async documentTrace(row){return {rows:[...documentStore.values()].map(item=>item.entry).filter(item=>item.order_id===row.id),hasMore:false};}
  async saveClientPo(row,file){documentStore.set(file.id,{entry:fixtureEntry(row,file,'client_po'),file});}
  async readDocument(row,entry){const stored=documentStore.get(entry.id);if(stored.entry.order_id!==row.id)throw Error('Wrong order');return {blob:stored.file.blob,filename:stored.file.filename};}
  async create(order,requestId){
   createAttempts.push({requestId,order});
   let entry=createRecords.get(requestId);
   if(entry&&JSON.stringify(entry.order)!==JSON.stringify(order))throw Error('Fixture idempotency key conflict');
   if(!entry){
    // The synthetic response is known exact for the fixture's fixed amounts.
    if(order.poAmount!=='112.00'||order.vatRate!=='12'||order.procurementExpenses!=='5.00')throw Error('Unexpected fixture financial input');
    entry={order,row:nativeReceipt(order,{...row,id:crypto.randomUUID(),revision:1})};
    createRecords.set(requestId,entry);
   }
   if(heldCreate){const hold=heldCreate;heldCreate=null;await hold.promise;if(hold.lost)throw Object.assign(Error('Fixture lost response'),{status:0});}
   return entry.row;
  }
  async update(id,revision,order){
   const entry=createdOrder(id);if(!entry||entry.row.revision!==revision)throw Error('Unexpected fixture revision');
   editAttempts.push({id,revision,order});entry.row=nativeReceipt(order,{...entry.row,revision:revision+1});return entry.row;
  }
  async detail(id){
   if(detailDelay)await detailDelay;
   const entry=createdOrder(id);
   if(entry){createReadbacks.push(id);if(heldReadback){const hold=heldReadback;heldReadback=null;await hold;}return entry.row;}
   const value=rows.find(item=>item.id===id);return latestRevision===null?value:{...value,revision:latestRevision};
  }
  async saveConfirmationDocument(doc,file){const {id,sha256}=file;documentStore.set(id,{entry:fixtureEntry(rows.find(row=>row.id===doc.orderId),file,'generated_confirmation'),file});window.integrationAudit={orderId:doc.orderId,total:doc.total,revision:doc.revision,currency:doc.currency,vatExclusiveAmount:doc.vatExclusiveAmount,vatAmount:doc.vatAmount,recordedCurrency:doc.recordedCurrency,currencyCorrectionVerified:doc.currencyCorrectionVerified,id,sha256};}
 }
 document.addEventListener('click',event=>{const link=event.target.closest('a[download]');if(link&&link.href.startsWith('blob:')){event.preventDefault();window.integrationDownload=link.download;}});
 const e=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const flushVisibleBoardContent=()=>{},toast=()=>{},errorMessage=error=>error.message;
 const notice=error=>{window.integrationError=error.message;};
 const modalRecoveryKind=()=>null;
 async function loadOrderIntakeRecord(){}
 const renderBackground=()=>renderIntegration();
 function renderIntegration(){
  root.innerHTML=renderOrderIntake({route:orderIntakeRoute,snapshot:{rows,hasMore:false},record:orderIntakeRecord,tableState:orderIntakeTable});
  const container=root.querySelector('[data-oi-discussion-host]'),selected=orderIntakeRecord?.row;
  if(container&&selected)void integrationDiscussion.mount(container,{row:selected,auth,api:db,userId:auth.userId,workspaceId:selected.workspace_id,isCurrent:()=>orderIntakeRecord?.row?.id===selected.id});
  else integrationDiscussion.clear();
 }
 window.integrationView=(section='all-orders',id=null)=>{
  hideModal();orderIntakeActionRun++;orderIntakeRoute=parseOrderIntakeRoute(orderIntakeHref(section,{},id));
  history.replaceState(null,'',orderIntakeRoute.canonicalHash);
  orderIntakeRecord=id?{row:createdOrder(id)?.row||rows.find(item=>item.id===id),activity:{rows:[]},documents:{rows:[...documentStore.values()].map(item=>item.entry).filter(item=>item.order_id===id),hasMore:false}}:null;
  window.integrationError=null;window.integrationAudit=null;window.integrationDownload=null;renderIntegration();
 };
 window.integrationReactView=async(section='all-orders',page=0,filters={})=>{
  hideModal();disposeOrderIntakeRegistryReact();orderIntakeActionRun++;
  orderIntakeRoute=parseOrderIntakeRoute(orderIntakeHref(section,filters));
  history.replaceState(null,'',orderIntakeRoute.canonicalHash);orderIntakeRecord=null;
  orderIntakeTable.page=page;orderIntakeTable.selected=new Set([reactRows[0].id]);
  let candidate=null;
  root.innerHTML=renderOrderIntake({route:orderIntakeRoute,
   snapshot:{rows:reactRows,busy:false,hasMore:false,error:''},record:null,tableState:orderIntakeTable,
   onRegistryModel:props=>{candidate=props;}});
  const container=root.querySelector('[data-oi-react-host]');
  const ready=await prepareOrderIntakeRegistryReact();
  const mounted=Boolean(ready&&candidate&&mountOrderIntakeRegistryReact({
   container,...candidate,auth,api:db,userId:auth.userId,workspaceId:row.workspace_id
  }));
  return {ready,mounted,root:container?.getAttribute('data-oi-react-root')||null,
   filtered:candidate?.model.filtered.length,visible:candidate?.model.visibleRows.length,
   pages:candidate?.model.page?.pages??null,page:candidate?.model.page?.page??null};
 };
 window.showLinkedFinancialFixture=()=>{
  hideModal();disposeOrderIntakeRegistryReact();
  document.querySelectorAll('.modal-backdrop').forEach(element=>element.remove());
  const native={...rows[0],vat_classification:'VATable'};
  const route=parseOrderIntakeRoute(orderIntakeHref('all-orders',{},native.id));
  root.innerHTML=renderOrderIntake({route,snapshot:{rows:[native],hasMore:false},
   record:{row:native,linkedExpenses:{currency:'PHP',requestCount:2,total:'1234.56'}}});
 };
 window.showDocumentTraceFixture=()=>{
  hideModal();disposeOrderIntakeRegistryReact();
  const historical={...rows[2],po_file_reference:'https://example.test/unverified',confirmation_reference:'legacy-ref'};
  const route=parseOrderIntakeRoute(orderIntakeHref('all-orders',{},historical.id));
  const documents={hasMore:false,rows:[
   {category:'generated_confirmation',order_revision:1,stored:false,byte_count:null},
   {category:'client_po',order_revision:1,stored:true,byte_count:100,filename:'Fixture client PO.pdf'}
  ]};
  root.innerHTML=renderOrderIntake({route,snapshot:{rows:[historical],hasMore:false},record:{row:historical,documents}});
 };
 window.showConfirmationVatFixture=classification=>{
  hideModal();
  const source={...row,vat_rate:'0',vat_classification:classification};
  const view=document.createElement('div');view.id='confirmation-vat-fixture';view.className='modal-backdrop';
  view.innerHTML='<section class="modal oi-editor-modal" role="dialog"><form>'+confirmationFields(source)+'</form></section>';
  document.body.append(view);const form=view.querySelector('form');
  bindConfirmationForm(form,source);
  const vat=form.elements.vatClassification;
  const report={value:vat.value,disabled:vat.disabled,submitted:new FormData(form).has('vatClassification')};
  view.remove();return report;
 };
 window.showClassifiedEditorFixture=()=>{
  hideModal();
  const view=document.createElement('div');view.className='modal-backdrop';view.id='classified-vat-fixture';
  view.innerHTML='<section class="modal oi-editor-modal" role="dialog"><form>'+
   orderEditorMarkup(orderEditorDraft(null,{vatClassificationAvailable:true}))+
   '<div class="modal-actions"><button type="button">Close</button></div></form></section>';
  document.body.append(view);const form=view.querySelector('form');
  bindVatTreatment(form,{onChange:()=>updateOrderEditorPreview(form)});
  form.addEventListener('input',()=>updateOrderEditorPreview(form));
  form.elements.poAmount.value='112.00';form.elements.procurementExpenses.value='5.00';
  form.elements.currency.value='PHP';
 };
 window.integrationDelay=()=>{detailDelay=new Promise(resolve=>window.releaseDetail=()=>{detailDelay=null;resolve();});};
 window.integrationRevision=value=>latestRevision=value;
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-oi-action]');if(!button||!orderIntakeRoute)return;
  event.preventDefault();dispatchOrderIntakeRecordAction(button);
 });
 `+hostBlock('function dispatchOrderIntakeRecordAction(','function openOrderIntakeLifecycle(')+
 hostBlock('async function refreshOrderIntakeDocuments(','let avatarHydrationPromise=')+
 hostBlock('function hideModal()','function openFRTCollabPanel(');
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/'){
  res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"></div><script type="module" src="/frontend/fixture.js"></script></body></html>');return;
 }
 if(path==='/frontend/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(integrationFixture);return;}
 if(!path.startsWith('/frontend/')||!/^\/frontend\/[a-zA-Z0-9_./-]+\.(js|css|png|webp|jpg|jpeg)$/.test(path)||path.includes('..')){res.statusCode=404;res.end();return;}
 const asset=resolve(root,'.'+path);
 if(!existsSync(asset)){res.statusCode=404;res.end();return;}
 res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg'})[extname(asset)]);res.end(readFileSync(asset));
});
function chromePath(){
 return [process.env.CHROME_BIN,'/Applications/Chromium.app/Contents/MacOS/Chromium',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
 '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser']
 .find(path=>path&&existsSync(path));
}
class Page{
 constructor(ws){this.ws=new WebSocket(ws);this.id=0;this.pending=new Map();
  this.ready=new Promise((resolveReady,reject)=>{
   this.ws.addEventListener('open',resolveReady);this.ws.addEventListener('error',reject)});
  this.ws.addEventListener('message',event=>{
   const data=JSON.parse(String(event.data));if(!data.id)return;
   const action=this.pending.get(data.id);if(!action)return;
   this.pending.delete(data.id);
   if(data.error)action.reject(Error(data.error.message));else action.resolve(data.result);
  });
 }
 async call(method,params={}){await this.ready;const id=++this.id;
  return new Promise((resolveCall,reject)=>{
   const timeout=setTimeout(()=>{this.pending.delete(id);reject(Error('CDP timeout '+method))},10000);
   this.pending.set(id,{resolve:v=>{clearTimeout(timeout);resolveCall(v)},
    reject:e=>{clearTimeout(timeout);reject(e)}});
   this.ws.send(JSON.stringify({id,method,params}));
  });
 }
 async evaluate(expression){const value=await this.call('Runtime.evaluate',
  {expression,awaitPromise:true,returnByValue:true});
  if(value.exceptionDetails)throw Error(value.exceptionDetails.exception?.description||value.exceptionDetails.text);
  return value.result?.value;
 }
 close(){this.ws.close();}
}
async function until(fn,n=250){for(let i=0;i<n;i++){
 try{if(await fn())return true}catch{}await sleep(100)}throw Error('Browser startup/paint timeout waiting for '+fn.toString());}
async function clickVisible(page,selector){
 const expression=JSON.stringify(selector);
 await page.evaluate(`(()=>{const el=document.querySelector(${expression});if(!el)throw Error('Missing click target');el.scrollIntoView({block:'center',inline:'nearest'});})()`);
 let point,previous;
 try{await until(async()=>{point=await page.evaluate(`(()=>{const el=document.querySelector(${expression}),r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);return {x,y,hit:el.contains(top),top:top?.className,tag:top?.tagName};})()`);const settled=point.hit&&previous?.hit&&point.x===previous.x&&point.y===previous.y;previous=point;return settled;},100);}catch(error){throw Error('Pointer target '+selector+' not reachable: '+JSON.stringify(point),{cause:error});}
 await page.call('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
 await page.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
}
async function run(){
 const bin=chromePath();if(!bin)throw Error('Chromium unavailable');
 const profile=mkdtempSync(join(tmpdir(),'apsyntra-order-intake-'));
 let browser,page;
 try{
  await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
  const port=server.address().port;
  browser=spawn(bin,['--headless=new','--no-first-run','--disable-background-networking',
    '--disable-extensions','--disable-sync','--no-sandbox','--disable-dev-shm-usage',
    '--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
  const active=join(profile,'DevToolsActivePort');
  try{await until(()=>existsSync(active));}catch{
   throw Object.assign(new Error('Chromium launch failed'),{code:'CHROME_STARTUP_TIMEOUT'})}
  const debugPort=Number(readFileSync(active,'utf8').split('\n')[0]);
  const debug='http://127.0.0.1:'+debugPort;
  const target=await(await fetch(debug+'/json/new?'+encodeURIComponent('about:blank'),
   {method:'PUT',signal:AbortSignal.timeout(8000)})).json();
  page=new Page(target.webSocketDebuggerUrl);await page.ready;
  await page.call('Runtime.enable');await page.call('Page.enable');
  // Keep action targets stationary while exercising real pointer input.
  await page.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await page.call('Network.enable');await page.call('Network.setCacheDisabled',{cacheDisabled:true});

  for(const width of [1440,768,390]){
   await page.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
   await page.call('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});
   await until(()=>page.evaluate('window.fixtureReady===true'),120);
   for(const theme of ['light','dark']){
    await page.evaluate('document.documentElement.setAttribute("data-aps-monday-theme",'+JSON.stringify(theme)+')');
    for(const section of ['dashboard','workflow','search','archived','all-orders']){
     await page.evaluate('showView('+JSON.stringify(section)+')');
     const report=await page.evaluate(`(()=>{
      const app=document.querySelector('.oi-app'),box=app.getBoundingClientRect();
      const scroll=document.querySelector('.oi-table-scroll')||document.querySelector('.oi-workflow-board');
      return {width:box.width,right:box.right,viewport:document.documentElement.clientWidth,
       active:document.querySelector('.oi-tabs [aria-current=page]')?.textContent,
       navIcons:app.querySelectorAll('.oi-tabs a>svg.oi-icon').length, iconCount:app.querySelectorAll('svg.oi-icon').length,
       invalidIcons:[...app.querySelectorAll('svg.oi-icon')].filter(i=>i.getAttribute('aria-hidden')!=='true'||i.getAttribute('focusable')!=='false'||i.getAttribute('viewBox')!=='0 0 24 24').length,
       headerIcons:app.querySelectorAll('.oi-header-actions button>svg.oi-icon').length,
       duplicateMenus:[...app.querySelectorAll('.oi-row-menu-list button,.oi-row-menu-list a,.oi-row-menu summary')].filter(e=>e.querySelectorAll('svg').length!==1).length,
       chart:!!document.querySelector('.oi-donut'),metrics:document.querySelectorAll('.oi-metric-card').length,
       lanes:document.querySelectorAll('[data-oi-stage]').length,drag:!!document.querySelector('[draggable=true]'),
       groups:document.querySelectorAll('.oi-search-filter-group').length,rows:document.querySelectorAll('.oi-orders-table tbody tr').length,
       scroll:scroll?{width:scroll.clientWidth,content:scroll.scrollWidth}:null,
       historyAmount:app.textContent.includes('Historical reported USD 1.009 (1/1 with value)'),unknownCurrency:app.textContent.includes('1 unknown currency (excluded)'),error:!!app.querySelector('.oi-error')};
     })()`);
     const label=width+' '+theme+' '+section;
     assert.ok(report.width>0&&report.right<=report.viewport+1,label+' app fits viewport '+JSON.stringify(report));
     assert.equal(report.error,false,label);
     assert.ok(report.active,label+' active route');
     assert.equal(report.navIcons,5,label+' nav icons');assert.equal(report.headerIcons,3,label+' header icons');
     assert.equal(report.invalidIcons,0,label+' icon accessibility');assert.equal(report.duplicateMenus,0,label+' row menu icon duplication');
     assert.ok(report.iconCount>=8,label+' rendered Lucide icons');
     if(section==='dashboard'){assert.equal(report.chart,true,label);assert.equal(report.metrics,4,label);assert.equal(report.rows,4,label);assert.equal(report.historyAmount,true,label);assert.equal(report.unknownCurrency,true,label);}
     if(section==='workflow'){assert.equal(report.metrics,4,label);assert.ok(report.lanes>=14,label);assert.equal(report.drag,true,label);assert.equal(report.historyAmount,true,label);assert.equal(report.unknownCurrency,true,label);}
     if(section==='search'){assert.equal(report.groups,5,label);assert.equal(report.rows,4,label);}
     if(section==='all-orders'){assert.equal(report.rows,4,label);if(width===390)assert.ok(report.scroll.content>report.scroll.width,label+' scrollable registry');}
     console.log('ORDER_INTAKE_VIEW_PASS '+label+' '+JSON.stringify(report));
    }
    // The row action must be in the viewport before a real user can open it.
    // Mobile filter panels can put the first row below the initial fold.
    const trigger=await page.evaluate(`(async()=>{
     const el=document.querySelector('.oi-table-scroll');el.scrollLeft=el.scrollWidth;
     const summary=document.querySelector('.oi-row-menu summary');
     summary.scrollIntoView({block:'center',inline:'nearest'});
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const r=summary.getBoundingClientRect();
     return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,viewport:innerWidth,height:innerHeight};
    })()`);
    assert.ok(trigger.left>=-1&&trigger.right<=trigger.viewport+1&&trigger.top>=-1&&trigger.bottom<=trigger.height+1,'visible row-action trigger '+JSON.stringify(trigger));
    await page.evaluate('document.querySelector(".oi-row-menu summary").click()');
    await until(()=>page.evaluate(`(()=>{const menu=document.querySelector('.oi-row-menu-list');return menu?.matches(':popover-open')&&!menu.classList.contains('aps-foreground-pending');})()`),120);
    const menu=await page.evaluate(`(()=>{const r=document.querySelector('.oi-row-menu-list').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,viewport:innerWidth,height:innerHeight};})()`);
    assert.ok(menu.left>=-1&&menu.right<=menu.viewport+1&&menu.top>=-1&&menu.bottom<=menu.height+1,'row menu bounds '+JSON.stringify(menu));
    await page.evaluate('document.querySelector(".oi-row-menu").open=false');

    // Real mounted New PO host and modal: cancellation, route change and save.
    await page.evaluate("integrationResetSaveFixture();integrationView('dashboard')");
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('!!document.querySelector("#modal-form [name=poNumber]")'),120);
    await clickVisible(page,'.modal-actions [data-dismiss]');
    assert.equal((await page.evaluate('integrationSaveState()')).attempts.length,0);
    await page.evaluate("integrationView('all-orders')");
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('!!document.querySelector("#modal-form [name=poNumber]")'),120);
    assert.equal(await page.evaluate('integrationFillNative("ROUTE-CREATE")'),true);
    await clickVisible(page,'.modal-actions [type=submit]');
    await until(()=>page.evaluate('!document.querySelector(".modal-backdrop[data-oi-editor]")&&integrationSaveState().records.length===1'),120);
    let saveReport=await page.evaluate('integrationSaveState()');
    assert.equal(saveReport.attempts.length,1);assert.equal(saveReport.edits.length,0);assert.equal(saveReport.readbacks.length,1);
    assert.equal(saveReport.records[0].po_number,'ROUTE-CREATE');assert.equal(saveReport.records[0].gross_profit,'95.00');assert.equal(saveReport.records[0].status,'Processed');
    const createdId=saveReport.records[0].id;
    assert.equal(await page.evaluate('location.hash'),'#/order-intake/all-orders/record/'+createdId);
    assert.equal(await page.evaluate('window.integrationError'),null);
    // Actual host native edit verifies authoritative revision and one changed write.
    await page.evaluate("integrationView('all-orders',"+JSON.stringify(createdId)+")");
    await clickVisible(page,'.oi-drawer [data-oi-action=edit]');
    await until(()=>page.evaluate('!!document.querySelector("#modal-form [name=notes]")'),120);
    await page.evaluate('document.querySelector("#modal-form").elements.notes.value="Updated synthetic note"');
    await clickVisible(page,'.modal-actions [type=submit]');
    await until(()=>page.evaluate('!document.querySelector(".modal-backdrop[data-oi-editor]")&&integrationSaveState().edits.length===1'),120);
    saveReport=await page.evaluate('integrationSaveState()');
    assert.equal(saveReport.attempts.length,1);assert.equal(saveReport.edits[0].revision,1);
    assert.equal(saveReport.records[0].revision,2);assert.equal(saveReport.records[0].notes,'Updated synthetic note');
    assert.equal(saveReport.records[0].vat_exclusive_amount,'100.00');
    // Commit then drop the fixture response, navigate and reopen while in flight.
    await page.evaluate("integrationView('dashboard')");
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('!!document.querySelector("#modal-form [name=poNumber]")'),120);
    assert.equal(await page.evaluate('integrationFillNative("LOST-CREATE");integrationHoldCreate(true);true'),true);
    await clickVisible(page,'.modal-actions [type=submit]');
    await until(()=>page.evaluate('integrationSaveState().attempts.length===2&&integrationSaveState().records.length===2'),120);
    await page.evaluate("integrationView('workflow')");
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('!!document.querySelector("#modal-form [name=poNumber]")'),120);
    await page.evaluate('integrationReleaseCreate()');
    await until(()=>page.evaluate('integrationPendingDraft()?.poNumber==="LOST-CREATE"'),120);
    assert.equal(await page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")&&window.integrationError===null'),true);
    await clickVisible(page,'.modal-actions [data-dismiss]');
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('document.querySelector("#modal-form [name=poNumber]")?.value==="LOST-CREATE"'),120);
    await clickVisible(page,'.modal-actions [type=submit]');
    await until(()=>page.evaluate('!document.querySelector(".modal-backdrop[data-oi-editor]")&&integrationSaveState().attempts.length===3'),120);
    saveReport=await page.evaluate('integrationSaveState()');
    assert.equal(saveReport.records.length,2);
    assert.deepEqual(saveReport.attempts[1],saveReport.attempts[2],'retry preserves exact payload and idempotency key');
    // Acknowledged write + readback finishing after replacement, even same route.
    await page.evaluate("integrationView('dashboard')");
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('!!document.querySelector("#modal-form [name=poNumber]")'),120);
    assert.equal(await page.evaluate('integrationFillNative("ACK-CREATE");integrationHoldReadback();true'),true);
    await clickVisible(page,'.modal-actions [type=submit]');
    await until(()=>page.evaluate('integrationSaveState().attempts.length===4&&integrationSaveState().readbacks.length===4'),120);
    // Close and reopen at the same hash: its new view must never revive the old submitted call.
    await page.evaluate("integrationView('dashboard')");
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('!!document.querySelector("#modal-form [name=poNumber]")'),120);
    await page.evaluate('integrationReleaseReadback()');
    await until(()=>page.evaluate('integrationPendingDraft()?.poNumber==="ACK-CREATE"'),120);
    assert.equal(await page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")&&window.integrationError===null'),true);
    await clickVisible(page,'.modal-actions [data-dismiss]');
    await page.evaluate("integrationView('all-orders')");
    await clickVisible(page,'[data-oi-action=create]');
    await until(()=>page.evaluate('document.querySelector("#modal-form [name=poNumber]")?.value==="ACK-CREATE"'),120);
    await clickVisible(page,'.modal-actions [type=submit]');
    await until(()=>page.evaluate('!document.querySelector(".modal-backdrop[data-oi-editor]")&&integrationSaveState().readbacks.length===5'),120);
    saveReport=await page.evaluate('integrationSaveState()');
    assert.equal(saveReport.attempts.length,4);assert.equal(saveReport.records.length,3);
    assert.equal(saveReport.edits.length,1);assert.equal(saveReport.readbacks[3],saveReport.readbacks[4]);
    assert.equal(await page.evaluate('integrationPendingDraft()'),null);
    console.log('ORDER_INTAKE_CREATE_ROUTE_SAVE_PASS '+width+' '+theme+' '+JSON.stringify({creates:saveReport.records.length,attempts:saveReport.attempts.length,edits:saveReport.edits.length,readbacks:saveReport.readbacks.length}));
    // Real host row-action handlers and real modal lifecycle, with disposable record reads.
    for(const section of ['all-orders','search','dashboard']){
     await page.evaluate('integrationView('+JSON.stringify(section)+')');
     const origin=await page.evaluate('location.hash');
     if(section!=='search'){
      await page.evaluate("document.querySelector('.oi-table-scroll').scrollLeft=document.querySelector('.oi-table-scroll').scrollWidth");
      await clickVisible(page,'.oi-row-menu summary');
     }
     await clickVisible(page,'[data-oi-action=row-confirmation]');
     await until(()=>page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),120);
     const overlay=await page.evaluate(`(()=>{const m=document.querySelector('.modal-backdrop[data-oi-editor]'),r=m.querySelector('.modal').getBoundingClientRect();
      return {title:m.querySelector('h2').textContent,drawer:!!document.querySelector('.oi-drawer'),hash:location.hash,focus:m.contains(document.activeElement),hit:!!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.modal')};})()`);
     assert.deepEqual(overlay,{title:'Generate Confirmation',drawer:false,hash:origin,focus:true,hit:true});
     assert.equal(await page.evaluate('document.querySelector(".modal-actions [type=submit] svg")?.dataset.oiIcon'),'download');
     assert.equal(await page.evaluate('document.querySelector(".modal-close svg")?.dataset.oiIcon'),'x');
     // Notification inbox uses the same host modal with an explicitly hidden submit.
     // Exercise the actual icon-bearing control without changing application data.
     const hiddenControl=await page.evaluate(`(()=>{
      const button=document.querySelector('.modal-actions [type=submit]');
      button.hidden=true;
      const result={display:getComputedStyle(button).display,rects:button.getClientRects().length};
      button.hidden=false;
      return result;
     })()`);
     assert.deepEqual(hiddenControl,{display:'none',rects:0},'hidden modal submit must remain invisible');

     assert.equal(await page.evaluate(`(()=>{
      const backdrop=document.querySelector('.modal-backdrop[data-oi-editor]');
      backdrop.click();
      return backdrop.isConnected;
     })()`),true,'clicking the shared editor backdrop must not dismiss it');
     await clickVisible(page,'.modal-actions [data-dismiss]');
     assert.equal(await page.evaluate('location.hash'),origin);
     assert.equal(await page.evaluate("document.activeElement.matches('.oi-row-menu summary,[data-oi-action=row-confirmation]')"),true);
     assert.equal(await page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),false);
    }
    // Explicit details routes remain valid and the drawer is suspended only during a dialog.
    for(const action of ['confirmation','edit']){
     await page.evaluate("integrationView('all-orders','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')");
     await clickVisible(page,'.oi-drawer [data-oi-action='+action+']');
     const overlay=await page.evaluate(`(()=>{const m=document.querySelector('.modal-backdrop[data-oi-editor]'),d=document.querySelector('.oi-drawer'),b=document.querySelector('.oi-drawer-backdrop'),r=m.querySelector('.modal').getBoundingClientRect();
      return {drawer:getComputedStyle(d).display,backdrop:getComputedStyle(b).display,focus:m.contains(document.activeElement),hit:!!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('.modal')};})()`);
     assert.deepEqual(overlay,{drawer:'none',backdrop:'none',focus:true,hit:true});
     await page.evaluate('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
     assert.equal(await page.evaluate('getComputedStyle(document.querySelector(".oi-drawer")).display'), 'grid');
     assert.equal(await page.evaluate('document.activeElement.dataset.oiAction'),action);
    }
    // Historical Edit from the registry also opens without a drawer.
    await page.evaluate("integrationView('all-orders')");
    await page.evaluate(`(()=>{const button=document.querySelector('[data-oi-action=row-edit][data-oi-id="dddddddd-dddd-4ddd-8ddd-dddddddddddd"]');button.closest('.oi-row-menu')?.querySelector('summary')?.click();button.click();})()`);
    await until(()=>page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),120);
    assert.equal(await page.evaluate('!!document.querySelector(".oi-drawer")'),false);
    assert.equal(await page.evaluate('document.querySelector(".modal-actions [type=submit]").textContent'),'Save historical correction');
    await page.evaluate('document.querySelector(".modal-close").click()');
    // A stale asynchronous read must not open a dialog after navigation.
    await page.evaluate(`(()=>{integrationDelay();document.querySelector('[data-oi-action=row-confirmation]').click();integrationView('search');releaseDetail();})()`);
    await page.evaluate('new Promise(resolve=>setTimeout(resolve,20))');
    assert.equal(await page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),false);
    if(width===1440&&theme==='light'){
     // Actual confirmation submit uses the captured row even without a details route.
     await page.evaluate("integrationView('search')");
     await clickVisible(page,'[data-oi-action=row-confirmation]');
     await until(()=>page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),120);
     await page.evaluate(`(()=>{const form=document.querySelector('#modal-form');form.elements.description.value='Fixture service';form.elements.unitPrice.value='112';form.elements.payment.value='Fixture payment';form.elements.warranty.value='Fixture warranty';form.elements.signatory.selectedIndex=1;form.elements.currency.value='USD';form.elements.currency.dispatchEvent(new Event('change',{bubbles:true}));form.elements.confirmCurrency.checked=true;form.elements.confirmCurrency.dispatchEvent(new Event('change',{bubbles:true}));})()`);
     await page.evaluate('integrationRevision(2);document.querySelector("#modal-form").requestSubmit()');
     await until(()=>page.evaluate('window.integrationError?.includes("Order changed")'),120);
     assert.equal(await page.evaluate('window.integrationAudit'),null);
     await page.evaluate('integrationRevision(null);document.querySelector("#modal-form").requestSubmit()');
     await until(()=>page.evaluate('!!window.integrationDownload'),250);
     const result=await page.evaluate('({audit:window.integrationAudit,filename:window.integrationDownload,hash:location.hash,open:!!document.querySelector(".modal-backdrop[data-oi-editor]")})');
     assert.equal(result.audit.orderId,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
     assert.equal(result.audit.total,'112.00');assert.equal(result.audit.revision,1);
     assert.equal(result.audit.currency,'USD');assert.equal(result.audit.recordedCurrency,'PHP');assert.equal(result.audit.currencyCorrectionVerified,true);assert.equal(result.audit.vatExclusiveAmount,'100.00');assert.equal(result.audit.vatAmount,'12.00');
     assert.match(result.audit.sha256,/^[0-9a-f]{64}$/);assert.equal(result.filename,'PO-Confirmation-FIXTURE-001.pdf');
     assert.equal(result.hash,'#/order-intake/search');assert.equal(result.open,false);
     console.log('ORDER_INTAKE_CONFIRMATION_SUBMIT_PASS: stale revision rejected, real PDF bytes generated, fixture audit acknowledged, originating route preserved');
     // Reopen the actual drawer; generated confirmation and original client PO remain separate.
     await page.evaluate("integrationView('all-orders','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')");
     assert.equal(await page.evaluate('document.querySelectorAll("[data-oi-action=document-download]").length'),1);
     await until(()=>page.evaluate('!!document.querySelector("#oi-discussion-comment")&&document.querySelector(".oi-discussion-empty")!==null'),180);
     await page.evaluate(`(()=>{const input=document.querySelector('#oi-discussion-comment');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'PO discussion draft survives attachment upload');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
     await page.evaluate('document.querySelector("[data-oi-action=client-po-upload]").click()');
     await page.evaluate(`(()=>{const files=new DataTransfer();files.items.add(new File(['%PDF-1.4\\noriginal\\n%%EOF'],'customer-po.pdf',{type:'application/pdf'}));document.querySelector('input[type=file]').files=files.files;document.querySelector('#modal-form').requestSubmit();})()`);
     await until(()=>page.evaluate('document.querySelectorAll("[data-oi-action=document-download]").length===2'),120);
     await until(()=>page.evaluate('document.querySelector("#oi-discussion-comment")?.value==="PO discussion draft survives attachment upload"'),180);
     await page.evaluate('document.querySelector(".oi-discussion-thread form").requestSubmit()');
     await until(()=>page.evaluate('document.querySelector(".oi-discussion-history")?.textContent.includes("PO discussion draft survives attachment upload")'),180);
     await page.evaluate("integrationView('all-orders','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')");
     await page.evaluate('([...document.querySelectorAll("[data-oi-action=document-download]")].find(button=>button.parentElement.textContent.includes("customer-po.pdf"))).click()');
     await until(()=>page.evaluate('window.integrationDownload==="customer-po.pdf"'),120);
     await until(()=>page.evaluate('document.querySelector(".oi-discussion-history")?.textContent.includes("PO discussion draft survives attachment upload")'),180);
     await page.evaluate("integrationView('all-orders','cccccccc-cccc-4ccc-8ccc-cccccccccccc')");
     await until(()=>page.evaluate('!!document.querySelector(".oi-discussion-empty")'),180);
     assert.equal(await page.evaluate('document.querySelectorAll("[data-oi-action=document-download]").length'),0);
     console.log('ORDER_INTAKE_DOCUMENT_DISCUSSION_FIXTURE_PASS: separate upload, draft preserved through attachment refresh, post, reopened history, original PDF download, distinct PO isolation');

    }
    // Historical VAT defaults and active currency control, using the actual host modal.
    await page.evaluate("integrationView('all-orders')");
    await page.evaluate(`(()=>{const b=document.querySelector('[data-oi-action=row-confirmation][data-oi-id="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"]');b.click();})()`);
    await until(()=>page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),120);
    const parity=await page.evaluate(`(()=>{const f=document.querySelector('#modal-form');return {currencyEnabled:!f.elements.currency.disabled,options:[...f.elements.currency.options].filter(o=>o.value).length,entityReadonly:f.elements.issuingEntity.readOnly,entityDropdown:!!f.elements.entity,drawer:!!document.querySelector('.oi-drawer')};})()`);
    assert.deepEqual(parity,{currencyEnabled:true,options:8,entityReadonly:true,entityDropdown:false,drawer:false});
    await page.evaluate(`(()=>{const f=document.querySelector('#modal-form');f.elements.currency.value='PHP';f.elements.currency.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    assert.equal(await page.evaluate('document.querySelector("[data-oi-vat-exclusive]").textContent'),'₱8,927.68');
    assert.equal(await page.evaluate('document.querySelector("#modal-form").elements.vatRate.value'),'12');
    const zero=await page.evaluate(`(()=>{const f=document.querySelector('#modal-form');f.elements.vatRate.value='0';f.elements.vatRate.dispatchEvent(new Event('input',{bubbles:true}));return {rate:f.elements.vatRate.value,classification:f.elements.vatClassification.value,exclusive:document.querySelector('[data-oi-vat-exclusive]').textContent};})()`);
    assert.deepEqual(zero,{rate:'0',classification:'',exclusive:'₱9,999.00'});
    await page.evaluate('document.querySelector(".modal-close").click()');
    await page.evaluate("integrationView('search')");
    await clickVisible(page,'[data-oi-action=row-confirmation]');
    await until(()=>page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),120);
    const changed=await page.evaluate(`(()=>{const f=document.querySelector('#modal-form');f.elements.currency.value='USD';f.elements.currency.dispatchEvent(new Event('change',{bubbles:true}));const before=document.querySelector('[data-oi-vat-exclusive]').textContent;f.elements.confirmCurrency.checked=true;f.elements.confirmCurrency.dispatchEvent(new Event('change',{bubbles:true}));const after=document.querySelector('[data-oi-vat-exclusive]').textContent;f.elements.currency.value='EUR';f.elements.currency.dispatchEvent(new Event('change',{bubbles:true}));return {before,after,reset:!f.elements.confirmCurrency.checked,selected:f.elements.currency.value};})()`);
    assert.deepEqual(changed,{before:'Verify currency',after:'US$100.00',reset:true,selected:'EUR'});
    await page.evaluate('document.querySelector(".modal-close").click()');
    console.log('ORDER_INTAKE_FINANCIAL_PARITY_PASS '+width+' '+theme);
    console.log('ORDER_INTAKE_ACTION_LIFECYCLE_PASS '+width+' '+theme);
    await page.evaluate("integrationView('all-orders')");
    for(const kind of ['editor','confirmation','historical']){
     await page.evaluate('showDialog('+JSON.stringify(kind)+')');
     const report=await page.evaluate(`(()=>{
      const modal=document.querySelector('.oi-editor-modal'),rect=modal.getBoundingClientRect(),form=modal.querySelector('form');
      if(document.querySelector('[data-oi-preview]')){
       form.elements.procurementExpenses.value='10';form.elements.procurementExpenses.dispatchEvent(new Event('input',{bubbles:true}));
      }else if(document.querySelector('[data-oi-subtotal]')){
       form.elements.unitPrice.value='56';form.elements.quantity.value='2';form.elements.itemDeliveryDate.value='2026-12-03';form.elements.signatoryTitle.value='Fixture title';form.elements.unitPrice.dispatchEvent(new Event('input',{bubbles:true}));
      }
      return {left:rect.left,right:rect.right,viewport:innerWidth,
       preview:document.querySelector('[data-oi-preview]')?.textContent,
       subtotal:document.querySelector('[data-oi-subtotal]')?.textContent,
       confirmation:document.querySelector('[data-oi-subtotal]')?window.readFixtureConfirmation(form):null};
     })()`);
     assert.ok(report.left>=-1&&report.right<=report.viewport+1,kind+' modal bounds '+JSON.stringify(report));
     if(kind==='editor')assert.match(report.preview,/Gross ProfitPHP 90.00/);
     else if(kind==='confirmation'){assert.equal(report.subtotal,'PHP 112.00');assert.equal(report.confirmation.deliveryDate,'2026-12-01');assert.equal(report.confirmation.items[0].deliveryDate,'2026-12-03');assert.equal(report.confirmation.vatClassification,'VATable');assert.equal(report.confirmation.signatoryTitle,'Fixture title');}
     if(kind==='historical'){
      const saved=await page.evaluate(`(async()=>{const form=document.querySelector('.oi-editor-modal form');
       if(form.elements.currency.value!==''||form.elements.po_amount.value!=='9999')throw Error('Historical source values not rendered');
       form.elements.currency.value='USD';form.elements.confirmFinancialCorrection.checked=true;
       return window.saveHistoricalFixture(form);})()`);
      assert.equal(saved.currency,'USD');assert.equal(saved.po_amount,'9999');assert.equal(saved.revision,2);
     }
     console.log('ORDER_INTAKE_DIALOG_PASS '+width+' '+theme+' '+kind+' '+JSON.stringify(report));
    }
   }
  }
  console.log('ORDER_INTAKE_BROWSER_PASS: 30 view and 18 dialog combinations; action lifecycle in six viewport/theme combinations');

  // Genuine React host and 909-record registry acceptance.
  for(const width of [1440,768,390]){
   await page.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
   for(const theme of ['light','dark']){
    await page.evaluate('document.documentElement.setAttribute("data-aps-monday-theme",'+JSON.stringify(theme)+')');
    let result=await page.evaluate("integrationReactView('dashboard')");
    assert.deepEqual({ready:result.ready,mounted:result.mounted,root:result.root},{ready:true,mounted:true,root:'true'});
    const dashboardReport=await page.evaluate(`(()=>({
     width:document.querySelector('.oi-app').getBoundingClientRect().width,
     right:document.querySelector('.oi-app').getBoundingClientRect().right,
     viewport:document.documentElement.clientWidth,
     metrics:document.querySelectorAll('[data-oi-react-dashboard] .oi-metric-card').length,
     total:document.querySelector('[data-oi-react-dashboard] .oi-metric-card strong')?.textContent,
     rows:document.querySelectorAll('[data-oi-react-dashboard] .oi-orders-table tbody tr').length,
     phases:document.querySelectorAll('[data-oi-react-dashboard] .oi-pipeline-phase').length,
     currencies:document.querySelectorAll('[data-oi-react-dashboard] .oi-finance-table tbody tr').length,
     nativeFilters:!!document.querySelector('.oi-view-filters form'),
     reactRoot:!!document.querySelector('[data-oi-react-root]')
    }))()`);
    assert.ok(dashboardReport.width>0&&dashboardReport.right<=dashboardReport.viewport+1,'React dashboard viewport '+JSON.stringify(dashboardReport));
    assert.equal(dashboardReport.metrics,4);assert.equal(dashboardReport.total,'909');
    assert.equal(dashboardReport.rows,10);assert.ok(dashboardReport.phases>=6);
    assert.ok(dashboardReport.currencies>=8);assert.equal(dashboardReport.nativeFilters,true);
    const drillFilters={year:'2026',company:'WASS',q:'FIXTURE-001',from:'2026-11-24',to:'2026-11-24'};
    result=await page.evaluate("integrationReactView('dashboard',0,"+JSON.stringify(drillFilters)+")");
    assert.equal(result.mounted,true);assert.equal(result.filtered,1);
    const drillHrefs=await page.evaluate(`[
     document.querySelector('[data-oi-react-dashboard] .oi-recent-orders header a')?.getAttribute('href'),
     document.querySelector('[data-oi-react-dashboard] .oi-pipeline header a')?.getAttribute('href')
    ]`);
    for(const [index,section] of ['all-orders','workflow'].entries()){
     const [path,query]=drillHrefs[index].split('?');
     assert.equal(path,'#/order-intake/'+section);
     const destinationFilters=Object.fromEntries(new URLSearchParams(query));
     assert.deepEqual(destinationFilters,drillFilters);
     await page.evaluate('integrationReactView('+JSON.stringify(section)+',0,'+JSON.stringify(destinationFilters)+')');
     assert.match(await page.evaluate("document.querySelector('.oi-count').textContent"),/1 matching of 909 loaded orders/);
    }
    result=await page.evaluate("integrationReactView('all-orders',0)");
    assert.equal(result.mounted,true);assert.equal(result.visible,50);
    const registryReport=await page.evaluate(`(()=>({
     rows:document.querySelectorAll('[data-oi-react-row]').length,
     selected:document.querySelector('[data-oi-select]')?.checked,
     actions:document.querySelectorAll('[data-oi-action=row-confirmation]').length,
     edit:document.querySelectorAll('[data-oi-action=row-edit]').length,
     columns:document.querySelectorAll('.oi-orders-table thead th').length,
     filters:!!document.querySelector('.oi-view-filters form')
    }))()`);
    assert.equal(registryReport.rows,50);assert.equal(registryReport.selected,true);
    assert.ok(registryReport.actions>=50);assert.ok(registryReport.edit>=49);
    assert.equal(registryReport.columns,13);assert.equal(registryReport.filters,true);
    const commercial=await page.evaluate(`(()=>({
     decimal:document.querySelector('[data-oi-react-row="33333333-3333-4333-8333-000000000003"] .oi-amount-cell strong')?.textContent.trim(),
     zero:document.querySelector('[data-oi-react-row="33333333-3333-4333-8333-000000000031"] .oi-amount-cell strong')?.textContent.trim(),
     missing:document.querySelector('[data-oi-react-row="33333333-3333-4333-8333-000000000002"] .oi-amount-cell strong')?.textContent.trim()
    }))()`);
    assert.deepEqual(commercial,{decimal:'$ 123.456789',zero:'SGD 0.00',missing:'—'});
    console.log('ORDER_INTAKE_REACT_COMMERCIAL_PARITY_PASS '+JSON.stringify(commercial));
    result=await page.evaluate("integrationReactView('search',0)");
    assert.equal(result.mounted,true);assert.equal(result.visible,25);
    assert.equal(await page.evaluate("document.querySelectorAll('[data-oi-react-row]').length"),25);
    assert.equal(await page.evaluate("document.querySelectorAll('.oi-orders-table thead th').length"),8);
    result=await page.evaluate("integrationReactView('archived',0)");
    assert.equal(result.mounted,true);assert.equal(result.visible,25);
    assert.equal(await page.evaluate("document.querySelectorAll('[data-oi-react-row]').length"),25);
    console.log('ORDER_INTAKE_REACT_VIEW_PASS '+width+' '+theme+' '+JSON.stringify({dashboard:dashboardReport,registry:registryReport}));
    if(width===1440&&theme==='light'){
     const ids=[];
     for(let pageIndex=0;pageIndex<19;pageIndex++){
      result=await page.evaluate("integrationReactView('all-orders',"+pageIndex+")");
      assert.equal(result.mounted,true);assert.equal(result.visible,pageIndex===18?9:50);
      const pageIds=await page.evaluate("Array.from(document.querySelectorAll('[data-oi-react-row]'),row=>row.dataset.oiReactRow)");
      ids.push(...pageIds);
     }
     assert.equal(ids.length,909);assert.equal(new Set(ids).size,909);
     result=await page.evaluate("integrationReactView('all-orders',0)");
     await page.evaluate("document.querySelector('.oi-row-menu summary').click()");
     await page.evaluate("document.querySelector('[data-oi-action=row-confirmation]').click()");
     await until(()=>page.evaluate('!!document.querySelector(".modal-backdrop[data-oi-editor]")'),120);
     const reactAction=await page.evaluate(`({
      title:document.querySelector('.modal-backdrop[data-oi-editor] h2')?.textContent,
      drawer:!!document.querySelector('.oi-drawer'),
      hash:location.hash,
      focused:document.querySelector('.modal-backdrop[data-oi-editor]')?.contains(document.activeElement)
     })`);
     assert.deepEqual(reactAction,{title:'Generate Confirmation',drawer:false,hash:'#/order-intake/all-orders',focused:true});
     await page.evaluate('document.querySelector(".modal-close").click()');
     console.log('ORDER_INTAKE_REACT_909_IDENTITY_PASS: 19 pages, 909 unique IDs, 50/25 page sizes and delegated confirmation action');
    }
   }
  }
  // Test classified VAT controls and calculated expenses in the actual renderers at three breakpoints.
  for(const [width,height] of [[1440,900],[834,720],[390,844]]){
   await page.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
   await page.evaluate("window.showLinkedFinancialFixture()");
   const financial=await page.evaluate("(()=>({value:document.querySelector('[data-oi-linked-expense-value]').textContent,source:document.querySelector('[data-oi-linked-expense-status]').textContent,contained:document.documentElement.scrollWidth<=innerWidth+1}))()");
   assert.equal(financial.value,'₱ 1,234.56');assert.match(financial.source,/2 active linked request/);assert.ok(financial.contained);
   await page.evaluate('showDocumentTraceFixture()');
   const trace=await page.evaluate(`(()=>{
    const sections=[...document.querySelectorAll('.oi-drawer-section')];
    const panel=sections.find(node=>node.querySelector('h3')?.textContent.includes('Document traceability'));
    const attachments=sections.find(node=>node.querySelector('h3')?.textContent.includes('Client PO attachments'));
    return {text:panel?.textContent,attachmentText:attachments?.textContent,
     contained:[panel,attachments].every(node=>node?.getBoundingClientRect().right<=innerWidth+1),
     historicalLinks:panel?.querySelectorAll('a,button').length,
     externalLinks:attachments?.querySelectorAll('a').length,
     downloads:attachments?.querySelectorAll('[data-oi-action=document-download]').length,
     uploads:attachments?.querySelectorAll('[data-oi-action=client-po-upload]').length};
   })()`);
   assert.match(trace.text,/Historical client PO reference/);
   assert.match(trace.text,/Audit only · file not stored/);
   assert.match(trace.attachmentText,/Fixture client PO.pdf · Stored file · 100 bytes/);
   assert.doesNotMatch(trace.text+trace.attachmentText,/example.test|legacy-ref/);
   assert.equal(trace.contained,true);
   assert.equal(trace.historicalLinks,0);
   assert.equal(trace.externalLinks,0);
   assert.equal(trace.downloads,1);
   assert.equal(trace.uploads,1);
   const exempt=await page.evaluate("showConfirmationVatFixture('VAT-exempt')");
   assert.deepEqual(exempt,{value:'VAT-exempt',disabled:true,submitted:false});
   const zeroRated=await page.evaluate("showConfirmationVatFixture('Zero-rated')");
   assert.deepEqual(zeroRated,{value:'Zero-rated',disabled:true,submitted:false});
   const unclassified=await page.evaluate("showConfirmationVatFixture(null)");
   assert.deepEqual(unclassified,{value:'',disabled:false,submitted:true});
   await page.evaluate("window.showClassifiedEditorFixture()");
   const result=await page.evaluate("(()=>{const form=document.querySelector('#classified-vat-fixture form'),v=form.elements.namedItem('vatClassification'),r=form.elements.namedItem('vatRate');if(!v||!r)throw Error('Classified VAT controls missing from dedicated fixture');v.value='Zero-rated';v.dispatchEvent(new Event('change',{bubbles:true}));const zero=r.value==='0'&&r.readOnly;v.value='VAT-exempt';v.dispatchEvent(new Event('change',{bubbles:true}));const exempt=r.value==='0'&&r.readOnly;v.value='VATable';v.dispatchEvent(new Event('change',{bubbles:true}));return {zero,exempt,standard:r.value==='12'&&!r.readOnly,contained:document.documentElement.scrollWidth<=innerWidth+1};})()");
   assert.deepEqual(result,{zero:true,exempt:true,standard:true,contained:true});
   await page.evaluate("document.querySelector('#classified-vat-fixture')?.remove()");
  }
  console.log('ORDER_INTAKE_REACT_BROWSER_PASS: dashboard and registry at desktop, tablet and mobile in light and dark themes');

 }finally{
  page?.close();if(browser){const exited=new Promise(done=>browser.once('exit',done));
   browser.kill('SIGTERM');await Promise.race([exited,sleep(1500)]);}
  await new Promise(done=>server.close(done));
  try{rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100})}catch{}
 }
}
run().catch(error=>{console.error('ORDER_INTAKE_BROWSER_FAILED:',error.stack);
 process.exitCode=error.code==='CHROME_STARTUP_TIMEOUT'?75:1;});
