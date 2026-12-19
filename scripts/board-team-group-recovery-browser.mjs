/** Synthetic board recovery browser acceptance. Never calls a production backend. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base='http://localhost/APSYNTRACRM/';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 for(const width of [1440,390,320]){
  const page=await browser.newPage({viewport:{width,height:760}});
  const accepted=new Set([
   'frontend/board/presentation/team-group-recovery-dialog.js',
   'frontend/board/presentation/monday-board.css'
  ]);
  await page.route('**/*',async route=>{
   const url=route.request().url();
   if(!url.startsWith(base))return route.abort();
   if(url===base)return route.fulfill({contentType:'text/html',
    headers:{'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'none'"},
    body:'<meta name="viewport" content="width=device-width,initial-scale=1">'+
     '<link rel="stylesheet" href="frontend/board/presentation/monday-board.css">'+
     '<body><button id="open">Group recovery</button></body>'});
   const path=new URL(url).pathname.slice('/APSYNTRACRM/'.length);
   if(!accepted.has(path))return route.fulfill({status:404});
   return route.fulfill({body:await readFile(path),contentType:path.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(base);
  await page.evaluate(async()=>{
   const {openTeamGroupRecoveryDialog}=await import('./frontend/board/presentation/team-group-recovery-dialog.js');
   const row={id:'fixture-group',item_count:2,title:'Fixture group',can_restore:true};
   let accepted=false,active=true;
   window.fixture={writes:0,views:[]};
   document.querySelector('#open').addEventListener('click',()=>openTeamGroupRecoveryDialog({
    doc:document,current:()=>active,
    load:async filter=>{fixture.views.push(filter.tab);return filter.tab==='archive'?[row]:[];},
    status:()=>accepted?'receipt':null,
    restore:async()=>{
     if(!accepted){
      fixture.writes++;
      accepted=true;
      throw Object.assign(new Error('Awaiting proof'),{code:'GROUP_RESTORE_SYNC_PENDING'});
     }
     return {verifiedHistory:[]};
    }
   }));
  });
  await page.getByRole('button',{name:'Group recovery'}).click();
  const dialog=page.getByRole('dialog',{name:'Group recovery'});
  await dialog.getByText('Fixture group (2 items)').waitFor();
  const rect=await dialog.boundingBox();
  assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=width+1);
  await dialog.getByRole('button',{name:'Trash',exact:true}).click();
  await dialog.getByText('No groups in this view.').waitFor();
  await dialog.getByRole('button',{name:'Archive',exact:true}).click();
  await dialog.getByText('Fixture group (2 items)').waitFor();
  page.once('dialog',box=>box.accept());
  await dialog.getByRole('button',{name:'Restore',exact:true}).click();
  await dialog.getByText(/Restore was accepted/).waitFor();
  assert.equal(await page.evaluate(()=>fixture.writes),1);
  await dialog.getByRole('button',{name:'Recheck restore',exact:true}).click();
  await dialog.getByText('Group restored.').waitFor();
  assert.equal(await dialog.getByText('Fixture group (2 items)').count(),0);
  assert.deepEqual(await page.evaluate(()=>fixture),{writes:1,views:['archive','trash','archive']});
  await dialog.getByRole('button',{name:'Close group recovery'}).click();
  assert.equal(await dialog.count(),0);
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'open');
  console.log('PASS: group recovery at '+width+'px; one mutation; recheck read-only');
  await page.close();
 }
}finally{await browser.close();}
