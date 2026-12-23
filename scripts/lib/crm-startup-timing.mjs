import assert from 'node:assert/strict';

export const profileRoutes = Object.freeze({
  Overview: { hash: '#/overview', target: '[data-overview-design] #dashboard-search' },
  'Material Sourcing': { hash: '#/material-sourcing', target: '[data-ms-item] [data-action="board-item-detail"]' },
});

// Modify only strings served by the disposable acceptance server.
export function addStartupProbe(path, source) {
  const patches = {
    '/frontend/app.js': [
      ["startupCriticalPath.end({authenticated:outcome==='AUTHENTICATED'});",
        "startupCriticalPath.end({authenticated:outcome==='AUTHENTICATED'});\n globalThis.__crmSignedStartupTimings=startupCriticalPath.snapshot();"],
    ],
    '/frontend/performance-critical-path.js': [
      ["['workspace-context','board-list','bootstrap-role']", "['workspace-context','board-list','bootstrap-role','admin-role']"],
    ],
  };
  for (const [before, after] of patches[path] || []) {
    assert.equal(source.split(before).length, 2, 'Expected exactly one shared startup timing boundary');
    source = source.replace(before, after);
  }
  return source;
}


/** Distinguish the existing signed TradeLink shell dispatcher from the legacy
 * generic Board-loading path. Only instrument disposable served source. The
 * production authorization guard below remains unchanged. */
export function addNativeLoaderProbe(source) {
  const entry='async function loadBoard(boardId,tab,draftType=null,draftEditId=null,nativeContext=null){';
  const snapshot='async function readVisibleBoardSnapshot(boardId,tab,{itemCount=BOARD_ITEM_PAGE_SIZE}={}){';
  assert.equal(source.split(entry).length,2,'Expected exactly one Board shell entry');
  assert.equal(source.split(snapshot).length,2,'Expected exactly one generic Board snapshot reader');
  const classify=`
 const probeSignedTradeLink=boardId===TRADELINK_BOARD_ID&&tab==='tradelink'&&
  nativeApplicationModuleForBoardRoute(boardId,tab)==='tradelink'&&
  auth.isSignedIn&&auth.userId===state.context?.user_id&&
  nativeContext?.moduleId==='tradelink'&&nativeContext.userId===state.context?.user_id&&
  nativeContext.workspaceId===state.context?.workspace_id&&
  nativeContext.board?.id===boardId&&nativeContext.detail?.board?.workspace_id===state.context?.workspace_id;
 if(probeSignedTradeLink)(globalThis.__crmSignedTradeLinkShellEntries??=[]).push({boardId,tab});
 else globalThis.mrhLegacyEntryCalls.push({boardId,tab});
 `;
  return source.replace(entry,entry+classify).replace(snapshot,snapshot+
    '\n (globalThis.__crmGenericBoardSnapshotReads??=[]).push({boardId,tab});');
}

export function readStartupProfile(raw, cdpScriptMs, {catalogDeferred=false}={}) {
  const { navigation, startup, readyMs, scripts } = raw;
  const { responseStart, responseEnd } = navigation;
  const entry = startup.entryFromNavigationMs;
  const phases = Object.fromEntries(startup.phases.map(({phase, durationMs}) => [phase, durationMs]));
  assert.deepEqual(Object.keys(phases), ['session-restore', 'workspace-authorization', 'authorized-route']);
  const reads = Object.fromEntries(startup.reads.map(({operation, ...span}) => [operation, span]));
  assert.deepEqual(Object.keys(reads), catalogDeferred ? ['workspace-context','bootstrap-role','admin-role'] : ['workspace-context','board-list','bootstrap-role','admin-role']);
  const completedBeforeEntry = scripts.filter(script => script.responseEnd > 0 && script.responseEnd <= entry);
  const lastScriptEnd= Math.max(responseEnd, ...completedBeforeEntry.map(script => script.responseEnd));
  const timings = {
    documentFirstByte: responseStart,
    documentDownload: responseEnd-responseStart,
    documentEndToLastScriptResponse: lastScriptEnd-responseEnd,
    lastScriptResponseToBootEntry: entry-lastScriptEnd,
    bootEntry: entry,
    sessionAndWorkspacePreference: phases['session-restore'],
    workspaceAuthorization: phases['workspace-authorization'],
    authorizedRoute: phases['authorized-route'],
    signedBootEnd: startup.signedReadyFromNavigationMs,
    usable: readyMs,
    scriptCPUAtObservation: cdpScriptMs,
  };
  for (const [name,value] of Object.entries(timings)) assert.ok(Number.isFinite(value)&&value>=0, 'Invalid timing '+name);
  assert.ok(entry <= timings.signedBootEnd && entry <= readyMs, 'Invalid startup order');
  return {timings, reads, scriptCount: completedBeforeEntry.length,
    scriptTransferredBytes: completedBeforeEntry.reduce((sum, script) => sum + script.transferSize, 0)};
}

const median = values => {
  const sorted = values.toSorted((a,b) => a-b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid-1] + sorted[mid]) / 2;
};
const reportNum = value => Math.round(value * 10) / 10;

export function summarizeStartupProfiles(samples) {
  assert.ok(samples.length > 0);
  return {
    sampleCount: samples.length,
    medianMs: Object.fromEntries(Object.keys(samples[0].timings).map(key =>
      [key,reportNum(median(samples.map(sample => sample.timings[key])))])),
    signedReadMedianMs: Object.fromEntries(Object.keys(samples[0].reads).map(key =>
      [key,reportNum(median(samples.map(sample => sample.reads[key].durationMs)))])),
    preBootScriptCount: reportNum(median(samples.map(sample => sample.scriptCount))),
    preBootScriptTransferBytes: reportNum(median(samples.map(sample => sample.scriptTransferredBytes))),
  };
}

// Use the same strict median no-slowdown gate Lex set for signed navigation.
export function evaluatePairedStartup(pairs,{requireThirtyPercent=true}={}){
 assert.equal(pairs.length,6,'Exactly six paired startup runs required');
 const read=(arm,measure)=>pairs.map(pair=>{
  const value=measure==='warm'?pair[arm].warmMs:pair[arm].timings.usable;
  assert.ok(Number.isFinite(value)&&value>0,'Missing measured route duration');return value;
 });
 const coldControl=median(read('control','cold')),coldCandidate=median(read('candidate','cold'));
 const warmControl=median(read('control','warm')),warmCandidate=median(read('candidate','warm'));
 const gain=100*(coldControl-coldCandidate)/coldControl;
 const pass=(requireThirtyPercent?gain>=30:coldCandidate<=coldControl)&&warmCandidate<=warmControl;
 return {samplePairs:pairs.length,requiredLaunchSavingPercent:requireThirtyPercent?30:0,pass,
  coldControlMs:reportNum(coldControl),coldCandidateMs:reportNum(coldCandidate),savingPercent:reportNum(gain),
  warmControlMs:reportNum(warmControl),warmCandidateMs:reportNum(warmCandidate)};
}

// Evaluate every later destination independently; a faster first transition
// cannot conceal a slower Log, OT, Reports or saved-record transition.
export function evaluateFollowOn(pairs){
  assert.equal(pairs.length,6,'Exactly six paired follow-on measurements required');
  const steps=pairs[0].control.followOn.map(step=>step.name);
  assert.ok(steps.length,'At least one follow-on route is required');
  for(const pair of pairs) for(const arm of ['control','candidate']){
    assert.deepEqual(pair[arm].followOn.map(step=>step.name),steps);
    assert.ok(pair[arm].followOn.every(step=>Number.isFinite(step.ms)&&step.ms>0));
  }
  return steps.map((name,index)=>{
    const controlMs=median(pairs.map(pair=>pair.control.followOn[index].ms));
    const candidateMs=median(pairs.map(pair=>pair.candidate.followOn[index].ms));
    return {name,controlMs:reportNum(controlMs),candidateMs:reportNum(candidateMs),pass:candidateMs<=controlMs};
  });
}
