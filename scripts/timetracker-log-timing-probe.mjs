/** Inject only into the disposable staging Worker, equally in both variants. */
function replaceOnce(code,before,after){
 if(code.split(before).length!==2)throw Error('TimeTracker timing probe source drift: '+before.slice(0,90));
 return code.replace(before,()=>after);
}

export function instrumentTimeTrackerLog(code){
 code=replaceOnce(code,' const entry=ttDetailPrefetch;\n ttDetailPrefetch=null;',
  ` const entry=ttDetailPrefetch;
 globalThis.ttStagingLogMark?.('prefetch-take');
 ttDetailPrefetch=null;`);
 code=replaceOnce(code,
  '  // A failed background read is dropped quietly; the normal load runs instead.',
  `  globalThis.ttStagingLogMark?.('prefetch-start');
  if(globalThis.ttStagingLogMark)entry.promise.then(
   ()=>globalThis.ttStagingLogMark?.('prefetch-ready'),
   ()=>globalThis.ttStagingLogMark?.('prefetch-rejected')
  );
  // A failed background read is dropped quietly; the normal load runs instead.`);
 code=replaceOnce(code,
  " restoreTimeTrackerClockPending();\n // Normal Clock loading never probes browser geolocation.",
  ` if(state.ttView==='log')globalThis.ttStagingLogMark?.('log-load-start');
 restoreTimeTrackerClockPending();
 // Normal Clock loading never probes browser geolocation.`);
 code=replaceOnce(code,'  const prefetched=clockOnly?null:takeTimeTrackerDetailPrefetch();',
  `  if(state.ttView==='log')globalThis.ttStagingLogMark?.('log-read-start');
  const prefetched=clockOnly?null:takeTimeTrackerDetailPrefetch();
  if(state.ttView==='log')globalThis.ttStagingLogMark?.(prefetched?'log-cache-await':'log-fallback');`);
 // The baseline URL and bundled candidate have different prefetch paths. In either
 // case, observe an actual fallback only after the retained promise hasn't helped.
 if(code.includes('||await (clockRead||readSnapshot());')){
  code=replaceOnce(code,'||await (clockRead||readSnapshot());',
   "||await (state.ttView==='log'&&globalThis.ttStagingLogMark?.('log-fallback'),clockRead||readSnapshot());");
 }else{
  code=replaceOnce(code,'||await timeTracker.snapshot(state.boardId,{\n   clockOnly,nativeContext\n  });',
   `||await (state.ttView==='log'&&globalThis.ttStagingLogMark?.('log-fallback'),timeTracker.snapshot(state.boardId,{
   clockOnly,nativeContext
  }));`);
 }
 code=replaceOnce(code,'   {state.ttAttendance=snapshot;',
  `   {state.ttAttendance=snapshot;
    if(state.ttView==='log'&&snapshot?.status==='VERIFIED_READ'&&!snapshot.clockOnly)
     globalThis.ttStagingLogMark?.('log-snapshot-ready');`);
 code=replaceOnce(code,
  '   state.ttReadLoading=false;state.ttBusy=false;render();\n    // The first platform reconciliation',
  `   state.ttReadLoading=false;state.ttBusy=false;
   if(state.ttView==='log')globalThis.ttStagingLogMark?.('log-render-start');
   render();
    // The first platform reconciliation`);
 return replaceOnce(code,
  "  if(requiresDetail)await loadTimeTracker();\n  else render();\n  if(next==='clock'&&isSharedOjtActor()){",
  `  if(requiresDetail)await loadTimeTracker();
  else{
   if(next==='log'){
    globalThis.ttStagingLogMark?.('log-existing-full');
    globalThis.ttStagingLogMark?.('log-render-start');
   }
   render();
  }
  if(next==='clock'&&isSharedOjtActor()){`);
}
