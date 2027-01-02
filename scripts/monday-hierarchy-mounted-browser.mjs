/** Actual mounted R2 Wizard React source, synthetic browser adapter only. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const source=process.cwd(),paths={'/bundle.js':'wizard-bundle.js','/base.css':'frontend/board-import.css','/import.css':'frontend/board/import/import-parity.css'};
const server=createServer(async(req,res)=>{
 if(req.method!=='GET')return res.writeHead(405).end();
 if(new URL(req.url,'http://localhost').pathname==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/import.css"><style>body{margin:0;font:14px system-ui}.primary,.secondary{border:1px solid #aaa;border-radius:6px;padding:7px 12px}.primary{background:#0060c7;color:#fff}button:disabled{opacity:.5}</style></head><body><div class="aps-import-overlay" id="mount"></div><script type=module src="/bundle.js"></script></body></html>');}
 if(!paths[req.url])return res.writeHead(404).end();res.setHeader('content-type',req.url.endsWith('.js')?'text/javascript':'text/css');res.end(await readFile(source+'/'+paths[req.url]));
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port;
const rows=[['Synthetic hierarchy'],['First group'],['Name','Subitems','Note','Status','Item ID (auto generated)'],['Duplicate item','Child one','First note','Open','123'],['Subitems','Name','Status','Date','Item ID (auto generated)'],['','Child one','In progress','2026-12-30','099'],['Duplicate item','','','Open','122'],['','','Retained note','',''],[],['Second group'],['Name','Subitems','Note','Status','Item ID (auto generated)'],['Duplicate item','','Second note','Closed','121']];
const csv=Buffer.from(rows.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\n'));
const xlsx=execFileSync('python3',['-c',`
import io,zipfile,sys,json
from xml.sax.saxutils import escape
out=io.BytesIO()
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as f:
 f.writestr('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Synthetic" sheetId="1" r:id="rId1"/></sheets></workbook>')
 f.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
 cells=''.join('<row r="'+str(n)+'">'+''.join('<c r="'+chr(65+i)+str(n)+'" t="inlineStr"><is><t>'+escape(v)+'</t></is></c>' for i,v in enumerate(row))+'</row>' for n,row in enumerate(json.loads(sys.argv[1]),1) if row)
 f.writestr('xl/worksheets/sheet1.xml','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+cells+'</sheetData></worksheet>')
sys.stdout.buffer.write(out.getvalue())
`,JSON.stringify(rows)]);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
const layout=async(page,theme)=>{
 const fit=await page.locator('.spreadsheet-board-dialog').evaluate(d=>({width:d.clientWidth,scroll:d.scrollWidth,body:d.querySelector('.aps-import-body').clientWidth,bodyScroll:d.querySelector('.aps-import-body').scrollWidth,
  theme:getComputedStyle(d).getPropertyValue('--imp-bg').trim(),page:document.documentElement.scrollWidth,viewport:innerWidth}));
 assert.ok(fit.scroll<=fit.width+1&&fit.bodyScroll<=fit.body+1&&fit.page<=fit.viewport+1,JSON.stringify(fit));assert.equal(fit.theme,theme==='dark'?'#252936':'#fff');
 return fit;
};
async function openPage(width,theme,syntheticSigned=false){
 const page=await browser.newPage({viewport:{width,height:850},colorScheme:theme});
 const errors=[],outbound=[],posts=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const r=route.request();if(r.method()!=='GET')posts.push(r.method());if(!r.url().startsWith(url)){outbound.push(r.url());return route.abort();}return route.continue();});
 await page.goto(url+(syntheticSigned?'/?synthetic-signed=1':''));await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
 return {page,errors,outbound,posts};
}
try{
 for(const [w,theme,ext] of [[1440,'light','csv'],[1440,'dark','xlsx'],[390,'light','xlsx'],[390,'dark','csv']]){
  const {page,errors,outbound,posts}=await openPage(w,theme);
  await page.locator('[data-spreadsheet-file]').setInputFiles({name:'Synthetic.'+ext,mimeType:ext==='csv'?'text/csv':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:ext==='csv'?csv:xlsx});
  await page.getByRole('button',{name:'Preserve Monday hierarchy'}).waitFor();
  const header=page.getByLabel('Jump to header row');const before=await header.inputValue();
  await page.getByRole('button',{name:'Preserve Monday hierarchy'}).click();
  const totals=page.getByLabel('Hierarchy totals');assert.equal((await totals.locator('strong').allTextContents()).join(','),'2,3,1,1');
  await layout(page,theme);
  assert.equal(await page.getByRole('button',{name:'Review column mappings'}).isDisabled(),true);
  const pending=page.getByLabel('Review Excel row 8');
  await pending.getByLabel('Review action').selectOption('retain');
  await pending.getByRole('combobox',{name:'Target item',exact:true}).selectOption('122');
  await pending.getByLabel('Empty target column').selectOption('2');
  await pending.getByLabel('Review reason').fill('Explicit tested retain');
  await pending.getByRole('button',{name:'Apply review decision'}).click();
  await page.getByRole('button',{name:'Review column mappings'}).waitFor();
  await page.getByRole('button',{name:'Flat spreadsheet'}).click();
  assert.equal(await header.inputValue(),before);
  await page.getByRole('button',{name:'Preserve Monday hierarchy'}).click();
  await page.getByRole('button',{name:'Review column mappings'}).click();
  await page.getByLabel('Hierarchy type for Note').selectOption('text');
  await page.getByLabel('Hierarchy type for Status').selectOption('text');
  await page.getByLabel('Subitem mapping for Status').selectOption('status');
  await page.getByLabel('Status value In progress',{exact:true}).selectOption('working');
  await page.getByLabel('Subitem mapping for Date').selectOption('due_date');
  await layout(page,theme);
  await page.getByRole('button',{name:'Review exact typed plan'}).click();
  await page.getByRole('heading',{name:'Exact typed plan ready'}).waitFor({timeout:5000});
  assert.equal(await page.getByRole('button',{name:'Create hierarchy Board'}).count(),0);
  assert.match(await page.getByLabel('Exact typed hierarchy plan').innerText(),/2 groups · 3 parent items · 1 subitems · 2 columns/);
  const fit=await layout(page,theme);
  const close=page.getByRole('button',{name:'Close import'}),cancel=page.getByRole('button',{name:'Cancel',exact:true});
  await close.focus();await close.press('Shift+Tab');assert.equal(await cancel.evaluate(e=>e===document.activeElement),true);
  await cancel.press('Tab');assert.equal(await close.evaluate(e=>e===document.activeElement),true);
  await cancel.click();await page.locator('#closed').waitFor();
  assert.equal(await page.evaluate(()=>window.countFlat()),0);
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);assert.deepEqual(posts,[]);
  console.log('HIERARCHY_MOUNTED_PREVIEW_PASS',w,theme,ext,JSON.stringify(fit));await page.close();
 }

 for(const [w,theme] of [[1440,'light'],[390,'dark']]){
  const {page,errors,outbound,posts}=await openPage(w,theme,true);
  await page.locator('[data-spreadsheet-file]').setInputFiles({name:'Synthetic.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsx});
  await page.getByRole('button',{name:'Preserve Monday hierarchy'}).click();
  const pending=page.getByLabel('Review Excel row 8');
  await pending.getByLabel('Review action').selectOption('retain');
  await pending.getByRole('combobox',{name:'Target item',exact:true}).selectOption('122');
  await pending.getByLabel('Empty target column').selectOption('2');await pending.getByLabel('Review reason').fill('Explicit synthetic retain');
  await pending.getByRole('button',{name:'Apply review decision'}).click();
  await page.getByRole('button',{name:'Review column mappings'}).click();
  await page.getByLabel('Hierarchy type for Note').selectOption('text');await page.getByLabel('Hierarchy type for Status').selectOption('text');
  await page.getByLabel('Subitem mapping for Status').selectOption('status');await page.getByLabel('Status value In progress',{exact:true}).selectOption('working');
  await page.getByLabel('Subitem mapping for Date').selectOption('due_date');
  await page.getByRole('button',{name:'Review exact typed plan'}).click();
  await page.getByRole('button',{name:'Create hierarchy Board'}).click();
  await page.getByRole('alert').filter({hasText:'Lost parent acknowledgement'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.hierarchyCounts()),{writes:['create','parent'],markers:1,items:2,children:0});
  await page.getByRole('button',{name:'Resume exact import'}).click();
  await page.getByText('Completed synthetic hierarchy fixture').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.hierarchyCounts()),{writes:['create','parent','parent','child'],markers:0,items:3,children:1});
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);assert.deepEqual(posts,[]);
  console.log('HIERARCHY_MOUNTED_SYNTHETIC_RECEIPT_RESUME_PASS',w,theme);await page.close();
 }
 const {page,errors,outbound,posts}=await openPage(390,'light');
 await page.locator('[data-spreadsheet-file]').setInputFiles({name:'Ordinary.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Note\nFirst,alpha\nSecond,beta')});
 assert.equal(await page.getByRole('button',{name:'Preserve Monday hierarchy'}).count(),0);
 await page.getByRole('button',{name:'Next',exact:true}).click();await page.getByRole('button',{name:'Next',exact:true}).click();
 await page.getByLabel('Type for Note').selectOption('text');await page.getByRole('button',{name:'Next',exact:true}).click();
 await page.getByRole('button',{name:'Create Board',exact:true}).click();await page.getByText('Completed synthetic flat fixture').waitFor();
 assert.equal(await page.evaluate(()=>window.countFlat()),1);
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);assert.deepEqual(posts,[]);
 console.log('ORDINARY_MOUNTED_FLAT_PASS');await page.close();
 if(process.env.PRIVATE_HIERARCHY_WORKBOOK){
  const {page,errors,outbound,posts}=await openPage(1440,'light');
  await page.locator('[data-spreadsheet-file]').setInputFiles(process.env.PRIVATE_HIERARCHY_WORKBOOK);
  await page.getByRole('button',{name:'Preserve Monday hierarchy'}).click();
  assert.equal((await page.getByLabel('Hierarchy totals').locator('strong').allTextContents()).join(','),'3,211,7,1');
  assert.equal(await page.getByLabel('Review Excel row 220').count(),1);
  assert.equal(await page.getByRole('button',{name:'Review column mappings'}).isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'Create hierarchy Board'}).count(),0);
  assert.equal(await page.evaluate(()=>window.countFlat()),0);
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);assert.deepEqual(posts,[]);
  console.log('PRIVATE_AGGREGATE_PLAN_PASS groups=3 parents=211 subitems=7 pending=1 unresolved physical row=220 no decisions no writes');
  await page.close();
 }
}finally{await browser.close();await new Promise(ok=>server.close(ok));}
