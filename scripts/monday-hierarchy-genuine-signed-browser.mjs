// Genuine loopback browser acceptance: requires already successful 01D4C backend replay.
// All actors ephemeral. The opt-in Formula candidate runs only after the existing signed acceptance on this disposable stack.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,extname} from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as ws} from '../frontend/workspace-identity.js';
assert.equal(process.env.GITHUB_ACTIONS,'true');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const base=new URL(status.API_URL),dburl=new URL(status.DB_URL);
assert.equal(base.origin,'http://127.0.0.1:54321');assert.equal(dburl.hostname,'127.0.0.1');assert.equal(dburl.port,'55432');
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service&&process.env.BOARD_IMPORT_TEST_DEPS&&process.env.CHROME_BIN);
const {Client}=createRequire(resolve(process.env.BOARD_IMPORT_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dburl.toString()});await db.connect();
const one=async(text,args=[]) => (await db.query(text,args)).rows[0];
const request=async(path,{token=anon,key=anon,body}={})=>{
 const r=await fetch(base.origin+path,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{apikey:key,authorization:'Bearer '+token,...(body===undefined?{}:{'content-type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json().catch(()=>null)};
};
const expect=(r,codes=[200])=>{assert.ok(codes.includes(r.status),JSON.stringify({status:r.status,code:r.data?.code,message:r.data?.message}));return r.data;};
const rpc=(user,name,body={})=>request('/rest/v1/rpc/'+name,{token:user?.token||anon,body});
async function actor(label,role){
 const email='hierarchy-ui-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const {id}=expect(await request('/auth/v1/admin/users',{token:service,key:service,body:{email,password,email_confirm:true}}),[200,201]);
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set platform_role='employee',status='active'",[id,email,label]);
 if(role){
  await db.query('insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true',[ws,id]);
  await db.query('insert into public.apsyntra_crm_platform_roles(workspace_id,user_id,role,assigned_by) values($1,$2,$3,$2) on conflict(workspace_id,user_id) do update set role=excluded.role',[ws,id,role]);
 }else await db.query('update public.workspace_members set active=false where workspace_id=$1 and user_id=$2',[ws,id]);
 const session=expect(await request('/auth/v1/token?grant_type=password',{body:{email,password}})),user={id,token:session.access_token};
 assert.equal(expect(await request('/auth/v1/user',{token:user.token})).id,id);
 if(role){const before=expect(await rpc(user,'wm_auth_access_context'));if(before.workspace_id!==ws)expect(await rpc(user,'wm_ws01_select',{p_workspace_id:ws,p_expected_workspace_id:before.workspace_id}));const after=expect(await rpc(user,'wm_auth_access_context'));assert.equal(after.workspace_id,ws);assert.equal(after.user_id,id);}
 return user;
}
const root=resolve(import.meta.dirname,'..'),server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(req.method!=='GET')return res.writeHead(405).end();
 if(pathname==='/fixture'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/frontend/board-import.css"></head><body><main><button id="open">New Board from spreadsheet</button></main></body></html>');}
 if(!/^\/frontend\/[\w/.-]+\.(?:js|css)$/.test(pathname))return res.writeHead(404).end();
 const file=resolve(root,'.'+pathname);if(!file.startsWith(resolve(root,'frontend')+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',extname(file)==='.js'?'text/javascript':'text/css');
 try{res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
const names={create:'wm_spreadsheet_hierarchy_create_once_v1',parent:'wm_spreadsheet_hierarchy_parent_batch_once_v1',child:'wm_spreadsheet_hierarchy_subitems_once_v1',progress:'wm_spreadsheet_hierarchy_progress_v1'};
const mutationNames=new Set([names.create,names.parent,names.child,'wm_spreadsheet_board_create_once','wm_spreadsheet_formula_board_create_once','wm_spreadsheet_board_batch_once']);
let browser;
try{
 assert.equal((await one("select to_regprocedure('public.wm_spreadsheet_hierarchy_create_once_v1(uuid,uuid,uuid,text,text,text,jsonb,jsonb)') is not null ok")).ok,true);
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const fixtureOrigin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
 const viewer=await actor('viewer','viewer'),foreign=await actor('foreign',null);
 const rows=[['Synthetic hierarchy'],['First group'],['Name','Subitems','Note','Status','Item ID (auto generated)'],['Duplicate item','Child one','First note','Open','123'],['Subitems','Name','Status','Date','Item ID (auto generated)'],['','Child one','In progress','2026-12-30','099'],['Duplicate item','','','Open','122'],['','','Retained note','',''],[],['Second group'],['Name','Subitems','Note','Status','Item ID (auto generated)'],['Duplicate item','','Second note','Closed','121']];
 const csv=Buffer.from(rows.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\n'));
 async function open(user,width,theme,drop,formulaCandidate=false){
  const context=await browser.newContext({viewport:{width,height:850},colorScheme:theme,isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();page.setDefaultTimeout(25000);
  const mutations=[],errors=[],outbound=[];let dropped=false;
  page.on('pageerror',e=>errors.push(e.name+': '+e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==fixtureOrigin&&u.origin!==base.origin){outbound.push(u.origin);return route.abort();}
   const name=u.pathname.split('/').at(-1);
   if(u.origin===base.origin&&req.method()==='POST'&&mutationNames.has(name)){
    const args=req.postDataJSON();mutations.push({name,args});
    if(name===drop&&!dropped){
     const receipt=await route.fetch({maxRetries:0});assert.equal(receipt.status(),200,'Lost ACK only after verified real commit');
     dropped=true;return route.abort('connectionreset');
    }
   }
   return route.continue();
  });
  await page.goto(fixtureOrigin+'/fixture');
  await page.evaluate(async c=>{
   document.documentElement.dataset.apsMondayTheme=c.theme;
   const {DomainApi}=await import('/frontend/data.js'),{ApiError}=await import('/frontend/session.js');
   const request=async(path,{method='GET',body,requestKind}={})=>{
    try{
     const response=await fetch(c.base+path,{method,redirect:'error',headers:{apikey:c.key,Authorization:'Bearer '+c.token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
     const data=await response.json().catch(()=>null);
     if(!response.ok)throw new ApiError('Disposable signed request rejected',response.status,data?.code);
     return data;
    }catch(error){if(error instanceof TypeError&&requestKind==='mutation')throw new ApiError('Lost signed acknowledgement; resume exact import',0,'NETWORK');throw error;}
   };
   // Only actual signed transport is adapted; all DomainApi validation/canonical
   // reads and the production parser, planner and generated React host are reused.
   const auth={userId:c.userId,accessToken:c.token,isSignedIn:true,getVerifiedUser:()=>request('/auth/v1/user'),authorized:request};
   const api=new DomainApi(auth);
   const actor=await auth.getVerifiedUser(),scope=await api.context();
   if(actor.id!==c.userId||scope.user_id!==c.userId||scope.workspace_id!==c.workspace||scope.profile.status!=='active')throw Error('Wrong signed fixture actor/workspace');
   const {openSpreadsheetBoardWizard}=await import('/frontend/board/import/spreadsheet-board-ui.js');
   const key='apsyntra:monday-hierarchy:v1:'+c.userId+':'+c.workspace;
   window.fixtureMarker=()=>localStorage.getItem(key);
   window.fixtureResult=null;
   window.readImportedFormula=async boardId=>{
    const detail=await api.board(boardId,{importVerification:true});
    const {formulaValue}=await import('/frontend/board/columns/derived-values.js');
    const formulas=detail.columns.filter(c=>c.data_type==='formula');
    return {columns:detail.columns,values:detail.values,results:detail.items.sort((a,b)=>a.position-b.position).map(item=>formulas.map(column=>formulaValue(detail,item,column)))};
   };
   // Invoke the actual production wizard entry; only signed transport and the
   // final navigation/completion callback are fixture-owned.
   document.querySelector('#open').onclick=()=>openSpreadsheetBoardWizard({
    api,auth,workspaceId:c.workspace,workspaceLabel:'Disposable workspace',stagedFormulaReview:c.formulaCandidate,formulaCreationEnabled:c.formulaCandidate,
    onComplete:async result=>{window.fixtureResult=result;document.querySelector('main').insertAdjacentHTML('beforeend','<p id="completed">Import verified</p>');}
   });
  },{base:base.origin,key:anon,token:user.token,userId:user.id,workspace:ws,theme,formulaCandidate});
  await page.getByRole('button',{name:'New Board from spreadsheet'}).click();
  return {context,page,mutations,errors,outbound,get dropped(){return dropped;}};
 }
 const file={name:'Synthetic.csv',mimeType:'text/csv',buffer:csv};
 const layout=async(page,theme)=>{const f=await page.locator('.spreadsheet-board-dialog').evaluate(d=>({width:d.clientWidth,scroll:d.scrollWidth,body:d.querySelector('.aps-import-body').clientWidth,bodyScroll:d.querySelector('.aps-import-body').scrollWidth,page:document.documentElement.scrollWidth,viewport:innerWidth,theme:getComputedStyle(d).getPropertyValue('--imp-bg').trim()}));assert.ok(f.scroll<=f.width+1&&f.bodyScroll<=f.body+1&&f.page<=f.viewport+1,JSON.stringify(f));assert.equal(f.theme,theme==='dark'?'#252936':'#fff');};
 async function review(page,theme,boardName){
  await page.locator('[data-spreadsheet-file]').setInputFiles(file);
  const mode=page.getByRole('button',{name:'Preserve Monday hierarchy'});
  await mode.waitFor();assert.equal(await mode.getAttribute('aria-pressed'),'true','Recognized Monday hierarchy opens automatically');
  assert.equal((await page.getByLabel('Hierarchy totals').locator('strong').allTextContents()).join(','),'2,3,1,1');
  assert.equal(await page.getByRole('button',{name:'Review column mappings'}).isDisabled(),true);
  const pending=page.getByLabel('Review Excel row 8');await pending.getByLabel('Review action').selectOption('retain');
  await pending.getByRole('combobox',{name:'Target item',exact:true}).selectOption('122');await pending.getByLabel('Empty target column').selectOption('2');await pending.getByLabel('Review reason').fill('Explicit signed fixture retain');await pending.getByRole('button',{name:'Apply review decision'}).click();
  await page.getByRole('button',{name:'Review column mappings'}).click();await page.getByLabel('Board name',{exact:true}).fill(boardName);
  await page.getByLabel('Hierarchy type for Note').selectOption('text');await page.getByLabel('Hierarchy type for Status').selectOption('text');
  await page.getByLabel('Subitem mapping for Status').selectOption('status');await page.getByLabel('Status value In progress',{exact:true}).selectOption('working');await page.getByLabel('Subitem mapping for Date').selectOption('due_date');
  await layout(page,theme);await page.getByRole('button',{name:'Review exact typed plan'}).click();await page.getByRole('heading',{name:'Exact typed plan ready'}).waitFor();await layout(page,theme);
  assert.match(await page.getByLabel('Exact typed hierarchy plan').innerText(),/2 groups · 3 parent items · 1 subitems · 2 columns/);
 }
 for(const [width,theme,drop] of [[1440,'light',names.create],[1440,'dark',names.parent],[390,'light',names.child],[390,'dark',null]]){
  const user=await actor('owner','admin'),f=await open(user,width,theme,drop),{page}=f;
  try{
   const boardName='Disposable hierarchy '+randomUUID();
   await review(page,theme,boardName);
   assert.equal(f.mutations.length,0);assert.equal(await page.evaluate(()=>window.fixtureMarker()),null);
   await page.getByRole('button',{name:'Create hierarchy Board'}).click();
   if(drop){
    await page.getByRole('alert').filter({hasText:'Lost signed acknowledgement'}).waitFor();
    assert.ok(f.dropped);assert.ok(await page.evaluate(()=>window.fixtureMarker()));
    assert.equal(f.mutations.filter(x=>x.name===drop).length,1);
    await page.getByRole('button',{name:'Resume exact import'}).click();
   }
   await page.locator('#completed').waitFor();const result=await page.evaluate(()=>window.fixtureResult);
   assert.deepEqual({groups:result.groups,rows:result.rows,subitems:result.subitems,columns:result.columns},{groups:2,rows:3,subitems:1,columns:2});
   assert.equal(await page.evaluate(()=>window.fixtureMarker()),null);
   const board=result.boardId,scope={p_request_id:f.mutations[0].args.p_request_id,p_workspace_id:ws,p_board_id:board};
   const progress=expect(await rpc(user,names.progress,scope));assert.deepEqual(progress.parents.map(p=>[p.sourceRow,p.sourceId,p.ordinal]),[[4,'123',0],[7,'122',1],[12,'121',2]]);
   assert.deepEqual(progress.children.map(c=>[c.sourceRow,c.sourceId,c.parentId]),[[6,'099',progress.parents[0].itemId]]);
   assert.equal(new Set(progress.parents.map(p=>p.itemId)).size,3);
   assert.equal(Number((await one('select count(*) n from public.work_boards where name=$1 and workspace_id=$2',[boardName,ws])).n),1);
   const parents=(await db.query('select i.id,i.title,i.group_id from public.work_board_items i join public.work_board_groups g on g.id=i.group_id where i.board_id=$1 order by g.position,i.position,i.id',[board])).rows;
   assert.deepEqual(parents.map(p=>[p.id,p.group_id,p.title]),progress.parents.map(p=>[p.itemId,p.groupId,'Duplicate item']));
   const groups=(await db.query('select id,title from public.work_board_groups where board_id=$1 order by position',[board])).rows;
   assert.deepEqual(groups.map(g=>g.title),['First group','Second group']);assert.deepEqual(groups.map(g=>g.id),progress.groups.map(g=>g.groupId));
   const notes=(await db.query("select v.value from public.work_board_item_values v join public.work_board_items i on i.id=v.item_id join public.work_board_columns c on c.id=v.column_id join public.work_board_groups g on g.id=i.group_id where i.board_id=$1 and c.name='Note' order by g.position,i.position,i.id",[board])).rows;
   assert.deepEqual(notes.map(x=>x.value),['First note','Retained note','Second note']);
   const children=(await db.query('select id,parent_id,title,status,due_date::text from private.wm_board_subitems_v1 where parent_id=any($1::uuid[])',[progress.parents.map(p=>p.itemId)])).rows;
   assert.deepEqual(children,[{id:progress.children[0].subitemId,parent_id:progress.parents[0].itemId,title:'Child one',status:'working',due_date:'2026-12-30'}]);
   assert.equal(Number((await one("select count(*) n from public.work_board_events where board_id=$1 and event_type='subitem.create'",[board])).n),1);
   await db.query("insert into public.work_board_members(board_id,user_id,role,added_by) values($1,$2,'viewer',$3) on conflict(board_id,user_id) do update set role='viewer'",[board,viewer.id,user.id]);
   const childArgs=f.mutations.find(x=>x.name===names.child).args;
   for(const outsider of [viewer,foreign,null]){expect(await rpc(outsider,names.progress,scope),[401,403]);expect(await rpc(outsider,names.child,childArgs),[401,403]);}
   const requestCounts=Object.fromEntries([...mutationNames].map(n=>[n,f.mutations.filter(x=>x.name===n).length]));
   // Explicit Resume always replays create once, and the exact pending batch/child once.
   assert.equal(requestCounts[names.create],drop?2:1);
   assert.equal(requestCounts[names.parent],drop===names.parent?3:2);
   assert.equal(requestCounts[names.child],drop===names.child?2:1);
   for(const n of [names.create,names.parent,names.child])if(n===drop){const attempts=f.mutations.filter(x=>x.name===n);assert.deepEqual(attempts[0].args,attempts[1].args);}
   const sid=JSON.parse(Buffer.from(user.token.split('.')[1],'base64url')).session_id;
   await db.query('delete from auth.sessions where id=$1',[sid]);expect(await rpc(user,names.progress,scope),[401,403]);expect(await rpc(user,names.child,childArgs),[401,403]);
   assert.equal(Number((await one("select count(*) n from public.work_board_events where board_id=$1 and event_type='subitem.create'",[board])).n),1);
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.outbound,[]);
   console.log('GENUINE_HIERARCHY_PRODUCT_HOST_PASS',JSON.stringify({width,theme,drop,exactPhysicalRows:true,groups:2,parents:3,children:1,duplicateTitles:true,retainedValue:true,oneBoard:true,scopeDenials:true,requestCounts}));
  }finally{await f.context.close();}
 }
 // Flat path genuinely uses existing createSpreadsheetBoard, never hierarchy APIs.
 const flatOwner=await actor('flat','admin'),f=await open(flatOwner,390,'dark',null);
 try{
  await f.page.locator('[data-spreadsheet-file]').setInputFiles({name:'Ordinary.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Note\nFirst,alpha\nSecond,beta')});
  assert.equal(await f.page.getByRole('button',{name:'Preserve Monday hierarchy'}).count(),0);
  await f.page.getByRole('button',{name:'Next',exact:true}).click();await f.page.getByRole('button',{name:'Next',exact:true}).click();
  await f.page.getByLabel('Type for Note').selectOption('text');await f.page.getByRole('button',{name:'Next',exact:true}).click();
  await f.page.getByRole('button',{name:'Create Board',exact:true}).click();await f.page.locator('#completed').waitFor();
  const result=await f.page.evaluate(()=>window.fixtureResult);assert.equal(result.rows,2);assert.ok(result.boardId);
  assert.deepEqual(f.mutations.map(x=>x.name),['wm_spreadsheet_board_create_once','wm_spreadsheet_board_batch_once']);
  assert.equal(Number((await one('select count(*) n from public.work_board_items where board_id=$1',[result.boardId])).n),2);
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.outbound,[]);console.log('GENUINE_FLAT_PRODUCT_HOST_REGRESSION_PASS');
 }finally{await f.context.close();}
 if(process.env.CP_FORMULA_CANDIDATE==='1'){
  // This file is already guarded to the GitHub-hosted loopback replay stack.
  // The pinned replay may already include this registered forward migration.
  // Never apply the same CREATE FUNCTION twice or silently override its owner.
  const registeredFormula=await readFile(resolve(root,'supabase/migrations/20270102065358_cp_board_import_formula_01d2.sql'));
  assert.equal(createHash('sha256').update(registeredFormula).digest('hex'),'f54bf196e1baa04f083fed2c06d4b92a6dea1173d99a42b15d8c498bb86c9c0d');
  const alreadyInstalled=(await one("select to_regprocedure('public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb)') is not null ok")).ok;
  if(!alreadyInstalled)await db.query(registeredFormula.toString('utf8'));
  await db.query("NOTIFY pgrst, 'reload schema'");
  const formulaRpc='wm_spreadsheet_formula_board_create_once';
  // PostgREST reloads its local schema cache asynchronously.
  const invalid={p_request_id:null,p_workspace_id:ws,p_folder_id:null,p_name:'',p_description:'',p_primary_label:'Name',p_columns:[],p_source_digest:'',p_formulas:[]};
  let schemaReady=false;
  for(let attempt=0;attempt<20;attempt++){
   const check=await rpc(flatOwner,formulaRpc,invalid);
   if(check.status===400){schemaReady=true;break;}
   if(check.status!==404)throw Error('Unexpected Formula candidate schema probe status '+check.status);
   await new Promise(ok=>setTimeout(ok,250));
  }
  assert.ok(schemaReady,'Formula candidate schema cache not ready');
  for(const [width,theme,drop] of [[1440,'light',formulaRpc],[390,'dark',null]]){
   const fixture=await open(flatOwner,width,theme,drop,true),{page}=fixture;
   try{
    await page.locator('[data-spreadsheet-file]').setInputFiles({name:'Formula-'+randomUUID()+'.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Qty,Total,Adjusted\nOne,21,999,888\nTwo,10,777,666')});
    const next=page.getByRole('button',{name:'Next',exact:true});
    await next.click();await next.click();
    await page.getByLabel('Type for Qty').selectOption('number');
    await page.getByLabel('Type for Total').selectOption('formula');
    await page.getByLabel('Type for Adjusted').selectOption('formula');
    await page.getByLabel('Formula for Total').fill('{Qty}*2');
    await page.getByLabel('Formula for Adjusted').fill('{Total}+1');
    await page.getByLabel('Use these native expressions instead of saved spreadsheet results').check();
    await next.click();
    assert.equal(fixture.mutations.length,0);
    await page.getByRole('button',{name:'Create Board',exact:true}).click();
    await page.locator('#completed').waitFor();
    const result=await page.evaluate(()=>window.fixtureResult);
    assert.equal(result.rows,2);assert.equal(result.columns,3);
    const signed=await page.evaluate(boardId=>window.readImportedFormula(boardId),result.boardId);
    assert.deepEqual(signed.results,[[42,43],[20,21]]);
    const [qty,total,adjusted]=signed.columns.sort((a,b)=>a.position-b.position);
    assert.equal(total.config.formula,'{'+qty.id+'}*2');
    assert.deepEqual(total.config.refs,{[qty.id]:'Qty'});
    assert.equal(adjusted.config.formula,'{'+total.id+'}+1');
    assert.equal(signed.values.filter(v=>v.column_id===total.id||v.column_id===adjusted.id).length,0);
    assert.equal(Number((await one('select count(*) n from public.work_board_items where board_id=$1',[result.boardId])).n),2);
    const creates=fixture.mutations.filter(x=>x.name===formulaRpc);
    assert.equal(creates.length,drop?2:1);
    if(drop){assert.ok(fixture.dropped);assert.deepEqual(creates[0].args,creates[1].args);}
    assert.equal(fixture.mutations.filter(x=>x.name==='wm_spreadsheet_board_batch_once').length,1);
    assert.equal(Number((await one('select count(*) n from public.work_board_item_values where column_id=any($1::uuid[])',[[total.id,adjusted.id]])).n),0);
    for(const outsider of [viewer,foreign,null])expect(await rpc(outsider,formulaRpc,creates[0].args),[401,403]);
    const fresh=await open(flatOwner,width,theme,null,true);
    try{
     const persisted=await fresh.page.evaluate(boardId=>window.readImportedFormula(boardId),result.boardId);
     assert.deepEqual(persisted.results,signed.results);
     assert.deepEqual(persisted.columns.sort((a,b)=>a.position-b.position),signed.columns);
     assert.equal(fresh.mutations.length,0);
    }finally{await fresh.context.close();}
    assert.deepEqual(fixture.errors,[]);assert.deepEqual(fixture.outbound,[]);
    console.log('GENUINE_FORMULA_CANDIDATE_PASS',JSON.stringify({width,theme,drop,rows:2,formulaColumns:2,calculatedResults:true,physicalFormulaValues:0}));
   }finally{await fixture.context.close();}
  }
 }
}finally{await browser?.close();if(server.listening){server.closeAllConnections();await new Promise(ok=>server.close(ok));}await db.end();}
