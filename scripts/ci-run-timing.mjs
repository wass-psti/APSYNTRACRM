/** Read-only timing report from GitHub Actions run and jobs API JSON. */
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export function elapsedSeconds(from,to){
 if(typeof from!=='string'||typeof to!=='string')return null;
 const start=Date.parse(from),end=Date.parse(to);
 return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?(end-start)/1000:null;
}
export function summarizeRun(run,result){
 if(!Number.isSafeInteger(run?.id)||!Array.isArray(result?.jobs))throw Error('Expected a run and its jobs.');
 if((result.total_count??result.jobs.length)!==result.jobs.length)throw Error('Include every page of jobs.');
 for(const job of result.jobs){
  if(job.run_id!==run.id||(job.run_attempt!=null&&job.run_attempt!==run.run_attempt))
   throw Error('Jobs must belong to the same run and attempt.');
 }
 const jobs=result.jobs.map(job=>({
  name:job.name,
  conclusion:job.conclusion??null,
  jobCreatedToStartSeconds:elapsedSeconds(job.created_at,job.started_at),
  runStartToJobStartSeconds:elapsedSeconds(run.run_started_at,job.started_at),
  jobExecutionSeconds:elapsedSeconds(job.started_at,job.completed_at),
  steps:(job.steps??[]).flatMap(step=>{
   const wallSeconds=elapsedSeconds(step.started_at,step.completed_at);
   return wallSeconds===null?[]:[{name:step.name,conclusion:step.conclusion,wallSeconds}];
  })
 }));
 return {
  runId:run.id,attempt:run.run_attempt,headSha:run.head_sha,
  conclusion:run.conclusion??null,
  initialRunCreatedToStartSeconds:run.run_attempt===1?elapsedSeconds(run.created_at,run.run_started_at):null,
  runStartToCompletionSeconds:run.status==='completed'?elapsedSeconds(run.run_started_at,run.updated_at):null,
  jobs
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.length!==4)throw Error('Usage: node scripts/ci-run-timing.mjs <run.json> <jobs.json>');
 const files=await Promise.all(process.argv.slice(2).map(path=>readFile(path,'utf8').then(JSON.parse)));
 console.log(JSON.stringify(summarizeRun(...files),null,2));
}
