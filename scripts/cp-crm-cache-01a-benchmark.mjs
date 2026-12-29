/**
 * CP-CRM-CACHE-01A — six alternating pairs against a specified prior data.js.
 * Usage: node scripts/cp-crm-cache-01a-benchmark.mjs --baseline-ref=<ref>
 * or --baseline-file=/path/to/prior/data.js.
 * This CPU/transport fixture uses real DomainApi code but mock signed replies.
 * It never connects to production or handles real account credentials.
 */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {DomainApi as Candidate} from '../frontend/data.js';

const root=fileURLToPath(new URL('..',import.meta.url));
const arg=process.argv.slice(2).find(value=>/^--baseline-(ref|file)=/.test(value));
if(!arg)throw new Error('Specify --baseline-ref or --baseline-file.');
const input=arg.slice(arg.indexOf('=')+1);
const baselineText=arg.startsWith('--baseline-ref=')
 ?execFileSync('git',['show',input+':frontend/data.js'],{cwd:root,encoding:'utf8'})
 :readFileSync(resolve(input),'utf8');
const temporary=mkdtempSync(join(tmpdir(),'aps-cache-benchmark-'));
try{
 const baselineFile=join(temporary,'baseline.mjs');
 // Preserve the prior module code, resolving its static relative imports to
 // this checkout's unchanged dependencies. The baseline is not committed.
 const source=baselineText.replace(/from (['"])(\.\/[^'"]+)\1/g,(_,quote,name)=>
  'from '+quote+pathToFileURL(join(root,'frontend',name)).href+quote);
 writeFileSync(baselineFile,source);
 const {DomainApi:Baseline}=await import(pathToFileURL(baselineFile).href);

 const id=(prefix,n)=>prefix+'000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const user=id('10',1),workspace=id('10',2),board=id('10',3),group=id('10',4);
 const items=Array.from({length:4950},(_,i)=>({
  id:id('11',i+1),board_id:board,group_id:group,position:i,title:'Fixture item '+i,
  archived_at:i%50===0?'2026-01-01T00:00:00Z':null
 }));
 const columns=Array.from({length:14},(_,i)=>({id:id('12',i+1),type:'text',name:'Field '+i}));
 const archived=items.filter(row=>row.archived_at).length;
 const groupCounts={group_id:group,total_count:items.length,active_count:items.length-archived,archived_count:archived};
 const counts={total_count:items.length,active_count:items.length-archived,archived_count:archived,groups:[groupCounts]};
 const pages=[];
 for(let i=0;i<items.length;i+=200){
  const rows=items.slice(i,i+200),has_more=i+200<items.length;
  pages.push({items:rows,values:rows.flatMap(row=>columns.map(column=>({
   item_id:row.id,column_id:column.id,value:{text:'Fixture item '+row.position}
  }))),has_more,next_cursor:has_more?{id:rows.at(-1).id,position:rows.at(-1).position}:null,
   ...(i===0?{counts}:{})});
 }
 const values=pages.flatMap(page=>page.values);
 const shell={board:{id:board,workspace_id:workspace},groups:[{id:group}],members:[],columns};
 const scope={userId:user,workspaceId:workspace,maxAgeMs:60000};
 const reads=['timetracker_auto_clockout_snapshot','timetracker_employee_department_for_clock','timetracker_late_policy_snapshot'];
 function fixture(Type){
  const calls=[];
  const auth={userId:user,accessToken:'synthetic-signed-context',isSignedIn:true,
   authorized:async(path,options)=>{
    const name=path.split('/').at(-1);
    calls.push({name,options});
    if(name==='wm_get_board_shell')return shell;
    if(name==='wm_get_board_items_page'){
     const pos=options.body.p_after_position;
     return pages[pos==null?0:Math.floor((pos+1)/200)];
    }
    return {fixture:true};
   }};
  return {api:new Type(auth),calls};
 }
 async function pairedHydration(Type){
  const {api,calls}=fixture(Type);
  const started=performance.now();
  const result=await api.boardCachedThrough(board,scope,{itemCount:Infinity});
  const elapsed=performance.now()-started;
  assert.equal(calls.length,26);
  assert.deepEqual(calls.filter(call=>call.name==='wm_get_board_items_page').map(call=>call.options.body.p_after_position),
   [null,...pages.slice(0,-1).map(page=>page.next_cursor.position)]);
  assert.deepEqual(result.items,items);
  assert.deepEqual(result.values,values);
  assert.equal(result.pagination.has_more,false);
  assert.equal(result.pagination.total_count,4950);
  assert.equal(result.pagination.remaining_count,0);
  assert.equal(result.pagination.archived_count,archived);
  result.values[0].value.text='Changed externally';
  const cached=await api.boardCached(board,scope);
  assert.deepEqual(cached.values[0],values[0]);
  assert.equal(calls.length,26);
  const timings=[];let shellRows,shellValues,shellLoaded;
  for(let i=0;i<20;i++){
   const start=performance.now(),result=await api.boardCached(board,{...scope,includeItems:false});
   timings.push(performance.now()-start);
   shellRows=result.items.length;shellValues=result.values.length;shellLoaded=result.pagination.loaded;
  }
  timings.sort((a,b)=>a-b);
  assert.equal(calls.length,26);
  return {elapsed,shellP95:timings[18],shellRows,shellValues,shellLoaded};
 }
 async function repeatedReads(Type){
  const {api,calls}=fixture(Type);
  await api.boardCached(board,scope);
  for(let i=0;i<20;i++){
   for(const name of reads)await api.rpc(name,{p_board_id:board});
   await api.boardCached(board,scope);
  }
  const result={readCalls:calls.filter(call=>reads.includes(call.name)).length,
   boardReads:calls.filter(call=>call.name==='wm_get_board_shell').length,
   invalidations:api.contextReadGeneration};
  const before=calls.length;
  await Promise.all(Array.from({length:10},()=>api.rpc(reads[0],{p_board_id:board})));
  return {...result,overlapCalls:calls.length-before};
 }
 const baselineReads=await repeatedReads(Baseline),candidateReads=await repeatedReads(Candidate);
 assert.deepEqual(candidateReads,{readCalls:60,boardReads:1,invalidations:0,overlapCalls:1});
 assert.equal(baselineReads.readCalls,60);
 const runs=[];
 for(let pair=0;pair<6;pair++){
  const order=pair%2?[['candidate',Candidate],['baseline',Baseline]]:[['baseline',Baseline],['candidate',Candidate]];
  for(const [mode,Type] of order){
   const result=await pairedHydration(Type);
   runs.push({pair,mode,...result});
   console.log(JSON.stringify(runs.at(-1)));
  }
 }
 const median=values=>{const sorted=values.slice().sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;};
 const base=runs.filter(run=>run.mode==='baseline'),candidate=runs.filter(run=>run.mode==='candidate');
 const baselineMedian=median(base.map(run=>run.elapsed)),candidateMedian=median(candidate.map(run=>run.elapsed));
 assert.ok(candidate.every(run=>run.shellRows===0&&run.shellValues===0&&run.shellLoaded===false));
 const report={fixture:'synthetic signed context; actual DomainApi, no network',
  baselineReads,candidateReads,baselineMedian,candidateMedian,
  hydrationReductionPercent:100*(1-candidateMedian/baselineMedian),
  baselineShellP95Median:median(base.map(run=>run.shellP95)),
  candidateShellP95Max:Math.max(...candidate.map(run=>run.shellP95)),
  rows:4950,values:69300,transportReadsPerHydration:26,pairedRuns:6};
 console.log(JSON.stringify(report,null,2));
}finally{rmSync(temporary,{recursive:true,force:true});}
