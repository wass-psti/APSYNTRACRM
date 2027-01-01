import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const pilot = dirname(fileURLToPath(import.meta.url));
const root = resolve(pilot, '../..');
const files = (await readdir(resolve(pilot, 'fixtures'))).filter(f => f.endsWith('.xlsx')).sort();
const allowed = new Set(['/frontend/board/import/import-parse.js','/frontend/board/import/import-limits.js','/frontend/excel-date-normalization.js', ...files.map(f=>'/fixtures/'+f)]);
const server=createServer(async(req,res)=>{
  try {
    const p=new URL(req.url,'http://localhost').pathname;
    if(p==='/'){res.setHeader('Content-Type','text/html');res.end('<html><title>Disposable XLSX benchmark</title></html>');return;}
    if(!allowed.has(p)){res.writeHead(404).end(); return;}
    const location=p.startsWith('/fixtures/')?resolve(pilot,p.slice(1)):resolve(root,p.slice(1));
    res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':'application/octet-stream');
    res.end(await readFile(location));
  }catch{res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
const stats=times=>{
  const a=[...times].sort((x,y)=>x-y);
  return {median:+a[Math.floor(a.length/2)].toFixed(2),p95:+a[Math.ceil(a.length*.95)-1].toFixed(2)};
};
let result=[];
try {
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port);
  for(const file of files) {
    const path=resolve(pilot,'fixtures',file);
    let js;
    try {
      js=await page.evaluate(async file=>{
        const {parseImportFile}=await import('/frontend/board/import/import-parse.js');
        const blob=await (await fetch('/fixtures/'+file)).blob();
        const workbook=new File([blob],file);
        let sheets,times=[];
        for(let i=0;i<18;i++){
          const start=performance.now();
          const parsed=await parseImportFile(workbook,{rawRows:true});
          const serialized=JSON.stringify(parsed.sheets);
          if(i>=3)times.push(performance.now()-start);
          sheets=JSON.parse(serialized);
        }
        return {sheets,times};
      },file);
    }catch(e){
      const row={file,baselineError:String(e.message).slice(0,200),parity:false};
      result.push(row);console.log(JSON.stringify(row));continue;
    }
    let rust;
    try {
      rust=JSON.parse(execFileSync(resolve(pilot,'target/release/apsyntra-xlsx-pilot'),[path],{encoding:'utf8',maxBuffer:100*1024*1024,stdio:['ignore','pipe','pipe']}));
    }catch(e){
      const row={file,bytes:(await stat(path)).size,js:stats(js.times),rustError:String(e.stderr||e.message).trim().slice(0,200),parity:false};
      result.push(row);console.log(JSON.stringify(row));continue;
    }
    let parity=true,difference;
    try{assert.deepStrictEqual(rust.sheets,js.sheets);}
    catch(e){parity=false;difference=String(e.message).slice(0,240);}
    const j=stats(js.times),r=stats(rust.times);
    const row={file,bytes:(await stat(path)).size,js:j,rust:r,parity,p95ReductionPercent:j.p95?+(100*(j.p95-r.p95)/j.p95).toFixed(1):null,...(difference?{difference}:{})};
    result.push(row);console.log(JSON.stringify(row));
  }
  const summary={fixtures:result.length,parityPassed:result.filter(r=>r.parity).length,parityFailed:result.filter(r=>!r.parity).length};
  console.log('PILOT SUMMARY '+JSON.stringify(summary));
  // Fail the acceptance gate rather than silently accepting missing cases.
  if(summary.parityFailed || !result.filter(r=>r.file.startsWith('dense-')).every(r=>r.parity&&r.p95ReductionPercent>=30))process.exitCode=1;
}finally {await browser.close();server.close();}
