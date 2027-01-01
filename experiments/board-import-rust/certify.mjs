// Disposable runtime certification. No credentials, database, or deployed services.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile,readdir } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const pilot=dirname(fileURLToPath(import.meta.url)),root=resolve(pilot,'../..');
const edge=process.env.PILOT_EDGE_URL;
assert.ok(edge&&new URL(edge).hostname==='127.0.0.1','Local worker required');
const files=(await readdir(resolve(pilot,'cert-fixtures'))).filter(x=>x.endsWith('.xlsx')).sort();
const original=(await readdir(resolve(pilot,'fixtures'))).filter(x=>x.endsWith('.xlsx')).sort();
const extra=(await readdir(resolve(pilot,'cert-malformed-tail'))).filter(x=>x.endsWith('.xlsx')).sort();
assert.equal(extra.length,3,'Supplemental malformed-tail stress suite is incomplete');
const allowed=new Map([
  ['/frontend/board/import/import-parse.js',resolve(root,'frontend/board/import/import-parse.js')],
  ['/frontend/board/import/import-limits.js',resolve(root,'frontend/board/import/import-limits.js')],
  ['/frontend/excel-date-normalization.js',resolve(root,'frontend/excel-date-normalization.js')],
  ['/bridge.mjs',resolve(pilot,'bridge.mjs')],
  ['/pilot.wasm',resolve(pilot,'wasm-pkg/apsyntra_xlsx_pilot_bg.wasm')],
  ['/wasm-pkg/apsyntra_xlsx_pilot.js',resolve(pilot,'wasm-pkg/apsyntra_xlsx_pilot.js')],
  ...files.map(f=>['/cert-fixtures/'+f,resolve(pilot,'cert-fixtures',f)]),
  ...original.map(f=>['/fixtures/'+f,resolve(pilot,'fixtures',f)]),
  ...extra.map(f=>['/cert-malformed-tail/'+f,resolve(pilot,'cert-malformed-tail',f)])
]);
const server=createServer(async(req,res)=>{
  try {
    const p=new URL(req.url,'http://localhost').pathname;
    if(p==='/'){res.setHeader('Content-Type','text/html');res.end('<html><title>Disposable runtime certification</title></html>');return}
    if(!allowed.has(p)){res.writeHead(404).end();return}
    res.setHeader('Content-Type',p.endsWith('.wasm')?'application/wasm':/\.m?js$/.test(p)?'text/javascript':'application/octet-stream');
    res.end(await readFile(allowed.get(p)));
  }catch{res.writeHead(500).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const mib=1024*1024;
const stats=a=>{const v=[...a].sort((x,y)=>x-y);return {median:+v[Math.floor(v.length/2)].toFixed(2),p95:+v[Math.ceil(v.length*.95)-1].toFixed(2),max:+v.at(-1).toFixed(2)}};
const report=(tag,value)=>console.log(tag+' '+JSON.stringify(value));
function same(a,b){try{assert.deepStrictEqual(a,b);return true}catch{return false}}
async function open(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--js-flags=--expose-gc','--enable-precise-memory-info']});
  const page=await browser.newPage();await page.goto(url);return {browser,page};
}
// Linux proportional comparison: sum RSS of Chromium processes and workerd.
// RSS includes shared pages, so this is a sampled process-level approximation.
function rss(){
  const lines=execFileSync('ps',['-eo','comm=,rss='],{encoding:'utf8'}).trim().split('\n');
  let browser=0,worker=0;
  for(const line of lines){
    const [name,value]=line.trim().split(/\s+/);
    if(/^(chrome|chromium|chrome-headless|headless_shell)/.test(name))browser+=Number(value)*1024;
    if(name==='workerd')worker+=Number(value)*1024;
  }
  return {browser,worker};
}
async function prepare(page,mode,path){
  return page.evaluate(async({mode,path,edge})=>{
    window.reference=await import('/frontend/board/import/import-parse.js');
    window.workbook=new File([await(await fetch(path)).arrayBuffer()],path.split('/').at(-1));
    window.edgeUrl=edge;window.mode=mode;
    const started=performance.now();
    if(mode==='wasm'){
      const {default:init}=await import('/wasm-pkg/apsyntra_xlsx_pilot.js');
      window.pilot={exports:await init({module_or_path:'/pilot.wasm'})};
      window.extract=(await import('/bridge.mjs')).extract;
    }
    return performance.now()-started;
  },{mode,path,edge});
}
async function check(page){
  return page.evaluate(async()=>{
    const shape=raw=>{
      if(raw.error)return {error:raw.error};
      const sheets=JSON.parse(JSON.stringify(raw.sheets));
      try{
        const sections=sheets.flatMap(s=>window.reference.splitWorksheetSections(s.entries,s.worksheet,s.formulaWarnings));
        return {sheets,sections:sections.length?{sheets:sections}:{error:'Workbook contains no populated worksheets to import.'}};
      }catch(e){return {sheets,sections:{error:e.message}}}
    };
    async function attempt(fn){try{return await fn()}catch(e){return {error:e.message}}}
    const baseline=await attempt(async()=>shape(await window.reference.parseImportFile(window.workbook,{rawRows:true})));
    const wasm=await attempt(async()=>shape(JSON.parse(window.extract(window.pilot,new Uint8Array(await window.workbook.arrayBuffer())))));
    let edgeMemory=0;
    const edge=await attempt(async()=>{
      const r=await fetch(window.edgeUrl,{method:'POST',body:await window.workbook.arrayBuffer()});
      if(r.status!==200&&r.status!==413)throw Error('Edge HTTP '+r.status);
      edgeMemory=Number(r.headers.get('x-wasm-memory'));
      return shape(await r.json());
    });
    // Verify the actual existing non-raw parser too.
    const existingSections=await attempt(async()=>({sheets:(await window.reference.parseImportFile(window.workbook,{rawRows:false})).sheets}));
    return {baseline,wasm,edge,existingSections,browserMemory:window.pilot.exports.memory.buffer.byteLength,edgeMemory};
  });
}
let parityFailures=0,resourcePass=true,latencyPass=true,stabilityPass=true;
try{
  const {browser,page}=await open();
  try{
    await prepare(page,'wasm','/fixtures/cached-formula.xlsx');
    for(const [file,folder] of [...original.map(f=>[f,'fixtures']),...files.map(f=>[f,'cert-fixtures'])]){
      try{
        await page.evaluate(async ({file,folder})=>{window.workbook=new File([await(await fetch('/'+folder+'/'+file)).arrayBuffer()],file)},{file,folder});
        const x=await check(page);
        const expectedReject=file.startsWith('reject-');
        const baselineExpected=Boolean(x.baseline.error)===expectedReject;
        const sections=x.baseline.error?{error:x.baseline.error}:x.baseline.sections;
        const wasm=same(x.baseline,x.wasm),worker=same(x.baseline,x.edge),sectionParity=same(sections,x.existingSections);
        const passed=wasm&&worker&&baselineExpected&&sectionParity;
        if(!passed)parityFailures++;
        const memoryPass=x.browserMemory<=128*mib&&x.edgeMemory<=128*mib;
        resourcePass&&=memoryPass;
        report('CERT CASE',{file,passed,baselineExpected,wasm,worker,sectionParity,memoryPass,browserMemory:x.browserMemory,edgeMemory:x.edgeMemory,baselineError:x.baseline.error,wasmError:x.wasm.error,edgeError:x.edge.error});
      }catch(e){parityFailures++;report('CERT CASE',{file,passed:false,harnessError:String(e).slice(0,400)})}
    }
  }finally{await browser.close()}
  // Each measured mode uses a fresh Chromium instance; the worker process is
  // sampled separately, with a first-request measurement logged by the runner.
  for(const file of ['dense-1000x10.xlsx','dense-8000x30.xlsx']){
    const results={};
    for(const mode of ['js','wasm','edge']){
      const {browser,page}=await open();
      let timer;
      try{
        const initial=rss();let peak={...initial};
        const sample=()=>{const now=rss();for(const k of ['browser','worker'])peak[k]=Math.max(peak[k],now[k])};
        timer=setInterval(sample,100);
        const init=await prepare(page,mode,'/fixtures/'+file);
        const data=await page.evaluate(async({mode,count})=>{
          const times=[],serialization=[],encoding=[],heaps=[];let memory=0,previousHash=null,stable=true,coldMs=0,bytes=0;
          const ref=window.reference;
          for(let i=0;i<count+3;i++){
            if(i===0&&globalThis.gc)globalThis.gc();
            const begin=performance.now();let sections,decodeMs=0;
            if(mode==='js'){
              sections=(await ref.parseImportFile(window.workbook,{rawRows:false})).sheets;
            }else{
              let raw;
              if(mode==='wasm'){
                const encoded=window.extract(window.pilot,new Uint8Array(await window.workbook.arrayBuffer()));
                const t=performance.now();raw=JSON.parse(encoded);decodeMs=performance.now()-t;
                memory=Math.max(memory,window.pilot.exports.memory.buffer.byteLength);
              }else{
                const response=await fetch(window.edgeUrl,{method:'POST',body:await window.workbook.arrayBuffer()});
                if(!response.ok)throw Error('Edge HTTP '+response.status);
                const encoded=await response.text(),t=performance.now();raw=JSON.parse(encoded);decodeMs=performance.now()-t;
                memory=Math.max(memory,Number(response.headers.get('x-wasm-memory')));
              }
              if(raw.error)throw Error(raw.error);
              sections=raw.sheets.flatMap(s=>ref.splitWorksheetSections(s.entries,s.worksheet,s.formulaWarnings));
              if(!sections.length)throw Error('No sections');
            }
            const elapsed=performance.now()-begin;
            if(i===0)coldMs=elapsed;
            if(i>=3){times.push(elapsed);serialization.push(decodeMs)}
            const encodeStart=performance.now();const encoded=new TextEncoder().encode(JSON.stringify(sections));
            if(i>=3)encoding.push(performance.now()-encodeStart);
            bytes=encoded.byteLength;
            const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoded))).join(',');
            if(previousHash!==null&&previousHash!==hash)stable=false;
            previousHash=hash;
            heaps.push(performance.memory?.usedJSHeapSize||0);
          }
          return {times,serialization,encoding,heaps,memory,stable,coldMs,bytes};
        },{mode,count:file.includes('8000')?15:30});
        sample();
        const browserDelta=Math.max(0,peak.browser-initial.browser),workerDelta=Math.max(0,peak.worker-initial.worker);
        results[mode]={latency:stats(data.times),firstImportMs:data.coldMs,initializationMs:init,jsonDecode:stats(data.serialization),normalizedJsonEncode:stats(data.encoding),outputBytes:data.bytes,linearMemoryBytes:data.memory,stable:data.stable,peakJSHeapBytes:Math.max(...data.heaps),browserPeakRSS:peak.browser,browserDeltaRSS:browserDelta,workerPeakRSS:peak.worker,workerDeltaRSS:workerDelta};
        report('CERT BENCH MODE',{file,mode,...results[mode]});
      }catch(e){results[mode]={error:String(e).slice(0,400)};report('CERT BENCH MODE',{file,mode,...results[mode]})}
      finally{clearInterval(timer);await browser.close()}
    }
    const base=results.js;
    for(const mode of ['wasm','edge']){
      const candidate=results[mode];
      if(!base.latency||!candidate.latency){resourcePass=false;latencyPass=false;stabilityPass=false;continue}
      const reduction=100*(1-candidate.latency.p95/base.latency.p95);
      const coldReduction=100*(1-(candidate.initializationMs+candidate.firstImportMs)/(base.initializationMs+base.firstImportMs));
      // Provisional resource envelope: the larger of 20% relative or 32 MiB
      // absolute increase in sampled process peak RSS; 128 MiB linear memory.
      // Edge's full measured worker footprint counts toward its gate.
      const growth=candidate.browserPeakRSS+(mode==='edge'?candidate.workerPeakRSS:0);
      const limit=Math.max(base.browserPeakRSS*1.2,base.browserPeakRSS+32*mib);
      const resources=growth<=limit&&candidate.linearMemoryBytes<=128*mib;
      const stable=base.stable&&candidate.stable;
      resourcePass&&=resources;latencyPass&&=reduction>=30;stabilityPass&&=stable;
      report('CERT GATE',{file,mode,p95ReductionPercent:reduction,coldReductionPercent:coldReduction,resources,stable,combinedPeakRSSBytes:growth,limitBytes:limit});
    }
  }
  // Three fresh Chromium contexts, no reused WASM instance.
  const cold=[];
  for(let i=0;i<3;i++){
    const {browser,page}=await open();
    try{
      const init=await prepare(page,'wasm','/fixtures/dense-1000x10.xlsx');
      const result=await check(page);
      const pass=same(result.baseline,result.wasm)&&same(result.baseline,result.edge);
      cold.push({initMs:init,pass});stabilityPass&&=pass;
    }catch(e){cold.push({pass:false,error:String(e).slice(0,300)});stabilityPass=false}
    finally{await browser.close()}
  }
  report('CERT COLD BROWSER',cold);
  report('CERT SUMMARY',{fixtures:files.length+original.length,parityPassed:files.length+original.length-parityFailures,parityFailures,latencyPass,resourcePass,stabilityPass});
  // Supplemental robustness gate runs AFTER the immutable original fixture,
  // benchmark and cold gates. One browser WASM instance sees the accepted
  // maximum-capacity control and all malformed-tail cases; the existing
  // Workerd instance is never reset. Original 56 count and metrics remain
  // unchanged.
  let extraPassed=0,extraControlPass=false;
  const stress=await open();
  try{
    await prepare(stress.page,'wasm','/cert-fixtures/capacity-dense-14000x30.xlsx');
    const control=await check(stress.page);
    extraControlPass=!control.baseline.error&&same(control.baseline,control.wasm)&&same(control.baseline,control.edge)&&
      same(control.baseline.sections,control.existingSections)&&control.browserMemory<=128*mib&&control.edgeMemory<=128*mib;
    report('CERT EXTRA CONTROL',{passed:extraControlPass,browserMemory:control.browserMemory,edgeMemory:control.edgeMemory});
    for(const file of extra){
      await stress.page.evaluate(async file=>{window.workbook=new File([await(await fetch('/cert-malformed-tail/'+file)).arrayBuffer()],file)},file);
      const x=await check(stress.page),expected={error:'Workbook contains invalid XML.'};
      const parity=same(x.baseline,expected)&&same(x.baseline,x.wasm)&&same(x.baseline,x.edge)&&same(expected,x.existingSections);
      const memoryPass=x.browserMemory<=128*mib&&x.edgeMemory<=128*mib;
      const passed=parity&&memoryPass;if(passed)extraPassed++;
      report('CERT EXTRA MALFORMED',{file,passed,parity,memoryPass,browserMemory:x.browserMemory,edgeMemory:x.edgeMemory,baselineError:x.baseline.error,wasmError:x.wasm.error,edgeError:x.edge.error});
    }
  }catch(error){report('CERT EXTRA ERROR',{error:String(error).slice(0,400)})}
  finally{await stress.browser.close()}
  report('CERT EXTRA SUMMARY',{fixtures:extra.length,passed:extraPassed,controlPass:extraControlPass});
  if(parityFailures||!latencyPass||!resourcePass||!stabilityPass||!extraControlPass||extraPassed!==extra.length)process.exitCode=1;
}finally{server.close()}
