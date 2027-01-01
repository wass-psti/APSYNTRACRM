// M6.3 experimental-only browser acceptance. Run after the unchanged M6.2
// Chromium/Workerd certification. No production origin, database or credentials.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const pilot=dirname(fileURLToPath(import.meta.url)),root=resolve(pilot,'../..');
const base='/experiments/board-import-rust',mib=1024*1024;
const originals=[];
for(const dir of ['fixtures','cert-fixtures','cert-malformed-tail']){
  for(const file of (await readdir(resolve(pilot,dir))).filter(f=>f.endsWith('.xlsx')).sort())originals.push({dir,file});
}
assert.equal(originals.filter(x=>x.dir!=='cert-malformed-tail').length,56);
assert.equal(originals.filter(x=>x.dir==='cert-malformed-tail').length,3);
const allowed=new Map([
  ...['browser-worker.mjs','browser-worker-client.mjs','browser-worker-result.mjs','bridge.mjs','wasm-pkg/apsyntra_xlsx_pilot.js','wasm-pkg/apsyntra_xlsx_pilot_bg.wasm'].map(f=>[base+'/'+f,resolve(pilot,f)]),
  ...originals.map(({dir,file})=>[base+'/'+dir+'/'+file,resolve(pilot,dir,file)]),
]);
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(path==='/'){
      res.setHeader('Content-Type','text/html');
      res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Spreadsheet Worker acceptance</title><style>body{font:16px sans-serif;padding:24px} input{font:16px sans-serif;width:min(20em,85vw);height:42px}</style><label for="probe">Interaction probe</label><input id="probe" autocomplete="off"><p id="status">Ready</p>');
      return;
    }
    // Synthetic real Worker faults; not included in the production application.
    if(path===base+'/synthetic-fault-worker.mjs'){
      const mode=new URL(req.url,'http://127.0.0.1').searchParams.get('mode');
      res.setHeader('Content-Type','text/javascript');
      res.end(`self.onmessage=event=>{const d=event.data;if(d.type==="init")self.postMessage({protocol:1,type:"ready",id:d.id,memoryBytes:0});else if(${mode==='fault'})throw Error("Synthetic Worker crash");};`);
      return;
    }
    let filename=allowed.get(path);
    // Existing read-only wizard review imports its actual source modules.
    // Only JS beneath the public frontend tree is available; no API routes.
    if(!filename&&path.startsWith('/frontend/')&&extname(path)==='.js'){
      const publicFile=resolve(root,'.'+path);
      if(publicFile.startsWith(resolve(root,'frontend')+'/'))filename=publicFile;
    }
    if(!filename){res.writeHead(404).end();return}
    res.setHeader('Content-Type',path.endsWith('.wasm')?'application/wasm':/\.m?js$/.test(path)?'text/javascript':'application/octet-stream');
    res.end(await readFile(filename));
  }catch{res.writeHead(500).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const report=(tag,value)=>console.log(tag+' '+JSON.stringify(value));
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
const forbidden=[];
async function open(mode='desktop'){
  const context=await browser.newContext(mode==='mobile'?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1440,height:900}});
  await context.route('**/*',route=>{
    if(route.request().url().startsWith(url+'/'))return route.continue();
    forbidden.push(route.request().url());return route.abort();
  });
  const page=await context.newPage();await page.goto(url);await page.bringToFront();
  await page.evaluate(async base=>{
    window.ref=await import('/frontend/board/import/import-parse.js');
    window.Client=(await import(base+'/browser-worker-client.mjs')).SpreadsheetWorkerClient;
    window.loadFile=async(dir,file)=>new File([await(await fetch(base+'/'+dir+'/'+file)).arrayBuffer()],file);
    window.attempt=async fn=>{try{return await fn()}catch(error){return {error:error.message,name:error.name}}};
    // Same lossless wire equivalence as the original certification: sparse
    // JS raw arrays serialize their absent cells as JSON null.
    window.canonical=value=>JSON.stringify(value,(key,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
      Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
    window.hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(window.canonical(value))))).map(x=>x.toString(16).padStart(2,'0')).join('');
    window.counters={created:0,terminated:0,extracts:0,started:0,transfers:0,parts:0,fallbacks:0};
    window.makeClient=({fault=null,timeoutMs=30_000}={})=>new window.Client({
      timeoutMs,
      workerFactory:()=>{
        window.counters.created++;
        const path=fault==='init'?base+'/missing-worker.mjs':
          fault?base+'/synthetic-fault-worker.mjs?mode='+fault:base+'/browser-worker.mjs';
        const worker=new Worker(path,{type:'module'});
        worker.addEventListener('message',event=>{
          if(event.data?.type==='started'){
            window.counters.started++;
            if(window.trial)window.trial.workerAt=performance.now();
          }else if(event.data?.type==='result-start'&&window.trial){
            window.trial.resultAt=performance.now();
          }else if(event.data?.type==='result-part'){window.counters.parts++}
        });
        const post=worker.postMessage.bind(worker),terminate=worker.terminate.bind(worker);
        worker.postMessage=(data,transfer)=>{
          post(data,transfer);
          if(data.type==='extract'){
            window.counters.extracts++;
            if(data.buffer.byteLength===0)window.counters.transfers++;
            if(window.trial)window.trial.sentAt=performance.now();
          }
        };
        worker.terminate=()=>{window.counters.terminated++;terminate()};
        return worker;
      },
      fallback:async(file,options)=>{window.counters.fallbacks++;if(window.trial)window.trial.fallbackAt=performance.now();return window.ref.parseImportFile(file,options)}
    });
  },base);
  return {context,page};
}
const nearestP95=a=>a.length?[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:Infinity;
let passed=0,workerCalls=0,expectedFallbacks=0,ordinarySelectionPass=false;
const denseHashes=new Map(),responsive=[],idleControls=[],fallbackReports=[],recovery=[];
try{
  // One persistent actual browser Worker across all 59 synthetic workbooks
  // and both original API output modes. No reset after valid/invalid results.
  const parity=await open();
  try{
    await parity.page.evaluate(()=>{window.client=window.makeClient()});
    for(const entry of originals){
      const result=await parity.page.evaluate(async({dir,file})=>{
        const input=await window.loadFile(dir,file),results=[];
        for(const rawRows of [true,false]){
          const options={rawRows,includeRowNumbers:true};
          const expected=await window.attempt(()=>window.ref.parseImportFile(input,options));
          const actual=await window.attempt(()=>window.client.parse(input,options));
          const receipt=window.client.lastReceipt;
          const preflight=input.size===0||input.size>8*1024*1024;
          const exact=window.canonical(expected)===window.canonical(actual);
          const pathPass=preflight?receipt.mode==='javascript-fallback'&&receipt.reason==='unsupported-file':receipt.mode==='wasm-worker';
          results.push({rawRows,exact,pathPass,preflight,memoryBytes:receipt.memoryBytes,mode:receipt.mode,
            hash:!actual.error?await window.hash(actual):null,error:actual.error});
        }
        return results;
      },entry);
      const ok=result.every(x=>x.exact&&x.pathPass&&x.memoryBytes<=128*mib);
      if(ok)passed++;
      workerCalls+=result.filter(x=>!x.preflight).length;
      expectedFallbacks+=result.filter(x=>x.preflight).length;
      if(entry.file==='dense-8000x30.xlsx'||entry.file==='capacity-dense-14000x30.xlsx')denseHashes.set(entry.file,result.find(x=>!x.rawRows)?.hash);
      report('WORKER PARITY CASE',{...entry,passed:ok,results:result});
      assert.ok(ok,'Worker parity failed for '+entry.file);
    }
    const counters=await parity.page.evaluate(()=>({...window.counters}));
    assert.equal(counters.created,1);assert.equal(counters.terminated,0);assert.equal(counters.extracts,workerCalls);
    assert.equal(counters.transfers,workerCalls);assert.equal(counters.started,workerCalls);assert.equal(counters.fallbacks,expectedFallbacks);
    report('WORKER PERSISTENT PARITY',{passed,total:originals.length,workerCalls,expectedFallbacks,counters});
    // Compare actual read-only New Board review logic with the selected
    // second worksheet, explicit header, Item column and inferred types.
    ordinarySelectionPass=await parity.page.evaluate(async()=>{
      const module=await import('/frontend/board/import/spreadsheet-board.js');
      const file=await window.loadFile('fixtures','multi-sheet.xlsx');
      const a=await window.ref.parseImportFile(file,{rawRows:true}),b=await window.client.parse(file,{rawRows:true});
      const review=result=>{
        const sheet=result.sheets[1],choices=module.spreadsheetHeaderChoices(sheet);
        const selected=module.selectSpreadsheetHeader(sheet,choices[0].row),types=module.suggestSpreadsheetTypes(selected,1);
        return {choices,selected,types,review:module.reviewSpreadsheetBoard({sheet:selected,types,name:'Synthetic Worker Pilot',workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',formulaConfirmed:true})};
      };
      return window.canonical(review(a))===window.canonical(review(b));
    });
    assert.ok(ordinarySelectionPass,'New Board worksheet/header/type/review contract changed');
    await parity.page.evaluate(()=>window.client.dispose());
  }finally{await parity.context.close()}

  // Three fresh dedicated Workers (separate from the already-certified
  // runtime cold checks). Actual original bytes and exact output hashes.
  for(let i=0;i<3;i++){
    const cold=await open();
    try{
      const result=await cold.page.evaluate(async()=>{
        const input=await window.loadFile('fixtures','dense-1000x10.xlsx'),client=window.makeClient();
        const output=await client.parse(input),expected=await window.ref.parseImportFile(input);
        const receipt=client.lastReceipt,exact=window.canonical(output)===window.canonical(expected);
        client.dispose();return {receipt,exact,counters:window.counters};
      });
      assert.ok(result.exact&&result.receipt.mode==='wasm-worker'&&result.counters.fallbacks===0);
      report('WORKER COLD',{attempt:i+1,...result});
    }finally{await cold.context.close()}
  }

  async function beginTrial(page,{fallback=false,file='capacity-dense-14000x30.xlsx'}={}){
    await page.locator('#probe').fill('');
    if(fallback)await page.locator('#probe').focus();
    await page.evaluate(async({fallback,file})=>{
      const input=await window.loadFile(file.startsWith('capacity-')?'cert-fixtures':'fixtures',file);
      const client=window.trialClient??(window.trialClient=window.makeClient(fallback?{fault:'init'}:{}));
      const trial={sentAt:0,workerAt:0,resultAt:0,fallbackAt:0,finishedAt:0,done:false,samples:[],computeSamples:[],resultSamples:[],queues:[],frames:[],longTasks:[],trusted:0};
      window.trial=trial;
      const observe=typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes.includes('longtask')?
        new PerformanceObserver(list=>{for(const entry of list.getEntries())trial.longTasks.push({start:entry.startTime,duration:entry.duration})}):null;
      observe?.observe({entryTypes:['longtask']});
      let prior=performance.now();const frame=t=>{
        if(trial.workerAt||trial.fallbackAt)trial.frames.push(t-prior);
        prior=t;if(!trial.done)requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      const listener=event=>{
        if(trial.done||!(trial.workerAt||trial.fallbackAt)||!event.isTrusted)return;
        trial.trusted++;
        const receiving=Boolean(trial.resultAt);
        trial.queues.push(Math.max(0,performance.now()-event.timeStamp));
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          const elapsed=performance.now()-event.timeStamp;
          trial.samples.push(elapsed);
          (receiving?trial.resultSamples:trial.computeSamples).push(elapsed);
        }));
      };
      document.querySelector('#probe').addEventListener('input',listener);
      document.querySelector('#status').textContent='Extracting';
      trial.promise=client.parse(input).then(async result=>{
        trial.finishedAt=performance.now();trial.done=true;
        document.querySelector('#status').textContent='Complete';
        // Hash AFTER the responsiveness interval, not as extraction overhead.
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const completionPaintMs=performance.now()-trial.finishedAt;
        // Let the Long Tasks observer deliver the task that completed the
        // import; time recording ends at the second actual frame above.
        await new Promise(r=>setTimeout(r,0));
        for(const entry of observe?.takeRecords()??[])trial.longTasks.push({start:entry.startTime,duration:entry.duration});
        observe?.disconnect();
        document.querySelector('#probe').removeEventListener('input',listener);
        const start=trial.workerAt||trial.fallbackAt;
        return {receipt:client.lastReceipt,hash:await window.hash(result),trusted:trial.trusted,
          samples:trial.samples,computeSamples:trial.computeSamples,resultSamples:trial.resultSamples,queues:trial.queues,frames:trial.frames,elapsedMs:trial.finishedAt-start,
          workerAt:trial.workerAt,resultAt:trial.resultAt,finishedAt:trial.finishedAt,completionPaintMs,
          longTasks:trial.longTasks.filter(t=>t.start<trial.finishedAt&&t.start+t.duration>start)
            .map(t=>({...t,phase:trial.fallbackAt?'fallback':t.start<trial.resultAt?'compute':'receiving'})),counters:{...window.counters}};
      });
    },{fallback,file});
  }
  async function interact(page,mode,fallback=false){
    const input=page.locator('#probe');
    if(!fallback){
      // Fallback was focused before starting; do not await a main-thread
      // predicate that would exclude the blocked interval.
      await page.waitForFunction(()=>window.trial?.workerAt>0&&!window.trial.done);
      if(mode==='mobile')await input.tap();else await input.click();
    }
    await input.pressSequentially('workerprobe!',{delay:4});
    if(!fallback){
      await page.waitForFunction(()=>window.trial?.resultAt>0&&!window.trial.done);
      await input.pressSequentially('receiving!',{delay:4});
    }
    return page.evaluate(()=>window.trial.promise);
  }
  async function beginIdle(page,{computeMs,receiveMs}){
    await page.locator('#probe').fill('');
    await page.evaluate(({computeMs,receiveMs})=>{
      // Matched no-extraction control in the same viewport/context. Only
      // simulate the two observed intervals; perform identical trusted input.
      const trial={workerAt:performance.now(),resultAt:0,fallbackAt:0,finishedAt:0,done:false,samples:[],computeSamples:[],resultSamples:[],queues:[],frames:[],longTasks:[],trusted:0};
      window.trial=trial;
      const observe=typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes.includes('longtask')?
        new PerformanceObserver(list=>{for(const entry of list.getEntries())trial.longTasks.push({start:entry.startTime,duration:entry.duration})}):null;
      observe?.observe({entryTypes:['longtask']});
      let prior=performance.now();const frame=t=>{
        trial.frames.push(t-prior);prior=t;if(!trial.done)requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      const listener=event=>{
        if(trial.done||!event.isTrusted)return;
        trial.trusted++;
        const receiving=Boolean(trial.resultAt);
        trial.queues.push(Math.max(0,performance.now()-event.timeStamp));
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          const elapsed=performance.now()-event.timeStamp;trial.samples.push(elapsed);
          (receiving?trial.resultSamples:trial.computeSamples).push(elapsed);
        }));
      };
      document.querySelector('#probe').addEventListener('input',listener);
      trial.promise=new Promise(resolve=>setTimeout(()=>{
        trial.resultAt=performance.now();
        setTimeout(async()=>{
          trial.finishedAt=performance.now();trial.done=true;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const completionPaintMs=performance.now()-trial.finishedAt;
          await new Promise(r=>setTimeout(r,0));
          for(const entry of observe?.takeRecords()??[])trial.longTasks.push({start:entry.startTime,duration:entry.duration});
          observe?.disconnect();document.querySelector('#probe').removeEventListener('input',listener);
          resolve({trusted:trial.trusted,samples:trial.samples,computeSamples:trial.computeSamples,resultSamples:trial.resultSamples,
            queues:trial.queues,frames:trial.frames,longTasks:trial.longTasks.filter(t=>t.start<trial.finishedAt&&t.start+t.duration>trial.workerAt),
            computeMs:trial.resultAt-trial.workerAt,receiveMs:trial.finishedAt-trial.resultAt,completionPaintMs});
        },receiveMs);
      },computeMs));
    },{computeMs,receiveMs});
  }
  for(const mode of ['desktop','mobile']){
    const trial=await open(mode);
    try{
      for(let i=0;i<3;i++){
        await beginTrial(trial.page);
        const result=await interact(trial.page,mode);
        const p95Input=nearestP95(result.samples),p95Queue=nearestP95(result.queues),p95Frame=nearestP95(result.frames);
        const pass=result.hash===denseHashes.get('capacity-dense-14000x30.xlsx')&&result.computeSamples.length>=6&&result.resultSamples.length>=4&&result.samples.length===result.trusted&&
          p95Input<100&&p95Queue<100&&p95Frame<100&&result.completionPaintMs<100&&result.longTasks.length===0&&result.receipt.maxPartMs<50&&result.receipt.finishMs<50&&
          result.receipt.mode==='wasm-worker'&&result.receipt.generation===1&&result.receipt.memoryBytes<=128*mib&&
          result.counters.created===1&&result.counters.fallbacks===0&&result.counters.transfers===i+1;
        const record={mode,attempt:i+1,pass,p95Input,p95Queue,p95Frame,p95Compute:nearestP95(result.computeSamples),p95Receiving:nearestP95(result.resultSamples),...result};
        responsive.push(record);report('WORKER RESPONSIVENESS',record);
        // Collect all six independent observations even if an earlier one
        // fails. Every one is still required by the final gate.
        await beginIdle(trial.page,{computeMs:result.resultAt-result.workerAt,receiveMs:result.finishedAt-result.resultAt});
        let idle;
        try{idle=await interact(trial.page,mode)}
        catch(error){
          // A diagnostic control cannot convert a failed Worker gate to pass.
          // Preserve unavailable samples and continue the required trials.
          idle={error:String(error).slice(0,300),samples:[],queues:[],frames:[],longTasks:[],trusted:0};
        }
        const idleRecord={mode,attempt:i+1,p95Input:nearestP95(idle.samples),p95Queue:nearestP95(idle.queues),p95Frame:nearestP95(idle.frames),...idle};
        idleControls.push(idleRecord);report('WORKER MATCHED IDLE CONTROL',idleRecord);
      }
      const modeResults=responsive.filter(x=>x.mode===mode);
      assert.equal(modeResults[2].receipt.memoryBytes,modeResults[1].receipt.memoryBytes,'Persistent Worker memory did not stabilize');
      await trial.page.evaluate(()=>window.trialClient.dispose());
    }finally{await trial.context.close()}
    // Separate legacy fallback timing. The fallback is intentionally not
    // claimed non-blocking; retain exact pre-existing JS extraction semantics.
    const fallback=await open(mode);
    try{
      await beginTrial(fallback.page,{fallback:true,file:'dense-8000x30.xlsx'});
      const result=await interact(fallback.page,mode,true);
      const record={mode,p95Input:nearestP95(result.samples),p95Queue:nearestP95(result.queues),p95Frame:nearestP95(result.frames),...result};
      fallbackReports.push(record);report('WORKER FALLBACK RESPONSIVENESS',record);
      assert.equal(result.hash,denseHashes.get('dense-8000x30.xlsx'));
      assert.equal(result.receipt.mode,'javascript-fallback');assert.equal(result.counters.fallbacks,1);assert.equal(result.counters.terminated,1);
      await fallback.page.evaluate(()=>window.trialClient.dispose());
    }finally{await fallback.context.close()}
  }

  // Real Worker termination after transferable input, one fallback on
  // timeout/crash, then a fresh healthy instance. No stale reply is accepted.
  const recover=await open();
  try{
    const result=await recover.page.evaluate(async()=>{
      const sample=await window.loadFile('fixtures','dense-1000x10.xlsx'),large=await window.loadFile('cert-fixtures','capacity-dense-14000x30.xlsx');
      const ref=await window.ref.parseImportFile(sample),hash=await window.hash(ref);
      const controller=new AbortController(),client=window.makeClient();
      const pending=window.attempt(()=>client.parse(large,{}, {signal:controller.signal}));
      const start=performance.now();while(window.counters.started===0){if(performance.now()-start>10_000)throw Error('Worker did not start extraction');await new Promise(r=>setTimeout(r,1))}
      const busy=await window.attempt(()=>client.parse(sample));controller.abort();
      const cancelled=await pending,afterCancel={...window.counters},next=await client.parse(sample);
      const cancellation={cancelled,busy,afterCancel,nextHash:await window.hash(next),receipt:client.lastReceipt,counters:{...window.counters}};
      const partialController=new AbortController(),partsBefore=window.counters.parts;
      const partialPromise=window.attempt(()=>client.parse(large,{}, {signal:partialController.signal}));
      const partialStart=performance.now();
      while(window.counters.parts===partsBefore){if(performance.now()-partialStart>20_000)throw Error('Worker did not begin streaming result');await new Promise(r=>setTimeout(r,1))}
      const partiallyReceived=client.active;
      if(!partiallyReceived?.assembler)throw Error('Missing partial result assembler');
      partialController.abort();const partialCancelled=await partialPromise;
      const partialWiped=partiallyReceived.assembler===null&&client.active===null;
      const partialNext=await client.parse(sample);
      const partial={partialCancelled,partialWiped,nextHash:await window.hash(partialNext),receipt:client.lastReceipt,counters:{...window.counters}};
      client.dispose();
      const faults=[];
      for(const mode of ['init','fault','hang']){
        const before={...window.counters},f=window.makeClient({fault:mode,timeoutMs:2000});
        const output=await f.parse(sample,{includeRowNumbers:true});
        const receipt=f.lastReceipt,after={...window.counters};
        faults.push({mode,receipt,hash:await window.hash(output),
          transfers:after.transfers-before.transfers,fallbacks:after.fallbacks-before.fallbacks,terminations:after.terminated-before.terminated});
        f.dispose();
      }
      const csv=new File(['Item,Value\nA,1'],'fixture.csv'),csvClient=window.makeClient(),beforeCsv={...window.counters};
      const csvExpected=await window.ref.parseImportFile(csv),csvActual=await csvClient.parse(csv);
      const csvParity=window.canonical(csvExpected)===window.canonical(csvActual)&&window.counters.created===beforeCsv.created;
      csvClient.dispose();
      return {hash,cancellation,partial,faults,csvParity};
    });
    const c=result.cancellation;
    assert.equal(c.cancelled.name,'AbortError');assert.match(c.busy.error,/already in progress/);
    assert.equal(c.afterCancel.fallbacks,0);assert.equal(c.afterCancel.terminated,1);assert.equal(c.afterCancel.transfers,1);
    assert.equal(c.nextHash,result.hash);assert.equal(c.receipt.generation,2);assert.equal(c.counters.fallbacks,0);
    assert.equal(result.partial.partialCancelled.name,'AbortError');assert.equal(result.partial.partialWiped,true);
    assert.equal(result.partial.nextHash,result.hash);assert.equal(result.partial.receipt.generation,3);assert.equal(result.partial.counters.fallbacks,0);
    for(const f of result.faults){
      assert.equal(f.receipt.mode,'javascript-fallback');assert.equal(f.hash,result.hash);
      assert.equal(f.fallbacks,1);assert.equal(f.terminations,1);
      assert.equal(f.transfers,f.mode==='init'?0:1);
      assert.equal(f.receipt.reason,f.mode==='hang'?'timeout':'worker-error');
    }
    assert.ok(result.csvParity);recovery.push(result);report('WORKER RECOVERY',result);
  }finally{await recover.context.close()}
  assert.equal(forbidden.length,0,'Unexpected non-local request');
  assert.equal(passed,59);assert.equal(responsive.length,6);assert.equal(fallbackReports.length,2);assert.ok(ordinarySelectionPass);
  report('WORKER CERT SUMMARY',{fixtures:59,passed,rawAndSectionParity:true,ordinarySelectionPass,
    responsivePassed:responsive.filter(x=>x.pass).length,idleControls:idleControls.length,coldPassed:3,fallbackPass:true,recoveryPass:true,nonLocalRequests:forbidden.length});
  assert.ok(responsive.every(x=>x.pass),'Dedicated Worker responsiveness/identity gate failed');
}finally{await browser.close();server.close()}
