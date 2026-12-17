import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {BROWSER_CHECKS,comparePair,runBatch} from './ci-browser-parallel-pilot.mjs';

test('the comparison runs the same checks exactly once at a bounded concurrency',async()=>{
 const input=BROWSER_CHECKS.slice(0,5);
 let active=0,peak=0;
 const result=await runBatch(input,2,async name=>{
  active++;peak=Math.max(peak,active);
  await wait(5);active--;
  return {name,code:0};
 });
 assert.equal(peak,2);
 assert.deepEqual(result.results.map(x=>x.name),input);
 await assert.rejects(()=>runBatch(input,3,async()=>{}),/one or two/);
});
test('the experiment only qualifies when the same checks all pass',()=>{
 const series={elapsedMs:180,results:[{name:'one',code:0},{name:'two',code:0}]};
 assert.deepEqual(comparePair(series,{...series,elapsedMs:120}),{qualified:true,savedMs:60});
 assert.deepEqual(comparePair(series,{results:[{name:'one',code:0}]}),{qualified:false,savedMs:null});
 assert.deepEqual(comparePair(series,{results:[{name:'one',code:0},{name:'two',code:1}]}),{qualified:false,savedMs:null});
});

test('pilot list matches the production browser acceptance step',async()=>{
 const workflow=await readFile(new URL('../.github/workflows/apsyntra-frontend.yml',import.meta.url),'utf8');
 const block=workflow.split('Verify shared responsive shell, INTRACOM and TimeTracker runtime against the deployed production Worker')[1]?.split('Roll back the Worker if post-deployment acceptance fails')[0];
 assert.ok(block,'production browser acceptance step must exist');
 const exact=[...block.matchAll(/node scripts\/([a-z0-9.-]+\.mjs) /g)].map(match=>match[1]);
 assert.deepEqual(BROWSER_CHECKS,exact);
});
