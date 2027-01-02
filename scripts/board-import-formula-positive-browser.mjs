// Positive Formula acceptance only. Run against the existing disposable signed Board stack.
// Usage: node scripts/board-import-formula-positive-browser.mjs <local-stack.json> <registered-01d2-sql>
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,extname} from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import * as XLS from '../frontend/board/import/vendor/sheetjs/xlsx.mjs';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspace} from '../frontend/workspace-identity.js';

assert.equal(process.env.GITHUB_ACTIONS,'true','Use the ordinary disposable CI stack only.');
const [stackFile,migrationFile]=process.argv.slice(2);
assert.ok(stackFile&&migrationFile&&process.env.BOARD_IMPORT_TEST_DEPS&&process.env.CHROME_BIN);
const status=JSON.parse(await readFile(stackFile,'utf8'));
const base=new URL(status.API_URL),dburl=new URL(status.DB_URL);
assert.equal(base.origin,'http://127.0.0.1:54321');
assert.equal(dburl.hostname,'127.0.0.1');assert.equal(dburl.port,'55432');
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service);
assert.equal(resolve(migrationFile),resolve(import.meta.dirname,'../supabase/migrations/20270102140059_cp_board_import_formula_01d2.sql'),'Use the exact registered Formula migration.');
const sql=await readFile(migrationFile,'utf8');
assert.equal(Buffer.byteLength(sql),5843);
assert.equal(createHash('sha256').update(sql).digest('hex'),'f54bf196e1baa04f083fed2c06d4b92a6dea1173d99a42b15d8c498bb86c9c0d','Use the exact installed and reviewed 01D.2 migration.');
const {Client}=createRequire(resolve(process.env.BOARD_IMPORT_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dburl.toString()});
const request=async(path,{token=anon,key=anon,body}={})=>{
 const r=await fetch(base.origin+path,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(15000),
  headers:{apikey:key,authorization:'Bearer '+token,...(body===undefined?{}:{'content-type':'application/json'})},
  body:body===undefined?undefined:JSON.stringify(body)});
 assert.ok(r.ok,'Disposable signed request failed: '+r.status);
 return r.json();
};
const rpc=(user,name,body={})=>request('/rest/v1/rpc/'+name,{token:user.token,body});
async function createQaOwner(){
 // Same fresh-account provisioning and genuine password sign-in as the existing signed Board fixture.
 // No existing identity is reused or impersonated.
 const email='formula-ui-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const {id}=await request('/auth/v1/admin/users',{token:service,key:service,body:{email,password,email_confirm:true}});
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set platform_role='employee',status='active'",[id,email,'Disposable Formula QA']);
 await db.query('insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true',[workspace,id]);
 await db.query('insert into public.apsyntra_crm_platform_roles(workspace_id,user_id,role,assigned_by) values($1,$2,$3,$2) on conflict(workspace_id,user_id) do update set role=excluded.role',[workspace,id,'admin']);
 const session=await request('/auth/v1/token?grant_type=password',{body:{email,password}});
 const user={id,token:session.access_token};
 assert.equal((await request('/auth/v1/user',{token:user.token})).id,id);
 const before=await rpc(user,'wm_auth_access_context');
 if(before.workspace_id!==workspace)await rpc(user,'wm_ws01_select',{p_workspace_id:workspace,p_expected_workspace_id:before.workspace_id});
 const after=await rpc(user,'wm_auth_access_context');
 assert.equal(after.workspace_id,workspace);assert.equal(after.user_id,id);assert.equal(after.profile.status,'active');
 return user;
}
const root=resolve(import.meta.dirname,'..');
const server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(req.method!=='GET')return res.writeHead(405).end();
 if(pathname==='/fixture'){
  res.setHeader('Content-Type','text/html');
  return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/frontend/board-import.css"></head><body><main><button id="open">New Board from spreadsheet</button></main></body></html>');
 }
 if(!/^\/frontend\/[\w/.-]+\.(?:m?js|css)$/.test(pathname))return res.writeHead(404).end();
 const path=resolve(root,'.'+pathname);
 if(!path.startsWith(resolve(root,'frontend')+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',extname(path)==='.css'?'text/css':'text/javascript');
 try{res.end(await readFile(path));}catch{res.writeHead(404).end();}
});
const expressions={
 Adjusted:'{Total}+1',Total:'{Cost}*{Units}',Label:'{Name}&"!"',
 Decision:'IF({Active},"yes","no")',Start:'{Period#Start}',
 Duration:'DAYS({Period#End},{Period#Start})',BlankFlag:'IF(ISBLANK({Cost}),"blank","value")',
 Ratio:'DIVIDE({Cost},{Units})'
};
const headers=['Name','Identifier','Cost','Units','Active','Period',...Object.keys(expressions)];
const data=[
 ['One','00123',21,2,true,'2027-01-02..2027-01-04'],
 ['Two','007',0,0,false,'2027-01-05..2027-01-06'],
 ['Three','000','',1,false,'2027-01-07..2027-01-07']
];
const rows=[headers,...data.map(row=>[...row,...Object.keys(expressions).map(()=>999)])];
function spreadsheet(format){
 if(format==='csv')return {name:'formula.csv',mimeType:'text/csv',buffer:Buffer.from(rows.map(row=>row.join(',')).join('\n'))};
 const workbook=XLS.utils.book_new();
 XLS.utils.book_append_sheet(workbook,XLS.utils.aoa_to_sheet(rows),'Formula sample');
 return {name:'formula.'+format,mimeType:format==='xls'?'application/vnd.ms-excel':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  buffer:Buffer.from(XLS.write(workbook,{bookType:format==='xls'?'biff8':'xlsx',type:'array'}))};
}
const createName='wm_spreadsheet_formula_board_create_once',batchName='wm_spreadsheet_board_batch_once';
const writeNames=new Set([createName,batchName,'wm_set_board_cell_if_current','wm_board_schema_mutate']);
let browser,connected=false;
try{
 await db.connect();connected=true;
 const exists=await db.query("select to_regprocedure('public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb)') is not null as present");
 assert.equal(exists.rows[0].present,false,'The registered Formula migration must not already be applied in this disposable test.');
 await db.query(sql);
 const installed=await db.query("select to_regprocedure('public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb)') is not null as present");
 assert.equal(installed.rows[0].present,true);
 const user=await createQaOwner();
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
 async function open(width,theme,drop=null){
  const context=await browser.newContext({viewport:{width,height:850},colorScheme:theme,isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();page.setDefaultTimeout(25000);
  const writes=[],errors=[],outbound=[];let dropped=false;
  page.on('pageerror',e=>errors.push(e.name+': '+e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin&&url.origin!==base.origin){outbound.push(url.origin);return route.abort();}
   const name=url.pathname.split('/').at(-1);
   if(url.origin===base.origin&&req.method()==='POST'&&writeNames.has(name)){
    writes.push({name,args:req.postDataJSON()});
    if(name===drop&&!dropped){
     const receipt=await route.fetch({maxRetries:0});
     assert.equal(receipt.status(),200,'Drop acknowledgement only after a real ordinary commit.');
     dropped=true;return route.abort('connectionreset');
    }
   }
   return route.continue();
  });
  async function initialize(){
   await page.goto(origin+'/fixture');
   await page.evaluate(async c=>{
    document.documentElement.dataset.apsMondayTheme=c.theme;
    const {DomainApi}=await import('/frontend/data.js'),{ApiError}=await import('/frontend/session.js');
    const send=async(path,{method='GET',body,requestKind}={})=>{
     try{
      const response=await fetch(c.base+path,{method,redirect:'error',headers:{apikey:c.key,Authorization:'Bearer '+c.token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw new ApiError('Disposable signed request rejected',response.status,data?.code);
      return data;
     }catch(error){if(error instanceof TypeError&&requestKind==='mutation')throw new ApiError('Lost signed acknowledgement; resume exact import',0,'NETWORK');throw error;}
    };
    const auth={userId:c.userId,accessToken:c.token,isSignedIn:true,getVerifiedUser:()=>send('/auth/v1/user'),authorized:send};
    const api=new DomainApi(auth);
    const actor=await auth.getVerifiedUser(),scope=await api.context();
    if(actor.id!==c.userId||scope.user_id!==c.userId||scope.workspace_id!==c.workspace||scope.profile.status!=='active')throw Error('Wrong signed QA owner/workspace.');
    const {openSpreadsheetBoardWizard}=await import('/frontend/board/import/spreadsheet-board-ui.js');
    const {formulaValue}=await import('/frontend/board/columns/derived-values.js');
    const {showFormula}=await import('/frontend/board/columns/formula.js');
    const {BoardStructureClient}=await import('/frontend/board/crud/structure-admin.js');
    const read=boardId=>api.board(boardId,{importVerification:true});
    window.fixtureMarker=()=>localStorage.getItem('apsyntra:spreadsheet-board:'+c.userId+':'+c.workspace);
    window.fixtureResult=null;
    window.readFormula=async boardId=>{
     const detail=await read(boardId),columns=[...detail.columns].sort((a,b)=>a.position-b.position);
     const formulas=columns.filter(column=>column.data_type==='formula');
     const items=[...detail.items].sort((a,b)=>a.position-b.position);
     return {board:detail.board,columns,values:detail.values,items,
      results:items.map(item=>Object.fromEntries(formulas.map(column=>[column.name,formulaValue(detail,item,column)]))),
      shown:Object.fromEntries(formulas.map(column=>[column.name,showFormula(column.config,[{ref:'record',name:'Name'},...columns.map(c=>({ref:c.id,name:c.name}))])]))};
    };
    window.changeCost=async boardId=>{
     const detail=await read(boardId),cost=detail.columns.find(c=>c.name==='Cost'),item=detail.items.find(i=>i.title==='One');
     const value=detail.values.find(v=>v.item_id===item.id&&v.column_id===cost.id)?.value;
     if(value!==21)throw Error('Unexpected starting QA value.');
     return api.setBoardCellCas(item.id,cost.id,10,value);
    };
    window.renameCost=async boardId=>{
     const detail=await read(boardId),cost=detail.columns.find(c=>c.name==='Cost');
     const client=new BoardStructureClient(api);
     return client.mutate(detail,{action:'update',columnId:cost.id,name:'Revised Cost',type:cost.data_type,config:cost.config,visible:cost.visible!==false});
    };
    document.querySelector('#open').onclick=()=>openSpreadsheetBoardWizard({
     api,auth,workspaceId:c.workspace,workspaceLabel:'Disposable workspace',stagedFormulaReview:true,formulaCreationEnabled:true,
     onComplete:async result=>{window.fixtureResult=result;document.querySelector('main').insertAdjacentHTML('beforeend','<p id="completed">Import verified</p>');}
    });
   },{base:base.origin,key:anon,token:user.token,userId:user.id,workspace,theme});
  }
  await initialize();
  return {page,context,initialize,writes,errors,outbound,get dropped(){return dropped;}};
 }
 function exactBoard(snapshot,boardId){
  assert.equal(snapshot.board.id,boardId);assert.equal(snapshot.board.workspace_id,workspace);
  assert.deepEqual(snapshot.items.map(item=>item.title),['One','Two','Three']);
  assert.equal(new Set(snapshot.items.map(item=>item.id)).size,3);
  assert.equal(snapshot.columns.length,headers.length-1);
  assert.equal(new Set(snapshot.columns.map(column=>column.id)).size,headers.length-1);
  const columns=new Map(snapshot.columns.map(column=>[column.name,column]));
  const formulas=Object.keys(expressions).map(name=>columns.get(name));
  assert.ok(formulas.every(column=>column.data_type==='formula'));
  const ids=new Set(formulas.map(column=>column.id));
  assert.equal(snapshot.values.filter(v=>ids.has(v.column_id)).length,0,'Native Formula results are not stored source values.');
  const cost=columns.get('Cost')??columns.get('Revised Cost'),units=columns.get('Units'),total=columns.get('Total');
  assert.equal(total.config.formula,'{'+cost.id+'}*{'+units.id+'}');
  assert.equal(columns.get('Adjusted').config.formula,'{'+total.id+'}+1');
  assert.ok([cost.name,'Cost'].includes(total.config.refs[cost.id]));
  assert.equal(total.config.refs[units.id],'Units');
  assert.equal(columns.get('Label').config.formula,'{record}&"!"');
  const identifier=columns.get('Identifier');
  assert.equal(identifier.data_type,'text');
  assert.deepEqual(snapshot.items.map(item=>snapshot.values.find(v=>v.item_id===item.id&&v.column_id===identifier.id)?.value),['00123','007','000']);
  return {costId:cost.id,formulaId:total.id};
 }
 function results(snapshot,changed=false){
  const [first,second,third]=snapshot.results;
  assert.equal(first.Total,changed?20:42);assert.equal(first.Adjusted,changed?21:43);
  assert.equal(first.Label,'One!');assert.equal(first.Decision,'yes');assert.equal(first.Start,'2027-01-02');assert.equal(first.Duration,2);assert.equal(first.BlankFlag,'value');assert.equal(first.Ratio,changed?5:10.5);
  assert.equal(second.Total,0);assert.equal(second.Adjusted,1);assert.equal(second.Decision,'no');assert.equal(second.Duration,1);assert.equal(second.BlankFlag,'value');assert.match(second.Ratio.error,/division by zero/i);
  assert.equal(third.Total,0);assert.equal(third.Adjusted,1);assert.equal(third.Decision,'no');assert.equal(third.Duration,0);assert.equal(third.BlankFlag,'blank');assert.equal(third.Ratio,0);
 }
 for(const [width,theme,format,drop] of [[1440,'light','csv',createName],[1440,'dark','xlsx',null],[390,'light','xls',batchName],[390,'dark','csv',null]]){
  const f=await open(width,theme,drop),page=f.page;
  try{
   const boardName='Disposable Formula '+randomUUID();
   await page.getByRole('button',{name:'New Board from spreadsheet'}).click();
   await page.locator('[data-spreadsheet-file]').setInputFiles(spreadsheet(format));
   await page.getByRole('heading',{name:'Select the header row'}).waitFor();
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByRole('heading',{name:'Select the item name column'}).waitFor();
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByRole('heading',{name:'Configure the new Board'}).waitFor();
   await page.getByLabel('Board name',{exact:true}).fill(boardName);
   assert.equal(await page.getByLabel('Type for Identifier',{exact:true}).inputValue(),'text');
   for(const [column,type] of Object.entries({Cost:'number',Units:'number',Active:'checkbox',Period:'timeline'}))
    await page.getByLabel('Type for '+column,{exact:true}).selectOption(type);
   for(const [column,expression] of Object.entries(expressions)){
    await page.getByLabel('Type for '+column,{exact:true}).selectOption('formula');
    await page.getByRole('textbox',{name:'Formula for '+column,exact:true}).fill(expression);
   }
   await page.getByLabel('Use these native expressions instead of saved spreadsheet results',{exact:true}).check();
   const dialog=await page.locator('.spreadsheet-board-dialog').evaluate(d=>({w:d.clientWidth,s:d.scrollWidth,page:document.documentElement.scrollWidth,view:innerWidth}));
   assert.ok(dialog.s<=dialog.w+1&&dialog.page<=dialog.view+1,'Formula controls must fit the viewport.');
   await page.getByRole('button',{name:'Next',exact:true}).click();
   await page.getByLabel('Reviewed Formula columns').waitFor();
   assert.equal(f.writes.length,0);assert.equal(await page.evaluate(()=>window.fixtureMarker()),null);
   await page.getByRole('button',{name:'Create Board',exact:true}).click();
   await page.locator('#completed').waitFor({timeout:90000});
   const completion=await page.evaluate(()=>window.fixtureResult);
   assert.equal(completion.rows,3);assert.equal(completion.columns,headers.length-1);
   const boardId=completion.boardId;
   assert.equal(await page.evaluate(()=>window.fixtureMarker()),null);
   const creating=f.writes.filter(w=>w.name===createName),batches=f.writes.filter(w=>w.name===batchName);
   assert.equal(creating.length,drop===createName?2:1);assert.equal(batches.length,drop===batchName?2:1);
   assert.equal(f.dropped,drop!==null);
   if(drop===createName)assert.deepEqual(creating[0].args,creating[1].args);
   if(drop===batchName)assert.deepEqual(batches[0].args,batches[1].args);
   const duplicates=await db.query('select count(*)::int as n from public.work_boards where workspace_id=$1 and name=$2',[workspace,boardName]);
   assert.equal(duplicates.rows[0].n,1,'Exactly one unique QA Board was persisted.');
   let snapshot=await page.evaluate(id=>window.readFormula(id),boardId);
   const original=exactBoard(snapshot,boardId);results(snapshot);
   await page.evaluate(id=>window.changeCost(id),boardId);
   snapshot=await page.evaluate(id=>window.readFormula(id),boardId);results(snapshot,true);
   await page.evaluate(id=>window.renameCost(id),boardId);
   snapshot=await page.evaluate(id=>window.readFormula(id),boardId);
   assert.deepEqual(exactBoard(snapshot,boardId),original);results(snapshot,true);assert.equal(snapshot.shown.Total,'{Revised Cost}*{Units}');
   // Reopen the same ordinary signed account and independently read the persisted Board.
   await f.initialize();
   snapshot=await page.evaluate(id=>window.readFormula(id),boardId);
   assert.deepEqual(exactBoard(snapshot,boardId),original);results(snapshot,true);assert.equal(snapshot.shown.Total,'{Revised Cost}*{Units}');
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.outbound,[]);
   console.log('SIGNED_FORMULA_POSITIVE_PASS',JSON.stringify({format,width,theme,lostAcknowledgement:drop,rows:3,columns:headers.length-1,oneBoard:true,derivedOnly:true,editRenameReopen:true}));
  }finally{await f.context.close();}
 }
}finally{
 await browser?.close();
 if(server.listening){server.closeAllConnections();await new Promise(ok=>server.close(ok));}
 if(connected)await db.end();
}
