import assert from 'node:assert/strict';
import test from 'node:test';
import {addStartupProbe, addNativeLoaderProbe, readStartupProfile, summarizeStartupProfiles} from './crm-startup-timing.mjs';

test('startup tracing fails closed on a missing or repeated hook',()=>{
  const hook="startupCriticalPath.end({authenticated:outcome==='AUTHENTICATED'});";
  assert.throws(()=>addStartupProbe('/frontend/app.js',''));
  assert.throws(()=>addStartupProbe('/frontend/app.js',hook.repeat(2)));
  assert.match(addStartupProbe('/frontend/app.js',hook),/__crmSignedStartupTimings/);
  assert.equal(addStartupProbe('/frontend/other.js',hook),hook);
});

test('counts only pre-boot browser responses and measures overlapping reads without adding them',()=>{
  const phases=['session-restore','workspace-authorization','authorized-route'].map((phase,i)=>({phase,durationMs:[10,50,100][i]}));
  const reads=['workspace-context','board-list','bootstrap-role','admin-role'].map((operation,i)=>({
    operation,durationMs:[23,24,22,27][i],startMs:i===0?10:33,endMs:i===0?33:33+[23,24,22,27][i],
  }));
  const raw={readyMs:355,navigation:{responseStart:14,responseEnd:20},startup:{
    entryFromNavigationMs:200,signedReadyFromNavigationMs:360,phases,reads,
  },scripts:[{responseEnd:170,transferSize:414},{responseEnd:290,transferSize:1}]};
  const sample=readStartupProfile(raw,100);
  assert.equal(sample.timings.documentEndToLastScriptResponse,150);
  assert.equal(sample.timings.lastScriptResponseToBootEntry,30);
  assert.equal(sample.timings.workspaceAuthorization,50);
  assert.equal(sample.scriptTransferredBytes,414);
  const summary=summarizeStartupProfiles([sample,readStartupProfile({...raw,readyMs:365},120)]);
  assert.equal(summary.medianMs.usable,360);
  assert.equal(summary.medianMs.scriptCPUAtObservation,110);
  assert.equal(summary.signedReadMedianMs['admin-role'],27);
  assert.throws(()=>readStartupProfile({...raw,startup:{...raw.startup,reads:[]}},100));
  const deferred={...raw,startup:{...raw.startup,reads:reads.filter(r=>r.operation!=='board-list')}};
  assert.doesNotThrow(()=>readStartupProfile(deferred,100,{catalogDeferred:true}));
  assert.throws(()=>readStartupProfile(deferred,100));
  assert.throws(()=>readStartupProfile(raw,100,{catalogDeferred:true}));
});

import {evaluatePairedStartup} from './crm-startup-timing.mjs';
test('paired gate requires 30% on launch, unchanged warm navigation and six actual pairs',()=>{
 const pairs=(a,b,c,d)=>Array.from({length:6},()=>({control:{timings:{usable:a},warmMs:c},candidate:{timings:{usable:b},warmMs:d}}));
 assert.equal(evaluatePairedStartup(pairs(1000,700,100,100)).pass,true);
 assert.equal(evaluatePairedStartup(pairs(1000,701,100,100)).pass,false);
 assert.equal(evaluatePairedStartup(pairs(1000,500,100,101)).pass,false);
 assert.equal(evaluatePairedStartup(pairs(1000,999,100,100),{requireThirtyPercent:false}).pass,true);
 assert.equal(evaluatePairedStartup(pairs(1000,1001,100,100),{requireThirtyPercent:false}).pass,false);
 assert.throws(()=>evaluatePairedStartup(pairs(1000,700,100,100).slice(1)),/six paired/);
});

import {evaluateFollowOn} from './crm-startup-timing.mjs';
test('a faster first destination cannot hide a slower subsequent Log or Reports',()=>{
 const timings=(first,second)=>[{name:'Clock',ms:first},{name:'Log',ms:second}];
 const pairs=Array.from({length:6},()=>({control:{followOn:timings(100,50)},candidate:{followOn:timings(70,55)}}));
 assert.deepEqual(evaluateFollowOn(pairs).map(x=>x.pass),[true,false]);
 pairs[0].candidate.followOn.pop();
 assert.throws(()=>evaluateFollowOn(pairs));
});

test('TradeLink signed shell dispatch is distinct from generic Board loading',async()=>{
  const boardId='tradelink-test',userId='actor',workspaceId='workspace';
  const entry='async function loadBoard(boardId,tab,draftType=null,draftEditId=null,nativeContext=null){ return true; }';
  const snapshot='async function readVisibleBoardSnapshot(boardId,tab,{itemCount=BOARD_ITEM_PAGE_SIZE}={}){ return true; }';
  const state={context:{user_id:userId,workspace_id:workspaceId}};
  const auth={isSignedIn:true,userId};
  const valid={moduleId:'tradelink',userId,workspaceId,board:{id:boardId},detail:{board:{workspace_id:workspaceId}}};
  const observed={mrhLegacyEntryCalls:[]};
  const probe=new Function('globalThis','TRADELINK_BOARD_ID','BOARD_ITEM_PAGE_SIZE','state','auth','nativeApplicationModuleForBoardRoute',
    addNativeLoaderProbe(entry+'\n'+snapshot)+'\nreturn {loadBoard,readVisibleBoardSnapshot};')(
    observed,boardId,25,state,auth,(id,tab)=>id===boardId&&tab==='tradelink'?'tradelink':null);
  await probe.loadBoard(boardId,'tradelink',null,null,valid);
  assert.equal(observed.__crmSignedTradeLinkShellEntries.length,1);
  assert.deepEqual(observed.mrhLegacyEntryCalls,[]);
  for(const invalid of [null,{...valid,userId:'other'},{...valid,workspaceId:'other'},{...valid,detail:{board:{workspace_id:'other'}}}]){
    await probe.loadBoard(boardId,'tradelink',null,null,invalid);
  }
  await probe.loadBoard(boardId,'items',null,null,valid);
  assert.equal(observed.mrhLegacyEntryCalls.length,5);
  await probe.readVisibleBoardSnapshot(boardId,'tradelink');
  assert.equal(observed.__crmGenericBoardSnapshotReads.length,1);
  assert.throws(()=>addNativeLoaderProbe(entry));
  assert.throws(()=>addNativeLoaderProbe(entry+entry+snapshot));
});
