// Positive native Doc acceptance only. Run against the existing disposable signed Board stack.
// Usage: node scripts/board-import-doc-positive-browser.mjs <local-stack.json> <registered-01d2-sql> <doc-candidate-sql>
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
const [stackFile,migrationFile,docFile]=process.argv.slice(2);
assert.ok(stackFile&&migrationFile&&docFile&&process.env.BOARD_IMPORT_TEST_DEPS&&process.env.CHROME_BIN);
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
assert.equal(resolve(docFile),resolve(import.meta.dirname,'../supabase/migration-candidates/board-spreadsheet-native-doc.sql'),'Use only the exact reviewed Doc candidate.');
const docSql=await readFile(docFile,'utf8');
assert.equal(Buffer.byteLength(docSql),5777);
assert.equal(createHash('sha256').update(docSql).digest('hex'),'e2b76cdf6f47f87ec269ff274dd64a4c7608f5d1e27246b5601a97fcbfb9baee','Use exact reviewed Doc creation candidate.');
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
 const email='doc-ui-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const {id}=await request('/auth/v1/admin/users',{token:service,key:service,body:{email,password,email_confirm:true}});
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set platform_role='employee',status='active'",[id,email,'Disposable Doc QA']);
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
const tree={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Native bold',marks:[{type:'bold'}]}]}]};
const rowsFor=mixed=>[['Name','Identifier','Report','Notes',...(mixed?['Cost','Total']:[])],
 ['Same','00123','First\n\nline',JSON.stringify(tree),...(mixed?[6,900]:[])],
 ['Same','007','Second','',...(mixed?[7,900]:[])]];
function spreadsheet(format,mixed){
 const rows=rowsFor(mixed);
 if(format==='csv')return {name:'docs.csv',mimeType:'text/csv',buffer:Buffer.from(rows.map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n'))};
 const workbook=XLS.utils.book_new();XLS.utils.book_append_sheet(workbook,XLS.utils.aoa_to_sheet(rows),'Doc sample');
 return {name:'docs.'+format,mimeType:format==='xls'?'application/vnd.ms-excel':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(XLS.write(workbook,{bookType:format==='xls'?'biff8':'xlsx',type:'array'}))};
}
const createName='wm_spreadsheet_formula_board_create_once',batchName='wm_spreadsheet_board_batch_once',docSave='wm_board_doc_save_v1';
const writeNames=new Set([createName,batchName,docSave,'wm_set_board_cell_if_current','wm_board_schema_mutate']);
let browser,connected=false;
try{
 await db.connect();connected=true;
 const exists=await db.query("select to_regprocedure('public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb)') is not null as present");
 assert.equal(exists.rows[0].present,false,'Use the same disposable positive stack as Formula acceptance.');
 await db.query(sql);await db.query(docSql);
 const user=await createQaOwner();
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
 async function open(width,theme,mode){
  const context=await browser.newContext({viewport:{width,height:850},colorScheme:theme,isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();page.setDefaultTimeout(25000);
  const writes=[],errors=[],outbound=[];let commits=0,dropped=false;
  page.on('pageerror',e=>errors.push(e.name+': '+e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin&&url.origin!==base.origin){outbound.push(url.origin);return route.abort();}
   const name=url.pathname.split('/').at(-1);
   if(url.origin===base.origin&&req.method()==='POST'&&writeNames.has(name)){
    writes.push({name,args:req.postDataJSON()});
    if(name===docSave){
     if(mode==='interrupt'&&!dropped&&commits===1){dropped=true;return route.abort('connectionreset');}
     if(mode==='lost-ack'&&!dropped){const receipt=await route.fetch({maxRetries:0});assert.equal(receipt.status(),200,'Drop only after genuine ordinary Doc commit.');commits++;dropped=true;return route.abort('connectionreset');}
     commits++;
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
    const api=new DomainApi(auth),actor=await auth.getVerifiedUser(),scope=await api.context();
    if(actor.id!==c.userId||scope.user_id!==c.userId||scope.workspace_id!==c.workspace||scope.profile.status!=='active')throw Error('Wrong signed QA owner/workspace.');
    const {openSpreadsheetBoardWizard}=await import('/frontend/board/import/spreadsheet-board-ui.js');
    const {loadBoardDoc}=await import('/frontend/board/collaboration/board-docs.js');
    const {formulaValue}=await import('/frontend/board/columns/derived-values.js');
    window.fixtureMarker=()=>localStorage.getItem('apsyntra:spreadsheet-board:'+c.userId+':'+c.workspace);
    window.fixtureResult=null;
    window.readDocs=async (id,requestId)=>{
     const detail=await api.board(id,{importVerification:true}),items=[...detail.items].sort((a,b)=>a.position-b.position),columns=[...detail.columns].sort((a,b)=>a.position-b.position);
     const docs=[];
     for(const item of items)for(const column of columns.filter(c=>c.data_type==='doc'))docs.push({itemId:item.id,columnId:column.id,name:column.name,doc:(await loadBoardDoc(api,id,item.id,column.id)).doc});
     const formula=columns.find(c=>c.data_type==='formula');
     const receipt=await api.rpc('wm_spreadsheet_attachment_rows_v1',{p_request_id:requestId,p_workspace_id:c.workspace,p_board_id:id},{requestKind:'read',freshRead:true});
     return {board:detail.board,items,columns,values:detail.values,docs,receipt,formula:formula?items.map(item=>formulaValue(detail,item,formula)):null};
    };
    document.querySelector('#open').onclick=()=>openSpreadsheetBoardWizard({api,auth,workspaceId:c.workspace,workspaceLabel:'Disposable workspace',stagedFormulaReview:true,formulaCreationEnabled:true,stagedDocReview:true,docCreationEnabled:true,
     onComplete:async result=>{window.fixtureResult=result;document.querySelector('main').insertAdjacentHTML('beforeend','<p id="completed">Import verified</p>');}});
   },{base:base.origin,key:anon,token:user.token,userId:user.id,workspace,theme});
  }
  await initialize();
  return {page,context,initialize,writes,errors,outbound,get dropped(){return dropped;}};
 }
 for(const [width,theme,format,mixed,mode] of [[1440,'light','csv',false,'lost-ack'],[1440,'dark','xlsx',true,null],[390,'light','xls',true,'interrupt'],[390,'dark','csv',false,null]]){
  const f=await open(width,theme,mode),page=f.page;
  const click=locator=>width===390?locator.tap():locator.click();
  try{
   const boardName='Disposable Doc '+randomUUID();
   await click(page.getByRole('button',{name:'New Board from spreadsheet'}));
   await page.locator('[data-spreadsheet-file]').setInputFiles(spreadsheet(format,mixed));
   await page.getByRole('heading',{name:'Select the header row'}).waitFor();
   await click(page.getByRole('button',{name:'Next',exact:true}));
   await page.getByRole('heading',{name:'Select the item name column'}).waitFor();
   await click(page.getByRole('button',{name:'Next',exact:true}));
   await page.getByRole('heading',{name:'Configure the new Board'}).waitFor();
   await page.getByRole('textbox',{name:'Board name',exact:true}).fill(boardName);
   assert.equal(await page.getByLabel('Type for Identifier',{exact:true}).inputValue(),'text');
   for(const [column,source] of [['Report','literal'],['Notes','native-json']]){
    await page.getByLabel('Type for '+column,{exact:true}).selectOption('doc');
    await page.getByRole('combobox',{name:'Doc source for '+column,exact:true}).selectOption(source);
    await page.getByRole('textbox',{name:'Document title for '+column,exact:true}).fill(column);
   }
   if(mixed){
    await page.getByLabel('Type for Cost',{exact:true}).selectOption('number');
    await page.getByLabel('Type for Total',{exact:true}).selectOption('formula');
    await page.getByRole('textbox',{name:'Formula for Total',exact:true}).fill('{Cost}*2');
    await page.getByLabel('Use these native expressions instead of saved spreadsheet results',{exact:true}).check();
   }
   const geometry=await page.locator('.spreadsheet-board-dialog').evaluate(d=>({w:d.clientWidth,s:d.scrollWidth,page:document.documentElement.scrollWidth,view:innerWidth}));
   assert.ok(geometry.s<=geometry.w+1&&geometry.page<=geometry.view+1,'Doc controls must fit the viewport.');
   await click(page.getByRole('button',{name:'Next',exact:true}));
   await page.getByRole('region',{name:'Reviewed Doc columns'}).waitFor();
   assert.equal(f.writes.length,0);assert.equal(await page.evaluate(()=>window.fixtureMarker()),null);
   assert.match(await page.getByRole('region',{name:'Reviewed Doc columns'}).innerText(),/3 nonblank documents/);
   await click(page.getByRole('button',{name:'Create Board',exact:true}));
   if(mode==='interrupt'){
    const resume=page.getByRole('button',{name:'Resume import',exact:true});await resume.waitFor({timeout:90000});
    const marker=JSON.parse(await page.evaluate(()=>window.fixtureMarker()));assert.equal(marker.docJournal.completed,1);
    await click(resume);
   }
   await page.locator('#completed').waitFor({timeout:90000});
   const result=await page.evaluate(()=>window.fixtureResult);assert.equal(result.rows,2);assert.equal(result.docs,3);
   assert.equal(result.columns,mixed?5:3);assert.equal(await page.evaluate(()=>window.fixtureMarker()),null);
   const creating=f.writes.filter(w=>w.name===createName),batches=f.writes.filter(w=>w.name===batchName),saves=f.writes.filter(w=>w.name===docSave);
   assert.equal(creating.length,mode==='interrupt'?2:1);assert.equal(batches.length,1);assert.equal(saves.length,mode==='interrupt'?4:3);
   if(mode==='interrupt'){assert.deepEqual(creating[0].args,creating[1].args);assert.deepEqual(saves[1].args,saves[2].args);}
   assert.equal(f.dropped,mode!==null);assert.ok(saves.every(s=>s.args.p_revision===0));
   const duplicates=await db.query('select count(*)::int as n from public.work_boards where workspace_id=$1 and name=$2',[workspace,boardName]);
   assert.equal(duplicates.rows[0].n,1);
   const requestId=creating[0].args.p_request_id;
   assert.equal(batches[0].args.p_payload.attachmentRowStart,0);
   const snapshot=await page.evaluate(({id,requestId})=>window.readDocs(id,requestId),{id:result.boardId,requestId});
   assert.deepEqual(snapshot.receipt.rows,snapshot.items.map((item,ordinal)=>({itemId:item.id,ordinal})));
   assert.deepEqual(snapshot.items.map(i=>i.title),['Same','Same']);assert.equal(new Set(snapshot.items.map(i=>i.id)).size,2);
   const docs=snapshot.docs.filter(d=>d.doc);assert.equal(docs.length,3);assert.equal(new Set(docs.map(d=>d.doc.id)).size,3);
   assert.ok(docs.every(d=>d.doc.revision===1&&Object.keys(d.doc.images).length===0&&d.doc.title===d.name));
   for(const d of docs){const matching=saves.find(s=>s.args.p_item_id===d.itemId&&s.args.p_column_id===d.columnId);assert.equal(d.doc.id,matching.args.p_doc_id);assert.deepEqual(d.doc.content,matching.args.p_content);}
   assert.deepEqual(snapshot.docs.find(d=>d.name==='Notes'&&d.itemId===snapshot.items[0].id).doc.content.content[0].content[0].marks,[{type:'bold'}]);
   assert.equal(snapshot.docs.find(d=>d.name==='Notes'&&d.itemId===snapshot.items[1].id).doc,null);
   const identifier=snapshot.columns.find(c=>c.name==='Identifier');assert.deepEqual(snapshot.items.map(i=>snapshot.values.find(v=>v.item_id===i.id&&v.column_id===identifier.id).value),['00123','007']);
   assert.deepEqual(snapshot.formula,mixed?[12,14]:null);
   if(mixed){const formula=snapshot.columns.find(c=>c.data_type==='formula');assert.equal(snapshot.values.filter(v=>v.column_id===formula.id).length,0);}
   await f.initialize();
   const reopened=await page.evaluate(({id,requestId})=>window.readDocs(id,requestId),{id:result.boardId,requestId});assert.deepEqual(reopened,snapshot);
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.outbound,[]);
   console.log('SIGNED_DOC_POSITIVE_PASS',JSON.stringify({format,width,theme,mode,mixed,rows:2,docs:3,oneBoard:true,exactNativeReadback:true,resumedExact:mode==='interrupt'}));
  }finally{await f.context.close();}
 }
}finally{
 await browser?.close();
 if(server.listening){server.closeAllConnections();await new Promise(ok=>server.close(ok));}
 if(connected)await db.end();
}
