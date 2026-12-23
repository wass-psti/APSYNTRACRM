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
 const labels={labels:[{id:'todo',name:'To do',color:'#7f8a9a',active:true,position:0},{id:'done',name:'Done',color:'#22c55e',active:true,position:1}]};
 await db.query("insert into public.work_board_columns(id,board_id,column_key,name,data_type,position,visible,required,config,created_by,updated_by) values($1,$3,'col_inline_quantity','Quantity','number',0,true,false,'{}',$4,$4),($2,$3,'col_inline_progress','Progress','status',1,true,false,$5,$4,$4)",[numberId,statusId,boardId,owner.id,JSON.stringify(labels)]);
 await db.query("insert into public.work_board_item_values(item_id,column_id,value,updated_by) values($1,$2,'10'::jsonb,$4),($1,$3,'\"todo\"'::jsonb,$4)",[itemId,numberId,statusId,owner.id]);
 const readTitle=async()=> (await db.query("select title from public.work_board_items where id=$1",[itemId])).rows[0].title;
 const readValue=async column=> (await db.query("select value from public.work_board_item_values where item_id=$1 and column_id=$2",[itemId,column])).rows[0].value;
 const audit=async()=>Number((await db.query("select count(*) from public.work_board_events where board_id=$1 and entity_id=$2 and event_type='item.cell_updated'",[boardId,itemId])).rows[0].count);
 const startAudit=await audit();
 browser=await chromium.launch({headless:true});
 for(const width of [1440,390]){
  const signed=await openSignedTeamBoard(browser,{apiUrl,anon,account:owner,boardId,width,workspaceId});
  const {page}=signed;
  const trigger=key=>page.locator('[data-action="inline-cell-start"][data-item-id="'+itemId+'"][data-column-key="'+key+'"]');
  const editor=page.locator('[data-inline-cell-form]');
  let writes=0;
  page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('/wm_set_board_cell_if_current'))writes++});
  await page.evaluate(()=>{
   window.inlineOpenTimes=[];let start=0;
   document.addEventListener('click',e=>{if(e.target.closest('[data-action="inline-cell-start"]'))start=performance.now()},true);
   document.addEventListener('focusin',e=>{if(start&&e.target.matches('[data-inline-cell-form] input,[data-inline-cell-form] select,[data-inline-cell-form] textarea')){window.inlineOpenTimes.push(performance.now()-start);start=0}},true);
  });
  const title='Signed inline '+width;
  await trigger('record').click();await editor.locator('input').fill(title);
  await editor.locator('input').press('Enter');
  await trigger('record').filter({hasText:title}).waitFor();
  assert.equal(await readTitle(),title);assert.equal(writes,1);
  await trigger('col:'+numberId).click();await editor.locator('input').fill(String(width));
  await editor.locator('input').press('Enter');
  await trigger('col:'+numberId).filter({hasText:width===1440?'1,440':'390'}).waitFor();
  assert.equal(await readValue(numberId),width);assert.equal(writes,2);
  // Direct select changes use the same existing CAS writer, with no second click.
  const next=width===1440?'done':'todo';
  await trigger('col:'+statusId).click();
  await editor.locator('select').selectOption(next,{force:true});
  await trigger('col:'+statusId).filter({hasText:next==='done'?'Done':'To do'}).waitFor();
  assert.equal(await readValue(statusId),next);assert.equal(writes,3);
  // Escape retains exact signed value and produces no writes.
  await trigger('record').click();await editor.locator('input').fill('Discard me');await editor.locator('input').press('Escape');
  await trigger('record').filter({hasText:title}).waitFor();assert.equal(writes,3);assert.equal(await readTitle(),title);
  const timings=await page.evaluate(()=>window.inlineOpenTimes);
  assert.ok(timings.length>=3);assert.ok(timings.every(ms=>ms<150),'Cell activation exceeds 150ms: '+JSON.stringify(timings));
  console.log('BOARD_INLINE_SIGNED_PASS '+JSON.stringify({width,openTimes:timings,writes,types:3}));
  await signed.context.close();
 }
 assert.equal(await audit(),startAudit+6,'Exactly one audited change per successful save');
 const stale=await openSignedTeamBoard(browser,{apiUrl,anon,account:owner,boardId,width:1440,workspaceId});
 const trigger=stale.page.locator('[data-action="inline-cell-start"][data-item-id="'+itemId+'"][data-column-key="record"]');
 await trigger.click();const input=stale.page.locator('[data-inline-cell-form] input');await input.fill('Stale local draft');
 // A genuine competing signed CAS changes this cell before the first user's save.
 const expected=await readTitle();await rpc(owner,'wm_set_board_cell_if_current',{p_item_id:itemId,p_column_id:null,p_value:'Remote winner',p_expected_value:expected},[200,204]);
 await input.press('Enter');
 await stale.page.getByText(/This cell changed/).first().waitFor();
 assert.equal(await readTitle(),'Remote winner');assert.equal(await input.inputValue(),'Stale local draft');
 await stale.context.close();
 const readOnly=await openSignedTeamBoard(browser,{apiUrl,anon,account:viewer,boardId,width:390,workspaceId});
 assert.equal(await readOnly.page.locator('[data-action="inline-cell-start"]').count(),0);
 const denied=await request('/rest/v1/rpc/wm_set_board_cell_if_current',{token:viewer.token,data:{p_item_id:itemId,p_column_id:null,p_value:'Forbidden',p_expected_value:'Remote winner'}});
 assert.ok([401,403].includes(denied.status));assert.equal(await readTitle(),'Remote winner');assert.equal(await audit(),startAudit+7);
 await readOnly.context.close();
 console.log('BOARD_INLINE_SIGNED_CERTIFIED 6 UI CAS writes, 1 competing write, 7 audit events, stale and viewer denied, no production records');
}finally{await browser?.close();await db.end().catch(()=>{});}
