import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile,readdir,stat } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
const pilot=dirname(fileURLToPath(import.meta.url)),root=resolve(pilot,'../..');
const wasm=process.env.PILOT_WASM==='1';
const edge=process.env.PILOT_EDGE_URL;
const files=(await readdir(resolve(pilot,'fixtures'))).filter(f=>f.endsWith('.xlsx')).sort();
const allowed=new Set(['/frontend/board/import/import-parse.js','/frontend/board/import/import-limits.js','/frontend/excel-date-normalization.js','/bridge.mjs','/pilot.wasm','/wasm-pkg/apsyntra_xlsx_pilot.js',...files.map(f=>'/fixtures/'+f)]);
const server=createServer(async(req,res)=>{
  try{
    const p=new URL(req.url,'http://localhost').pathname;
    if(p==='/'){res.setHeader('Content-Type','text/html');res.end('<html><title>Disposable XLSX benchmark</title></html>');return;}
    if(!allowed.has(p)){res.writeHead(404).end();return;}
    const path=p==='/pilot.wasm'?resolve(pilot,'wasm-pkg/apsyntra_xlsx_pilot_bg.wasm'):
      p.startsWith('/fixtures/')||p.startsWith('/wasm-pkg/')||p==='/bridge.mjs'?resolve(pilot,p.slice(1)):resolve(root,p.slice(1));
    res.setHeader('Content-Type',p.endsWith('.wasm')?'application/wasm':p.endsWith('.js')||p.endsWith('.mjs')?'text/javascript':'application/octet-stream');
    res.end(await readFile(path));
  }catch{res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--js-flags=--expose-gc']});
const stats=times=>{const a=[...times].sort((x,y)=>x-y);return {median:+a[Math.floor(a.length/2)].toFixed(2),p95:+a[Math.ceil(a.length*.95)-1].toFixed(2)}};
function equality(a,b){try{assert.deepStrictEqual(a,b);return {parity:true}}catch(e){return {parity:false,difference:String(e.message).slice(0,350)}}}
const shape=a=>a.error?{error:a.error}:{sheets:a.sheets};
let result=[];
try{
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port);
 if(wasm){
   const cold=await page.evaluate(async()=>{const t=performance.now();const {default:init}=await import('/wasm-pkg/apsyntra_xlsx_pilot.js');window.pilot={exports:await init({module_or_path:'/pilot.wasm'})};return {loadInstantiateMs:performance.now()-t,memory:window.pilot.exports.memory.buffer.byteLength}});
   console.log('WASM COLD '+JSON.stringify(cold));
 }
 for(const file of files){
   const path=resolve(pilot,'fixtures',file);
   const isReject=file.startsWith('reject-');
   const js=await page.evaluate(async({file,isReject})=>{
     const {parseImportFile}=await import('/frontend/board/import/import-parse.js');
     const blob=await (await fetch('/fixtures/'+file)).blob(),workbook=new File([blob],file);
     let sheets,times=[],serialization=[],heapAfter=0;
     try{
       for(let i=0;i<(isReject?1:18);i++){
         const start=performance.now();const parsed=await parseImportFile(workbook,{rawRows:true});
         const s=performance.now();const encoded=JSON.stringify(parsed.sheets);sheets=JSON.parse(encoded);
         if(i>=3){times.push(performance.now()-start);serialization.push(performance.now()-s);}
         heapAfter=Math.max(heapAfter,performance.memory?.usedJSHeapSize||0);
       }
       let sections;
       try{sections={sheets:(await parseImportFile(workbook,{rawRows:false})).sheets}}catch(e){sections={error:e.message}}
       return {sheets,sections,times,serialization,heapAfter};
     }catch(e){return {error:e.message}}
   },{file,isReject});
   let native;
   if(!wasm){
     native=JSON.parse(execFileSync(resolve(pilot,'target/release/apsyntra-xlsx-pilot'),[path],{encoding:'utf8',maxBuffer:100*1024*1024,stdio:['ignore','pipe','pipe']}));
   }else{
     native=await page.evaluate(async({file,isReject})=>{
       const {extract}=await import('/bridge.mjs');
       const blob=await (await fetch('/fixtures/'+file)).blob(),workbook=new File([blob],file);
       let result,times=[],decode=[],memory=0,heapAfter=0;
       for(let i=0;i<(isReject?1:18);i++){
         const start=performance.now();
         const encoded=extract(window.pilot,new Uint8Array(await workbook.arrayBuffer()));
         const s=performance.now();result=JSON.parse(encoded);
         if(i>=3){times.push(performance.now()-start);decode.push(performance.now()-s);}
         memory=Math.max(memory,window.pilot.exports.memory.buffer.byteLength);
         heapAfter=Math.max(heapAfter,performance.memory?.usedJSHeapSize||0);
         if(result.error)break;
       }
       return {...result,times,decode,memory,heapAfter};
     },{file,isReject});
   }
   let parity=equality(shape(native),shape(js));
   if(isReject!==Boolean(js.error)){parity={parity:false,difference:'Unexpected baseline acceptance/rejection'}}
   if(parity.parity&&!js.error){
     const actual=await page.evaluate(async sheets=>{
       const {splitWorksheetSections}=await import('/frontend/board/import/import-parse.js');
       try{const result=sheets.flatMap(s=>splitWorksheetSections(s.entries,s.worksheet,s.formulaWarnings));return result.length?{sheets:result}:{error:'Workbook contains no populated worksheets to import.'}}catch(e){return {error:e.message}}
     },native.sheets);
     parity=equality(actual,js.sections);
   }
   const record={file,bytes:(await stat(path)).size,...parity,expectedReject:isReject};
   if(js.error)record.referenceError=js.error;
   else if(native.error)record.candidateError=native.error;
   else{
     record.js=stats(js.times);record.candidate=stats(native.times);
     record.p95ReductionPercent=+(100*(record.js.p95-record.candidate.p95)/record.js.p95).toFixed(1);
     record.jsSerialization=stats(js.serialization);
     if(wasm){record.wasmJsonDecode=stats(native.decode);record.wasmMemoryBytes=native.memory;record.browserHeapSample={js:js.heapAfter,wasm:native.heapAfter}}
   }
   if(wasm&&edge){
     const bytes=await readFile(path),times=[];let output,memory=0;
     for(let i=0;i<(isReject?1:18);i++){
       const start=performance.now();const res=await fetch(edge,{method:'POST',body:bytes});
       assert.equal(res.status,200);output=await res.json();
       if(i>=3)times.push(performance.now()-start);
       memory=Math.max(memory,Number(res.headers.get('x-wasm-memory')));
       if(output.error)break;
     }
     record.edgeParity=equality(shape(output),shape(js)).parity;
     record.edgeMemoryBytes=memory;
     if(times.length){record.edge=stats(times);record.edgeP95ReductionPercent=+(100*(record.js.p95-record.edge.p95)/record.js.p95).toFixed(1)}
   }
   result.push(record);console.log(JSON.stringify(record));
 }
 const passes=result.filter(r=>r.parity&&(!edge||r.edgeParity)).length;
 const dense=result.filter(r=>r.file.startsWith('dense-'));
 const speed=dense.length===2&&dense.every(r=>r.parity&&r.p95ReductionPercent>=30&&(!edge||r.edgeP95ReductionPercent>=30));
 console.log('PILOT SUMMARY '+JSON.stringify({mode:wasm?'wasm':'native',fixtures:result.length,parityPassed:passes,parityFailed:result.length-passes,denseSpeedGate:speed,edgeLocal:Boolean(edge)}));
 if(passes!==result.length||!speed)process.exitCode=1;
}finally{await browser.close();server.close()}
