/** Candidate-only transforms. The reference page and production sources remain unchanged. */
function replaceOnce(code,before,after){
 if(code.split(before).length!==2)throw Error('TimeTracker overlap trial source drift: '+before.slice(0,90));
 return code.replace(before,()=>after);
}

export function overlapClockLogHost(code){
 code=replaceOnce(code,'const key=ttPrefetchKey(),boardId=state.boardId;',
  'const key=ttPrefetchKey(),boardId=state.boardId,token=auth.accessToken;');
 code=replaceOnce(code,'function scheduleTimeTrackerDetailPrefetch(snapshot){',
  'function scheduleTimeTrackerDetailPrefetch(snapshot,{nativeContext=null,startNow=false,startupReads=null}={}){');
 code=replaceOnce(code," if(snapshot?.status!=='VERIFIED_READ'||snapshot.clockOnly!==true||snapshot.ojtRoster?.mode==='SHARED_LOGIN')return;",
  " if(startNow?(!nativeContext||isSharedOjtActor()):\n    (snapshot?.status!=='VERIFIED_READ'||snapshot.clockOnly!==true||snapshot.ojtRoster?.mode==='SHARED_LOGIN'))return;");
 code=replaceOnce(code,'const entry={key,at:0,promise:null};','const entry={key,token,at:0,promise:null};');
 code=replaceOnce(code,'if(ttDetailPrefetch!==entry||ttPrefetchKey()!==key||!auth.isSignedIn)return;',
  'if(ttDetailPrefetch!==entry||ttPrefetchKey()!==key||!auth.isSignedIn||auth.accessToken!==token)return;');
 code=replaceOnce(code,'entry.promise=timeTracker.snapshot(boardId,{clockOnly:false});',
  'entry.promise=timeTracker.snapshot(boardId,{clockOnly:false,nativeContext,startupReads});');
 code=replaceOnce(code,
  " if(typeof requestIdleCallback==='function')requestIdleCallback(start,{timeout:2500});\n else setTimeout(start,1200);",
  " if(startNow)start();\n else if(typeof requestIdleCallback==='function')requestIdleCallback(start,{timeout:2500});\n else setTimeout(start,1200);");
 code=replaceOnce(code,'return entry?.promise&&entry.key===ttPrefetchKey()&&Date.now()-entry.at<=TT_PREFETCH_MAX_AGE_MS?entry.promise:null;',
  `if(!entry?.promise||entry.key!==ttPrefetchKey()||entry.token!==auth.accessToken||
    Date.now()-entry.at>TT_PREFETCH_MAX_AGE_MS)return null;
 const revision=state.ttAttendance?.revision;
 return entry.promise.then(snapshot=>
  snapshot?.status==='VERIFIED_READ'&&!(snapshot.revision<revision)?snapshot:null);`);
 code=replaceOnce(code,'  const snapshot=(prefetched&&await prefetched.catch(()=>null))||await timeTracker.snapshot(state.boardId,{\n   clockOnly,nativeContext\n  });',
  `  const overlap=clockOnly&&nativeContext&&nativeContext.userId===identity&&nativeContext.workspaceId===ws&&
   nativeContext.board?.id===state.boardId&&!isSharedOjtActor();
  const startupReads=overlap?new Map():null;
  const readSnapshot=()=>timeTracker.snapshot(state.boardId,{clockOnly,nativeContext,startupReads});
  const clockRead=overlap?readSnapshot():null;
  if(overlap)scheduleTimeTrackerDetailPrefetch(null,{nativeContext,startNow:true,startupReads});
  const snapshot=(prefetched&&await prefetched.catch(()=>null))||await (clockRead||readSnapshot());`);
 code=replaceOnce(code,'    scheduleTimeTrackerDetailPrefetch(snapshot);',
  "    if(!overlap)scheduleTimeTrackerDetailPrefetch(snapshot);\n    else if(snapshot.status!=='VERIFIED_READ')discardTimeTrackerDetailPrefetch();");
 return replaceOnce(code,
  "   state.ttAttendance=null;clearTimeTrackerOjtSelection();state.ttError=errorMessage(err);\n  }\n }finally{\n  if(run===state.ttRunId&&seq===routeSerial){\n   state.ttReadLoading=false;",
  "   if(clockOnly)discardTimeTrackerDetailPrefetch();\n   state.ttAttendance=null;clearTimeTrackerOjtSelection();state.ttError=errorMessage(err);\n  }\n }finally{\n  if(run===state.ttRunId&&seq===routeSerial){\n   state.ttReadLoading=false;");
}

export function overlapClockLogNative(code){
 code=replaceOnce(code,'async snapshot(boardId,{clockOnly=false,nativeContext=null}={}){',
  'async snapshot(boardId,{clockOnly=false,nativeContext=null,startupReads=null}={}){');
 code=replaceOnce(code,'  const access=await this.access(boardId,{nativeContext,includeDirectory:!clockOnly});',
  `  const token=this.auth.accessToken;
  const access=await this.access(boardId,{nativeContext,includeDirectory:!clockOnly});
  if(startupReads&&this.auth.accessToken!==token){
   if(!clockOnly)deny('Signed TimeTracker session changed during startup');
   startupReads=null;
  }
  // Coalesce only these identical, individually authorized reads within this
  // single Clock/Log startup pair. Nothing is shared across sessions or routes.
  const share=(name,load)=>{
   if(!startupReads)return load();
   if(!startupReads.has(name))startupReads.set(name,load());
   return startupReads.get(name);
  };`);
 code=replaceOnce(code,"  const autoClockoutRead=this.api.rpc('timetracker_auto_clockout_snapshot',{p_board_id:boardId})\n   .then(response=>({response}),error=>({error}));\n  const clockRead=this.attendanceCapability(boardId,access);",
  `  const autoClockoutRead=share('auto-clockout',()=>this.api.rpc('timetracker_auto_clockout_snapshot',{p_board_id:boardId})
   .then(response=>({response}),error=>({error})));
  const clockRead=share('attendance-capability',()=>this.attendanceCapability(boardId,access));`);
 return replaceOnce(code,"  const departmentRead=this.api.rpc('timetracker_employee_department_for_clock',{\n   p_board_id:boardId\n  }).then(response=>({response}),error=>({error}));",
  `  const departmentRead=share('clock-department',()=>this.api.rpc('timetracker_employee_department_for_clock',{
   p_board_id:boardId
  }).then(response=>({response}),error=>({error})));`);
}
