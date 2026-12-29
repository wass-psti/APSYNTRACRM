/** Genuine GoTrue-issued sessions and PostgREST RPCs on a blank loopback stack.
 * The Board access/list and administrator guard definitions are actual installed
 * definitions; profiles, memberships and department assignments are disposable.
 */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
const base=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);
assert.equal(base.origin,'http://127.0.0.1:54321');
assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'54322');assert.equal(db.pathname,'/postgres');
const key=process.env.PUBLISHABLE_KEY||process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
assert.ok(key&&service);
const psql=sql=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1',process.env.DB_URL],{input:sql,stdio:['pipe','pipe','pipe']}).toString();
psql("DO $$ BEGIN IF to_regclass('public.work_boards') IS NOT NULL OR to_regclass('storage.objects') IS NULL THEN RAISE EXCEPTION 'Expected blank local Supabase'; END IF; END $$;");
async function call(path,{token=key,apikey=key,body}={}){
 const r=await fetch(new URL(path,base),{method:body===undefined?'GET':'POST',redirect:'error',
  headers:{apikey,Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},
  body:body===undefined?undefined:JSON.stringify(body)});
 const data=r.status===204?null:await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(Error('Disposable '+path+' HTTP '+r.status),{status:r.status,code:data?.code});
 return data;
}
const users={};
for(const n of [1,2,3,4]){
 const email='board-bulk-'+n+'-'+randomUUID()+'@example.com',password='Fixture!'+randomUUID();
 const u=await call('/auth/v1/admin/users',{token:service,apikey:service,body:{email,password,email_confirm:true}});
 const signed=await call('/auth/v1/token?grant_type=password',{body:{email,password}});
 assert.equal(signed.user.id,u.id);
 assert.equal((await call('/auth/v1/user',{token:signed.access_token})).id,u.id);
 users[n]={id:u.id,token:signed.access_token};
}
const fallback=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const uid=n=>users[n]?.id||fallback(n);
let setup=await readFile('sql/tests/board-bulk-invite-disposable-setup.sql','utf8');
setup=setup.slice(setup.indexOf('CREATE TABLE public.profiles'));
const seedStart=setup.indexOf('INSERT INTO public.profiles SELECT fixture_user');
assert.ok(seedStart>0);
const seed=setup.slice(seedStart);
setup=setup.slice(0,seedStart);
const fixtureFunction=/CREATE FUNCTION public\.fixture_user\(n integer\)[^;]+;/;
assert.match(setup,fixtureFunction);
setup=setup.replace(fixtureFunction,()=>`CREATE FUNCTION public.fixture_user(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$SELECT CASE n ${Object.entries(users).map(([n,u])=>"WHEN "+n+" THEN '"+u.id+"'::uuid").join(' ')} ELSE ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid END$$;`);
psql('CREATE SCHEMA IF NOT EXISTS private;\n'+setup+seed);
const sessionSource=await readFile('supabase/migrations/20261103024034_cp_board_config01_protected_columns_views_v2.sql','utf8');
const wsSource=await readFile('supabase/migrations/20261106090007_cp_ws01c_b3_dormant_signed_create_contract_20261106.sql','utf8');
const guard=sessionSource.slice(sessionSource.indexOf('CREATE FUNCTION private.wm_board_config_session_active()'),sessionSource.indexOf('CREATE TABLE public.wm_board_ui_settings'));
const wsGuard=wsSource.slice(wsSource.indexOf('CREATE FUNCTION private.ws01_signed_actor_session()'),wsSource.indexOf('-- Only verified'));
assert.match(guard,/auth.sessions/);assert.match(wsGuard,/auth.sessions/);
psql(`
 DROP FUNCTION private.ws01_signed_actor_session();
 ${guard}
 ${wsGuard}
 CREATE OR REPLACE FUNCTION public.current_workspace_id(p_user_id uuid) RETURNS uuid
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.workspace_id FROM public.workspace_members m
 WHERE m.user_id=p_user_id AND m.active AND p_user_id=auth.uid()
 ORDER BY m.workspace_id LIMIT 1
 $$;
 REVOKE ALL ON FUNCTION public.work_board_access(uuid,text),public.wm_list_boards(text) FROM PUBLIC,anon;
 GRANT EXECUTE ON FUNCTION public.work_board_access(uuid,text),public.wm_list_boards(text) TO authenticated;
`);
psql(await readFile('supabase/migrations/20261229035143_board_invite_departments.sql','utf8'));
psql("NOTIFY pgrst,'reload schema';");
const workspace=uid(100),board=uid(200);
const args={p_workspace_id:workspace,p_board_id:board};
const rpc=(user,name,body)=>call('/rest/v1/rpc/'+name,{token:user?.token||key,body});
let preview;
for(let i=0;i<12;i++){
 try{preview=await rpc(users[1],'wm_board_invite_bulk_preview',args);break;}
 catch(e){if(e.code!=='PGRST202'||i===11)throw e;await new Promise(ok=>setTimeout(ok,500));}
}
assert.equal(preview.actorId,uid(1));assert.equal(preview.workspaceId,workspace);assert.equal(preview.rows.length,7);
const finance=preview.rows.filter(r=>r.department==='Finance'&&r.state==='eligible').map(r=>r.userId);
assert.deepEqual(finance,[uid(2)]);
const commit=async(usersSelected,departments,all=false)=>rpc(users[1],'wm_board_invite_bulk_commit',
 {...args,p_all:all,p_departments:departments,p_expected_users:usersSelected});
await assert.rejects(()=>commit([uid(2),uid(10)],['Finance']),e=>e.status===409);
const receipt=await commit(finance,['Finance']);
assert.equal(receipt.addedCount,1);assert.equal(receipt.protectedCount,1);assert.equal(receipt.existingCount,2);
await assert.rejects(()=>commit(finance,['Finance']),e=>e.status===409);
assert.equal(await rpc(users[2],'work_board_access',{p_board_id:board,p_required:'view'}),true);
assert.equal(await rpc(users[2],'work_board_access',{p_board_id:board,p_required:'edit'}),false);
const visible=await rpc(users[2],'wm_list_boards',{p_status:'active'});
assert.ok(visible.some(b=>b.id===board&&b.member_role==='viewer'));
assert.equal(await rpc(users[3],'work_board_access',{p_board_id:board,p_required:'view'}),false);
assert.ok(!(await rpc(users[3],'wm_list_boards',{p_status:'active'})).some(b=>b.id===board));
await assert.rejects(()=>rpc(users[2],'wm_board_invite_bulk_preview',args),e=>[401,403].includes(e.status));
await assert.rejects(()=>rpc(null,'wm_board_invite_bulk_preview',args),e=>[401,403].includes(e.status));
await assert.rejects(()=>rpc(users[1],'wm_board_invite_bulk_preview',{p_workspace_id:uid(101),p_board_id:uid(201)}),e=>e.status===403);
const refreshed=await rpc(users[1],'wm_board_invite_bulk_preview',args);
const remaining=refreshed.rows.filter(r=>r.state==='eligible').map(r=>r.userId);
assert.equal(remaining.length,3);assert.ok(remaining.includes(uid(4)));
const all=await commit(remaining,[],true);
assert.equal(all.addedCount,3);assert.equal(all.selectedCount,7);
assert.equal(await rpc(users[4],'work_board_access',{p_board_id:board,p_required:'view'}),true);
psql(`DO $$ BEGIN
 IF (SELECT count(*) FROM public.work_board_members)<>6 OR
  (SELECT role FROM public.work_board_members WHERE user_id=fixture_user(6))<>'editor' OR
  (SELECT role FROM public.work_board_members WHERE user_id=fixture_user(1))<>'owner' OR
  (SELECT count(*) FROM public.apsyntra_role_change_requests)<>4 OR
  (SELECT count(*) FROM public.apsyntra_role_change_audit WHERE event='applied')<>4 OR
  (SELECT count(*) FROM public.apsyntra_role_change_audit WHERE event='proposed')<>4
 THEN RAISE EXCEPTION 'Signed receipt/audit/role mismatch'; END IF;
 END $$;`);
psql("DELETE FROM auth.sessions WHERE user_id='"+uid(1)+"';");
await assert.rejects(()=>rpc(users[1],'wm_board_invite_bulk_preview',args),e=>[401,403].includes(e.status));
console.log('BOARD_BULK_INVITE_GENUINE_SIGNED_PASS: exact 4 grants, 8 audit events, real Viewer list/open, unauthorized/stale/revoked denied');
