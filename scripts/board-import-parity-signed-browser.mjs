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
import * as XLS from '../frontend/board/import/vendor/sheetjs/xlsx.mjs';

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
 'sql/candidates/cp-board-import-parity-01a.sql',
 'sql/tests/bimp02-new-spreadsheet-fixture.sql',
 'supabase/migrations/20261227100000_cp_shell_06_workspace_content_tree.sql',
 'supabase/migration-candidates/board-spreadsheet-create-once.sql'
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
 if(!/^\/frontend\/[\w/.-]+\.(?:m?js|css)$/.test(path))return res.writeHead(404).end();
 const file=resolve(root,'.'+path);
 if(!file.startsWith(resolve(root,'frontend')+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',extname(file)!=='.css'?'text/javascript':'text/css');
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
   if((process.argv.includes('--xls') || (process.argv.includes('--mixed') && index===2))){
    const workbook=XLS.utils.book_new();
    XLS.utils.book_append_sheet(workbook,XLS.utils.aoa_to_sheet([['Name','Legacy Ref','Amount','Status'],['Updated '+index,sourceRef,'<NULL>',''],['Created '+index,sourceRef+'-NEW',5,'Open']]),'Import');
    Object.assign(file,{name:'signed-parity.xls',mimeType:'application/vnd.ms-excel',buffer:Buffer.from(XLS.write(workbook,{bookType:'biff8',type:'array'}))});
   }
   const upload=async()=>{
    await page.locator('#aps-import-file-input').setInputFiles(file);
    assert.equal(await page.locator('[data-imp-primary]').inputValue(),'0');
    await page.locator('[data-imp-primary]').selectOption('0');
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
 // Exercise actual deployed typed normalization/value validator bodies
 // after the legacy existing-board fixture acceptance has completed.
 psql('ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_path text;');
 for(const migration of ['20261223214542_board_essential_column_config_normalizer.sql','20261223214620_board_essential_column_value_validator.sql','20261223230000_board_column_validation_and_timeline_config.sql','20261223230500_board_column_validation_enforcement.sql','20261224150000_board_people_all_employees.sql'])
  psql(await readFile('supabase/migrations/'+migration,'utf8'));
 psql(`DO $typed_fixture$ DECLARE definition text; needle text:='VALUES(p_item_id,p_column_id,p_value,auth.uid())'; BEGIN SELECT pg_get_functiondef('public.wm_set_board_cell(uuid,uuid,jsonb)'::regprocedure) INTO definition; IF position(needle IN definition)=0 THEN RAISE EXCEPTION 'Typed fixture cell writer shape changed'; END IF; EXECUTE replace(definition,needle,'VALUES(p_item_id,p_column_id,public.work_board_validate_column_value(bid,p_column_id,p_value),auth.uid())'); END $typed_fixture$;`);
 // The disposable fixture does not install Teams tables. Project the same
 // active-workspace roster contract via a genuine signed session guard.
 psql(`CREATE FUNCTION public.apsyntra_teams_v2(p_workspace_id uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fixture$
 BEGIN
  IF NOT private.wm_board_config_session_active() OR public.current_workspace_id(auth.uid()) IS DISTINCT FROM p_workspace_id THEN
   RAISE EXCEPTION 'Fixture workspace access denied' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('contract','apsyntra-teams-v2','workspaceId',p_workspace_id,'actorId',auth.uid(),
   'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'email',p.email))
    FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id WHERE m.workspace_id=p_workspace_id AND m.active AND p.status='active'),'[]'::jsonb));
 END $fixture$;
 REVOKE ALL ON FUNCTION public.apsyntra_teams_v2(uuid) FROM PUBLIC,anon;
 GRANT EXECUTE ON FUNCTION public.apsyntra_teams_v2(uuid) TO authenticated;
 NOTIFY pgrst,'reload schema';`);
 const folder=randomUUID();
 psql(`INSERT INTO private.apsyntra_workspace_content_tree(workspace_id,tree,updated_by)
  VALUES('${workspace}',jsonb_build_array(jsonb_build_object('k','folder','id','${folder}','name','QA spreadsheet','color',NULL,'children','[]'::jsonb)),'${users.owner.id}')`);
 for(const [i,width,theme] of [[1,1440,'light'],[2,390,'dark']]){
  const ctx=await browser.newContext({viewport:{width,height:850},colorScheme:theme});
  const page=await ctx.newPage();
  try{
   await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');
   await page.evaluate(async c=>{
    document.documentElement.dataset.apsMondayTheme=c.theme;
    let attempts={create:0,batch:0},done=null,peopleReads=0;
    const request=async(path,body)=>{
     const response=await fetch(c.base+path,{method:body===undefined?'GET':'POST',headers:{apikey:c.key,Authorization:'Bearer '+c.token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
     const data=response.status===204?null:await response.json();
     if(!response.ok)throw Object.assign(Error('Signed new Board HTTP '+response.status),{status:response.status,code:data?.code});
     return data;
    };
    const rpc=async(name,body)=>{
     if(name==='apsyntra_teams_v2')peopleReads++;
     const value=await request('/rest/v1/rpc/'+name,body);
     const kind=name==='wm_spreadsheet_board_create_once'?'create':name==='wm_spreadsheet_board_batch_once'?'batch':null;
     // Genuine server commits; lose one acknowledgement of each action.
     if(kind&&++attempts[kind]===1)throw Error('Simulated lost committed acknowledgement');
     return value;
    };
    const verified=await request('/auth/v1/user');if(verified.id!==c.userId)throw Error('Unexpected identity');
    const api={extendedRefsSupported:true,context:async()=>({user_id:verified.id,workspace_id:c.workspace,profile:{status:'active'}}),
     allowed:(id,permission)=>rpc('work_board_access',{p_board_id:id,p_required:permission}),
     board:id=>rpc('import_parity_fixture_snapshot',{p_board_id:id}),rpc};
    const auth={userId:c.userId,getVerifiedUser:()=>request('/auth/v1/user')};
    const {openSpreadsheetBoardWizard}=await import('/frontend/board/import/spreadsheet-board-ui.js');
    window.openNewSpreadsheet=()=>openSpreadsheetBoardWizard({api,auth,workspaceId:c.workspace,workspaceLabel:'Disposable',folderId:c.folder,folderLabel:'QA spreadsheet',onComplete:async result=>{done=result;}});
    window.newSpreadsheetState=()=>({attempts,done,peopleReads});await window.openNewSpreadsheet();
   },{base:base.origin,key,token:users.owner.token,userId:users.owner.id,workspace,folder,theme});
   const typedRows=[
    ['Report title'],
    ['Amount','Name','Status','Text','Description','Email','Date','Checked','Link','Timeline','Department','Assignee'],
    ['7','First','Open','alpha','Line 1\nLine 2','QA@EXAMPLE.TEST','2026-12-31T15:45:00Z','yes','https://example.test/a','2026-12-01..2026-12-31','Finance, AP',i===1?users.editor.id:'Editor'],
    ['9','Second','import_1','beta','Line 3\nLine 4','SECOND@EXAMPLE.TEST','2027-01-01','false','http://example.test/b','2027-01-01..2027-01-05','HR; Admin',i===1?users.owner.id:'OWNER@EXAMPLE.TEST']
   ];
   const spreadsheetFile=rows=>({name:'signed-new-'+i+'.csv',mimeType:'text/csv',buffer:Buffer.from(rows.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\n'))});
   const file=spreadsheetFile(typedRows);
   const preview=async({foreign=false}={})=>{
    const input=foreign?spreadsheetFile(typedRows.map((row,index)=>index===2?[...row.slice(0,-1),users.foreign.id]:row)):file;
    await page.locator('[data-spreadsheet-file]').setInputFiles(input);
    await page.getByRole('heading',{name:'Select the header row'}).waitFor();
    await page.getByRole('button',{name:'Next'}).click();
    await page.getByRole('heading',{name:'Select the item name column'}).waitFor();
    await page.getByRole('button',{name:'Select item column B: Name'}).click();
    await page.getByRole('button',{name:'Next',exact:true}).click();
    await page.getByRole('heading',{name:'Configure the new Board'}).waitFor();
    await page.getByLabel('Date format for Date').selectOption('date-time');
    const before=(await page.evaluate(()=>window.newSpreadsheetState())).peopleReads;
    await page.getByLabel('Type for Department').selectOption('dropdown');
    await page.getByLabel('Type for Assignee').selectOption('people');
    await page.getByText(foreign?'2 distinct identities · 1 unresolved or ambiguous · 0 require approval':i===1?'2 distinct identities · 0 unresolved or ambiguous · 0 require approval':'2 distinct identities · 0 unresolved or ambiguous · 2 require approval').waitFor();
    assert.equal((await page.evaluate(()=>window.newSpreadsheetState())).peopleReads,before+1);
    if(foreign||i===2){
     await page.getByRole('button',{name:'Next'}).click();
     await page.getByRole('alert').filter({hasText:'Resolve and approve the People identities before reviewing.'}).waitFor();
     assert.deepEqual((await page.evaluate(()=>window.newSpreadsheetState())).attempts,{create:0,batch:0});
     if(foreign){
      await page.getByText('Not in workspace — correct source').waitFor();
      return; // Cannot review or create a board with an outsider UUID.
     }
     await page.getByLabel('Approve all 2 unique People mappings').check();
    }
    await page.getByRole('button',{name:'Next'}).click();
    await page.getByRole('heading',{name:'Review before creating the Board'}).waitFor();
   };
   await preview({foreign:i===1});await page.getByRole('button',{name:'Cancel',exact:true}).click();
   assert.deepEqual((await page.evaluate(()=>window.newSpreadsheetState())).attempts,{create:0,batch:0});
   await page.evaluate(()=>window.openNewSpreadsheet());await preview();
   if(i===2){
    // The approved name-to-UUID mapping leaves the workspace between review and creation.
    psql(`UPDATE public.workspace_members SET active=false WHERE workspace_id='${workspace}' AND user_id='${users.editor.id}';`);
    try{
     await page.getByRole('button',{name:'Create Board',exact:true}).click();
     await page.getByRole('alert').filter({hasText:'A reviewed person is no longer an active workspace member.'}).waitFor();
     await page.getByText('2 distinct identities · 1 unresolved or ambiguous · 1 require approval').waitFor();
     assert.deepEqual((await page.evaluate(()=>window.newSpreadsheetState())).attempts,{create:0,batch:0});
     assert.match(psql(`SELECT count(*) FROM public.work_boards WHERE name='signed-new-${i}';`).toString(),/\n\s+0\s*\n/);
     assert.equal(await page.evaluate(c=>localStorage.getItem('apsyntra:spreadsheet-board:'+c.actor+':'+c.workspace),{actor:users.owner.id,workspace}),null);
     await page.getByRole('button',{name:'Cancel',exact:true}).click();
    }finally{psql(`UPDATE public.workspace_members SET active=true WHERE workspace_id='${workspace}' AND user_id='${users.editor.id}';`);}
    await page.evaluate(()=>window.openNewSpreadsheet());await preview();
   }
   await page.getByRole('button',{name:'Create Board',exact:true}).click();
   await page.waitForFunction(()=>window.newSpreadsheetState().done!==null);
   const result=await page.evaluate(()=>window.newSpreadsheetState());
   assert.deepEqual(result.attempts,{create:2,batch:2});
   assert.equal(result.peopleReads,i===1?3:6); // one read/review, one fresh commit check, plus stale-recovery reload
   const newBoard=await req('/rest/v1/rpc/import_parity_fixture_snapshot',{token:users.owner.token,body:{p_board_id:result.done.boardId}});
   assert.equal(newBoard.board.name,'signed-new-'+i);
   assert.deepEqual(newBoard.items.sort((a,b)=>a.position-b.position).map(r=>r.title),['First','Second']);
   const typeOrder=['number','status','text','long_text','email','date','checkbox','url','timeline','dropdown','people'];
   const cols=newBoard.columns.sort((a,b)=>a.position-b.position);
   assert.deepEqual(cols.map(c=>c.data_type),typeOrder);
   assert.equal(cols[5].config.include_time,true);
   assert.ok(cols.every(c=>c.config.validation.required===false&&c.config.validation.rules.length===0));
   assert.deepEqual(cols[8].config,{show_as_milestone:false,include_weekends:true,deadline:false,duration_column_id:null,reminder_days:null,validation:{required:false,rules:[]}});
   const ids=cols[1].config.labels.map(l=>l.id);
   assert.notEqual(ids[0],ids[1]);assert.ok(!ids.includes('import_1'));
   const items=newBoard.items.sort((a,b)=>a.position-b.position);
   const actual=items.map(item=>cols.map(col=>newBoard.values.find(v=>v.item_id===item.id&&v.column_id===col.id)?.value));
   assert.deepEqual(actual,[[7,ids[0],'alpha','Line 1\nLine 2','qa@example.test','2026-12-31T15:45',true,'https://example.test/a',{start:'2026-12-01',end:'2026-12-31'},['import_dd_1'],[users.editor.id]],[9,ids[1],'beta','Line 3\nLine 4','second@example.test','2027-01-01',false,'http://example.test/b',{start:'2027-01-01',end:'2027-01-05'},['import_dd_2'],[users.owner.id]]]);
   const count=psql(`SELECT count(*) FROM public.work_boards WHERE name='signed-new-${i}';`).toString();
   assert.match(count,/\n\s+1\s*\n/);
   console.log('BOARD_SPREADSHEET_REAL_SIGNED_PASS',JSON.stringify({width,theme,createRetries:1,batchRetries:1,boards:1,rows:2,types:11,folder,peopleIdentity:i===1?'uuid':'name/email',outsiderRejected:i===1,revocationRejected:i===2,explicitApproval:i===2,peopleReads:result.peopleReads}));
  }finally{await ctx.close();}
 }

}finally{await browser.close();server.close();}
