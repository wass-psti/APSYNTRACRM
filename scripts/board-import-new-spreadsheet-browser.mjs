/** Real Chromium, synthetic signed API, no production access. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const base=resolve(import.meta.dirname,'..');
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/fixture'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/board-import.css"><link rel="stylesheet" href="/frontend/sidebar-content-tree.css"></head><body><main id="app">Disposable spreadsheet Board import</main></body></html>');}
 if(!/^\/frontend\/[\w/.-]+\.(?:js|css)$/.test(path))return res.writeHead(404).end();
 const file=resolve(base,'.'+path);
 if(!file.startsWith(resolve(base,'frontend')+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',extname(file)==='.js'?'text/javascript':'text/css');
 try{res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const typedRows=[
 ['Report','December'],
 ['Amount','Name','Status','Text','Description','Email','Date','Checked','Link','Timeline','Department','Assignee'],
 ['7','First','Open','alpha','Line 1\nLine 2','QA@EXAMPLE.TEST','2026-12-31T15:45:00Z','yes','https://example.test/a','2026-12-01..2026-12-31','Finance, AP','Person One'],
 ['9','Second','Done','beta','Line 3\nLine 4','SECOND@EXAMPLE.TEST','2027-01-01','false','http://example.test/b','2027-01-01..2027-01-05','HR; Admin','person@example.test']
];
const xlsx=execFileSync('python3',['-c',`
import io,zipfile,sys,json
from xml.sax.saxutils import escape
out=io.BytesIO()
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as f:
 f.writestr('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Import" sheetId="1" r:id="rId1"/><sheet name="Invalid" sheetId="2" r:id="rId2"/></sheets></workbook>')
 f.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>')
 rows=list(zip([1,2,3,5],json.loads(sys.argv[1])))
 cells=''.join('<row r="'+str(n)+'">'+''.join('<c r="'+chr(65+i)+str(n)+'" t="inlineStr"><is><t>'+escape(v)+'</t></is></c>' for i,v in enumerate(row))+'</row>' for n,row in rows)
 cells=cells.replace('<c r="A3" t="inlineStr"><is><t>7</t></is></c>','<c r="A3"><f>3+4</f><v>7</v></c>')
 f.writestr('xl/worksheets/sheet1.xml','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+cells+'</sheetData></worksheet>')
 f.writestr('xl/worksheets/sheet2.xml','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Only one cell</t></is></c></row></sheetData></worksheet>')
sys.stdout.buffer.write(out.getvalue())
` ,JSON.stringify(typedRows)]);
const csv=Buffer.from(typedRows.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\n'));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 for(const [width,theme,ext] of [[1440,'light','csv'],[1440,'dark','xlsx'],[390,'light','xlsx'],[390,'dark','csv']]){
  const context=await browser.newContext({viewport:{width,height:850},colorScheme:theme});
  const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');
  await page.evaluate(async theme=>{
   document.documentElement.dataset.apsMondayTheme=theme;
   const uid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
   const [workspace,userId,boardId,groupId,folder]=[1,2,3,4,5].map(uid);
   let current,writes=0,creates=0,done=null,rejectFresh=false,verifiedReads=0,peopleReads=0;
   const normalizeConfig=c=>{
 const validation={required:false,rules:[]};
 if(c.data_type==='number')return {unit:{symbol:'',position:'right'},decimals:'auto',thousands:true,separator:'comma_period',function:'sum',validation};
 if(c.data_type==='date')return {include_time:c.config.include_time===true,first_day:'sunday',validation};
 if(c.data_type==='status')return {labels:c.config.labels.map((l,position)=>({...l,position})),default_label_id:c.config.labels[0].id,validation};
 if(c.data_type==='dropdown')return {...c.config,validation};
 if(c.data_type==='people')return {max:c.config.max??null,validation};
 if(c.data_type==='timeline')return {show_as_milestone:false,include_weekends:true,deadline:false,duration_column_id:null,reminder_days:null,validation};
 return {validation};
};
   const api={context:async()=>({user_id:userId,workspace_id:workspace,profile:{status:'active'}}),allowed:async()=>true,
    board:async()=>structuredClone(current),rpc:async(name,args)=>{
     if(name==='apsyntra_teams_v2'){peopleReads++;return {contract:'apsyntra-teams-v2',workspaceId:workspace,actorId:userId,people:[{id:userId,name:'Person One',email:'person@example.test'}]};}
     if(name==='wm_board_ui_read')return {board_id:boardId};
     if(name==='wm_spreadsheet_board_progress')return current.items.length;
     if(name==='wm_spreadsheet_board_create_once'){
      if(rejectFresh){rejectFresh=false;const error=Error('Invalid folder fixture');error.status=400;throw error;}
      creates++;if(args.p_folder_id!==folder)throw Error('Folder mismatch');
      current={board:{id:boardId,status:'active',workspace_id:workspace,name:args.p_name,description:args.p_description,updated_at:'2026-12-25T00:00:00Z'},
       columns:args.p_columns.map((c,i)=>({...c,config:normalizeConfig(c),id:uid(20+i),column_key:'col_'+i,position:i,system_key:null})),groups:[{id:groupId,title:'Main group'}],items:[],values:[]};
      return boardId;
     }
     if(name!=='wm_spreadsheet_board_batch_once')throw Error('Unexpected RPC '+name);
     writes++;for(const row of args.p_payload.rows){
      const position=current.items.length,id=uid(100+position);
      current.items.push({id,board_id:boardId,group_id:groupId,title:row.title,position,archived_at:null,updated_at:current.board.updated_at});
      for(const m of args.p_payload.mappings)if(m.action==='existing'&&Object.hasOwn(row.values,m.source))
       current.values.push({item_id:id,column_id:m.columnId,value:row.values[m.source]});
     }
     current.board.updated_at='2026-12-25T00:00:01Z';
     return {created:args.p_payload.rows.length,updated:0,skipped:0,columnsCreated:0,groupsCreated:0};
    }};
   const auth={userId,getVerifiedUser:async()=>{verifiedReads++;await new Promise(r=>setTimeout(r,20));return {id:userId};}};
   const {openSpreadsheetBoardWizard}=await import('/frontend/board/import/spreadsheet-board-ui.js');
   window.openFixture=()=>openSpreadsheetBoardWizard({api,auth,workspaceId:workspace,workspaceLabel:'QA workspace',folderId:folder,folderLabel:'QA folder',onComplete:async result=>{done=result;}});
   window.checkState=()=>({writes,creates,done,current,verifiedReads,peopleReads});
   window.rejectNextCreate=()=>{rejectFresh=true;};
   const {renderContentSection,mountContentTree}=await import('/frontend/sidebar-content-ui.js');
   const host=document.getElementById('app');
   host.innerHTML=renderContentSection({view:[],canCreateBoard:true});
   mountContentTree(host,{model:()=>({tree:[],canCreateBoard:true,canEdit:false}),importSpreadsheet:()=>Promise.all([window.openFixture(),window.openFixture()])});
  },theme);
  const assertLayout=async step=>{
   const dialog=page.getByRole('dialog',{name:'Create board from spreadsheet'});
   await dialog.locator('[aria-current="step"]').filter({hasText:step}).waitFor();
   await page.waitForFunction(()=>{
    const d=document.querySelector('.spreadsheet-board-dialog'),h=d.querySelector('.aps-import-head'),n=h.querySelector('nav'),a=n.querySelector('[aria-current="step"]'),c=h.querySelector('.aps-import-close');
    const rect=e=>e.getBoundingClientRect(),dr=rect(d),hr=rect(h),nr=rect(n),ar=rect(a),cr=rect(c);
    return hr.left>=dr.left-1&&hr.right<=dr.right+1&&cr.left>=hr.left-1&&cr.right<=hr.right+1&&
      ar.left>=nr.left-1&&ar.right<=nr.right+1&&ar.top>=nr.top-1&&ar.bottom<=nr.bottom+1&&
      n.scrollWidth>=n.clientWidth;
   });
   const fit=await dialog.evaluate(d=>({width:d.clientWidth,scroll:d.scrollWidth,body:d.querySelector('.aps-import-body').clientWidth,bodyScroll:d.querySelector('.aps-import-body').scrollWidth}));
   assert.ok(fit.scroll<=fit.width+1&&fit.bodyScroll<=fit.body+1,'Dialog/body horizontal overflow '+JSON.stringify(fit));
   const close=dialog.getByRole('button',{name:'Close import'}),last=dialog.locator('.aps-import-footer button:not([disabled])').last();
   await close.focus();await close.press('Shift+Tab');assert.equal(await last.evaluate(e=>e===document.activeElement),true,'Reverse focus trap');
   await last.press('Tab');assert.equal(await close.evaluate(e=>e===document.activeElement),true,'Forward focus trap');
  };
  const openFromSidebar=async()=>{
   const before=(await page.evaluate(()=>window.checkState())).verifiedReads;
   await page.getByRole('button',{name:'Add new',exact:true}).click();
   await page.getByRole('menuitem',{name:'More',exact:true}).press('Enter');
   await page.getByRole('menuitem',{name:'Import data',exact:true}).press('Enter');
   await page.getByRole('menuitem',{name:'Excel / CSV',exact:true}).press('Enter');
   await page.getByRole('dialog',{name:'Create board from spreadsheet'}).waitFor();
   assert.equal(await page.getByRole('dialog',{name:'Create board from spreadsheet'}).count(),1);
   assert.equal((await page.evaluate(()=>window.checkState())).verifiedReads,before+1,'Duplicate entry must not repeat signed reads');
   await assertLayout('Upload');
  };
  const upload=async()=>{
   await page.locator('[data-spreadsheet-file]').setInputFiles({name:'fixture.'+ext,mimeType:ext==='csv'?'text/csv':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:ext==='csv'?csv:xlsx});
   await page.getByRole('heading',{name:'Select the header row'}).waitFor();
   await assertLayout('Header row');
   assert.equal(await page.getByLabel('Jump to header row').inputValue(),'1');
   assert.match(await page.getByRole('alert').innerText(),/values beyond/);
   assert.equal(await page.getByRole('button',{name:'Next',exact:true}).isDisabled(),true);
   if(ext==='xlsx'){
    await page.getByLabel('Worksheet').selectOption('1');
    assert.match(await page.getByRole('alert').innerText(),/No valid header/);
    assert.equal(await page.getByRole('button',{name:'Next',exact:true}).isDisabled(),true);
    await page.getByLabel('Worksheet').selectOption('0');
    assert.match(await page.getByRole('alert').innerText(),/values beyond/);
   }
   await page.getByRole('button',{name:'Select header row 2',exact:true}).press('Enter');
   assert.equal(await page.getByRole('alert').count(),0);
   assert.equal(await page.getByLabel('Jump to header row').inputValue(),'2');
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByRole('heading',{name:'Select the item name column'}).waitFor();
   await assertLayout('Item names');
   await page.getByRole('button',{name:'Select item column A: Amount'}).click();
   assert.equal(await page.getByRole('button',{name:'Select item column A: Amount'}).getAttribute('aria-pressed'),'true');
   await page.getByRole('button',{name:'Select item column B: Name'}).press('Enter');
   assert.equal(await page.getByRole('button',{name:'Select item column B: Name'}).getAttribute('aria-pressed'),'true');
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByRole('heading',{name:'Configure the new Board'}).waitFor();
   await assertLayout('Column types');
   assert.match(await page.locator('.aps-import-body').innerText(),/formulas are not recalculated; available saved results are imported/);
   assert.match(await page.locator('.aps-import-body').innerText(),/Choose Text for numbers that cannot be preserved without rounding/);
   assert.ok(await page.getByLabel('Date format for Date').locator('option[value=date-only]').textContent()==='Date only (discard time)');
   assert.equal(await page.getByLabel('Type for Amount').inputValue(),'number');
   assert.equal(await page.getByLabel('Type for Status').inputValue(),'status');
   await page.getByLabel('Type for Status').selectOption('skip');
   assert.equal(await page.locator('[data-excluded=true]').count(),2);
   await page.getByLabel('Type for Status').selectOption('status');
   for(const [name,type] of [['Text','text'],['Description','long_text'],['Email','email'],['Date','date'],['Checked','checkbox'],['Link','url'],['Timeline','timeline']])
    assert.equal(await page.getByLabel('Type for '+name).inputValue(),type);
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByRole('alert').waitFor();
   assert.match(await page.getByRole('alert').innerText(),/Select Date only or Date and time explicitly/);
   await page.getByLabel('Date format for Date').selectOption('date-time');
   const beforePeople=(await page.evaluate(()=>window.checkState())).peopleReads;
   await page.getByLabel('Type for Department').selectOption('dropdown');
   await page.getByLabel('Type for Assignee').selectOption('people');
   await page.getByText('2 distinct identities · 0 unresolved or ambiguous · 2 require approval').waitFor();
   assert.equal((await page.evaluate(()=>window.checkState())).peopleReads,beforePeople+1);
   await page.getByRole('button',{name:'Next',exact:true}).click();
   assert.match(await page.getByRole('alert').innerText(),/approve the People identities/);
   await page.getByLabel('Approve all 2 unique People mappings').check();
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByRole('heading',{name:'Review before creating the Board'}).waitFor();
   await assertLayout('Review');
   assert.match(await page.locator('.aps-import-body').innerText(),/2 items · 11 columns/);
   const box=await page.locator('.aps-import-dialog').boundingBox();
   assert.ok(box.x>=0&&box.x+box.width<=width+1,'Dialog overflow '+JSON.stringify(box));
   const scroll=await page.locator('.aps-import-body').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));assert.ok(scroll.scroll<=scroll.width+1,'Body horizontal overflow');
  };
  await openFromSidebar();
  await page.locator('[data-spreadsheet-file]').setInputFiles({name:'precision.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Amount\nFirst,9007199254740993')});
  await page.getByRole('heading',{name:'Select the header row'}).waitFor();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Select item column A: Name'}).click();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('heading',{name:'Configure the new Board'}).waitFor();
  assert.equal(await page.getByLabel('Type for Amount').inputValue(),'text');
  await page.getByLabel('Type for Amount').selectOption('number');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  assert.match(await page.getByRole('alert').innerText(),/cannot be represented exactly without rounding/);
  assert.equal((await page.evaluate(()=>window.checkState())).creates,0);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await openFromSidebar();await upload();
  assert.equal((await page.evaluate(()=>window.checkState())).creates,0);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal((await page.evaluate(()=>window.checkState())).creates,0);
  await openFromSidebar();await upload();
  await page.evaluate(()=>window.rejectNextCreate());
  await page.getByRole('button',{name:'Create Board',exact:true}).click();
  await page.getByRole('heading',{name:'Configure the new Board'}).waitFor();
  assert.match(await page.getByRole('alert').innerText(),/Invalid folder fixture/);
  assert.equal((await page.evaluate(()=>window.checkState())).creates,0);
  await page.getByLabel('Board name').fill('Corrected board');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('heading',{name:'Review before creating the Board'}).waitFor();
  await page.getByRole('button',{name:'Create Board',exact:true}).click();
  await page.waitForFunction(()=>window.checkState().done!==null);
  const state=await page.evaluate(()=>window.checkState());
  assert.equal(state.creates,1);assert.equal(state.writes,1);assert.equal(state.current.board.name,'Corrected board');
  assert.deepEqual(state.current.items.map(i=>i.title),['First','Second']);
  assert.deepEqual(state.current.values.map(v=>v.value),[7,'import_1','alpha','Line 1\nLine 2','qa@example.test','2026-12-31T15:45',true,'https://example.test/a',{start:'2026-12-01',end:'2026-12-31'},['import_dd_1'],['10000000-0000-4000-8000-000000000002'],9,'import_2','beta','Line 3\nLine 4','second@example.test','2027-01-01',false,'http://example.test/b',{start:'2027-01-01',end:'2027-01-05'},['import_dd_2'],['10000000-0000-4000-8000-000000000002']]);
  assert.equal(errors.length,0);
  console.log('BOARD_SPREADSHEET_BROWSER_PASS',JSON.stringify({width,theme,ext,cancelNoWrites:true,allStepsLayoutAndFocus:true,duplicateEntryGuard:true,creates:state.creates,batches:state.writes,rows:2,types:11}));
  await context.close();
 }
}finally{await browser.close();server.close();}
