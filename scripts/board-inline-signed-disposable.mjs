/** Real GoTrue, production CAS routines replayed in a disposable local stack.
 * No production account, data, or permissions are touched. */
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {openSignedTeamBoard} from './board-team-signed-page-browser.mjs';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
assert.equal(process.env.GITHUB_ACTIONS,'true');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
const apiUrl=new URL(status.API_URL),dbUrl=new URL(status.DB_URL);
assert.equal(apiUrl.hostname,'127.0.0.1');assert.equal(dbUrl.hostname,'127.0.0.1');
const anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service);
const {Client}=createRequire(resolve(process.env.BOARD_INLINE_TEST_TOOLS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl.toString()});
const boardId=randomUUID(),groupId=randomUUID(),itemId=randomUUID(),numberId=randomUUID(),statusId=randomUUID();
async function request(path,{token=anon,key=anon,data}={}){
 const response=await fetch(new URL(path,apiUrl),{
  method:data===undefined?'GET':'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:data===undefined?undefined:JSON.stringify(data)});
 const raw=await response.text();return {status:response.status,body:raw?JSON.parse(raw):null};
}
async function rpc(user,name,data={},expected=200){
 const result=await request('/rest/v1/rpc/'+name,{token:user.token,data});
 assert.ok((Array.isArray(expected)?expected:[expected]).includes(result.status),name+' returned '+result.status+' '+String(result.body?.code??''));
 return result.body;
}
async function actor(label){
 const email='inline-'+label+'-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const creation=await request('/auth/v1/admin/users',{key:service,token:service,data:{email,password,email_confirm:true}});
 assert.ok([200,201].includes(creation.status));const {id}=creation.body;
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status=excluded.status",[id,email,'Inline '+label]);
 await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true",[workspaceId,id]);
 const sign=await request('/auth/v1/token?grant_type=password',{data:{email,password}});
 assert.equal(sign.status,200);assert.equal(sign.body.user.id,id);
 const user={id,email,password,token:sign.body.access_token};
 const ctx=await rpc(user,'wm_auth_access_context');
 if(ctx.workspace_id!==workspaceId)await rpc(user,'wm_ws01_select',{p_workspace_id:workspaceId,p_expected_workspace_id:ctx.workspace_id});
 assert.equal((await rpc(user,'wm_auth_access_context')).workspace_id,workspaceId);
 return user;
}
let browser;
try{
 await db.connect();
 const owner=await actor('owner'),viewer=await actor('viewer');
 await db.query("insert into public.work_boards(id,workspace_id,name,description,status,created_by,updated_by) values($1,$2,'Disposable Board','Isolated inline acceptance','active',$3,$3)",[boardId,workspaceId,owner.id]);
 await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'owner'),($1,$3,'viewer')",[boardId,owner.id,viewer.id]);
 await db.query("insert into public.work_board_groups(id,board_id,title,position) values($1,$2,'Inline fixture group',0)",[groupId,boardId]);
 await db.query("insert into public.work_board_items(id,board_id,group_id,title,position,created_by,updated_by) values($1,$2,$3,'Original Item',0,$4,$4)",[itemId,boardId,groupId,owner.id]);
 const protectedId=randomUUID();
 await db.query("insert into public.work_boards(id,workspace_id,name,description,status,created_by,updated_by) values($1,$2,'Protected fixture','[APSYNTRA:MODULE:autosave-fixture:v1]','active',$3,$3)",[protectedId,workspaceId,owner.id]);
 await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'owner')",[protectedId,owner.id]);
 const labels={labels:[{id:'todo',name:'To do',color:'#7f8a9a',active:true,position:0},{id:'done',name:'Done',color:'#22c55e',active:true,position:1}]};
 const cases=[
  ['text','Original text','Edited desktop','Edited mobile',{}],
  ['long_text','Original text\n','Desktop\nline','Mobile\nline',{}],
  ['number',10,1440,390,{}],
  ['date','2026-12-01','2026-12-02','2026-12-03',{}],
  ['status','todo','done','todo',labels],
  ['dropdown','one','two','one',{options:['one','two']}],
  ['people',owner.id,viewer.id,owner.id,{}],
  ['checkbox',null,true,false,{}],
  ['email','old@example.invalid','desktop@example.invalid','mobile@example.invalid',{}],
  ['url','https://example.invalid/old','https://example.invalid/desktop','https://example.invalid/mobile',{}],
  ['timeline',{end:'2026-12-03',start:'2026-12-01'},{start:'2026-12-04',end:'2026-12-05'},{start:'2026-12-06',end:'2026-12-07'},{}]
 ];
 const constraint=(await db.query("select pg_get_constraintdef(oid) as definition from pg_constraint where conrelid='public.work_board_columns'::regclass and conname='work_board_columns_data_type_check'")).rows[0]?.definition||'';
 // Never activate the separately staged types in this registered-schema test.
 // If already supported by the replayed schema, exercise them too.
 const extraTypes=['phone','rating','percentage'];
 const activeExtra=extraTypes.filter(type=>constraint.includes("'"+type+"'"));
 assert.ok(activeExtra.length===0||activeExtra.length===3,'Unexpected partial staged schema');
 if(activeExtra.length===3)cases.push(
  ['phone','+639123456789','+639987654321','+639876543210',{}],
  ['rating',1,3,4,{max:5}],
  ['percentage',10,25,35,{decimals:2}]);
 const cols=new Map();
 for(const [type,initial,,,config] of cases){
  const colId=randomUUID();cols.set(type,colId);
  await db.query("insert into public.work_board_columns(id,board_id,column_key,name,data_type,position,visible,required,config,created_by,updated_by) values($1,$2,$3,$4,$4,$5,true,false,$6,$7,$7)",[colId,boardId,'custom_'+type,type,cases.findIndex(row=>row[0]===type),JSON.stringify(config),owner.id]);
  await db.query("insert into public.work_board_item_values(item_id,column_id,value,updated_by) values($1,$2,$3::jsonb,$4)",[itemId,colId,JSON.stringify(initial),owner.id]);
 }
 const readTitle=async()=> (await db.query("select title from public.work_board_items where id=$1",[itemId])).rows[0].title;
 const readStatus=async()=> (await db.query("select status from public.work_board_items where id=$1",[itemId])).rows[0].status;
 const readValue=async type=> (await db.query("select value from public.work_board_item_values where item_id=$1 and column_id=$2",[itemId,cols.get(type)])).rows[0].value;
 const audit=async()=>Number((await db.query("select count(*) from public.work_board_events where board_id=$1 and (event_type='items.bulk_status' or (entity_id=$2 and event_type='item.cell_updated'))",[boardId,itemId])).rows[0].count);
 const startAudit=await audit();
 const protectedAudit=async()=>Number((await db.query("select count(*) from public.work_board_events where board_id=$1",[protectedId])).rows[0].count);
 const protectedAuditBaseline=await protectedAudit();
 browser=await chromium.launch({headless:true});
 let expectedAudits=startAudit;
 for(const width of [1440,390]){
  const signed=await openSignedTeamBoard(browser,{apiUrl,anon,account:owner,boardId,width,workspaceId,delayCellResponseMs:250});
  const {page}=signed;
  await page.locator('#app[data-board-inline-host-ready="true"]').waitFor({state:'attached'});
  const trigger=key=>page.locator('[data-action="inline-cell-start"][data-item-id="'+itemId+'"][data-column-key="'+key+'"]');
  const editor=page.locator('[data-inline-cell-form][data-board-inline-react-ready=true]');
  const field=editor.locator('input[name=value]:not([type=hidden]),textarea[name=value]');
  let writes=0;
  const bulkProbes=new Map(),unexpectedBulk=[];
  page.on('request',req=>{
   const path=new URL(req.url()).pathname;
   if(path.endsWith('/wm_set_board_cell_if_current'))writes++;
   if(!path.endsWith('/wm_board_bulk_mutate'))return;
   const {p_board_id,p_action,p_rows}=JSON.parse(req.postData()||'{}');
   if(p_board_id===boardId&&p_action==='status'&&p_rows?.length===1&&p_rows[0].id===itemId){
    writes++;return;
   }
   // The unchanged production authorization helper deliberately submits an
   // empty-row validation probe and a protected-board sentinel denial probe.
   // Neither may mutate a row or masquerade as a changed-value write.
   if(p_board_id===boardId&&p_action==='status'&&p_rows?.length===0){
    bulkProbes.set(req,{type:'invalid',http:null});return;
   }
   if(p_board_id===protectedId&&p_action==='archive'&&p_rows?.length===1&&
      p_rows[0].id==='00000000-0000-4000-8000-000000000000'){
    bulkProbes.set(req,{type:'denied',http:null});return;
   }
   unexpectedBulk.push({board:p_board_id,action:p_action,rows:p_rows?.length});
  });
  page.on('response',res=>{
   const probe=bulkProbes.get(res.request());
   if(probe)probe.http=res.status();
  });
  await page.evaluate(()=>{
   window.inlineOpenTimes=[];let start=0;
   document.addEventListener('click',e=>{if(e.target.closest('[data-action="inline-cell-start"]'))start=performance.now()},true);
   document.addEventListener('focusin',e=>{if(start&&e.target.closest('[data-inline-cell-form]')){window.inlineOpenTimes.push(performance.now()-start);start=0}},true);
  });
  async function open(key){
   await (key==='record'?trigger(key).dblclick():trigger(key).click());
   try{await editor.waitFor({timeout:8000});}catch(error){
    const visible=await page.locator('[data-inline-cell-form]').evaluateAll(forms=>forms.map(form=>({key:form.dataset.columnKey,react:form.dataset.boardInlineReactReady,visible:form.getClientRects().length})));
    throw new Error('Could not open signed editor '+key+' at '+width+'px; active forms '+JSON.stringify(visible),{cause:error});
   }
   assert.equal(await editor.getByRole('button',{name:/^(Save|Cancel)$/}).count(),0);
  }
  const committed=key=>page.locator('[data-action="inline-cell-start"][data-item-id="'+itemId+'"][data-column-key="'+key+'"]:not([data-inline-save])').waitFor({timeout:12000});
  // Merely leaving an unchecked/null, newline, or equal-date-range editor must not write.
  for(const type of ['checkbox','long_text','timeline']){
   const before=await audit(),n=writes;
   await open('col:'+cols.get(type));
   console.log('BOARD_AUTOSAVE_SIGNED_UNCHANGED_OPEN '+JSON.stringify({width,type}));
   await open('record');
   await field.press('Escape');await committed('record');
   assert.equal(writes,n);assert.equal(await audit(),before);
  }
  const title='Signed autosave '+width;
  await open('record');await field.fill(title);
  // Real pointer click opens B while A's signed response is held 250ms.
  await trigger('col:'+cols.get('text')).click();
  await editor.waitFor();assert.equal(await editor.getAttribute('data-column-key'),'col:'+cols.get('text'));
  const textValue=cases[0][width===1440?2:3];await field.fill(textValue);
  await committed('record');assert.equal(await field.inputValue(),textValue);
  assert.equal(await readTitle(),title);
  await field.press('Enter');await committed('col:'+cols.get('text'));
  assert.equal(await readValue('text'),textValue);
  assert.equal(writes,2);
  for(const [type,,desktop,mobile] of cases.slice(1)){
   const next=width===1440?desktop:mobile,key='col:'+cols.get(type),before=writes;
   await open(key);
   if(type==='status')await editor.getByRole('option',{name:next==='done'?'Done':'To do',exact:true}).click();
   else if(type==='dropdown')await editor.getByRole('option',{name:next,exact:true}).click();
   else if(type==='people')await editor.getByRole('option',{name:next===owner.id?'Inline owner':'Inline viewer',exact:true}).click();
   else if(type==='rating')await editor.getByRole('option',{name:next+' / 5',exact:true}).click();
   else if(type==='checkbox')await field.click();
   else if(type==='timeline'){
    await editor.locator('input[name=start]').fill(next.start);
    await editor.locator('input[name=end]').fill(next.end);
    await editor.locator('input[name=end]').press('Enter');
   }else{
    await field.fill(String(next));
    if(type!=='date')await field.press('Enter');
   }
   await committed(key);assert.deepEqual(await readValue(type),next,type);
   assert.equal(writes,before+1,'Exactly one CAS for '+type);
   console.log('BOARD_AUTOSAVE_SIGNED_TYPE_PASS '+JSON.stringify({width,type}));
  }
  const nextStatus=width===1440?'done':'in_progress',before=writes;
  await open('status');await editor.getByRole('option',{name:nextStatus==='done'?'Done':'In progress',exact:true}).click();
  await committed('status');assert.equal(await readStatus(),nextStatus);assert.equal(writes,before+1);
  assert.deepEqual(unexpectedBulk,[],'Unrecognized signed bulk mutation request');
  assert.deepEqual([...bulkProbes.values()].map(p=>p.type).sort(),['denied','invalid']);
  for(const probe of bulkProbes.values()){
   assert.ok(probe.type==='invalid'?probe.http===400:[401,403].includes(probe.http),
    'Authorization probe returned unexpected status '+JSON.stringify(probe));
  }
  assert.equal(await protectedAudit(),protectedAuditBaseline,'Protected authorization probe must not create an audit event');
  expectedAudits+=writes;
  assert.equal(await audit(),expectedAudits);
  // Escape must never write, even after a completed previous write.
  await open('record');await field.fill('Discard me');await field.press('Escape');await committed('record');
  assert.equal(await readTitle(),title);assert.equal(await audit(),expectedAudits);
  const timings=await page.evaluate(()=>window.inlineOpenTimes);
  assert.ok(timings.length>=cases.length+2);assert.ok(timings.every(ms=>ms<=50),'Signed activation exceeds 50ms: '+JSON.stringify(timings));
  // Reload the signed Board and verify persisted title and representative values.
  await page.reload({waitUntil:'domcontentloaded'});
  await trigger('record').filter({hasText:title}).waitFor({timeout:15000});
  for(const [type,,desktop,mobile] of cases){
   const next=width===1440?desktop:mobile;
   assert.deepEqual(await readValue(type),next);
   assert.equal(await trigger('col:'+cols.get(type)).count(),1);
  }
  console.log('BOARD_AUTOSAVE_SIGNED_PASS '+JSON.stringify({width,types:cases.length,virtualStatus:true,writes,timings,stagedInactive:activeExtra.length===0}));
  await signed.context.close();
 }
 const stale=await openSignedTeamBoard(browser,{apiUrl,anon,account:owner,boardId,width:1440,workspaceId});
 await stale.page.locator('#app[data-board-inline-host-ready="true"]').waitFor({state:'attached'});
 const trigger=stale.page.locator('[data-action="inline-cell-start"][data-item-id="'+itemId+'"][data-column-key="record"]');
 await trigger.dblclick();let input=stale.page.locator('[data-inline-cell-form] input');await input.fill('Stale local draft');
 const expected=await readTitle();await rpc(owner,'wm_set_board_cell_if_current',{p_item_id:itemId,p_column_id:null,p_value:'Remote winner',p_expected_value:expected},[200,204]);
 await input.press('Enter');
 await trigger.filter({hasText:'Stale local draft'}).waitFor();
 await stale.page.locator('[data-inline-save=failed][data-column-key=record]').waitFor();
 assert.equal(await readTitle(),'Remote winner');assert.equal(await audit(),expectedAudits+1);
 await trigger.click();input=stale.page.locator('[data-inline-cell-form] input');
 assert.equal(await input.inputValue(),'Stale local draft');
 await stale.context.close();
 const readOnly=await openSignedTeamBoard(browser,{apiUrl,anon,account:viewer,boardId,width:390,workspaceId});
 assert.equal(await readOnly.page.locator('[data-action="inline-cell-start"]').count(),0);
 const denied=await request('/rest/v1/rpc/wm_set_board_cell_if_current',{token:viewer.token,data:{p_item_id:itemId,p_column_id:null,p_value:'Forbidden',p_expected_value:'Remote winner'}});
 assert.ok([401,403].includes(denied.status));assert.equal(await readTitle(),'Remote winner');assert.equal(await audit(),expectedAudits+1);
 await readOnly.context.close();
 console.log('BOARD_AUTOSAVE_SIGNED_CERTIFIED '+JSON.stringify({activeTypes:cases.length,stagedTypesNotActivated:extraTypes.filter(t=>!activeExtra.includes(t)),expectedAudits:expectedAudits+1-startAudit,staleDraftRetained:true,viewerDenied:true,productionWrites:0}));
}finally{await browser?.close();await db.end().catch(()=>{});}
