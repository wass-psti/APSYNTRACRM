/** Real loopback GoTrue + PostgREST + Chromium, isolated synthetic Board.
 * Reuse the established BIMP disposable SQL fixtures; preserve the local
 * Supabase Auth schema/functions and substitute freshly issued test users.
 */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const base=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);
assert.equal(base.origin,'http://127.0.0.1:54321');
assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'54322');assert.equal(db.pathname,'/postgres');
const key=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY;
const admin=process.env.SERVICE_ROLE_KEY;
assert.ok(key&&admin&&process.env.CHROME_BIN);
const board='30000000-0000-4000-8000-000000000003',workspace='10000000-0000-4000-8000-000000000001';
const dest='60000000-0000-4000-8000-000000000001',other='60000000-0000-4000-8000-000000000010';
const amount='65000000-0000-4000-8000-000000000001',ref='65000000-0000-4000-8000-000000000002',status='65000000-0000-4000-8000-000000000003';
async function req(path,{token=key,apikey=key,body,method=body===undefined?'GET':'POST'}={}){
 const r=await fetch(new URL(path,base),{method,redirect:'error',headers:{apikey,Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=r.status===204?null:await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(Error('Disposable '+path+' HTTP '+r.status),{status:r.status,code:data?.code});
 return data;
}
const users={};
for(const role of ['owner','editor','viewer','foreign','inactive']){
 const email='import-parity-'+role+'-'+randomUUID()+'@example.com',password='Fixture!'+randomUUID();
 const u=await req('/auth/v1/admin/users',{token:admin,apikey:admin,body:{email,password,email_confirm:true}});
 const signed=await req('/auth/v1/token?grant_type=password',{body:{email,password}});
 assert.equal(signed.user.id,u.id);
 const verified=await req('/auth/v1/user',{token:signed.access_token});
 assert.equal(verified.id,u.id);
 users[role]={id:u.id,token:signed.access_token};
}
const idSubstitution=Object.values(users).map((user,i)=>['20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),user.id]);
const substitute=sql=>idSubstitution.reduce((s,[old,next])=>s.replaceAll(old,next),sql);
const psql=sql=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1',process.env.DB_URL],{input:sql,stdio:['pipe','pipe','pipe']});
const source=await readFile('sql/tests/cp-board-collab01-disposable-setup.sql','utf8');
const schemaStart=source.indexOf('CREATE TABLE public.profiles('),sessionStart=source.indexOf('INSERT INTO auth.sessions(id,user_id) VALUES'),sessionEnd=source.indexOf('INSERT INTO public.workspace_members',sessionStart);
assert.ok(schemaStart>0&&sessionStart>schemaStart&&sessionEnd>sessionStart);
psql(substitute(source.slice(schemaStart,sessionStart)+source.slice(sessionEnd)));
for(const file of [
 'sql/tests/cp-board-config01-disposable-setup.sql',
 'sql/tests/cp-board-config01-disposable-legacy-live-functions.sql',
 'sql/cp-board-config01-staged-authorization-v2.sql',
 'sql/bimp02-session-enforcement-candidate.sql',
 'sql/bimp14-extended-references-DISPOSABLE-CANDIDATE.sql',
 'sql/tests/bimp02-disposable-setup.sql',
 'sql/candidates/cp-board-import-parity-01a.sql'
])psql(substitute(await readFile(file,'utf8')));
psql(`
 INSERT INTO public.work_board_groups(id,board_id,title) VALUES('${other}','${board}','Original group');
 CREATE FUNCTION public.import_parity_fixture_snapshot(p_board_id uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fixture$
 BEGIN
  IF NOT private.wm_board_config_session_active() OR NOT public.work_board_access(p_board_id,'view') THEN
   RAISE EXCEPTION 'Fixture board access denied' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object(
   'board',(SELECT to_jsonb(b) FROM public.work_boards b WHERE b.id=p_board_id),
   'groups',coalesce((SELECT jsonb_agg(to_jsonb(g)) FROM public.work_board_groups g WHERE g.board_id=p_board_id),'[]'::jsonb),
   'columns',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM public.work_board_columns c WHERE c.board_id=p_board_id),'[]'::jsonb),
   'items',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM public.work_board_items i WHERE i.board_id=p_board_id),'[]'::jsonb),
   'values',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id WHERE i.board_id=p_board_id),'[]'::jsonb));
 END $fixture$;
 REVOKE ALL ON FUNCTION public.import_parity_fixture_snapshot(uuid) FROM PUBLIC,anon,authenticated;
 GRANT EXECUTE ON FUNCTION public.import_parity_fixture_snapshot(uuid) TO authenticated;
 GRANT EXECUTE ON FUNCTION public.work_board_access(uuid,text) TO authenticated;
 NOTIFY pgrst,'reload schema';
`);
const root=resolve(import.meta.dirname,'..');
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/fixture'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/frontend/board-import.css"></head><body><main>Disposable signed import</main></body></html>');}
 if(!/^\/frontend\/[\w/.-]+\.(?:js|css)$/.test(path))return res.writeHead(404).end();
 const file=resolve(root,'.'+path);
 if(!file.startsWith(resolve(root,'frontend')+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',extname(file)==='.js'?'text/javascript':'text/css');
 try{res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
try{
 const scope=await req('/rest/v1/rpc/import_parity_fixture_snapshot',{token:users.owner.token,body:{p_board_id:board}});
 assert.equal(scope.board.id,board);
 const snapshot=()=>req('/rest/v1/rpc/import_parity_fixture_snapshot',{token:users.owner.token,body:{p_board_id:board}});
 async function pageFor(role,width,theme,extended){
  const context=await browser.newContext({viewport:{width,height:850},colorScheme:theme});
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');
  const config={base:base.origin,key,token:users[role].token,userId:users[role].id,workspace,board,theme,extended};
  const result=await page.evaluate(async c=>{
   document.documentElement.dataset.apsMondayTheme=c.theme;
   let writes=0;
   const request=async(path,body)=>{
    const r=await fetch(c.base+path,{method:body===undefined?'GET':'POST',headers:{apikey:c.key,Authorization:'Bearer '+c.token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
    const data=r.status===204?null:await r.json().catch(()=>null);
    if(!r.ok)throw Object.assign(Error('Signed fixture request failed'),{status:r.status,code:data?.code});
    return data;
   };
   const rpc=(name,body)=>{
    if(name==='wm_import_board_wizard_atomic'||name==='wm_import_board_wizard_extended_atomic')writes++;
    return request('/rest/v1/rpc/'+name,body);
   };
   const verified=await request('/auth/v1/user');
   if(verified.id!==c.userId)throw Error('Wrong signed user');
   const api={extendedRefsSupported:c.extended,context:async()=>({user_id:verified.id,workspace_id:c.workspace,profile:{status:'active'}}),
    allowed:(id,permission)=>rpc('work_board_access',{p_board_id:id,p_required:permission}),
    board:id=>rpc('import_parity_fixture_snapshot',{p_board_id:id}),rpc};
   const auth={userId:c.userId,getVerifiedUser:()=>request('/auth/v1/user')};
   const {openBoardImportWizard}=await import('/frontend/board/import/import-ui.js');
   window.runFixtureImport=()=>openBoardImportWizard({api,auth,boardId:c.board});
   window.fixtureWrites=()=>writes;
   try{await window.runFixtureImport();return 'opened';}catch(error){return String(error.message);}
  },config);
  return {context,page,result};
 }
 for(const [index,width,theme,extended] of [[1,1440,'light',false],[2,390,'dark',true]]){
  const old=randomUUID(),sourceRef='SIGNED-'+index;
  psql(`INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES('${old}','${board}','${other}','Original ${index}','${users.owner.id}','${users.owner.id}');
   INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES
   ('${old}','${ref}',to_jsonb('${sourceRef}'::text),'${users.owner.id}'),
   ('${old}','${amount}',to_jsonb(71),'${users.owner.id}'),
   ('${old}','${status}',to_jsonb('import_open'::text),'${users.owner.id}');`);
  const {context,page,result}=await pageFor('owner',width,theme,extended);
  assert.equal(result,'opened');
  try{
   const file={name:'signed-parity.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Legacy Ref,Amount,Status\nUpdated '+index+','+sourceRef+',<NULL>,\nCreated '+index+','+sourceRef+'-NEW,5,Open\n')};
   const upload=async()=>{
    await page.locator('#aps-import-file-input').setInputFiles(file);
    await page.locator('[data-imp-group]').selectOption(dest);
    await page.locator('[data-imp=next]').click();
    await page.locator('input[name=imp-behavior][value=update]').check();
    await page.locator('[data-imp-match]').selectOption(ref);
    await page.locator('[data-imp-confirm]').check();
    await page.locator('[data-imp=import]').click();
    await page.locator('.aps-import-success h2').waitFor();
    assert.equal(await page.locator('.aps-import-success h2').textContent(),'Import committed');
    assert.equal(await page.locator('[data-imp=outcomes-download]').count(),1);
   };
   await upload();
   const after=await snapshot(),row=after.items.find(i=>i.id===old);
   assert.equal(row.group_id,other);assert.equal(row.title,'Updated '+index);
   assert.equal(after.values.find(v=>v.item_id===old&&v.column_id===amount)?.value??null,null);
   assert.equal(after.values.find(v=>v.item_id===old&&v.column_id===status)?.value,'import_open');
   const inserted=after.items.filter(i=>i.title==='Created '+index);
   assert.equal(inserted.length,1);assert.equal(inserted[0].group_id,dest);
   const beforeReplay=after.items.filter(i=>i.id===old||i.id===inserted[0].id).map(i=>[i.id,i.updated_at]).sort();
   await page.locator('.aps-import-footer [data-imp=close]').click();
   await page.evaluate(()=>window.runFixtureImport());
   await upload();
   const replay=await snapshot();
   assert.match(await page.locator('.aps-import-summary').textContent(),/Inserted: 0 · Updated: 0 · Skipped: 2/);
   assert.deepEqual(replay.items.filter(i=>i.id===old||i.id===inserted[0].id).map(i=>[i.id,i.updated_at]).sort(),beforeReplay);
   assert.equal(await page.evaluate(()=>window.fixtureWrites()),2);
   console.log('BOARD_IMPORT_REAL_SIGNED_PASS',JSON.stringify({width,theme,contract:extended?'m143-v2':'m143-v1',crossGroup:true,created:1,clear:true,blank:true,replaySkipped:2}));
  }finally{await context.close();}
 }
 const viewer=await pageFor('viewer',390,'light',true);
 assert.match(viewer.result,/Only signed ordinary-board editors/);
 assert.equal(await viewer.page.evaluate(()=>window.fixtureWrites()),0);
 await viewer.context.close();
 console.log('BOARD_IMPORT_REAL_SIGNED_VIEWER_DENIED');
}finally{await browser.close();server.close();}
