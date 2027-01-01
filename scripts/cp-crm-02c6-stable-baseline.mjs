/** Full CRM entry, production-shaped synthetic Board and real browser layout. No live credentials or network. */
import assert from 'node:assert/strict';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {cpus} from 'node:os';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
const origin='http://localhost', root=process.cwd(), id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0');
const narrowFixture=process.env.NARROW_QUALIFY==='1';
const TOTAL=Number(process.env.TOTAL||138),FIRST=TOTAL-8,MOUNTED=Math.min(FIRST,48)+8;
const actor=id(1),boardId=id(2),email='perf-fixture@example.invalid',stamp='2026-12-29T10:00:00Z';
const board={id:boardId,workspace_id:workspaceId,name:'Synthetic populated Board',status:'active',archived_at:null,trashed_at:null,updated_at:stamp,item_count:TOTAL};
const groups=[{id:id(3),board_id:boardId,title:'Synthetic group A',position:0},{id:id(4),board_id:boardId,title:'Synthetic group B',position:1}];
const columns=Array.from({length:12},(_,i)=>({id:id(10+i),board_id:boardId,name:'Field '+i,data_type:narrowFixture&&i===11?'status':i<8?'text':'number',column_key:'custom:field-'+i,position:i,system_key:null,visible:true,config:{}}));
const items=Array.from({length:TOTAL},(_,i)=>({id:id(100+i),board_id:boardId,group_id:groups[i<FIRST?0:1].id,title:'Synthetic item '+i,position:i+1,archived_at:null,created_at:stamp,updated_at:stamp,status:'not_started'}));
const values=items.flatMap((item,i)=>columns.filter((c,j)=>(i+j)%12<5).map((column,j)=>({item_id:item.id,column_id:column.id,value:column.data_type==='number'?i+j:'Fixture text '+i+'-'+j})));
const catalog=[board,...Array.from({length:260},(_,i)=>({...board,id:id(1000+i),name:'Synthetic board '+i,item_count:0}))];
const pageData={items,values,has_more:false,next_cursor:null,counts:{total_count:TOTAL,active_count:TOTAL,archived_count:0,groups:groups.map((g,i)=>({group_id:g.id,total_count:i===0?FIRST:8,active_count:i===0?FIRST:8,archived_count:0}))}};
const source=await readFile(process.env.PERF_APP_SOURCE||'frontend/app.js','utf8');
const assetMap=new Map();
async function preload(dir){for(const ent of await readdir(dir,{withFileTypes:true})){const p=resolve(dir,ent.name);if(ent.isDirectory()) await preload(p);else if(ent.isFile()) assetMap.set(p,await readFile(p));}}
await preload(resolve(root,'frontend'));await preload(resolve(root,'third_party'));assetMap.set(resolve(root,'index.html'),await readFile(resolve(root,'index.html')));
const cpuSnapshot=()=>cpus().map(c=>c.times); const cpuBefore=cpuSnapshot();
// Instrument only the full render and the signed preference completion in
// this isolated HTTP fixture; production sources are unchanged.
function instrument(s){
 const invalidation='onStatus:updatePlatformSyncIndicator,onInvalidate:async event=>{';
 assert.equal(s.split(invalidation).length,2);s=s.replace(invalidation,invalidation+"(globalThis.__syncEvents??=[]).push({at:Date.now(),reason:event.reason,boardIds:event.boardIds});");
 if(process.env.PROVENANCE==='1'){
  const tap=(marker,label)=>{assert.equal(s.split(marker).length,2);s=s.replace(marker,marker+"(globalThis.__requestProvenance??=[]).push({at:Date.now(),name:"+JSON.stringify(label)+",stack:new Error().stack?.split('\\n').slice(1,5),view:state.view,boardId:state.boardId,query:state.boardItemSearch});");};
  tap('function mountBoardTable(){','mountBoardTable');
  tap('async function loadSharedWidths(){','loadSharedWidths');
  tap('async function syncStatusIndicators(){','syncStatusIndicators');
 }
 if(process.env.NARROW_QUALIFY==='1'||process.env.NARROW_TIMING==='1'){
  const tap=(a,b)=>{assert.equal(s.split(a).length,2,a);s=s.replace(a,b);};
  if(process.env.PERF_APP_SOURCE){
   const mark='snapshot.groupMarkup.set(id,fresh);snapshot.filterMarkup={args:filterArgs,markup:filterMarkup};';
   tap(mark,mark+"(globalThis.__qaNarrowCommits??=[]).push({groupId:id,count:newIds.length,virtual,query:state.boardItemSearch,route:location.hash});");
  }
  if(process.env.NARROW_QUALIFY==='1'){
   const start=s.indexOf('function scheduleBoardSearchProjection('),end=s.indexOf("root.addEventListener('compositionend'",start);
   let b=s.slice(start,end);
   const once=(a,c)=>{assert.equal(b.split(a).length,2,a);b=b.replace(a,c);};
   const record=(kind)=>"(globalThis.__qaNarrowEvents??=[]).push({kind:"+JSON.stringify(kind)+",at:performance.now(),query:input.value,route:location.hash,inline:!!state.inlineCell,activeTag:document.activeElement?.tagName,activeId:document.activeElement?.id,menuOpen:!!root.querySelector('[data-board-live-content] details[open].mb123-group-menu')});";
   once('boardSearchProjectionTimer=setTimeout(()=>{',record('schedule')+'boardSearchProjectionTimer=setTimeout(()=>{'+record('fire'));
   once('auth.userId!==scope.actor||state.context?.user_id!==scope.actor||routeSerial!==scope.route)return;', 'auth.userId!==scope.actor||state.context?.user_id!==scope.actor||routeSerial!==scope.route){'+record('scope-reject')+'return;}');
   once('deferVisibleBoardContent();return;',record('defer')+'deferVisibleBoardContent();return;');
   s=s.slice(0,start)+b+s.slice(end);
  }
 }
 if(process.env.ROW_REUSE_CANDIDATE==='1'&&(process.env.NARROW_QUALIFY==='1'||process.env.NARROW_TIMING==='1')){
  const begin=s.indexOf('function prepareEquivalentNarrowingRows('),end=s.indexOf('function prepareOneOrdinaryNarrowing(',begin);
  assert.ok(begin>=0&&end>begin);let b=s.slice(begin,end);
  const once=(a,c)=>{assert.equal(b.split(a).length,2,a);b=b.replace(a,c);};
  if(process.env.NARROW_QUALIFY==='1'){
   const explain=`function qaRowMismatch(live,canonical){
    const clean=xs=>[...xs].map(x=>[x.name,x.namespaceURI,x.value]).sort((a,b)=>a[0].localeCompare(b[0]));
    const diff=(a,b,path,root=false)=>{
     if(!a||!b||a.nodeType!==b.nodeType||a.nodeName!==b.nodeName||a.namespaceURI!==b.namespaceURI)return {path,kind:'node',live:a?.nodeName,canonical:b?.nodeName};
     if(a.nodeType!==1)return a.nodeValue===b.nodeValue?null:{path,kind:'text',live:String(a.nodeValue).slice(0,120),canonical:String(b.nodeValue).slice(0,120)};
     const attrs=x=>clean(x.attributes).filter(v=>!root||v[0]!=='aria-rowindex'),x=attrs(a),y=attrs(b);
     if(JSON.stringify(x)!==JSON.stringify(y)){const names=[...new Set([...x,...y].map(v=>v[0]))];const name=names.find(k=>JSON.stringify(x.find(v=>v[0]===k))!==JSON.stringify(y.find(v=>v[0]===k)));return {path,kind:'attribute',name,live:x.find(v=>v[0]===name),canonical:y.find(v=>v[0]===name)};}
     if(a.childNodes.length!==b.childNodes.length)return {path,kind:'child-count',live:a.childNodes.length,canonical:b.childNodes.length};
     for(let i=0;i<a.childNodes.length;i++){const d=diff(a.childNodes[i],b.childNodes[i],path+'/'+a.childNodes[i].nodeName+'['+i+']');if(d)return d;}
     return null;
    };
    const d=diff(live,canonical,'TR',true);if(d)return d;
    const draft='[data-inline-cell-form],form,[contenteditable="true"],textarea,select,input:not([type="checkbox"])';
    if(live.querySelector(draft)||canonical.querySelector(draft))return {kind:'draft-widget'};
    if(live.hasAttribute('is')||canonical.hasAttribute('is')||[...live.querySelectorAll('*')].some(n=>n.hasAttribute('is')||n.namespaceURI==='http://www.w3.org/1999/xhtml'&&n.localName.includes('-')))return {kind:'custom-widget'};
    const a=[...live.querySelectorAll('button,input,option')],b=[...canonical.querySelectorAll('button,input,option')];
    if(a.length!==b.length)return {kind:'control-count',live:a.length,canonical:b.length};
    for(let i=0;i<a.length;i++)for(const key of ['checked','indeterminate','value','disabled','readOnly','selected'])if(a[i][key]!==b[i][key])return {kind:'control-property',index:i,key,live:a[i][key],canonical:b[i][key]};
    return {kind:'other-strict-equivalence',connected:live.isConnected};
   }\n`;
   const line='  const keep=existing&&sameNarrowingRow(existing,row);';
   once(line,line+"(globalThis.__qaRowComparisons??=[]).push({query:state.boardItemSearch,id,existing:!!existing,keep:!!keep,mismatch:existing&&!keep?qaRowMismatch(existing,row):null});");
   const reject=(a,reason)=>once(a,a.replace('return null;',"{(globalThis.__qaRowPlanRejects??=[]).push({query:state.boardItemSearch,reason:"+JSON.stringify(reason)+"});return null;}"));
   reject("oldBody.nodeName!==nextBody.nodeName||!sameNarrowingAttributes(oldBody,nextBody))return null;",'body-ownership-or-attributes');
   reject("if(oldIndex.size!==oldIds.length||target.length!==newIds.length||new Set(newIds).size!==newIds.length)return null;",'source/target-shape');
   reject("if((i!==0&&i!==former.length-1)||row.hasAttribute('data-bulk-row'))return null;",'virtual-spacer-shape');
   reject("row.getAttribute('aria-rowindex')!==String(index+2)||live.has(id))return null;",'live-order/ARIA');
   reject("if(!Number.isInteger(ordinal)||ordinal<=nextPrevious)return null;",'target-ordered-subset');
   reject("if(!row.matches('tr[data-bulk-row]')||row.dataset.bulkRow!==id||row.getAttribute('aria-rowindex')!==index)return null;",'target-row/ARIA');
   reject("if(!retained.size)return null;",'no-exact-equivalent-rows');
   reject("if([...retained].some((row,i)=>row!==retainedOrder[i]))return null;",'retained-order');
   b=explain+b;
  }
  once('  flush(null);\n  return true;',"  flush(null);(globalThis.__qaRowReuseCommits??=[]).push({query:state.boardItemSearch,retained:[...retained].map(r=>r.dataset.bulkRow),removed:removed.map(r=>r.dataset.bulkRow||'virtual-spacer'),inserted:steps.filter(x=>!x.retained).map(x=>x.node.dataset.bulkRow),target:[...newIds]});\n  return true;");
  s=s.slice(0,begin)+b+s.slice(end);
 }
 if(process.env.HEADING_CANDIDATE==='1'){
  const start=s.indexOf('function prepareOrdinaryNarrowingHeading('),end=s.indexOf('function prepareOneOrdinaryNarrowing(',start);
  assert.ok(start>=0&&end>start);let b=s.slice(start,end);
  const once=(a,c)=>{assert.equal(b.split(a).length,2,a);b=b.replace(a,c);};
  const diagnostic=`const qaHeadingDiff=(a,b,path='root')=>{
   if(!a||!b||a.nodeType!==b.nodeType||a.nodeName!==b.nodeName)return {path,kind:'node',live:a?.nodeName,canonical:b?.nodeName};
   if(a.nodeType!==1)return a.nodeValue===b.nodeValue?null:{path,kind:'text',live:a.nodeValue,canonical:b.nodeValue};
   const keys=[...new Set([...a.attributes,...b.attributes].map(x=>x.name))];
   for(const k of keys)if(a.getAttribute(k)!==b.getAttribute(k))return {path,kind:'attr',name:k,live:a.getAttribute(k),canonical:b.getAttribute(k)};
   if(a.childNodes.length!==b.childNodes.length)return {path,kind:'child-count',live:a.childNodes.length,canonical:b.childNodes.length};
   for(let i=0;i<a.childNodes.length;i++){const d=qaHeadingDiff(a.childNodes[i],b.childNodes[i],path+'/'+a.childNodes[i].nodeName+'['+i+']');if(d)return d;}return null;
  };const qaReject=(reason,detail=null)=>(globalThis.__qaHeadingRejects??=[]).push({query:state.boardItemSearch,reason,detail});`;
  once(' const parts=node=>{',diagnostic+'\n const parts=node=>{');
  once('if(!a||!b||!l||!live.isConnected||a.count.nodeValue!==l.count.nodeValue||a.label.nodeValue!==l.label.nodeValue)return null;', "if(!a||!b||!l||!live.isConnected||a.count.nodeValue!==l.count.nodeValue||a.label.nodeValue!==l.label.nodeValue){qaReject('parts-or-current-text',{old:!!a,next:!!b,live:!!l,connected:live.isConnected,oldCount:a?.count.nodeValue,liveCount:l?.count.nodeValue,oldLabel:a?.label.nodeValue,liveLabel:l?.label.nodeValue});return null;}");
  once('if(!changed.isEqualNode(nextNative))return null;', "if(!changed.isEqualNode(nextNative)){qaReject('native-other-difference',qaHeadingDiff(changed,nextNative));return null;}");
  once("list.getAttribute('role')!=='menu'||list.getAttribute('aria-labelledby')!==trigger.id)return false;", "list.getAttribute('role')!=='menu'||list.getAttribute('aria-labelledby')!==trigger.id){qaReject('enhancement-shell',{menu:menu.outerHTML.slice(0,700),trigger:trigger.outerHTML,list:[...list.attributes].map(x=>[x.name,x.value])});return false;}");
  once('if(liveButtons.length!==canonicalButtons.length)return false;', "if(liveButtons.length!==canonicalButtons.length){qaReject('menu-button-count',{live:liveButtons.length,expected:canonicalButtons.length});return false;}");
  once("button.disabled!==original.disabled||button.getAttribute('aria-disabled')!==original.getAttribute('aria-disabled'))return false;", "button.disabled!==original.disabled||button.getAttribute('aria-disabled')!==original.getAttribute('aria-disabled')){qaReject('menu-button-enhancement',{live:button.outerHTML,canonical:original.outerHTML});return false;}");
  once("l.count.nodeValue!==a.count.nodeValue||l.label.nodeValue!==a.label.nodeValue)return false;", "l.count.nodeValue!==a.count.nodeValue||l.label.nodeValue!==a.label.nodeValue){qaReject('live-text-or-identity',{connected:live.isConnected,countConnected:l.count.isConnected,labelConnected:l.label.isConnected,count:l.count.nodeValue,oldCount:a.count.nodeValue,label:l.label.nodeValue,oldLabel:a.label.nodeValue,countIdentity:parts(live)?.count===l.count,labelIdentity:parts(live)?.label===l.label});return false;}");
  once("if(real.length!==expected.length||real.some((el,i)=>['value','checked','disabled','readOnly','selected','indeterminate'].some(key=>el[key]!==expected[i][key])))return false;", "if(real.length!==expected.length||real.some((el,i)=>['value','checked','disabled','readOnly','selected','indeterminate'].some(key=>el[key]!==expected[i][key]))){const keys=['value','checked','disabled','readOnly','selected','indeterminate'],i=real.findIndex((el,i)=>!expected[i]||keys.some(key=>el[key]!==expected[i][key])),key=i<0?null:keys.find(key=>real[i][key]!==expected[i]?.[key]);qaReject('mutable-control',{liveLength:real.length,expectedLength:expected.length,index:i,key,live:i<0?null:real[i][key],canonical:i<0?null:expected[i]?.[key]});return false;}");
  once('return stripEnhancement(clone)&&clone.isEqualNode(oldNative);', "if(!stripEnhancement(clone))return false;if(!clone.isEqualNode(oldNative)){qaReject('live-canonical-difference',qaHeadingDiff(clone,oldNative));return false;}return true;");
  once('if(!current())return null;', "if(!current()){qaReject('current-check');return null;}");
  once('if(l.label.nodeValue!==b.label.nodeValue)l.label.nodeValue=b.label.nodeValue;', "if(l.label.nodeValue!==b.label.nodeValue)l.label.nodeValue=b.label.nodeValue;(globalThis.__qaHeadingCommits??=[]).push({query:state.boardItemSearch,count:l.count.nodeValue,label:l.label.nodeValue,connected:live.isConnected,collapsed:live.dataset.groupCollapsed});");
  s=s.slice(0,start)+b+s.slice(end);
 }
 if(process.env.STYLE_INVALIDATION_TRACE==='1'){
  const mark=(label)=>"globalThis.__qaIntermediate?.mutationBoundary("+JSON.stringify(label)+");";
  const tap=(a,b)=>{assert.equal(s.split(a).length,2,a);s=s.replace(a,b);};
  const start=s.indexOf('function prepareOneOrdinaryNarrowing('),end=s.indexOf('function ordinarySearchNoopAncillaryReady(',start);
  assert.ok(start>=0&&end>start);let b=s.slice(start,end);
  const once=(a,c)=>{assert.equal(b.split(a).length,2,a);b=b.replace(a,c);};
  once('if(retire&&!retire())return false;',mark('before-retire')+'if(retire&&!retire())return false;'+mark('after-retire'));
  once("if(virtual){table.removeAttribute('data-board-virtual');table.removeAttribute('aria-rowcount');}",mark('before-table-attrs')+"if(virtual){table.removeAttribute('data-board-virtual');table.removeAttribute('aria-rowcount');}"+mark('after-table-attrs'));
  const heading='heading.replaceWith(nextHeading);',body='oldBody.replaceWith(nextBody);';
  if(process.env.COMBINED_CANDIDATE==='1'){
   once('if(retainHeading)headingPlan.commit();else '+heading+'\n  if(applyRows)applyRows();else '+body,mark('before-heading')+'if(retainHeading)headingPlan.commit();else '+heading+mark('after-heading')+'\n  '+mark('before-row-transaction')+'if(applyRows)applyRows();else '+body+mark('after-row-transaction'));
  }else if(process.env.HEADING_CANDIDATE==='1'){
   once('if(retainHeading)headingPlan.commit();else '+heading+'\n  '+body,mark('before-heading')+'if(retainHeading)headingPlan.commit();else '+heading+mark('after-heading')+'\n  '+mark('before-body')+body+mark('after-body'));
  }else once(heading+body,mark('before-heading')+heading+mark('after-heading')+mark('before-body')+body+mark('after-body'));
  once('if(oldSummary&&nextSummary)oldSummary.replaceWith(nextSummary);',mark('before-summary')+'if(oldSummary&&nextSummary)oldSummary.replaceWith(nextSummary);'+mark('after-summary'));
  once('currentFilter.replaceWith(newFilterNode);',mark('before-filter')+'currentFilter.replaceWith(newFilterNode);'+mark('after-filter'));
  s=s.slice(0,start)+b+s.slice(end);
  tap("if(input.defaultValue!==query)input.defaultValue=query;",mark('before-default-value')+"if(input.defaultValue!==query)input.defaultValue=query;"+mark('after-default-value'));
  tap("if(!host.classList.contains('has-query'))host.classList.add('has-query');",mark('before-search-class')+"if(!host.classList.contains('has-query'))host.classList.add('has-query');"+mark('after-search-class'));
  tap("if(clear.hidden)clear.hidden=false;",mark('before-clear-hidden')+"if(clear.hidden)clear.hidden=false;"+mark('after-clear-hidden'));
 }
 const render='function render(){';
 const preferences='async function readBoardGroupPreferences(snapshot){';
 assert.ok(s.includes(render)&&s.includes(preferences));
 if(process.env.INTERMEDIATE_TRACE){
 const start=s.indexOf('function scheduleBoardSearchProjection('),end=s.indexOf("root.addEventListener('compositionend'",start);
 assert.ok(start>=0&&end>start);
 let block=s.slice(start,end);
 const once=(old,newText)=>{assert.equal(block.split(old).length,2,old);block=block.replace(old,newText);};
 once('clearTimeout(boardSearchProjectionTimer);boardSearchProjectionTimer=null;', "const qaTraceId=globalThis.__qaIntermediate?.schedule(input.value,composing,boardSearchProjectionTimer!=null);clearTimeout(boardSearchProjectionTimer);boardSearchProjectionTimer=null;");
 once('boardSearchProjectionTimer=setTimeout(()=>{',"boardSearchProjectionTimer=setTimeout(()=>{globalThis.__qaIntermediate?.fired(qaTraceId);try{");
 if(block.includes('if(skipOrdinarySearchNoop(input))return;'))once('if(skipOrdinarySearchNoop(input))return;',"if(skipOrdinarySearchNoop(input)){globalThis.__qaIntermediate?.noop(qaTraceId);globalThis.__qaTiming?.commit();return;}");
 once('render();restoreBoardSearch({caret});',"render();restoreBoardSearch({caret});globalThis.__qaIntermediate?.restored(qaTraceId);");
 once(' },120);'," }finally{globalThis.__qaIntermediate?.ended(qaTraceId);}},120);");
 s=s.slice(0,start)+block+s.slice(end);
 if(process.env.PERF_APP_SOURCE){const shape=' const changed=nextShape!==snapshot.shape;';assert.equal(s.split(shape).length,2);s=s.replace(shape,shape+"if(!changed)globalThis.__qaIntermediate?.equivalentCheck(query,nextShape);");}
 const nativeProjectionStart=" const items=isTradeLinkBoard(b)?searchTradeLinkBoardItems(state.board):";assert.equal(s.split(nativeProjectionStart).length,2);s=s.replace(nativeProjectionStart," globalThis.__qaIntermediate?.phase(\'projection-start\');"+nativeProjectionStart);
 const nativeIndex=" const groupingIndex=enhancedSearch?createSearchIndex(state.board,searchable):null;";assert.equal(s.split(nativeIndex).length,2);s=s.replace(nativeIndex," globalThis.__qaIntermediate?.phase(\'index-start\');"+nativeIndex+"globalThis.__qaIntermediate?.phase(\'index-end\');");
 const projection=' const noSearchResults=(searching||filtering)&&!displayGroups.length&&!ungroupedItems.length;';
 assert.equal(s.split(projection).length,2);
 s=s.replace(projection,projection+"globalThis.__qaIntermediate?.projection(state.boardItemSearch,displayGroups.map(g=>[g.id,(groupedItems.get(g.id)||[]).map(i=>i.id)]),ungroupedItems.map(i=>i.id),noSearchResults,groupingActive,filtering);");
 const nativeCollapse=" const collapsed=boardGroupCollapsed(group.id,count);";assert.equal(s.split(nativeCollapse).length,2);s=s.replace(nativeCollapse,nativeCollapse+"globalThis.__qaIntermediate?.group(group.id,collapsed,count);");
 }
 if(process.env.CAUSAL_TIMING==='1'){
 const start=s.indexOf('function scheduleBoardSearchProjection('),end=s.indexOf("root.addEventListener('compositionend'",start);
 assert.ok(start>=0&&end>start);
 let block=s.slice(start,end);
 const once=(old,newText)=>{assert.equal(block.split(old).length,2,old);block=block.replace(old,newText);};
 once('boardSearchProjectionTimer=setTimeout(()=>{', "globalThis.__qaTiming?.mark('debounceScheduled',input);boardSearchProjectionTimer=setTimeout(()=>{");
 once('boardSearchProjectionTimer=null;\n  if(!input.isConnected', "boardSearchProjectionTimer=null;globalThis.__qaTiming?.mark('debounceFired',input);\n  if(!input.isConnected");
 once('render();restoreBoardSearch({caret});',"render();restoreBoardSearch({caret});globalThis.__qaTiming?.commit();");
 if(block.includes('if(skipOrdinarySearchNoop(input))return;'))once('if(skipOrdinarySearchNoop(input))return;',"if(skipOrdinarySearchNoop(input)){globalThis.__qaTiming?.commit();return;}");
 s=s.slice(0,start)+block+s.slice(end);
 }
 return s.replace(render,render+"globalThis.__qaReadContextDiagnostics??=()=>db.getWorkspaceContextDiagnostics();if(state.view==='board'&&!state.loading&&state.board?.items?.length==="+TOTAL+"){globalThis.__mounts++;globalThis.__themeAtMount=[...document.head.querySelectorAll('link[data-aps-board-team-theme],link[data-aps-board-essentials]')].filter(link=>!!link.sheet).length;}const qaRenderId=globalThis.__qaIntermediate?.beginRender(state.view,state.boardItemSearch);try{return renderFixture();}finally{globalThis.__qaIntermediate?.endRender(qaRenderId);}}\nfunction renderFixture(){")
  .replace(preferences,preferences+"try{return await readPreferencesFixture(snapshot)}finally{globalThis.__preferencesDone++}}\nasync function readPreferencesFixture(snapshot){");
}
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
 for(const width of [Number(process.env.WIDTH||1440)]){
 const context=await browser.newContext({viewport:{width,height:860},serviceWorkers:'block'});
 await context.addInitScript(({actor,email})=>{globalThis.__mounts=0;globalThis.__preferencesDone=0;globalThis.__themeAtMount=0;localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));},{actor,email});
 const calls=[],errors=[];let loaded=false;const receiptMode=process.env.RECEIPTS||'valid';const receiptAttempts=new Map();let viewerOnly=false;
 await context.route('**/*',async route=>{
  const req=route.request(), u=new URL(req.url());
  if(u.origin===origin){
   const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!path.startsWith(root+sep))return route.abort();
   try{let bytes=assetMap.get(path)??await readFile(path);
    if(process.env.AUTH_PROVENANCE==='1'&&path.endsWith('/frontend/data.js')){let data=bytes.toString('utf8');const marker="pending=this.rpc('wm_auth_access_context');";assert.equal(data.split(marker).length,2);data=data.replace(marker,"(globalThis.__qaAuthOrigins??=[]).push({at:Date.now(),source,generation,route:location.hash.split('/').slice(0,2).join('/'),stack:(new Error().stack||'').split('\\n').slice(1,9).map(line=>line.replace(/\\?[^)\\s]+(?=:\\d+:\\d+\\)?$)/,''))});"+marker);bytes=Buffer.from(data);}
    if(process.env.KEY_GUARD==='1'&&path.endsWith('/frontend/board/presentation/group-color.js'))bytes=await readFile('/tmp/board-group-color-key-guard.js');
    if(process.env.LOCAL_QUERY==='1'&&path.endsWith('/frontend/board/presentation/toolbar-search-sort.js'))bytes=await readFile('/tmp/toolbar-board-local-query.js');
    if(process.env.LOCAL_QUERY==='1'&&path.endsWith('/frontend/board/presentation/monday-board.css'))bytes=await readFile('/tmp/monday-board-local-query.css');
    if(process.env.STAGED_BOARD==='1'&&path.endsWith('/frontend/board/presentation/window.js'))bytes=await readFile('/tmp/window-board-staged.js');
    if(process.env.STAGED_BOARD==='1'&&path.endsWith('/frontend/board/presentation/presentation.js'))bytes=await readFile('/tmp/presentation-board-staged.js');
    if(process.env.PERF_WINDOW_SOURCE&&path.endsWith('/frontend/board/presentation/window.js'))bytes=await readFile(process.env.PERF_WINDOW_SOURCE);
    if((process.env.NARROW_QUALIFY==='1'||process.env.NARROW_TIMING==='1')&&path.endsWith('/frontend/board/presentation/window.js')){
     const w=bytes.toString('utf8');
     const marker='let models=new Map();';assert.equal(w.split(marker).length,2);
     bytes=Buffer.from(w+"\nglobalThis.__qaWindowState=()=>({models:[...models.keys()],mounted:mounted.map(p=>p.model.groupId),pending:!!cancelPending});\n");
    }
    if(process.env.PROVENANCE==='1'&&path.endsWith('/frontend/board/presentation/window.js')){
     let windowSource=bytes.toString('utf8');
     const tap=(marker,label,details='{}')=>{assert.equal(windowSource.split(marker).length,2);windowSource=windowSource.replace(marker,marker+"(globalThis.__windowProvenance??=[]).push({at:Date.now(),route:location.hash,name:"+JSON.stringify(label)+",...("+details+")});");};
     tap('export function resetBoardWindows(){','reset',{ } && '{models:models.size,mounted:mounted.length,dispose:!!dispose,pending:!!cancelPending}');
     tap('export function mountBoardWindows(root,onUpdate=()=>{}){','mount','{models:models.size,mounted:mounted.length,dispose:!!dispose,pending:!!cancelPending}');
     tap('function replaceWindow(model,tbody,top,viewport){','replace-window','{group:model.groupId,start:model.start,end:model.end,ids:[...tbody.querySelectorAll("tr[data-bulk-row]")].map(r=>r.dataset.bulkRow)}');
     tap('function slideWindow(model,tbody,view){','slide-attempt','{group:model.groupId,oldStart:model.start,oldEnd:model.end,newStart:view.start,newEnd:view.end,ids:[...tbody.querySelectorAll("tr[data-bulk-row]")].map(r=>r.dataset.bulkRow)}');
     const slideDone='model.start=start;model.end=end;\n return true;';assert.equal(windowSource.split(slideDone).length,2);
     windowSource=windowSource.replace(slideDone,'model.start=start;model.end=end; (globalThis.__windowProvenance??=[]).push({at:Date.now(),route:location.hash,name:"slide-success",group:model.groupId,start:model.start,end:model.end,ids:[...tbody.querySelectorAll("tr[data-bulk-row]")].map(r=>r.dataset.bulkRow)});\n return true;');
     if(windowSource.includes('export function commitBoardWindowRegistration(token){'))tap('export function commitBoardWindowRegistration(token){','commit-registration','{models:models.size,mounted:mounted.length,dispose:!!dispose,pending:!!cancelPending}');
     bytes=Buffer.from(windowSource);
    }
    // Delay Board-only styles independently of signed reads to exercise the
    // bounded readiness gate, rather than relying on cached network timing.
    if(/\/(monday-board|essential-columns|essential-monday)\.css$/.test(path))
     await new Promise(r=>setTimeout(r,120));
    return route.fulfill({status:200,contentType:mime[extname(path)]||'application/octet-stream',body:path.endsWith('/frontend/app.js')?instrument(source):bytes});
   }catch{return route.fulfill({status:404,body:'Local fixture asset unavailable'});}
  }
  if(!u.hostname.endsWith('.supabase.co'))return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const rpc=u.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];
  let args={};try{args=req.postDataJSON()||{}}catch{}
  if(rpc)calls.push({rpc,args,loaded,at:Date.now()});
  const mapped={
   wm_auth_access_context:{user_id:actor,workspace_id:workspaceId,profile:{id:actor,status:'active',platform_role:'member',email,display_name:'Fixture tester'}},
   wm_list_boards:args.p_status==='active'?catalog:[],
   wm_get_board_shell:{board,groups,columns,members:[]},
   wm_get_board_items_page:pageData,
   work_board_access:!viewerOnly||args.p_required==='view',
   wm_board_ui_read:{board_id:boardId,revision:0,primary_label:'Item',tabs:[],column_labels:{}},
   wm_board_group_view_read:{board_id:boardId,groups:groups.map(g=>({group_id:g.id,collapsed:false,revision:1}))},
   wm_board_subitem_counts_v1:{board_id:boardId,counts:{[items[0].id]:3,[items[FIRST].id]:1,...(narrowFixture?{[items[13].id]:2}:{})}},
   wm_board_item_update_counts_v1:{boardId,counts:(args.p_item_ids||[]).map(itemId=>({itemId,count:narrowFixture&&[items[13].id,items[FIRST].id].includes(itemId)?'7':'0',latestCreatedAt:narrowFixture&&[items[13].id,items[FIRST].id].includes(itemId)?stamp:null}))}
  };
  if(rpc==='wm_board_group_view_read')await new Promise(r=>setTimeout(r,120));
  let value=u.pathname==='/auth/v1/user'?{id:actor,email}:mapped[rpc]??false;
  if(['wm_board_widths_read_v1','wm_board_status_policy_indicators_v1'].includes(rpc)){
   const attempt=(receiptAttempts.get(rpc)||0)+1;receiptAttempts.set(rpc,attempt);
   value=receiptMode==='malformed'||(receiptMode==='malformed-first'&&attempt===1)?false:
    rpc==='wm_board_widths_read_v1'?{boardId,canSet:true,widths:{}}:{board_id:boardId,updated_at:stamp,view_restriction_supported:false,rows:narrowFixture?[{column_id:columns[11].id,required:true,editing_restricted:false}]:[]};
   calls.at(-1).receipt=value;
  }
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(value)});
 });
 if(process.env.INTERMEDIATE_TRACE)await context.addInitScript(({observeMutations})=>{
  const events=[];let active=false,seq=0,pending=null,current=null,render=null,latest=null,initial=null;
  const note=(kind,details={})=>{if(!active)return;const mark='aps-02d4-'+(++seq)+'-'+kind;performance.mark(mark);events.push({kind,mark,at:performance.now(),...details});};
  const snapshot=()=>{const root=document.querySelector('#app');return {shell:root?.querySelector('.shell'),content:root?.querySelector('.main-content'),input:root?.querySelector('#search-board-items'),groups:[...(root?.querySelectorAll('.group-heading[data-group-id]')||[])].map(g=>[g.dataset.groupId,g.dataset.groupCollapsed??null])};};
  let before=null,callbackInput=null;
  const mutations=[];
  const describe=n=>n?.nodeType===1?{tag:n.localName,id:n.id||null,cls:n.getAttribute('class'),group:n.getAttribute('data-group-id'),row:n.getAttribute('data-bulk-row'),area:n.closest('tbody')?'rows':n.closest('.group-heading')?'heading':n.closest('.mb90-filter')?'filter':n.closest('.mb71-search')?'search':n.closest('[data-board-horizontal-rail]')?'rail':n.closest('table.board-table-custom')?'table':n.matches('html,body,#app,.shell,.main,.main-content')?'shell':'other'}:{tag:n?.nodeName};
  const record=(records,boundary)=>{if(!active||!records.length)return;const at=performance.now();for(const m of records)mutations.push({at,boundary,callback:current,type:m.type,target:describe(m.target),attribute:m.attributeName,old:m.oldValue,value:m.type==='attributes'?m.target.getAttribute(m.attributeName):null,added:[...m.addedNodes].map(describe),removed:[...m.removedNodes].map(describe)});};
  const observer=observeMutations?new MutationObserver(records=>record(records,'async-delivery')):null;
  const boundary=label=>{if(observer)record(observer.takeRecords(),label);note('mutation-boundary',{label,callback:current});};

  globalThis.__qaIntermediate={
   start(){initial=latest;active=true;if(observer)observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeOldValue:true,characterData:true,characterDataOldValue:true});note('burst-start');},
   stop(){if(observer){record(observer.takeRecords(),'stop');observer.disconnect();}note('burst-end');active=false;return {events,initial,pending,current,mutations};},
   mutationBoundary:boundary,
   schedule(query,composing,hadTimer){if(!active)return null;if(pending!==null)note('cancel',{id:pending,hadTimer});pending=null;const id=seq+1;note('schedule',{id,query,composing,hadTimer});if(!composing)pending=id;return id;},
   fired(id){if(!active||id==null)return;pending=null;current=id;callbackInput=document.querySelector('#search-board-items');note('fire',{id});},
   equivalentCheck(query,shape){if(active&&current!=null)note('equal-shape-check',{id:current,query,shape});},
   noop(id){if(active&&id!=null)note('noop',{id,sameInput:callbackInput===document.querySelector('#search-board-items'),oldInputConnected:callbackInput?.isConnected??false});},
   restored(id){if(active&&id!=null)note('restore',{id});},
   ended(id){if(active&&id!=null){note('callback-end',{id});current=null;callbackInput=null;}},
   beginRender(view,query){if(!active)return null;const id=seq+1;before=snapshot();render=id;note('render-start',{id,callback:current,view,query});return id;},
   endRender(id){if(!active||id==null)return;const after=snapshot();note('render-end',{id,callback:current,sameShell:before?.shell===after.shell,sameContent:before?.content===after.content,sameInput:before?.input===after.input,oldInputConnected:before?.input?.isConnected??false,groups:after.groups});render=null;before=null;},
   projection(query,groups,ungrouped,noResults,grouped,filtered){latest={query,groups,ungrouped,noResults,grouped,filtered,collapse:[]};if(active)note('projection',{render,callback:current,...latest});},
   group(id,collapsed,count){if(!active||render!==null)latest?.collapse.push([id,collapsed,count]);},
   phase(kind){note(kind,{render,callback:current});}
  };
  document.addEventListener('keydown',event=>{if(active&&event.isTrusted&&event.target?.id==='search-board-items'&&event.key.length===1)note('key',{key:event.key,eventStamp:event.timeStamp});},true);
  document.addEventListener('input',event=>{if(active&&event.isTrusted&&event.target?.id==='search-board-items')note('input',{query:event.target.value,eventStamp:event.timeStamp});},true);
 },{observeMutations:process.env.STYLE_INVALIDATION_TRACE==='1'});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.goto(origin+'/#/overview',{waitUntil:'domcontentloaded'});
 await page.locator('.shell').waitFor({timeout:15000});
 await page.waitForFunction(()=>document.querySelector('.main-content')?.textContent.includes('Synthetic populated Board'),null,{timeout:15000});
 loaded=true;
 
 const entryStart=await page.evaluate(b=>{window.__mounts=0;window.__preferencesDone=0;const t=performance.now();location.hash='#/boards/'+b;return t;},boardId);
 await page.waitForFunction(()=>window.__preferencesDone>0&&document.querySelector('[data-board-horizontal-rail-slot].is-scrollable'),null,{timeout:25000});
 const entryEnd=await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now())))));
 const actual=await page.evaluate(()=>({
  mounts:window.__mounts,themeAtMount:window.__themeAtMount,rows:document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length,
  rail:document.querySelector('[data-board-horizontal-rail]')?.scrollWidth-document.querySelector('[data-board-horizontal-rail]')?.clientWidth,
  widest:Math.max(...[...document.querySelectorAll('.board-group-scroll')].map(e=>e.scrollWidth-e.clientWidth)),
  narrow:document.querySelector('table.board-table-custom')?.hasAttribute('data-mb-narrow-scroll'),
  nameWidth:document.querySelector('table.board-table-custom thead th:first-child')?.getBoundingClientRect().width,
  groupWidth:document.querySelector('.board-group-scroll')?.clientWidth,
  rowHeight:document.querySelector('table.board-table-custom tbody tr[aria-rowindex]')?.getBoundingClientRect().height
 }));
 assert.equal(actual.mounts,1,'Matching signed group defaults must not remount the populated Board');
 assert.equal(actual.themeAtMount,4,'All Board-only styles must be ready at the first populated render');
 assert.equal(actual.rows,MOUNTED);
 const initialIds=await page.locator('table.board-table-custom tbody tr[data-bulk-row]').evaluateAll(rows=>rows.map(r=>r.dataset.bulkRow));
 assert.deepEqual(initialIds,[...items.slice(0,Math.min(FIRST,48)),...items.slice(FIRST)].map(i=>i.id),'exact initial window IDs/order');
 assert.ok(Math.abs(actual.rail-actual.widest)<=1,'Rail must still cover the widest table');
 assert.equal(actual.narrow,actual.nameWidth>actual.groupWidth-120,'Exact pin-fit rule for the measured viewport');
 if(width===390){assert.equal(actual.rowHeight,44,'Latest phone row height');assert.ok(actual.nameWidth<=216,'Latest on-screen phone name width');assert.equal(actual.narrow,false,'Phone name column fits and remains pinned');}
 if(process.env.LOCAL_QUERY==='1')assert.equal(await page.locator('[data-mb71-clear]').isVisible(),false);
 const preflight=process.env.PREFLIGHT==='1',noopQualify=process.env.NOOP_QUALIFY==='1',narrowQualify=narrowFixture;
 await page.waitForFunction(()=>{const b=document.querySelector('[data-r135-count]');return b?.textContent==='3'&&!b.hidden&&b.getAttribute('aria-label')==='3 subitems'},null,{timeout:15000});
 if(narrowQualify){
  assert.equal(preflight,false);assert.equal(noopQualify,false);assert.equal(receiptMode,'valid');assert.equal(TOTAL,138);
  const candidate=!!process.env.PERF_APP_SOURCE,input=page.locator('#search-board-items');
  const expected=q=>items.filter(i=>i.title.toLowerCase().includes(q.toLowerCase())).map(i=>i.id);
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const query=async q=>{await input.focus();await page.keyboard.press('ControlOrMeta+A');await page.keyboard.insertText(q);
   await page.waitForFunction(({q,ids})=>{const f=document.querySelector('#search-board-items');return f?.value===q&&f.defaultValue===q&&JSON.stringify([...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow))===JSON.stringify(ids);},{q,ids:expected(q)},{timeout:15000});await settle();};
  const clear=async()=>{await page.locator('[data-mb71-clear]').click();await page.waitForFunction(n=>document.querySelector('#search-board-items')?.value===''&&document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===n,MOUNTED,{timeout:15000});await settle();assert.equal(await page.evaluate(()=>document.querySelector('#search-board-items')?.defaultValue),'');};
  await page.waitForFunction(({row,status})=>{const b=document.querySelector('[data-board-update-count="'+row+'"]'),s=document.querySelector('[data-r135-count="'+row+'"]');return b?.textContent==='7'&&!b.hidden&&s?.textContent==='2'&&!s.hidden&&!!document.querySelector('th[data-column-key="col:'+status+'"] .aps-status-required');},{row:items[13].id,status:columns[11].id},{timeout:15000});
  const snapshot=()=>page.evaluate(()=>{
   const input=document.querySelector('#search-board-items'),host=input.closest('.mb71-search'),clear=host.querySelector('[data-mb71-clear]'),rail=document.querySelector('[data-board-horizontal-rail]');
   const attrs=(el,keys)=>Object.fromEntries(keys.map(k=>[k,el.getAttribute(k)]));
   const label=el=>({tag:el.tagName,text:el.textContent.trim(),attrs:attrs(el,['aria-label','aria-description','aria-pressed','aria-expanded','aria-haspopup','aria-disabled','role','tabindex','title','data-action','data-column-key','data-item-id','data-board-update-count','data-r135-count']),hidden:el.hidden,disabled:!!el.disabled,checked:el.type==='checkbox'?el.checked:null,badge:(el.hasAttribute('data-r135-count')||el.hasAttribute('data-board-update-count')||el.matches('.aps-status-required,.aps-status-locked,.aps-status-view'))?{className:el.className,color:getComputedStyle(el).color}:null});
   const groups=[...document.querySelectorAll('.group-heading[data-group-id]')].map(el=>({id:el.dataset.groupId,text:el.textContent.trim(),controls:[...el.querySelectorAll('button,[role=button],summary')].map(label)}));
   const tables=[...document.querySelectorAll('table.board-table-custom')].map(t=>({group:t.dataset.groupId,attrs:attrs(t,['aria-rowcount','data-board-virtual','data-mb82-header','data-mb82-item','data-mb-phone-rows','data-mb81-pin-count','width']),
    header:[...t.querySelectorAll('thead th')].map(th=>({text:th.textContent.trim(),attrs:attrs(th,['scope','data-column-key']),controls:[...th.querySelectorAll('button,input,[role=img]')].map(label)})),
    rows:[...t.querySelectorAll('tbody tr[data-bulk-row]')].map(r=>({id:r.dataset.bulkRow,attrs:attrs(r,['aria-rowindex','aria-selected','data-searchable']),cells:[...r.cells].map(c=>({text:c.textContent.trim(),controls:[...c.querySelectorAll('button,input,textarea,select,[aria-label],[data-r135-count],[data-board-update-count]')].map(label)}))})),
    foot:[...t.querySelectorAll('tfoot td')].map(c=>({text:c.textContent.trim(),attrs:attrs(c,['aria-label']),controls:[...c.querySelectorAll('button,input,textarea,select,[aria-label]')].map(label)}))}));
   return {canonical:{toolbar:{value:input.value,defaultValue:input.defaultValue,attribute:input.getAttribute('value'),placeholder:input.placeholder,caret:[input.selectionStart,input.selectionEnd],focused:document.activeElement===input,clearHidden:clear.hidden,clearLabel:clear.getAttribute('aria-label'),hasQuery:host.classList.contains('has-query'),optionExpanded:host.querySelector('[data-mb71-options]').getAttribute('aria-expanded'),panelHidden:host.querySelector('.mb71-search-panel').hidden},
    filter:document.querySelector('.mb90-panel .mb90-status')?.textContent,facets:[...document.querySelectorAll('.mb90-panel .mb90-choice')].map(el=>[el.dataset.key,el.dataset.value,el.textContent.trim(),el.hidden,el.getAttribute('aria-pressed')]),groups,tables},layout:{railGeometry:[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].map(e=>({left:e.scrollLeft,max:e.scrollWidth-e.clientWidth,width:e.clientWidth})),railWidth:rail?.getBoundingClientRect().width,rowHeight:document.querySelector('table.board-table-custom tbody tr[data-bulk-row]')?.getBoundingClientRect().height,nameWidth:document.querySelector('table.board-table-custom thead th:first-child')?.getBoundingClientRect().width}};
  });
  const capture=()=>page.evaluate(({a,b})=>{const table=id=>document.querySelector('table[data-group-id="'+id+'"]'),A=table(a),B=table(b);
   window.__narrowRefs?.headingObserver?.disconnect();const h=A.closest('.board-group-panel').previousElementSibling,hm=h.querySelector(':scope > details'),hc=h.querySelector(':scope > small').firstChild,hl=hm.querySelector('button[data-action="group-select-visible"] > span').firstChild,hmuts=[],ho=new MutationObserver(rs=>hmuts.push(...rs));ho.observe(h.parentNode,{childList:true});ho.observe(h,{subtree:true,childList:true,attributes:true,attributeOldValue:true,characterData:true,characterDataOldValue:true});window.__narrowRefs?.observer?.disconnect();const mutations=[],aRows=[...A.querySelectorAll('tbody tr[data-bulk-row]')],observer=new MutationObserver(records=>mutations.push(...records));observer.observe(A.tBodies[0],{subtree:true,childList:true,attributes:true,attributeOldValue:true});window.__narrowRefs={h,hm,hc,hl,hmuts,headingObserver:ho,hcontrols:[...h.querySelectorAll('summary,button,input')],hcommits:(window.__qaHeadingCommits||[]).length,hrejects:(window.__qaHeadingRejects||[]).length,aBody:A.tBodies[0],aRows,mutations,observer,input:document.querySelector('#search-board-items'),a:A,head:A.tHead,add:A.querySelector('.board-add-item-row'),scroll:A.closest('.board-group-scroll'),b:B,bHeading:B.closest('.board-group-panel').previousElementSibling,bRows:[...B.querySelectorAll('tbody tr[data-bulk-row]')],rail:document.querySelector('[data-board-horizontal-rail]'),mounts:window.__mounts,commits:(window.__qaNarrowCommits||[]).length,rowCommits:(window.__qaRowReuseCommits||[]).length,comparisons:(window.__qaRowComparisons||[]).length,rejects:(window.__qaRowPlanRejects||[]).length};return {window:window.__qaWindowState?.(),commits:window.__narrowRefs.commits,initialCount:hc.nodeValue,initialLabel:hl.nodeValue};},{a:groups[0].id,b:groups[1].id});
  const identity=()=>page.evaluate(({a,b})=>{const r=window.__narrowRefs,A=document.querySelector('table[data-group-id="'+a+'"]'),B=document.querySelector('table[data-group-id="'+b+'"]');
   const rows=[...A.querySelectorAll('tbody tr[data-bulk-row]')],retained=r.aRows.filter(row=>row.isConnected&&rows.includes(row));r.mutations.push(...r.observer.takeRecords());r.observer.disconnect();const changes=r.mutations.flatMap(m=>retained.flatMap(row=>{const inside=m.target===row||row.contains(m.target);const moved=[...m.addedNodes,...m.removedNodes].some(n=>n===row||n.nodeType===1&&n.contains(row));if(!inside&&!moved)return [];return [{id:row.dataset.bulkRow,type:m.type,attribute:m.attributeName,moved,targetIsRow:m.target===row,oldValue:m.oldValue}];}));const h=A.closest('.board-group-panel').previousElementSibling,hm=h.querySelector(':scope > details'),hc=h.querySelector(':scope > small').firstChild,hl=hm.querySelector('button[data-action="group-select-visible"] > span').firstChild; r.hmuts.push(...r.headingObserver.takeRecords());r.headingObserver.disconnect();const headingChanges=r.hmuts.flatMap(m=>{const moved=[...m.addedNodes,...m.removedNodes].some(n=>n===r.h||n.nodeType===1&&n.contains(r.h));if(!moved&&m.target!==r.h&&!r.h.contains(m.target))return [];return [{type:m.type,attribute:m.attributeName,moved,target:m.target===r.hc?'count':m.target===r.hl?'label':'other',old:m.oldValue}]});return {headingReuse:{heading:r.h===h&&r.h.isConnected,menu:r.hm===hm,count:r.hc===hc,label:r.hl===hl,controls:r.hcontrols.length===h.querySelectorAll('summary,button,input').length&&r.hcontrols.every((e,i)=>e===h.querySelectorAll('summary,button,input')[i]),changes:headingChanges,commits:(window.__qaHeadingCommits||[]).slice(r.hcommits),rejects:(window.__qaHeadingRejects||[]).slice(r.hrejects),countText:hc.nodeValue,labelText:hl.nodeValue,collapsed:h.dataset.groupCollapsed},rowReuse:{body:r.aBody===A.tBodies[0],retained:retained.map(row=>row.dataset.bulkRow),prior:r.aRows.map(row=>row.dataset.bulkRow),actual:rows.map(row=>row.dataset.bulkRow),changes,commits:(window.__qaRowReuseCommits||[]).slice(r.rowCommits),comparisons:(window.__qaRowComparisons||[]).slice(r.comparisons),rejects:(window.__qaRowPlanRejects||[]).slice(r.rejects)},input:r.input===document.querySelector('#search-board-items'),a:r.a===A,head:r.head===A.tHead,add:!!r.add&&r.add===A.querySelector('.board-add-item-row'),scroll:r.scroll===A.closest('.board-group-scroll'),b:r.b===B,bHeading:r.bHeading===B.closest('.board-group-panel').previousElementSibling,bRows:r.bRows.every((e,i)=>e===B.querySelectorAll('tbody tr[data-bulk-row]')[i]),rail:r.rail===document.querySelector('[data-board-horizontal-rail]'),mountDelta:window.__mounts-r.mounts,commitDelta:(window.__qaNarrowCommits||[]).length-r.commits,commits:window.__qaNarrowCommits||[],window:window.__qaWindowState?.()};},{a:groups[0].id,b:groups[1].id});
  await input.focus();await page.evaluate(()=>window.__sourceBeforeS=document.querySelector('#search-board-items'));await page.keyboard.type('S');
  await page.waitForFunction(()=>document.querySelector('#search-board-items')?.defaultValue==='S'&&!document.querySelector('[data-mb71-clear]').hidden,null,{timeout:15000});await settle();
  assert.equal(await page.evaluate(()=>window.__sourceBeforeS===document.querySelector('#search-board-items')),candidate,'same shape source no-op');
  const initial=await capture();assert.deepEqual(initial.window?.models,[groups[0].id]);assert.deepEqual(initial.window?.mounted,[groups[0].id]);
  const beforeRead=calls.length,reuseHeld=[];
  const rowCandidate=process.env.ROW_REUSE_CANDIDATE==='1';const headingCandidate=process.env.HEADING_CANDIDATE==='1';console.log('HEADING_INITIAL '+JSON.stringify(initial));
  for(const [q,stage] of [['Synthetic item 1','mid'],['Synthetic item 13','end']]){
   if(stage==='end')await capture();await query(q);
   const actualIdentity=await identity(),canonical=await snapshot();
   console.log('NARROW_CANONICAL '+JSON.stringify({stage,...canonical}));console.log('NARROW_STAGE '+JSON.stringify({stage,candidate,actualIdentity}));
   assert.deepEqual(canonical.canonical.tables.map(t=>[t.group,t.rows.length]),[[groups[0].id,stage==='mid'?41:1],[groups[1].id,8]]);
   assert.deepEqual(actualIdentity.window?.models,[]);assert.deepEqual(actualIdentity.window?.mounted,[]);
   for(const key of ['input','a','head','add','scroll','b','bHeading','bRows','rail'])assert.equal(actualIdentity[key],candidate,key+' '+stage);
   assert.equal(actualIdentity.mountDelta,candidate?0:1);assert.equal(actualIdentity.commitDelta,candidate?1:0);
   if(candidate){const last=actualIdentity.commits.at(-1);assert.equal(last.groupId,groups[0].id);assert.equal(last.count,stage==='mid'?41:1);assert.equal(last.virtual,stage==='mid');}
   const headingReuse=actualIdentity.headingReuse;console.log('HEADING_REUSE_STAGE '+JSON.stringify({stage,headingCandidate,reuse:headingReuse}));
   if(headingCandidate){
    if(!headingReuse.commits.length)reuseHeld.push({stage,reason:'No canonical heading retained',firstMismatch:headingReuse.rejects[0],rejects:headingReuse.rejects});
    else{assert.equal(headingReuse.commits.length,1);assert.ok(headingReuse.heading&&headingReuse.menu&&headingReuse.count&&headingReuse.label&&headingReuse.controls);assert.equal(headingReuse.collapsed,'false');assert.ok(headingReuse.changes.every(m=>!m.moved&&m.type==='characterData'&&['count','label'].includes(m.target)));}
   }else{assert.equal(headingReuse.commits.length,0);assert.equal(headingReuse.heading,false);}
   const reuse=actualIdentity.rowReuse;
   console.log('ROW_REUSE_STAGE '+JSON.stringify({stage,rowCandidate,reuse}));
   if(rowCandidate){
    if(!reuse.commits.length){reuseHeld.push({stage,reason:'No live canonical row reuse commit',firstMismatch:reuse.comparisons.find(c=>c.existing&&!c.keep),rejects:reuse.rejects});assert.deepEqual(reuse.retained,[]);}
    else{
     assert.equal(reuse.commits.length,1);const mark=reuse.commits[0];
     assert.ok(mark.retained.length>0&&reuse.body,'retained tbody');assert.deepEqual(reuse.retained,mark.retained);assert.deepEqual(reuse.actual,mark.target);
     assert.deepEqual(mark.retained,mark.target.filter(id=>reuse.comparisons.some(c=>c.id===id&&c.keep)));
     assert.deepEqual(mark.inserted,mark.target.filter(id=>!mark.retained.includes(id)));
     assert.deepEqual(mark.removed.filter(id=>id!=='virtual-spacer'),reuse.prior.filter(id=>!mark.retained.includes(id)));
     assert.ok(reuse.changes.every(m=>!m.moved&&m.type==='attributes'&&m.attribute==='aria-rowindex'&&m.targetIsRow),'no retained node movement or unrelated DOM mutation');
    }
   }else{assert.equal(reuse.commits.length,0);assert.deepEqual(reuse.retained,[]);assert.equal(reuse.body,false);}
   assert.deepEqual(canonical.canonical.toolbar.caret,[q.length,q.length]);assert.equal(canonical.canonical.toolbar.focused,true);assert.ok(canonical.canonical.filter.includes(String(stage==='mid'?49:9)));
  }
  if(rowCandidate)console.log((reuseHeld.length?'ROW_REUSE_EXACT_HELD ':'ROW_REUSE_EXACT_PASS ')+JSON.stringify({reuseHeld}));
  if(headingCandidate)console.log((reuseHeld.length?'HEADING_REUSE_EXACT_HELD ':'HEADING_REUSE_EXACT_PASS ')+JSON.stringify({reuseHeld}));
  assert.equal(calls.length,beforeRead,'two changed search projections issue no additional RPCs');
  const heading=page.locator('.group-heading[data-group-id="'+groups[0].id+'"]'),summary=heading.locator('details.mb123-group-menu > summary'),selectVisible=heading.locator('button[data-action="group-select-visible"]');
  assert.match(await selectVisible.textContent(),/Select visible/);await summary.focus();await summary.press('Enter');
  await page.waitForFunction(id=>document.querySelector('.group-heading[data-group-id="'+id+'"] details.mb123-group-menu')?.open,groups[0].id,{timeout:8000});
  await selectVisible.focus();await selectVisible.press('Enter');
  const selected=page.locator('[data-board-select-item="'+items[13].id+'"]');await page.waitForFunction(id=>document.querySelector('[data-board-select-item="'+id+'"]')?.checked,items[13].id,{timeout:8000});assert.equal(await page.locator('[data-board-select-item]:checked').count(),1);
  await selected.press('Space');assert.equal(await selected.isChecked(),false);console.log('HEADING_MENU_PASS '+JSON.stringify({selection:'visible only',count:1,keyboard:true,restored:true}));
  await clear();await page.evaluate(()=>window.scrollTo(0,0));await settle();await input.focus();
  const menuRect=await summary.boundingBox();assert.ok(menuRect&&menuRect.y>=0&&menuRect.y+menuRect.height<=860,'visible menu trigger');
  const beforeMenu=await page.evaluate(()=>({n:(window.__qaNarrowEvents||[]).length,commits:(window.__qaNarrowCommits||[]).length,headingCommits:(window.__qaHeadingCommits||[]).length,rowCommits:(window.__qaRowReuseCommits||[]).length,ids:[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow)}));
  await page.evaluate(id=>{window.__qaOpenClicks=[];document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('.group-heading[data-group-id="'+id+'"] summary'))window.__qaOpenClicks.push({at:performance.now(),target:'summary'});},true);},groups[0].id);
  await page.keyboard.insertText('Synthetic item 1');await page.mouse.click(menuRect.x+menuRect.width/2,menuRect.y+menuRect.height/2);
  // Native search deliberately defers while focus/open menu owns the Board.
  // Assert the exact protected state first; do not expect a result behind it.
  await page.waitForFunction(n=>(window.__qaNarrowEvents||[]).slice(n).some(e=>e.kind==='defer'),beforeMenu.n,{timeout:3000});
  const menuProof=await page.evaluate(({n,id})=>({events:(window.__qaNarrowEvents||[]).slice(n),clicks:window.__qaOpenClicks,commits:(window.__qaNarrowCommits||[]).length,headingCommits:(window.__qaHeadingCommits||[]).length,rowCommits:(window.__qaRowReuseCommits||[]).length,open:!!document.querySelector('.group-heading[data-group-id="'+id+'"] details.mb123-group-menu[open]'),ids:[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow)}),{n:beforeMenu.n,id:groups[0].id});
  console.log('HEADING_OPEN_DEFER_OBSERVED '+JSON.stringify(menuProof));
  assert.equal(menuProof.clicks.length,1);const fire=menuProof.events.find(x=>x.kind==='fire'),defer=menuProof.events.find(x=>x.kind==='defer');
  assert.ok(fire&&defer&&menuProof.clicks[0].at<fire.at&&defer.at>=fire.at,'trusted menu click preceded search callback and actual defer');
  assert.equal(defer.menuOpen,true);assert.equal(defer.activeTag,'SUMMARY');assert.equal(menuProof.open,true);
  assert.deepEqual(menuProof.ids,beforeMenu.ids,'open menu preserves exact prior row IDs/order');
  assert.equal(menuProof.commits,beforeMenu.commits);assert.equal(menuProof.headingCommits,beforeMenu.headingCommits);assert.equal(menuProof.rowCommits,beforeMenu.rowCommits);
  await page.keyboard.press('Escape');
  await page.waitForFunction(id=>!document.querySelector('.group-heading[data-group-id="'+id+'"] details.mb123-group-menu[open]'),groups[0].id,{timeout:3000});
  // The native action-menu Escape handler stops propagation and restores focus
  // to its summary. A real Tab leaves that trigger, exercising the existing
  // document focusout flush without changing application behavior.
  await page.keyboard.press('Tab');
  await page.waitForFunction(({ids})=>JSON.stringify([...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow))===JSON.stringify(ids),{ids:expected('Synthetic item 1')},{timeout:15000});await settle();
  const resumed=await page.evaluate(()=>({ids:[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow),commits:(window.__qaNarrowCommits||[]).length,headingCommits:(window.__qaHeadingCommits||[]).length,rowCommits:(window.__qaRowReuseCommits||[]).length}));
  assert.deepEqual(resumed.ids,expected('Synthetic item 1'));assert.equal(resumed.commits,beforeMenu.commits);assert.equal(resumed.headingCommits,beforeMenu.headingCommits);assert.equal(resumed.rowCommits,beforeMenu.rowCommits);
  console.log('HEADING_OPEN_FALLBACK_PASS '+JSON.stringify({deferred:menuProof,resumed,escape:true}));
  await page.evaluate(()=>window.__narrowClear=document.querySelector('#search-board-items'));await clear();assert.equal(await page.evaluate(()=>window.__narrowClear.isConnected),false);assert.deepEqual(await page.evaluate(()=>window.__qaWindowState?.().models),[groups[0].id]);
  // Newly materialized off-window row, actual native keyboard edit, then discard.
  await query('Synthetic item 1');const newRow=items[100],trigger=page.locator('[data-action="inline-cell-start"][data-column-key="record"][data-item-id="'+newRow.id+'"]');
  await trigger.focus();await trigger.press('F2');const editor=page.locator('[data-inline-cell-form] input:not([type=hidden])').first();await editor.waitFor({timeout:8000});
  assert.equal(await editor.inputValue(),newRow.title);await editor.press('End');await page.keyboard.type('-draft');assert.equal(await editor.inputValue(),newRow.title+'-draft');await editor.press('Escape');await trigger.waitFor({timeout:8000});assert.ok((await trigger.textContent()).includes(newRow.title));console.log('NARROW_EDITOR_PASS '+JSON.stringify({id:newRow.id,initial:newRow.title,discarded:true}));
  await clear();await page.evaluate(()=>window.scrollTo(0,0));await settle();
  const selection=page.locator('[data-board-select-item="'+items[13].id+'"]');await selection.click();await page.waitForFunction(id=>document.querySelector('[data-board-select-item="'+id+'"]')?.checked,items[13].id);
  await page.evaluate(()=>{window.__selectionInput=document.querySelector('#search-board-items');window.__selectionCommitCount=(window.__qaNarrowCommits||[]).length;});await query('Synthetic item 1');
  assert.equal(await page.evaluate(()=>window.__selectionInput.isConnected),false);assert.equal(await selection.isChecked(),true);assert.equal(await page.evaluate(()=>(window.__qaNarrowCommits||[]).length),await page.evaluate(()=>window.__selectionCommitCount));
  await selection.press('Space');assert.equal(await selection.isChecked(),false);await clear();await page.evaluate(()=>window.scrollTo(0,0));await settle();
  // Actual pointer opens the native editor while the real changed-query timer is waiting.
  await input.focus();const pendingCell=page.locator('[data-action="inline-cell-start"][data-column-key="record"][data-item-id="'+items[1].id+'"] .board-wrap-cell'),rect=await pendingCell.boundingBox();assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=860,'visible pending editor target');
  const beforePending=await page.evaluate(()=>({n:(window.__qaNarrowEvents||[]).length,commits:(window.__qaNarrowCommits||[]).length}));await page.keyboard.insertText('Synthetic item 1');await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
  await editor.waitFor({timeout:8000});const initialEditor=await editor.inputValue();await page.waitForFunction(n=>(window.__qaNarrowEvents||[]).slice(n).some(e=>e.kind==='defer'&&e.inline),beforePending.n,{timeout:3000});
  assert.equal(await page.evaluate(()=>(window.__qaNarrowCommits||[]).length),beforePending.commits);assert.equal(await editor.inputValue(),initialEditor);await editor.press('Escape');await page.waitForFunction(()=>!document.querySelector('[data-inline-cell-form]'));
  await page.waitForFunction(()=>document.querySelector('#search-board-items')?.value==='Synthetic item 1'&&!document.querySelector('[data-mb71-clear]').hidden,null,{timeout:15000});
  await clear();await page.evaluate(()=>window.scrollTo(0,0));await settle();
  console.log('NARROW_FALLBACK_PASS '+JSON.stringify({selection:true,editor:true,clear:true,events:await page.evaluate(()=>window.__qaNarrowEvents||[])}));
 }else if(noopQualify){
  assert.equal(preflight,false);assert.equal(receiptMode,'valid');
  const candidateArm=!!process.env.PERF_APP_SOURCE;
  const ids=['wm_board_widths_read_v1','wm_board_status_policy_indicators_v1'];
  const receiptDeadline=Date.now()+8000;
  while(ids.some(r=>(receiptAttempts.get(r)||0)<1)&&Date.now()<receiptDeadline)await new Promise(r=>setTimeout(r,20));
  for(const rpc of ids)assert.equal(receiptAttempts.get(rpc),1);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const input=page.locator('#search-board-items');
  const snap=()=>page.evaluate(()=>{
   const field=document.querySelector('#search-board-items'),host=field.closest('.mb71-search'),clear=host.querySelector('[data-mb71-clear]'),opt=host.querySelector('[data-mb71-options]');
   return {toolbar:{value:field.value,defaultValue:field.defaultValue,attribute:field.getAttribute('value'),placeholder:field.placeholder,caret:[field.selectionStart,field.selectionEnd,field.selectionDirection],
      clearHidden:clear.hidden,clearLabel:clear.getAttribute('aria-label'),hasQuery:host.classList.contains('has-query'),optionExpanded:opt.getAttribute('aria-expanded'),panelHidden:host.querySelector('.mb71-search-panel').hidden,focused:document.activeElement===field},
     menus:[...document.querySelectorAll('details[name="mb-board-toolbar"]')].map(e=>({summary:e.querySelector('summary')?.textContent.trim(),aria:e.querySelector('summary')?.getAttribute('aria-label'),open:e.open})),
     tables:[...document.querySelectorAll('table.board-table-custom')].map(e=>({group:e.dataset.groupId,rowcount:e.getAttribute('aria-rowcount'),rows:[...e.querySelectorAll('tbody tr[data-bulk-row]')].map(r=>({id:r.dataset.bulkRow,text:r.textContent.trim(),rowindex:r.getAttribute('aria-rowindex'),search:r.getAttribute('data-search'),
     aria:[...r.querySelectorAll('[aria-label]')].map(el=>[el.tagName,el.getAttribute('aria-label'),el.hidden]),marks:[...r.querySelectorAll('mark')].map(el=>el.textContent)}))})),
     groups:[...document.querySelectorAll('.group-heading[data-group-id]')].map(g=>[g.dataset.groupId,g.dataset.groupCollapsed,g.textContent.trim()])};
  });
  const initial=await snap();
  await input.focus();
  await page.evaluate(()=>{window.__qualOriginal=document.querySelector('#search-board-items');window.__qualRows=[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')];window.__qualMounts=window.__mounts;document.addEventListener('input',e=>{if(e.isTrusted&&e.target?.id==='search-board-items')window.__qualCaret=[e.target.selectionStart,e.target.selectionEnd,e.target.selectionDirection];},true);});
  const beforeGesture=calls.length;
  await page.keyboard.type('S');
  await page.waitForFunction(()=>{const i=document.querySelector('#search-board-items');return i?.value==='S'&&i.defaultValue==='S'&&!i.closest('.mb71-search').querySelector('[data-mb71-clear]').hidden},null,{timeout:15000});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const first=await snap(),firstIdentity=await page.evaluate(()=>({input:window.__qualOriginal===document.querySelector('#search-board-items'),rows:window.__qualRows.every((r,i)=>r===document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')[i]),mountDelta:window.__mounts-window.__qualMounts}));
  assert.deepEqual(first.tables,initial.tables,'same logical and mounted row semantics');assert.deepEqual(first.groups,initial.groups);assert.deepEqual(first.menus,initial.menus,'hidden Filter count and all toolbar menu summaries/ARIA unchanged');
  assert.deepEqual({...first.toolbar,caret:first.toolbar.caret.slice(0,2)},{value:'S',defaultValue:'S',attribute:'S',placeholder:'Search this board',caret:[1,1],clearHidden:false,clearLabel:'Clear search',hasQuery:true,optionExpanded:'false',panelHidden:true,focused:true});
  if(candidateArm)assert.deepEqual(first.toolbar.caret,await page.evaluate(()=>window.__qualCaret),'exact typed caret direction retained');
  assert.equal(firstIdentity.input,candidateArm,'same-shape candidate must preserve native input; deployed baseline remounts');
  if(candidateArm)assert.equal(firstIdentity.rows,true,'same-shape candidate preserves actual mounted row elements');
  assert.equal(firstIdentity.mountDelta,candidateArm?0:1,'one deployed native redraw, zero no-op candidate redraws');
  // Insert a leading space: native trim semantics keep all exact rows; caret stays before S.
  await page.evaluate(()=>window.__qualSecond=document.querySelector('#search-board-items'));
  await page.keyboard.press('Home');await page.keyboard.type(' ');
  await page.waitForFunction(()=>{const i=document.querySelector('#search-board-items');return i?.value===' S'&&i.defaultValue===' S'},null,{timeout:15000});
  const second=await snap();
  assert.deepEqual(second.tables,initial.tables);assert.deepEqual(second.groups,initial.groups);assert.deepEqual(second.menus,initial.menus);
  assert.equal(second.toolbar.value,' S');assert.equal(second.toolbar.attribute,' S');assert.deepEqual(second.toolbar.caret.slice(0,2),[1,1]);assert.equal(second.toolbar.focused,true);
  if(candidateArm)assert.deepEqual(second.toolbar.caret,await page.evaluate(()=>window.__qualCaret),'leading-space caret direction retained');
  assert.equal(await page.evaluate(()=>window.__qualSecond===document.querySelector('#search-board-items')),candidateArm);
  assert.equal(calls.length,beforeGesture,'same-shape trusted search must not add RPCs');
  console.log('NOOP_EQUIVALENCE_PASS '+JSON.stringify({candidateArm,width,total:TOTAL,initial,first,second,firstIdentity}));
  // Changing actual matching IDs must retain the native redraw path.
  await page.evaluate(()=>window.__qualChanged=document.querySelector('#search-board-items'));
  await page.keyboard.press('ControlOrMeta+A');await page.keyboard.insertText('Synthetic item 13');
  const expected=items.filter(i=>i.title.includes('Synthetic item 13')).map(i=>i.id);
  await page.waitForFunction(({value,count})=>document.querySelector('#search-board-items')?.value===value&&document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]').length===count,{value:'Synthetic item 13',count:expected.length},{timeout:15000});
  assert.equal(await page.evaluate(()=>window.__qualChanged.isConnected),false,'changed projection retains native render');
  assert.deepEqual(await page.locator('table.board-table-custom tbody tr[data-bulk-row]').evaluateAll(rs=>rs.map(r=>r.dataset.bulkRow)),expected,'exact changed IDs and order');
  await page.evaluate(()=>window.__qualClear=document.querySelector('#search-board-items'));await page.locator('[data-mb71-clear]').click();
  await page.waitForFunction(n=>document.querySelector('#search-board-items')?.value===''&&document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===n,MOUNTED,{timeout:15000});
  assert.equal(await page.evaluate(()=>window.__qualClear.isConnected),false,'Clear stays native');
  const restored=await snap();assert.deepEqual(restored.tables,initial.tables);assert.deepEqual(restored.groups,initial.groups);assert.deepEqual(restored.menus,initial.menus);
  assert.equal(restored.toolbar.clearHidden,true);assert.equal(restored.toolbar.hasQuery,false);assert.equal(restored.toolbar.defaultValue,'');
  // Selection changes after the native snapshot are guarded fallback, not skipped.
  const selection=page.locator('[data-board-select-item="'+items[0].id+'"]');await selection.click();
  await page.waitForFunction(id=>document.querySelector('[data-board-select-item="'+id+'"]')?.checked,items[0].id,{timeout:4000});
  await input.focus();await page.evaluate(()=>window.__qualSelection=document.querySelector('#search-board-items'));await page.keyboard.type('S');
  await page.waitForFunction(()=>!window.__qualSelection.isConnected&&document.querySelector('#search-board-items')?.value==='S',null,{timeout:15000});
  assert.equal(await selection.isChecked(),true);await selection.press('Space');assert.equal(await selection.isChecked(),false);
  await page.locator('[data-mb71-clear]').click();
  await page.waitForFunction(n=>document.querySelector('#search-board-items')?.value===''&&document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===n,MOUNTED,{timeout:15000});
  console.log('NOOP_NATIVE_FALLBACK_PASS '+JSON.stringify({changedIds:expected,clear:true,selectionRestored:true}));
 }else if(!preflight){
 const cdp=await context.newCDPSession(page),query='Synthetic item 13',MATCH=items.filter(i=>i.title.includes(query)).length;
 await page.waitForFunction(()=>{const b=document.querySelector('[data-r135-count]');return b?.textContent==='3'&&!b.hidden&&b.getAttribute('aria-label')==='3 subitems'},null,{timeout:15000});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.locator('#search-board-items').focus();
 const styles=()=>page.evaluate(()=>{
  const el=document.querySelector('.mb71-search'),field=el.querySelector('.mb71-search-field'),input=el.querySelector('#search-board-items'),clear=el.querySelector('[data-mb71-clear]');
  const f=getComputedStyle(field),i=getComputedStyle(input),c=getComputedStyle(clear);
  return {width:el.getBoundingClientRect().width,height:field.getBoundingClientRect().height,background:f.backgroundColor,border:f.borderColor,inputFont:i.fontFamily,inputSize:i.fontSize,clearDisplay:c.display};
 });
 if(receiptMode==='malformed-first'){
  // Purposefully reject initial receipts, then test the same first user query
  // in both arms. It must use the existing legacy redraw/retry, not defer the read.
  await page.evaluate(()=>window.__failedReceiptInput=document.querySelector('#search-board-items'));
  await page.keyboard.type('S');
  await page.waitForFunction(()=>!window.__failedReceiptInput.isConnected&&document.querySelector('#search-board-items')?.value==='S',null,{timeout:15000});
  const deadline=Date.now()+8000;
  while(['wm_board_widths_read_v1','wm_board_status_policy_indicators_v1'].some(r=>(receiptAttempts.get(r)||0)<2)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,30));
  for(const r of ['wm_board_widths_read_v1','wm_board_status_policy_indicators_v1'])assert.equal(receiptAttempts.get(r),2,'First search retries rejected receipt: '+r);
  await page.locator('[data-mb71-clear]').click();
  await page.waitForFunction(n=>document.querySelector('#search-board-items')?.value===''&&document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===n,MOUNTED,{timeout:15000});
  await page.locator('#search-board-items').focus();
  console.log('FAILED_RECEIPT_LEGACY_RETRY_PASS');
 }
 const emptyStyles=await styles();
 await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-options')),true,'empty Clear must be skipped in keyboard tab order');
 await page.locator('#search-board-items').focus();
 await page.evaluate(()=>{window.samples=[];window.__burstOriginal=document.querySelector('#search-board-items');document.addEventListener('keydown',event=>{
   if(!event.isTrusted||event.target.id!=='search-board-items'||event.key.length!==1)return;
   const record={key:event.key,inputQueue:performance.now()-event.timeStamp};window.samples.push(record);
   requestAnimationFrame(()=>requestAnimationFrame(()=>record.inputToPaint=performance.now()-event.timeStamp));},true);});
 if(process.env.CAUSAL_TIMING==='1')await page.evaluate(({query,expected})=>{
   const data={origin:performance.timeOrigin,query,expected,overheadMs:0};
   const rows=()=>Array.from(document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]'),r=>r.dataset.bulkRow);
   const exact=(ids)=>ids.length===expected.length&&ids.every((id,i)=>id===expected[i]);
   const mark=(kind,input)=>{if(!data.inputAt||input?.value!==query||data[kind])return;const begin=performance.now();data[kind]=begin;data.overheadMs+=performance.now()-begin;};
   const commit=()=>{if(!data.debounceFired||data.commitAt)return;
     const begin=performance.now(),ids=rows();
     if(!exact(ids)){data.unmatchedCommit=true;return;}
     data.commitAt=begin;data.commitIds=ids;data.overheadMs+=performance.now()-begin;
     requestAnimationFrame(now=>{data.firstFrame=performance.now();data.firstFrameBrowserStamp=now;requestAnimationFrame(now2=>{data.secondFrame=performance.now();data.secondFrameBrowserStamp=now2;const paintedRead=performance.now();data.paintIds=rows();data.overheadMs+=performance.now()-paintedRead;});});
   };
   document.addEventListener('keydown',event=>{
    if(event.isTrusted&&event.target?.id==='search-board-items'&&event.key===query.at(-1)&&window.samples?.length===query.length){
      data.keyStamp=event.timeStamp;data.keyReceivedAt=performance.now();data.trustedKey=true;
    }
   },true);
   document.addEventListener('input',event=>{
    if(event.isTrusted&&event.target?.id==='search-board-items'&&event.target.value===query){
      data.inputStamp=event.timeStamp;data.inputAt=performance.now();data.trustedInput=true;
    }
   },true);
   globalThis.__qaTiming={data,mark,commit};
 },{query,expected:items.filter(i=>i.title.toLowerCase().includes(query.toLowerCase())).map(i=>i.id)});
 if(process.env.INTERMEDIATE_TRACE){await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline,disabled-by-default-v8.cpu_profiler'+(process.env.STYLE_INVALIDATION_TRACE==='1'?',disabled-by-default-devtools.timeline.invalidationTracking':''),transferMode:'ReturnAsStream'});await page.evaluate(()=>window.__qaIntermediate.start());}
 const dispatch=[],dispatchCadence=[],started=Date.now();
 for(const [i,ch] of [...query].entries())dispatch.push(new Promise((done,reject)=>setTimeout(async()=>{
  try {const dispatchAt=Date.now();dispatchCadence.push({index:i,scheduledMs:i*180,actualMs:dispatchAt-started,delayMs:dispatchAt-started-i*180});const timestamp=dispatchAt/1000;await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:ch,text:ch,unmodifiedText:ch,timestamp});if(i===query.length-1)dispatchCadence.at(-1).keyDownAck=Date.now()-started;await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:ch,timestamp:Date.now()/1000});if(i===query.length-1)dispatchCadence.at(-1).keyUpAck=Date.now()-started;done();}catch(error){reject(error);}
 },i*180)));
 await Promise.all(dispatch);const lastDispatch=Date.now();
 await page.waitForFunction(({query,match})=>document.querySelector('#search-board-items')?.value===query&&document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===match,{query,match:MATCH},{timeout:35000});
 const predicateAt=Date.now();const resultLatency=predicateAt-lastDispatch;
 if(process.env.LOCAL_QUERY==='1')assert.equal(await page.locator('[data-mb71-clear]').isVisible(),true);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const causal=process.env.CAUSAL_TIMING==='1'?await page.evaluate(()=>globalThis.__qaTiming.data):null;
 if(causal){
  assert.equal(causal.trustedKey,true);assert.equal(causal.trustedInput,true);
  for(const field of ['keyStamp','keyReceivedAt','inputAt','debounceScheduled','debounceFired','commitAt','firstFrame','secondFrame'])assert.ok(Number.isFinite(causal[field]),field);
  assert.ok(causal.keyReceivedAt>=causal.keyStamp&&causal.inputAt>=causal.keyReceivedAt&&causal.debounceScheduled>=causal.inputAt&&causal.debounceFired>=causal.debounceScheduled&&causal.commitAt>=causal.debounceFired&&causal.firstFrame>=causal.commitAt&&causal.secondFrame>=causal.firstFrame);
  assert.deepEqual(causal.commitIds,causal.expected);assert.deepEqual(causal.paintIds,causal.expected);
  assert.ok(Math.abs(causal.origin+causal.keyStamp-(started+dispatchCadence.at(-1).actualMs))<=25,'CDP send epoch and trusted browser timestamp must agree within 25ms');
  console.log('CAUSAL_RESULT_TIMELINE '+JSON.stringify({causal,started,lastDispatch,predicateAt,lastGesture:dispatchCadence.at(-1),keyToCommit:causal.commitAt-causal.keyStamp,keyToTwoFrames:causal.secondFrame-causal.keyStamp,oldResultLatency:resultLatency}));
 }
 if(process.env.INTERMEDIATE_TRACE){
  const timeline=await page.evaluate(()=>window.__qaIntermediate.stop());
  const ended=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');const {stream}=await ended;
  const chunks=[];let part;do{part=await cdp.send('IO.read',{handle:stream});chunks.push(part.base64Encoded?Buffer.from(part.data,'base64'):Buffer.from(part.data));}while(!part.eof);await cdp.send('IO.close',{handle:stream});
  await writeFile(process.env.INTERMEDIATE_TRACE,Buffer.concat(chunks));
  await writeFile(process.env.INTERMEDIATE_TRACE+'.timeline.json',JSON.stringify(timeline,null,2)+'\n');console.log('INTERMEDIATE_TRACE_CAPTURED '+JSON.stringify({events:timeline.events.length,initial:!!timeline.initial}));
 }
 const samples=await page.evaluate(()=>window.samples);
 assert.equal(samples.map(e=>e.key).join(''),query);assert.equal(samples.length,17);assert.ok(samples.every(e=>Number.isFinite(e.inputToPaint)));
 const stats=await page.evaluate(()=>({noopHits:window.__noopHits||0,stagedHits:window.__stagedHits||0,mounts:window.__mounts,focus:document.activeElement?.id,originalInputConnected:window.__burstOriginal.isConnected}));
 assert.equal(stats.focus,'search-board-items');
 const matchedIds=await page.locator('table.board-table-custom tbody tr[data-bulk-row]').evaluateAll(rows=>rows.map(r=>r.dataset.bulkRow));
 assert.deepEqual(matchedIds,items.filter(i=>i.title.toLowerCase().includes(query.toLowerCase())).map(i=>i.id),'exact result IDs/order');
 if(process.env.STAGED_BOARD==='1'){
  assert.ok(stats.noopHits>0&&stats.stagedHits>0,'actual native stage must execute');assert.equal(stats.originalInputConnected,true);
  await page.evaluate(()=>window.__queryRows=[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')]);
 }

 if(process.env.NARROW_TIMING==='1'){
  const commits=await page.evaluate(()=>window.__qaNarrowCommits||[]);
  console.log('NARROW_TIMED_COMMITS '+JSON.stringify({commits,window:await page.evaluate(()=>window.__qaWindowState?.()),rowReuse:await page.evaluate(()=>window.__qaRowReuseCommits||[]),headingReuse:await page.evaluate(()=>window.__qaHeadingCommits||[]),headingRejects:await page.evaluate(()=>window.__qaHeadingRejects||[])}));
 }
 const queryStyles=await styles();
 await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-clear')),true,'nonempty Clear must be focusable');
 if(process.env.CAUSAL_TIMING==='1')await page.evaluate(()=>document.addEventListener('click',event=>{if(event.isTrusted&&event.target.closest('[data-mb71-clear]'))window.__qaClearClick={stamp:event.timeStamp,receive:performance.now()};},{capture:true}));
 const clearStarted=Date.now();await page.locator('[data-mb71-clear]').click();
 await page.waitForFunction(mounted=>document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===mounted,MOUNTED,{timeout:35000});
 const clearLatency=Date.now()-clearStarted;
 const restoredIds=await page.locator('table.board-table-custom tbody tr[data-bulk-row]').evaluateAll(rows=>rows.map(r=>r.dataset.bulkRow));
 assert.deepEqual(restoredIds,[...items.slice(0,Math.min(FIRST,48)),...items.slice(FIRST)].map(i=>i.id),'exact restored window IDs/order');
 const totalLogical=await page.evaluate(()=>[...document.querySelectorAll('table.board-table-custom')].reduce((n,table)=>n+(table.hasAttribute('aria-rowcount')?Number(table.getAttribute('aria-rowcount'))-1:table.querySelectorAll('tbody tr[data-bulk-row]').length),0));
 assert.equal(totalLogical,TOTAL);
 if(process.env.CAUSAL_TIMING==='1'){
  const clearPaint=await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r({click:window.__qaClearClick,paintAt:performance.now(),query:document.querySelector('#search-board-items')?.value})))));
  assert.ok(clearPaint.click&&clearPaint.paintAt>=clearPaint.click.receive&&clearPaint.query==='');
  console.log('NATIVE_CLEAR_PAINT '+JSON.stringify(clearPaint));
 }
 const retainedAfterClear=process.env.STAGED_BOARD==='1'?await page.evaluate(()=>({input:window.__burstOriginal===document.querySelector('#search-board-items'),rows:window.__queryRows.filter(r=>r.isConnected).length,stagedHits:window.__stagedHits})):null;
 if(retainedAfterClear){assert.equal(retainedAfterClear.input,true);assert.equal(retainedAfterClear.rows,MATCH,'unchanged matching row nodes retained through clear');assert.ok(retainedAfterClear.stagedHits>=2);}

 if(process.env.LOCAL_QUERY==='1')assert.equal(await page.locator('[data-mb71-clear]').isVisible(),false);
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'search-board-items');
 const clearedStyles=await styles();
 assert.deepEqual(clearedStyles,emptyStyles,'Clear must reproduce empty focused native control styling');
 await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-options')),true,'cleared search Tab skips Clear');
 const verticalScroll=[],verticalGeometry=[];
 for(const offset of (TOTAL===138?[110,90,50,0]:[20,15,5,0])){
  const begin=await page.evaluate(({offset,groupId})=>{const body=document.querySelector('table[data-group-id="'+groupId+'"] tbody'),top=body.getBoundingClientRect().top+window.scrollY;
   const rowHeight=body.querySelector('tr[aria-rowindex]')?.getBoundingClientRect().height||36;const t=performance.now();window.scrollTo(0,offset===0?0:top+offset*rowHeight);return t;},{offset,groupId:groups[0].id});
  await page.waitForFunction(({offset,groupId})=>!!document.querySelector('table[data-group-id="'+groupId+'"] tbody tr[aria-rowindex="'+(offset+2)+'"]'),{offset,groupId:groups[0].id},{timeout:20000});
  const reachedId=await page.locator('table[data-group-id="'+groups[0].id+'"] tbody tr[aria-rowindex="'+(offset+2)+'"]').getAttribute('data-bulk-row');assert.equal(reachedId,items[offset].id);
  const end=await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now())))));verticalScroll.push(end-begin);
  verticalGeometry.push(await page.evaluate(({offset,id})=>({offset,id,scrollY,maxScrollY:document.documentElement.scrollHeight-innerHeight}),{offset,id:reachedId}));
 }
 const p95=values=>values.sort((a,b)=>a-b)[Math.ceil(values.length*0.95)-1];
 console.log('ACTUAL_BOARD_NOOP_SCREEN '+JSON.stringify({mode:process.env.KEY_GUARD==='1'?'key-guard':process.env.LOCAL_QUERY==='1'?'local-query':process.env.STAGED_BOARD==='1'?'staged':process.env.PERF_APP_SOURCE?'candidate':'baseline',width,total:TOTAL,revision:process.env.REVISION,run:process.env.RUN,cpuBefore,cpuAfter:cpuSnapshot(),queueP95:p95(samples.map(e=>e.inputQueue)),eventToTwoFramesP95:p95(samples.map(e=>e.inputToPaint)),elapsedMs:Date.now()-started,entryMs:entryEnd-entryStart,resultLatency,clearLatency,verticalScroll,verticalGeometry,totalLogical,retainedAfterClear,emptyStyles,queryStyles,clearedStyles,...stats,samples,dispatchCadence}));
 }else{
  await page.locator('#search-board-items').focus();await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-options')),true);
 }
 // Counts are validated in both lanes. Selection and horizontal rail gestures
 // run only in an independent fresh context, never after the timed burst.
 const countState=await page.evaluate(({first,second,zero})=>[first,second,zero].map(id=>{const b=document.querySelector('[data-r135-count="'+id+'"]');return b&&{text:b.textContent,hidden:b.hidden,label:b.getAttribute('aria-label')};}),{first:items[0].id,second:items[FIRST].id,zero:items[1].id});
 assert.deepEqual(countState,[{text:'3',hidden:false,label:'3 subitems'},{text:'1',hidden:false,label:'1 subitem'},{text:'0',hidden:true,label:'0 subitems'}]);
 if(preflight){
 const railSnapshot=async(stage)=>console.log('FUNCTIONAL_GEOMETRY '+JSON.stringify(await page.evaluate(stage=>{
  const describe=e=>e?{tag:e.tagName,id:e.id,cls:typeof e.className==='string'?e.className:null,role:e.getAttribute('role')}:null;
  const rail=document.querySelector('[data-board-horizontal-rail]'),r=rail?.getBoundingClientRect();
  return {stage,focus:describe(document.activeElement),railTarget:r?describe(document.elementFromPoint(r.x+Math.min(20,r.width/2),r.y+r.height/2)):null,rails:[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].map(e=>({left:e.scrollLeft,max:e.scrollWidth-e.clientWidth,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,clientHeight:e.clientHeight})),scrollY,events:window.__functionalEvents||[],syncEvents:window.__syncEvents||[]};
 },stage)));
 await page.evaluate(()=>{
  window.__functionalEvents=[];
  for(const type of ['pointerdown','pointerup','click','keydown','keyup','scroll','focusin','focusout','change'])document.addEventListener(type,e=>{
   if(window.__functionalEvents.length>=300)return;
   const target=e.target,rail=target?.closest?.('[data-board-horizontal-rail],.board-group-scroll');
   window.__functionalEvents.push({type,t:performance.now(),trusted:e.isTrusted,key:e.key??null,x:e.clientX??null,y:e.clientY??null,target:target?.tagName??null,targetClass:typeof target?.className==='string'?target.className:null,rail:!!rail,left:rail?.scrollLeft??null,focus:document.activeElement?.className??null});
  },{capture:true,passive:true});
 });
 await railSnapshot('before-selection');
 const beforeGestureReads=calls.length;
 const selection=page.locator('[data-board-select-item="'+items[0].id+'"]');
 const selectionGeometry=()=>selection.evaluate(el=>({rowY:el.getBoundingClientRect().y,hostWidth:document.querySelector('.mb71-search').getBoundingClientRect().width,toolbarHeight:document.querySelector('.board-customize-toolbar').getBoundingClientRect().height}));
 const beforeSelection=await selectionGeometry();
 await selection.evaluate(el=>{window.__selectionChanges=0;el.addEventListener('change',e=>{if(e.isTrusted)window.__selectionChanges++;});});
 await selection.click();await page.waitForFunction(itemId=>{const el=document.querySelector('[data-board-select-item="'+itemId+'"]');return el?.checked&&el.closest('tr').classList.contains('board-row-selected');},items[0].id,{timeout:4000});
 assert.equal(await page.evaluate(()=>window.__selectionChanges),1);
 if(width===390){const after=await selectionGeometry();assert.ok(Math.abs(beforeSelection.rowY-after.rowY)<=1);assert.equal(after.hostWidth,beforeSelection.hostWidth);assert.equal(after.toolbarHeight,beforeSelection.toolbarHeight);}
 const rail=page.locator('[data-board-horizontal-rail]');
 await railSnapshot('selected');
 await rail.press('ArrowRight');await page.waitForFunction(()=>{const r=document.querySelector('[data-board-horizontal-rail]'),x=r.scrollLeft;return Math.abs(x-40)<=1&&[...document.querySelectorAll('.board-group-scroll')].every(e=>Math.abs(e.scrollLeft-Math.min(x,e.scrollWidth-e.clientWidth))<=1);},null,{timeout:4000});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 assert.ok(await rail.evaluate(el=>Math.abs(el.scrollLeft-40)<=1));
 await railSnapshot('right-settled');
 await rail.press('ArrowLeft');await page.waitForFunction(()=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].every(e=>e.scrollLeft===0),null,{timeout:4000});
 await railSnapshot('zero-synced');
 assert.equal(await selection.isChecked(),true);await selection.press('Space');assert.equal(await selection.isChecked(),false);assert.equal(await selection.evaluate(el=>el.closest('tr').classList.contains('board-row-selected')),false);
 await railSnapshot('restored');
 console.log('FUNCTIONAL_GESTURE_RPC '+JSON.stringify(calls.slice(beforeGestureReads)));
 assert.equal(calls.length,beforeGestureReads,'No additional RPC during fresh functional gestures');
 console.log('TRUSTED_RAIL_ACCEPTANCE '+JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].map(e=>({left:e.scrollLeft,max:e.scrollWidth-e.clientWidth})))));
 console.log('COUNT_SELECTION_ACCEPTANCE '+JSON.stringify({counts:countState,selectionRestored:true}));
 }else console.log('TIMING_COUNT_ACCEPTANCE '+JSON.stringify({counts:countState}));
 const reads=calls.filter(x=>x.loaded).map(x=>x.rpc);
 const nonCore=calls.filter(c=>c.receipt!==undefined);
 console.log('NON_CORE_RECEIPTS '+JSON.stringify({receiptMode,nonCore}));if(process.env.PROVENANCE==='1')console.log('REQUEST_PROVENANCE '+JSON.stringify(await page.evaluate(()=>window.__requestProvenance||[])));
 if(receiptMode==='valid')for(const rpc of ['wm_board_widths_read_v1','wm_board_status_policy_indicators_v1'])assert.equal(nonCore.filter(c=>c.rpc===rpc).length,1,'Stable successful receipt is read once: '+rpc);
 if(receiptMode==='malformed-first')for(const rpc of ['wm_board_widths_read_v1','wm_board_status_policy_indicators_v1']){
  const attempts=nonCore.filter(c=>c.rpc===rpc);assert.equal(attempts.length,2,'Retry after rejected receipt then success: '+rpc);assert.equal(attempts[0].receipt,false);assert.ok(attempts[1].receipt);
 }
 const syncEvents=await page.evaluate(()=>window.__syncEvents||[]);
 const coreTimeline=calls.filter(x=>x.loaded&&['wm_get_board_shell','wm_get_board_items_page','wm_board_group_view_read'].includes(x.rpc));
 console.log('CORE_READ_TIMELINE '+JSON.stringify({syncEvents,coreTimeline}));
 for(const name of ['wm_get_board_shell','wm_get_board_items_page','wm_board_group_view_read']){
  const core=coreTimeline.filter(x=>x.rpc===name);
  assert.ok(core.length>=1,name);
  if(preflight||!syncEvents.length)assert.equal(core.length,1,name);
  else {
   assert.ok(core.length<=1+syncEvents.length,'Unattributed core read '+name);
   for(let i=1;i<core.length;i++){assert.deepEqual(core[i].args,core[0].args);assert.ok(syncEvents.some(e=>['poll','focus'].includes(e.reason)&&e.at>=core[i-1].at&&e.at<=core[i].at),'Core read lacks intervening refresh event');}
  }
 }
 assert.ok(!reads.some(name=>/wm_board_group_view_set|wm_set_board_cell|wm_create|wm_delete|wm_board_group_cas/.test(name)),reads.join(','));
 assert.deepEqual(errors,[]);
 let pendingRoute=null;
 if(narrowQualify){
  await page.locator('#search-board-items').focus();
  pendingRoute=await page.evaluate(()=>({events:(window.__qaNarrowEvents||[]).length,commits:(window.__qaNarrowCommits||[]).length}));
  await page.keyboard.insertText('Synthetic item 1');
 }
 const navigationStart=await page.evaluate(()=>{const start=performance.now();location.hash='#/overview';return start;});
 await page.waitForFunction(()=>!document.head.querySelector('link[data-aps-board-team-theme],link[data-aps-board-essentials]'));
 assert.equal(await page.locator('link[data-aps-board-team-theme],link[data-aps-board-essentials]').count(),0);
 const navigationMs=await page.evaluate(start=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now()-start)))),navigationStart);
 if(pendingRoute){
  await page.waitForFunction(n=>(window.__qaNarrowEvents||[]).slice(n).some(e=>e.kind==='scope-reject'&&e.route==='#/overview'),pendingRoute.events,{timeout:4000});
  assert.equal(await page.evaluate(()=>(window.__qaNarrowCommits||[]).length),pendingRoute.commits);
  assert.equal(await page.locator('#search-board-items').count(),0);
  console.log('NARROW_ROUTE_PASS '+JSON.stringify({events:await page.evaluate(n=>(window.__qaNarrowEvents||[]).slice(n),pendingRoute.events),commits:pendingRoute.commits}));
  viewerOnly=true;const viewerStart=calls.length;await page.evaluate(b=>{location.hash='#/boards/'+b;},boardId);
  await page.waitForFunction(()=>document.querySelector('#search-board-items')&&document.querySelector('table.board-table-custom')&&!document.querySelector('.group-heading [data-group-title]')&&!document.querySelector('.board-table-custom [data-action="inline-cell-start"]'),null,{timeout:25000});
  if(await page.locator('#search-board-items').inputValue())await page.locator('[data-mb71-clear]').click();
  await page.waitForFunction(()=>document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]').length===56,null,{timeout:15000});
  const readonlyCalls=calls.slice(viewerStart).filter(c=>c.rpc==='work_board_access');
  assert.deepEqual([...new Set(readonlyCalls.map(c=>c.args.p_required))].sort(),['edit','manage','view']);
  await page.locator('#search-board-items').focus();await page.keyboard.insertText('Synthetic item 1');
  await page.waitForFunction(ids=>JSON.stringify([...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow))===JSON.stringify(ids),items.filter(i=>i.title.includes('Synthetic item 1')).map(i=>i.id),{timeout:15000});
  assert.equal(await page.locator('.group-heading [data-group-title],.board-table-custom [data-action="inline-cell-start"]').count(),0);
  assert.ok(!calls.slice(viewerStart).some(c=>/wm_board_group_view_set|wm_set_board_cell|wm_create|wm_delete|wm_board_group_cas/.test(c.rpc)));
  console.log('HEADING_VIEWER_SCOPE_PASS '+JSON.stringify({edit:false,manage:false,view:true,matched:49,checkedAccess:readonlyCalls.map(c=>c.args.p_required)}));

 }
 if(process.env.PROVENANCE==='1')console.log('WINDOW_PROVENANCE '+JSON.stringify(await page.evaluate(()=>({events:window.__windowProvenance||[],lateRequests:window.__requestProvenance||[],sync:window.__syncEvents||[]}))));
 console.log('ALL_RPC_TIMELINE '+JSON.stringify(calls));console.log('CONTEXT_DIAGNOSTICS '+JSON.stringify(await page.evaluate(()=>window.__qaReadContextDiagnostics?.()||[])));if(process.env.AUTH_PROVENANCE==='1'){const origins=await page.evaluate(()=>window.__qaAuthOrigins||[]);console.log('AUTH_RPC_ORIGINS '+JSON.stringify(origins));console.log('AUTH_RPC_PROVENANCE_TIMELINE '+JSON.stringify(calls));}
 console.log('BOARD_TEAM_LAYOUT_MOUNT_PASS '+JSON.stringify({width,...actual,navigationMs,coreArgs:coreTimeline.map(({rpc,args})=>({rpc,args})),reads:reads.length,rpcCounts:Object.fromEntries([...new Set(reads)].sort().map(name=>[name,reads.filter(r=>r===name).length]))}));
 }catch(e){if(process.env.AUTH_PROVENANCE==='1')console.log('AUTH_RPC_ORIGINS_FAILURE '+JSON.stringify({origins:await page.evaluate(()=>window.__qaAuthOrigins||[]).catch(()=>[]),calls}));if(process.env.PREFLIGHT==='1'||process.env.NARROW_QUALIFY==='1')console.log('FUNCTIONAL_FAILURE_GEOMETRY '+JSON.stringify(await page.evaluate(()=>({focus:{tag:document.activeElement?.tagName,id:document.activeElement?.id,cls:document.activeElement?.className},rail:[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].map(el=>({left:el.scrollLeft,max:el.scrollWidth-el.clientWidth,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,clientHeight:el.clientHeight,rect:el.getBoundingClientRect().toJSON()})),scrollY,events:window.__functionalEvents||[],syncEvents:window.__syncEvents||[]})).catch(error=>({snapshotError:error.message}))));console.log('FIXTURE_FAILURE',e.message,JSON.stringify(calls.slice(-25)),errors);throw e}finally{await context.close();}
 }
}finally{await browser.close();}
