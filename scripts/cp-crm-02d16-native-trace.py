"""Generate disposable trace fixture from exact 02D.13 source; no product edit."""
from pathlib import Path
import subprocess
p=Path('scripts/cp-crm-02c6-stable-baseline.mjs')
assert subprocess.check_output(['git','hash-object',str(p)],text=True).strip()=='cb732ca3704aa5b211c86da64bf5494b9ff458d9'
s=p.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new)
# Marker-only wrappers in intercepted JS. No timing condition, scheduler or RPC change.
once(" if(process.env.CAUSAL_TIMING==='1'){\n const start=s.indexOf('function scheduleBoardSearchProjection(')",r""" if(process.env.NATIVE_CAUSAL_TRACE){
  if(process.env.PERF_APP_SOURCE){
   for(const name of ['captureOrdinarySearchNoop','ordinarySearchNoopDataSignature','ordinarySearchNoopViewSignature','ordinarySearchNoopShape','rememberOrdinarySearchGroup','rememberOrdinarySearchFilter']){
    const needle='function '+name+'(';assert.equal(s.split(needle).length,2,needle);
    s=s.replace(needle,'function '+name+'(...args){const token=globalThis.__qaNativeCausal?.begin("'+name+'");try{return '+name+'TraceOriginal(...args);}finally{globalThis.__qaNativeCausal?.end(token);}}\nfunction '+name+'TraceOriginal(');
   }
  }
 }
 if(process.env.CAUSAL_TIMING==='1'){
 const start=s.indexOf('function scheduleBoardSearchProjection(')""")
once("try{return renderFixture();}finally{globalThis.__qaIntermediate?.endRender(qaRenderId);}","const qaNative=globalThis.__qaNativeCausal?.begin('render:'+state.view);try{return renderFixture();}finally{globalThis.__qaIntermediate?.endRender(qaRenderId);globalThis.__qaNativeCausal?.end(qaNative);globalThis.__qaNativeCausal?.maybeCommit(state.view,state.boardItemSearch);}")
once(" const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));"," const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));let nativeTraceCdp=null;")
# Preserve existing typed query, Clear and original predicates. Start trace only after burst.
once(" const clearStarted=Date.now();await page.locator('[data-mb71-clear]').click();",r""" if(process.env.NATIVE_CAUSAL_TRACE){
  nativeTraceCdp=cdp;
  await page.evaluate(expected=>{
   const records=[];let counter=0,phase='clear',active=true,committed=false;
   const point=(name,extra={})=>{const time=performance.now(),mark='aps-native-'+(++counter)+'-'+name;performance.mark(mark);records.push({name,time,mark,phase,...extra});return time;};
   const begin=name=>active?{name,start:point(name+'-start')}:null;
   const end=token=>{if(token)point(token.name+'-end',{durationMs:performance.now()-token.start});};
   const ids=()=>[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow);
   const exact=rows=>rows.length===expected.length&&rows.every((id,i)=>id===expected[i]);
   const maybeCommit=(view,query)=>{
    if(!active||phase!=='clear'||!window.__qaClearClick||committed||view!=='board'||query!=='')return;
    const rows=ids(); if(!exact(rows))return;
    committed=true;point('exact-ids-commit',{ids:rows});
    requestAnimationFrame(()=>{point('commit-first-frame');requestAnimationFrame(()=>point('commit-second-frame',{ids:ids()}));});
   };
   document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('[data-mb71-clear]'))point('trusted-clear-click',{stamp:e.timeStamp});},{capture:true,passive:true});
   globalThis.__qaNativeCausal={begin,end,maybeCommit,point,setPhase(p){phase=p;},stop(){active=false;return{origin:performance.timeOrigin,records,expected};}};
  },[...items.slice(0,Math.min(FIRST,48)),...items.slice(FIRST)].map(i=>i.id));
  await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline,disabled-by-default-v8.cpu_profiler,disabled-by-default-devtools.timeline.invalidationTracking',transferMode:'ReturnAsStream'});
 }
 const clearStarted=Date.now();await page.locator('[data-mb71-clear]').click();""")
once("  console.log('NATIVE_CLEAR_PAINT '+JSON.stringify(clearPaint));","  console.log('NATIVE_CLEAR_PAINT '+JSON.stringify(clearPaint));\n  if(nativeTraceCdp)await page.evaluate(()=>{window.__qaNativeCausal.point('fixture-clear-painted');window.__qaNativeCausal.setPhase('scroll');});")
once(" const navigationStart=await page.evaluate(()=>{const start=performance.now();location.hash='#/overview';return start;});"," const navigationStart=await page.evaluate(()=>{const start=performance.now();window.__qaNativeCausal?.setPhase('navigation');window.__qaNativeCausal?.point('native-navigation-start');location.hash='#/overview';return start;});")
once(" const navigationMs=await page.evaluate(start=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now()-start)))),navigationStart);",r""" const navigationMs=await page.evaluate(start=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now()-start)))),navigationStart);
 if(nativeTraceCdp){
  const timeline=await page.evaluate(()=>{window.__qaNativeCausal.point('native-navigation-painted');return window.__qaNativeCausal.stop();});
  const commit=timeline.records.find(x=>x.name==='exact-ids-commit'),paint=timeline.records.find(x=>x.name==='commit-second-frame');
  assert.deepEqual(commit?.ids,timeline.expected);assert.deepEqual(paint?.ids,timeline.expected);
  const ended=new Promise(resolve=>nativeTraceCdp.once('Tracing.tracingComplete',resolve));await nativeTraceCdp.send('Tracing.end');const {stream}=await ended;
  const chunks=[];let part;do{part=await nativeTraceCdp.send('IO.read',{handle:stream});chunks.push(part.base64Encoded?Buffer.from(part.data,'base64'):Buffer.from(part.data));}while(!part.eof);await nativeTraceCdp.send('IO.close',{handle:stream});
  await writeFile(process.env.NATIVE_CAUSAL_TRACE,Buffer.concat(chunks));await writeFile(process.env.NATIVE_CAUSAL_TRACE+'.timeline.json',JSON.stringify(timeline,null,2)+'\n');
  console.log('NATIVE_CAUSAL_TRACE_CAPTURED '+JSON.stringify({records:timeline.records.length,commit:commit.time,paint:paint.time}));
 }""")
# Auth-only narrow scope, existing source stack recorded unchanged. Insert phase markers
# into test immediately before real re-entry, not app source.
once("  viewerOnly=true;const viewerStart=calls.length;await page.evaluate(b=>{location.hash='#/boards/'+b;},boardId);","  viewerOnly=true;const viewerStart=calls.length;console.log('AUTH_PHASE_VIEWER_REENTER '+JSON.stringify({at:Date.now(),calls:viewerStart}));await page.evaluate(b=>{location.hash='#/boards/'+b;},boardId);")
once("  await page.locator('#search-board-items').focus();await page.keyboard.insertText('Synthetic item 1');","  console.log('AUTH_PHASE_VIEWER_SEARCH '+JSON.stringify({at:Date.now(),calls:calls.length}));await page.locator('#search-board-items').focus();await page.keyboard.insertText('Synthetic item 1');")
Path('scripts/cp-crm-02d16-native-trace.mjs').write_text(s)
