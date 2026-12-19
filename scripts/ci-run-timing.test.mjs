import assert from 'node:assert/strict';
import test from 'node:test';
import {elapsedSeconds,summarizeRun} from './ci-run-timing.mjs';
const minute=i=>'2026-01-01T00:0'+i+':00Z';
const run={id:1,run_attempt:1,created_at:minute(0),run_started_at:minute(1),updated_at:minute(5),status:'completed'};
const job={run_id:1,run_attempt:1,name:'browser',created_at:minute(2),started_at:minute(3),completed_at:minute(4)};
test('separates run scheduling, dependency/runner wait, and execution',()=>{
 const a=summarizeRun(run,{total_count:1,jobs:[job]});
 assert.equal(a.initialRunCreatedToStartSeconds,60);
 assert.equal(a.runStartToCompletionSeconds,240);
 assert.equal(a.jobs[0].jobCreatedToStartSeconds,60);
 assert.equal(a.jobs[0].runStartToJobStartSeconds,120);
 assert.equal(a.jobs[0].jobExecutionSeconds,60);
 assert.equal(elapsedSeconds(minute(3),minute(2)),null);
});
test('never mistakes an incomplete run or attempt history for measured queue time',()=>{
 const a=summarizeRun({...run,run_attempt:2,status:'in_progress'},{
  jobs:[{...job,run_attempt:2,completed_at:null,created_at:null}]
 });
 assert.equal(a.initialRunCreatedToStartSeconds,null);
 assert.equal(a.runStartToCompletionSeconds,null);
 assert.equal(a.jobs[0].jobExecutionSeconds,null);
 assert.equal(a.jobs[0].jobCreatedToStartSeconds,null);
 assert.throws(()=>summarizeRun(run,{total_count:2,jobs:[job]}),/every page/);
 assert.throws(()=>summarizeRun(run,{jobs:[{...job,run_attempt:2}]}),/same run and attempt/);
});
