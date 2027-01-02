// Synthetic local product-entry routing acceptance. No server, database or signed writes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import * as XLS from '../frontend/board/import/vendor/sheetjs/xlsx.mjs';

const root=resolve(import.meta.dirname,'..');
const server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(req.method!=='GET')return res.writeHead(405).end();
 if(pathname==='/fixture'){
  res.setHeader('Content-Type','text/html');
  return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/frontend/board-import.css"></head><body><button id="open">Import</button></body></html>');
 }
 if(!/^\/frontend\/[\w/.-]+\.(?:m?js|css)$/.test(pathname))return res.writeHead(404).end();
 const file=resolve(root,'.'+pathname);
 if(!file.startsWith(resolve(root,'frontend')+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',extname(file)!=='.css'?'text/javascript':'text/css');
 try{res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
const header=['Name','Subitems','Note','Item ID (auto generated)'];
const childHeader=['Subitems','Name','Note','Item ID (auto generated)'];
const rows=[
 ['files',[[1,['Synthetic Board']],[2,['Synthetic Group']],[3,header],[31,['Synthetic Parent','Synthetic Child','Parent note','101']],[32,childHeader],[33,['','Synthetic Child','Child note','102']]]],
 ['ordinary',[[1,['Name','Note','Identifier','Amount']],...Array.from({length:101},(_,i)=>[i+2,['Ordinary row '+(i+1),'A note',String(i+10),String(i+0.5)]]),[103,['Last','A note','00123','12.5']]]],
 ['incomplete',[[30,header],[31,['Synthetic Parent','Synthetic Child','Parent note','101']],[32,childHeader],[33,['','Synthetic Child','Child note','102']]]]
];
const xlsx=execFileSync('python3',['-c',`
import io,json,sys,zipfile
from xml.sax.saxutils import escape
rows=json.loads(sys.stdin.read())
out=io.BytesIO()
ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
rn='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
with zipfile.ZipFile(out,'w') as z:
 z.writestr('xl/workbook.xml',f'<workbook xmlns="{ns}" xmlns:r="{rn}"><sheets>'+''.join(f'<sheet name="{escape(name)}" sheetId="{i}" r:id="rId{i}"/>' for i,(name,_) in enumerate(rows,1))+'</sheets></workbook>')
 z.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+''.join(f'<Relationship Id="rId{i}" Type="{rn}/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1,len(rows)+1))+'</Relationships>')
 for i,(_,sheet) in enumerate(rows,1):
  body=[]
  for row,vals in sheet:
   cells=''.join(f'<c r="{chr(65+j)}{row}" t="inlineStr"><is><t>{escape(v)}</t></is></c>' for j,v in enumerate(vals))
   body.append(f'<row r="{row}">{cells}</row>')
  z.writestr(f'xl/worksheets/sheet{i}.xml',f'<worksheet xmlns="{ns}"><sheetData>'+''.join(body)+'</sheetData></worksheet>')
sys.stdout.buffer.write(out.getvalue())
`],{input:JSON.stringify(rows)});
const legacy=process.argv.includes('--xls');
const workbook=XLS.utils.book_new();
for(const [name,entries] of rows){
 const matrix=[];
 for(const [row,values] of entries)matrix[row-1]=values;
 XLS.utils.book_append_sheet(workbook,XLS.utils.aoa_to_sheet(matrix),name);
}
const file=legacy?{name:'Synthetic.xls',mimeType:'application/vnd.ms-excel',buffer:Buffer.from(XLS.write(workbook,{bookType:'biff8',type:'array'}))}:{name:'Synthetic.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsx};
let browser;
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
 for(const [width,theme] of [[1440,'light'],[390,'dark']]){
  const ctx=await browser.newContext({viewport:{width,height:850},colorScheme:theme,isMobile:width===390,hasTouch:width===390});
  try{
   const page=await ctx.newPage();page.setDefaultTimeout(15000);
   const errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',route=>{if(new URL(route.request().url()).origin!==origin){outbound.push(route.request().url());return route.abort();}return route.continue();});
   await page.goto(origin+'/fixture');
   await page.evaluate(async theme=>{
    document.documentElement.dataset.apsMondayTheme=theme;
    const {openSpreadsheetBoardWizard}=await import('/frontend/board/import/spreadsheet-board-ui.js');
    const userId='10000000-0000-4000-8000-000000000001',workspaceId='10000000-0000-4000-8000-000000000002';
    const auth={userId,getVerifiedUser:async()=>({id:userId})};
    window.fixtureCalls=[];
    const api={context:async()=>({user_id:userId,workspace_id:workspaceId,profile:{status:'active'}}),
     rpc:async(name)=>{window.fixtureCalls.push(name);throw Error('Unexpected fixture operation');}};
    document.querySelector('#open').onclick=()=>openSpreadsheetBoardWizard({auth,api,workspaceId,workspaceLabel:'Synthetic workspace',onComplete:()=>{throw Error('Unexpected import completion');}});
   },theme);
   await page.getByRole('button',{name:'Import',exact:true}).click();
   await page.locator('[data-spreadsheet-file]').setInputFiles(file);
   const preserve=page.getByRole('button',{name:'Preserve Monday hierarchy'});
   const flat=page.getByRole('button',{name:'Flat spreadsheet'});
   const worksheet=page.getByLabel('Worksheet',{exact:true});
   const totals=async()=>{await page.getByLabel('Hierarchy totals').waitFor();return (await page.getByLabel('Hierarchy totals').locator('strong').allTextContents()).join(',');};
   await preserve.waitFor();assert.equal(await preserve.getAttribute('aria-pressed'),'true');
   assert.equal(await totals(),'1,1,1,0');
   await worksheet.waitFor({state:'visible'});
   assert.equal(await worksheet.count(),1);
   assert.deepEqual(await worksheet.evaluate(el=>({tag:el.tagName,hidden:!!el.closest('[hidden],[inert]'),visible:el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0})),{tag:'SELECT',hidden:false,visible:true});
   assert.equal(await page.getByRole('button',{name:'Next',exact:true}).count(),0);
   await flat.click();
   const guidance=page.getByLabel('Hierarchy import guidance');
   await guidance.getByRole('alert').waitFor();assert.match(await guidance.innerText(),/physical rows 32, 33/);
   assert.equal(await page.getByRole('button',{name:'Next',exact:true}).isDisabled(),true);
   await preserve.click();assert.equal(await totals(),'1,1,1,0');
   await worksheet.selectOption('1');
   await page.getByRole('heading',{name:'Select the header row'}).waitFor();
   assert.equal(await preserve.isVisible(),true);
   await preserve.click();assert.match(await page.locator('.aps-import-error').innerText(),/complete Monday export structure/);
   assert.equal(await preserve.getAttribute('aria-pressed'),'false');
   assert.equal(await page.getByRole('button',{name:'Next',exact:true}).isEnabled(),true);
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByRole('button',{name:'Next',exact:true}).click();
   assert.match(await page.locator('[aria-current="step"]').innerText(),/Column types/);
   // A genuine XLSX (or XLS) late-row identifier retains its text type recommendation.
   const identifierType=page.getByLabel('Type for Identifier',{exact:true});
   assert.equal(await identifierType.inputValue(),'text');
   assert.equal(await page.getByLabel('Type for Amount',{exact:true}).inputValue(),'number');
   // Explicit conversion stays available; restore the safe default before leaving the page.
   await identifierType.selectOption('number');
   assert.equal(await identifierType.inputValue(),'number');
   await identifierType.selectOption('text');
   await page.getByRole('button',{name:'Back',exact:true}).click();
   await page.getByRole('button',{name:'Back',exact:true}).click();
   await worksheet.selectOption('2');
   await guidance.getByRole('alert').waitFor();assert.match(await guidance.innerText(),/complete Monday export/);assert.match(await guidance.innerText(),/physical rows 32, 33/);
   assert.equal(await preserve.isVisible(),true);
   await preserve.click();assert.match(await page.locator('.aps-import-error').innerText(),/complete Monday export structure/);
   assert.equal(await preserve.getAttribute('aria-pressed'),'false');
   assert.equal(await page.getByRole('button',{name:'Next',exact:true}).isDisabled(),true);
   await worksheet.selectOption('0');await preserve.waitFor();assert.equal(await preserve.getAttribute('aria-pressed'),'true');
   assert.equal(await totals(),'1,1,1,0');
   assert.deepEqual(await page.evaluate(()=>window.fixtureCalls),[]);
   assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
   console.log('PRODUCT_HIERARCHY_ROUTING_PASS',JSON.stringify({width,theme,autoHierarchy:true,flatChildBlocked:true,ordinaryFlat:true,paddedIdentifierText:true,incompleteRepair:true,worksheetSwitch:true,physicalRow33:true,noWrites:true}));
  }finally{await ctx.close();}
 }
}finally{await browser?.close();if(server.listening){server.closeAllConnections();await new Promise(ok=>server.close(ok));}}
