/** Opt-in timing experiment. Never executes in the production release workflow. */
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export const PILOT_ORIGIN='http://127.0.0.1:8791';
export const BROWSER_CHECKS=Object.freeze([
 'verify-cloudflare-responsive-browser.mjs',
 'cp-oi-react-01a-worker-browser.mjs',
 'cp-intracom-ui-03a-worker-browser.mjs',
 'cp-intracom-ui-04a-worker-browser.mjs',
 'cp-crm-fe-mod-01e1-worker-browser.mjs',
 'cp-chatroom-01b-responsive-browser.mjs',
 'cp-chatroom-01c-management-browser.mjs',
 'cp-chatroom-01e-media-browser.mjs',
 'cp-crm-fe-mod-01e2-worker-browser.mjs',
 'cp-crm-fe-mod-02a-worker-browser.mjs',
 'cp-crm-fe-mod-03a-worker-browser.mjs'
]);
export async function runBatch(checks,workers,execute){
 if(!Number.isInteger(workers)||workers<1||workers>2)throw Error('Use one or two workers.');
 const results=new Array(checks.length);
 let cursor=0;
 const started=performance.now();
 async function runLane(){
  while(cursor<checks.length){
   const index=cursor++;
   results[index]=await execute(checks[index]);
  }
 }
 await Promise.all(Array.from({length:workers},runLane));
 return {workers,elapsedMs:Math.round(performance.now()-started),results};
}

function runBrowserCheck(name){
 const started=performance.now();
 return new Promise(resolve=>{
  const child=spawn(process.execPath,[join('scripts',name),PILOT_ORIGIN],{
   env:{...process.env,CI:'true'},
   stdio:['ignore','ignore','ignore']
  });
  const timeout=setTimeout(()=>child.kill('SIGKILL'),120000);
  child.once('error',error=>{
   clearTimeout(timeout);
   resolve({name,code:null,signal:null,error:error.code||'launch_failed',elapsedMs:Math.round(performance.now()-started)});
  });
  child.once('close',(code,signal)=>{
   clearTimeout(timeout);
   resolve({name,code,signal,elapsedMs:Math.round(performance.now()-started)});
  });
 });
}

async function fingerprint(dir){
 const hash=createHash('sha256');
 const files=(await readdir(dir,{recursive:true,withFileTypes:true}))
  .filter(file=>file.isFile()).map(file=>join(file.parentPath,file.name)).sort();
 for(const file of files){
  hash.update(file).update('\0').update(createHash('sha256').update(await readFile(file)).digest());
 }
 return {sha256:hash.digest('hex'),files:files.length};
}

export function comparePair(serial,parallel){
 const list=batch=>batch.results.map(({name})=>name).sort();
 if(JSON.stringify(list(serial))!==JSON.stringify(list(parallel))||
    [...serial.results,...parallel.results].some(row=>row.code!==0))
  return {qualified:false,savedMs:null};
 return {qualified:true,savedMs:serial.elapsedMs-parallel.elapsedMs};
}
await (async()=>{
 if(!process.argv[1]||import.meta.url!==pathToFileURL(process.argv[1]).href)return;
 if(process.argv.length>3)throw Error('Usage: node scripts/ci-browser-parallel-pilot.mjs [rounds]');
 const rounds=Number(process.argv[2]||'2');
 if(!Number.isInteger(rounds)||rounds<1||rounds>3)throw Error('Use 1–3 paired rounds.');
 if(!process.env.CHROME_BIN)throw Error('CHROME_BIN is required.');
 const assetRoot='.cloudflare-build/APSYNTRACRM';
 const before=await fingerprint(assetRoot);
 if(!before.files)throw Error('Package the Worker first.');
 const served=await fetch(PILOT_ORIGIN+'/APSYNTRACRM/',{signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!served.ok||!Buffer.from(await served.arrayBuffer()).equals(await readFile(assetRoot+'/index.html')))
  throw Error('Loopback Worker does not match the packaged entry point.');
 let allQualified=true;
 const comparisons=[];
 for(let round=0;round<rounds;round++){
  // Alternate order to reduce warm-cache bias.
  const order=round%2?[2,1]:[1,2];
  const batches=new Map();
  for(const workers of order){
   const batch=await runBatch(BROWSER_CHECKS,workers,runBrowserCheck);
   batches.set(workers,batch);
   console.log(JSON.stringify({round:round+1,...batch}));
  }
  const outcome=comparePair(batches.get(1),batches.get(2));
  allQualified&&=outcome.qualified;
  comparisons.push(outcome);
 }
 const after=await fingerprint(assetRoot);
 if(before.sha256!==after.sha256)throw Error('Packaged Worker changed during the experiment.');
 console.log(JSON.stringify({build:before,comparisons,qualified:allQualified}));
 if(!allQualified)process.exitCode=1;
})();
