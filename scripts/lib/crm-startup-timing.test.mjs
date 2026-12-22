import assert from 'node:assert/strict';
import test from 'node:test';
import {addStartupProbe, readStartupProfile, summarizeStartupProfiles} from './crm-startup-timing.mjs';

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
});
