"""02D.27 marker-only disposable diagnostic. Preserve exact D26 gestures/predicates."""
from pathlib import Path
import hashlib
p=Path('scripts/cp-crm-02d23-timing.mjs')
s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
# Lean search-only timeline with browser-native invalidation tracking in BOTH arms.
# Existing source boundaries are enabled only on candidate, never mutate CSS or timers.
once("devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline,disabled-by-default-v8.cpu_profiler'+(process.env.STYLE_INVALIDATION_TRACE==='1'?',disabled-by-default-devtools.timeline.invalidationTracking':'')","devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline.invalidationTracking'")
# Avoid expensive MutationObserver serialization in the measured callback: actual browser
# invalidation records plus existing source boundary marks are sufficient for attribution.
once("{observeMutations:process.env.STYLE_INVALIDATION_TRACE==='1'}","{observeMutations:false}")
# Source spans for small native Clear only, not query or entry. All original calls preserved.
once(" if(process.env.CAUSAL_TIMING==='1'){\n const start=s.indexOf('function scheduleBoardSearchProjection(')",r""" if(process.env.CLEAR_NATIVE_TRACE){
   const names=['restoreBoardSearch'];
   if(process.env.PERF_APP_SOURCE)names.push('captureOrdinarySearchNoop','ordinarySearchNoopDataSignature','ordinarySearchNoopViewSignature','ordinarySearchNoopShape','rememberOrdinarySearchGroup','rememberOrdinarySearchFilter','tryRestoreOrdinaryClear');
   for(const name of names){
    const needle='function '+name+'(';assert.equal(s.split(needle).length,2,needle);
    s=s.replace(needle,'function '+name+'(...args){const token=globalThis.__qaNativeCausal?.begin("'+name+'");try{return '+name+'TraceOriginal(...args);}finally{globalThis.__qaNativeCausal?.end(token);}}\nfunction '+name+'TraceOriginal(');
   }
 }
 if(process.env.CAUSAL_TIMING==='1'){
 const start=s.indexOf('function scheduleBoardSearchProjection(')""")
once("try{return renderFixture();}finally{globalThis.__qaIntermediate?.endRender(qaRenderId);}","const qaNative=globalThis.__qaNativeCausal?.begin('render:'+state.view);try{return renderFixture();}finally{globalThis.__qaIntermediate?.endRender(qaRenderId);globalThis.__qaNativeCausal?.end(qaNative);globalThis.__qaNativeCausal?.maybeCommit(state.view,state.boardItemSearch);}")
once(" const clearStarted=Date.now();await page.locator('[data-mb71-clear]').click();",r""" if(process.env.CLEAR_NATIVE_TRACE){
  await page.evaluate(expected=>{
   const records=[];let counter=0,active=true,committed=false;
   const point=(name,extra={})=>{const time=performance.now(),mark='aps-native-'+(++counter)+'-'+name;performance.mark(mark);records.push({name,time,mark,...extra});return time;};
   const begin=name=>active?{name,start:point(name+'-start')}:null;
   const end=token=>{if(token)point(token.name+'-end',{durationMs:performance.now()-token.start});};
   const ids=()=>[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow);
   const exact=rows=>rows.length===expected.length&&rows.every((id,i)=>id===expected[i]);
   const maybeCommit=(view,query)=>{
    if(!active||!window.__qaClearClick||committed||view!=='board'||query!=='')return;
    const rows=ids();if(!exact(rows))return;
    committed=true;point('exact-ids-commit',{ids:rows});
    requestAnimationFrame(()=>{point('commit-first-frame');requestAnimationFrame(()=>point('commit-second-frame',{ids:ids()}));});
   };
   document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('[data-mb71-clear]'))point('trusted-clear-click',{stamp:e.timeStamp});},{capture:true,passive:true});
   globalThis.__qaNativeCausal={begin,end,maybeCommit,point,stop(){active=false;return{origin:performance.timeOrigin,records,expected};}};
  },[...items.slice(0,Math.min(FIRST,48)),...items.slice(FIRST)].map(i=>i.id));
  await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing',transferMode:'ReturnAsStream'});
 }
 const clearStarted=Date.now();await page.locator('[data-mb71-clear]').click();""")
once("  console.log('NATIVE_CLEAR_PAINT '+JSON.stringify(clearPaint));",r"""  console.log('NATIVE_CLEAR_PAINT '+JSON.stringify(clearPaint));
  if(process.env.CLEAR_NATIVE_TRACE){
   const timeline=await page.evaluate(()=>{window.__qaNativeCausal.point('fixture-clear-painted');return window.__qaNativeCausal.stop();});
   const commit=timeline.records.find(x=>x.name==='exact-ids-commit'),paint=timeline.records.find(x=>x.name==='commit-second-frame');
   assert.deepEqual(commit?.ids,timeline.expected);assert.deepEqual(paint?.ids,timeline.expected);
   const ended=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');const {stream}=await ended;
   const chunks=[];let part;do{part=await cdp.send('IO.read',{handle:stream});chunks.push(part.base64Encoded?Buffer.from(part.data,'base64'):Buffer.from(part.data));}while(!part.eof);await cdp.send('IO.close',{handle:stream});
   await writeFile(process.env.CLEAR_NATIVE_TRACE,Buffer.concat(chunks));
   await writeFile(process.env.CLEAR_NATIVE_TRACE+'.timeline.json',JSON.stringify(timeline,null,2)+'\n');
   console.log('NATIVE_CAUSAL_TRACE_CAPTURED '+JSON.stringify({records:timeline.records.length,commit:commit.time,paint:paint.time}));
  }""")
p.with_name('cp-crm-02d27-trace.mjs').write_text(s)
